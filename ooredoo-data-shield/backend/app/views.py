"""Read models: schema, masked previews, findings, before/after comparison."""
from __future__ import annotations

import json
import sqlite3

from . import audit, run_keys
from .config import get_config
from .db import meta
from .destinations import column_actions, dest_table, owns_destination
from .detectors.engine import SPECS, SPEC_BY_ID, ColumnContext, as_text, detect, mask_span, mask_value, schema_hint
from .enums import CUSTOM_TYPES, DEFAULT_SEVERITY, INFO_LABELS, NON_SENSITIVE_TYPES, SEVERITY_ORDER
from .errors import ApiError
from .policies import allowed_list, is_sensitive, is_whole_field, output_type
from .policy_service import context_for, load_rules
from .settings_store import get_raw as get_settings
from .sources.adapter import open_readonly, q
from .sources.registry import SourceRecord, get_source
from .state import load_run, run_options, run_tables
from .transforms.crypto import DOMAIN_TO_INFO, ENC_TOKEN_RE, PSN_TOKEN_RE, TOKEN_RE, shorten_token
from .transforms.engine import (cell_parts, nulls_out, plan_for, protect_token, scan_disabled, scan_rules_off,
                                staging_path)


def _disabled() -> frozenset[str]:
    return frozenset(get_settings()["detectors_disabled"])


