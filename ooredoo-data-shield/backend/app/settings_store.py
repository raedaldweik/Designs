"""Demo settings persisted in the metadata DB (no secrets)."""
from __future__ import annotations

import json
import os

from .db import meta

DEFAULTS = {
    "ai_mode": "rules",
    "scan_mode": "full",
    "sample_size": 1000,
    "chunk_size": 500,
    "fault_injection_enabled": False,
    "detectors_disabled": [],
}


def get_raw() -> dict:
    values = dict(DEFAULTS)
    with meta() as conn:
        for row in conn.execute("SELECT key, value FROM settings"):
            if row["key"] in values:
                try:
                    values[row["key"]] = json.loads(row["value"])
                except ValueError:
                    pass
    return values


def set_values(changes: dict) -> None:
    with meta(write=True) as conn:
        for key, value in changes.items():
            if key in DEFAULTS:
                conn.execute(
                    "INSERT INTO settings (key, value) VALUES (?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    (key, json.dumps(value)),
                )


def gemini_configured() -> bool:
    return bool(os.environ.get("GEMINI_API_KEY"))
