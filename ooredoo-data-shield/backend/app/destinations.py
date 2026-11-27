"""Publish validated staging data to the separate protected database, preview it and export it."""
from __future__ import annotations

import csv
import io
import json
import re
import sqlite3
import threading
import zipfile
from pathlib import Path

from . import audit, jobs
from .config import get_config
from .db import meta, now_iso, open_meta
from .enums import NON_SENSITIVE_TYPES
from .errors import ApiError, invalid_state
from .events import emit
from .policy_service import load_rules
from .sources.adapter import open_readonly, q
from .sources.registry import get_source
from .state import destination_label, load_run, run_tables, transition
from .transforms.engine import staging_path

_ILLEGAL_XML = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")

MANIFEST_DDL = (
    "CREATE TABLE IF NOT EXISTS _ds_manifest (dataset TEXT NOT NULL, source_table TEXT NOT NULL, "
    "dest_table TEXT NOT NULL, run_id TEXT NOT NULL, policy_version INTEGER NOT NULL, rows INTEGER NOT NULL, "
    "published_at TEXT NOT NULL, PRIMARY KEY (dataset, source_table))"
)


def sanitize_dataset(name: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "_", (name or "").strip().lower()).strip("_")[:40]
    if cleaned and cleaned[0].isdigit():
        cleaned = "d_" + cleaned
    return cleaned


def dest_table(dataset: str, table: str) -> str:
    return f"{dataset}__{table}"


def column_actions(rules: list[dict]) -> dict[tuple[str, str], str]:
    """Column-level action summary: a single action or MIXED."""
    acts: dict[tuple[str, str], set[str]] = {}
    spans: set[tuple[str, str]] = set()
    for r in rules:
        key = (r["table"], r["column"])
        if r["info_type"] in NON_SENSITIVE_TYPES:
            if r["action"] != "RETAIN":
                acts.setdefault(key, set()).add(r["action"])
        else:
            acts.setdefault(key, set()).add(r["action"])
            if r["scope"] == "SPAN":
                spans.add(key)
    out = {}
    for r in rules:
        key = (r["table"], r["column"])
        a = acts.get(key, set())
        whole_redact = any(x["info_type"] in NON_SENSITIVE_TYPES and x["action"] == "REDACT"
                           for x in rules if (x["table"], x["column"]) == key)
        if whole_redact:
            out[key] = "REDACT"
        elif not a or a == {"RETAIN"}:
            out[key] = "RETAIN"
        elif key in spans or len(a) > 1:
            out[key] = "MIXED"
        else:
            out[key] = next(iter(a))
    return out


# ───────────────────────── publish ─────────────────────────

def publish_job(run_id: str, cancel: threading.Event) -> None:
    conn = open_meta()
    try:
        _publish(conn, run_id)
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        err = jobs.safe_error(exc, "publish")
        conn.execute("BEGIN IMMEDIATE")
        transition(conn, run_id, "FAILED", failed_stage="publish", error_json=json.dumps(err))
        emit(conn, run_id, "run.failed", "publish", err["message"] + " The destination transaction was rolled back.", "error")
        audit.log(conn, "publish.failed", run_id, status="failed",
                  message="Publish failed; the destination transaction was rolled back. Nothing was published.")
        conn.commit()
        raise
    finally:
        conn.close()


