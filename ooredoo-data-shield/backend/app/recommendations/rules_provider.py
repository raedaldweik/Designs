"""Default provider: deterministic recommendations from the objective + policy table."""
from __future__ import annotations

from ..policies import PolicyContext, default_action, default_explanation
from .base import RecommendationProvider


class RulesProvider(RecommendationProvider):
    mode = "rules"
    label = "Privacy Assistant — local rules mode"

    def recommend_rule(self, rule: dict, ctx: PolicyContext) -> tuple[str, str]:
        return default_action(rule, ctx), default_explanation(rule, ctx)
