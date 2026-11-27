"""Deterministic hard policy.

AI (or the rules provider) only *recommends*; this module decides what is
allowed. It is enforced server-side on every policy edit, on approval and again
before transformation. Model output can never widen what is allowed here.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .enums import ACTIONS, NON_SENSITIVE_TYPES, OBJECTIVES
from .sources.adapter import is_text_type
from .transforms.crypto import domain_for

MIN_RATIONALE = 10
MAX_RATIONALE = 500

_RETAIN_DENIED = "Hard policy: a sensitive value may not be retained in a protected dataset."


@dataclass
class PolicyContext:
    objective: str
    allow_email_recovery: bool
    relationships: list[dict] = field(default_factory=list)
    table_count: int = 1

    @property
    def objective_label(self) -> str:
        return OBJECTIVES.get(self.objective, OBJECTIVES["custom"])["label"]


def is_sensitive(info_type: str) -> bool:
    return info_type not in NON_SENSITIVE_TYPES


def _spec(rule: dict, ctx: PolicyContext) -> dict[str, tuple[bool, str, bool]]:
    """action → (allowed, reason, inherently requires a rationale)."""
    it = rule["info_type"]
    coarse = bool(rule.get("coarse"))
    text_col = is_text_type(rule.get("col_type", "TEXT"))
    r: dict[str, tuple[bool, str, bool]] = {}

    if it == "PERSON_NAME":
        r["REDACT"] = (True, "Names add no analytical value; removal minimises exposure.", False)
        r["HASH"] = (False, "Names are guessable and are not a join key — a keyed hash would be a weak pseudonym.", False)
        r["ENCRYPT"] = (False, "No recovery authorisation exists for names in this policy.", False)
        r["RETAIN"] = (False, _RETAIN_DENIED, False)
    elif it == "PHONE_NUMBER":
        r["REDACT"] = (True, "Contact numbers are not needed for the objective.", False)
        r["HASH"] = (True, "Allowed only for an approved matching use; phone pseudonyms are guessable if the key leaks.", True)
        r["ENCRYPT"] = (False, "No recovery authorisation exists for phone numbers in this policy.", False)
        r["RETAIN"] = (False, _RETAIN_DENIED, False)
    elif it == "EMAIL_ADDRESS":
        r["REDACT"] = (True, "Removes the address; nothing can be recovered.", False)
        r["HASH"] = (True, "Allowed only for an approved matching use; stable pseudonym, not recoverable.", True)
        if ctx.allow_email_recovery:
            r["ENCRYPT"] = (True, "The explicit e-mail recovery scenario is enabled for this run: reversible AES-256-GCM. Key holders can recover the address.", False)
        else:
            r["ENCRYPT"] = (False, "Reversible encryption requires the explicit e-mail recovery scenario, which is off for this run.", False)
        r["RETAIN"] = (False, _RETAIN_DENIED, False)
    elif it in ("CREDIT_CARD_NUMBER", "CUSTOM_QATAR_ID", "DATE_OF_BIRTH") or (it == "LOCATION" and not coarse):
        why = {
            "CREDIT_CARD_NUMBER": "Payment card data has no recovery or linkage requirement and must not be propagated.",
            "CUSTOM_QATAR_ID": "Government identifiers have no analytical need and must not be propagated.",
            "DATE_OF_BIRTH": "An exact birth date can re-identify a person; generalisation is not part of this MVP.",
            "LOCATION": "A precise address can re-identify a person and has no analytical need here.",
        }[it]
        r["REDACT"] = (True, why, False)
        r["HASH"] = (False, "Hard policy allows redaction only for this infoType.", False)
        r["ENCRYPT"] = (False, "Hard policy allows redaction only for this infoType.", False)
        r["RETAIN"] = (False, _RETAIN_DENIED, False)
    elif it == "CUSTOM_SUBSCRIBER_ID":
        r["HASH"] = (True, "Stable keyed pseudonym (HMAC-SHA256) preserves joins across linked tables.", False)
        r["REDACT"] = (True, "Removes the identifier; cross-table joins on this key are lost.", False)
        r["ENCRYPT"] = (False, "Randomised ciphertext differs on every write and would break joins — use the keyed hash for a stable pseudonym.", False)
        r["RETAIN"] = (False, _RETAIN_DENIED, False)
    elif it in ("CUSTOM_IMEI", "CUSTOM_IMSI", "CUSTOM_PAYMENT_REFERENCE", "IP_ADDRESS"):
        r["REDACT"] = (True, "Removes the identifier when no linkage is needed.", False)
        r["HASH"] = (True, "Stable pseudonym for approved device, network or reconciliation analytics.", False)
        r["ENCRYPT"] = (False, "No recovery requirement exists for this identifier.", False)
        r["RETAIN"] = (False, _RETAIN_DENIED, False)
    elif it == "LOCATION":  # coarse
        r["RETAIN"] = (True, "Coarse region is a low-severity quasi-identifier; retention needs explicit analyst acceptance.", False)
        r["REDACT"] = (True, "Removes the region when it is not needed.", False)
        r["HASH"] = (False, "A hash of a handful of region names is trivially reversible by guessing.", False)
        r["ENCRYPT"] = (False, "No recovery requirement exists for coarse location.", False)
    elif it == "UNKNOWN_REVIEW":
        r["REDACT"] = (True, "Safe default for values the detectors could not classify.", False)
        r["RETAIN"] = (True, "Allowed only when the analyst documents that the values are not sensitive.", True)
        r["HASH"] = (False, "Unclassified values have no approved join domain.", False)
        r["ENCRYPT"] = (False, "No recovery requirement exists for unclassified values.", False)
    elif it == "FREE_TEXT":
        r["RETAIN"] = (True, "Keeps the non-sensitive remainder of the text; detected spans are transformed in place.", False)
        r["REDACT"] = (True, "Replaces the entire field when the remaining text is not needed or uncertainty remains.", False)
        r["HASH"] = (False, "Not applicable to residual free text.", False)
        r["ENCRYPT"] = (False, "Not applicable to residual free text.", False)
    else:  # NON_SENSITIVE
        r["RETAIN"] = (True, "No findings from the configured detectors; kept as an analytical feature.", False)
        r["REDACT"] = (True, "Drops the values" + ("." if text_col else " (written as NULL for this numeric column)."), False)
        if text_col:
            r["HASH"] = (True, "More protective than required; replaces values with a keyed pseudonym.", False)
            r["ENCRYPT"] = (True, "More protective than required; replaces values with an AES-256-GCM envelope.", False)
        else:
            r["HASH"] = (False, "Only text columns can hold a pseudonym.", False)
            r["ENCRYPT"] = (False, "Only text columns can hold an encrypted envelope.", False)
    return r


def default_action(rule: dict, ctx: PolicyContext) -> str:
    it = rule["info_type"]
    if it == "EMAIL_ADDRESS":
        return "ENCRYPT" if ctx.allow_email_recovery else "REDACT"
    if it == "CUSTOM_SUBSCRIBER_ID":
        return "HASH"
    if it in ("CUSTOM_IMEI", "CUSTOM_IMSI", "IP_ADDRESS"):
        return "HASH" if ctx.objective == "network_optimization" else "REDACT"
    if it == "CUSTOM_PAYMENT_REFERENCE":
        return "HASH" if ctx.objective == "revenue_analytics" else "REDACT"
    if it == "LOCATION" and rule.get("coarse"):
        return "RETAIN"
    if it in NON_SENSITIVE_TYPES:
        return "RETAIN"
    return "REDACT"


def default_explanation(rule: dict, ctx: PolicyContext) -> str:
    it, obj = rule["info_type"], ctx.objective_label.lower()
    action = default_action(rule, ctx)
    span = rule.get("scope") == "SPAN"
    where = " inside the free text" if span else ""
    if it == "CUSTOM_SUBSCRIBER_ID":
        if span:
            return ("Subscriber IDs mentioned inside free text are replaced in place with the same keyed pseudonym "
                    "used in the key columns, so a ticket can still be linked without exposing the real ID.")
        return (f"A keyed HMAC-SHA256 pseudonym keeps the same subscriber linkable across {ctx.table_count} table(s) "
                f"for {obj} without exposing the real identifier. Pseudonymised data is still personal data.")
    if it == "EMAIL_ADDRESS":
        if action == "ENCRYPT":
            return ("The explicit e-mail recovery scenario is enabled for this synthetic run, so the address is "
                    "protected with reversible AES-256-GCM. Trade-off: anyone holding the key can recover it — "
                    f"choose Redact if recovery is not required. Encryption is not needed for {obj} itself.")
        return f"E-mail addresses{where} are not needed for {obj}; the recovery scenario is off, so they are removed."
    if it == "PERSON_NAME":
        return f"Names{where} add no analytical value for {obj}; removing them minimises identity exposure."
    if it == "PHONE_NUMBER":
        return f"Phone numbers{where} are not needed for {obj}. Hash only for an approved matching use."
    if it == "CUSTOM_QATAR_ID":
        return f"Government-ID-shaped values{where} have no analytical need; hard policy allows redaction only."
    if it == "CREDIT_CARD_NUMBER":
        return f"Card numbers{where} have no recovery or linkage requirement; hard policy allows redaction only."
    if it == "DATE_OF_BIRTH":
        return "An exact birth date can re-identify a person; it is removed (age bands would be a later generalisation transform)."
    if it in ("CUSTOM_IMEI", "CUSTOM_IMSI"):
        if action == "HASH":
            return "Network optimisation benefits from following a device over time, so a stable keyed pseudonym is kept instead of the raw identifier."
        return f"Device identifiers are not needed for {obj}; removed. Hash is available for approved device analytics."
    if it == "IP_ADDRESS":
        if action == "HASH":
            return "Session IPs are pseudonymised so network sessions stay comparable without exposing addresses."
        return f"IP addresses{where} are not needed for {obj}; removed."
    if it == "CUSTOM_PAYMENT_REFERENCE":
        if action == "HASH":
            return "A pseudonymous payment reference supports reconciliation and de-duplication for revenue analytics."
        return f"Payment references have no linkage requirement for {obj}; removed."
    if it == "LOCATION":
        if rule.get("coarse"):
            return ("Coarse region is a useful analytical feature but a quasi-identifier. Recommended to retain, "
                    "pending explicit analyst acceptance; redact if the cohort sizes are small.")
        return "A street-level address can re-identify a person; removed in place."
    if it == "UNKNOWN_REVIEW":
        return ("Long digit sequences that validate as no known type could be identifiers. Redact by default; "
                "the analyst may retain them only with a documented reason.")
    if it == "FREE_TEXT":
        return ("Detected spans are transformed in place and the remaining text is kept so the support context "
                "stays usable. Redact the whole field if uncertainty about the text remains.")
    return "No sensitive findings from the configured detectors; retained as an analytical feature. Absence of findings is not proof of absence."


def allowed_actions(rule: dict, ctx: PolicyContext) -> list[dict]:
    spec = _spec(rule, ctx)
    sensitive = is_sensitive(rule["info_type"])
    out = []
    for action in ACTIONS:
        allowed, reason, inherent = spec[action]
        out.append({
            "action": action, "allowed": allowed, "reason": reason,
            "requires_rationale": bool(allowed and (inherent or (sensitive and action != rule["recommended_action"]))),
        })
    return out


def is_allowed(rule: dict, action: str, ctx: PolicyContext) -> tuple[bool, str]:
    spec = _spec(rule, ctx)
    if action not in spec:
        return False, "Unknown action."
    return spec[action][0], spec[action][1]


def rationale_required(rule: dict, action: str, ctx: PolicyContext) -> bool:
    spec = _spec(rule, ctx)
    allowed, _, inherent = spec[action]
    return bool(allowed and (inherent or (is_sensitive(rule["info_type"]) and action != rule["recommended_action"])))


def output_type(rule: dict) -> str:
    action, scope = rule["action"], rule["scope"]
    text_col = is_text_type(rule.get("col_type", "TEXT"))
    col_type = rule.get("col_type") or "TEXT"
    if action == "RETAIN":
        if scope == "SPAN":
            return "TEXT · span left unchanged"
        return f"{col_type} · unchanged"
    if action == "REDACT":
        if scope == "SPAN":
            return "TEXT · inline [REDACTED]"
        if not text_col and rule["info_type"] in NON_SENSITIVE_TYPES:
            return f"{col_type} · NULL (value removed)"
        return "TEXT · [REDACTED] marker"
    if action == "HASH":
        domain = domain_for(rule["info_type"])
        return f"TEXT · {'inline ' if scope == 'SPAN' else ''}psn:v1:{domain} pseudonym (HMAC-SHA256)"
    return f"TEXT · {'inline ' if scope == 'SPAN' else ''}enc:v1 envelope (AES-256-GCM)"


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


def evaluate_checks(rules: list[dict], ctx: PolicyContext) -> list[dict]:
    checks = []

    bad = []
    for r in rules:
        ok, _ = is_allowed(r, r["action"], ctx)
        if not ok:
            bad.append(f"{r['table']}.{r['column']} ({r['info_type']} → {r['action']})")
    checks.append({
        "id": "hard_policy", "label": "Every action is allowed by hard policy",
        "status": "fail" if bad else "pass",
        "detail": ("Disallowed: " + "; ".join(bad[:6])) if bad else f"All {len(rules)} rule(s) use an allowed action.",
    })

    retained = [f"{r['table']}.{r['column']}" for r in rules
                if is_sensitive(r["info_type"]) and r["action"] == "RETAIN"
                and not (r["info_type"] == "LOCATION" and r.get("coarse")) and r["info_type"] != "UNKNOWN_REVIEW"]
    checks.append({
        "id": "no_sensitive_retain", "label": "No direct identifier is retained",
        "status": "fail" if retained else "pass",
        "detail": ("Retained: " + ", ".join(retained[:6])) if retained else "No sensitive infoType is retained without an explicit policy path.",
    })

    pending = [r for r in rules if r["review_status"] == "pending"]
    checks.append({
        "id": "review_resolved", "label": "Uncertain findings reviewed",
        "status": "fail" if pending else "pass",
        "detail": (f"{len(pending)} decision(s) still need analyst review: "
                   + ", ".join(f"{r['table']}.{r['column']} ({r['info_type']})" for r in pending[:5]))
        if pending else "Every flagged rule has an explicit analyst decision.",
    })

    missing = [f"{r['table']}.{r['column']}" for r in rules
               if rationale_required(r, r["action"], ctx) and len((r.get("rationale") or "").strip()) < MIN_RATIONALE]
    checks.append({
        "id": "rationale_present", "label": "Overrides carry a rationale",
        "status": "fail" if missing else "pass",
        "detail": ("Missing rationale: " + ", ".join(missing[:6])) if missing else "Every override of a sensitive rule is justified.",
    })

    by_field = {}
    for r in rules:
        if r["scope"] == "COLUMN" and is_sensitive(r["info_type"]):
            by_field.setdefault((r["table"], r["column"]), []).append(r)
    inconsistent, redacted_keys, groups_seen = [], [], 0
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
            elif "REDACT" in actions:
                redacted_keys.append(info_type)
    if inconsistent:
        status, detail = "fail", ("The join key must use the same action in every linked table. " + " | ".join(inconsistent[:3]))
    elif redacted_keys:
        status, detail = "warn", "The join key is redacted in every linked table: cross-table joins will not be possible in the protected dataset."
    elif groups_seen:
        status, detail = "pass", f"Join key action is consistent across {groups_seen} join domain(s)."
    else:
        status, detail = "pass", "No cross-table relationships in this run."
    checks.append({"id": "join_consistency", "label": "Join keys protected consistently", "status": status, "detail": detail})

    enc = [f"{r['table']}.{r['column']}" for r in rules if r["action"] == "ENCRYPT"]
    non_email_enc = [f"{r['table']}.{r['column']}" for r in rules
                     if r["action"] == "ENCRYPT" and r["info_type"] not in ("EMAIL_ADDRESS", "NON_SENSITIVE")]
    if non_email_enc or (enc and not ctx.allow_email_recovery and any(
            r["action"] == "ENCRYPT" and r["info_type"] == "EMAIL_ADDRESS" for r in rules)):
        status, detail = "fail", "Reversible encryption is used outside the authorised recovery scenario."
    elif enc:
        status, detail = "pass", (f"Reversible encryption is limited to {', '.join(enc[:4])} under the explicit "
                                  "recovery scenario. Key holders can recover these values.")
    else:
        status, detail = "pass", "No reversible encryption in this plan."
    checks.append({"id": "recovery_scope", "label": "Reversible encryption within authorised scope",
                   "status": status, "detail": detail})
    return checks
