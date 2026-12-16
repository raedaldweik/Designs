"""Vetted cryptographic primitives for the protection engine.

* Encryption: AES-256-GCM (``cryptography`` AESGCM), fresh random 96-bit nonce per
  value, authenticated context, versioned envelope ``enc:v1:<key-id>:<base64url>``.
* Deterministic encryption for join keys: AES-SIV (``cryptography`` AESSIV) with a
  key derived from the encryption key by HKDF-SHA256. Equal inputs give equal
  ciphertext so joins survive; envelope ``enc:v1d:<key-id>:<base64url>``. It
  reveals equality (and nothing else) by design.
* Pseudonymisation: HMAC-SHA256 with a *separate* key, per-domain normalisation,
  versioned output ``psn:v1:<domain>:<64 hex>``.
* Redaction marker: ``[REDACTED]``.

Key versions
------------
Keys are held in a key ring: versions ``k1``/``h1``, ``k2``/``h2``, … Each version is
one AES-256 key and one separate HMAC key. Exactly one version is ``active``; every
other version is ``retired`` and kept.

* New envelopes and pseudonyms are written with the active version (a run fixes the
  version it starts with and uses it for the whole transformation).
* An envelope names its key id, so decryption works for every version in the ring,
  retired ones included.
* A pseudonym does NOT name its key. Whoever recomputes one (validation, re-identification)
  has to say which HMAC version the copy was written with; the engine records that per
  run (``run_keys``) and passes it in as ``key_id``.

Rotation (``rotate_keys``) adds a version and retires the previous one. What follows from it:

* A new HMAC key gives every value a different pseudonym. A copy written before a rotation
  and a copy written after it no longer join on hashed columns. The same holds for
  deterministic (AES-SIV) envelopes, whose key is derived from the encryption key.
* Existing copies are not re-keyed. They stay verifiable and recoverable with their own,
  now retired, version. Moving a copy to the new version means running it again.
* A retired version is never deleted here: without it, its envelopes cannot be decrypted
  and its pseudonyms can be neither verified nor re-identified.

Keys come from the environment or a local key file. Keys from the environment are one
version (``k1``/``h1``) managed outside the engine: they cannot be rotated from here.
Key material never leaves this module: nothing here is returned by the API, logged,
audited or written to a dataset. Only key ids and dates are reported. Wrapping the key
file with a KMS / HSM key is not implemented.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import NamedTuple

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM, AESSIV
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from ..config import get_config

REDACTED = "[REDACTED]"
ACTIVE, RETIRED = "active", "retired"
SOURCE_ENV, SOURCE_FILE = "env", "generated_demo_file"
_KEY_FILE_FORMAT = 2
_KEY_FILE_NOTE = "Generated locally. Never commit, copy or reuse. Retired versions are still needed: do not delete them."
_KEY_ID_RE = re.compile(r"[A-Za-z0-9]+")
_AAD_PREFIX = b"ooredoo-data-shield:v1:"
_SIV_INFO = b"ooredoo-data-shield:v1:aes-siv:join-keys"
_SIV_AAD = b"ooredoo-data-shield:v1d:"

DOMAINS = {
    "CUSTOM_SUBSCRIBER_ID": "sub",
    "EMAIL_ADDRESS": "email",
    "PHONE_NUMBER": "phone",
    "CUSTOM_IMEI": "imei",
    "CUSTOM_IMSI": "imsi",
    "CUSTOM_PAYMENT_REFERENCE": "payref",
    "IP_ADDRESS": "ip",
}
DOMAIN_TO_INFO = {v: k for k, v in DOMAINS.items()}
GENERIC_DOMAIN = "generic"

ENC_TOKEN_RE = re.compile(r"enc:v1(d?):([A-Za-z0-9]+):([A-Za-z0-9_\-]{22,})")
PSN_TOKEN_RE = re.compile(r"psn:v1:(sub|email|phone|imei|imsi|payref|ip|generic):([0-9a-f]{64})(?![0-9a-f])")
REDACTED_RE = re.compile(re.escape(REDACTED))
TOKEN_RE = re.compile(
    r"(?P<enc>enc:v1d?:[A-Za-z0-9]+:[A-Za-z0-9_\-]{22,})"
    r"|(?P<psn>psn:v1:(?:sub|email|phone|imei|imsi|payref|ip|generic):[0-9a-f]{64}(?![0-9a-f]))"
    r"|(?P<red>\[REDACTED\])"
)


class KeyIds(NamedTuple):
    """The non-secret ids of one key version: which AES key and which HMAC key."""
    encryption: str
    pseudonym: str


class DecryptionError(Exception):
    """``code`` is safe to hand to a client: MALFORMED_TOKEN, UNKNOWN_KEY or AUTHENTICATION_FAILED."""

    def __init__(self, message: str = "Decryption failed", code: str = "AUTHENTICATION_FAILED"):
        super().__init__(message)
        self.code = code


class UnknownKeyError(LookupError):
    """A key id that is not in the ring was asked for."""


class KeyRotationError(Exception):
    """The keys cannot be rotated from inside the engine (they come from the environment)."""


class _Keys:
    """One key version. The key material stays inside this object."""
    __slots__ = ("version", "enc_id", "mac_id", "created_at", "status", "retired_at", "enc", "mac", "aes", "siv")

    def __init__(self, enc: bytes, mac: bytes, version: int = 1, enc_id: str | None = None,
                 mac_id: str | None = None, created_at: str | None = None, status: str = ACTIVE,
                 retired_at: str | None = None):
        if len(enc) != 32 or len(mac) != 32:
            raise ValueError("Keys must be 32 bytes")
        if hmac.compare_digest(enc, mac):
            raise ValueError("Encryption and HMAC keys must differ")
        self.version = int(version)
        self.enc_id, self.mac_id = enc_id or f"k{self.version}", mac_id or f"h{self.version}"
        if not _KEY_ID_RE.fullmatch(self.enc_id) or not _KEY_ID_RE.fullmatch(self.mac_id):
            raise ValueError("Key ids must be alphanumeric")
        if status not in (ACTIVE, RETIRED):
            raise ValueError("Key status must be active or retired")
        self.created_at, self.status, self.retired_at = created_at, status, retired_at
        self.enc, self.mac = enc, mac
        self.aes = AESGCM(enc)
        # Separate 512-bit AES-SIV key (AES-256-SIV) derived from the encryption key; never reused for GCM.
        self.siv = AESSIV(HKDF(algorithm=hashes.SHA256(), length=64, salt=None, info=_SIV_INFO).derive(enc))

    @property
    def ids(self) -> KeyIds:
        return KeyIds(self.enc_id, self.mac_id)


class _Ring:
    """Every known key version; exactly one is active."""
    __slots__ = ("source", "versions", "active", "by_enc", "by_mac")

    def __init__(self, source: str, versions: list[_Keys]):
        versions = sorted(versions, key=lambda k: k.version)
        active = [k for k in versions if k.status == ACTIVE]
        if len(active) != 1:
            raise ValueError("The key ring must have exactly one active version")
        self.source, self.versions, self.active = source, versions, active[0]
        self.by_enc = {k.enc_id: k for k in versions}
        self.by_mac = {k.mac_id: k for k in versions}
        if len(self.by_enc) != len(versions) or len(self.by_mac) != len(versions) \
                or len({k.version for k in versions}) != len(versions):
            raise ValueError("Key versions and ids must be unique")


_lock = threading.RLock()
_cache: dict[str, _Ring] = {}


def _now_iso() -> str:
    now = datetime.now(timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def _b64decode_key(text: str) -> bytes:
    text = text.strip()
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text.replace("+", "-").replace("/", "_") + pad)


def _parse_key_file(data: dict, path: Path) -> tuple[list[_Keys], bool]:
    """→ (versions, needs_upgrade). Reads the key ring format and the single-key file of the first release."""
    if isinstance(data.get("versions"), list):
        return [_Keys(_b64decode_key(v["encryption_key"]), _b64decode_key(v["hmac_key"]), int(v["version"]),
                      v.get("encryption_key_id"), v.get("hmac_key_id"), v.get("created_at"),
                      v.get("status") or RETIRED, v.get("retired_at")) for v in data["versions"]], False
    # First release: one key pair at the top level. It becomes version 1, dated by the file itself.
    try:
        created = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    except OSError:
        created = None
    return [_Keys(_b64decode_key(data["encryption_key"]), _b64decode_key(data["hmac_key"]), 1,
                  data.get("encryption_key_id"), data.get("hmac_key_id"), created, ACTIVE)], True


def _write_key_file(path: Path, versions: list[_Keys]) -> None:
    """Replace the key file atomically: a temporary file created 0600 in the same directory, flushed to
    disk, then renamed over the old one. A crash leaves either the old ring or the new one, never half."""
    doc = {"note": _KEY_FILE_NOTE, "format": _KEY_FILE_FORMAT, "versions": [{
        "version": k.version, "encryption_key_id": k.enc_id, "hmac_key_id": k.mac_id,
        "created_at": k.created_at, "status": k.status, "retired_at": k.retired_at,
        "encryption_key": base64.urlsafe_b64encode(k.enc).decode(),
        "hmac_key": base64.urlsafe_b64encode(k.mac).decode(),
    } for k in sorted(versions, key=lambda k: k.version)]}
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    try:
        os.unlink(str(tmp))
    except FileNotFoundError:
        pass
    fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "w") as fh:
            json.dump(doc, fh, indent=1)
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(str(tmp), 0o600)
        os.replace(str(tmp), str(path))
    except BaseException:
        try:
            os.unlink(str(tmp))
        except OSError:
            pass
        raise


def _ring_from_file(path: Path) -> _Ring:
    if path.exists():
        versions, needs_upgrade = _parse_key_file(json.loads(path.read_text()), path)
        ring = _Ring(SOURCE_FILE, versions)
        if needs_upgrade:
            try:                                   # same keys, key ring format
                _write_key_file(path, ring.versions)
            except OSError:
                pass                               # read-only location: keep working from the old file
        return ring
    ring = _Ring(SOURCE_FILE, [_Keys(os.urandom(32), os.urandom(32), 1, created_at=_now_iso())])
    _write_key_file(path, ring.versions)
    return ring


def _cache_key() -> tuple[str, bool]:
    env = bool(os.environ.get("DATASHIELD_ENC_KEY") and os.environ.get("DATASHIELD_HMAC_KEY"))
    return f"{get_config().keys_file}|{env}", env


def _load_ring() -> _Ring:
    cache_key, env = _cache_key()
    with _lock:
        ring = _cache.get(cache_key)
        if ring is None:
            if env:
                # One version, managed outside the engine: no creation date is known here.
                ring = _Ring(SOURCE_ENV, [_Keys(_b64decode_key(os.environ["DATASHIELD_ENC_KEY"]),
                                                _b64decode_key(os.environ["DATASHIELD_HMAC_KEY"]), 1)])
            else:
                ring = _ring_from_file(get_config().keys_file)
            _cache.clear()
            _cache[cache_key] = ring
        return ring


def reset_key_cache() -> None:
    with _lock:
        _cache.clear()


# ───────────────────────── key ring (ids and dates only) ─────────────────────────

def key_info() -> dict:
    """Non-secret key metadata for the settings screen: the ACTIVE ids and where the keys come from."""
    ring = _load_ring()
    return {"encryption_key_id": ring.active.enc_id, "hmac_key_id": ring.active.mac_id, "source": ring.source}


def active_key_ids() -> KeyIds:
    """The version new envelopes and pseudonyms are written with."""
    return _load_ring().active.ids


def first_key_ids() -> KeyIds:
    """The oldest version in the ring: what every copy was written with before versions were recorded."""
    return _load_ring().versions[0].ids


def key_ring_info() -> dict:
    """Every key version, newest first: ids, dates and status. Never key material."""
    ring = _load_ring()
    return {
        "source": ring.source,
        "can_rotate": ring.source != SOURCE_ENV,
        "active": {"encryption_key_id": ring.active.enc_id, "hmac_key_id": ring.active.mac_id},
        "versions": [{"version": k.version, "encryption_key_id": k.enc_id, "hmac_key_id": k.mac_id,
                      "created_at": k.created_at, "status": k.status, "retired_at": k.retired_at}
                     for k in reversed(ring.versions)],
    }


def rotate_keys() -> tuple[KeyIds, KeyIds]:
    """Add a new key version (fresh random AES and HMAC keys), make it the active one and retire
    the previous one. → (previous ids, new ids).

    What this does and does not do:

    * From now on envelopes and pseudonyms are written with the new version.
    * The new HMAC key gives every value a new pseudonym (and the new encryption key a new
      deterministic envelope): a copy written before the rotation and a copy written after it
      no longer join on hashed or deterministically encrypted columns.
    * Copies that already exist are NOT re-keyed. The retired version stays in the ring, so they
      still decrypt, validate and re-identify with it. Re-keying a copy means running it again.

    Keys from the environment are managed outside the engine and raise ``KeyRotationError``."""
    cache_key, env = _cache_key()
    with _lock:
        if env or _load_ring().source == SOURCE_ENV:
            raise KeyRotationError("Keys come from the environment and are managed outside the engine.")
        path = get_config().keys_file
        # Start from what is on disk, not from memory, so no version another process added is lost.
        current = _Ring(SOURCE_FILE, _parse_key_file(json.loads(path.read_text()), path)[0]) if path.exists() \
            else _load_ring()
        now = _now_iso()
        number = max(k.version for k in current.versions) + 1
        fresh = _Keys(os.urandom(32), os.urandom(32), number, created_at=now)
        if fresh.enc_id in current.by_enc or fresh.mac_id in current.by_mac:
            raise KeyRotationError("The next key id is already in use.")
        kept = [k if k.status == RETIRED else
                _Keys(k.enc, k.mac, k.version, k.enc_id, k.mac_id, k.created_at, RETIRED, now)
                for k in current.versions]
        ring = _Ring(SOURCE_FILE, [*kept, fresh])
        _write_key_file(path, ring.versions)        # on failure nothing changes: the old ring stays active
        _cache.clear()
        _cache[cache_key] = ring
        return current.active.ids, fresh.ids


def _enc_keys(key_id: str | None) -> _Keys:
    ring = _load_ring()
    if key_id is None:
        return ring.active
    keys = ring.by_enc.get(key_id)
    if keys is None:
        raise UnknownKeyError("Unknown encryption key id")
    return keys


def _mac_keys(key_id: str | None) -> _Keys:
    ring = _load_ring()
    if key_id is None:
        return ring.active
    keys = ring.by_mac.get(key_id)
    if keys is None:
        raise UnknownKeyError("Unknown HMAC key id")
    return keys


# ───────────────────────── encryption ─────────────────────────

def encrypt_value(plaintext: str, key_id: str | None = None) -> str:
    """AES-256-GCM envelope. ``key_id``: a specific known version (the one a run started with);
    default is the active version."""
    keys = _enc_keys(key_id)
    nonce = os.urandom(12)  # fresh, unique 96-bit nonce per value
    blob = nonce + keys.aes.encrypt(nonce, plaintext.encode("utf-8"), _AAD_PREFIX + keys.enc_id.encode())
    return f"enc:v1:{keys.enc_id}:{base64.urlsafe_b64encode(blob).rstrip(b'=').decode()}"


def encrypt_deterministic(plaintext: str, key_id: str | None = None) -> str:
    """AES-SIV: equal plaintexts give equal envelopes (needed for join keys). Reveals equality only.

    Equal only under the same key version: pass the ``key_id`` a copy was written with to
    recompute its envelopes. Default is the active version."""
    keys = _enc_keys(key_id)
    blob = keys.siv.encrypt(plaintext.encode("utf-8"), [_SIV_AAD + keys.enc_id.encode()])
    return f"enc:v1d:{keys.enc_id}:{base64.urlsafe_b64encode(blob).rstrip(b'=').decode()}"


def is_deterministic_token(token: str) -> bool:
    return token.startswith("enc:v1d:")


def envelope_key(token: str) -> tuple[str, bool]:
    """→ (key id, deterministic) named by a well-formed envelope, without decrypting it."""
    m = ENC_TOKEN_RE.fullmatch(token)
    if not m:
        raise DecryptionError("Malformed envelope", "MALFORMED_TOKEN")
    return m.group(2), m.group(1) == "d"


def decrypt_value(token: str) -> str:
    """Authenticated decryption of either envelope, with whichever known key version the envelope
    names (active or retired). Used by the validation gate, the on-prem decrypt tool and tests."""
    m = ENC_TOKEN_RE.fullmatch(token)
    if not m:
        raise DecryptionError("Malformed envelope", "MALFORMED_TOKEN")
    deterministic, key_id, payload = m.group(1) == "d", m.group(2), m.group(3)
    keys = _load_ring().by_enc.get(key_id)
    if keys is None:
        raise DecryptionError("Unknown key id", "UNKNOWN_KEY")
    try:
        blob = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
    except Exception as exc:  # noqa: BLE001
        raise DecryptionError("Malformed envelope payload", "MALFORMED_TOKEN") from exc
    try:
        if deterministic:
            if len(blob) < 16:
                raise DecryptionError("Envelope too short", "MALFORMED_TOKEN")
            return keys.siv.decrypt(blob, [_SIV_AAD + key_id.encode()]).decode("utf-8")
        if len(blob) < 12 + 16:
            raise DecryptionError("Envelope too short", "MALFORMED_TOKEN")
        return keys.aes.decrypt(blob[:12], blob[12:], _AAD_PREFIX + key_id.encode()).decode("utf-8")
    except InvalidTag as exc:
        raise DecryptionError("Authentication failed", "AUTHENTICATION_FAILED") from exc


# ───────────────────────── keyed pseudonyms ─────────────────────────

def normalize(domain: str, value: str) -> str:
    v = value.strip()
    if domain == "sub":
        return v.upper()
    if domain == "email":
        return v.lower()
    if domain == "phone":
        digits = re.sub(r"\D", "", v)
        if digits.startswith("00"):
            digits = digits[2:]
        if len(digits) == 8:          # local Qatar format → add country code so formats converge
            digits = "974" + digits
        return digits
    if domain in ("imei", "imsi"):
        return re.sub(r"\D", "", v)
    return v


def domain_for(info_type: str) -> str:
    return DOMAINS.get(info_type, GENERIC_DOMAIN)


def pseudonym(domain: str, value: str, key_id: str | None = None) -> str:
    """Keyed pseudonym (HMAC-SHA256). The token does not say which key made it.

    ``key_id``: the HMAC version to use; default is the active version. To recompute the tokens
    of an existing copy, pass the version that copy was written with: after a rotation the active
    key gives different tokens, so copies written before and after it do not join."""
    keys = _mac_keys(key_id)
    message = domain.encode() + b"\x1f" + normalize(domain, value).encode("utf-8")
    return f"psn:v1:{domain}:{hmac.new(keys.mac, message, hashlib.sha256).hexdigest()}"


# ───────────────────────── token helpers ─────────────────────────

def find_tokens(text: str) -> list[tuple[int, int, str]]:
    """Well-formed protected tokens in a string → (start, end, action)."""
    out = []
    for m in TOKEN_RE.finditer(text):
        action = "ENCRYPT" if m.lastgroup == "enc" else "HASH" if m.lastgroup == "psn" else "REDACT"
        out.append((m.start(), m.end(), action))
    return out


def blank_tokens(text: str) -> str:
    """Replace every well-formed protected token with spaces (length-preserving) so a
    residual scan inspects everything else in the value."""
    return TOKEN_RE.sub(lambda m: " " * (m.end() - m.start()), text)


def shorten_token(token: str) -> str:
    if token.startswith("psn:v1:"):
        head, _, digest = token.rpartition(":")
        return f"{head}:{digest[:10]}…"
    if token.startswith(("enc:v1:", "enc:v1d:")):
        head, _, payload = token.rpartition(":")
        return f"{head}:{payload[:10]}…"
    return token
