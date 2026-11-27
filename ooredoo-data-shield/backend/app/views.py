"""Read models: schema, masked previews, findings, before/after comparison."""
from __future__ import annotations

import json
import sqlite3

from . import audit
from .db import meta
from .destinations import column_actions
from .detectors.engine import SPECS, SPEC_BY_ID, ColumnContext, as_text, detect, mask_value, schema_hint
from .enums import CUSTOM_TYPES, INFO_LABELS, NON_SENSITIVE_TYPES, SEVERITY_ORDER
from .errors import ApiError
from .policies import output_type
from .policy_service import load_rules
from .settings_store import get_raw as get_settings
from .sources.adapter import open_readonly, q
from .sources.registry import SourceRecord, get_source
from .state import load_run, run_options, run_tables
from .transforms.crypto import DOMAIN_TO_INFO, PSN_TOKEN_RE, TOKEN_RE, shorten_token
from .transforms.engine import build_plan, scan_disabled, staging_path


def _disabled() -> frozenset[str]:
    return frozenset(get_settings()["detectors_disabled"])


def detector_info(det_id: str) -> dict:
    spec = SPEC_BY_ID.get(det_id)
    if not spec:
        return {"id": det_id, "version": "?", "kind": "pattern", "label": det_id}
    return {"id": spec.id, "version": spec.version, "kind": spec.kind, "label": spec.label}


# ───────────────────────── schema ─────────────────────────

def table_schema(record: SourceRecord, table: str, run_id: str | None) -> dict:
    src = record.adapter()
    src.require_table(table)
    columns = src.columns(table)
    fks = {fk["from_column"]: fk for fk in src.foreign_keys(table)}
    classified, by_col = False, {}
    if run_id:
        with meta() as conn:
            run = load_run(conn, run_id)
            if run["source_id"] != record.id:
                raise ApiError(422, "VALIDATION_ERROR", "The run does not belong to this source.")
            done = conn.execute("SELECT scan_status FROM run_tables WHERE run_id = ? AND name = ?", (run_id, table)).fetchone()
            if done and done["scan_status"] == "done":
                classified = True
                for r in conn.execute("SELECT * FROM field_stats WHERE run_id = ? AND tbl = ?", (run_id, table)):
                    by_col.setdefault(r["col"], []).append(r)
    out_cols = []
    for c in columns:
        classification = None
        if classified:
            stats = sorted(by_col.get(c.name, []), key=lambda s: (-SEVERITY_ORDER[s["severity"]], -s["findings"]))
            if stats:
                span = any(s["full_matches"] < 0.9 * s["findings"] for s in stats)
                classification = {
                    "info_types": [{"info_type": s["info_type"], "findings": s["findings"], "severity": s["severity"]}
                                   for s in stats],
                    "findings": sum(s["findings"] for s in stats),
                    "records": max(s["records"] for s in stats),
                    "scope": "SPAN" if span else "COLUMN",
                }
            else:
                classification = {"info_types": [], "findings": 0, "records": 0, "scope": "NONE"}
        fk = fks.get(c.name)
        out_cols.append({
            "name": c.name, "display_name": src.column_display(table, c.name), "data_type": c.data_type,
            "nullable": c.nullable, "primary_key": c.primary_key,
            "foreign_key": {"table": fk["to_table"], "column": fk["to_column"]} if fk else None,
            "schema_hint": schema_hint(c.name), "classification": classification,
        })
    rels = [r for r in src.relationships() if table in (r["from_table"], r["to_table"])]
    return {"source_id": record.id, "table": table, "display_name": src.table_display(table),
            "row_count": src.row_count(table), "columns": out_cols, "relationships": rels, "classified": classified}


# ───────────────────────── preview ─────────────────────────

def _preview_cell(value, ctx: ColumnContext, disabled: frozenset[str], reveal: bool) -> dict:
    if value is None:
        return {"value": None, "spans": [], "masked": False}
    matches = detect(value, ctx, disabled)
    if not matches:
        return {"value": value if isinstance(value, (int, float, str)) else str(value), "spans": [], "masked": False}
    s = as_text(value)
    spans = [{"start": m.start, "end": m.end, "info_type": m.info_type, "severity": m.severity} for m in matches]
    return {"value": s if reveal else mask_value(s, matches), "spans": spans, "masked": not reveal}


