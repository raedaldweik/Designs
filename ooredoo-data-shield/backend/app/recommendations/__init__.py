"""Recommendation orchestration: rules first, optional validated model overlay."""
from __future__ import annotations

from .. import settings_store
from ..policies import PolicyContext
from .base import RecommendationProvider, apply_suggestions, sanitized_evidence
from .gemini_provider import GeminiProvider, model_name
from .rules_provider import RulesProvider

RULES_LABEL = "Privacy Assistant — local rules mode"
GEMINI_LABEL = "Gemini Privacy Assistant"

# Process-local AI status. `active` flips to True only after a real successful model call.
_ai_state = {"active": False, "detail": ""}

# Test hook: a zero-arg callable returning a RecommendationProvider used instead of Gemini.
provider_override = None


def ai_status() -> dict:
    settings = settings_store.get_raw()
    configured = settings_store.gemini_configured()
    mode = settings["ai_mode"] if settings["ai_mode"] in ("rules", "gemini") else "rules"
    if mode == "gemini" and not configured:
        mode = "rules"
    active = bool(mode == "gemini" and _ai_state["active"])
    if mode == "rules":
        detail = ("Deterministic rules and policy tables. No model is called and no data leaves this process."
                  if not _ai_state["detail"] else _ai_state["detail"])
        if not configured:
            detail += " Gemini is not configured (no GEMINI_API_KEY)."
    elif active:
        detail = "Gemini is used for recommendations and explanations with sanitised evidence only; hard policy still decides."
    else:
        detail = _ai_state["detail"] or "Gemini is selected but has not answered yet; rules are used until a call succeeds."
    return {
        "mode": mode, "active": active,
        "label": GEMINI_LABEL if active else RULES_LABEL,
        "model": model_name() if mode == "gemini" else None,
        "detail": detail,
    }


def last_failure() -> str:
    """Reason of the most recent failed model call in this process ('' when none)."""
    return "" if _ai_state["active"] else _ai_state["detail"]


def mark_ai(active: bool, detail: str = "") -> None:
    _ai_state["active"] = active
    _ai_state["detail"] = detail


def reset_ai_state() -> None:
    mark_ai(False, "")


def model_provider() -> RecommendationProvider | None:
    """The optional model provider, when explicitly enabled and configured."""
    if provider_override is not None:
        return provider_override()
    settings = settings_store.get_raw()
    if settings["ai_mode"] == "gemini" and settings_store.gemini_configured():
        return GeminiProvider()
    return None


def recommend(rules: list[dict], ctx: PolicyContext, context: dict) -> dict:
    """Fill recommended_action / explanation / provenance on every rule (in place).

    Returns {"mode", "accepted", "discarded": [...], "fallback_reason"}.
    """
    base = RulesProvider()
    for rule in rules:
        action, explanation = base.recommend_rule(rule, ctx)
        rule["recommended_action"] = action
        rule["explanation"] = explanation
        rule["provenance"] = "rules"

    provider = model_provider()
    result = {"mode": "rules", "accepted": 0, "discarded": [], "fallback_reason": None}
    if provider is None:
        return result
    try:
        suggestions = provider.suggest(sanitized_evidence(rules, ctx), context)
        accepted, discarded = apply_suggestions(rules, suggestions, ctx, provider.mode)
        result.update(mode=provider.mode if accepted else "rules", accepted=accepted, discarded=discarded)
        if provider_override is None:
            mark_ai(True, "")
    except Exception as exc:  # noqa: BLE001 - any provider failure means a clean rules fallback
        reason = f"Model provider unavailable ({type(exc).__name__}); deterministic rules were used instead."
        result["fallback_reason"] = reason
        if provider_override is None:
            mark_ai(False, reason)
    return result
