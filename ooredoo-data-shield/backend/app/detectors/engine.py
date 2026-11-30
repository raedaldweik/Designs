"""Deterministic sensitive-data detection engine.

Every detector inspects actual values. Schema names only provide a *hint* that
enables a few documented column-context detectors (which still inspect values).
Cell text is always treated as untrusted data, never as instructions.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

from .names import FIRST_SET, LAST_SET

DETECTOR_VERSION = "1.0.0"


@dataclass(frozen=True, slots=True)
class Match:
    start: int
    end: int
    info_type: str
    detector_id: str
    certainty: str
    severity: str
    needs_review: bool = False
    note: str | None = None
    priority: int = 0


@dataclass(frozen=True, slots=True)
class DetectorSpec:
    id: str
    kind: str
    label: str
    info_type: str
    custom: bool
    description: str
    version: str = DETECTOR_VERSION


@dataclass(frozen=True, slots=True)
class ColumnContext:
    table: str
    column: str
    data_type: str
    hint: str | None


SPECS: tuple[DetectorSpec, ...] = (
    DetectorSpec("email.pattern", "pattern", "E-mail pattern", "EMAIL_ADDRESS", False,
                 "RFC-style local@domain.tld pattern match on the value."),
    DetectorSpec("phone.international", "pattern", "International phone format", "PHONE_NUMBER", False,
                 "+/00 country-code or 974-prefixed number. Format match only — does not verify that a number is in service; all-zero numbers are flagged as placeholders."),
    DetectorSpec("phone.local_context", "context", "Local phone number with context", "PHONE_NUMBER", False,
                 "Bare 8-digit local number accepted only with a phone-like column name or a nearby keyword (call, mobile, callback …)."),
    DetectorSpec("card.luhn", "checksum", "Payment card (IIN + Luhn)", "CREDIT_CARD_NUMBER", False,
                 "13–19 digit card format with a known issuer prefix and a valid Luhn checksum."),
    DetectorSpec("ip.v4", "pattern", "IPv4 address", "IP_ADDRESS", False,
                 "Dotted-quad pattern with every octet validated to 0–255."),
    DetectorSpec("subscriber.pattern", "pattern", "Subscriber ID pattern", "CUSTOM_SUBSCRIBER_ID", True,
                 "Custom infoType: SUB- followed by 5–8 digits."),
    DetectorSpec("payref.pattern", "pattern", "Payment reference pattern", "CUSTOM_PAYMENT_REFERENCE", True,
                 "Custom infoType: PAY- followed by 8–16 upper-case alphanumerics."),
    DetectorSpec("qid.pattern", "pattern", "Qatar-ID-shaped number", "CUSTOM_QATAR_ID", True,
                 "Custom infoType: 11 digits starting with 2 or 3. Pattern only — it does not validate a real government ID."),
    DetectorSpec("imsi.pattern", "pattern", "IMSI (MCC 427)", "CUSTOM_IMSI", True,
                 "Custom infoType: 15 digits starting with mobile country code 427."),
    DetectorSpec("imei.luhn", "checksum", "IMEI (Luhn)", "CUSTOM_IMEI", True,
                 "Custom infoType: 15 digits with a valid Luhn check digit."),
    DetectorSpec("dob.context", "context", "Date of birth (context)", "DATE_OF_BIRTH", False,
                 "A valid calendar date in a birth-date column, or next to a DOB / born keyword in text. Other dates are not treated as sensitive."),
    DetectorSpec("name.dictionary", "dictionary", "Person name (dictionary)", "PERSON_NAME", False,
                 "Given name + family name pair found in the built-in name dictionary."),
    DetectorSpec("name.heuristic", "schema_heuristic", "Person name (heuristic)", "PERSON_NAME", False,
                 "Name-like value in a name column, or a capitalised name after an honorific / 'spoke with'. Always flagged for analyst review."),
    DetectorSpec("location.address", "pattern", "Street address pattern", "LOCATION", False,
                 "Building / Street / Zone style address with at least two numbered components."),
    DetectorSpec("location.coarse", "context", "Coarse location (column context)", "LOCATION", False,
                 "Region / city value in a location-named column. Low-severity quasi-identifier; requires analyst acceptance."),
    DetectorSpec("unknown.digits", "pattern", "Unclassified long digit sequence", "UNKNOWN_REVIEW", False,
                 "Nine or more consecutive digits that validate as no known type. Ambiguous — must be resolved by an analyst."),
)
SPEC_BY_ID = {s.id: s for s in SPECS}

# ───────────────────────── schema hints (hypotheses only) ─────────────────────────

@dataclass(frozen=True, slots=True)
class NameRule:
    """One column-name family. A match is only a hint; `detectors` lists the context detectors that use it."""
    id: str
    label: str
    pattern: re.Pattern
    keywords: str                      # the pattern in plain words (shown in the policy catalogue)
    info_type: str
    detectors: tuple[str, ...] = ()


NAME_RULES: tuple[NameRule, ...] = (
    NameRule("column.email", "E-mail columns", re.compile(r"e_?mail"), "email, e_mail", "EMAIL_ADDRESS"),
    NameRule("column.person_name", "Person-name columns",
             re.compile(r"(^|_)(full|first|last|customer|contact|sur|subscriber|owner|person)_?name$|^name$"),
             "name, full_name, first_name, last_name, surname, customer_name, contact_name, subscriber_name, "
             "owner_name, person_name", "PERSON_NAME", ("name.heuristic",)),
    NameRule("column.phone", "Phone columns",
             re.compile(r"phone|mobile|msisdn|whatsapp|(^|_)tel(_|$)|contact_?(no|num|number)|^contact$"),
             "phone, mobile, msisdn, whatsapp, tel, contact, contact_no, contact_number", "PHONE_NUMBER",
             ("phone.local_context",)),
    NameRule("column.national_id", "National-ID columns",
             re.compile(r"national_?id|qatar_?id|(^|_)qid(_|$)|id_?number|passport"),
             "national_id, qatar_id, qid, id_number, passport", "CUSTOM_QATAR_ID"),
    NameRule("column.birth_date", "Birth-date columns", re.compile(r"(^|_)dob(_|$)|birth"), "dob, birth",
             "DATE_OF_BIRTH", ("dob.context",)),
    NameRule("column.card", "Payment-card columns", re.compile(r"card|(^|_)pan(_|$)|cc_?num"), "card, pan, cc_num",
             "CREDIT_CARD_NUMBER"),
    NameRule("column.imei", "IMEI columns", re.compile(r"imei"), "imei", "CUSTOM_IMEI"),
    NameRule("column.imsi", "IMSI columns", re.compile(r"imsi"), "imsi", "CUSTOM_IMSI"),
    NameRule("column.subscriber", "Subscriber-ID columns",
             re.compile(r"subscriber|(^|_)sub_?id|customer_?id|account_?(id|no|number)"),
             "subscriber, sub_id, customer_id, account_id, account_no, account_number", "CUSTOM_SUBSCRIBER_ID"),
    NameRule("column.payment_ref", "Payment-reference columns", re.compile(r"payment_?ref|pay_?ref"),
             "payment_ref, pay_ref", "CUSTOM_PAYMENT_REFERENCE"),
    NameRule("column.ip", "IP-address columns", re.compile(r"(^|_)ip(_|$)|ip_?addr"), "ip, ip_addr", "IP_ADDRESS"),
    NameRule("column.location", "Location columns",
             re.compile(r"(^|_)(region|city|area|municipality|zone|district|location|address)(_|$)"),
             "region, city, area, municipality, zone, district, location, address", "LOCATION", ("location.coarse",)),
)
NAME_RULE_BY_ID = {r.id: r for r in NAME_RULES}

# Detectors whose findings always wait for a reviewer.
REVIEW_DETECTORS = frozenset({"name.heuristic", "location.coarse", "unknown.digits"})


def schema_hint(column_name: str, off: frozenset[str] = frozenset()) -> str | None:
    """infoType suggested by the column name (first matching family wins). ``off`` = switched-off rule ids."""
    name = column_name.strip().lower()
    for rule in NAME_RULES:
        if rule.id not in off and rule.pattern.search(name):
            return rule.info_type
    return None


# ───────────────────────── helpers ─────────────────────────

def luhn_valid(digits: str) -> bool:
    total = 0
    odd = True
    for ch in reversed(digits):
        d = ord(ch) - 48
        if not odd:
            d *= 2
            if d > 9:
                d -= 9
        total += d
        odd = not odd
    return total % 10 == 0


def _card_brand(d: str) -> str | None:
    n = len(d)
    if d[0] == "4" and n in (13, 16, 19):
        return "visa"
    p2, p3, p4 = int(d[:2]), int(d[:3]), int(d[:4])
    if n == 16 and (51 <= p2 <= 55 or 2221 <= p4 <= 2720):
        return "mastercard"
    if n == 15 and p2 in (34, 37):
        return "amex"
    if n == 16 and (p4 == 6011 or p2 == 65 or 644 <= p3 <= 649):
        return "discover"
    if n == 16 and 3528 <= p4 <= 3589:
        return "jcb"
    if n == 14 and (p2 in (36, 38) or 300 <= p3 <= 305):
        return "diners"
    return None


_B = r"(?<![\w\-+.])"          # left boundary for digit identifiers
_E = r"(?![\w\-])(?!\.\d)"     # right boundary for digit identifiers

_DIGIT = re.compile(r"\d")
_UPPER = re.compile(r"[A-Z]")
_EMAIL = re.compile(r"(?<![A-Za-z0-9._%+\-])[A-Za-z0-9][A-Za-z0-9._%+\-]*@(?:[A-Za-z0-9\-]+\.)+[A-Za-z]{2,}")
_PHONE_INTL = re.compile(r"(?<![\w+])(?:\+|00)\d{1,3}(?:[ \-]?\d{2,4}){2,4}(?!\d)")
_PHONE_974 = re.compile(r"(?<![\w+\-.])974[ \-]?\d{4}[ \-]?\d{4}(?![\w\-])")
_PHONE_LOCAL = re.compile(r"(?<![\w+\-.])[3567]\d{3}[ \-]?\d{4}(?![\w\-])(?!\.\d)")
_PHONE_CUE = re.compile(
    r"(?:call(?:ed|back|s|ing)?|phone|mobile|tel\.?|telephone|whatsapp|sms|dial(?:led|ed)?|reach(?:ed|able)?|contact(?:ed)?|ring)"
    r"\W{0,3}(?:\w+\W+){0,3}$", re.I)
_CARD = re.compile(r"(?<![\w\-])(?:\d{13,19}|\d{4}([ \-])\d{4}\1\d{4}\1\d{1,7}|\d{4}([ \-])\d{6}\2\d{5})(?![\w\-])")
_IP = re.compile(r"(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.]\d)(?!\d)")
_SUB = re.compile(r"(?<![A-Za-z0-9])SUB-\d{5,8}(?![A-Za-z0-9])")
_PAY = re.compile(r"(?<![A-Za-z0-9])PAY-[A-Z0-9]{8,16}(?![A-Za-z0-9])")
_QID = re.compile(_B + r"[23]\d{10}" + _E)
_IMSI = re.compile(_B + r"427\d{12}" + _E)
_D15 = re.compile(_B + r"\d{15}" + _E)
_LONG = re.compile(r"(?<![\w\-+.:/])\d{9,}" + _E)
_ISO_DATE = re.compile(r"(?<![\d\-])(\d{4})-(\d{2})-(\d{2})(?![\d\-])")
_DMY_DATE = re.compile(r"(?<![\d/])(\d{1,2})/(\d{1,2})/(\d{4})(?![\d/])")
_DOB_CUE = re.compile(r"(?:\bdob\b|d\.o\.b\.?|date of birth|\bborn(?: on)?|birth ?date|birthday)\W{0,8}$", re.I)
_ADDR = re.compile(r"\b(?:(?:Building|Bldg|Villa|Street|St|Zone)\.?\s*(?:No\.?\s*)?\d{1,4}\s*,?\s*){2,3}", re.I)
_CAP = re.compile(r"[A-Z][a-z]+(?:[-'][A-Za-z][a-z]+)*")
_NAME_TOKEN = r"[A-Z][a-z]+(?:[-'][A-Za-z][a-z]+)*"
_HONORIFIC = re.compile(r"\b(?:Mr|Mrs|Ms|Dr|Eng|Sheikh|Sheikha)\.?\s+(" + _NAME_TOKEN + r"(?:\s+" + _NAME_TOKEN + r")?)")
_NAME_CUE = re.compile(r"\b(?:spoke (?:to|with)|name is|named|on behalf of)\s+(" + _NAME_TOKEN + r"\s+" + _NAME_TOKEN + r")")
_NAME_VALUE = re.compile(r"^\s*([A-Za-z][A-Za-z'\-]+(?:,?\s+[A-Za-z][A-Za-z'\-]+){1,3})\s*$")
_NAME_STOP = frozenset({"Service", "Team", "Support", "Care", "Billing", "Network", "Plan", "Customer", "Department"})

_TODAY_YEAR = date.today().year


def _valid_date(y: int, m: int, d: int) -> bool:
    if not (1900 <= y <= _TODAY_YEAR):
        return False
    try:
        date(y, m, d)
    except ValueError:
        return False
    return True


def _title(token: str) -> str:
    return "-".join(p.capitalize() for p in token.split("-"))


# ───────────────────────── detectors ─────────────────────────

def _d_email(s, ctx, out):
    for m in _EMAIL.finditer(s):
        out.append(Match(m.start(), m.end(), "EMAIL_ADDRESS", "email.pattern", "deterministic", "HIGH", priority=88))


_PLACEHOLDER_NOTE = "Placeholder number (all-zero subscriber part) — format match, not a number in service."


def _d_phone_intl(s, ctx, out):
    for m in _PHONE_INTL.finditer(s):
        digits = re.sub(r"\D", "", m.group())
        if m.group().startswith("00"):
            digits = digits[2:]
            if len(digits) > 12:      # contiguous 00-prefixed 15-digit strings are device IDs, not phones
                continue
        if not 9 <= len(digits) <= 15:
            continue
        note = None
        if set(digits[-8:]) == {"0"}:
            note = _PLACEHOLDER_NOTE
        out.append(Match(m.start(), m.end(), "PHONE_NUMBER", "phone.international", "deterministic", "HIGH",
                         note=note, priority=80))
    for m in _PHONE_974.finditer(s):
        digits = re.sub(r"\D", "", m.group())
        note = None
        if set(digits[-8:]) == {"0"}:
            note = _PLACEHOLDER_NOTE
        out.append(Match(m.start(), m.end(), "PHONE_NUMBER", "phone.international", "deterministic", "HIGH",
                         note=note, priority=79))


def _d_phone_local(s, ctx, out):
    column_ctx = ctx.hint == "PHONE_NUMBER"
    for m in _PHONE_LOCAL.finditer(s):
        if column_ctx:
            note = "Local number accepted because the column name indicates a phone field."
        elif _PHONE_CUE.search(s[max(0, m.start() - 48):m.start()]):
            note = "Local number accepted because of a nearby phone keyword."
        else:
            continue
        out.append(Match(m.start(), m.end(), "PHONE_NUMBER", "phone.local_context", "contextual", "HIGH",
                         note=note, priority=50))


def _d_card(s, ctx, out):
    for m in _CARD.finditer(s):
        digits = re.sub(r"\D", "", m.group())
        if 13 <= len(digits) <= 19 and _card_brand(digits) and luhn_valid(digits):
            out.append(Match(m.start(), m.end(), "CREDIT_CARD_NUMBER", "card.luhn", "validated", "CRITICAL",
                             priority=100))


def _d_ip(s, ctx, out):
    for m in _IP.finditer(s):
        if all(int(g) <= 255 for g in m.groups()):
            out.append(Match(m.start(), m.end(), "IP_ADDRESS", "ip.v4", "deterministic", "MEDIUM", priority=70))


def _d_subscriber(s, ctx, out):
    for m in _SUB.finditer(s):
        out.append(Match(m.start(), m.end(), "CUSTOM_SUBSCRIBER_ID", "subscriber.pattern", "deterministic", "MEDIUM",
                         priority=86))


def _d_payref(s, ctx, out):
    for m in _PAY.finditer(s):
        out.append(Match(m.start(), m.end(), "CUSTOM_PAYMENT_REFERENCE", "payref.pattern", "deterministic", "MEDIUM",
                         priority=86))


def _d_qid(s, ctx, out):
    for m in _QID.finditer(s):
        out.append(Match(m.start(), m.end(), "CUSTOM_QATAR_ID", "qid.pattern", "deterministic", "CRITICAL",
                         note="Pattern match only — does not validate a real government ID.", priority=78))


def _d_imsi(s, ctx, out):
    for m in _IMSI.finditer(s):
        out.append(Match(m.start(), m.end(), "CUSTOM_IMSI", "imsi.pattern", "deterministic", "HIGH", priority=92))


def _d_imei(s, ctx, out):
    for m in _D15.finditer(s):
        if luhn_valid(m.group()):
            out.append(Match(m.start(), m.end(), "CUSTOM_IMEI", "imei.luhn", "validated", "HIGH", priority=90))


def _d_dob(s, ctx, out):
    column_ctx = ctx.hint == "DATE_OF_BIRTH"
    for rx, order in ((_ISO_DATE, (1, 2, 3)), (_DMY_DATE, (3, 2, 1))):
        for m in rx.finditer(s):
            y, mo, d = (int(m.group(i)) for i in order)
            if not _valid_date(y, mo, d):
                continue
            if column_ctx:
                note = "Date accepted because the column name indicates a birth date."
            elif _DOB_CUE.search(s[max(0, m.start() - 32):m.start()]):
                note = "Date accepted because of a nearby date-of-birth keyword."
            else:
                continue
            out.append(Match(m.start(), m.end(), "DATE_OF_BIRTH", "dob.context", "contextual", "HIGH",
                             note=note, priority=66))


def _d_name_dictionary(s, ctx, out):
    tokens = [(m.start(), m.end(), m.group()) for m in _CAP.finditer(s)]
    i, n = 0, len(tokens)
    while i < n - 1:
        a, b = tokens[i], tokens[i + 1]
        gap = s[a[1]:b[0]]
        if gap == " " and a[2] in FIRST_SET and b[2] in LAST_SET:
            out.append(Match(a[0], b[1], "PERSON_NAME", "name.dictionary", "validated", "HIGH", priority=60))
            i += 2
            continue
        if gap == ", " and a[2] in LAST_SET and b[2] in FIRST_SET:
            out.append(Match(a[0], b[1], "PERSON_NAME", "name.dictionary", "validated", "HIGH", priority=60))
            i += 2
            continue
        i += 1


def _d_name_heuristic(s, ctx, out):
    for rx in (_HONORIFIC, _NAME_CUE):
        for m in rx.finditer(s):
            words = m.group(1).split()
            if any(w in _NAME_STOP for w in words):
                continue
            out.append(Match(m.start(1), m.end(1), "PERSON_NAME", "name.heuristic", "heuristic", "HIGH",
                             needs_review=True,
                             note="Name-like text after an honorific or cue phrase; not in the name dictionary.",
                             priority=40))
    if ctx.hint == "PERSON_NAME":
        m = _NAME_VALUE.match(s)
        if m:
            parts = [_title(p) for p in re.split(r"[,\s]+", m.group(1)) if p]
            in_dict = len(parts) == 2 and (
                (parts[0] in FIRST_SET and parts[1] in LAST_SET) or (parts[0] in LAST_SET and parts[1] in FIRST_SET))
            if in_dict:
                out.append(Match(m.start(1), m.end(1), "PERSON_NAME", "name.dictionary", "validated", "HIGH",
                                 priority=58))
            else:
                out.append(Match(m.start(1), m.end(1), "PERSON_NAME", "name.heuristic", "heuristic", "HIGH",
                                 needs_review=True,
                                 note="Name-like value in a name column; not in the name dictionary.",
                                 priority=38))


def _d_address(s, ctx, out):
    for m in _ADDR.finditer(s):
        end = m.end()
        while end > m.start() and s[end - 1] in " ,":
            end -= 1
        out.append(Match(m.start(), end, "LOCATION", "location.address", "deterministic", "HIGH", priority=68))


def _d_location_coarse(s, ctx, out):
    if ctx.hint != "LOCATION":
        return
    stripped = s.strip()
    if not stripped or len(stripped) > 40 or _DIGIT.search(stripped) or not any(c.isalpha() for c in stripped):
        return
    start = len(s) - len(s.lstrip())
    out.append(Match(start, start + len(stripped), "LOCATION", "location.coarse", "contextual", "LOW",
                     needs_review=True,
                     note="Coarse location (quasi-identifier): useful for analytics, can aid re-identification in combination.",
                     priority=30))


def _d_unknown(s, ctx, out):
    for m in _LONG.finditer(s):
        out.append(Match(m.start(), m.end(), "UNKNOWN_REVIEW", "unknown.digits", "heuristic", "MEDIUM",
                         needs_review=True,
                         note="Long digit sequence that validates as no known identifier type.", priority=10))


# (detector id, gate, function) — gates are cheap pre-checks that skip impossible detectors
_DETECTORS = (
    ("email.pattern", "at", _d_email),
    ("phone.international", "digit", _d_phone_intl),
    ("phone.local_context", "digit", _d_phone_local),
    ("card.luhn", "digit", _d_card),
    ("ip.v4", "digit", _d_ip),
    ("subscriber.pattern", "sub", _d_subscriber),
    ("payref.pattern", "pay", _d_payref),
    ("qid.pattern", "digit", _d_qid),
    ("imsi.pattern", "digit", _d_imsi),
    ("imei.luhn", "digit", _d_imei),
    ("dob.context", "digit", _d_dob),
    ("name.dictionary", "upper", _d_name_dictionary),
    ("name.heuristic", "alpha", _d_name_heuristic),
    ("location.address", "digit", _d_address),
    ("location.coarse", "loc", _d_location_coarse),
    ("unknown.digits", "digit", _d_unknown),
)


def _resolve(matches: list[Match]) -> tuple[Match, ...]:
    """Deterministic overlap resolution: highest priority, then longest, then leftmost."""
    if len(matches) <= 1:
        return tuple(matches)
    ordered = sorted(matches, key=lambda m: (-m.priority, -(m.end - m.start), m.start, m.detector_id))
    kept: list[Match] = []
    for m in ordered:
        if all(m.end <= k.start or m.start >= k.end for k in kept):
            kept.append(m)
    kept.sort(key=lambda m: m.start)
    return tuple(kept)


def as_text(value) -> str | None:
    """Text form of a scannable value. Small numbers are never treated as identifiers."""
    if isinstance(value, str):
        return value
    if isinstance(value, bool):
        return None
    if isinstance(value, int) and abs(value) >= 100_000_000:
        return str(value)
    return None


def detect(value, ctx: ColumnContext, disabled: frozenset[str] = frozenset()) -> tuple[Match, ...]:
    s = as_text(value)
    if not s:
        return ()
    has_digit = _DIGIT.search(s) is not None
    gates = {
        "at": "@" in s,
        "digit": has_digit,
        "sub": "SUB-" in s,
        "pay": "PAY-" in s,
        "upper": _UPPER.search(s) is not None,
        "alpha": True,
        "loc": ctx.hint == "LOCATION",
    }
    out: list[Match] = []
    for det_id, gate, fn in _DETECTORS:
        if gates[gate] and det_id not in disabled:
            fn(s, ctx, out)
    if disabled and out:
        out = [m for m in out if m.detector_id not in disabled]
    return _resolve(out)


# ───────────────────────── masking ─────────────────────────

_KEEP = frozenset("@.+- ,:/_()")
MASK_CHAR = "•"


def mask_span(text: str) -> str:
    if not text:
        return text
    return text[0] + "".join(c if c in _KEEP else MASK_CHAR for c in text[1:])


def mask_value(s: str, matches) -> str:
    """Length-preserving mask of every detected span."""
    if not matches:
        return s
    parts, pos = [], 0
    for m in matches:
        parts.append(s[pos:m.start])
        parts.append(mask_span(s[m.start:m.end]))
        pos = m.end
    parts.append(s[pos:])
    return "".join(parts)


def excerpt_for(masked: str, matches, index: int, max_len: int = 140) -> tuple[str, list[dict]]:
    """Masked context window around matches[index]; spans are relative to the excerpt."""
    m = matches[index]
    span_len = m.end - m.start
    ctx = max(8, (max_len - 2 - span_len) // 2)
    w_start = max(0, m.start - ctx)
    w_end = min(len(masked), m.end + ctx)
    if w_end - w_start > max_len - 2:
        w_end = w_start + max_len - 2
    prefix = "…" if w_start > 0 else ""
    suffix = "…" if w_end < len(masked) else ""
    text = prefix + masked[w_start:w_end] + suffix
    offset = len(prefix) - w_start
    spans = []
    order = [index] + [i for i in range(len(matches)) if i != index]
    for i in order:
        o = matches[i]
        if o.end <= w_start or o.start >= w_end:
            continue
        spans.append({
            "start": max(o.start, w_start) + offset, "end": min(o.end, w_end) + offset,
            "info_type": o.info_type, "severity": o.severity,
        })
    return text, spans
