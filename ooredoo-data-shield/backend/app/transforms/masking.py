"""Deterministic, format-preserving character masking (the MASK protection method).

Every masked character becomes ``*``; separators and punctuation are kept and the
length never changes. How much stays visible depends on the infoType — never more
than the characters listed in ``MASK_RULES``. Masking is not reversible and not
joinable (many inputs share one output).
"""
from __future__ import annotations

import re

MASK_CHAR = "*"

# Human-readable summary of what each infoType keeps (used in policy text and the data passport).
MASK_RULES = {
    "PHONE_NUMBER": "country code and last 2 digits kept",
    "EMAIL_ADDRESS": "local part masked, @domain kept",
    "CREDIT_CARD_NUMBER": "last 4 digits kept",
    "CUSTOM_QATAR_ID": "every digit masked",
    "PERSON_NAME": "every letter masked",
    "DATE_OF_BIRTH": "year kept, month and day masked",
    "IP_ADDRESS": "first two octets kept",
    "CUSTOM_IMEI": "first 8 digits (device model code) kept",
    "CUSTOM_IMSI": "first 5 digits (network code) kept",
    "CUSTOM_SUBSCRIBER_ID": "prefix kept, digits masked",
    "CUSTOM_PAYMENT_REFERENCE": "prefix kept, reference masked",
}
DEFAULT_RULE = "every letter and digit masked"

_INTL = re.compile(r"^\s*(\+|00)(\d{1,3})")
_PREFIX = re.compile(r"^\s*[A-Za-z]+[-_ ]?")
_YEAR = re.compile(r"^\s*\d{4}(?=\D)")


def mask_rule(info_type: str) -> str:
    return MASK_RULES.get(info_type, DEFAULT_RULE)


def _mask_all(text: str) -> str:
    return "".join(MASK_CHAR if c.isalnum() else c for c in text)


def _mask_digits(text: str, keep_first: int = 0, keep_last: int = 0) -> str:
    """Mask digits, keeping the first / last N digits; letters are masked, separators kept."""
    positions = [i for i, c in enumerate(text) if c.isdigit()]
    keep = set(positions[:keep_first])
    if keep_last:
        keep |= set(positions[-keep_last:])
    return "".join(c if (i in keep or not c.isalnum()) else MASK_CHAR for i, c in enumerate(text))


def mask_text(info_type: str, raw: str) -> str:
    """Mask one detected value. Length-preserving; never returns more than the documented kept characters."""
    if not raw:
        return raw
    if info_type == "PHONE_NUMBER":
        digits = [i for i, c in enumerate(raw) if c.isdigit()]
        m = _INTL.match(raw)
        lead = 0
        if m:
            lead = sum(1 for c in m.group(0) if c.isdigit())          # "00" prefix and country code stay
        elif len(digits) == 11 and "".join(raw[i] for i in digits).startswith("974"):
            lead = 3
        rest = len(digits) - lead
        tail = 2 if rest >= 6 else 0
        keep = set(digits[:lead]) | (set(digits[-tail:]) if tail else set())
        return "".join(c if (i in keep or not c.isalnum()) else MASK_CHAR for i, c in enumerate(raw))
    if info_type == "EMAIL_ADDRESS":
        at = raw.rfind("@")
        if at <= 0:
            return _mask_all(raw)
        return _mask_all(raw[:at]) + raw[at:]
    if info_type == "CREDIT_CARD_NUMBER":
        return _mask_digits(raw, keep_last=4)
    if info_type == "DATE_OF_BIRTH":
        m = _YEAR.match(raw)
        return _mask_digits(raw, keep_first=4) if m else _mask_all(raw)
    if info_type == "IP_ADDRESS":
        parts = raw.split(".")
        if len(parts) == 4:
            return ".".join(parts[:2] + [_mask_all(p) for p in parts[2:]])
        return _mask_all(raw)
    if info_type == "CUSTOM_IMEI":
        return _mask_digits(raw, keep_first=8)
    if info_type == "CUSTOM_IMSI":
        return _mask_digits(raw, keep_first=5)
    if info_type in ("CUSTOM_SUBSCRIBER_ID", "CUSTOM_PAYMENT_REFERENCE"):
        m = _PREFIX.match(raw)
        if m and m.end() < len(raw):
            return raw[:m.end()] + _mask_all(raw[m.end():])
        return _mask_all(raw)
    return _mask_all(raw)
