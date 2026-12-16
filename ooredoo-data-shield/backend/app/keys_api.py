"""Key ring and the on-prem decrypt tool.

``GET /api/keys`` lists the key versions (ids, dates, status, how many published runs carry each);
``POST /api/keys/rotate`` adds a version; ``POST /api/keys/decrypt`` turns encrypted envelopes back
into values. Key material is never returned, logged or audited: only key ids and counts are.

Who may call what is decided in one place, ``identity.IdentityMiddleware``: the POST routes are for
the approver (Privacy Office) only, and the analyst reaches none of these paths.
"""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from . import audit, run_keys
from .db import meta
from .errors import ApiError
from .transforms import crypto

router = APIRouter(prefix="/api/keys", tags=["keys"])

MAX_TOKENS = 200
MAX_TOKEN_CHARS = 100_000

_DECRYPT_MESSAGES = {
    "MALFORMED_TOKEN": "This is not an encrypted value. Expected enc:v1:<key>:… or enc:v1d:<key>:….",
    "UNKNOWN_KEY": "The value names a key version that is not in the key ring.",
    "AUTHENTICATION_FAILED": "The value failed authentication: it was altered or was not written with this key.",
}
_HASHED_MESSAGE = ("A hashed value (psn:v1:…) cannot be decrypted: hashing has no way back. "
                   "To find the customer behind a hashed ID, file a re-identification request.")


class RotateIn(BaseModel):
    confirm: str = Field(max_length=20)


class DecryptIn(BaseModel):
    token: str | None = Field(default=None, max_length=MAX_TOKEN_CHARS)
    tokens: list[str] | None = None


def keys_payload() -> dict:
    info = crypto.key_ring_info()
    with meta() as conn:
        counts = run_keys.published_counts(conn)
    for version in info["versions"]:
        version["runs"] = counts.get(version["encryption_key_id"], 0)
    where = ("supplied through the environment of the engine" if info["source"] == crypto.SOURCE_ENV
             else "held in a local key file on the engine host")
    info["kms"] = {"status": "not_configured", "label": "Cloud KMS / HSM",
                   "detail": f"Keys are {where}; wrapping them with a key held in a KMS or an HSM is not implemented."}
    return info


@router.get("")
def keys_get():
    return keys_payload()


@router.post("/rotate")
def keys_rotate(body: RotateIn):
    """Add a key version and make it the active one. Copies already written keep their version
    (they are not re-keyed); copies written from now on do not join with them on hashed columns."""
    if body.confirm != "ROTATE":
        raise ApiError(422, "CONFIRMATION_REQUIRED", 'Send {"confirm": "ROTATE"} to rotate the keys.')
    if not crypto.key_ring_info()["can_rotate"]:
        raise ApiError(409, "KEYS_MANAGED_EXTERNALLY",
                       "The keys come from the environment and are managed outside the engine. Rotate them there.")
    with meta(write=True) as conn:     # holds the write lock: no transformation can start while the keys change
        busy = conn.execute("SELECT COUNT(*) FROM runs WHERE state IN ('TRANSFORMING', 'VALIDATING')").fetchone()[0]
        if busy:
            raise ApiError(409, "RUN_IN_PROGRESS",
                           f"{busy} run(s) are being transformed. Rotate the keys when they have finished.",
                           {"runs": busy})
        try:
            old, new = crypto.rotate_keys()
        except crypto.KeyRotationError:
            raise ApiError(409, "KEYS_MANAGED_EXTERNALLY",
                           "The keys come from the environment and are managed outside the engine. "
                           "Rotate them there.") from None
        audit.log(conn, "keys.rotated",
                  message=f"Keys rotated: {old.encryption}/{old.pseudonym} retired, {new.encryption}/{new.pseudonym} "
                          "active. Copies already written keep their key version; new copies use the new one and do "
                          "not join with older copies on hashed columns.",
                  counts={"versions": len(crypto.key_ring_info()["versions"])})
    return keys_payload()


def _decrypt(token: str) -> dict:
    """One envelope → its value. Raises ``crypto.DecryptionError`` (its ``code`` is safe to return)."""
    token = token.strip()
    if len(token) > MAX_TOKEN_CHARS:
        raise crypto.DecryptionError("Malformed envelope", "MALFORMED_TOKEN")
    key_id, deterministic = crypto.envelope_key(token)
    try:
        plaintext = crypto.decrypt_value(token)
    except crypto.DecryptionError:
        raise
    except Exception:  # noqa: BLE001 - never let a library message (it could quote bytes) reach the client
        raise crypto.DecryptionError("Authentication failed", "AUTHENTICATION_FAILED") from None
    return {"plaintext": plaintext, "key_id": key_id, "deterministic": deterministic}


def _message(code: str, token: str) -> str:
    if code == "MALFORMED_TOKEN" and crypto.PSN_TOKEN_RE.fullmatch(token.strip()):
        return _HASHED_MESSAGE
    return _DECRYPT_MESSAGES.get(code, _DECRYPT_MESSAGES["AUTHENTICATION_FAILED"])


def _audit(requested: int, decrypted: int, key_ids: set[str], reasons: set[str]) -> None:
    """Metadata only: how many, with which key ids. Never a value and never an envelope."""
    keys = f" (key {', '.join(sorted(key_ids))})" if key_ids else ""
    why = f" Not decrypted: {', '.join(sorted(reasons))}." if reasons else ""
    audit.log_now("keys.decrypted", status="ok" if decrypted else "failed",
                  message=f"{decrypted} of {requested} encrypted value(s) decrypted on request{keys}.{why}",
                  counts={"requested": requested, "decrypted": decrypted, "failed": requested - decrypted})


@router.post("/decrypt")
def keys_decrypt(body: DecryptIn):
    """``{"token": …}`` → one value, or ``{"tokens": […]}`` (at most 200) → one result per envelope."""
    if (body.token is None) == (body.tokens is None):
        raise ApiError(422, "VALIDATION_ERROR", "Send either token (one value) or tokens (a list).")
    if body.token is not None:
        try:
            result = _decrypt(body.token)
        except crypto.DecryptionError as exc:
            _audit(1, 0, set(), {exc.code})
            raise ApiError(422, exc.code, _message(exc.code, body.token)) from None
        _audit(1, 1, {result["key_id"]}, set())
        return result
    if not 1 <= len(body.tokens) <= MAX_TOKENS:
        raise ApiError(422, "VALIDATION_ERROR", f"Send between 1 and {MAX_TOKENS} values at a time.",
                       {"max_tokens": MAX_TOKENS})
    results, key_ids, reasons = [], set(), set()
    for token in body.tokens:
        try:
            one = _decrypt(token)
        except crypto.DecryptionError as exc:
            reasons.add(exc.code)
            results.append({"token": token, "plaintext": None, "key_id": None, "deterministic": None,
                            "error": exc.code})
            continue
        key_ids.add(one["key_id"])
        results.append({"token": token, **one, "error": None})
    _audit(len(results), sum(r["error"] is None for r in results), key_ids, reasons)
    return {"results": results}
