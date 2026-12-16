"""Re-identification requests: the governed way back from hashed subscriber IDs to customers.

An analyst works on the protected copy only and ends up with a list of pseudonymous subscriber
tokens (``psn:v1:sub:…``), for example the 200 customers most likely to churn. A keyed hash has no
way back, so the list is handed back to the on-prem side instead:

1. The analyst files a request: the tokens, the published run they come from and a purpose.
2. The approver (Privacy Office) approves or rejects it.
3. Only an approved request can be resolved, and only on demand: the engine opens the source
   database read-only, recomputes the pseudonym of every subscriber ID with the HMAC key version
   that run was written with, and returns the customers whose token was asked for.

Resolved identities are never stored: not in the metadata database (it keeps the tokens, the purpose,
the decision and counts) and not in the audit trail (request id, purpose and counts only).

Who may call what is decided in one place, ``identity.IdentityMiddleware``: the analyst may file and
list requests; only the approver may decide one or read its result.

Works for the built-in customer database (table ``customer_profiles``) only.
"""
from __future__ import annotations

import csv
import io
import json
import secrets
import sqlite3
from datetime import datetime, timezone

from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse, PlainTextResponse
from pydantic import BaseModel, Field

from . import audit, run_keys
from .config import SEEDED_SOURCE_ID, reviewer_name
from .db import meta, now_iso
from .destinations import safe_cell
from .errors import ApiError, not_found
from .sources.adapter import q
from .sources.registry import get_source
from .transforms import crypto

router = APIRouter(prefix="/api/reid", tags=["re-identification"])

MAX_TOKENS = 5000
MAX_PURPOSE = 300
MAX_LABEL = 80
MAX_NOTE = 300
TABLE = "customer_profiles"
KEY_COLUMN = "subscriber_id"
COLUMNS = ["subscriber_id", "full_name", "mobile_number", "email", "region", "subscription_plan"]
_NO_STORE = {"Cache-Control": "no-store"}          # a result holds real customers: never cached
_NOT_SUPPORTED = ("Re-identification is not supported for this dataset. It works for the customer database "
                  f"that ships with the engine (table {TABLE}).")


class RequestIn(BaseModel):
    run_id: str | None = Field(default=None, max_length=64)
    tokens: list[str]
    purpose: str
    label: str | None = None


class ApproveIn(BaseModel):
    note: str | None = None


class RejectIn(BaseModel):
    reason: str


def _clean(text: str | None) -> str:
    """One line of printable text."""
    return " ".join("".join(ch if ch.isprintable() else " " for ch in (text or "")).split())


def _public(row: sqlite3.Row) -> dict:
    """A request as the API returns it: never the token list, never an identity."""
    return {
        "id": row["id"], "created_at": row["created_at"], "requested_by": row["requested_by"],
        "purpose": row["purpose"], "label": row["label"], "run_id": row["run_id"],
        "run_short_id": row["run_short_id"], "dataset": row["dataset"],
        "count": row["count"], "status": row["status"], "decided_by": row["decided_by"],
        "decided_at": row["decided_at"], "decision_note": row["decision_note"],
        "resolved_count": row["resolved_count"], "hmac_key_id": row["hmac_key_id"],
    }


_SELECT = ("SELECT q.*, r.short_id AS run_short_id, r.dest_dataset AS dataset FROM reid_requests q "
           "LEFT JOIN runs r ON r.id = q.run_id")


def _load(conn: sqlite3.Connection, request_id: str) -> sqlite3.Row:
    row = conn.execute(_SELECT + " WHERE q.id = ?", (request_id,)).fetchone()
    if not row:
        raise not_found("Re-identification request")
    return row


def _supported_source(run: sqlite3.Row):
    """The read-only source adapter of a run, if its dataset can be re-identified."""
    if run["source_id"] != SEEDED_SOURCE_ID:
        raise ApiError(422, "REID_NOT_SUPPORTED", _NOT_SUPPORTED)
    src = get_source(run["source_id"]).adapter()
    if TABLE not in src.tables() or not set(COLUMNS) <= {c.name for c in src.columns(TABLE)}:
        raise ApiError(422, "REID_NOT_SUPPORTED", _NOT_SUPPORTED)
    return src


# ───────────────────────── request ─────────────────────────

