"""Run event stream — metadata only, monotonic sequence per run."""
from __future__ import annotations

import json
import sqlite3

from .db import meta, now_iso


def emit(conn: sqlite3.Connection, run_id: str, type_: str, stage: str, message: str,
         level: str = "info", counts: dict | None = None, table: str | None = None) -> None:
    """Append an event inside the caller's transaction."""
    conn.execute(
        "INSERT INTO events (run_id, seq, type, stage, ts, message, level, counts, tbl) "
        "SELECT ?, COALESCE(MAX(seq), 0) + 1, ?, ?, ?, ?, ?, ?, ? FROM events WHERE run_id = ?",
        (run_id, type_, stage, now_iso(), message, level, json.dumps(counts or {}), table, run_id),
    )


def emit_now(run_id: str, type_: str, stage: str, message: str, level: str = "info",
             counts: dict | None = None, table: str | None = None) -> None:
    with meta(write=True) as conn:
        emit(conn, run_id, type_, stage, message, level, counts, table)


def row_to_event(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"], "seq": row["seq"], "run_id": row["run_id"], "type": row["type"],
        "stage": row["stage"], "ts": row["ts"], "message": row["message"], "level": row["level"],
        "counts": json.loads(row["counts"] or "{}"), "table": row["tbl"],
    }


def list_events(run_id: str, after: int = 0, limit: int = 500) -> list[dict]:
    limit = max(1, min(int(limit), 2000))
    with meta() as conn:
        rows = conn.execute(
            "SELECT * FROM events WHERE run_id = ? AND seq > ? ORDER BY seq LIMIT ?",
            (run_id, int(after), limit),
        ).fetchall()
    return [row_to_event(r) for r in rows]
