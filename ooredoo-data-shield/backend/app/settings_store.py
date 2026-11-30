"""Demo settings persisted in the metadata DB (no secrets)."""
from __future__ import annotations

import json

from .db import meta

DEFAULTS = {
    # "auto" = use the local SLM when one is configured; "rules" = never call a model; "slm" = explicitly on
    "ai_mode": "auto",
    # owner-declared classification tier of the seeded demo database (Qatar NDCP C0–C4)
    "seeded_classification": "C3",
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