def preview_page(record: SourceRecord, table: str, page: int, page_size: int, reveal: bool, search: str,
                 sort: str, order: str) -> dict:
    src = record.adapter()
    src.require_table(table)
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 100))
    columns = src.columns(table)
    rows, filtered, total = src.page(table, page, page_size, (search or "").strip()[:100], sort or "", order or "asc")
    ctxs = [ColumnContext(table, c.name, c.data_type, schema_hint(c.name)) for c in columns]
    disabled = _disabled()
    out_rows = [{"row_id": r[0], "cells": [_preview_cell(v, ctxs[i], disabled, reveal) for i, v in enumerate(r[1:])]}
                for r in rows]
    if reveal:
        audit.log_now("preview.revealed", status="info",
                      message=f"Demo-only reveal of unmasked source preview: {record.name} · {table} · page {page} ({len(out_rows)} rows).",
                      counts={"rows": len(out_rows)})
    return {
        "table": table, "page": page, "page_size": page_size, "total_rows": total, "filtered_rows": filtered,
        "revealed": bool(reveal),
        "columns": [{"name": c.name, "display_name": src.column_display(table, c.name), "data_type": c.data_type}
                    for c in columns],
        "rows": out_rows,
    }


# ───────────────────────── findings ─────────────────────────

def _finding(row: sqlite3.Row) -> dict:
    return {
        "id": f"f_{row['id']}", "table": row["tbl"], "column": row["col"], "row_id": row["row_id"],
        "record_locator": row["locator"], "info_type": row["info_type"], "severity": row["severity"],
        "scope": row["scope"], "span_start": row["span_start"], "span_end": row["span_end"],
        "masked_excerpt": row["masked_excerpt"], "excerpt_spans": json.loads(row["excerpt_spans"]),
        "detector": detector_info(row["detector_id"]), "certainty": row["certainty"],
        "needs_review": bool(row["needs_review"]), "note": row["note"],
    }


def findings_page(run_id: str, filters: dict, page: int, page_size: int) -> dict:
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 200))
    where, params = ["run_id = ?"], [run_id]
    for key, col in (("table", "tbl"), ("column", "col"), ("info_type", "info_type"), ("severity", "severity"),
                     ("scope", "scope")):
        if filters.get(key):
            where.append(f"{col} = ?")
            params.append(filters[key])
    if filters.get("needs_review") is not None:
        where.append("needs_review = ?")
        params.append(1 if filters["needs_review"] else 0)
    clause = " AND ".join(where)
    with meta() as conn:
        load_run(conn, run_id)
        total = conn.execute(f"SELECT COUNT(*) FROM findings WHERE {clause}", params).fetchone()[0]
        rows = conn.execute(f"SELECT * FROM findings WHERE {clause} ORDER BY id LIMIT ? OFFSET ?",
                            [*params, page_size, (page - 1) * page_size]).fetchall()
    return {"page": page, "page_size": page_size, "total": total, "findings": [_finding(r) for r in rows]}


def get_finding(conn: sqlite3.Connection, run_id: str, finding_id: str) -> dict | None:
    try:
        numeric = int(str(finding_id).removeprefix("f_"))
    except ValueError:
        return None
    row = conn.execute("SELECT * FROM findings WHERE id = ? AND run_id = ?", (numeric, run_id)).fetchone()
    return _finding(row) if row else None


_HIGHLIGHT_ORDER = ("EMAIL_ADDRESS", "CUSTOM_SUBSCRIBER_ID", "PHONE_NUMBER", "CUSTOM_QATAR_ID",
                    "CREDIT_CARD_NUMBER", "PERSON_NAME", "LOCATION", "IP_ADDRESS", "DATE_OF_BIRTH", "UNKNOWN_REVIEW")


