"""Scan & classify job: chunked, cancellable, event-driven. Stores masked evidence only."""
from __future__ import annotations

import json
import threading
from collections import Counter

from . import audit, jobs
from .db import open_meta
from .detectors.engine import SPEC_BY_ID, ColumnContext, as_text, detect, excerpt_for, mask_value, schema_hint
from .enums import SEVERITY_ORDER
from .events import emit
from .settings_store import get_raw as get_settings
from .sources.registry import get_source
from .state import load_run, run_options, run_tables, transition

_CACHE_LIMIT = 20_000
_FINDING_SQL = (
    "INSERT INTO findings (run_id, tbl, col, row_id, locator, info_type, severity, scope, span_start, span_end, "
    "masked_excerpt, excerpt_spans, detector_id, certainty, needs_review, note) "
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
)


def _analyse(value, ctx: ColumnContext, disabled: frozenset[str]):
    """→ list of per-match tuples for a cell, or None when nothing was found."""
    matches = detect(value, ctx, disabled)
    if not matches:
        return None
    s = as_text(value)
    masked = mask_value(s, matches)
    lead = len(s) - len(s.lstrip())
    trail_end = len(s.rstrip())
    out = []
    for i, m in enumerate(matches):
        full = m.start <= lead and m.end >= trail_end
        excerpt, spans = excerpt_for(masked, matches, i)
        out.append((m.info_type, m.severity, "COLUMN" if full else "SPAN", m.start, m.end, excerpt,
                    json.dumps(spans, separators=(",", ":")), m.detector_id, m.certainty,
                    1 if m.needs_review else 0, m.note, 1 if full else 0))
    return out


class _FieldAgg:
    __slots__ = ("findings", "records", "full", "review", "certainty", "detectors", "samples", "severity")

    def __init__(self):
        self.findings = 0
        self.records = 0
        self.full = 0
        self.review = 0
        self.certainty: Counter = Counter()
        self.detectors: set[str] = set()
        self.samples: list[str] = []
        self.severity = "NONE"


def clear_scan_results(conn, run_id: str) -> None:
    conn.execute("DELETE FROM findings WHERE run_id = ?", (run_id,))
    conn.execute("DELETE FROM field_stats WHERE run_id = ?", (run_id,))
    conn.execute("DELETE FROM column_stats WHERE run_id = ?", (run_id,))
    conn.execute(
        "UPDATE run_tables SET scanned_rows = 0, findings = 0, records_with_findings = 0, records_high_risk = 0, "
        "scan_status = 'pending' WHERE run_id = ?", (run_id,))


def scan_job(run_id: str, cancel: threading.Event) -> None:
    conn = open_meta()
    chain = False
    try:
        _scan(conn, run_id, cancel)
        chain = bool(run_options(load_run(conn, run_id)).get("auto_recommend"))
    except jobs.Cancelled:
        conn.rollback()
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("UPDATE run_tables SET scan_status = 'cancelled' WHERE run_id = ? AND scan_status IN ('running', 'pending')",
                     (run_id,))
        transition(conn, run_id, "CANCELLED", failed_stage="scan")
        emit(conn, run_id, "run.cancelled", "scan", "Scan cancelled by the analyst. Partial results are not used.", "warning")
        audit.log(conn, "scan.cancelled", run_id, status="info", message="Scan cancelled before completion.")
        conn.commit()
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        err = jobs.safe_error(exc, "scan")
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("UPDATE run_tables SET scan_status = 'failed' WHERE run_id = ? AND scan_status = 'running'", (run_id,))
        transition(conn, run_id, "FAILED", failed_stage="scan", error_json=json.dumps(err))
        emit(conn, run_id, "run.failed", "scan", err["message"], "error")
        audit.log(conn, "scan.failed", run_id, status="failed", message=err["message"])
        conn.commit()
        raise
    finally:
        conn.close()
    if chain:
        _auto_recommend(run_id, cancel)


def _auto_recommend(run_id: str, cancel: threading.Event) -> None:
    """`auto_recommend`: prepare the protection plan right after a successful scan.
    If that fails the run simply stays SCANNED and the plan can be requested by hand."""
    from . import policy_service
    from .db import meta
    try:
        policy_service.propose(run_id, cancel.is_set)
    except Exception as exc:  # noqa: BLE001 - never echo exception text (could contain data values)
        try:
            with meta(write=True) as conn:
                load_run(conn, run_id)                    # the run may be gone (workspace reset): then say nothing
                emit(conn, run_id, "policy.auto_recommend_failed", "recommend",
                     f"The protection plan could not be prepared automatically ({type(exc).__name__}). "
                     "Request the recommendations again.", "warning")
        except Exception:  # noqa: BLE001
            pass


