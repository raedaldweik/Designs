"""Deterministic transformation of an approved plan into an isolated staging database.

Reads the source read-only, applies the approved rule per (table, column, infoType)
to freshly re-detected spans, writes staging, quarantines rows that fail, and then
chains into the validation gate. Nothing here publishes.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from .. import audit, jobs, run_keys
from ..config import get_config
from ..db import open_meta
from ..detectors.engine import ColumnContext, as_text, detect, schema_hint
from ..enums import ACTIONS, NON_SENSITIVE_TYPES, SEVERITY_ORDER
from ..events import emit
from ..policies import is_whole_field, join_key_columns
from ..policy_service import approval_binding_ok, load_rules
from ..sources.adapter import is_text_type, q
from ..sources.registry import get_source
from ..state import load_run, run_tables, transition
from .crypto import REDACTED, KeyIds, active_key_ids, domain_for, encrypt_deterministic, encrypt_value, pseudonym
from .masking import mask_text

_CACHE_LIMIT = 50_000


FIELD = "__FIELD__"          # rule_counts key for whole-field actions


@dataclass
class ColumnPlan:
    name: str
    declared_type: str
    text: bool
    whole: str = "RETAIN"                 # action of the whole-field rule (non-sensitive / residual text / SLM suggestion)
    whole_type: str = "NON_SENSITIVE"     # infoType used when the whole field is masked or hashed
    by_type: dict[str, str] = field(default_factory=dict)
    join_key: bool = False                # primary / foreign key of a declared relationship

    @property
    def staged_type(self) -> str:
        acts = set(self.by_type.values())
        if acts & {"HASH", "ENCRYPT", "REDACT"} or self.whole in ("HASH", "ENCRYPT"):
            return "TEXT"
        if self.text and ("MASK" in acts or self.whole in ("REDACT", "MASK")):
            return "TEXT"
        return self.declared_type


def build_plan(rules: list[dict], columns_by_table: dict[str, list],
               join_keys: set[tuple[str, str]] | None = None) -> dict[str, list[ColumnPlan]]:
    plan: dict[str, list[ColumnPlan]] = {}
    index: dict[tuple[str, str], ColumnPlan] = {}
    join_keys = join_keys or set()
    for table, columns in columns_by_table.items():
        plan[table] = []
        for c in columns:
            cp = ColumnPlan(c.name, c.data_type, is_text_type(c.data_type), join_key=(table, c.name) in join_keys)
            plan[table].append(cp)
            index[(table, c.name)] = cp
    for r in rules:
        cp = index.get((r["table"], r["column"]))
        if cp is None:
            continue
        if is_whole_field(r):
            cp.whole = r["action"]
            cp.whole_type = r["info_type"] if r["info_type"] not in NON_SENSITIVE_TYPES else "NON_SENSITIVE"
        else:
            cp.by_type[r["info_type"]] = r["action"]
    return plan


def plan_for(src, rules: list[dict], run_tables_: list[str], only: list[str] | None = None) -> dict[str, list[ColumnPlan]]:
    """Plan for (some of) a run's tables. Join keys come from the relationships among the run's tables,
    exactly as in the transformation, so previews and validation rebuild cells the same way."""
    return build_plan(rules, {t: src.columns(t) for t in (only or run_tables_)},
                      join_key_columns(src.relationships(run_tables_)))


def staging_path(run_id: str) -> Path:
    return get_config().staging_dir / f"{run_id}.sqlite"


def remove_staging(run_id: str) -> None:
    path = staging_path(run_id)
    for suffix in ("", "-wal", "-shm", "-journal"):
        try:
            os.unlink(str(path) + suffix)
        except OSError:
            pass


def scan_disabled(run: sqlite3.Row) -> frozenset[str]:
    """Detectors that were disabled when this run was scanned (same set is reused later)."""
    try:
        return frozenset(json.loads(run["stats_json"] or "{}").get("detectors_disabled", []))
    except ValueError:
        return frozenset()


def scan_rules_off(run: sqlite3.Row) -> frozenset[str]:
    """Column-name rules that were switched off when this run was scanned (same set is reused later,
    so the transformation and the validation gate see every cell exactly as the scan did)."""
    try:
        return frozenset(json.loads(run["stats_json"] or "{}").get("metadata_rules_disabled", []))
    except ValueError:
        return frozenset()


def protect_token(action: str, info_type: str, raw: str, deterministic: bool, key_ids: KeyIds | None = None) -> str:
    """One protected token for one raw value (the single place the three methods are applied).

    ``key_ids``: the key version to use, i.e. the one a run fixed when its transformation started or
    the one an existing copy was written with. Default: the active version (previews, examples)."""
    if action == "REDACT":
        return REDACTED
    if action == "MASK":
        return mask_text(info_type, raw)
    if action == "HASH":
        return pseudonym(domain_for(info_type), raw, key_ids.pseudonym if key_ids else None)
    enc_id = key_ids.encryption if key_ids else None
    return encrypt_deterministic(raw, enc_id) if deterministic else encrypt_value(raw, enc_id)


def cell_parts(value, cp: ColumnPlan, ctx: ColumnContext, disabled: frozenset[str]):
    """How one non-null cell is rebuilt under the plan.

    → None when the cell is left untouched, else a list of
    ``("lit", text)`` and ``("tok", raw, action, info_type, deterministic_encrypt, planned)``.
    Used by the transformation, the dry-run preview and the validation gate alike."""
    if cp.whole != "RETAIN":
        text = value if isinstance(value, str) else str(value)
        return [("tok", text, cp.whole, cp.whole_type, cp.join_key, True)]
    matches = detect(value, ctx, disabled)
    if not matches:
        return None
    s = as_text(value)
    parts: list[tuple] = []
    pos, changed = 0, False
    for m in matches:
        action = cp.by_type.get(m.info_type)
        planned = action is not None
        if action is None:                            # no approved rule for this infoType → default-deny
            action = "REDACT"
        if action == "RETAIN":
            continue
        if m.start > pos:
            parts.append(("lit", s[pos:m.start]))
        parts.append(("tok", s[m.start:m.end], action, m.info_type,
                      cp.join_key or m.info_type == "CUSTOM_SUBSCRIBER_ID", planned))
        pos, changed = m.end, True
    if not changed:
        return None
    if pos < len(s):
        parts.append(("lit", s[pos:]))
    return parts


def nulls_out(cp: ColumnPlan, action: str, whole: bool) -> bool:
    """Non-text values cannot carry a mask (or a whole-field redaction marker): they become NULL."""
    return (not cp.text) and (action == "MASK" or (whole and action == "REDACT"))


def transform_cell(value, cp: ColumnPlan, ctx: ColumnContext, disabled: frozenset[str], counts: Counter,
                   rule_counts: Counter, key_ids: KeyIds | None = None):
    """→ (new_value, deterministic). Raises on failure (row is then quarantined)."""
    parts = cell_parts(value, cp, ctx, disabled)
    if parts is None:
        return value, True
    whole = cp.whole != "RETAIN"
    deterministic, null_out, out = True, False, []
    for part in parts:
        if part[0] == "lit":
            out.append(part[1])
            continue
        _, raw, action, info_type, det, planned = part
        if not planned:
            counts["UNPLANNED"] += 1
        counts[action] += 1
        rule_counts[(cp.name, FIELD if whole else info_type)] += 1
        if nulls_out(cp, action, whole):
            null_out = True
            continue
        if action == "ENCRYPT" and not det:
            deterministic = False
        out.append(protect_token(action, info_type, raw, det, key_ids))
    if null_out:
        return None, True
    return "".join(out), deterministic


def transform_job(run_id: str, cancel: threading.Event, inject_fault: bool = False,
                  auto_publish: bool = False) -> None:
    from ..validation import run_validation

    conn = open_meta()
    stage = "transform"
    completed = False
    try:
        _transform(conn, run_id, cancel, inject_fault)
        run_validation(conn, run_id, cancel)
        completed = True
    except jobs.Cancelled:
        conn.rollback()
        remove_staging(run_id)
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("UPDATE run_tables SET transform_status = 'cancelled' WHERE run_id = ? AND transform_status IN ('running', 'pending')",
                     (run_id,))
        conn.execute("UPDATE runs SET validation_status = 'not_run' WHERE id = ?", (run_id,))
        transition(conn, run_id, "CANCELLED", failed_stage=stage)
        emit(conn, run_id, "run.cancelled", stage, "Transformation cancelled by the analyst. Staged output was discarded.", "warning")
        audit.log(conn, "transform.cancelled", run_id, status="info", message="Transformation cancelled; staging discarded.")
        conn.commit()
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        err = jobs.safe_error(exc, stage)
        remove_staging(run_id)
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("UPDATE run_tables SET transform_status = 'failed' WHERE run_id = ? AND transform_status = 'running'", (run_id,))
        conn.execute("UPDATE runs SET validation_status = 'not_run' WHERE id = ?", (run_id,))
        transition(conn, run_id, "FAILED", failed_stage=stage, error_json=json.dumps(err))
        emit(conn, run_id, "run.failed", stage, err["message"], "error")
        audit.log(conn, "transform.failed", run_id, status="failed", message=err["message"])
        conn.commit()
        raise
    finally:
        conn.close()
    if completed and auto_publish:
        # "Approve & write": the analyst authorised publication together with the approval.
        # Runs after (and outside) the transform error handling so a publish failure can never
        # be mistaken for a transform failure or discard validated staging.
        from ..destinations import auto_publish_after_validation
        auto_publish_after_validation(run_id, cancel)


def _transform(conn, run_id: str, cancel: threading.Event, inject_fault: bool) -> None:
    from ..settings_store import get_raw as get_settings

    run = load_run(conn, run_id)
    tables = run_tables(run)
    attempt = run["attempt"]
    rules = load_rules(conn, run_id)
    src = get_source(run["source_id"]).adapter()
    columns_by_table = {t: src.columns(t) for t in tables}
    plan = build_plan(rules, columns_by_table, join_key_columns(src.relationships(tables)))
    disabled = scan_disabled(run)
    hints_off = scan_rules_off(run)
    chunk_size = max(50, min(int(get_settings()["chunk_size"]), 5000))
    rows_total = sum(r[0] for r in conn.execute("SELECT row_count FROM run_tables WHERE run_id = ?", (run_id,)))
    # One key version for the whole attempt, fixed now and recorded with the run: pseudonyms do not
    # name their key, so validation, the passport and re-identification read it back from there.
    key_ids = active_key_ids()

    ok, reason = approval_binding_ok(conn, run)
    if not ok:
        raise RuntimeError("stale approval")  # defensive: the API already checked this before queuing

    conn.execute("BEGIN IMMEDIATE")
    conn.execute("DELETE FROM transformation_results WHERE run_id = ? AND attempt = ?", (run_id, attempt))
    run_keys.record(conn, run_id, attempt, key_ids)
    conn.execute("UPDATE run_tables SET transformed_rows = 0, transform_status = 'pending' WHERE run_id = ?", (run_id,))
    emit(conn, run_id, "transform.started", "transform",
         f"Applying approved policy v{run['policy_version']} to {rows_total:,} record(s) in {len(tables)} table(s) → staging.",
         counts={"rows_total": rows_total, "tables": len(tables)})
    audit.log(conn, "transform.started", run_id, policy_version=run["policy_version"],
              message=f"Transformation attempt {attempt} started under approved policy v{run['policy_version']}.",
              counts={"rows_total": rows_total, "attempt": attempt})
    conn.commit()

    get_config().ensure_dirs()
    remove_staging(run_id)
    stg = sqlite3.connect(str(staging_path(run_id)))
    try:
        stg.execute("PRAGMA synchronous=OFF")
        stg.execute("CREATE TABLE _quarantine (tbl TEXT NOT NULL, row_id INTEGER NOT NULL, reason_code TEXT NOT NULL, detail TEXT NOT NULL)")
        totals: Counter = Counter()
        processed_all = quarantined_all = 0

        for t in tables:
            columns = columns_by_table[t]
            cplans = plan[t]
            ctxs = [ColumnContext(t, c.name, c.data_type, schema_hint(c.name, hints_off)) for c in columns]
            ddl = ", ".join(f"{q(cp.name)} {cp.staged_type}" for cp in cplans)
            stg.execute(f"CREATE TABLE {q(t)} ({ddl})")
            insert_sql = (f"INSERT INTO {q(t)} (rowid, {', '.join(q(c.name) for c in columns)}) "
                          f"VALUES (?, {', '.join('?' * len(columns))})")
            table_total = conn.execute("SELECT row_count FROM run_tables WHERE run_id = ? AND name = ?", (run_id, t)).fetchone()[0]
            counts: Counter = Counter()
            rule_counts: Counter = Counter()
            caches: list[dict] = [dict() for _ in columns]
            read = written = quarantined = 0

            conn.execute("BEGIN IMMEDIATE")
            conn.execute("UPDATE run_tables SET transform_status = 'running' WHERE run_id = ? AND name = ?", (run_id, t))
            conn.commit()

            for chunk in src.iter_chunks(t, chunk_size):
                if cancel.is_set():
                    raise jobs.Cancelled()
                out_rows, bad = [], []
                for row_id, row in chunk:
                    try:
                        out = list(row)
                        for ci, value in enumerate(row):
                            if value is None:
                                continue
                            cp = cplans[ci]
                            if type(value) is str:
                                hit = caches[ci].get(value)
                                if hit is not None:
                                    out[ci] = hit[0]
                                    counts.update(hit[1])
                                    rule_counts.update(hit[2])
                                    continue
                                c1, r1 = Counter(), Counter()
                                new_value, deterministic = transform_cell(value, cp, ctxs[ci], disabled, c1, r1, key_ids)
                                counts.update(c1)
                                rule_counts.update(r1)
                                if deterministic and len(caches[ci]) < _CACHE_LIMIT:
                                    caches[ci][value] = (new_value, c1, r1)
                                out[ci] = new_value
                            else:
                                out[ci], _ = transform_cell(value, cp, ctxs[ci], disabled, counts, rule_counts, key_ids)
                        out_rows.append((row_id, *out))
                    except Exception as exc:  # noqa: BLE001 - isolate the failing record, never drop it silently
                        bad.append((t, row_id, type(exc).__name__,
                                    "Record could not be transformed and was withheld from staging."))
                if out_rows:
                    stg.executemany(insert_sql, out_rows)
                if bad:
                    stg.executemany("INSERT INTO _quarantine VALUES (?, ?, ?, ?)", bad)
                stg.commit()
                read += len(chunk)
                written += len(out_rows)
                quarantined += len(bad)
                running = totals + counts
                tj = {"rows_processed": processed_all + read, "rows_total": rows_total,
                      "action_counts": {a: running.get(a, 0) for a in ACTIONS},
                      "quarantined": quarantined_all + quarantined, "unplanned": running.get("UNPLANNED", 0),
                      "attempt": attempt}
                conn.execute("BEGIN IMMEDIATE")
                conn.execute("UPDATE run_tables SET transformed_rows = ? WHERE run_id = ? AND name = ?", (written, run_id, t))
                conn.execute("UPDATE runs SET transform_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
                             (json.dumps(tj), run_id))
                emit(conn, run_id, "transform.progress", "transform",
                     f"{t}: {read:,} of {table_total:,} records written to staging.",
                     counts={"processed": read, "total": table_total, "rows_processed": processed_all + read,
                             "rows_total": rows_total, "quarantined": quarantined_all + quarantined}, table=t)
                conn.commit()
                if jobs.chunk_hook:
                    jobs.chunk_hook(run_id, "transform")

            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "INSERT OR REPLACE INTO transformation_results (run_id, attempt, tbl, rows_read, rows_written, "
                "rows_quarantined, action_counts, rule_counts, unplanned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (run_id, attempt, t, read, written, quarantined,
                 json.dumps({a: counts.get(a, 0) for a in ACTIONS}),
                 json.dumps({f"{k[0]}|{k[1]}": v for k, v in rule_counts.items()}), counts.get("UNPLANNED", 0)))
            conn.execute("UPDATE run_tables SET transform_status = 'done', transformed_rows = ? WHERE run_id = ? AND name = ?",
                         (written, run_id, t))
            parts = [f"{counts.get(a, 0):,} {word}" for a, word in
                     (("HASH", "hashed"), ("MASK", "masked"), ("ENCRYPT", "encrypted"), ("REDACT", "redacted"))
                     if counts.get(a, 0)]
            emit(conn, run_id, "table.transform.completed", "transform",
                 f"{t}: {written:,} records staged" + (f" ({', '.join(parts)})" if parts else " (no changes needed)")
                 + (f"; {quarantined} quarantined" if quarantined else "") + ".",
                 level="warning" if quarantined else "success",
                 counts={"written": written, "quarantined": quarantined, **{a.lower(): counts.get(a, 0) for a in ACTIONS}},
                 table=t)
            conn.commit()
            totals.update(counts)
            processed_all += read
            quarantined_all += quarantined

        fault_note = None
        if inject_fault:
            fault_note = _inject_fault(stg, src, rules, tables)
        stg.commit()
    finally:
        stg.close()

    if cancel.is_set():
        raise jobs.Cancelled()
    tj = {"rows_processed": processed_all, "rows_total": rows_total,
          "action_counts": {a: totals.get(a, 0) for a in ACTIONS}, "quarantined": quarantined_all,
          "unplanned": totals.get("UNPLANNED", 0), "attempt": attempt}
    conn.execute("BEGIN IMMEDIATE")
    if fault_note:
        conn.execute("UPDATE runs SET fault_injected = 1 WHERE id = ?", (run_id,))
        emit(conn, run_id, "transform.fault_injected", "transform", fault_note, level="warning", counts={"values": 3})
        audit.log(conn, "transform.fault_injected", run_id, status="info", message=fault_note, counts={"values": 3})
    transition(conn, run_id, "VALIDATING", expect={"TRANSFORMING"}, transform_json=json.dumps(tj),
               validation_status="running")
    emit(conn, run_id, "transform.completed", "transform",
         f"Transformation complete: {processed_all:,} records staged · {totals.get('HASH', 0):,} hashed, "
         f"{totals.get('MASK', 0):,} masked, {totals.get('ENCRYPT', 0):,} encrypted"
         + (f", {totals.get('REDACT', 0):,} redacted" if totals.get("REDACT", 0) else "") + " values"
         + (f" · {quarantined_all} quarantined" if quarantined_all else "") + ".",
         level="success", counts={"rows_processed": processed_all, "quarantined": quarantined_all,
                                  **{a.lower(): totals.get(a, 0) for a in ACTIONS}})
    audit.log(conn, "transform.completed", run_id, policy_version=run["policy_version"],
              message=f"Staged {processed_all:,} records (attempt {attempt}).",
              counts={"rows": processed_all, "quarantined": quarantined_all,
                      **{a.lower(): totals.get(a, 0) for a in ACTIONS}})
    conn.commit()


def _inject_fault(stg: sqlite3.Connection, src, rules: list[dict], tables: list[str]) -> str | None:
    """Validation self-test: deliberately restore three raw values in staging so the validation gate fails."""
    candidates = [r for r in rules if r["scope"] == "COLUMN" and not is_whole_field(r)
                  and r["action"] != "RETAIN" and r["table"] in tables and is_text_type(r.get("col_type", "TEXT"))]
    candidates.sort(key=lambda r: (-SEVERITY_ORDER[r["severity"]], tables.index(r["table"]), r["column"]))
    for rule in candidates:
        t, col = rule["table"], rule["column"]
        conn = src.connect()
        try:
            rows = conn.execute(
                f"SELECT rowid, {q(col)} FROM {q(t)} WHERE {q(col)} IS NOT NULL ORDER BY rowid LIMIT 3").fetchall()
        finally:
            conn.close()
        if len(rows) < 1:
            continue
        for row_id, raw in rows:
            stg.execute(f"UPDATE {q(t)} SET {q(col)} = ? WHERE rowid = ?", (raw, row_id))
        return (f"Validation self-test: {len(rows)} raw value(s) were deliberately restored in staging "
                f"({t}.{col}) to confirm that the validation gate blocks publishing.")
    return None
