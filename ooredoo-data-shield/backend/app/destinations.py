"""Publish validated staging data to the separate protected database, preview it and export it."""
from __future__ import annotations

import csv
import io
import json
import os
import re
import sqlite3
import threading
import zipfile
from pathlib import Path

from . import audit, jobs, run_keys
from .config import get_config
from .db import meta, now_iso, open_meta
from .errors import ApiError, invalid_state
from .events import emit
from .policies import is_whole_field
from .policy_service import approval_binding_ok, load_rules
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


def column_actions(rules: list[dict], key: str = "action") -> dict[tuple[str, str], str]:
    """Column-level method summary: a single action or MIXED (``key`` may be ``recommended_action``)."""
    whole: dict[tuple[str, str], str] = {}
    acts: dict[tuple[str, str], set[str]] = {}
    spans: set[tuple[str, str]] = set()
    for r in rules:
        col = (r["table"], r["column"])
        if is_whole_field(r):                       # non-sensitive column, residual free text, model suggestion
            whole[col] = r[key]
        else:
            acts.setdefault(col, set()).add(r[key])
            if r["scope"] == "SPAN":
                spans.add(col)
    out = {}
    for col in set(whole) | set(acts):
        a = acts.get(col, set())
        if whole.get(col, "RETAIN") != "RETAIN":    # the whole cell is replaced
            out[col] = whole[col]
        elif not a or a == {"RETAIN"}:
            out[col] = "RETAIN"
        elif col in spans or len(a) > 1:
            out[col] = "MIXED"
        else:
            out[col] = next(iter(a))
    return out


PASSPORT_DDL = (
    "CREATE TABLE IF NOT EXISTS _ds_passport (dataset TEXT PRIMARY KEY, run_id TEXT NOT NULL, "
    "generated_at TEXT NOT NULL, passport_json TEXT NOT NULL)"
)


# ───────────────────────── publish ─────────────────────────

