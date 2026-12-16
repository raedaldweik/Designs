"""Policy catalogue: what each infoType is, how it is recognised, how sensitive it is,
which classification tier that maps to and which method the agent proposes for it.

The catalogue is one versioned document in the metadata DB. Everything in it is
either read from the live engine (detectors, name rules, hard policy, real example
tokens) or is one of four kinds of setting a reviewer may change:

* the default method per infoType (used by every proposal made afterwards),
* the sensitivity → classification-tier mapping,
* which column-name rules are switched on,
* which detectors are switched on.

The hard rules listed at the end are enforced in code and cannot be changed here.
"""
from __future__ import annotations

from . import audit, recommendations, settings_store
from .config import reviewer_name
from .db import meta, now_iso
from .detectors.engine import NAME_RULE_BY_ID, NAME_RULES, REVIEW_DETECTORS, SPEC_BY_ID, SPECS
from .enums import (ACTIONS, CLASSIFICATIONS, CUSTOM_TYPES, DEFAULT_SEVERITY, INFO_LABELS, NON_SENSITIVE_TYPES,
                    OBJECTIVES, SEVERITY_ORDER)
from .errors import ApiError
from .policies import PolicyContext, allowed_list, builtin_action, deterministic_encrypt, is_allowed
from .recommendations.slm_provider import TYPE_HINTS as MODEL_TYPES

INFO_TYPES = tuple(t for t in INFO_LABELS if t not in NON_SENSITIVE_TYPES)
SENSITIVITIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW")                 # NONE is fixed to C0
DEFAULT_TIERS = {"CRITICAL": "C3", "HIGH": "C3", "MEDIUM": "C2", "LOW": "C1"}
NONE_TIER = "C0"
MODEL_DETECTOR_ID = "model.local"
KEY_RULE_ID = "key.relationships"
TYPE_RULE_ID = "type.numeric"
_BASE_CTX = PolicyContext(objective="custom")

_DESCRIPTIONS = {
    "PERSON_NAME": "A person's given and family name, in a name column or inside free text.",
    "PHONE_NUMBER": "A telephone number in international or local format.",
    "EMAIL_ADDRESS": "An e-mail address.",
    "CREDIT_CARD_NUMBER": "A payment card number with a known issuer prefix and a valid check digit.",
    "DATE_OF_BIRTH": "A person's date of birth. Other dates are not treated as sensitive.",
    "IP_ADDRESS": "An IPv4 address of a device or session.",
    "CUSTOM_QATAR_ID": "An 11-digit national ID number in the Qatar ID format.",
    "CUSTOM_SUBSCRIBER_ID": "The subscriber account identifier (SUB- and digits) that links a customer across tables.",
    "CUSTOM_IMEI": "The 15-digit serial number of a handset (IMEI).",
    "CUSTOM_IMSI": "The 15-digit identity of a SIM card (IMSI).",
    "CUSTOM_PAYMENT_REFERENCE": "A payment reference (PAY- and letters or digits) that identifies one transaction.",
    "LOCATION": "A street address, or a region or city in a location column. A precise address is rated HIGH; "
                "a coarse region is rated LOW.",
    "UNKNOWN_REVIEW": "A long digit sequence that matches no known identifier type. A reviewer decides whether it is sensitive.",
}

# One built-in sample value per infoType, run through the real HASH / MASK / ENCRYPT code for the examples.
SAMPLES = {
    "PERSON_NAME": "Layla Haddad",
    "PHONE_NUMBER": "+974 5550 1234",
    "EMAIL_ADDRESS": "layla.haddad@example.com",
    "CREDIT_CARD_NUMBER": "4111 1111 1111 1111",
    "DATE_OF_BIRTH": "1988-04-17",
    "IP_ADDRESS": "10.24.118.7",
    "CUSTOM_QATAR_ID": "28899912345",
    "CUSTOM_SUBSCRIBER_ID": "SUB-00821",
    "CUSTOM_IMEI": "490154203237518",
    "CUSTOM_IMSI": "427010123456789",
    "CUSTOM_PAYMENT_REFERENCE": "PAY-7F3K9Q2M1X",
    "LOCATION": "Building 12, Street 840, Zone 61",
    "UNKNOWN_REVIEW": "100200300400",
}

_HINT_EFFECT = "Hint only. Values are still inspected."
_DETECTOR_EFFECT = {
    "phone.local_context": "It also lets the local-phone detector accept bare 8-digit numbers in these columns; "
                           "switched off, such numbers are only found next to a phone keyword.",
    "dob.context": "It also lets the date-of-birth detector treat dates in these columns as birth dates; "
                   "switched off, birth dates are only found next to a DOB keyword.",
    "name.heuristic": "It also lets the name heuristic flag name-like values in these columns that are not in the "
                      "name dictionary; switched off, only dictionary names and names after an honorific are found.",
    "location.coarse": "The coarse-location detector depends on it: switched off, region and city values in these "
                       "columns are no longer flagged.",
}

