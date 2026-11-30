"""Source registry: the seeded demo database plus uploaded files and connector snapshots.

Every source — whatever connector it came through — is a local SQLite file read by the same adapter."""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from ..config import SEEDED_SOURCE_ID, SEEDED_SOURCE_NAME, get_config
from ..db import meta
from ..enums import CLASSIFICATIONS
from ..errors import ApiError, not_found
from .adapter import SqliteSource

SEEDED_META = {
    "tables": {
        "customer_profiles": {"description": "Subscriber master data: identity, contact, plan, spend, tenure and churn label."},
        "billing_transactions": {"description": "Monthly billing: amounts, payment method, reference and status."},
        "network_usage": {"description": "Usage records: data, voice, dropped calls, network type and coarse region."},
        "support_tickets": {"description": "Support cases with mixed free-text notes, resolution time and satisfaction."},
        "device_inventory": {"description": "Devices per subscriber: IMEI, IMSI, model, OS and activation date."},
    }
}


@dataclass
class SourceRecord:
    id: str
    kind: str
    name: str
    description: str
    engine_label: str
    path: Path
    created_at: str
    file: dict | None
    meta: dict
    connector_id: str = "file"
    classification: str | None = None

    def adapter(self) -> SqliteSource:
        return SqliteSource(self.path, self.meta)


def _seeded() -> SourceRecord:
    from ..settings_store import get_raw
    cfg = get_config()
    created = "1970-01-01T00:00:00.000Z"
    if cfg.source_db.exists():
        from datetime import datetime, timezone
        created = datetime.fromtimestamp(cfg.source_db.stat().st_mtime, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    return SourceRecord(
        id=SEEDED_SOURCE_ID, kind="sqlite_seeded", name=SEEDED_SOURCE_NAME,
        description="Seeded synthetic telecom database standing in for an on-premises source (simulated).",
        engine_label="SQLite (Demo)", path=cfg.source_db, created_at=created, file=None, meta=SEEDED_META,
        connector_id="sqlite_demo", classification=get_raw()["seeded_classification"],
    )


def _from_row(row) -> SourceRecord:
    return SourceRecord(
        id=row["id"], kind=row["kind"], name=row["name"], description=row["description"],
        engine_label=row["engine_label"], path=Path(row["path"]), created_at=row["created_at"],
        file=json.loads(row["file_json"]) if row["file_json"] else None,
        meta=json.loads(row["meta_json"]) if row["meta_json"] else {},
        connector_id=row["connector_id"] or "file",
        classification=row["classification"] if row["classification"] in CLASSIFICATIONS else None,
    )


def get_source(source_id: str) -> SourceRecord:
    if source_id == SEEDED_SOURCE_ID:
        return _seeded()
    with meta() as conn:
        row = conn.execute("SELECT * FROM sources WHERE id = ?", (source_id,)).fetchone()
    if not row:
        raise not_found("Source")
    return _from_row(row)


def list_sources() -> list[SourceRecord]:
    with meta() as conn:
        rows = conn.execute("SELECT * FROM sources ORDER BY created_at DESC").fetchall()
    return [_seeded(), *[_from_row(r) for r in rows]]


def register_upload(record: SourceRecord) -> None:
    with meta(write=True) as conn:
        conn.execute(
            "INSERT INTO sources (id, kind, name, description, engine_label, path, created_at, file_json, meta_json, "
            "connector_id, classification) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (record.id, record.kind, record.name, record.description, record.engine_label, str(record.path),
             record.created_at, json.dumps(record.file) if record.file else None, json.dumps(record.meta),
             record.connector_id, record.classification),
        )


def clean_name(name: str) -> str:
    text = " ".join("".join(ch for ch in str(name) if ch.isprintable()).split())[:120]
    if not text:
        raise ApiError(422, "VALIDATION_ERROR", "The dataset name cannot be empty.")
    return text


def update_source(source_id: str, name: str | None = None, classification: str | None = None,
                  set_classification: bool = False) -> SourceRecord:
    """Rename a dataset and/or record its owner-declared classification tier (C0–C4)."""
    from ..settings_store import set_values
    record = get_source(source_id)
    if set_classification and classification is not None and classification not in CLASSIFICATIONS:
        raise ApiError(422, "VALIDATION_ERROR", "classification must be one of C0, C1, C2, C3, C4.")
    if source_id == SEEDED_SOURCE_ID:
        if name is not None:
            raise ApiError(409, "SOURCE_READ_ONLY", "The built-in demo database cannot be renamed.")
        if set_classification:
            set_values({"seeded_classification": classification})
        return get_source(source_id)
    with meta(write=True) as conn:
        if name is not None:
            conn.execute("UPDATE sources SET name = ? WHERE id = ?", (clean_name(name), source_id))
        if set_classification:
            conn.execute("UPDATE sources SET classification = ? WHERE id = ?", (classification, source_id))
    return get_source(record.id)


def delete_source(source_id: str) -> SourceRecord:
    """Remove an uploaded / imported dataset and its local snapshot file."""
    if source_id == SEEDED_SOURCE_ID:
        raise ApiError(409, "SOURCE_READ_ONLY", "The built-in demo database cannot be deleted. Reset the demo to re-seed it.")
    record = get_source(source_id)
    with meta(write=True) as conn:
        busy = conn.execute(
            "SELECT COUNT(*) FROM runs WHERE source_id = ? AND state NOT IN ('PUBLISHED', 'FAILED', 'CANCELLED')",
            (source_id,)).fetchone()[0]
        if busy:
            raise ApiError(409, "SOURCE_IN_USE",
                           f"{busy} unfinished run(s) still use this dataset. Finish or cancel them first.",
                           {"runs": busy})
        conn.execute("DELETE FROM sources WHERE id = ?", (source_id,))
    uploads = get_config().uploads_dir.resolve()
    path = record.path.resolve()
    if uploads in path.parents:                      # only ever delete files this app created
        for suffix in ("", "-wal", "-shm", "-journal"):
            try:
                Path(str(path) + suffix).unlink()
            except OSError:
                pass
    return record


def table_summaries(record: SourceRecord) -> list[dict]:
    src = record.adapter()
    out = []
    for t in src.tables():
        out.append({
            "name": t, "display_name": src.table_display(t), "row_count": src.row_count(t),
            "column_count": len(src.columns(t)), "description": src.table_description(t),
        })
    return out


def source_summary(record: SourceRecord) -> dict:
    src = record.adapter()
    status = "connected"
    tables: list[dict] = []
    relationships: list[dict] = []
    if not src.exists():
        status = "missing"
    else:
        try:
            tables = table_summaries(record)
            relationships = src.relationships()
        except Exception:  # noqa: BLE001 - unreadable source is reported, not raised
            status = "error"
    return {
        "id": record.id, "kind": record.kind, "name": record.name, "description": record.description,
        "status": status, "engine_label": record.engine_label,
        "connector_id": record.connector_id, "classification": record.classification,
        "table_count": len(tables), "row_count": sum(t["row_count"] for t in tables),
        "created_at": record.created_at, "file": record.file, "tables": tables, "relationships": relationships,
    }
