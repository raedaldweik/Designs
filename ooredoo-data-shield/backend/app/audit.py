"""Append-only demo audit trail (metadata only — no raw values, no keys).

Local SQLite storage; append-only by convention, not tamper-evident."""
from __future__ import annotations

import csv
import io
import json
import sqlite3

from .config import REVIEWER_NAME, REVIEWER_ROLE
from .db import meta, now_iso

LABELS = {
    "source.selected": "Source selected",
    "run.created": "Run created",
    "scan.started": "Scan started",
    "scan.completed": "Scan completed",
    "scan.cancelled": "Scan cancelled",
    "scan.failed": "Scan failed",
    "policy.proposed": "Protection plan proposed",
    "policy.edited": "Policy edited",
    "policy.applied_all": "Method applied to all fields",
    "policy.blocked": "Policy edit blocked",
    "policy.approved": "Policy approved",
    "policy.rejected": "Policy rejected",
    "policy.revised": "Policy reopened for revision",
    "transform.started": "Transformation started",
    "transform.completed": "Transformation completed",
    "transform.cancelled": "Transformation cancelled",
    "transform.failed": "Transformation failed",
    "transform.blocked": "Transformation blocked",
    "transform.fault_injected": "Demo fault injected",
    "validation.passed": "Validation passed",
    "validation.failed": "Validation failed",
    "publish.authorised": "Publish authorised with approval",
    "publish.completed": "Published to destination",
    "publish.failed": "Publish failed",
    "publish.blocked": "Publish blocked",
    "export.downloaded": "Protected export downloaded",
    "preview.revealed": "Demo reveal of source preview",
    "upload.accepted": "Upload accepted",
    "upload.rejected": "Upload rejected",
    "connector.tested": "Connector tested",
    "connector.imported": "Connector snapshot imported",
    "connector.rejected": "Connector import failed",
    "source.updated": "Dataset updated",
    "source.deleted": "Dataset deleted",
    "demo.reset": "Demo reset",
    "settings.changed": "Settings changed",
    "run.retry": "Stage retried",
}


def log(conn: sqlite3.Connection, type_: str, run_id: str | None = None, status: str = "ok",
        message: str = "", counts: dict | None = None, policy_version: int | None = None,
        actor: str = REVIEWER_NAME, role: str = REVIEWER_ROLE) -> None:
    conn.execute(
        "INSERT INTO audit_events (ts, run_id, actor, role, type, label, status, policy_version, message, counts) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (now_iso(), run_id, actor, role, type_, LABELS.get(type_, type_), status, policy_version,
         message, json.dumps(counts or {})),
    )


def log_now(type_: str, run_id: str | None = None, status: str = "ok", message: str = "",
            counts: dict | None = None, policy_version: int | None = None,
            actor: str = REVIEWER_NAME, role: str = REVIEWER_ROLE) -> None:
    with meta(write=True) as conn:
        log(conn, type_, run_id, status, message, counts, policy_version, actor, role)


def row_to_audit(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"], "ts": row["ts"], "run_id": row["run_id"], "actor": row["actor"], "role": row["role"],
        "type": row["type"], "label": row["label"], "status": row["status"],
        "policy_version": row["policy_version"], "message": row["message"],
        "counts": json.loads(row["counts"] or "{}"),
    }


def list_audit(run_id: str | None = None, type_: str | None = None, limit: int = 200,
               newest_first: bool = True) -> list[dict]:
    limit = max(1, min(int(limit), 2000))
    where, params = [], []
    if run_id:
        where.append("run_id = ?")
        params.append(run_id)
    if type_:
        where.append("(type = ? OR type LIKE ?)")
        params.extend([type_, type_.rstrip(".") + ".%"])
    sql = "SELECT * FROM audit_events"
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY id " + ("DESC" if newest_first else "ASC") + " LIMIT ?"
    params.append(limit)
    with meta() as conn:
        rows = conn.execute(sql, params).fetchall()
    return [row_to_audit(r) for r in rows]


def _csv_safe(value) -> str:
    text = "" if value is None else str(value)
    if text[:1] in ("=", "+", "-", "@", "\t", "\r"):
        text = "'" + text
    return text


def export_csv(run_id: str | None = None) -> str:
    events = list_audit(run_id=run_id, limit=2000, newest_first=False)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "timestamp_utc", "run_id", "actor", "role", "event_type", "label", "status",
                     "policy_version", "message", "counts"])
    for e in events:
        writer.writerow([_csv_safe(v) for v in (
            e["id"], e["ts"], e["run_id"] or "", e["actor"], e["role"], e["type"], e["label"], e["status"],
            "" if e["policy_version"] is None else e["policy_version"], e["message"],
            json.dumps(e["counts"], sort_keys=True),
        )])
    return buf.getvalue()