def _publish(conn: sqlite3.Connection, run_id: str) -> None:
    cfg = get_config()
    run = load_run(conn, run_id)
    tables = run_tables(run)
    dataset = run["dest_dataset"]
    stg_path = staging_path(run_id)
    if not stg_path.exists():
        raise RuntimeError("staging missing")
    conn.execute("BEGIN IMMEDIATE")
    emit(conn, run_id, "publish.started", "publish",
         f"Publishing {len(tables)} validated table(s) to {destination_label(run['dest_type'])} dataset “{dataset}” in one transaction.",
         counts={"tables": len(tables)})
    conn.commit()

    published_at = now_iso()
    transaction_id = f"txn_{run['short_id'].lower()}_{run['attempt']}"
    staged_counts: dict[str, int] = {}
    dest = sqlite3.connect(str(cfg.protected_db), timeout=60, isolation_level=None)
    try:
        dest.execute("ATTACH DATABASE ? AS stg", (str(stg_path),))
        dest.execute("BEGIN IMMEDIATE")
        try:
            dest.execute(MANIFEST_DDL)
            # replace any earlier publication of this dataset atomically
            for (old,) in dest.execute("SELECT dest_table FROM _ds_manifest WHERE dataset = ?", (dataset,)).fetchall():
                dest.execute(f"DROP TABLE IF EXISTS main.{q(old)}")
            dest.execute("DELETE FROM _ds_manifest WHERE dataset = ?", (dataset,))
            for t in tables:
                name = dest_table(dataset, t)
                cols = dest.execute(f"PRAGMA stg.table_info({q(t)})").fetchall()
                ddl = ", ".join(f"{q(c[1])} {c[2] or 'TEXT'}" for c in cols)
                col_list = ", ".join(q(c[1]) for c in cols)
                dest.execute(f"DROP TABLE IF EXISTS main.{q(name)}")
                dest.execute(f"CREATE TABLE main.{q(name)} ({ddl})")
                dest.execute(f"INSERT INTO main.{q(name)} (rowid, {col_list}) SELECT rowid, {col_list} FROM stg.{q(t)} ORDER BY rowid")
                staged_counts[t] = dest.execute(f"SELECT COUNT(*) FROM stg.{q(t)}").fetchone()[0]
                dest.execute(
                    "INSERT INTO _ds_manifest (dataset, source_table, dest_table, run_id, policy_version, rows, published_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (dataset, t, name, run_id, run["policy_version"], staged_counts[t], published_at))
            dest.execute("COMMIT")
        except BaseException:
            dest.execute("ROLLBACK")
            raise
        dest.execute("DETACH DATABASE stg")
        # verify after commit, before the run may claim success
        verified_counts = {t: dest.execute(f"SELECT COUNT(*) FROM main.{q(dest_table(dataset, t))}").fetchone()[0]
                           for t in tables}
    finally:
        dest.close()
    if verified_counts != staged_counts:
        raise RuntimeError("post-publish verification failed")

    rows = sum(verified_counts.values())
    result = {"published_at": published_at, "rows": rows, "tables": len(tables), "verified": True,
              "transaction": transaction_id}
    conn.execute("BEGIN IMMEDIATE")
    conn.execute(
        "INSERT OR REPLACE INTO publish_results (run_id, published_at, rows, tables, verified, transaction_id, tables_json, replays) "
        "VALUES (?, ?, ?, ?, 1, ?, ?, 0)",
        (run_id, published_at, rows, len(tables), transaction_id, json.dumps(verified_counts)))
    transition(conn, run_id, "PUBLISHED", expect={"PUBLISHING"}, publish_json=json.dumps(result), finished_at=now_iso())
    emit(conn, run_id, "publish.completed", "publish",
         f"Protected dataset ready: {rows:,} records in {len(tables)} table(s) published and verified in “{dataset}”.",
         level="success", counts={"rows": rows, "tables": len(tables)})
    audit.log(conn, "publish.completed", run_id, policy_version=run["policy_version"],
              message=f"Published {rows:,} records in {len(tables)} table(s) to {destination_label(run['dest_type'])} "
                      f"dataset “{dataset}” (transaction {transaction_id}); row counts verified.",
              counts={"rows": rows, "tables": len(tables)})
    conn.commit()


# ───────────────────────── destination view ─────────────────────────

def _manifest(dataset: str) -> dict[str, dict]:
    path = get_config().protected_db
    if not path.exists():
        return {}
    conn = open_readonly(path)
    try:
        if not conn.execute("SELECT 1 FROM sqlite_master WHERE name = '_ds_manifest'").fetchone():
            return {}
        rows = conn.execute(
            "SELECT source_table, dest_table, run_id, rows, published_at FROM _ds_manifest WHERE dataset = ?",
            (dataset,)).fetchall()
    finally:
        conn.close()
    return {r[0]: {"dest_table": r[1], "run_id": r[2], "rows": r[3], "published_at": r[4]} for r in rows}


def owns_destination(run: sqlite3.Row) -> bool:
    if run["state"] != "PUBLISHED":
        return False
    manifest = _manifest(run["dest_dataset"])
    tables = run_tables(run)
    return bool(manifest) and all(t in manifest and manifest[t]["run_id"] == run["id"] for t in tables)


def destination_view(run_id: str, table: str | None, page: int, page_size: int, idempotent_replay: bool = False) -> dict:
    cfg = get_config()
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
        tables_rows = conn.execute("SELECT name, row_count FROM run_tables WHERE run_id = ? ORDER BY ord", (run_id,)).fetchall()
        pub = conn.execute("SELECT * FROM publish_results WHERE run_id = ?", (run_id,)).fetchone()
    tables = [r["name"] for r in tables_rows]
    dataset = run["dest_dataset"]
    published = run["state"] == "PUBLISHED" and pub is not None
    current = owns_destination(run) if published else False
    published_counts = json.loads(pub["tables_json"]) if pub else {}
    actions = column_actions(rules)

    staged: dict[str, int | None] = {t: None for t in tables}
    columns_n: dict[str, int] = {}
    stg_path = staging_path(run_id)
    if stg_path.exists():
        sconn = open_readonly(stg_path)
        try:
            for t in tables:
                if sconn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?", (t,)).fetchone():
                    staged[t] = sconn.execute(f"SELECT COUNT(*) FROM {q(t)}").fetchone()[0]
                    columns_n[t] = len(sconn.execute(f"PRAGMA table_info({q(t)})").fetchall())
        finally:
            sconn.close()
    missing = [t for t in tables if t not in columns_n]
    if missing:
        try:
            src = get_source(run["source_id"]).adapter()
            for t in missing:
                columns_n[t] = len(src.columns(t))
        except Exception:  # noqa: BLE001 - source may be gone after a reset; counts are informational
            for t in missing:
                columns_n[t] = len({r["column"] for r in rules if r["table"] == t})

    location = f"{cfg.protected_db.name} · tables {dataset}__*"
    if published and not current:
        location += " (superseded by a later publish to the same dataset)"
    preview = None
    if published and current:
        target = table or tables[0]
        if target not in tables:
            raise ApiError(404, "NOT_FOUND", "Table was not found in this run.")
        page = max(1, int(page))
        page_size = max(1, min(int(page_size), 100))
        dconn = open_readonly(cfg.protected_db)
        try:
            name = dest_table(dataset, target)
            cols = dconn.execute(f"PRAGMA table_info({q(name)})").fetchall()
            total = dconn.execute(f"SELECT COUNT(*) FROM {q(name)}").fetchone()[0]
            rows = dconn.execute(
                f"SELECT {', '.join(q(c[1]) for c in cols)} FROM {q(name)} ORDER BY rowid LIMIT ? OFFSET ?",
                (page_size, (page - 1) * page_size)).fetchall()
        finally:
            dconn.close()
        preview = {
            "table": target,
            "columns": [{"name": c[1], "data_type": (c[2] or "TEXT").upper(),
                         "action": actions.get((target, c[1]), "RETAIN")} for c in cols],
            "rows": [list(r) for r in rows], "page": page, "page_size": page_size, "total_rows": total,
        }
    return {
        "published": published,
        "destination": {"type": run["dest_type"], "label": destination_label(run["dest_type"]),
                        "dataset": dataset, "location": location},
        "tables": [{
            "name": r["name"], "dest_table": dest_table(dataset, r["name"]), "source_rows": r["row_count"],
            "staged_rows": staged[r["name"]],
            "published_rows": published_counts.get(r["name"]) if published else None,
            "columns": int(columns_n.get(r["name"]) or 0),
        } for r in tables_rows],
        "preview": preview,
        "publish": {
            "published_at": pub["published_at"], "rows": pub["rows"], "tables": pub["tables"],
            "verified": bool(pub["verified"]), "idempotent_replay": bool(idempotent_replay or pub["replays"]),
            "transaction": pub["transaction_id"],
        } if published else None,
        "exports": [
            {"format": "xlsx", "label": "Protected workbook (.xlsx)", "available": bool(published and current),
             "href": f"/api/runs/{run_id}/export?format=xlsx"},
            {"format": "csv", "label": "Protected CSV" + (" (.zip of CSV files)" if len(tables) > 1 else " (.csv)"),
             "available": bool(published and current), "href": f"/api/runs/{run_id}/export?format=csv"},
        ],
    }


# ───────────────────────── export ─────────────────────────

def safe_cell(value):
    """Spreadsheet-safe cell: numbers stay numeric; text that could be read as a formula is neutralised."""
    if value is None or isinstance(value, (int, float)):
        return value
    text = _ILLEGAL_XML.sub("", str(value))
    if text[:1] in _FORMULA_START:
        text = "'" + text
    return text


def _sheet_title(name: str, taken: set[str]) -> str:
    title = re.sub(r"[\[\]:*?/\\]", "_", name)[:31] or "Sheet"
    base, n = title, 2
    while title in taken:
        suffix = f"_{n}"
        title = base[:31 - len(suffix)] + suffix
        n += 1
    taken.add(title)
    return title


def build_export(run_id: str, fmt: str) -> tuple[Path, str, str]:
    """→ (file path, download filename, media type). Only for a verified published run."""
    if fmt not in ("xlsx", "csv"):
        raise ApiError(422, "VALIDATION_ERROR", "Export format must be xlsx or csv.")
    cfg = get_config()
    with meta() as conn:
        run = load_run(conn, run_id)
    if run["state"] != "PUBLISHED":
        raise invalid_state("Protected exports are available only after a verified publish.", run["state"])
    if not owns_destination(run):
        raise ApiError(409, "DESTINATION_SUPERSEDED",
                       "This dataset was replaced by a later publish; export it from the latest run.")
    tables = run_tables(run)
    dataset = run["dest_dataset"]
    cfg.ensure_dirs()
    base = f"protected_{sanitize_dataset(dataset) or 'dataset'}_{run['short_id'].lower()}"
    dconn = open_readonly(cfg.protected_db)
    try:
        def read(t):
            name = dest_table(dataset, t)
            cols = [c[1] for c in dconn.execute(f"PRAGMA table_info({q(name)})")]
            cur = dconn.execute(f"SELECT {', '.join(q(c) for c in cols)} FROM {q(name)} ORDER BY rowid")
            return cols, cur

        if fmt == "xlsx":
            from openpyxl import Workbook
            from openpyxl.cell import WriteOnlyCell

            path = cfg.exports_dir / f"{run_id}.xlsx"
            wb = Workbook(write_only=True)
            taken: set[str] = set()
            for t in tables:
                cols, cur = read(t)
                ws = wb.create_sheet(_sheet_title(t, taken))
                ws.append([safe_cell(c) for c in cols])
                for row in cur:
                    out = []
                    for v in row:
                        v = safe_cell(v)
                        if isinstance(v, str):
                            cell = WriteOnlyCell(ws, value=v)
                            cell.data_type = "s"          # always a string cell, never a formula
                            out.append(cell)
                        else:
                            out.append(v)
                    ws.append(out)
            wb.save(str(path))
            filename, media = base + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            def csv_bytes(t) -> bytes:
                cols, cur = read(t)
                buf = io.StringIO()
                writer = csv.writer(buf, lineterminator="\r\n")
                writer.writerow([safe_cell(c) for c in cols])
                for row in cur:
                    writer.writerow(["" if v is None else safe_cell(v) for v in row])
                return buf.getvalue().encode("utf-8")

            if len(tables) == 1:
                path = cfg.exports_dir / f"{run_id}.csv"
                path.write_bytes(csv_bytes(tables[0]))
                filename, media = base + ".csv", "text/csv; charset=utf-8"
            else:
                path = cfg.exports_dir / f"{run_id}.zip"
                with zipfile.ZipFile(str(path), "w", zipfile.ZIP_DEFLATED) as zf:
                    for t in tables:
                        zf.writestr(f"{re.sub(r'[^A-Za-z0-9_.-]', '_', t)}.csv", csv_bytes(t))
                filename, media = base + "_csv.zip", "application/zip"
    finally:
        dconn.close()
    with meta(write=True) as conn:
        audit.log(conn, "export.downloaded", run_id, message=f"Protected {fmt.upper()} export generated ({filename}).",
                  counts={"tables": len(tables)})
        emit(conn, run_id, "export.created", "publish", f"Protected {fmt.upper()} export generated.", "info")
    return path, filename, media