def create_request(body: dict) -> dict:
    tokens = body.get("tokens") or []
    if not 1 <= len(tokens) <= MAX_TOKENS:
        raise ApiError(422, "VALIDATION_ERROR", f"Send between 1 and {MAX_TOKENS:,} tokens.",
                       {"max_tokens": MAX_TOKENS})
    cleaned, invalid = [], 0
    for token in tokens:
        match = crypto.PSN_TOKEN_RE.fullmatch(token.strip()) if isinstance(token, str) else None
        if match is None or match.group(1) != "sub":
            invalid += 1
        else:
            cleaned.append(match.group())
    if invalid:                                         # say how many, never which: values are not echoed
        raise ApiError(422, "INVALID_TOKENS",
                       f"{invalid} of {len(tokens)} token(s) are not hashed subscriber IDs (psn:v1:sub:<64 hex>).",
                       {"invalid": invalid})
    tokens = list(dict.fromkeys(cleaned))               # de-duplicated, order kept (it is the analyst's ranking)
    purpose = _clean(body.get("purpose"))
    if not purpose:
        raise ApiError(422, "VALIDATION_ERROR", "State the purpose of the re-identification.")
    if len(purpose) > MAX_PURPOSE:
        raise ApiError(422, "VALIDATION_ERROR", f"The purpose is limited to {MAX_PURPOSE} characters.")
    label = _clean(body.get("label"))
    if len(label) > MAX_LABEL:
        raise ApiError(422, "VALIDATION_ERROR", f"The label is limited to {MAX_LABEL} characters.")
    label = label or f"{len(tokens):,} subscriber(s)"

    request_id = f"reid_{datetime.now(timezone.utc).strftime('%Y%m%d')}_{secrets.token_hex(4)}"
    with meta(write=True) as conn:
        if body.get("run_id"):
            run = conn.execute("SELECT * FROM runs WHERE id = ?", (body["run_id"],)).fetchone()
            if not run:
                raise not_found("Run")
        else:                                           # latest published copy of the built-in customer database
            run = conn.execute(
                "SELECT * FROM runs WHERE state = 'PUBLISHED' AND source_id = ? "
                "ORDER BY finished_at DESC, created_at DESC, id DESC LIMIT 1", (SEEDED_SOURCE_ID,)).fetchone()
            if not run:
                raise ApiError(409, "NO_PUBLISHED_RUN", "There is no published copy of the customer database yet.")
        # The key version of the copy this run published. Fixed on the request now, so it is resolved the
        # same way whatever happens to the run or the key ring afterwards. (A run whose plan was reopened
        # is not PUBLISHED any more but its copy is still in place: what counts is that it published.)
        key_ids = run_keys.for_published(conn, run["id"])
        if key_ids is None:
            raise ApiError(409, "INVALID_STATE", "Re-identification needs a published copy: this run has not "
                                                 "been published.", {"state": run["state"]})
        _supported_source(run)
        conn.execute(
            "INSERT INTO reid_requests (id, created_at, requested_by, purpose, label, run_id, hmac_key_id, "
            "tokens_json, count, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')",
            (request_id, now_iso(), reviewer_name(), purpose, label, run["id"], key_ids.pseudonym,
             json.dumps(tokens), len(tokens)))
        audit.log(conn, "reid.requested", run["id"], status="info",
                  message=f"Re-identification request {request_id} (“{label}”) filed for {len(tokens):,} hashed "
                          f"subscriber ID(s). Purpose: {purpose}",
                  counts={"tokens": len(tokens)})
        return _public(_load(conn, request_id))


def list_requests(limit: int = 200) -> list[dict]:
    limit = max(1, min(int(limit), 500))
    with meta() as conn:
        rows = conn.execute(_SELECT + " ORDER BY q.created_at DESC, q.rowid DESC LIMIT ?", (limit,)).fetchall()
    return [_public(r) for r in rows]


# ───────────────────────── decision ─────────────────────────

def decide(request_id: str, approve: bool, note: str | None) -> dict:
    note = _clean(note)
    if len(note) > MAX_NOTE:
        raise ApiError(422, "VALIDATION_ERROR", f"The note is limited to {MAX_NOTE} characters.")
    if not approve and not note:
        raise ApiError(422, "VALIDATION_ERROR", "Give the reason for rejecting the request.")
    with meta(write=True) as conn:
        row = _load(conn, request_id)
        if row["status"] != "pending":
            raise ApiError(409, "INVALID_STATE", f"This request was already {row['status']}.",
                           {"state": row["status"]})
        status = "approved" if approve else "rejected"
        conn.execute("UPDATE reid_requests SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? "
                     "WHERE id = ? AND status = 'pending'",
                     (status, reviewer_name(), now_iso(), note or None, request_id))
        audit.log(conn, f"reid.{status}", row["run_id"], status="ok" if approve else "info",
                  message=f"Re-identification request {request_id} (“{row['label']}”, {row['count']:,} hashed "
                          f"subscriber ID(s)) {status}. Purpose: {row['purpose']}"
                          + (f" · Note: {note}" if note else ""),
                  counts={"tokens": row["count"]})
        return _public(_load(conn, request_id))