def _hints_off() -> frozenset[str]:
    """Column-name rules switched off in the policy catalogue (current setting)."""
    return frozenset(get_settings().get("metadata_rules_disabled") or [])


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
    hints_off = _hints_off()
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
            "schema_hint": schema_hint(c.name, hints_off), "classification": classification,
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
    hints_off = _hints_off()
    ctxs = [ColumnContext(table, c.name, c.data_type, schema_hint(c.name, hints_off)) for c in columns]
    disabled = _disabled()
    out_rows = [{"row_id": r[0], "cells": [_preview_cell(v, ctxs[i], disabled, reveal) for i, v in enumerate(r[1:])]}
                for r in rows]
    if reveal:
        audit.log_now("preview.revealed", status="info",
                      message=f"Unmasked source preview revealed: {record.name} · {table} · page {page} ({len(out_rows)} rows).",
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


# ───────────────────────── protected cells ─────────────────────────

def _token_type(cp, info_type: str) -> str:
    """infoType shown for a token: whole-field actions on non-sensitive / residual text get their own label."""
    if cp.whole == "RETAIN" or is_sensitive(cp.whole_type):
        return info_type
    return "FREE_TEXT" if cp.by_type else "NON_SENSITIVE"


def _assemble(parts: list[tuple], cp, tokens_text: list[str]) -> dict:
    """Protected cell from the rebuilt parts and the token text of every ``tok`` part (in order)."""
    full, shown, tokens, n, it = [], [], [], 0, iter(tokens_text)
    for p in parts:
        if p[0] == "lit":
            full.append(p[1])
            shown.append(p[1])
            n += len(p[1])
            continue
        text = next(it)
        short = shorten_token(text)
        tokens.append({"start": n, "end": n + len(short), "action": p[2], "info_type": _token_type(cp, p[3])})
        full.append(text)
        shown.append(short)
        n += len(short)
    single = len(tokens) == 1 and all(p[0] == "tok" or not p[1].strip() for p in parts)
    return {"value": "".join(full), "display": "".join(shown),
            "action": tokens[0]["action"] if single else "MIXED", "tokens": tokens}


def _dry_cell(value, cp, ctx: ColumnContext, disabled: frozenset[str]) -> dict:
    """What the cell WOULD become under the current plan — the real transform code, run in memory."""
    if value is None:
        return {"value": None, "display": None, "action": "RETAIN", "tokens": []}
    parts = cell_parts(value, cp, ctx, disabled)
    if parts is None:
        shown = value if isinstance(value, (int, float, str)) else str(value)
        return {"value": shown, "display": str(shown), "action": "RETAIN", "tokens": []}
    whole = cp.whole != "RETAIN"
    toks = [p for p in parts if p[0] == "tok"]
    if any(nulls_out(cp, p[2], whole) for p in toks):
        return {"value": None, "display": None, "action": toks[0][2], "tokens": []}
    return _assemble(parts, cp, [protect_token(p[2], p[3], p[1], p[4]) for p in toks])


def _align(text: str, parts: list[tuple], key_ids=None) -> list[str] | None:
    """Token text of every planned token in a written cell, or None when the cell is not what the plan produces.
    ``key_ids``: the key version the cell was written with (a run's own, also after a key rotation)."""
    pos, found = 0, []
    for p in parts:
        if p[0] == "lit":
            if not text.startswith(p[1], pos):
                return None
            pos += len(p[1])
            continue
        _, raw, action, info_type, det, _planned = p
        if action == "ENCRYPT" and not det:               # random nonce: recognise the envelope, not its bytes
            m = ENC_TOKEN_RE.match(text, pos)
            if not m:
                return None
            token = m.group()
        else:
            token = protect_token(action, info_type, raw, det, key_ids)
            if not text.startswith(token, pos):
                return None
        found.append(token)
        pos += len(token)
    return found if pos == len(text) else None


def _protected_cell(staged, source_value, cp, ctx: ColumnContext, disabled: frozenset[str], key_ids=None) -> dict:
    """A cell read back from staging / the destination, with its protected tokens located."""
    parts = cell_parts(source_value, cp, ctx, disabled) if source_value is not None else None
    if staged is None:
        action = "RETAIN"
        if parts:
            toks = [p for p in parts if p[0] == "tok"]
            if any(nulls_out(cp, p[2], cp.whole != "RETAIN") for p in toks):
                action = toks[0][2]
        return {"value": None, "display": None, "action": action, "tokens": []}
    if not isinstance(staged, str):
        return {"value": staged, "display": str(staged), "action": "RETAIN", "tokens": []}
    if parts:
        tokens_text = _align(staged, parts, key_ids)
        if tokens_text is not None:
            return _assemble(parts, cp, tokens_text)
    # Not what the plan produces (e.g. the self-test fault): show well-formed tokens only, claim nothing else.
    found = list(TOKEN_RE.finditer(staged))
    if not found:
        return {"value": staged, "display": staged, "action": "RETAIN", "tokens": []}
    out, tokens, pos, n = [], [], 0, 0
    for tm in found:
        before = staged[pos:tm.start()]
        out.append(before)
        n += len(before)
        text = tm.group()
        action = "ENCRYPT" if tm.lastgroup == "enc" else "HASH" if tm.lastgroup == "psn" else "REDACT"
        short = shorten_token(text)
        info_type = "UNKNOWN_REVIEW"
        if action == "HASH":
            pm = PSN_TOKEN_RE.fullmatch(text)
            info_type = DOMAIN_TO_INFO.get(pm.group(1), "NON_SENSITIVE") if pm else "NON_SENSITIVE"
        tokens.append({"start": n, "end": n + len(short), "action": action, "info_type": _token_type(cp, info_type)})
        out.append(short)
        n += len(short)
        pos = tm.end()
    out.append(staged[pos:])
    whole = len(found) == 1 and found[0].start() == 0 and found[0].end() == len(staged)
    return {"value": staged, "display": "".join(out), "action": tokens[0]["action"] if whole else "MIXED",
            "tokens": tokens}


# ───────────────────────── live preview (read table → write table) ─────────────────────────

WRITTEN_STATES = ("VALIDATING", "VALIDATION_FAILED", "READY_TO_PUBLISH", "PUBLISHING", "PUBLISHED")
_NO_PLAN_STATES = ("DRAFT", "SOURCE_READY", "SCANNING", "SCANNED")
_EXAMPLE_LOOKAHEAD = 200


def _original_cell(value, cp, ctx: ColumnContext, disabled: frozenset[str], reveal: bool) -> dict:
    cell = _preview_cell(value, ctx, disabled, reveal)
    if value is not None and not cell["spans"] and is_sensitive(cp.whole_type):
        # a column the local model flagged: treat the whole value as sensitive in the preview too
        text = value if isinstance(value, str) else str(value)
        return {"value": text if reveal else mask_span(text), "masked": not reveal,
                "spans": [{"start": 0, "end": len(text), "info_type": cp.whole_type,
                           "severity": DEFAULT_SEVERITY.get(cp.whole_type, "MEDIUM")}]}
    return cell


def _example(values, cp, ctx: ColumnContext, disabled: frozenset[str]) -> dict | None:
    """One real value (or the first detected span of a free-text cell) under each of the three methods."""
    for value in values:
        if value is None:
            continue
        if is_sensitive(cp.whole_type):
            raw, info_type, det = (value if isinstance(value, str) else str(value)), cp.whole_type, cp.join_key
        else:
            match = next((m for m in detect(value, ctx, disabled) if m.info_type in cp.by_type), None)
            if match is None:
                continue
            raw = as_text(value)[match.start:match.end]
            info_type, det = match.info_type, cp.join_key or match.info_type == "CUSTOM_SUBSCRIBER_ID"
        if not raw.strip():
            continue
        return {
            "original_masked": mask_span(raw),
            "HASH": shorten_token(protect_token("HASH", info_type, raw, det)),
            "MASK": protect_token("MASK", info_type, raw, det) if cp.text else "NULL",
            "ENCRYPT": shorten_token(protect_token("ENCRYPT", info_type, raw, det)),
        }
    return None


def _preview_columns(target: str, columns, plan, rules: list[dict], ctx_policy) -> list[dict]:
    actions = column_actions(rules)
    recommended = column_actions(rules, "recommended_action")
    out = []
    for c, cp in zip(columns, plan):
        mine = [r for r in rules if r["table"] == target and r["column"] == c.name]
        sensitive = [r for r in mine if is_sensitive(r["info_type"])]
        whole = next((r for r in mine if is_whole_field(r)), None)
        action = actions.get((target, c.name), "RETAIN")
        driving = whole if (whole and whole["action"] != "RETAIN") else (sensitive[0] if sensitive else whole)
        out.append({
            "name": c.name, "data_type": c.data_type,
            "scope": "NONE" if not sensitive else "SPAN" if any(r["scope"] == "SPAN" for r in sensitive) else "COLUMN",
            "info_types": [r["info_type"] for r in sensitive],
            "severity": max((r["severity"] for r in sensitive), key=lambda x: SEVERITY_ORDER[x], default="NONE"),
            "action": action, "recommended": recommended.get((target, c.name), "RETAIN"),
            "rules": [{
                "id": r["id"], "info_type": r["info_type"], "action": r["action"],
                "recommended_action": r["recommended_action"], "findings": r["findings"],
                "needs_review": r["needs_review"], "review_status": r["review_status"],
                "allowed": allowed_list(r, ctx_policy), "explanation": r["explanation"],
            } for r in sensitive],
            "needs_review": any(r["review_status"] == "pending" for r in sensitive),
            "join_key": cp.join_key,
            "output_type": ("TEXT · mixed inline tokens" if action == "MIXED"
                            else output_type(driving, ctx_policy) if driving else f"{c.data_type} · unchanged"),
            "examples": None,
        })
    return out


def run_preview(run_id: str, table: str | None, page: int, page_size: int, reveal: bool) -> dict:
    """Source table next to the protected table for the CURRENT policy.

    ``written``: rows read back from staging (or the published destination) for this policy version.
    ``preview``: nothing has been written yet — the same transform code is run in memory on one page."""
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 100))
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
        counts = {r["name"]: r["row_count"] for r in conn.execute(
            "SELECT name, row_count FROM run_tables WHERE run_id = ?", (run_id,))}
        written_keys = run_keys.for_attempt(conn, run)      # key version of what this run has written
    tables = run_tables(run)
    target = table or tables[0]
    if target not in tables:
        raise ApiError(404, "NOT_FOUND", "Table was not found in this run.")
    base = {"mode": "preview", "available": False, "table": target, "tables": tables, "page": page,
            "page_size": page_size, "total_rows": counts.get(target, 0), "revealed": bool(reveal),
            "policy_version": run["policy_version"], "columns": [], "rows": []}
    if not rules or run["policy_version"] < 1 or run["state"] in _NO_PLAN_STATES:
        return base
    src = get_source(run["source_id"]).adapter()
    columns = src.columns(target)
    plan = plan_for(src, rules, tables, [target])[target]
    disabled = scan_disabled(run)
    hints_off = scan_rules_off(run)
    ctxs = [ColumnContext(target, c.name, c.data_type, schema_hint(c.name, hints_off)) for c in columns]
    col_sql = ", ".join(q(c.name) for c in columns)
    offset = (page - 1) * page_size

    written = None                                   # rows already written for this policy version
    if run["state"] in WRITTEN_STATES:
        stg = staging_path(run_id)
        store, name = (stg, target) if stg.exists() else (None, None)
        if store is None and owns_destination(run):
            store, name = get_config().protected_db, dest_table(run["dest_dataset"], target)
        if store is not None:
            sconn = open_readonly(store)
            try:
                if sconn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?", (name,)).fetchone():
                    written = sconn.execute(f"SELECT rowid, {col_sql} FROM {q(name)} ORDER BY rowid LIMIT ? OFFSET ?",
                                            (page_size, offset)).fetchall()
                    base["total_rows"] = sconn.execute(f"SELECT COUNT(*) FROM {q(name)}").fetchone()[0]
            finally:
                sconn.close()

    rows = []
    if written is not None:
        base["mode"] = "written"
        originals = src.rows_by_ids(target, [r[0] for r in written])
        page_values = []
        for r in written:
            original = originals.get(r[0], tuple([None] * len(columns)))
            page_values.append(original)
            rows.append({
                "row_id": r[0],
                "original": [_original_cell(v, plan[i], ctxs[i], disabled, reveal) for i, v in enumerate(original)],
                "protected": [_protected_cell(r[1 + i], original[i], plan[i], ctxs[i], disabled, written_keys)
                              for i in range(len(columns))],
            })
    else:
        source_rows, _filtered, total = src.page(target, page, page_size)
        base["total_rows"] = total
        page_values = [r[1:] for r in source_rows]
        for r in source_rows:
            rows.append({
                "row_id": r[0],
                "original": [_original_cell(v, plan[i], ctxs[i], disabled, reveal) for i, v in enumerate(r[1:])],
                "protected": [_dry_cell(v, plan[i], ctxs[i], disabled) for i, v in enumerate(r[1:])],
            })

    out_columns = _preview_columns(target, columns, plan, rules, context_for(run))
    for i, col in enumerate(out_columns):
        if col["scope"] == "NONE":
            continue
        col["examples"] = _example((row[i] for row in page_values), plan[i], ctxs[i], disabled)
        if col["examples"] is None:                  # nothing on this page: look a little further down the table
            conn = src.connect()
            try:
                more = [r[0] for r in conn.execute(
                    f"SELECT {q(columns[i].name)} FROM {q(target)} WHERE {q(columns[i].name)} IS NOT NULL LIMIT ?",
                    (_EXAMPLE_LOOKAHEAD,))]
            finally:
                conn.close()
            col["examples"] = _example(more, plan[i], ctxs[i], disabled)
    if reveal:
        audit.log_now("preview.revealed", run_id, status="info",
                      message=f"Unmasked source values revealed in the live preview: {target} · page {page}.",
                      counts={"rows": len(rows)})
    return {**base, "available": True, "columns": out_columns, "rows": rows}