def _scan(conn, run_id: str, cancel: threading.Event) -> None:
    run = load_run(conn, run_id)
    options = run_options(run)
    tables = run_tables(run)
    settings = get_settings()
    disabled = frozenset(settings["detectors_disabled"])
    hints_off = frozenset(settings.get("metadata_rules_disabled") or [])     # switched-off column-name rules
    chunk_size = max(50, min(int(settings["chunk_size"]), 5000))
    limit = int(options["sample_size"]) if options["scan_mode"] == "sample" and options.get("sample_size") else None
    src = get_source(run["source_id"]).adapter()

    conn.execute("BEGIN IMMEDIATE")
    clear_scan_results(conn, run_id)
    planned = {}
    for t in tables:
        rows = conn.execute("SELECT row_count FROM run_tables WHERE run_id = ? AND name = ?", (run_id, t)).fetchone()[0]
        planned[t] = min(rows, limit) if limit is not None else rows
    records_total = sum(r[0] for r in conn.execute("SELECT row_count FROM run_tables WHERE run_id = ?", (run_id,)))
    to_scan = sum(planned.values())
    emit(conn, run_id, "run.started", "scan",
         f"Scan started: {len(tables)} table(s), {to_scan:,} record(s) to inspect"
         + (f" (sample of first {limit:,} rows per table)" if limit is not None else " (full scan)") + ".",
         counts={"tables": len(tables), "records": to_scan})
    conn.commit()

    fields_total_all = sum(len(src.columns(t)) for t in tables)
    totals = {"scanned": 0, "findings": 0, "records_with": 0, "records_high": 0}
    fields_with: set[tuple[str, str]] = set()
    info_types: set[str] = set()
    review_fields: set[tuple[str, str, str]] = set()
    fields_total = 0

    for t in tables:
        columns = src.columns(t)
        fields_total += len(columns)
        ctxs = [ColumnContext(t, c.name, c.data_type, schema_hint(c.name, hints_off)) for c in columns]
        pk_idx = [i for i, c in enumerate(columns) if c.primary_key]
        pk_i = pk_idx[0] if len(pk_idx) == 1 else None
        caches: list[dict] = [dict() for _ in columns]
        non_null = [0] * len(columns)
        cells_found = [0] * len(columns)
        cells_span = [0] * len(columns)
        aggs: dict[tuple[int, str], _FieldAgg] = {}
        t_scanned = t_findings = t_with = t_high = 0

        conn.execute("BEGIN IMMEDIATE")
        conn.execute("UPDATE run_tables SET scan_status = 'running' WHERE run_id = ? AND name = ?", (run_id, t))
        emit(conn, run_id, "table.scan.started", "scan", f"Scanning table {t} ({planned[t]:,} records).",
             counts={"total": planned[t]}, table=t)
        conn.commit()

        for chunk in src.iter_chunks(t, chunk_size, limit):
            if cancel.is_set():
                raise jobs.Cancelled()
            batch = []
            for row_id, row in chunk:
                row_has = row_high = False
                locator = None
                for ci, value in enumerate(row):
                    if value is None:
                        continue
                    non_null[ci] += 1
                    cache = caches[ci]
                    if type(value) is str:
                        res = cache.get(value, 0)
                        if res == 0:
                            res = _analyse(value, ctxs[ci], disabled)
                            if len(cache) < _CACHE_LIMIT:
                                cache[value] = res
                    else:
                        res = _analyse(value, ctxs[ci], disabled)
                    if not res:
                        continue
                    if locator is None:
                        if pk_i is not None and row[pk_i] is not None and not detect(row[pk_i], ctxs[pk_i], disabled):
                            locator = f"{columns[pk_i].name} = {row[pk_i]}"
                        else:
                            locator = f"row {row_id}"
                    row_has = True
                    col_name = columns[ci].name
                    cells_found[ci] += 1
                    if any(item[2] == "SPAN" for item in res):
                        cells_span[ci] += 1
                    seen_types = set()
                    for (info_type, severity, scope, start, end, excerpt, spans, det, certainty, review, note,
                         full) in res:
                        batch.append((run_id, t, col_name, row_id, locator, info_type, severity, scope, start, end,
                                      excerpt, spans, det, certainty, review, note))
                        if SEVERITY_ORDER[severity] >= 3:
                            row_high = True
                        agg = aggs.get((ci, info_type))
                        if agg is None:
                            agg = aggs[(ci, info_type)] = _FieldAgg()
                        agg.findings += 1
                        agg.full += full
                        agg.review += review
                        agg.certainty[certainty] += 1
                        agg.detectors.add(det)
                        if SEVERITY_ORDER[severity] > SEVERITY_ORDER[agg.severity]:
                            agg.severity = severity
                        if info_type not in seen_types:
                            seen_types.add(info_type)
                            agg.records += 1
                        if len(agg.samples) < 3 and excerpt not in agg.samples:
                            agg.samples.append(excerpt)
                if row_has:
                    t_with += 1
                    if row_high:
                        t_high += 1
            t_scanned += len(chunk)
            t_findings += len(batch)
            for (ci, info_type), agg in aggs.items():
                fields_with.add((t, columns[ci].name))
                info_types.add(info_type)
                if agg.review:
                    review_fields.add((t, columns[ci].name, info_type))

            stats = {
                "records_total": records_total,
                "records_scanned": totals["scanned"] + t_scanned,
                "findings_total": totals["findings"] + t_findings,
                "records_with_findings": totals["records_with"] + t_with,
                "records_with_high_risk": totals["records_high"] + t_high,
                "fields_with_findings": len(fields_with),
                "fields_total": fields_total_all,
                "info_types_detected": len(info_types),
                "needs_review_fields": len(review_fields),
                "planned": to_scan,
            }
            conn.execute("BEGIN IMMEDIATE")
            if batch:
                conn.executemany(_FINDING_SQL, batch)
            conn.execute(
                "UPDATE run_tables SET scanned_rows = ?, findings = ?, records_with_findings = ?, records_high_risk = ? "
                "WHERE run_id = ? AND name = ?", (t_scanned, t_findings, t_with, t_high, run_id, t))
            conn.execute("UPDATE runs SET stats_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
                         (json.dumps(stats), run_id))
            emit(conn, run_id, "table.scan.progress", "scan",
                 f"{t}: {t_scanned:,} of {planned[t]:,} records scanned.",
                 counts={"scanned": t_scanned, "total": planned[t], "findings": t_findings}, table=t)
            emit(conn, run_id, "finding.count.updated", "scan",
                 f"{stats['findings_total']:,} findings in {stats['records_with_findings']:,} records so far.",
                 counts={"findings_total": stats["findings_total"],
                         "records_with_findings": stats["records_with_findings"],
                         "records_scanned": stats["records_scanned"]}, table=t)
            conn.commit()
            if jobs.chunk_hook:
                jobs.chunk_hook(run_id, "scan")

        conn.execute("BEGIN IMMEDIATE")
        for ci, c in enumerate(columns):
            conn.execute(
                "INSERT OR REPLACE INTO column_stats (run_id, tbl, col, ord, data_type, scanned, non_null, "
                "cells_with_findings, cells_with_spans) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (run_id, t, c.name, ci, c.data_type, t_scanned, non_null[ci], cells_found[ci], cells_span[ci]))
        for (ci, info_type), agg in aggs.items():
            conn.execute(
                "INSERT OR REPLACE INTO field_stats (run_id, tbl, col, info_type, severity, findings, records, "
                "full_matches, needs_review, certainty, detector_ids, samples_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (run_id, t, columns[ci].name, info_type, agg.severity, agg.findings, agg.records, agg.full,
                 agg.review, agg.certainty.most_common(1)[0][0], json.dumps(sorted(agg.detectors)),
                 json.dumps(agg.samples)))
        conn.execute("UPDATE run_tables SET scan_status = 'done' WHERE run_id = ? AND name = ?", (run_id, t))
        types_here = sorted({k[1] for k in aggs})
        emit(conn, run_id, "table.scan.completed", "scan",
             f"{t}: {t_findings:,} findings in {t_with:,} of {t_scanned:,} records"
             + (f" · infoTypes: {', '.join(types_here)}" if types_here else " · no findings") + ".",
             level="success", counts={"scanned": t_scanned, "findings": t_findings, "records_with_findings": t_with},
             table=t)
        conn.commit()
        totals["scanned"] += t_scanned
        totals["findings"] += t_findings
        totals["records_with"] += t_with
        totals["records_high"] += t_high

    if cancel.is_set():
        raise jobs.Cancelled()
    stats = {
        "records_total": records_total, "records_scanned": totals["scanned"],
        "findings_total": totals["findings"], "records_with_findings": totals["records_with"],
        "records_with_high_risk": totals["records_high"], "fields_with_findings": len(fields_with),
        "fields_total": fields_total, "info_types_detected": len(info_types),
        "needs_review_fields": len(review_fields), "planned": to_scan,
        "detectors_disabled": sorted(disabled),
        "metadata_rules_disabled": sorted(hints_off),
        "detector_versions": {d: SPEC_BY_ID[d].version for d in SPEC_BY_ID if d not in disabled},
    }
    conn.execute("BEGIN IMMEDIATE")
    transition(conn, run_id, "SCANNED", expect={"SCANNING"}, stats_json=json.dumps(stats))
    coverage = "" if limit is None else f" Sample mode: {totals['scanned']:,} of {records_total:,} records inspected."
    emit(conn, run_id, "scan.completed", "scan",
         f"Scan complete: {totals['findings']:,} findings across {len(info_types)} infoTypes in "
         f"{len(fields_with)} fields.{coverage}", level="success",
         counts={"records_scanned": totals["scanned"], "findings_total": totals["findings"],
                 "records_with_findings": totals["records_with"], "info_types": len(info_types)})
    audit.log(conn, "scan.completed", run_id,
              message=f"Scanned {totals['scanned']:,} of {records_total:,} records; {totals['findings']:,} findings, "
                      f"{len(info_types)} infoTypes, {len(fields_with)} fields.",
              counts={"records_scanned": totals["scanned"], "findings": totals["findings"],
                      "records_with_findings": totals["records_with"], "info_types": len(info_types)})
    conn.commit()
