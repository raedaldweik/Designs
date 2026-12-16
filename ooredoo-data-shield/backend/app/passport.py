"""Data passport: machine-readable metadata that travels with a protected dataset.

What is in it, how every field was protected, which key ids were used, who approved
which policy version for which source snapshot. Contains no values and no key material.
"""
from __future__ import annotations

import sqlite3

from . import recommendations, run_keys, validation
from .config import VERSION, get_config
from .db import meta, now_iso
from .destinations import column_actions, dest_table
from .detectors.engine import SPECS
from .enums import SEVERITY_ORDER
from .errors import invalid_state
from .policies import deterministic_encrypt, is_sensitive, is_whole_field, output_type
from .policy_service import context_for, current_approval, load_rules
from .sources.registry import get_source
from .state import destination_label, load_run, run_tables
from .transforms.engine import build_plan, scan_disabled


def column_entry(table: str, cp, rules: list[dict], action: str, ctx) -> dict:
    """One passport column from the plan + the rules of that column."""
    mine = [r for r in rules if r["table"] == table and r["column"] == cp.name]
    sensitive = [r for r in mine if is_sensitive(r["info_type"])]
    whole = next((r for r in mine if is_whole_field(r)), None)
    driving = whole if (whole and whole["action"] != "RETAIN") else (sensitive[0] if sensitive else whole)
    if action == "MIXED":
        output = "TEXT · mixed inline tokens"
    elif driving is not None:
        output = output_type(driving, ctx)
    else:
        output = f"{cp.declared_type} · unchanged"
    deterministic = bool(driving and action == "ENCRYPT" and deterministic_encrypt(driving, ctx))
    return {
        "name": cp.name, "data_type": cp.staged_type,
        "info_types": [r["info_type"] for r in sensitive],
        "sensitivity": max((r["severity"] for r in sensitive), key=lambda s: SEVERITY_ORDER[s], default="NONE"),
        "method": action, "output_format": output,
        # equal inputs → equal outputs: unchanged values, keyed hashes and deterministic (AES-SIV) envelopes
        "joinable": action in ("RETAIN", "HASH") or deterministic,
        "reversible": action == "ENCRYPT",
    }


def build_passport(conn: sqlite3.Connection, run: sqlite3.Row, published: bool | None = None,
                   generated_at: str | None = None) -> dict:
    run_id = run["id"]
    rules = load_rules(conn, run_id)
    if not rules or run["policy_version"] < 1:
        raise invalid_state("The data passport is available once a protection plan exists.", run["state"])
    tables = run_tables(run)
    ctx = context_for(run)
    try:
        source = get_source(run["source_id"])
        src = source.adapter()
        source_info = {"name": source.name, "connector_id": source.connector_id,
                       "classification": source.classification, "snapshot_hash": run["snapshot_hash"]}
        plan = build_plan(rules, {t: src.columns(t) for t in tables}, ctx.join_keys)
    except Exception:  # noqa: BLE001 - the dataset was removed after the run: describe it from the stored rules
        from types import SimpleNamespace
        source_info = {"name": run["source_name"], "connector_id": "file", "classification": None,
                       "snapshot_hash": run["snapshot_hash"]}
        cols: dict[str, list] = {t: [] for t in tables}
        for r in rules:
            if r["table"] in cols and r["column"] not in [c.name for c in cols[r["table"]]]:
                cols[r["table"]].append(SimpleNamespace(name=r["column"], data_type=r["col_type"]))
        plan = build_plan(rules, cols, ctx.join_keys)
    actions = column_actions(rules)
    approval = current_approval(conn, run)
    version_row = conn.execute("SELECT digest FROM policy_versions WHERE run_id = ? AND version = ?",
                               (run_id, run["policy_version"])).fetchone()
    pub = conn.execute("SELECT tables_json FROM publish_results WHERE run_id = ?", (run_id,)).fetchone()
    is_published = bool(published if published is not None else (run["state"] == "PUBLISHED" and pub is not None))
    import json
    published_rows = json.loads(pub["tables_json"]) if (pub and run["state"] == "PUBLISHED") else {}
    row_counts = {r["name"]: (r["transformed_rows"] or r["row_count"]) for r in conn.execute(
        "SELECT name, row_count, transformed_rows FROM run_tables WHERE run_id = ?", (run_id,))}
    vcounts = validation.summary_counts(conn, run)
    disabled = scan_disabled(run)
    detectors = [s for s in SPECS if s.id not in disabled]
    dataset = run["dest_dataset"]
    return {
        "run_id": run_id,
        "generated_at": generated_at or now_iso(),
        "source": source_info,
        "destination": {"label": destination_label(run["dest_type"]), "dataset": dataset,
                        "location": f"{get_config().protected_db.name} · tables {dataset}__*",
                        "published": is_published},
        "policy": {"version": run["policy_version"],
                   "digest": approval["policy_digest"] if approval else (version_row["digest"] if version_row else None),
                   "approved_by": approval["reviewer"] if approval else None,
                   "approved_at": approval["approved_at"] if approval else None},
        "engine": {
            "version": VERSION,
            "detection": f"{len(detectors)} deterministic detectors (pattern, checksum, dictionary, context)",
            "slm": (recommendations.slm_label(recommendations.slm_config()["model"])
                    if run["provider_mode"] == "slm" else None),
            "encryption": "AES-256-GCM (random nonce); AES-SIV (deterministic) for join keys and subscriber IDs",
            "pseudonym": "HMAC-SHA256 with a secret key, domain-separated (psn:v1)",
            "masking": "Format-preserving masking with * (not reversible)",
            # the key version this run's output was written with (stays the same after a key rotation)
            "key_ids": run_keys.for_run(conn, run)._asdict(),
        },
        "tables": [{
            "name": t, "dest_table": dest_table(dataset, t),
            "rows": int(published_rows.get(t, row_counts.get(t, 0))),
            "columns": [column_entry(t, cp, rules, actions.get((t, cp.name), "RETAIN"), ctx) for cp in plan[t]],
        } for t in tables],
        "validation": {"status": vcounts["status"] if vcounts["status"] in ("passed", "failed") else "not_run",
                       "passed": vcounts["passed"], "total": vcounts["total"]},
    }


def data_passport(run_id: str) -> dict:
    with meta() as conn:
        return build_passport(conn, load_run(conn, run_id))