# ───────────────────────── result (resolved on demand, never stored) ─────────────────────────

def resolve(request_id: str, exported: bool = False) -> dict:
    """Customers behind an APPROVED request, read from the source at this moment.

    The source is opened read-only. Every subscriber ID in it is hashed with the HMAC key version the
    run was written with (not the active one: after a key rotation the active key gives other tokens)
    and compared with the requested tokens. Nothing resolved is written anywhere; the request keeps
    a count and the audit trail an entry."""
    with meta() as conn:
        row = _load(conn, request_id)
        run = conn.execute("SELECT * FROM runs WHERE id = ?", (row["run_id"],)).fetchone()
    if row["status"] != "approved":
        message = ("This request has not been decided yet. A result exists only for an approved request."
                   if row["status"] == "pending" else "This request was rejected. There is no result.")
        raise ApiError(409, "REID_NOT_APPROVED", message, {"state": row["status"]})
    if run is None:
        raise ApiError(409, "RUN_MISSING", "The run this request refers to no longer exists.")
    src = _supported_source(run)
    tokens = json.loads(row["tokens_json"])
    wanted = set(tokens)
    found: dict[str, tuple] = {}
    key_at = COLUMNS.index(KEY_COLUMN)
    source_conn = src.connect()                              # read-only connection (mode=ro, query_only)
    try:
        for record in source_conn.execute(f"SELECT {', '.join(q(c) for c in COLUMNS)} FROM {q(TABLE)}"):
            if record[key_at] is None:
                continue
            token = crypto.pseudonym("sub", str(record[key_at]), row["hmac_key_id"])
            if token in wanted:
                found[token] = tuple(record)
    except crypto.UnknownKeyError:
        raise ApiError(409, "KEY_UNAVAILABLE",
                       f"Key version {row['hmac_key_id']}, which this copy was written with, is not in the key "
                       "ring. Its hashed IDs cannot be resolved.") from None
    finally:
        source_conn.close()
    rows = [{"token": t, **dict(zip(COLUMNS, found[t]))} for t in tokens if t in found]
    resolved, unresolved = len(rows), len(tokens) - len(rows)
    with meta(write=True) as conn:
        conn.execute("UPDATE reid_requests SET resolved_count = ? WHERE id = ?", (resolved, request_id))
        audit.log(conn, "reid.exported" if exported else "reid.viewed", row["run_id"],
                  message=f"Customers behind re-identification request {request_id} (“{row['label']}”) "
                          f"{'exported as CSV' if exported else 'viewed'}: {resolved:,} of {len(tokens):,} hashed "
                          f"subscriber ID(s) resolved from the source with key {row['hmac_key_id']}. "
                          f"Purpose: {row['purpose']}",
                  counts={"requested": len(tokens), "resolved": resolved, "unresolved": unresolved})
        request = _public(_load(conn, request_id))
    return {"request": request, "columns": list(COLUMNS), "rows": rows, "resolved": resolved,
            "unresolved": unresolved}


def to_csv(result: dict) -> str:
    """Formula-safe CSV of a result (same rule as the audit and protected exports)."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\r\n")
    header = ["token", *result["columns"]]
    writer.writerow(header)
    for row in result["rows"]:
        writer.writerow(["" if row[c] is None else safe_cell(row[c]) for c in header])
    return buf.getvalue()


# ───────────────────────── routes ─────────────────────────

@router.post("/requests")
def reid_create(body: RequestIn):
    return create_request(body.model_dump())


@router.get("/requests")
def reid_list(limit: int = 200):
    return {"requests": list_requests(limit)}


@router.post("/requests/{request_id}/approve")
def reid_approve(request_id: str, body: ApproveIn | None = None):
    return decide(request_id, True, body.note if body else None)


@router.post("/requests/{request_id}/reject")
def reid_reject(request_id: str, body: RejectIn):
    return decide(request_id, False, body.reason)


@router.get("/requests/{request_id}/result")
def reid_result(request_id: str, format: str = Query("json")):
    fmt = format.lower()
    if fmt not in ("json", "csv"):
        raise ApiError(422, "VALIDATION_ERROR", "format must be json or csv.")
    result = resolve(request_id, exported=fmt == "csv")
    if fmt == "json":
        return JSONResponse(result, headers=_NO_STORE)
    name = "".join(ch for ch in f"reidentified_{request_id}.csv" if ch.isalnum() or ch in "._-")
    return PlainTextResponse(to_csv(result), media_type="text/csv; charset=utf-8",
                             headers={**_NO_STORE, "Content-Disposition": f'attachment; filename="{name}"'})
