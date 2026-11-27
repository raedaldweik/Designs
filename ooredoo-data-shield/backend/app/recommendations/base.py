"""Recommendation provider interface + strict validation of provider output.

Providers only ever see sanitised evidence (names, counts, masked samples,
objective, allowed actions). Whatever they return is validated against the
schema and the hard policy; anything else is discarded.
"""
from __future__ import annotations

import re

from ..enums import ACTIONS
from ..policies import PolicyContext, allowed_actions

MAX_MODEL_TEXT = 600
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class RecommendationProvider:
    mode = "rules"
    label = "Privacy Assistant — local rules mode"

    def suggest(self, evidence: list[dict], context: dict) -> list[dict]:  # pragma: no cover - interface
        raise NotImplementedError


def sanitized_evidence(rules: list[dict], ctx: PolicyContext) -> list[dict]:
    """What a model is allowed to see: never raw values."""
    out = []
    for r in rules:
        out.append({
            "rule_id": r["id"], "table": r["table"], "column": r["column"], "info_type": r["info_type"],
            "scope": r["scope"], "severity": r["severity"], "findings": r["findings"], "records": r["records"],
            "masked_samples": r["sample_masked"][:2],
            "allowed_actions": [a["action"] for a in allowed_actions(r, ctx) if a["allowed"]],
        })
    return out


def clean_text(text: str) -> str:
    return _CONTROL.sub(" ", text).strip()[:MAX_MODEL_TEXT]


def apply_suggestions(rules: list[dict], suggestions, ctx: PolicyContext, provenance: str) -> tuple[int, list[str]]:
    """Apply validated suggestions in place. Returns (accepted, discarded reasons)."""
    by_id = {r["id"]: r for r in rules}
    accepted, discarded, seen = 0, [], set()
    if not isinstance(suggestions, list):
        return 0, ["Provider output was not a list; ignored."]
    for item in suggestions:
        if not isinstance(item, dict):
            discarded.append("Non-object item ignored.")
            continue
        rule_id, action, rationale = item.get("rule_id"), item.get("recommendation"), item.get("rationale")
        if not isinstance(rule_id, str) or rule_id not in by_id:
            discarded.append("Suggestion for an unknown rule ignored.")
            continue
        if rule_id in seen:
            discarded.append(f"Duplicate suggestion for {rule_id} ignored.")
            continue
        rule = by_id[rule_id]
        if action not in ACTIONS:
            discarded.append(f"{rule['table']}.{rule['column']}: invalid action ignored.")
            continue
        allowed = {a["action"] for a in allowed_actions(rule, ctx) if a["allowed"]}
        if action not in allowed:
            discarded.append(f"{rule['table']}.{rule['column']}: {action} is not allowed by hard policy; ignored.")
            continue
        if not isinstance(rationale, str) or not rationale.strip():
            discarded.append(f"{rule['table']}.{rule['column']}: missing rationale; ignored.")
            continue
        seen.add(rule_id)
        rule["recommended_action"] = action
        rule["explanation"] = clean_text(rationale)
        rule["provenance"] = provenance
        accepted += 1
    return accepted, discarded