def auto_publish_after_validation(run_id: str, cancel: threading.Event) -> bool:
    """"Approve & write": the analyst authorised publication together with the approval, so the
    engine publishes as soon as — and only if — validation passed. Every publish gate still applies."""
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        if run["state"] != "READY_TO_PUBLISH" or run["validation_status"] != "passed" or cancel.is_set():
            return False                                  # e.g. VALIDATION_FAILED: stop there
        ok, reason = approval_binding_ok(conn, run)
        if not ok:
            audit.log(conn, "publish.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                      message=f"Automatic publish refused: stale approval. {reason}")
            emit(conn, run_id, "publish.blocked", "publish",
                 "Validation passed but the approval no longer matches; publish explicitly after re-approval.", "warning")
            return False
        transition(conn, run_id, "PUBLISHING", expect={"READY_TO_PUBLISH"}, action="Publishing")
        emit(conn, run_id, "publish.authorised", "publish",
             f"Validation passed. Publishing now: publication was authorised together with the approval of policy v{run['policy_version']}.",
             "info", counts={"version": run["policy_version"]})
        audit.log(conn, "publish.authorised", run_id, policy_version=run["policy_version"],
                  message=f"Publication was authorised together with the approval of policy v{run['policy_version']} "
                          "(“Approve & write”). Validation passed, so the engine publishes without a second confirmation.")
    try:
        publish_job(run_id, cancel)
    except Exception:  # noqa: BLE001 - publish_job has already recorded the failure (run is FAILED, retryable)
        return False
    return True


def _warm_models() -> None:
    """The analyst's models are trained on the written copy, so start on a new copy as soon as it exists
    rather than when the first question arrives. A convenience: it never affects the publish."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    try:
        from . import ml
        ml.warm_async()
    except Exception:  # noqa: BLE001
        pass


def publish_job(run_id: str, cancel: threading.Event) -> None:
    conn = open_meta()
    try:
        _publish(conn, run_id)
        _warm_models()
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
    from .passport import build_passport              # the metadata passport travels with the dataset
    passport = build_passport(conn, run, published=True, generated_at=published_at)
    manifest_doc = dict(passport)                      # what is stored next to the tables: the passport …
    try:                                               # … plus the tier computed for the source from this run's scan
        from .dataset_classification import classify
        tiering = classify(conn, get_source(run["source_id"]), run_id=run_id, tables=tables)
        manifest_doc["source_classification"] = {
            "declared": tiering["declared"], "computed": tiering["computed"], "basis": tiering["basis"],
            "under_classified": tiering["under_classified"],
            "tables": [{"name": t["name"], "computed": t["computed"]} for t in tiering["tables"]],
        }
    except Exception:  # noqa: BLE001 - the dataset was removed after the run: the passport still travels
        manifest_doc["source_classification"] = None
    conn.commit()
    staged_counts: dict[str, int] = {}
    dest = sqlite3.connect(str(cfg.protected_db), timeout=60, isolation_level=None)
    try:
        dest.execute("ATTACH DATABASE ? AS stg", (str(stg_path),))
        dest.execute("BEGIN IMMEDIATE")
        try:
            dest.execute(MANIFEST_DDL)
            dest.execute(PASSPORT_DDL)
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
            for entry in passport["tables"]:
                entry["rows"] = staged_counts.get(entry["name"], entry["rows"])
            dest.execute("INSERT OR REPLACE INTO _ds_passport (dataset, run_id, generated_at, passport_json) VALUES (?, ?, ?, ?)",
                         (dataset, run_id, published_at, json.dumps(manifest_doc, ensure_ascii=False)))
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
    run_keys.mark_published(conn, run_id, run["attempt"], published_at)    # which key version this copy carries
    # this publish replaced whatever the dataset held, including an earlier copy of this same run
    transition(conn, run_id, "PUBLISHED", expect={"PUBLISHING"}, publish_json=json.dumps(result), finished_at=now_iso(),
               previous_publication_json=None)
    emit(conn, run_id, "publish.completed", "publish",
         f"Protected dataset ready: {rows:,} records in {len(tables)} table(s) published and verified in “{dataset}”.",
         level="success", counts={"rows": rows, "tables": len(tables)})
    audit.log(conn, "publish.completed", run_id, policy_version=run["policy_version"],
              message=f"Published {rows:,} records in {len(tables)} table(s) to {destination_label(run['dest_type'])} "
                      f"dataset “{dataset}” (transaction {transaction_id}); row counts verified.",
              counts={"rows": rows, "tables": len(tables)})
    from . import refresh                              # a refresh that is now the current copy takes over the schedule
    refresh.after_publish(conn, run_id, verified_counts)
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


# Runs that can have a written copy in the destination: PUBLISHED, or reopened from a written copy
# (policy_service.revise) whose copy stays in place until the rewrite publishes. For SQL over ``runs``.
WRITTEN_COPY_SQL = "(state = 'PUBLISHED' OR previous_publication_json IS NOT NULL)"


def has_written_copy(run: sqlite3.Row) -> bool:
    """PUBLISHED, or back in review after a publish (the earlier copy is still the dataset's publication)."""
    return run["state"] == "PUBLISHED" or bool(run["previous_publication_json"])


def owns_destination(run: sqlite3.Row) -> bool:
    """True while this run's tables are the current publication of its dataset."""
    if not has_written_copy(run):
        return False
    manifest = _manifest(run["dest_dataset"])
    tables = run_tables(run)
    return bool(manifest) and all(t in manifest and manifest[t]["run_id"] == run["id"] for t in tables)


def _written_methods(dataset: str, run_id: str) -> dict[tuple[str, str], str]:
    """Column methods of the copy this run has in the destination, from the passport stored next to it."""
    path = get_config().protected_db
    if not path.exists():
        return {}
    conn = open_readonly(path)
    try:
        row = conn.execute("SELECT passport_json FROM _ds_passport WHERE dataset = ? AND run_id = ?",
                           (dataset, run_id)).fetchone()
        doc = json.loads(row[0]) if row else {}
    except (sqlite3.Error, ValueError):
        return {}
    finally:
        conn.close()
    return {(t.get("name"), c.get("name")): str(c.get("method") or "RETAIN")
            for t in doc.get("tables", []) for c in t.get("columns", [])}


def destination_view(run_id: str, table: str | None, page: int, page_size: int, idempotent_replay: bool = False) -> dict:
    """What this run has in the destination.

    While a published run is back in review (``under_revision``), the copy it wrote earlier is still
    the dataset's publication: it is shown, with the methods it was written with, and can be exported,
    until the rewrite is published and replaces it."""
    cfg = get_config()
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
        tables_rows = conn.execute("SELECT name, row_count FROM run_tables WHERE run_id = ? ORDER BY ord", (run_id,)).fetchall()
        pub = conn.execute("SELECT * FROM publish_results WHERE run_id = ?", (run_id,)).fetchone()
    tables = [r["name"] for r in tables_rows]
    dataset = run["dest_dataset"]
    published = has_written_copy(run) and pub is not None
    under_revision = published and run["state"] != "PUBLISHED"
    current = owns_destination(run) if published else False
    published_counts = json.loads(pub["tables_json"]) if pub else {}
    actions = column_actions(rules)
    written_version = run["policy_version"]
    if under_revision:                               # the plan may have changed since: label the copy as written
        actions = _written_methods(dataset, run_id) or actions
        previous = json.loads(run["previous_publication_json"])
        written_version = previous.get("policy_version") or written_version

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
        # true while the plan is reopened: what is shown is the copy written earlier, still in place
        "under_revision": under_revision,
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
            "transaction": pub["transaction_id"], "policy_version": written_version,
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
    if not has_written_copy(run):          # a reopened run still exports the copy it has in place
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
