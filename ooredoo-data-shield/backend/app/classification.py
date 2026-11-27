"""Turn scan aggregates into one policy rule per (table, column, infoType)."""
from __future__ import annotations

import json
import sqlite3

from .detectors.engine import SPEC_BY_ID
from .enums import SEVERITY_ORDER

_KIND_WORDS = {"pattern": "pattern", "checksum": "checksum", "dictionary": "dictionary",
               "context": "context", "schema_heuristic": "heuristic"}


def _kinds(detector_ids: list[str]) -> str:
    kinds = []
    for d in detector_ids:
        word = _KIND_WORDS.get(SPEC_BY_ID[d].kind, SPEC_BY_ID[d].kind) if d in SPEC_BY_ID else d
        if word not in kinds:
            kinds.append(word)
    return " + ".join(kinds) if kinds else "pattern"


def build_rules(conn: sqlite3.Connection, run_id: str, tables: list[str], sample_note: str = "") -> list[dict]:
    rules: list[dict] = []
    for table in tables:
        cols = conn.execute(
            "SELECT * FROM column_stats WHERE run_id = ? AND tbl = ? ORDER BY ord", (run_id, table)).fetchall()
        for col in cols:
            stats = conn.execute(
                "SELECT * FROM field_stats WHERE run_id = ? AND tbl = ? AND col = ?",
                (run_id, table, col["col"])).fetchall()
            stats = sorted(stats, key=lambda s: (-SEVERITY_ORDER[s["severity"]], -s["findings"], s["info_type"]))
            non_null, scanned = col["non_null"], col["scanned"]
            base = {"table": table, "column": col["col"], "col_type": col["data_type"]}
            any_span = False
            for s in stats:
                scope = "COLUMN" if s["full_matches"] >= 0.9 * s["findings"] else "SPAN"
                kinds = _kinds(json.loads(s["detector_ids"]))
                if scope == "COLUMN":
                    evidence = f"{s['findings']:,} of {non_null:,} non-null values match ({kinds})"
                else:
                    any_span = True
                    evidence = (f"{s['findings']:,} span(s) inside {s['records']:,} of {non_null:,} "
                                f"non-null values ({kinds})")
                if s["needs_review"]:
                    evidence += f" · {s['needs_review']:,} flagged for review"
                evidence += sample_note
                coarse = s["info_type"] == "LOCATION" and s["severity"] == "LOW"
                needs_review = bool(s["info_type"] == "UNKNOWN_REVIEW" or coarse or s["needs_review"])
                rules.append({
                    **base, "info_type": s["info_type"], "scope": scope, "severity": s["severity"],
                    "coarse": coarse, "findings": s["findings"], "records": s["records"], "evidence": evidence,
                    "sample_masked": json.loads(s["samples_json"])[:3], "certainty": s["certainty"],
                    "needs_review": needs_review,
                })
            if any_span:
                rules.append({
                    **base, "info_type": "FREE_TEXT", "scope": "FIELD", "severity": "NONE", "coarse": False,
                    "findings": 0, "records": 0,
                    "evidence": f"Mixed free text: {col['cells_with_spans']:,} of {non_null:,} non-null values contain "
                                f"sensitive spans; the rest of the text is non-sensitive" + sample_note,
                    "sample_masked": [], "certainty": "deterministic", "needs_review": False,
                })
            if not stats:
                rules.append({
                    **base, "info_type": "NON_SENSITIVE", "scope": "COLUMN", "severity": "NONE", "coarse": False,
                    "findings": 0, "records": 0,
                    "evidence": f"No findings in {non_null:,} non-null of {scanned:,} scanned values "
                                f"({col['data_type']})" + sample_note,
                    "sample_masked": [], "certainty": "deterministic", "needs_review": False,
                })
    return rules