HARD_RULES = [
    {"id": "no_raw_sensitive", "label": "Sensitive values are never written as-is",
     "detail": "Every detected sensitive value is hashed, masked, encrypted or removed. Keeping one is possible only "
               "for a coarse region, an unclassified digit string or a model suggestion, and only as an explicit "
               "reviewed decision."},
    {"id": "approval_binding", "label": "A write needs a bound approval",
     "detail": "Nothing is transformed or written without an approval for the exact policy version, source snapshot "
               "and destination. Any later edit invalidates the approval."},
    {"id": "validate_before_write", "label": "Output is validated before it reaches the destination",
     "detail": "The protected output is checked against the source and rescanned with the same detectors in an "
               "isolated staging area. One failed check blocks the write."},
    {"id": "keys_stay_inside", "label": "Keys never leave the engine",
     "detail": "Encryption and hashing keys are never returned by the API or written to logs, exports or the audit "
               "trail. Decrypting a value or turning a hashed ID back into a customer is a separate, audited action "
               "of the approver on the on-prem side."},
]


def _name(info_type: str) -> str:
    return INFO_LABELS.get(info_type, info_type).removesuffix(" (custom)")


def _rule(info_type: str, coarse: bool = False) -> dict:
    """A representative rule of one infoType, to ask the real policy code about the type as such."""
    return {"info_type": info_type, "table": "", "column": "", "col_type": "TEXT", "scope": "COLUMN",
            "coarse": coarse, "provenance": "rules"}


def builtin_default(info_type: str) -> str:
    return builtin_action(_rule(info_type), _BASE_CTX)


def allowed_methods(info_type: str) -> list[str]:
    """Actions the hard policy allows as a default for every finding of this type."""
    return allowed_list(_rule(info_type), _BASE_CTX)


def default_overrides(raw: dict | None = None) -> dict[str, str]:
    """infoType → method, only where a reviewer changed the built-in default."""
    raw = raw or settings_store.get_raw()
    stored = raw.get("catalog_defaults") or {}
    return {t: m for t, m in stored.items() if t in INFO_TYPES and m in allowed_methods(t) and m != builtin_default(t)}


def tier_mapping(raw: dict | None = None) -> dict[str, str]:
    """sensitivity → classification tier, NONE included."""
    raw = raw or settings_store.get_raw()
    stored = raw.get("catalog_tiers") or {}
    mapping = {s: (stored[s] if stored.get(s) in CLASSIFICATIONS else DEFAULT_TIERS[s]) for s in SENSITIVITIES}
    mapping["NONE"] = NONE_TIER
    return mapping


def rules_off(raw: dict | None = None) -> frozenset[str]:
    """Ids of the column-name rules that are switched off."""
    raw = raw or settings_store.get_raw()
    return frozenset(r for r in (raw.get("metadata_rules_disabled") or []) if r in NAME_RULE_BY_ID)


def _objective_note(info_type: str, default: str) -> str:
    """Where an objective proposes something else than the built-in default — read from the policy code."""
    if default != builtin_default(info_type):
        return ""
    notes = []
    for key, objective in OBJECTIVES.items():
        pick = builtin_action(_rule(info_type), PolicyContext(objective=key))
        if pick != default:
            notes.append(f"Runs for “{objective['label']}” propose {pick.capitalize()} while the default is "
                         f"{default.capitalize()}.")
    if builtin_action(_rule(info_type, coarse=True), _BASE_CTX) != default:
        notes.append(f"A coarse region is proposed as keep-with-review while the default is {default.capitalize()}.")
    return " ".join(notes)


def _example(info_type: str) -> dict | None:
    from .transforms.engine import protect_token      # the one place the three methods are applied
    sample = SAMPLES.get(info_type)
    if not sample:
        return None
    deterministic = deterministic_encrypt(_rule(info_type), _BASE_CTX)
    return {"input": sample,
            "HASH": protect_token("HASH", info_type, sample, deterministic),
            "MASK": protect_token("MASK", info_type, sample, deterministic),
            "ENCRYPT": protect_token("ENCRYPT", info_type, sample, deterministic)}


def _detection(info_type: str, disabled: set[str], model: dict | None) -> list[dict]:
    out = [{"id": s.id, "label": s.label, "kind": s.kind, "enabled": s.id not in disabled,
            "description": s.description} for s in SPECS if s.info_type == info_type]
    if model and info_type in MODEL_TYPES:
        out.append({"id": MODEL_DETECTOR_ID, "label": model["label"], "kind": "model", "enabled": model["enabled"],
                    "description": "Local language model. Suggests this type for text columns in which the detectors "
                                   "found nothing; a suggestion always waits for a reviewer."})
    return out


