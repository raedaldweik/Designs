"""Validation gate between staging and publish.

Compares source and staged data, re-verifies every transformation independently
(HMAC recomputation, mask recomputation, authenticated decrypt round-trip, redaction
markers), checks
integrity and governance bindings and rescans the staged output with the same
detectors. Any failed check blocks publishing.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from collections import Counter

from . import audit, jobs, run_keys
from .db import now_iso
from .detectors.engine import ColumnContext, as_text, detect, schema_hint
from .enums import NON_SENSITIVE_TYPES
from .events import emit
from .policies import join_key_columns
from .policy_service import approval_binding_ok, load_rules
from .sources.adapter import open_readonly, q
from .sources.registry import get_source
from .state import load_run, run_options, run_tables, transition
from .transforms.crypto import ENC_TOKEN_RE, DecryptionError, blank_tokens, decrypt_value, encrypt_deterministic
from .transforms.engine import (build_plan, cell_parts, nulls_out, protect_token, scan_disabled, scan_rules_off,
                                staging_path)

LIMITATIONS = [
    "Detectors are pattern, checksum, dictionary and context rules. They can miss sensitive data in unusual formats, other languages or unseen name spellings.",
    "PERSON_NAME detection relies on a built-in name dictionary plus heuristics; unknown names inside free text may not be detected.",
    "Keyed-hash pseudonyms remain linkable personal data. Protected does not mean anonymous or risk-free.",
    "Masking keeps a few characters by design (for example the last 4 card digits or the e-mail domain); those remain visible.",
    "Deterministic encryption of join keys reveals which rows share a value — that is what keeps joins working.",
    "Retained quasi-identifiers (region, plan, spend, dates) can enable re-identification when combined.",
    "Encrypted values are recoverable by anyone holding the encryption key. Keys come from the environment or a local key file, not from an HSM or key-management service.",
    "The audit trail is a hash chain in a local SQLite file: an edited or removed entry shows when the chain is checked. The chain is not keyed or anchored outside this machine, so it is tamper-evident, not tamper-proof.",
]


def _n(value: int) -> str:
    return f"{value:,}"


def run_validation(conn: sqlite3.Connection, run_id: str, cancel: threading.Event) -> None:
    run = load_run(conn, run_id)
    tables = run_tables(run)
    attempt = run["attempt"]
    rules = load_rules(conn, run_id)
    src = get_source(run["source_id"]).adapter()
    columns_by_table = {t: src.columns(t) for t in tables}
    relationships = src.relationships(tables)
    plan = build_plan(rules, columns_by_table, join_key_columns(relationships))
    disabled = scan_disabled(run)
    hints_off = scan_rules_off(run)
    sample_mode = run_options(run).get("scan_mode") == "sample"
    key_ids = run_keys.for_attempt(conn, run)       # the key version this attempt was written with

    conn.execute("BEGIN IMMEDIATE")
    conn.execute("DELETE FROM validation_checks WHERE run_id = ? AND attempt = ?", (run_id, attempt))
    conn.execute("DELETE FROM validation_reports WHERE run_id = ? AND attempt = ?", (run_id, attempt))
    emit(conn, run_id, "validation.started", "transform",
         "Validation gate started: integrity, cryptographic verification, policy coverage and residual rescan.")
    conn.commit()

    checks: list[dict] = []

    def add(check_id: str, label: str, category: str, status: str, expected: str, actual: str, detail: str) -> None:
        checks.append({"id": check_id, "label": label, "category": category, "status": status,
                       "expected": expected, "actual": actual, "detail": detail})
        conn.execute("BEGIN IMMEDIATE")
        emit(conn, run_id, "validation.check", "transform", f"{label}: {status.upper()} — {actual}",
             level={"pass": "success", "warn": "warning"}.get(status, "error"))
        conn.commit()

    stg = open_readonly(staging_path(run_id))
    src_conn = src.connect()
    try:
        # ── quarantine + row counts ──
        quarantine_rows = stg.execute("SELECT tbl, row_id, reason_code, detail FROM _quarantine ORDER BY tbl, row_id").fetchall()
        q_by_table = Counter(r[0] for r in quarantine_rows)
        mismatches, src_total, stg_total = [], 0, 0
        for t in tables:
            s_count = src_conn.execute(f"SELECT COUNT(*) FROM {q(t)}").fetchone()[0]
            g_count = stg.execute(f"SELECT COUNT(*) FROM {q(t)}").fetchone()[0]
            src_total += s_count
            stg_total += g_count
            if s_count != g_count + q_by_table.get(t, 0):
                mismatches.append(f"{t}: source {_n(s_count)} ≠ staged {_n(g_count)} + quarantined {_n(q_by_table.get(t, 0))}")
        add("row_counts", "Row counts reconcile", "integrity",
            "fail" if mismatches else "pass",
            f"{_n(src_total)} source rows = staged + quarantined in {len(tables)} table(s)",
            f"{_n(stg_total)} staged + {_n(len(quarantine_rows))} quarantined",
            "; ".join(mismatches[:4]) if mismatches else "Every source record is accounted for in staging.")
        add("quarantine", "No quarantined records", "integrity",
            "fail" if quarantine_rows else "pass", "0 quarantined records", f"{_n(len(quarantine_rows))} quarantined",
            "Quarantined records were withheld from staging; resolve them before publishing." if quarantine_rows
            else "No record failed transformation.")

        # ── schema ──
        problems, n_cols, retyped = [], 0, []
        for t in tables:
            staged_cols = [(r[1], (r[2] or "").upper()) for r in stg.execute(f"PRAGMA table_info({q(t)})")]
            expected_cols = [(cp.name, cp.staged_type) for cp in plan[t]]
            n_cols += len(expected_cols)
            if staged_cols != expected_cols:
                problems.append(t)
            retyped += [f"{t}.{cp.name} {cp.declared_type}→TEXT" for cp in plan[t]
                        if cp.staged_type != cp.declared_type]
        add("schema", "Schema as planned", "integrity", "fail" if problems else "pass",
            f"{n_cols} columns with planned names and types", f"{n_cols - len(problems)} of {n_cols} table schemas match" if problems else f"{n_cols} columns match",
            ("Schema mismatch in: " + ", ".join(problems)) if problems
            else ("Documented type changes: " + ", ".join(retyped[:6]) + ("…" if len(retyped) > 6 else "")
                  if retyped else "No column changed type."))

        # ── action per key column (for PK / FK checks) ──
        key_action: dict[tuple[str, str], str] = {}
        for t in tables:
            for cp in plan[t]:
                acts = set(cp.by_type.values())
                if cp.whole != "RETAIN":
                    acts.add(cp.whole)
                key_action[(t, cp.name)] = "RETAIN" if not acts or acts == {"RETAIN"} else (
                    acts.pop() if len(acts) == 1 else "MIXED")

        # ── primary-key uniqueness ──
        dupes, checked, skipped = [], 0, []
        for t in tables:
            pk = [c.name for c in columns_by_table[t] if c.primary_key]
            if not pk:
                continue
            if any(key_action[(t, c)] in ("REDACT", "MASK", "MIXED") for c in pk):
                skipped.append(t)
                continue
            checked += 1
            cols = ", ".join(q(c) for c in pk)
            dup = stg.execute(f"SELECT COUNT(*) FROM (SELECT 1 FROM {q(t)} GROUP BY {cols} HAVING COUNT(*) > 1)").fetchone()[0]
            if dup:
                dupes.append(f"{t} ({dup} duplicated key value(s))")
        add("pk_uniqueness", "Primary keys stay unique", "integrity",
            "fail" if dupes else ("warn" if skipped else "pass"),
            "0 duplicate keys", "0 duplicates" if not dupes else "; ".join(dupes),
            ("Uniqueness verified on " + f"{checked} table(s)." if not skipped else
             f"Not applicable for {', '.join(skipped)}: the key column is masked or removed by the approved plan, so values repeat by design.")
            if not dupes else "Hashed primary keys collided or rows were duplicated.")

        # ── referential integrity + join counts on pseudonymous keys ──
        ri_fail, join_fail, compared, not_applicable = [], [], 0, []
        broken_keys: set[str] = set()
        src_join_total = stg_join_total = 0
        for rel in relationships:
            a = key_action[(rel["from_table"], rel["from_column"])]
            b = key_action[(rel["to_table"], rel["to_column"])]
            name = f"{rel['from_table']}.{rel['from_column']} → {rel['to_table']}.{rel['to_column']}"
            # equality-preserving methods: keyed hash, deterministic encryption (join keys), or unchanged
            if a != b or a not in ("HASH", "ENCRYPT", "RETAIN"):
                not_applicable.append(name)
                broken_keys.add(rel["from_column"])
                continue
            compared += 1
            orphan_sql = (f"SELECT COUNT(*) FROM {q(rel['from_table'])} c LEFT JOIN {q(rel['to_table'])} p "
                          f"ON c.{q(rel['from_column'])} = p.{q(rel['to_column'])} "
                          f"WHERE c.{q(rel['from_column'])} IS NOT NULL AND p.{q(rel['to_column'])} IS NULL")
            join_sql = (f"SELECT COUNT(*) FROM {q(rel['from_table'])} c JOIN {q(rel['to_table'])} p "
                        f"ON c.{q(rel['from_column'])} = p.{q(rel['to_column'])}")
            s_orph, g_orph = src_conn.execute(orphan_sql).fetchone()[0], stg.execute(orphan_sql).fetchone()[0]
            s_join, g_join = src_conn.execute(join_sql).fetchone()[0], stg.execute(join_sql).fetchone()[0]
            src_join_total += s_join
            stg_join_total += g_join
            if s_orph != g_orph:
                ri_fail.append(f"{name}: orphans source {s_orph} vs staged {g_orph}")
            if s_join != g_join:
                join_fail.append(f"{name}: joined rows source {_n(s_join)} vs staged {_n(g_join)}")
        if relationships:
            keys = ", ".join(sorted(broken_keys))
            na = (f" Joins on {keys} are intentionally not preserved in {len(not_applicable)} relationship(s): "
                  "the approved plan masks or removes that key." if not_applicable else "")
            add("referential_integrity", "Referential integrity on protected keys", "integrity",
                "fail" if ri_fail else ("warn" if not_applicable else "pass"),
                "Orphan counts equal to source",
                "; ".join(ri_fail[:3]) if ri_fail else ("Equal" if compared else "Not verifiable"),
                (f"Verified {compared} relationship(s) on protected keys." if compared else "No relationship could be verified.") + na)
            add("join_counts", "Join results preserved", "integrity",
                "fail" if join_fail else ("warn" if not_applicable else "pass"),
                f"{_n(src_join_total)} joined rows (source)", f"{_n(stg_join_total)} joined rows (staged)",
                ("; ".join(join_fail[:3]) if join_fail else
                 (f"Cross-table joins return identical row counts on {compared} relationship(s)." if compared
                  else "Joins cannot be verified.")) + na)

        # ── paired pass: independent re-verification + residual rescan ──
        stats: Counter = Counter()
        unprotected: Counter = Counter()
        accepted: Counter = Counter()
        for t in tables:
            columns = columns_by_table[t]
            cplans = plan[t]
            ctxs = [ColumnContext(t, c.name, c.data_type, schema_hint(c.name, hints_off)) for c in columns]
            col_sql = ", ".join(q(c.name) for c in columns)
            caches: list[dict] = [dict() for _ in columns]
            for chunk in src.iter_chunks(t, 1000):
                if cancel.is_set():
                    raise jobs.Cancelled()
                lo, hi = chunk[0][0], chunk[-1][0]
                staged = {r[0]: r[1:] for r in stg.execute(
                    f"SELECT rowid, {col_sql} FROM {q(t)} WHERE rowid BETWEEN ? AND ?", (lo, hi))}
                for row_id, row in chunk:
                    srow = staged.get(row_id)
                    if srow is None:
                        continue  # quarantined (already counted)
                    for ci, cp in enumerate(cplans):
                        value, sval = row[ci], srow[ci]
                        if value is None and sval is None:
                            continue
                        key = (value, sval) if type(value) is str and (sval is None or type(sval) is str) else None
                        hit = caches[ci].get(key) if key is not None else None
                        if hit is None:
                            delta: Counter = Counter()
                            found = _check_cell(value, sval, cp, ctxs[ci], disabled, delta, key_ids)
                            hit = (delta, found)
                            if key is not None and len(caches[ci]) < 20_000:
                                caches[ci][key] = hit
                        if hit[0]:
                            stats.update(hit[0])
                        for info_type in hit[1]:
                            if cp.by_type.get(info_type) == "RETAIN":
                                accepted[(t, cp.name, info_type)] += 1
                            else:
                                unprotected[(t, cp.name, info_type)] += 1

        # ── per-rule action coverage ──
        rule_counts: Counter = Counter()
        unplanned = 0
        for r in conn.execute("SELECT tbl, rule_counts, unplanned FROM transformation_results WHERE run_id = ? AND attempt = ?",
                              (run_id, attempt)):
            unplanned += r["unplanned"]
            for key, n in json.loads(r["rule_counts"]).items():
                col, info_type = key.split("|", 1)
                rule_counts[(r["tbl"], col, info_type)] += n
        cov_bad, cov_rules, cov_values = [], 0, 0
        for r in rules:
            if r["info_type"] in NON_SENSITIVE_TYPES or r["action"] == "RETAIN":
                continue
            cov_rules += 1
            done = rule_counts.get((r["table"], r["column"], r["info_type"]), 0)
            cov_values += done
            if (done < r["findings"]) or (done != r["findings"] and not sample_mode):
                cov_bad.append(f"{r['table']}.{r['column']} {r['info_type']}: {_n(done)} transformed vs {_n(r['findings'])} findings")
        add("action_coverage", "Every approved action was applied", "policy",
            "fail" if cov_bad else "pass",
            f"{cov_rules} protective rule(s) fully applied", f"{_n(cov_values)} value(s)/span(s) transformed",
            "; ".join(cov_bad[:4]) if cov_bad else
            ("Transformed counts match scan findings for every rule." if not sample_mode
             else "Sample-mode scan: transformed counts are at least the sampled findings for every rule."))
        add("unplanned_findings", "No unplanned findings at transform time", "policy",
            "warn" if unplanned else "pass", "0 spans without an approved rule",
            f"{_n(unplanned)} span(s) redacted by default",
            "Spans whose infoType had no approved rule (rows outside the scanned sample) were redacted by default-deny."
            if unplanned else "Every transformed span was covered by an approved rule.")

        add("redaction_markers", "Redaction removed the selected values", "policy",
            "fail" if stats["redact_fail"] else "pass",
            f"{_n(stats['redact'])} redacted value(s)/span(s) carry a marker and no raw text",
            f"{_n(stats['redact'] - stats['redact_fail'])} verified, {_n(stats['redact_fail'])} failed",
            "A raw value is still present where the policy says REDACT." if stats["redact_fail"]
            else "Every redacted value shows [REDACTED] (or NULL) and the raw text is gone.")
        add("mask_recompute", "Masked values match an independent recomputation", "policy",
            "fail" if stats["mask_fail"] else "pass",
            f"{_n(stats['mask'])} masked value(s)/span(s) equal a fresh mask of the source",
            f"{_n(stats['mask'] - stats['mask_fail'])} verified, {_n(stats['mask_fail'])} failed",
            "A staged value differs from the mask of its source value (more characters may be visible than allowed)."
            if stats["mask_fail"]
            else ("Every masked value shows only the characters its infoType is allowed to keep; the rest is *."
                  if stats["mask"] else "No masking action in this plan."))
        add("hmac_recompute", "Pseudonyms recompute exactly (HMAC-SHA256)", "crypto",
            "fail" if stats["hash_fail"] else "pass",
            f"{_n(stats['hash'])} pseudonym(s) equal an independent recomputation",
            f"{_n(stats['hash'] - stats['hash_fail'])} verified, {_n(stats['hash_fail'])} failed",
            "A staged pseudonym does not match the keyed hash of its source value." if stats["hash_fail"]
            else ("Stable, versioned psn:v1 tokens; identical source values map to identical pseudonyms within a join domain."
                  f" Recomputed with HMAC key {key_ids.pseudonym}, the version recorded for this run."
                  if stats["hash"] else "No keyed-hash action in this plan."))
        add("encryption_roundtrip", "Encrypted envelopes decrypt to the source (AES-256-GCM / AES-SIV)", "crypto",
            "fail" if stats["enc_fail"] else "pass",
            f"{_n(stats['enc'])} envelope(s) authenticate and round-trip",
            f"{_n(stats['enc'] - stats['enc_fail'])} verified, {_n(stats['enc_fail'])} failed",
            "An envelope is malformed, failed authentication, names another key than the one recorded for this run "
            "or decrypts to a different value." if stats["enc_fail"]
            else (f"Round-trip verified inside the validation process with key {key_ids.encryption}, the version recorded "
                  "for this run. Outside it, decrypting a value is an audited action of the approver."
                  + (f" {_n(stats['enc_det'])} join-key value(s) use deterministic AES-SIV so equal keys stay equal."
                     if stats["enc_det"] else "")
                  if stats["enc"] else "No encryption action in this plan."))

        # ── type preservation of retained numeric columns ──
        type_bad, type_checked = [], 0
        for t in tables:
            for cp in plan[t]:
                if cp.text or cp.staged_type != cp.declared_type or cp.whole != "RETAIN":
                    continue
                type_checked += 1
                sql = f"SELECT typeof({q(cp.name)}), COUNT(*) FROM {q(t)} GROUP BY 1 ORDER BY 1"
                if src_conn.execute(sql).fetchall() != stg.execute(sql).fetchall():
                    type_bad.append(f"{t}.{cp.name}")
        add("type_preservation", "Retained numeric fields keep their types", "integrity",
            "fail" if type_bad else "pass", f"{type_checked} retained numeric column(s) unchanged in type",
            f"{type_checked - len(type_bad)} of {type_checked} match",
            ("Type drift in: " + ", ".join(type_bad[:6])) if type_bad else "Value types are identical to the source.")
    finally:
        stg.close()
        src_conn.close()

    # ── governance ──
    current_hash = src.snapshot_hash(tables)
    add("source_unchanged", "Source snapshot unchanged", "governance",
        "pass" if current_hash == run["snapshot_hash"] else "fail",
        f"snapshot {run['snapshot_hash'][:12]}…", f"snapshot {current_hash[:12]}…",
        "The source was read-only throughout; its fingerprint equals the one fixed at run creation."
        if current_hash == run["snapshot_hash"] else "The source changed after the run was created; the approval no longer applies.")
    ok, reason = approval_binding_ok(conn, run)
    add("approval_binding", "Approval matches this exact policy, snapshot and destination", "governance",
        "pass" if ok else "fail", f"valid approval for policy v{run['policy_version']}",
        "bound" if ok else "not bound", reason)

    # ── residual ──
    n_unprotected, n_accepted = sum(unprotected.values()), sum(accepted.values())
    add("residual_rescan", "Residual rescan of protected output", "residual",
        "fail" if n_unprotected else "pass",
        "0 unprotected findings from the configured detectors",
        f"{_n(n_unprotected)} unprotected, {_n(n_accepted)} accepted by policy",
        "Sensitive values were detected in staged output that the approved plan does not allow." if n_unprotected
        else "Protected tokens were recognised individually; everything else was rescanned with the same detectors.")

    items = [{"table": k[0], "column": k[1], "info_type": k[2], "count": n, "accepted": False,
              "note": "Detected in staged output but not allowed by the approved plan."}
             for k, n in sorted(unprotected.items())]
    items += [{"table": k[0], "column": k[1], "info_type": k[2], "count": n, "accepted": True,
               "note": "Retained by an explicit, reviewed policy decision (residual risk)."}
              for k, n in sorted(accepted.items())]
    if n_unprotected:
        statement = (f"{_n(n_unprotected)} unprotected finding(s) were detected in the staged output by the configured "
                     "detectors. Publishing is blocked until they are resolved.")
    else:
        statement = ("No unprotected findings detected by the configured detectors in the staged output. "
                     "This is not proof that no personal data remains.")
        if n_accepted:
            statement += f" {_n(n_accepted)} finding(s) are retained by explicit reviewed policy decisions and remain as residual risk."

    failed = [c for c in checks if c["status"] == "fail"]
    warned = [c for c in checks if c["status"] == "warn"]
    status = "failed" if failed else "passed"
    conn.execute("BEGIN IMMEDIATE")
    for i, c in enumerate(checks):
        conn.execute(
            "INSERT INTO validation_checks (run_id, attempt, ord, check_id, label, category, status, expected, actual, detail) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (run_id, attempt, i, c["id"], c["label"], c["category"], c["status"], c["expected"], c["actual"], c["detail"]))
    conn.execute(
        "INSERT OR REPLACE INTO validation_reports (run_id, attempt, status, ran_at, residual_json, quarantine_json, "
        "limitations_json, fault_injected) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (run_id, attempt, status, now_iso(),
         json.dumps({"unprotected_findings": n_unprotected, "accepted_findings": n_accepted, "items": items[:200],
                     "statement": statement}),
         json.dumps({"count": len(quarantine_rows),
                     "items": [{"table": r[0], "row_id": r[1], "reason_code": r[2], "detail": r[3]}
                               for r in quarantine_rows[:200]]}),
         json.dumps(LIMITATIONS), run["fault_injected"]))
    counts = {"passed": len(checks) - len(failed) - len(warned), "failed": len(failed), "warnings": len(warned),
              "total": len(checks)}
    if failed:
        transition(conn, run_id, "VALIDATION_FAILED", expect={"VALIDATING"}, validation_status="failed")
        emit(conn, run_id, "validation.completed", "transform",
             f"Validation FAILED: {len(failed)} of {len(checks)} check(s) failed. Publishing is blocked.",
             level="error", counts=counts)
        audit.log(conn, "validation.failed", run_id, status="blocked", policy_version=run["policy_version"],
                  message="Validation failed (" + ", ".join(c["id"] for c in failed) + "). Publish blocked.",
                  counts=counts)
    else:
        transition(conn, run_id, "READY_TO_PUBLISH", expect={"VALIDATING"}, validation_status="passed")
        emit(conn, run_id, "validation.completed", "transform",
             f"Validation passed: {counts['passed']} of {len(checks)} check(s) passed"
             + (f", {len(warned)} warning(s)" if warned else "") + ". Ready to publish.",
             level="success", counts=counts)
        audit.log(conn, "validation.passed", run_id, policy_version=run["policy_version"],
                  message=f"Validation passed ({counts['passed']} passed, {len(warned)} warning(s)).", counts=counts)
    conn.commit()


_STAT = {"HASH": "hash", "MASK": "mask", "ENCRYPT": "enc", "REDACT": "redact"}


def _residual(text, ctx, disabled) -> tuple[str, ...]:
    if not text or not text.strip():
        return ()
    return tuple(m.info_type for m in detect(text, ctx, disabled))


def _check_cell(value, sval, cp, ctx, disabled, stats: Counter, key_ids=None) -> tuple[str, ...]:
    """Independently rebuild what the staged cell must contain, compare it token by token,
    and return the infoTypes still detectable in the staged cell (residual findings).

    ``key_ids``: the key version the run recorded for this attempt. Pseudonyms and deterministic
    envelopes are recomputed with it, and every envelope must name its encryption key.

    Protected tokens are recognised individually and only where the approved plan puts them;
    everything else in the cell is rescanned with the same detectors."""
    staged_text = as_text(sval) if sval is not None else None
    parts = cell_parts(value, cp, ctx, disabled) if value is not None else None
    if parts is None:                                   # cell is not touched by the plan
        return _residual(blank_tokens(staged_text), ctx, disabled) if staged_text else ()

    whole = cp.whole != "RETAIN"
    tokens = [p for p in parts if p[0] == "tok"]
    expect_null = any(nulls_out(cp, p[2], whole) for p in tokens)
    if expect_null or sval is None:
        ok = expect_null and sval is None
        for p in tokens:
            stats[_STAT[p[2]]] += 1
            if not ok:
                stats[_STAT[p[2]] + "_fail"] += 1
        return () if sval is None else _residual(blank_tokens(staged_text or ""), ctx, disabled)

    text = sval if isinstance(sval, str) else str(sval)
    pos, aligned, blanked = 0, True, []
    for p in parts:
        if p[0] == "lit":
            if aligned and text.startswith(p[1], pos):
                blanked.append(p[1])
                pos += len(p[1])
            else:
                aligned = False
            continue
        _, raw, action, info_type, det, _planned = p
        kind = _STAT[action]
        stats[kind] += 1
        if not aligned:
            stats[kind + "_fail"] += 1
            continue
        if action == "ENCRYPT":
            m = ENC_TOKEN_RE.match(text, pos)
            good = False
            if m:
                enc_id = key_ids.encryption if key_ids else None
                try:
                    good = (enc_id is None or m.group(2) == enc_id) and decrypt_value(m.group()) == raw
                except DecryptionError:
                    good = False
                if good and det:
                    stats["enc_det"] += 1
                    good = m.group() == encrypt_deterministic(raw, enc_id)      # join keys must be deterministic
            if good:
                blanked.append(" " * (m.end() - pos))
                pos = m.end()
            else:
                stats["enc_fail"] += 1
                aligned = False
        else:
            expected = protect_token(action, info_type, raw, det, key_ids)
            if text.startswith(expected, pos):
                blanked.append(" " * len(expected))
                pos += len(expected)
            else:
                stats[kind + "_fail"] += 1
                aligned = False
    if aligned and pos != len(text):
        aligned = False
        last = tokens[-1]
        stats[_STAT[last[2]] + "_fail"] += 1
    if not aligned:
        # The cell is not what the plan produces: trust nothing about it and rescan it in full
        # (only well-formed pseudonym / envelope / marker tokens are skipped).
        return _residual(blank_tokens(text), ctx, disabled)
    return _residual("".join(blanked), ctx, disabled)


def get_report(conn: sqlite3.Connection, run_id: str) -> dict:
    run = load_run(conn, run_id)
    attempt = run["attempt"]
    empty = {
        "run_id": run_id, "attempt": attempt,
        "status": "running" if run["state"] in ("TRANSFORMING", "VALIDATING") else "not_run", "ran_at": None,
        "checks": [], "quarantine": {"count": 0, "items": []},
        "residual": {"unprotected_findings": 0, "accepted_findings": 0, "items": [],
                     "statement": "Validation has not run for the current policy version."},
        "limitations": LIMITATIONS, "fault_injected": bool(run["fault_injected"]),
    }
    report = conn.execute("SELECT * FROM validation_reports WHERE run_id = ? AND attempt = ?", (run_id, attempt)).fetchone()
    if not report or run["validation_status"] in ("not_run", "running"):
        return empty
    rows = conn.execute("SELECT * FROM validation_checks WHERE run_id = ? AND attempt = ? ORDER BY ord", (run_id, attempt)).fetchall()
    return {
        "run_id": run_id, "attempt": attempt, "status": report["status"], "ran_at": report["ran_at"],
        "checks": [{"id": r["check_id"], "label": r["label"], "category": r["category"], "status": r["status"],
                    "expected": r["expected"], "actual": r["actual"], "detail": r["detail"]} for r in rows],
        "quarantine": json.loads(report["quarantine_json"]),
        "residual": json.loads(report["residual_json"]),
        "limitations": json.loads(report["limitations_json"]),
        "fault_injected": bool(report["fault_injected"]),
    }


def summary_counts(conn: sqlite3.Connection, run: sqlite3.Row) -> dict:
    status = run["validation_status"] if run["validation_status"] in ("passed", "failed", "not_run", "running") else "not_run"
    out = {"status": status, "passed": 0, "failed": 0, "warnings": 0, "total": 0}
    if status in ("passed", "failed"):
        for r in conn.execute("SELECT status, COUNT(*) AS n FROM validation_checks WHERE run_id = ? AND attempt = ? GROUP BY status",
                              (run["id"], run["attempt"])):
            key = {"pass": "passed", "fail": "failed", "warn": "warnings"}[r["status"]]
            out[key] = r["n"]
            out["total"] += r["n"]
    return out
