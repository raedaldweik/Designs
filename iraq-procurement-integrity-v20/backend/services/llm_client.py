"""One place that knows which language model answers, and how to reach it.

  enabled()   whether a key is configured, so the assistant answers live
  client()    the Anthropic SDK client (async) with a hard per-request timeout
  label()     what the interface calls the model, if it should name one at all
"""
from __future__ import annotations

import os

PROVIDER = os.getenv("LLM_PROVIDER", "auto").strip().lower()  # auto | anthropic | none
KEY = os.getenv("ANTHROPIC_API_KEY", "").strip()
MODEL = os.getenv("MODEL", "").strip() or "claude-opus-5-5"
EFFORT = os.getenv("EFFORT", "").strip().lower() or "medium"
TIMEOUT_S = float(os.getenv("LLM_HTTP_TIMEOUT_MS", "60000")) / 1000

_client = None


def enabled() -> bool:
    return bool(KEY) and PROVIDER in ("auto", "anthropic")


def label() -> str:
    """Shown beside a live answer. Empty unless the deployment names it: the interface never claims a model on its own."""
    return os.getenv("MODEL_LABEL", "").strip()


def describe() -> str:
    return f"Anthropic API · {MODEL} · effort {EFFORT}" if enabled() else "no model credentials"


def client():
    """The key is passed explicitly so a stray base URL or profile on the host cannot redirect the demo."""
    global _client
    if _client is None:
        import anthropic

        if not KEY:
            raise RuntimeError("No model credentials: set ANTHROPIC_API_KEY")
        _client = anthropic.AsyncAnthropic(api_key=KEY, timeout=TIMEOUT_S, max_retries=2)
    return _client
