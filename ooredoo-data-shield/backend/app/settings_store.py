"""Settings and policy-catalogue state persisted in the metadata DB (no secrets)."""
from __future__ import annotations

import json
import sqlite3

from .db import meta

DEFAULTS = {
    # "auto" = use the local SLM when one is configured; "rules" = never call a model; "slm" = explicitly on
    "ai_mode": "auto",
    # owner-declared classification tier of the built-in database (Qatar NDCP C0–C4)
    "seeded_classification": "C3",
    "scan_mode": "full",
    "sample_size": 1000,
    "chunk_size": 500,
    "fault_injection_enabled": False,
    # four-eyes: the person who approves a plan cannot be the person who last changed it
    "four_eyes": False,
    "detectors_disabled": [],
    # ── policy catalogue (see policy_catalog.py) ──
    "catalog_defaults": {},            # infoType → default method, only where it differs from the built-in default
    "catalog_tiers": {},               # sensitivity → tier, only where it differs from the built-in mapping
    "metadata_rules_disabled": [],     # switched-off column-name rules
    "catalog_version": 1,
    "catalog_updated_at": None,
    "catalog_updated_by": None,
}


def read(conn: sqlite3.Connection) -> dict:
    values = {k: (v.copy() if isinstance(v, (dict, list)) else v) for k, v in DEFAULTS.items()}
    for row in conn.execute("SELECT key, value FROM settings"):
        if row["key"] in values:
            try:
                values[row["key"]] = json.loads(row["value"])
            except ValueError:
                pass
    return values


def write(conn: sqlite3.Connection, changes: dict) -> None:
    for key, value in changes.items():
        if key in DEFAULTS:
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, json.dumps(value)),
            )


def get_raw() -> dict:
    with meta() as conn:
        return read(conn)


def set_values(changes: dict) -> None:
    with meta(write=True) as conn:
        write(conn, changes)
