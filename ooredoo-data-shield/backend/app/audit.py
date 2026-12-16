"""Append-only audit trail (metadata only — no raw values, no keys), linked into a hash chain.

Every entry stores ``prev_hash`` (the hash of the entry before it; a fixed genesis value for the
first entry) and ``hash``, the SHA-256 of its own content together with ``prev_hash``. ``verify()``
walks the chain in id order.

What this gives, precisely: the log is tamper-EVIDENT, not tamper-proof.

* Shown by ``verify()``: an entry edited in place, an entry removed from the start or the middle,
  an entry inserted or moved, as long as the hashes after it were left as they were.
* Not shown by the chain alone: the newest entries cut off the end (what is left is still a valid
  chain), and a rewrite by someone with write access to this database who recomputes every hash
  from the changed entry onward. The hash is not keyed and the method is written down here, so
  that takes a few lines of code.
* Both of those change the head hash. They become visible only if the head (``verify()["head"]``,
  with ``entries``) was copied somewhere the writers of this database cannot reach, and is compared
  later. This module exposes the head; it does not anchor it anywhere.

Local SQLite storage. Append-only by convention: nothing in SQLite prevents an UPDATE or DELETE."""
from __future__ import annotations

import csv
import hashlib
import io
import json
import sqlite3

from .config import reviewer_name, reviewer_role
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
    "policy.catalog.changed": "Policy catalogue changed",
    "policy.catalog.blocked": "Policy catalogue change blocked",
    "transform.started": "Transformation started",
    "transform.completed": "Transformation completed",
    "transform.cancelled": "Transformation cancelled",
    "transform.failed": "Transformation failed",
    "transform.blocked": "Transformation blocked",
    "transform.fault_injected": "Validation self-test fault injected",
    "validation.passed": "Validation passed",
    "validation.failed": "Validation failed",
    "publish.authorised": "Publish authorised with approval",
    "publish.completed": "Published to destination",
    "publish.failed": "Publish failed",
    "publish.blocked": "Publish blocked",
    "export.downloaded": "Protected export downloaded",
    "preview.revealed": "Source values revealed",
    "upload.accepted": "Upload authorised",
    "upload.rejected": "Upload rejected",
    "connector.tested": "Connector tested",
    "connector.imported": "Connector snapshot imported",
    "connector.rejected": "Connector import failed",
    "source.updated": "Dataset updated",
    "source.deleted": "Dataset deleted",
    "demo.reset": "Workspace reset",
    "settings.changed": "Settings changed",
    "run.retry": "Stage retried",
    "keys.rotated": "Keys rotated",
    "keys.decrypted": "Value decrypted",
    "ask.answered": "Analyst question answered",
    "ask.refused": "Analyst question refused",
    "reid.requested": "Re-identification requested",
    "reid.approved": "Re-identification approved",
    "reid.rejected": "Re-identification rejected",
    "reid.viewed": "Re-identified customers viewed",
    "reid.exported": "Re-identified customers exported",
    "refresh.started": "Refresh started",
    "refresh.prefilled": "Approved methods carried over",
    "refresh.standing_approval": "Standing approval",
    "refresh.drift": "Refresh stopped: source drift",
    "refresh.review_required": "Refresh waits for approval",
    "refresh.scheduled": "Refresh schedule changed",
    "refresh.completed": "Refreshed copy published",
    "source.grown": "Built-in source grown",
}

# ───────────────────────── hash chain ─────────────────────────

GENESIS_HASH = "0" * 64          # prev_hash of the first entry
# What an entry's hash covers, next to prev_hash. The id is not hashed: the order is carried by the links.
_CONTENT = ("ts", "run_id", "actor", "role", "type", "label", "status", "policy_version", "message", "counts")
_CONTENT_SQL = ", ".join(_CONTENT)


def entry_hash(prev_hash: str, entry: dict) -> str:
    """SHA-256 (hex) of one entry linked to the hash of the entry before it.

    The input is the canonical JSON of the object {prev_hash, ts, run_id, actor, role, type, label,
    status, policy_version, message, counts}: keys sorted, no whitespace, ASCII only, i.e.
    ``json.dumps(obj, sort_keys=True, separators=(",", ":"))``. ``counts`` is the JSON object itself
    (not its stored text) and missing values are null: these are the values the API returns for
    an entry under the same names, so the chain can be recomputed outside this service."""
    payload = {key: entry[key] for key in _CONTENT}
    payload["prev_hash"] = prev_hash
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(canonical.encode("ascii")).hexdigest()


def _stored_hash(prev_hash: str, stored) -> str | None:
    """``entry_hash`` of an entry as it is stored (``counts`` still JSON text).

    None when the stored content cannot be an entry any more (``counts`` is not JSON, a value is
    binary): such a row can never match its hash."""
    try:
        return entry_hash(prev_hash, {**{key: stored[key] for key in _CONTENT},
                                      "counts": json.loads(stored["counts"] or "{}")})
    except (ValueError, TypeError):
        return None


