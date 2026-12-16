"""Backend-enforced run state machine. Every state change goes through transition()."""
from __future__ import annotations

import json
import sqlite3

from .db import now_iso
from .enums import DESTINATION_LABELS
from .errors import invalid_state, not_found

ALLOWED: dict[str, set[str]] = {
    "DRAFT": {"SOURCE_READY", "FAILED"},
    "SOURCE_READY": {"SCANNING"},
    "SCANNING": {"SCANNED", "FAILED", "CANCELLED"},
    "SCANNED": {"POLICY_PROPOSED"},
    "POLICY_PROPOSED": {"AWAITING_APPROVAL"},
    "AWAITING_APPROVAL": {"APPROVED", "REJECTED"},
    "REJECTED": {"AWAITING_APPROVAL"},
    "APPROVED": {"TRANSFORMING", "AWAITING_APPROVAL"},
    "TRANSFORMING": {"VALIDATING", "FAILED", "CANCELLED"},
    "VALIDATING": {"READY_TO_PUBLISH", "VALIDATION_FAILED", "FAILED", "CANCELLED"},
    "VALIDATION_FAILED": {"TRANSFORMING", "AWAITING_APPROVAL"},
    "READY_TO_PUBLISH": {"PUBLISHING", "AWAITING_APPROVAL"},
    "PUBLISHING": {"PUBLISHED", "FAILED"},
    # only through policy_service.revise: reopen a written copy (the copy stays in place until the rewrite publishes)
    "PUBLISHED": {"AWAITING_APPROVAL"},
    "FAILED": {"SOURCE_READY", "APPROVED", "READY_TO_PUBLISH", "AWAITING_APPROVAL"},
    "CANCELLED": {"SOURCE_READY", "APPROVED", "AWAITING_APPROVAL"},
}

STATE_LABELS = {
    "DRAFT": "draft", "SOURCE_READY": "ready to scan", "SCANNING": "scanning", "SCANNED": "scanned",
    "POLICY_PROPOSED": "policy proposed", "AWAITING_APPROVAL": "awaiting approval", "APPROVED": "approved",
    "TRANSFORMING": "transforming", "VALIDATING": "validating", "VALIDATION_FAILED": "validation failed",
    "READY_TO_PUBLISH": "ready to publish", "PUBLISHING": "publishing", "PUBLISHED": "published",
    "REJECTED": "rejected", "FAILED": "failed", "CANCELLED": "cancelled",
}


def load_run(conn: sqlite3.Connection, run_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
    if not row:
        raise not_found("Run")
    return row


def transition(conn: sqlite3.Connection, run_id: str, to: str, *, expect: set[str] | None = None,
               action: str = "This action", **fields) -> str:
    """Atomically move a run to ``to``. Raises 409 INVALID_STATE when not allowed.

    Must be called on a connection that already holds the write lock (meta(write=True))."""
    row = load_run(conn, run_id)
    current = row["state"]
    if expect is not None and current not in expect:
        raise invalid_state(
            f"{action} is not allowed while the run is {STATE_LABELS.get(current, current)}.", current)
    if to not in ALLOWED.get(current, set()):
        raise invalid_state(
            f"{action} is not allowed while the run is {STATE_LABELS.get(current, current)}.", current)
    columns = {"state": to, "updated_at": now_iso(), **fields}
    assignments = ", ".join(f"{k} = ?" for k in columns)
    cur = conn.execute(f"UPDATE runs SET {assignments} WHERE id = ? AND state = ?",
                       (*columns.values(), run_id, current))
    if cur.rowcount != 1:
        raise invalid_state("The run changed state concurrently. Reload and retry.", current)
    return current


def touch(conn: sqlite3.Connection, run_id: str, **fields) -> None:
    columns = {"updated_at": now_iso(), **fields}
    assignments = ", ".join(f"{k} = ?" for k in columns)
    conn.execute(f"UPDATE runs SET {assignments} WHERE id = ?", (*columns.values(), run_id))


def run_tables(row: sqlite3.Row) -> list[str]:
    return json.loads(row["tables_json"])


def run_options(row: sqlite3.Row) -> dict:
    return json.loads(row["options_json"])


def destination_string(row: sqlite3.Row) -> str:
    kind = {"sqlite": "SQLite", "file": "File export", "bigquery": "BigQuery"}.get(row["dest_type"], row["dest_type"])
    return f"{kind} · {row['dest_dataset']}"


def destination_label(dest_type: str) -> str:
    return DESTINATION_LABELS.get(dest_type, dest_type)