def _metadata_rules(off: frozenset[str]) -> list[dict]:
    out = []
    for r in NAME_RULES:
        effect = " ".join([_HINT_EFFECT, *[_DETECTOR_EFFECT[d] for d in r.detectors if d in _DETECTOR_EFFECT]])
        out.append({"id": r.id, "label": r.label, "target": "column_name", "pattern": r.keywords,
                    "suggests": r.info_type, "effect": effect, "enabled": r.id not in off})
    out.append({"id": KEY_RULE_ID, "label": "Primary / foreign keys linking tables", "target": "key",
                "pattern": "primary key, foreign key", "suggests": None,
                "effect": "Same method in every linked table so joins survive. Built in; cannot be switched off.",
                "enabled": True})
    out.append({"id": TYPE_RULE_ID, "label": "Numeric columns", "target": "data_type",
                "pattern": "INTEGER, REAL, NUMERIC", "suggests": None,
                "effect": "Not scanned as text; long digit strings (9 or more digits) are still checked. "
                          "Built in; cannot be switched off.",
                "enabled": True})
    return out


def _initialise(raw: dict) -> dict:
    """Give a new (or reset) workspace its first catalogue timestamp."""
    if raw.get("catalog_updated_at"):
        return raw
    with meta(write=True) as conn:
        raw = settings_store.read(conn)
        if not raw.get("catalog_updated_at"):
            settings_store.write(conn, {"catalog_version": 1, "catalog_updated_at": now_iso(),
                                        "catalog_updated_by": "System"})
            raw = settings_store.read(conn)
    return raw


def ensure_initialised() -> None:
    _initialise(settings_store.get_raw())


def get_catalog() -> dict:
    raw = _initialise(settings_store.get_raw())
    disabled = set(raw["detectors_disabled"])
    overrides = default_overrides(raw)
    tiers = tier_mapping(raw)
    slm = recommendations.slm_config()
    model = ({"label": recommendations.slm_label(slm["model"]), "enabled": recommendations.effective_mode() == "slm"}
             if slm["configured"] else None)
    info_types = []
    for t in INFO_TYPES:
        sensitivity = DEFAULT_SEVERITY.get(t, "MEDIUM")
        default = overrides.get(t, builtin_default(t))
        detection = _detection(t, disabled, model)
        active = [d for d in detection if d["enabled"] and d["kind"] != "model"]
        note = _objective_note(t, default)
        info_types.append({
            "info_type": t, "name": _name(t),
            "description": _DESCRIPTIONS.get(t, "") + (f" {note}" if note else ""),
            "custom": t in CUSTOM_TYPES, "sensitivity": sensitivity, "tier": tiers[sensitivity],
            "detection": detection, "default_method": default, "allowed": allowed_methods(t),
            "needs_review": bool(active) and all(d["id"] in REVIEW_DETECTORS for d in active),
            "example": _example(t),
        })
    return {
        "version": int(raw["catalog_version"]), "updated_at": raw["catalog_updated_at"],
        "updated_by": raw["catalog_updated_by"] or "System",
        "info_types": info_types,
        "metadata_rules": _metadata_rules(rules_off(raw)),
        "tiers": [{"sensitivity": s, "tier": tiers[s]} for s in (*SENSITIVITIES, "NONE")],
        "hard_rules": HARD_RULES,
    }


def _blocked(message: str, violations: list[dict]) -> ApiError:
    audit.log_now("policy.catalog.blocked", status="blocked",
                  message=f"Policy catalogue change rejected by hard policy: {message} Nothing was changed.",
                  counts={"violations": len(violations)})
    return ApiError(422, "POLICY_VIOLATION", message, {"violations": violations})


def record_change(conn, raw: dict, changes: dict, what: list[str]) -> int:
    """Store catalogue settings as ONE new catalogue version with an audit entry. → the new version."""
    version = int(raw.get("catalog_version") or 1) + 1
    settings_store.write(conn, {**changes, "catalog_version": version, "catalog_updated_at": now_iso(),
                                "catalog_updated_by": reviewer_name()})
    audit.log(conn, "policy.catalog.changed", status="info",
              message=f"Policy catalogue v{version}: " + "; ".join(what) + ".",
              counts={"version": version, "changes": len(what)})
    return version


