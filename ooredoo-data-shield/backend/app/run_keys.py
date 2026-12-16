"""Which key version a run's protected output was written with (key ids only, never key material).

An encrypted envelope names its key; a pseudonym does not. So the engine records, per run and
transformation attempt, the key ids that attempt used, and marks the attempt that was published.
Everything that later recomputes a pseudonym or a deterministic envelope for a run (the validation
gate, the written-table preview, the data passport, re-identification) reads the ids from here
instead of assuming the active version. A copy written before a key rotation therefore keeps
reporting, and verifying with, its own version.
"""
from __future__ import annotations

import sqlite3

from .db import now_iso
from .transforms.crypto import KeyIds, active_key_ids, first_key_ids

# States in which the current attempt has (or is producing) protected output.
OUTPUT_STATES = ("TRANSFORMING", "VALIDATING", "VALIDATION_FAILED", "READY_TO_PUBLISH", "PUBLISHING", "PUBLISHED")


def record(conn: sqlite3.Connection, run_id: str, attempt: int, key_ids: KeyIds) -> None:
    """Called when a transformation attempt starts, before the first value is protected."""
    conn.execute(
        "INSERT OR REPLACE INTO run_keys (run_id, attempt, encryption_key_id, hmac_key_id, recorded_at, published_at) "
        "VALUES (?, ?, ?, ?, ?, NULL)",
        (run_id, attempt, key_ids.encryption, key_ids.pseudonym, now_iso()))


def _row(conn: sqlite3.Connection, run_id: str, attempt: int) -> KeyIds | None:
    row = conn.execute("SELECT encryption_key_id, hmac_key_id FROM run_keys WHERE run_id = ? AND attempt = ?",
                       (run_id, attempt)).fetchone()
    return KeyIds(row[0], row[1]) if row else None


def for_attempt(conn: sqlite3.Connection, run: sqlite3.Row) -> KeyIds:
    """Key ids the output of the run's current attempt was written with.

    An attempt from before key versions were recorded was written with the first version
    (there was no other); a run that has not been transformed yet would use the active one."""
    found = _row(conn, run["id"], run["attempt"])
    if found:
        return found
    return first_key_ids() if run["attempt"] >= 1 else active_key_ids()


def for_run(conn: sqlite3.Connection, run: sqlite3.Row) -> KeyIds:
    """Key ids to report for a run: those of its written output, or, while nothing is written for
    the current plan, the active ids a transformation would use now."""
    has_output = run["state"] in OUTPUT_STATES or (run["state"] == "FAILED" and run["failed_stage"] == "publish")
    return for_attempt(conn, run) if has_output else active_key_ids()


def mark_published(conn: sqlite3.Connection, run_id: str, attempt: int, published_at: str) -> None:
    """Called in the transaction that records a verified publish."""
    cur = conn.execute("UPDATE run_keys SET published_at = ? WHERE run_id = ? AND attempt = ?",
                       (published_at, run_id, attempt))
    if cur.rowcount == 0:                       # staged before key versions were recorded
        first = first_key_ids()
        conn.execute(
            "INSERT INTO run_keys (run_id, attempt, encryption_key_id, hmac_key_id, recorded_at, published_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (run_id, attempt, first.encryption, first.pseudonym, published_at, published_at))


def for_published(conn: sqlite3.Connection, run_id: str) -> KeyIds | None:
    """Key ids of the copy this run last published; None when it never published."""
    row = conn.execute(
        "SELECT encryption_key_id, hmac_key_id FROM run_keys WHERE run_id = ? AND published_at IS NOT NULL "
        "ORDER BY attempt DESC LIMIT 1", (run_id,)).fetchone()
    if row:
        return KeyIds(row[0], row[1])
    if conn.execute("SELECT 1 FROM publish_results WHERE run_id = ?", (run_id,)).fetchone():
        return first_key_ids()                  # published before key versions were recorded
    return None


def published_counts(conn: sqlite3.Connection) -> dict[str, int]:
    """Encryption key id → number of runs whose published copy was written with that key version."""
    counts: dict[str, int] = {}
    for row in conn.execute(
            "SELECT k.encryption_key_id, COUNT(*) FROM run_keys k "
            "JOIN (SELECT run_id, MAX(attempt) AS attempt FROM run_keys WHERE published_at IS NOT NULL "
            "      GROUP BY run_id) p ON p.run_id = k.run_id AND p.attempt = k.attempt "
            "JOIN runs r ON r.id = k.run_id GROUP BY k.encryption_key_id"):
        counts[row[0]] = row[1]
    legacy = conn.execute(
        "SELECT COUNT(*) FROM publish_results pr JOIN runs r ON r.id = pr.run_id WHERE NOT EXISTS "
        "(SELECT 1 FROM run_keys k WHERE k.run_id = pr.run_id AND k.published_at IS NOT NULL)").fetchone()[0]
    if legacy:
        first = first_key_ids().encryption
        counts[first] = counts.get(first, 0) + legacy
    return counts