def findings_summary(run_id: str) -> dict:
    with meta() as conn:
        run = load_run(conn, run_id)
        tables = conn.execute("SELECT * FROM run_tables WHERE run_id = ? ORDER BY ord", (run_id,)).fetchall()
        fields = conn.execute("SELECT * FROM field_stats WHERE run_id = ?", (run_id,)).fetchall()
        cols = conn.execute("SELECT tbl, col FROM column_stats WHERE run_id = ?", (run_id,)).fetchall()
        review = conn.execute("SELECT COUNT(*) FROM findings WHERE run_id = ? AND needs_review = 1", (run_id,)).fetchone()[0]
        highlights = []
        for info_type in _HIGHLIGHT_ORDER:
            row = conn.execute(
                "SELECT * FROM findings WHERE run_id = ? AND scope = 'SPAN' AND info_type = ? ORDER BY id LIMIT 1",
                (run_id, info_type)).fetchone()
            if row:
                highlights.append(_finding(row))
            if len(highlights) >= 6:
                break
    stats = json.loads(run["stats_json"]) if run["stats_json"] else {}
    options = run_options(run)
    total_findings = sum(t["findings"] for t in tables)
    by_type: dict[str, dict] = {}
    for f in fields:
        e = by_type.setdefault(f["info_type"], {"findings": 0, "records": 0, "fields": 0, "severity": "NONE"})
        e["findings"] += f["findings"]
        e["records"] += f["records"]
        e["fields"] += 1
        if SEVERITY_ORDER[f["severity"]] > SEVERITY_ORDER[e["severity"]]:
            e["severity"] = f["severity"]
    by_info_type = sorted(
        ({"info_type": k, "label": INFO_LABELS.get(k, k), "severity": v["severity"], "custom": k in CUSTOM_TYPES,
          "findings": v["findings"], "records": v["records"], "fields": v["fields"],
          "share": round(v["findings"] / total_findings, 6) if total_findings else 0.0}
         for k, v in by_type.items()),
        key=lambda x: (-x["findings"], x["info_type"]))
    disabled = set(stats.get("detectors_disabled", [])) if stats else set(get_settings()["detectors_disabled"])
    records_total = sum(t["row_count"] for t in tables)
    scanned = sum(t["scanned_rows"] for t in tables)
    mode = options.get("scan_mode", "full")
    if not scanned:
        note = "Scan has not run yet."
    elif mode == "sample":
        note = (f"Sample mode: the first {options.get('sample_size'):,} rows of each table were inspected "
                f"({scanned:,} of {records_total:,} records). Unscanned rows may contain sensitive data.")
    elif scanned < records_total:
        note = f"Scan in progress or incomplete: {scanned:,} of {records_total:,} records inspected so far."
    else:
        note = f"Full scan: every one of the {records_total:,} records in the selected tables was inspected."
    return {
        "totals": {
            "records_total": records_total, "records_scanned": scanned, "findings": total_findings,
            "records_with_findings": sum(t["records_with_findings"] for t in tables),
            "records_with_high_risk": sum(t["records_high_risk"] for t in tables),
            "fields_with_findings": len({(f["tbl"], f["col"]) for f in fields}),
            "fields_total": len(cols) or stats.get("fields_total", 0),
            "info_types": len(by_type), "needs_review": review,
        },
        "by_info_type": by_info_type,
        "by_table": [{"table": t["name"], "rows": t["row_count"], "scanned": t["scanned_rows"],
                      "findings": t["findings"], "records_with_findings": t["records_with_findings"],
                      "status": t["scan_status"]} for t in tables],
        "by_field": sorted(
            ({"table": f["tbl"], "column": f["col"], "info_type": f["info_type"], "severity": f["severity"],
              "scope": "COLUMN" if f["full_matches"] >= 0.9 * f["findings"] else "SPAN",
              "findings": f["findings"], "records": f["records"]} for f in fields),
            key=lambda x: (-SEVERITY_ORDER[x["severity"]], -x["findings"], x["table"], x["column"])),
        "free_text_highlights": highlights,
        "detectors": [{"id": s.id, "version": s.version, "kind": s.kind, "label": s.label, "info_type": s.info_type,
                       "custom": s.custom, "description": s.description} for s in SPECS if s.id not in disabled],
        "coverage": {"mode": mode, "rows_scanned": scanned, "rows_total": records_total, "note": note},
    }


# ───────────────────────── comparison ─────────────────────────