def patch_catalog(body: dict) -> dict:
    """Apply a PolicyCatalogPatch. All-or-nothing; one new version when anything actually changed."""
    raw = _initialise(settings_store.get_raw())
    what: list[str] = []
    changes: dict = {}
    reset_model = False

    # ── default method per infoType ──
    if body.get("defaults"):
        overrides = default_overrides(raw)
        violations = []
        for item in body["defaults"]:
            info_type, method = item.get("info_type"), item.get("method")
            if info_type not in INFO_TYPES:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown infoType.", {"info_type": str(info_type)[:60]})
            if method not in ACTIONS:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown method.", {"method": str(method)[:20]})
            if method not in allowed_methods(info_type):
                reason = is_allowed(_rule(info_type), method, _BASE_CTX)[1]
                violations.append({"info_type": info_type, "code": "ACTION_NOT_ALLOWED",
                                   "message": f"{_name(info_type)}: {method} cannot be the default. {reason}"})
                continue
            current = overrides.get(info_type, builtin_default(info_type))
            if method == current:
                continue
            what.append(f"default for {_name(info_type)} {current} → {method}")
            if method == builtin_default(info_type):
                overrides.pop(info_type, None)
            else:
                overrides[info_type] = method
        if violations:
            raise _blocked(violations[0]["message"] if len(violations) == 1
                           else f"{len(violations)} defaults violate the hard policy.", violations)
        changes["catalog_defaults"] = overrides

    # ── sensitivity → tier ──
    if body.get("tiers"):
        mapping = tier_mapping(raw)
        before = dict(mapping)
        for item in body["tiers"]:
            sensitivity, tier = item.get("sensitivity"), item.get("tier")
            if sensitivity not in SEVERITY_ORDER:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown sensitivity.")
            if tier not in CLASSIFICATIONS:
                raise ApiError(422, "VALIDATION_ERROR", "tier must be one of C0, C1, C2, C3, C4.")
            if sensitivity == "NONE":
                if tier != NONE_TIER:
                    raise ApiError(422, "VALIDATION_ERROR", "Data with no sensitive findings always maps to C0.")
                continue
            mapping[sensitivity] = tier
        for higher, lower in zip(SENSITIVITIES, SENSITIVITIES[1:]):
            if CLASSIFICATIONS.index(mapping[higher]) < CLASSIFICATIONS.index(mapping[lower]):
                raise ApiError(422, "VALIDATION_ERROR",
                               f"A higher sensitivity cannot map to a lower tier: {higher} → {mapping[higher]} "
                               f"is below {lower} → {mapping[lower]}.",
                               {"higher": higher, "lower": lower})
        what += [f"tier for {s} {before[s]} → {mapping[s]}" for s in SENSITIVITIES if mapping[s] != before[s]]
        changes["catalog_tiers"] = {s: mapping[s] for s in SENSITIVITIES if mapping[s] != DEFAULT_TIERS[s]}

    # ── column-name rules ──
    if body.get("metadata_rules"):
        off = set(rules_off(raw))
        for item in body["metadata_rules"]:
            rule_id, enabled = item.get("id"), bool(item.get("enabled"))
            if rule_id in (KEY_RULE_ID, TYPE_RULE_ID):
                if not enabled:
                    raise ApiError(422, "VALIDATION_ERROR", "This rule is built in and cannot be switched off.",
                                   {"id": rule_id})
                continue
            if rule_id not in NAME_RULE_BY_ID:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown metadata rule id.")
            if enabled == (rule_id not in off):
                continue
            (off.discard if enabled else off.add)(rule_id)
            what.append(f"rule “{NAME_RULE_BY_ID[rule_id].label}” switched {'on' if enabled else 'off'}")
        changes["metadata_rules_disabled"] = sorted(off)

    # ── detectors (same store as Settings) ──
    if body.get("detectors"):
        disabled = set(raw["detectors_disabled"])
        for item in body["detectors"]:
            det_id, enabled = item.get("id"), bool(item.get("enabled"))
            if det_id == MODEL_DETECTOR_ID and recommendations.slm_config()["configured"]:
                if enabled != (recommendations.effective_mode() == "slm"):
                    changes["ai_mode"] = "slm" if enabled else "rules"
                    what.append(f"local model switched {'on' if enabled else 'off'}")
                    reset_model = True
                continue
            if det_id not in SPEC_BY_ID:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown detector id.")
            if enabled == (det_id not in disabled):
                continue
            (disabled.discard if enabled else disabled.add)(det_id)
            what.append(f"detector “{SPEC_BY_ID[det_id].label}” switched {'on' if enabled else 'off'}")
        changes["detectors_disabled"] = sorted(disabled)

    if what:
        with meta(write=True) as conn:
            record_change(conn, settings_store.read(conn), changes, what)
        if reset_model:
            recommendations.reset_ai_state()
    return get_catalog()