def _link(conn: sqlite3.Connection, entry_id: int) -> None:
    """Store ``prev_hash`` and ``hash`` on one stored entry, taken from the entry before it.

    The content is read back from the table, so what is hashed is what ``verify()`` will read.
    The caller holds the write lock."""
    row = conn.execute(f"SELECT {_CONTENT_SQL} FROM audit_events WHERE id = ?", (entry_id,)).fetchone()
    before = conn.execute("SELECT hash FROM audit_events WHERE id < ? ORDER BY id DESC LIMIT 1",
                          (entry_id,)).fetchone()
    prev_hash = (before[0] if before else None) or GENESIS_HASH
    conn.execute("UPDATE audit_events SET prev_hash = ?, hash = ? WHERE id = ?",
                 (prev_hash, _stored_hash(prev_hash, dict(zip(_CONTENT, tuple(row)))), entry_id))


def chain_legacy_rows(conn: sqlite3.Connection) -> int:
    """Migration: give entries written before the chain existed (``hash`` IS NULL) their place in it.

    In id order, each is linked onto the stored hash of the entry before it, so a log that predates
    the chain becomes one chain from its first entry. Those entries are taken as they are found: the
    chain says nothing about what happened to them before this ran. For the same reason this is not
    a repair tool to rely on: whoever can write to the database can blank hashes and have them
    recomputed here at the next start, which changes the head (see the module docstring).

    Called by ``db.open_meta`` with the write lock held. Returns the number of entries linked."""
    ids = [r[0] for r in conn.execute("SELECT id FROM audit_events WHERE hash IS NULL ORDER BY id")]
    for entry_id in ids:
        _link(conn, entry_id)
    return len(ids)


def verify() -> dict:
    """Walk the chain in id order and report the first entry that does not fit.

    An entry fits when its ``prev_hash`` is the hash of the entry before it (the genesis value for
    the first) and its ``hash`` is the hash of its stored content. ``ok`` therefore means "no edit,
    removal or insertion that left the later hashes alone". It does not mean nothing was cut off the
    end or rewritten with recomputed hashes: compare ``head`` and ``entries`` with a copy kept
    outside this database for that.

    ``head`` is the stored hash of the last entry (null for an empty log); ``first_broken_id`` is the
    id of the first entry that does not fit (null when ``ok``)."""
    prev_hash, entries, head, broken = GENESIS_HASH, 0, None, None
    with meta() as conn:
        for row in conn.execute(f"SELECT id, {_CONTENT_SQL}, prev_hash, hash FROM audit_events ORDER BY id"):
            entries += 1
            head = row["hash"]
            if broken is None:
                if not head or row["prev_hash"] != prev_hash or head != _stored_hash(prev_hash, row):
                    broken = row["id"]
                prev_hash = head
    return {"ok": broken is None, "entries": entries, "head": head, "first_broken_id": broken,
            "checked_at": now_iso()}


# ───────────────────────── writing and reading ─────────────────────────

def log(conn: sqlite3.Connection, type_: str, run_id: str | None = None, status: str = "ok",
        message: str = "", counts: dict | None = None, policy_version: int | None = None,
        actor: str | None = None, role: str | None = None) -> None:
    """Append one entry and link it into the chain, in the caller's transaction (the caller commits).

    The entry is inserted first. That statement takes SQLite's single write lock, or proves the
    caller already holds it, and the lock is kept until the transaction ends. Only then is the hash
    of the entry before it read and this entry's hash stored. So two writers cannot both chain onto
    the same predecessor, whatever state the caller's transaction was in."""
    actor = actor if actor is not None else reviewer_name()
    role = role if role is not None else reviewer_role()
    if not conn.in_transaction:
        conn.execute("BEGIN IMMEDIATE")
    cur = conn.execute(
        "INSERT INTO audit_events (ts, run_id, actor, role, type, label, status, policy_version, message, counts) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (now_iso(), run_id, actor, role, type_, LABELS.get(type_, type_), status, policy_version,
         message, json.dumps(counts or {})),
    )
    _link(conn, cur.lastrowid)


def log_now(type_: str, run_id: str | None = None, status: str = "ok", message: str = "",
            counts: dict | None = None, policy_version: int | None = None,
            actor: str | None = None, role: str | None = None) -> None:
    with meta(write=True) as conn:
        log(conn, type_, run_id, status, message, counts, policy_version, actor, role)


def row_to_audit(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"], "ts": row["ts"], "run_id": row["run_id"], "actor": row["actor"], "role": row["role"],
        "type": row["type"], "label": row["label"], "status": row["status"],
        "policy_version": row["policy_version"], "message": row["message"],
        "counts": json.loads(row["counts"] or "{}"),
        "prev_hash": row["prev_hash"], "hash": row["hash"],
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
                     "policy_version", "message", "counts", "prev_hash", "hash"])
    for e in events:
        writer.writerow([_csv_safe(v) for v in (
            e["id"], e["ts"], e["run_id"] or "", e["actor"], e["role"], e["type"], e["label"], e["status"],
            "" if e["policy_version"] is None else e["policy_version"], e["message"],
            json.dumps(e["counts"], sort_keys=True), e["prev_hash"] or "", e["hash"] or "",
        )])
    return buf.getvalue()
