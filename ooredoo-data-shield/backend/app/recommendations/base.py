"""Shared helpers for the recommendation layer."""
from __future__ import annotations

import re

MAX_MODEL_TEXT = 300
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def clean_text(text: str) -> str:
    """Bound and de-control free text that came out of a model before it is stored or shown."""
    return " ".join(_CONTROL.sub(" ", str(text)).split())[:MAX_MODEL_TEXT]
