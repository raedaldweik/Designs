"""Recommendation orchestration.

1. Deterministic rules propose a protection method for every field (always).
2. Optionally, a LOCAL small language model looks at text columns in which the
   detectors found nothing and may flag them for human review. It never chooses a
   method, never approves and never publishes; invalid output is discarded.
"""
from __future__ import annotations

import re
import time

from .. import settings_store
from ..enums import DEFAULT_SEVERITY, INFO_LABELS
from ..policies import PolicyContext
from ..sources.adapter import is_text_type, q
from .base import clean_text
from .rules_provider import RulesProvider
from .slm_provider import ANSWER_TYPES, MAX_SAMPLES, SlmClient, config as slm_config

RULES_LABEL = "Rules only"
MAX_COLUMNS_PER_RUN = 24
TIME_BUDGET_SECONDS = 180.0
MIN_DISTINCT = 21                 # columns with fewer distinct values are categories, not identifiers

# Process-local model status. `active` flips to True only after a real successful call.
_ai_state = {"active": False, "detail": ""}
_probe_cache = {"at": 0.0, "ok": False, "key": ""}

# Test hook: a zero-arg callable returning an object with `.model` and `.classify_column(table, column, samples)`.
provider_override = None

_PLAIN = re.compile(r"^[\d\s:./\-+T,Z%()]*$")      # numbers, dates, times, amounts


def slm_label(model: str | None) -> str:
    return f"{model} · local" if model else "Local SLM"


def effective_mode() -> str:
    """'slm' when a local endpoint is configured and the analyst has not switched it off."""
    stored = settings_store.get_raw()["ai_mode"]
    return "slm" if slm_config()["configured"] and stored != "rules" else "rules"


def slm_reachable() -> bool:
    cfg = slm_config()
    if not cfg["configured"]:
        return False
    key = f"{cfg['url']}|{cfg['model']}"
    now = time.monotonic()
    if _probe_cache["key"] != key or now - _probe_cache["at"] > 10.0:
        _probe_cache.update(at=now, key=key, ok=SlmClient(cfg["url"], cfg["model"]).probe())
    return bool(_probe_cache["ok"])


def ai_status() -> dict:
    cfg = slm_config()
    mode = effective_mode()
    active = bool(mode == "slm" and _ai_state["active"])
    if mode == "rules":
        detail = "Deterministic detectors and the policy table only. No model is called."
        if not cfg["configured"]:
            detail += " No local model is configured (set DATASHIELD_SLM_URL and DATASHIELD_SLM_MODEL)."
        elif _ai_state["detail"]:
            detail = _ai_state["detail"]
    elif active:
        detail = ("A local model reviews text columns the detectors could not classify and flags suspicious ones "
                  "for your review. It runs on this network; it never chooses a method, approves or publishes.")
    else:
        detail = _ai_state["detail"] or ("A local model is configured but has not answered yet; "
                                         "deterministic rules are used until a call succeeds.")
    return {"mode": mode, "active": active, "label": slm_label(cfg["model"]) if active else RULES_LABEL,
            "model": cfg["model"] if mode == "slm" else None, "detail": detail}


def last_failure() -> str:
    return "" if _ai_state["active"] else _ai_state["detail"]


def mark_ai(active: bool, detail: str = "") -> None:
    _ai_state["active"] = active
    _ai_state["detail"] = detail


def reset_ai_state() -> None:
    mark_ai(False, "")
    _probe_cache.update(at=0.0, ok=False, key="")


def model_client():
    """The optional local model client, when configured and not switched off."""
    if provider_override is not None:
        return provider_override()
    if effective_mode() != "slm":
        return None
    cfg = slm_config()
    return SlmClient(cfg["url"], cfg["model"])


def recommend(rules: list[dict], ctx: PolicyContext) -> None:
    """Fill recommended_action / explanation / provenance on every rule (in place) from the policy table."""
    base = RulesProvider()
    for rule in rules:
        action, explanation = base.recommend_rule(rule, ctx)
        rule["recommended_action"] = action
        rule["explanation"] = explanation
        rule["provenance"] = "rules"