# ───────────────────────── comparison ─────────────────────────

def comparison(run_id: str, table: str | None, page: int, page_size: int, reveal: bool) -> dict:
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 100))
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
        written_keys = run_keys.for_attempt(conn, run)      # key version of what this run has written
    tables = run_tables(run)
    target = table or tables[0]
    if target not in tables:
        raise ApiError(404, "NOT_FOUND", "Table was not found in this run.")
    record = get_source(run["source_id"])
    src = record.adapter()
    columns = src.columns(target)
    actions = column_actions(rules)
    policy_ctx = context_for(run)
    info_by_col: dict[str, list[str]] = {}
    out_by_col: dict[str, str] = {}
    for r in rules:
        if r["table"] != target:
            continue
        if r["info_type"] not in NON_SENSITIVE_TYPES:
            info_by_col.setdefault(r["column"], []).append(r["info_type"])
        if r["column"] not in out_by_col or r["info_type"] not in NON_SENSITIVE_TYPES:
            out_by_col.setdefault(r["column"], output_type(r, policy_ctx))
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
    hints_off = scan_rules_off(run)
    plan = plan_for(src, rules, tables, [target])[target]
    ctxs = [ColumnContext(target, c.name, c.data_type, schema_hint(c.name, hints_off)) for c in columns]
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
            "protected": [_protected_cell(staged[i], original[i], plan[i], ctxs[i], disabled, written_keys)
                          for i in range(len(columns))],
        })
    if reveal:
        audit.log_now("preview.revealed", run_id, status="info",
                      message=f"Unmasked source values revealed in the before/after comparison: {target} · page {page}.",
                      counts={"rows": len(rows)})
    base["rows"] = rows
    return base
