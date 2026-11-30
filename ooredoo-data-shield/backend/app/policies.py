"""Deterministic hard policy — deliberately small.

The analyst chooses between three protection methods (HASH, MASK, ENCRYPT) for
every sensitive field. The agent (rules, optionally a local SLM) only
*recommends*; this module decides what is allowed and is enforced server-side on
every policy edit, on approval and again before transformation.

The one hard gate: **a sensitive value may not be kept as-is.** The only
exceptions are explicit, reviewed decisions on low-certainty findings (coarse
location, unclassified digit strings, a local-model suggestion).
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .enums import ACTIONS, NON_SENSITIVE_TYPES, OBJECTIVES
from .sources.adapter import is_text_type
from .transforms.crypto import domain_for
from .transforms.masking import mask_rule

MAX_RATIONALE = 500

_RETAIN_DENIED = "Hard policy: a sensitive value may not be kept as-is in a protected dataset."

# what the three methods mean for a value, in one line each
_HASH_REASON = "Keyed HMAC-SHA256 pseudonym: equal values stay equal (joins, counts), not reversible."
_ENC_REASON = "AES-256-GCM encryption: recoverable only by someone holding the key."
_ENC_JOIN_REASON = ("Deterministic AES-SIV encryption for this join key: recoverable with the key and equal values "
                    "stay equal, so joins survive (equality is revealed by design).")
_REDACT_REASON = "Removes the value completely and writes [REDACTED] (available through the API)."

_NOUN = {
    "PERSON_NAME": "Names", "PHONE_NUMBER": "Phone numbers", "EMAIL_ADDRESS": "E-mail addresses",
    "CREDIT_CARD_NUMBER": "Card numbers", "CUSTOM_QATAR_ID": "Government-ID-shaped numbers",
    "DATE_OF_BIRTH": "Birth dates", "IP_ADDRESS": "IP addresses", "CUSTOM_IMEI": "Device IMEIs",
    "CUSTOM_IMSI": "SIM IMSIs", "CUSTOM_PAYMENT_REFERENCE": "Payment references",
    "CUSTOM_SUBSCRIBER_ID": "Subscriber IDs", "LOCATION": "Addresses", "UNKNOWN_REVIEW": "Unclassified digit strings",
}


@dataclass
class PolicyContext:
    objective: str
    allow_email_recovery: bool = False        # accepted for compatibility; no longer gates anything
    relationships: list[dict] = field(default_factory=list)
    table_count: int = 1
    # infoType → method set in the policy catalogue where it differs from the built-in default (new proposals only)
    defaults: dict[str, str] = field(default_factory=dict)

    @property
    def objective_label(self) -> str:
        return OBJECTIVES.get(self.objective, OBJECTIVES["custom"])["label"]

    @property
    def join_keys(self) -> set[tuple[str, str]]:
        return join_key_columns(self.relationships)


def join_key_columns(relationships: list[dict]) -> set[tuple[str, str]]:
    """(table, column) pairs that are a primary / foreign key in a declared relationship."""
    out: set[tuple[str, str]] = set()
    for rel in relationships:
        out.add((rel["from_table"], rel["from_column"]))
        out.add((rel["to_table"], rel["to_column"]))
    return out


def is_sensitive(info_type: str) -> bool:
    return info_type not in NON_SENSITIVE_TYPES


def is_suggestion(rule: dict) -> bool:
    """A column the local model flagged although the deterministic detectors found nothing."""
    return rule.get("provenance") == "slm" and is_sensitive(rule["info_type"])


def is_whole_field(rule: dict) -> bool:
    """Rules whose action applies to the whole cell (not to detected spans)."""
    return rule["info_type"] in NON_SENSITIVE_TYPES or is_suggestion(rule)


def retain_exempt(rule: dict) -> bool:
    """Sensitive rules that may be kept as-is, but only as an explicit reviewed decision."""
    return bool((rule["info_type"] == "LOCATION" and rule.get("coarse")) or rule["info_type"] == "UNKNOWN_REVIEW"
                or is_suggestion(rule))


def is_join_key(rule: dict, ctx: PolicyContext) -> bool:
    return (rule["table"], rule["column"]) in ctx.join_keys


def deterministic_encrypt(rule: dict, ctx: PolicyContext) -> bool:
    return is_join_key(rule, ctx) or rule["info_type"] == "CUSTOM_SUBSCRIBER_ID"


def _spec(rule: dict, ctx: PolicyContext) -> dict[str, tuple[bool, str]]:
    """action → (allowed, reason)."""
    it = rule["info_type"]
    text_col = is_text_type(rule.get("col_type", "TEXT"))
    r: dict[str, tuple[bool, str]] = {}

    if it == "FREE_TEXT":
        r["RETAIN"] = (True, "Keeps the non-sensitive remainder of the text; detected spans are protected in place.")
        r["MASK"] = (True, "Masks every letter and digit of the whole field.")
        r["REDACT"] = (True, "Replaces the entire field when the remaining text is not needed.")
        r["HASH"] = (False, "Not applicable to residual free text.")
        r["ENCRYPT"] = (False, "Not applicable to residual free text.")
        return r
    if it == "NON_SENSITIVE":
        r["RETAIN"] = (True, "No findings from the configured detectors; kept as an analytical feature.")
        r["MASK"] = (True, "Masks every letter and digit" + ("." if text_col else " (written as NULL for this non-text column)."))
        r["REDACT"] = (True, "Drops the values" + ("." if text_col else " (written as NULL for this non-text column)."))
        if text_col:
            r["HASH"] = (True, "More protective than required: " + _HASH_REASON)
            r["ENCRYPT"] = (True, "More protective than required: " + _ENC_REASON)
        else:
            r["HASH"] = (False, "Only text columns can hold a pseudonym.")
            r["ENCRYPT"] = (False, "Only text columns can hold an encrypted envelope.")
        return r

    join = is_join_key(rule, ctx)
    mask = f"Format-preserving masking ({mask_rule(it)}); not reversible."
    if join:
        mask += " Masking a join key breaks joins across linked tables."
    r["HASH"] = (True, _HASH_REASON)
    r["MASK"] = (True, mask)
    r["ENCRYPT"] = (True, _ENC_JOIN_REASON if deterministic_encrypt(rule, ctx) else _ENC_REASON)
    r["REDACT"] = (True, _REDACT_REASON + (" Removing a join key breaks joins across linked tables." if join else ""))
    if is_suggestion(rule):
        r["RETAIN"] = (True, "Local-model suggestion only: keep as-is if you judge the column non-sensitive.")
    elif it == "LOCATION" and rule.get("coarse"):
        r["RETAIN"] = (True, "Coarse region is a low-severity quasi-identifier; keeping it needs your explicit acceptance.")
    elif it == "UNKNOWN_REVIEW":
        r["RETAIN"] = (True, "Allowed only as your explicit decision that these values are not sensitive.")
    else:
        r["RETAIN"] = (False, _RETAIN_DENIED)
    return r


def builtin_action(rule: dict, ctx: PolicyContext) -> str:
    """The built-in pick for a rule, before any default set in the policy catalogue."""
    it = rule["info_type"]
    if it in NON_SENSITIVE_TYPES:
        return "RETAIN"
    if it == "CUSTOM_SUBSCRIBER_ID":
        return "HASH"
    if it == "EMAIL_ADDRESS":
        return "ENCRYPT"
    if it in ("CUSTOM_IMEI", "CUSTOM_IMSI", "IP_ADDRESS") and ctx.objective == "network_optimization":
        return "HASH"
    if it == "CUSTOM_PAYMENT_REFERENCE" and ctx.objective == "revenue_analytics":
        return "HASH"
    if it == "LOCATION" and rule.get("coarse"):
        return "RETAIN"
    return "MASK"


def default_action(rule: dict, ctx: PolicyContext) -> str:
    """The agent's pick: the catalogue default for the infoType where one was set, else the built-in pick
    (which also knows the objective and coarse locations)."""
    it = rule["info_type"]
    if it in NON_SENSITIVE_TYPES:
        return "RETAIN"
    chosen = ctx.defaults.get(it)
    if chosen and is_allowed(rule, chosen, ctx)[0]:
        return chosen
    return builtin_action(rule, ctx)


def _catalogue_explanation(rule: dict, action: str, where: str) -> str:
    it = rule["info_type"]
    noun = "Region values" if (it == "LOCATION" and rule.get("coarse")) else _NOUN.get(it, "These values")
    if action == "HASH":
        return (f"{noun}{where} are hashed with a secret key, the default set for this type in the policy catalogue: "
                "equal values stay linkable without exposing the real value.")
    if action == "ENCRYPT":
        return (f"{noun}{where} are encrypted, the default set for this type in the policy catalogue: "
                "an authorised key holder can recover them.")
    if action == "MASK":
        return f"{noun}{where} are masked ({mask_rule(it)}), the default set for this type in the policy catalogue."
    if action == "REDACT":
        return f"{noun}{where} are removed, the default set for this type in the policy catalogue."
    return (f"{noun}{where} are kept, the default set for this type in the policy catalogue; "
            "they stay as-is only once you confirm they are not sensitive.")


def default_explanation(rule: dict, ctx: PolicyContext) -> str:
    """One short, plain sentence per recommendation."""
    it = rule["info_type"]
    action = default_action(rule, ctx)
    where = " inside the text" if rule.get("scope") == "SPAN" else ""
    if is_sensitive(it) and action != builtin_action(rule, ctx):
        return _catalogue_explanation(rule, action, where)
    if it == "FREE_TEXT":
        return "The rest of the text is kept so the context stays useful; sensitive spans are protected in place."
    if it == "NON_SENSITIVE":
        return "Nothing sensitive was detected, so the column is kept for analytics."
    if it == "CUSTOM_SUBSCRIBER_ID":
        return (f"Hashed with a secret key so the same subscriber{where} still links across "
                f"{ctx.table_count} table(s) without exposing the real ID.")
    if it == "EMAIL_ADDRESS":
        return f"Encrypted{where} so an authorised key holder can recover the address if it is ever needed."
    if it == "LOCATION" and rule.get("coarse"):
        return "Coarse region is useful for analytics; kept only if you accept it as a quasi-identifier."
    if it == "UNKNOWN_REVIEW":
        return "Long digit strings the detectors could not classify are masked unless you confirm they are harmless."
    noun = _NOUN.get(it, "These values")
    if action == "HASH":
        purpose = {"CUSTOM_IMEI": "a device can be followed over time", "CUSTOM_IMSI": "a SIM can be followed over time",
                   "IP_ADDRESS": "sessions stay comparable", "CUSTOM_PAYMENT_REFERENCE": "payments can be reconciled"}.get(
            it, "equal values stay linkable")
        return f"{noun}{where} are hashed with a secret key so {purpose} without exposing the real value."
    return f"{noun}{where} are not needed for the objective, so they are masked ({mask_rule(it)})."


def allowed_actions(rule: dict, ctx: PolicyContext) -> list[dict]:
    spec = _spec(rule, ctx)
    return [{"action": action, "allowed": spec[action][0], "reason": spec[action][1], "requires_rationale": False}
            for action in ACTIONS]


def allowed_list(rule: dict, ctx: PolicyContext) -> list[str]:
    spec = _spec(rule, ctx)
    return [a for a in ACTIONS if spec[a][0]]


def is_allowed(rule: dict, action: str, ctx: PolicyContext) -> tuple[bool, str]:
    spec = _spec(rule, ctx)
    if action not in spec:
        return False, "Unknown action."
    return spec[action]


def output_type(rule: dict, ctx: PolicyContext | None = None) -> str:
    action, scope = rule["action"], rule["scope"]
    text_col = is_text_type(rule.get("col_type", "TEXT"))
    col_type = rule.get("col_type") or "TEXT"
    inline = "inline " if scope == "SPAN" else ""
    if action == "RETAIN":
        return "TEXT · span left unchanged" if scope == "SPAN" else f"{col_type} · unchanged"
    if action == "REDACT":
        if scope == "SPAN":
            return "TEXT · inline [REDACTED]"
        if not text_col and rule["info_type"] in NON_SENSITIVE_TYPES:
            return f"{col_type} · NULL (value removed)"
        return "TEXT · [REDACTED] marker"
    if action == "MASK":
        if not text_col and scope != "SPAN":
            return f"{col_type} · NULL (non-text value cannot be masked)"
        return f"TEXT · {inline}masked with * ({mask_rule(rule['info_type'])})"
    if action == "HASH":
        domain = domain_for(rule["info_type"]) if not rule["info_type"] in NON_SENSITIVE_TYPES else "generic"
        return f"TEXT · {inline}psn:v1:{domain} pseudonym (HMAC-SHA256)"
    if ctx is not None and deterministic_encrypt(rule, ctx):
        return f"TEXT · {inline}enc:v1d envelope (AES-SIV, deterministic)"
    return f"TEXT · {inline}enc:v1 envelope (AES-256-GCM)"


def join_groups(relationships: list[dict]) -> list[set[tuple[str, str]]]:
    """Connected (table, column) sets linked by foreign keys = join domains."""
    parent: dict[tuple[str, str], tuple[str, str]] = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for rel in relationships:
        a, b = (rel["from_table"], rel["from_column"]), (rel["to_table"], rel["to_column"])
        parent[find(a)] = find(b)
    groups: dict[tuple[str, str], set] = {}
    for node in list(parent):
        groups.setdefault(find(node), set()).add(node)
    return [g for g in groups.values() if len(g) > 1]


JOIN_PRESERVING = ("HASH", "ENCRYPT", "RETAIN")


def evaluate_checks(rules: list[dict], ctx: PolicyContext) -> list[dict]:
    checks = []

    kept, disallowed = [], []
    for r in rules:
        ok, _ = is_allowed(r, r["action"], ctx)
        name = f"{r['table']}.{r['column']}"
        if not ok:
            disallowed.append(f"{name} ({r['info_type']} → {r['action']})")
        if is_sensitive(r["info_type"]) and r["action"] == "RETAIN" and not retain_exempt(r):
            kept.append(name)
    bad = sorted(set(kept)) + [d for d in disallowed if d.split(" ")[0] not in kept]
    checks.append({
        "id": "no_sensitive_retain", "label": "No sensitive value kept as-is",
        "status": "fail" if bad else "pass",
        "detail": ("Not allowed: " + "; ".join(bad[:6])) if bad
        else "Every sensitive field is hashed, masked or encrypted (or kept only by an explicit reviewed decision).",
    })

    pending = [r for r in rules if r["review_status"] == "pending"]
    checks.append({
        "id": "review_resolved", "label": "Uncertain findings reviewed",
        "status": "fail" if pending else "pass",
        "detail": (f"{len(pending)} decision(s) still need analyst review: "
                   + ", ".join(f"{r['table']}.{r['column']} ({r['info_type']})" for r in pending[:5]))
        if pending else "Every flagged rule has an explicit analyst decision.",
    })

    by_field = {}
    for r in rules:
        if r["scope"] == "COLUMN" and r["info_type"] != "FREE_TEXT" and not is_suggestion(r):
            by_field.setdefault((r["table"], r["column"]), []).append(r)
    inconsistent, broken, groups_seen = [], [], 0
    for group in join_groups(ctx.relationships):
        per_type: dict[str, dict[str, list[str]]] = {}
        members_with_rules = 0
        for node in sorted(group):
            for r in by_field.get(node, []):
                members_with_rules += 1
                per_type.setdefault(r["info_type"], {}).setdefault(r["action"], []).append(f"{node[0]}.{node[1]}")
        if not members_with_rules:
            continue
        groups_seen += 1
        for info_type, actions in per_type.items():
            if len(actions) > 1:
                inconsistent.append(f"{info_type}: " + " vs ".join(
                    f"{a} in {', '.join(cols[:3])}" for a, cols in sorted(actions.items())))
            else:
                only = next(iter(actions))
                if only not in JOIN_PRESERVING:
                    column = sorted({c.split(".", 1)[1] for c in actions[only]})[0]
                    broken.append(f"{column} ({only.lower()})")
    if inconsistent:
        status, detail = "fail", ("The join key must use the same method in every linked table. " + " | ".join(inconsistent[:3]))
    elif broken:
        status, detail = "warn", ("Joins on " + ", ".join(sorted(set(broken))[:3]) + " are intentionally not preserved: "
                                  "masking or removing a join key makes cross-table joins impossible. Hash or encrypt it to keep them.")
    elif groups_seen:
        status, detail = "pass", f"Join keys use one join-preserving method across {groups_seen} join domain(s)."
    else:
        status, detail = "pass", "No cross-table relationships in this run."
    checks.append({"id": "join_consistency", "label": "Join keys protected consistently", "status": status, "detail": detail})
    return checks
