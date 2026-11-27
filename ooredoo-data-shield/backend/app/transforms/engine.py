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

from .. import audit, jobs
from ..config import get_config
from ..db import open_meta
from ..detectors.engine import ColumnContext, as_text, detect, schema_hint
from ..enums import ACTIONS, NON_SENSITIVE_TYPES, SEVERITY_ORDER
from ..events import emit
from ..policy_service import approval_binding_ok, load_rules
from ..sources.adapter import is_text_type, q
from ..sources.registry import get_source
from ..state import load_run, run_tables, transition
from .crypto import REDACTED, domain_for, encrypt_value, pseudonym

_CACHE_LIMIT = 50_000


@dataclass
class ColumnPlan:
    name: str
    declared_type: str
    text: bool
    whole: str = "RETAIN"                 # action of the NON_SENSITIVE / FREE_TEXT rule
    by_type: dict[str, str] = field(default_factory=dict)

    @property
    def staged_type(self) -> str:
        if any(a != "RETAIN" for a in self.by_type.values()) or self.whole in ("HASH", "ENCRYPT"):
            return "TEXT"
        if self.whole == "REDACT" and self.text:
            return "TEXT"
        return self.declared_type


def build_plan(rules: list[dict], columns_by_table: dict[str, list]) -> dict[str, list[ColumnPlan]]:
    plan: dict[str, list[ColumnPlan]] = {}
    index: dict[tuple[str, str], ColumnPlan] = {}
    for table, columns in columns_by_table.items():
        plan[table] = []
        for c in columns:
            cp = ColumnPlan(c.name, c.data_type, is_text_type(c.data_type))
            plan[table].append(cp)
            index[(table, c.name)] = cp
    for r in rules:
        cp = index.get((r["table"], r["column"]))
        if cp is None:
            continue
        if r["info_type"] in NON_SENSITIVE_TYPES:
            cp.whole = r["action"]
        else:
            cp.by_type[r["info_type"]] = r["action"]
    return plan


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


def transform_cell(value, cp: ColumnPlan, ctx: ColumnContext, disabled: frozenset[str], counts: Counter,
                   rule_counts: Counter):
    """→ (new_value, deterministic). Raises on failure (row is then quarantined)."""
    if cp.whole == "REDACT":
        counts["REDACT"] += 1
        rule_counts[(cp.name, "__FIELD__")] += 1
        return (REDACTED if cp.text else None), True
    matches = detect(value, ctx, disabled)
    if cp.whole in ("HASH", "ENCRYPT"):
        text = value if isinstance(value, str) else str(value)
        counts[cp.whole] += 1
        rule_counts[(cp.name, "__FIELD__")] += 1
        if cp.whole == "HASH":
            return pseudonym("generic", text), True
        return encrypt_value(text), False
    if not matches:
        return value, True
    s = as_text(value)
    deterministic, changed = True, False
    for m in reversed(matches):                       # right-to-left keeps earlier offsets valid
        action = cp.by_type.get(m.info_type)
        if action is None:                            # no approved rule for this infoType → default-deny
            action = "REDACT"
            counts["UNPLANNED"] += 1
        if action == "RETAIN":
            continue
        raw = s[m.start:m.end]
        if action == "REDACT":
            token = REDACTED
        elif action == "HASH":
            token = pseudonym(domain_for(m.info_type), raw)
        else:
            token = encrypt_value(raw)
            deterministic = False
        s = s[:m.start] + token + s[m.end:]
        changed = True
        counts[action] += 1
        rule_counts[(cp.name, m.info_type)] += 1
    return (s if changed else value), deterministic


def transform_job(run_id: str, cancel: threading.Event, inject_fault: bool = False) -> None:
    from ..validation import run_validation

    conn = open_meta()
    stage = "transform"
    try:
        _transform(conn, run_id, cancel, inject_fault)
        run_validation(conn, run_id, cancel)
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


def _transform(conn, run_id: str, cancel: threading.Event, inject_fault: bool) -> None:
    from ..settings_store import get_raw as get_settings

    run = load_run(conn, run_id)
    tables = run_tables(run)
    attempt = run["attempt"]
    rules = load_rules(conn, run_id)
    src = get_source(run["source_id"]).adapter()
    columns_by_table = {t: src.columns(t) for t in tables}
    plan = build_plan(rules, columns_by_table)
    disabled = scan_disabled(run)
    chunk_size = max(50, min(int(get_settings()["chunk_size"]), 5000))
    rows_total = sum(r[0] for r in conn.execute("SELECT row_count FROM run_tables WHERE run_id = ?", (run_id,)))

    ok, reason = approval_binding_ok(conn, run)
    if not ok:
        raise RuntimeError("stale approval")  # defensive: the API already checked this before queuing

    conn.execute("BEGIN IMMEDIATE")
    conn.execute("DELETE FROM transformation_results WHERE run_id = ? AND attempt = ?", (run_id, attempt))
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
            ctxs = [ColumnContext(t, c.name, c.data_type, schema_hint(c.name)) for c in columns]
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
                                new_value, deterministic = transform_cell(value, cp, ctxs[ci], disabled, c1, r1)
                                counts.update(c1)
                                rule_counts.update(r1)
                                if deterministic and len(caches[ci]) < _CACHE_LIMIT:
                                    caches[ci][value] = (new_value, c1, r1)
                                out[ci] = new_value
                            else:
                                out[ci], _ = transform_cell(value, cp, ctxs[ci], disabled, counts, rule_counts)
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
            parts = [f"{counts.get(a, 0):,} {a.lower()}" for a in ("REDACT", "HASH", "ENCRYPT") if counts.get(a, 0)]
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
         f"Transformation complete: {processed_all:,} records staged · {totals.get('REDACT', 0):,} redacted, "
         f"{totals.get('HASH', 0):,} hashed, {totals.get('ENCRYPT', 0):,} encrypted values"
         + (f" · {quarantined_all} quarantined" if quarantined_all else "") + ".",
         level="success", counts={"rows_processed": processed_all, "quarantined": quarantined_all,
                                  **{a.lower(): totals.get(a, 0) for a in ACTIONS}})
    audit.log(conn, "transform.completed", run_id, policy_version=run["policy_version"],
              message=f"Staged {processed_all:,} records (attempt {attempt}).",
              counts={"rows": processed_all, "quarantined": quarantined_all,
                      **{a.lower(): totals.get(a, 0) for a in ACTIONS}})
    conn.commit()


def _inject_fault(stg: sqlite3.Connection, src, rules: list[dict], tables: list[str]) -> str | None:
    """DEMO ONLY: deliberately restore three raw values in staging so the validation gate fails."""
    candidates = [r for r in rules if r["scope"] == "COLUMN" and r["info_type"] not in NON_SENSITIVE_TYPES
                  and r["action"] != "RETAIN" and r["table"] in tables]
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
        return (f"Demo fault injection: {len(rows)} raw value(s) were deliberately restored in staging "
                f"({t}.{col}) to demonstrate that the validation gate blocks publishing.")
    return None