def _protected_cell(staged, source_value, cp, ctx: ColumnContext, disabled: frozenset[str]) -> dict:
    if staged is None:
        action = "REDACT" if (source_value is not None and cp.whole == "REDACT") else "RETAIN"
        return {"value": None, "display": None, "action": action, "tokens": []}
    if not isinstance(staged, str):
        return {"value": staged, "display": str(staged), "action": "RETAIN", "tokens": []}
    found = list(TOKEN_RE.finditer(staged))
    if not found:
        return {"value": staged, "display": staged, "action": "RETAIN", "tokens": []}
    # infoTypes of the transformed spans, left to right, re-derived from the source cell
    source_types: list[str] = []
    if source_value is not None and cp.whole == "RETAIN":
        for m in detect(source_value, ctx, disabled):
            if cp.by_type.get(m.info_type, "REDACT") != "RETAIN":
                source_types.append(m.info_type)
    aligned = len(source_types) == len(found)
    parts, tokens, pos, out_len = [], [], 0, 0
    for i, tm in enumerate(found):
        before = staged[pos:tm.start()]
        parts.append(before)
        out_len += len(before)
        text = tm.group()
        action = "ENCRYPT" if tm.lastgroup == "enc" else "HASH" if tm.lastgroup == "psn" else "REDACT"
        short = shorten_token(text)
        if aligned:
            info_type = source_types[i]
        elif action == "HASH":
            pm = PSN_TOKEN_RE.fullmatch(text)
            info_type = DOMAIN_TO_INFO.get(pm.group(1), "NON_SENSITIVE") if pm else "NON_SENSITIVE"
        else:
            info_type = "FREE_TEXT" if cp.whole != "RETAIN" else "UNKNOWN_REVIEW"
        if cp.whole != "RETAIN":
            info_type = "FREE_TEXT" if cp.by_type else "NON_SENSITIVE"
        tokens.append({"start": out_len, "end": out_len + len(short), "action": action, "info_type": info_type})
        parts.append(short)
        out_len += len(short)
        pos = tm.end()
    parts.append(staged[pos:])
    whole = len(found) == 1 and found[0].start() == 0 and found[0].end() == len(staged)
    return {"value": staged, "display": "".join(parts), "action": tokens[0]["action"] if whole else "MIXED",
            "tokens": tokens}


def comparison(run_id: str, table: str | None, page: int, page_size: int, reveal: bool) -> dict:
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 100))
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
    tables = run_tables(run)
    target = table or tables[0]
    if target not in tables:
        raise ApiError(404, "NOT_FOUND", "Table was not found in this run.")
    record = get_source(run["source_id"])
    src = record.adapter()
    columns = src.columns(target)
    actions = column_actions(rules)
    info_by_col: dict[str, list[str]] = {}
    out_by_col: dict[str, str] = {}
    for r in rules:
        if r["table"] != target:
            continue
        if r["info_type"] not in NON_SENSITIVE_TYPES:
            info_by_col.setdefault(r["column"], []).append(r["info_type"])
        if r["column"] not in out_by_col or r["info_type"] not in NON_SENSITIVE_TYPES:
            out_by_col.setdefault(r["column"], output_type(r))
    col_meta = [{
        "name": c.name, "data_type": c.data_type, "action": actions.get((target, c.name), "RETAIN"),
        "info_types": info_by_col.get(c.name, []),
        "output_type": ("TEXT · mixed inline tokens" if actions.get((target, c.name)) == "MIXED"
                        else out_by_col.get(c.name, f"{c.data_type} · unchanged")),
    } for c in columns]
    stg = staging_path(run_id)
    available = stg.exists() and run["state"] in (
        "TRANSFORMING", "VALIDATING", "VALIDATION_FAILED", "READY_TO_PUBLISH", "PUBLISHING", "PUBLISHED")
    base = {"available": bool(available), "table": target, "tables": tables, "page": page, "page_size": page_size,
            "total_rows": src.row_count(target), "revealed": bool(reveal), "columns": col_meta, "rows": []}
    if not available:
        return base
    disabled = scan_disabled(run)
    plan = build_plan(rules, {target: columns})[target]
    ctxs = [ColumnContext(target, c.name, c.data_type, schema_hint(c.name)) for c in columns]
    sconn = open_readonly(stg)
    try:
        if not sconn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?", (target,)).fetchone():
            return {**base, "available": False}
        col_sql = ", ".join(q(c.name) for c in columns)
        staged_rows = sconn.execute(
            f"SELECT rowid, {col_sql} FROM {q(target)} ORDER BY rowid LIMIT ? OFFSET ?",
            (page_size, (page - 1) * page_size)).fetchall()
        base["total_rows"] = sconn.execute(f"SELECT COUNT(*) FROM {q(target)}").fetchone()[0]
    finally:
        sconn.close()
    originals = src.rows_by_ids(target, [r[0] for r in staged_rows])
    rows = []
    for r in staged_rows:
        row_id, staged = r[0], r[1:]
        original = originals.get(row_id, tuple([None] * len(columns)))
        rows.append({
            "row_id": row_id,
            "original": [_preview_cell(v, ctxs[i], disabled, reveal) for i, v in enumerate(original)],
            "protected": [_protected_cell(staged[i], original[i], plan[i], ctxs[i], disabled)
                          for i in range(len(columns))],
        })
    if reveal:
        audit.log_now("preview.revealed", run_id, status="info",
                      message=f"Demo-only reveal of unmasked source values in the before/after comparison: {target} · page {page}.",
                      counts={"rows": len(rows)})
    base["rows"] = rows
    return base
