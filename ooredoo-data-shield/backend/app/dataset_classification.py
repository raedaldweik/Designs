"""Classification of a dataset from its metadata and, once a scan exists, its content.

Per column three signals are combined:

* **key**   – primary / foreign key, read from the table definition;
* **name**  – the infoType a switched-on column-name rule suggests (a hint, nothing is read);
* **found** – the infoTypes the detectors actually found in the latest completed scan.

A column's sensitivity is what was found, else what its name suggests. The policy
catalogue maps sensitivity to a classification tier; a table takes its highest
column tier and the dataset its highest table tier. Nothing here changes the tier
an owner declared: the result only says when the computed tier is higher.
"""
from __future__ import annotations

import sqlite3

from . import policy_catalog, settings_store
from .db import meta
from .detectors.engine import schema_hint
from .enums import CLASSIFICATIONS, DEFAULT_SEVERITY, SEVERITY_ORDER
from .sources.registry import SourceRecord

# A scan counts once it has finished: not while it runs, and not when it failed or was cancelled mid-scan.
_COMPLETED_SCAN = (
    "SELECT r.id FROM runs r JOIN run_tables t ON t.run_id = r.id "
    "WHERE r.source_id = ? AND t.name = ? AND t.scan_status = 'done' "
    "AND r.state NOT IN ('DRAFT', 'SOURCE_READY', 'SCANNING') "
    "AND NOT (r.state IN ('FAILED', 'CANCELLED') AND IFNULL(r.failed_stage, '') = 'scan') "
)


def _highest(tiers) -> str | None:
    known = [t for t in tiers if t in CLASSIFICATIONS]
    return max(known, key=CLASSIFICATIONS.index) if known else None


def classify(conn: sqlite3.Connection, record: SourceRecord, run_id: str | None = None,
             tables: list[str] | None = None) -> dict:
    """→ DatasetClassification. ``run_id`` pins the content signal to one run (used at publish);
    otherwise every table uses the latest completed scan of this source that covered it."""
    raw = settings_store.read(conn)
    tiers = policy_catalog.tier_mapping(raw)
    hints_off = policy_catalog.rules_off(raw)
    src = record.adapter()
    out_tables, used_runs = [], []
    for table in (tables if tables is not None else src.tables()):
        columns = src.columns(table)
        foreign = {fk["from_column"] for fk in src.foreign_keys(table)}
        if run_id:
            scan = conn.execute(_COMPLETED_SCAN + "AND r.id = ?", (record.id, table, run_id)).fetchone()
        else:
            scan = conn.execute(_COMPLETED_SCAN + "ORDER BY r.created_at DESC, r.id DESC LIMIT 1",
                                (record.id, table)).fetchone()
        found: dict[str, list[sqlite3.Row]] = {}
        if scan:
            used_runs.append(scan["id"])
            for row in conn.execute("SELECT col, info_type, severity, findings FROM field_stats WHERE run_id = ? AND tbl = ?",
                                    (scan["id"], table)):
                found.setdefault(row["col"], []).append(row)
        out_columns = []
        for c in columns:
            hint = schema_hint(c.name, hints_off)
            stats = sorted(found.get(c.name, []), key=lambda s: (-SEVERITY_ORDER[s["severity"]], -s["findings"], s["info_type"]))
            if stats:
                signal = "content"
                sensitivity = stats[0]["severity"]
            elif hint:
                signal = "name"
                sensitivity = DEFAULT_SEVERITY.get(hint, "MEDIUM")
            else:
                signal = "none"
                sensitivity = "NONE"
            # No finding and no hint: C0 only when the values were actually inspected, otherwise unknown.
            tier = tiers[sensitivity] if (signal != "none" or scan) else None
            out_columns.append({
                "name": c.name, "data_type": c.data_type,
                "key": "primary" if c.primary_key else "foreign" if c.name in foreign else None,
                "name_hint": hint, "found": [s["info_type"] for s in stats],
                "sensitivity": sensitivity, "tier": tier, "signal": signal,
            })
        out_tables.append({"name": table, "computed": _highest(c["tier"] for c in out_columns),
                           "columns": out_columns})
    computed = _highest(t["computed"] for t in out_tables)
    declared = record.classification if record.classification in CLASSIFICATIONS else None
    latest = None
    if used_runs:
        marks = ",".join("?" * len(set(used_runs)))
        latest = conn.execute(f"SELECT id FROM runs WHERE id IN ({marks}) ORDER BY created_at DESC, id DESC LIMIT 1",
                              sorted(set(used_runs))).fetchone()["id"]
    return {
        "source_id": record.id, "declared": declared, "computed": computed,
        "basis": "content" if used_runs else "metadata", "run_id": latest,
        "under_classified": bool(declared and computed
                                 and CLASSIFICATIONS.index(computed) > CLASSIFICATIONS.index(declared)),
        "tables": out_tables,
    }


def dataset_classification(record: SourceRecord) -> dict:
    with meta() as conn:
        return classify(conn, record)