def _samples(src, table: str, column: str) -> tuple[list[str], int]:
    """Up to 8 distinct raw sample values + a capped distinct count. Read locally, never stored."""
    conn = src.connect()
    try:
        distinct = conn.execute(
            f"SELECT COUNT(*) FROM (SELECT DISTINCT {q(column)} FROM {q(table)} WHERE {q(column)} IS NOT NULL LIMIT ?)",
            (MIN_DISTINCT,)).fetchone()[0]
        rows = conn.execute(
            f"SELECT DISTINCT {q(column)} FROM {q(table)} WHERE {q(column)} IS NOT NULL LIMIT ?",
            (MAX_SAMPLES,)).fetchall()
    finally:
        conn.close()
    return [str(r[0]) for r in rows if str(r[0]).strip()], distinct


def suggest_columns(rules: list[dict], src, ctx: PolicyContext, should_stop=None) -> dict:
    """Ask the local model about text columns without findings. Mutates matching rules into
    review-required suggestions. → {"mode", "model", "asked", "accepted", "discarded", "fallback_reason"}.
    ``should_stop`` (optional callable) ends the model step early, e.g. when the demo is being reset."""
    result = {"mode": "rules", "model": None, "asked": 0, "accepted": 0, "discarded": [], "fallback_reason": None}
    client = model_client()
    if client is None:
        return result
    result["model"] = getattr(client, "model", None)
    started = time.monotonic()
    answered = False
    for rule in rules:
        if rule["info_type"] != "NON_SENSITIVE" or not is_text_type(rule.get("col_type", "TEXT")):
            continue
        if result["asked"] >= MAX_COLUMNS_PER_RUN or time.monotonic() - started > TIME_BUDGET_SECONDS \
                or (should_stop is not None and should_stop()):
            break
        try:
            samples, distinct = _samples(src, rule["table"], rule["column"])
        except Exception:  # noqa: BLE001 - unreadable column: nothing to ask
            continue
        if distinct < MIN_DISTINCT or not samples or all(_PLAIN.match(s) for s in samples):
            continue                                   # categories, dates, numbers: not worth a model call
        result["asked"] += 1
        where = f"{rule['table']}.{rule['column']}"
        try:
            answer = client.classify_column(rule["table"], rule["column"], samples)
            answered = True
        except (ValueError, KeyError, IndexError, TypeError):
            answered = True                            # the model answered, but not with usable JSON
            result["discarded"].append(f"{where}: answer was not valid JSON; ignored.")
            continue
        except Exception as exc:  # noqa: BLE001 - any transport failure means a clean rules-only fallback
            result["fallback_reason"] = (f"Local model unavailable ({type(exc).__name__}); "
                                         "deterministic rules were used instead.")
            break
        info_type = answer.get("info_type") if isinstance(answer, dict) else None
        reason = answer.get("reason") if isinstance(answer, dict) else None
        if info_type not in ANSWER_TYPES:
            result["discarded"].append(f"{where}: answer outside the allowed infoTypes; ignored.")
            continue
        if info_type == "NON_SENSITIVE":
            continue
        reason = clean_text(reason) if isinstance(reason, str) else ""
        if not reason or any(len(s) >= 3 and s.lower() in reason.lower() for s in samples):
            reason = "The values look like personal data to the model."     # never store echoed sample values
        label = INFO_LABELS.get(info_type, info_type)
        rule.update({
            "info_type": info_type, "severity": DEFAULT_SEVERITY.get(info_type, "MEDIUM"), "coarse": False,
            "provenance": "slm", "certainty": "heuristic", "needs_review": True,
            "recommended_action": "RETAIN",            # a suggestion is never applied without a human decision
            "evidence": (f"Local model {result['model'] or ''} read {len(samples)} sample value(s) and suggests "
                         f"{label}. " + rule["evidence"]).replace("  ", " "),
            "explanation": f"Model suggestion, not confirmed by the detectors: {reason} Decide whether to protect or keep this column.",
        })
        result["accepted"] += 1
    if result["fallback_reason"]:
        if provider_override is None:
            mark_ai(False, result["fallback_reason"])
    elif answered:
        result["mode"] = "slm"
        if provider_override is None:
            mark_ai(True, "")
    return result
