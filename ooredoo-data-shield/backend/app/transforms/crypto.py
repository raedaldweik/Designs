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

Keys come from the environment or a local demo key file. They never leave this
module: nothing here is returned by the API, logged, audited or written to a dataset.
Production key management / rotation needs a dedicated design.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import threading

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM, AESSIV
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from ..config import get_config

REDACTED = "[REDACTED]"
ENC_KEY_ID = "k1"
HMAC_KEY_ID = "h1"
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


class DecryptionError(Exception):
    pass


class _Keys:
    __slots__ = ("enc", "mac", "source", "aes", "siv")

    def __init__(self, enc: bytes, mac: bytes, source: str):
        if len(enc) != 32 or len(mac) != 32:
            raise ValueError("Keys must be 32 bytes")
        if hmac.compare_digest(enc, mac):
            raise ValueError("Encryption and HMAC keys must differ")
        self.enc, self.mac, self.source = enc, mac, source
        self.aes = AESGCM(enc)
        # Separate 512-bit AES-SIV key (AES-256-SIV) derived from the encryption key; never reused for GCM.
        self.siv = AESSIV(HKDF(algorithm=hashes.SHA256(), length=64, salt=None, info=_SIV_INFO).derive(enc))


_lock = threading.Lock()
_cache: dict[str, _Keys] = {}


def _b64decode_key(text: str) -> bytes:
    text = text.strip()
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text.replace("+", "-").replace("/", "_") + pad)


def _load_keys() -> _Keys:
    cfg = get_config()
    env_enc, env_mac = os.environ.get("DATASHIELD_ENC_KEY"), os.environ.get("DATASHIELD_HMAC_KEY")
    cache_key = f"{cfg.keys_file}|{bool(env_enc and env_mac)}"
    with _lock:
        if cache_key in _cache:
            return _cache[cache_key]
        if env_enc and env_mac:
            keys = _Keys(_b64decode_key(env_enc), _b64decode_key(env_mac), "env")
        else:
            path = cfg.keys_file
            if path.exists():
                data = json.loads(path.read_text())
                keys = _Keys(_b64decode_key(data["encryption_key"]), _b64decode_key(data["hmac_key"]),
                             "generated_demo_file")
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                enc, mac = os.urandom(32), os.urandom(32)
                fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w") as fh:
                    json.dump({
                        "note": "DEMO KEYS — generated locally for synthetic data only. Never commit or reuse.",
                        "encryption_key_id": ENC_KEY_ID,
                        "hmac_key_id": HMAC_KEY_ID,
                        "encryption_key": base64.urlsafe_b64encode(enc).decode(),
                        "hmac_key": base64.urlsafe_b64encode(mac).decode(),
                    }, fh)
                os.chmod(str(path), 0o600)
                keys = _Keys(enc, mac, "generated_demo_file")
        _cache.clear()
        _cache[cache_key] = keys
        return keys


def reset_key_cache() -> None:
    with _lock:
        _cache.clear()


def key_info() -> dict:
    """Non-secret key metadata for the settings screen."""
    keys = _load_keys()
    return {"encryption_key_id": ENC_KEY_ID, "hmac_key_id": HMAC_KEY_ID, "source": keys.source}


# ───────────────────────── encryption ─────────────────────────

def encrypt_value(plaintext: str) -> str:
    keys = _load_keys()
    nonce = os.urandom(12)  # fresh, unique 96-bit nonce per value
    blob = nonce + keys.aes.encrypt(nonce, plaintext.encode("utf-8"), _AAD_PREFIX + ENC_KEY_ID.encode())
    return f"enc:v1:{ENC_KEY_ID}:{base64.urlsafe_b64encode(blob).rstrip(b'=').decode()}"


def encrypt_deterministic(plaintext: str) -> str:
    """AES-SIV: equal plaintexts give equal envelopes (needed for join keys). Reveals equality only."""
    keys = _load_keys()
    blob = keys.siv.encrypt(plaintext.encode("utf-8"), [_SIV_AAD + ENC_KEY_ID.encode()])
    return f"enc:v1d:{ENC_KEY_ID}:{base64.urlsafe_b64encode(blob).rstrip(b'=').decode()}"


def is_deterministic_token(token: str) -> bool:
    return token.startswith("enc:v1d:")


def decrypt_value(token: str) -> str:
    """Authenticated decryption of either envelope. Used only inside the validation process and tests."""
    m = ENC_TOKEN_RE.fullmatch(token)
    if not m:
        raise DecryptionError("Malformed envelope")
    deterministic, key_id, payload = m.group(1) == "d", m.group(2), m.group(3)
    if key_id != ENC_KEY_ID:
        raise DecryptionError("Unknown key id")
    try:
        blob = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
    except Exception as exc:  # noqa: BLE001
        raise DecryptionError("Malformed envelope payload") from exc
    keys = _load_keys()
    if deterministic:
        if len(blob) < 16:
            raise DecryptionError("Envelope too short")
        try:
            return keys.siv.decrypt(blob, [_SIV_AAD + key_id.encode()]).decode("utf-8")
        except InvalidTag as exc:
            raise DecryptionError("Authentication failed") from exc
    if len(blob) < 12 + 16:
        raise DecryptionError("Envelope too short")
    try:
        return keys.aes.decrypt(blob[:12], blob[12:], _AAD_PREFIX + key_id.encode()).decode("utf-8")
    except InvalidTag as exc:
        raise DecryptionError("Authentication failed") from exc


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


def pseudonym(domain: str, value: str) -> str:
    keys = _load_keys()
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
