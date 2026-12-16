"""Operational metadata database (runs, findings, policy, audit, events).

Kept strictly separate from the raw source, the staging area and the protected
destination. Never stores raw sensitive values or key material.
"""
from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from .config import get_config

SCHEMA = """
CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL,
    engine_label TEXT NOT NULL, path TEXT NOT NULL, created_at TEXT NOT NULL,
    file_json TEXT, meta_json TEXT,
    connector_id TEXT, classification TEXT
);
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY, short_id TEXT NOT NULL,
    source_id TEXT NOT NULL, source_name TEXT NOT NULL, source_kind TEXT NOT NULL, engine_label TEXT NOT NULL,
    tables_json TEXT NOT NULL,
    objective TEXT NOT NULL, custom_text TEXT,
    dest_type TEXT NOT NULL, dest_dataset TEXT NOT NULL,
    options_json TEXT NOT NULL,
    state TEXT NOT NULL, failed_stage TEXT, error_json TEXT,
    snapshot_hash TEXT NOT NULL DEFAULT '',
    policy_version INTEGER NOT NULL DEFAULT 0,
    attempt INTEGER NOT NULL DEFAULT 0,
    validation_status TEXT NOT NULL DEFAULT 'not_run',
    fault_injected INTEGER NOT NULL DEFAULT 0,
    provider_mode TEXT NOT NULL DEFAULT 'rules',
    auto_publish INTEGER NOT NULL DEFAULT 0,
    stats_json TEXT, transform_json TEXT, publish_json TEXT, rejected_json TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, started_at TEXT, finished_at TEXT,
    actor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS run_tables (
    run_id TEXT NOT NULL, name TEXT NOT NULL, display_name TEXT NOT NULL, ord INTEGER NOT NULL,
    row_count INTEGER NOT NULL, scanned_rows INTEGER NOT NULL DEFAULT 0, findings INTEGER NOT NULL DEFAULT 0,
    records_with_findings INTEGER NOT NULL DEFAULT 0, records_high_risk INTEGER NOT NULL DEFAULT 0,
    scan_status TEXT NOT NULL DEFAULT 'pending',
    transformed_rows INTEGER NOT NULL DEFAULT 0, transform_status TEXT NOT NULL DEFAULT 'pending',
    PRIMARY KEY (run_id, name)
);
CREATE TABLE IF NOT EXISTS findings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, tbl TEXT NOT NULL, col TEXT NOT NULL,
    row_id INTEGER NOT NULL, locator TEXT NOT NULL, info_type TEXT NOT NULL, severity TEXT NOT NULL,
    scope TEXT NOT NULL, span_start INTEGER NOT NULL, span_end INTEGER NOT NULL,
    masked_excerpt TEXT NOT NULL, excerpt_spans TEXT NOT NULL,
    detector_id TEXT NOT NULL, certainty TEXT NOT NULL, needs_review INTEGER NOT NULL DEFAULT 0, note TEXT
);
CREATE INDEX IF NOT EXISTS idx_findings_run ON findings(run_id, tbl, col, info_type);
CREATE INDEX IF NOT EXISTS idx_findings_type ON findings(run_id, info_type);
CREATE TABLE IF NOT EXISTS column_stats (
    run_id TEXT NOT NULL, tbl TEXT NOT NULL, col TEXT NOT NULL, ord INTEGER NOT NULL, data_type TEXT NOT NULL,
    scanned INTEGER NOT NULL, non_null INTEGER NOT NULL,
    cells_with_findings INTEGER NOT NULL DEFAULT 0, cells_with_spans INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (run_id, tbl, col)
);
CREATE TABLE IF NOT EXISTS field_stats (
    run_id TEXT NOT NULL, tbl TEXT NOT NULL, col TEXT NOT NULL, info_type TEXT NOT NULL, severity TEXT NOT NULL,
    findings INTEGER NOT NULL, records INTEGER NOT NULL, full_matches INTEGER NOT NULL,
    needs_review INTEGER NOT NULL, certainty TEXT NOT NULL, detector_ids TEXT NOT NULL, samples_json TEXT NOT NULL,
    PRIMARY KEY (run_id, tbl, col, info_type)
);
CREATE TABLE IF NOT EXISTS policy_rules (
    id TEXT PRIMARY KEY, run_id TEXT NOT NULL, ord INTEGER NOT NULL, tbl TEXT NOT NULL, col TEXT NOT NULL,
    info_type TEXT NOT NULL, scope TEXT NOT NULL, severity TEXT NOT NULL, coarse INTEGER NOT NULL DEFAULT 0,
    col_type TEXT NOT NULL, findings INTEGER NOT NULL, records INTEGER NOT NULL,
    evidence TEXT NOT NULL, sample_masked TEXT NOT NULL,
    recommended_action TEXT NOT NULL, action TEXT NOT NULL, explanation TEXT NOT NULL,
    provenance TEXT NOT NULL, certainty TEXT NOT NULL,
    needs_review INTEGER NOT NULL DEFAULT 0, review_status TEXT NOT NULL DEFAULT 'not_required', rationale TEXT
);
CREATE INDEX IF NOT EXISTS idx_rules_run ON policy_rules(run_id, ord);
CREATE TABLE IF NOT EXISTS policy_versions (
    run_id TEXT NOT NULL, version INTEGER NOT NULL, created_at TEXT NOT NULL, actor TEXT NOT NULL,
    digest TEXT NOT NULL, change_summary TEXT NOT NULL, PRIMARY KEY (run_id, version)
);
CREATE TABLE IF NOT EXISTS review_decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, rule_id TEXT NOT NULL, policy_version INTEGER NOT NULL,
    action TEXT NOT NULL, review_status TEXT NOT NULL, has_rationale INTEGER NOT NULL, actor TEXT NOT NULL, ts TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS approvals (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, policy_version INTEGER NOT NULL,
    policy_digest TEXT NOT NULL, snapshot_hash TEXT NOT NULL, objective TEXT NOT NULL, destination TEXT NOT NULL,
    reviewer TEXT NOT NULL, role TEXT NOT NULL, approved_at TEXT NOT NULL, note TEXT, valid INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS transformation_results (
    run_id TEXT NOT NULL, attempt INTEGER NOT NULL, tbl TEXT NOT NULL, rows_read INTEGER NOT NULL,
    rows_written INTEGER NOT NULL, rows_quarantined INTEGER NOT NULL, action_counts TEXT NOT NULL,
    rule_counts TEXT NOT NULL, unplanned INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (run_id, attempt, tbl)
);
CREATE TABLE IF NOT EXISTS validation_reports (
    run_id TEXT NOT NULL, attempt INTEGER NOT NULL, status TEXT NOT NULL, ran_at TEXT,
    residual_json TEXT NOT NULL, quarantine_json TEXT NOT NULL, limitations_json TEXT NOT NULL,
    fault_injected INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (run_id, attempt)
);
CREATE TABLE IF NOT EXISTS validation_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, attempt INTEGER NOT NULL, ord INTEGER NOT NULL,
    check_id TEXT NOT NULL, label TEXT NOT NULL, category TEXT NOT NULL, status TEXT NOT NULL,
    expected TEXT NOT NULL, actual TEXT NOT NULL, detail TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_checks_run ON validation_checks(run_id, attempt, ord);
CREATE TABLE IF NOT EXISTS publish_results (
    run_id TEXT PRIMARY KEY, published_at TEXT NOT NULL, rows INTEGER NOT NULL, tables INTEGER NOT NULL,
    verified INTEGER NOT NULL, transaction_id TEXT NOT NULL, tables_json TEXT NOT NULL,
    replays INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL,
    stage TEXT NOT NULL, ts TEXT NOT NULL, message TEXT NOT NULL, level TEXT NOT NULL,
    counts TEXT NOT NULL, tbl TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_seq ON events(run_id, seq);
CREATE TABLE IF NOT EXISTS audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, run_id TEXT, actor TEXT NOT NULL, role TEXT NOT NULL,
    type TEXT NOT NULL, label TEXT NOT NULL, status TEXT NOT NULL, policy_version INTEGER,
    message TEXT NOT NULL, counts TEXT NOT NULL,
    prev_hash TEXT, hash TEXT          -- hash chain over the entries in id order (audit.py)
);
CREATE INDEX IF NOT EXISTS idx_audit_run ON audit_events(run_id, id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS run_keys (
    run_id TEXT NOT NULL, attempt INTEGER NOT NULL, encryption_key_id TEXT NOT NULL, hmac_key_id TEXT NOT NULL,
    recorded_at TEXT NOT NULL, published_at TEXT, PRIMARY KEY (run_id, attempt)
);
CREATE TABLE IF NOT EXISTS reid_requests (
    id TEXT PRIMARY KEY, created_at TEXT NOT NULL, requested_by TEXT NOT NULL, purpose TEXT NOT NULL,
    label TEXT NOT NULL, run_id TEXT NOT NULL, hmac_key_id TEXT NOT NULL, tokens_json TEXT NOT NULL,
    count INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', decided_by TEXT, decided_at TEXT,
    decision_note TEXT, resolved_count INTEGER
);
CREATE INDEX IF NOT EXISTS idx_reid_created ON reid_requests(created_at, id);
"""

META_TABLES = (
    "sources", "runs", "run_tables", "findings", "column_stats", "field_stats", "policy_rules",
    "policy_versions", "review_decisions", "approvals", "transformation_results", "validation_reports",
    "validation_checks", "publish_results", "events", "audit_events", "settings",
    "run_keys", "reid_requests",
)

# Columns added after the first release: applied to metadata databases created by an older build.
_MIGRATIONS = (
    ("sources", "connector_id", "TEXT"),
    ("sources", "classification", "TEXT"),
    ("runs", "auto_publish", "INTEGER NOT NULL DEFAULT 0"),
    # change / refresh of a written copy (policy_service.revise, refresh.py)
    ("runs", "previous_publication_json", "TEXT"),   # the copy still in place while a published run is back in review
    ("runs", "refreshed_from", "TEXT"),              # run id this run refreshes
    ("runs", "refresh_json", "TEXT"),                # outcome of the refresh: drift, row deltas, status
    ("runs", "standing_json", "TEXT"),               # standing approval given on this written copy
    ("runs", "schedule_json", "TEXT"),               # refresh schedule of this written copy
    ("approvals", "standing_json", "TEXT"),          # set when the approval is a standing approval applied by a refresh
    # audit hash chain (audit.py); entries written before it existed are chained in open_meta
    ("audit_events", "prev_hash", "TEXT"),
    ("audit_events", "hash", "TEXT"),
)

_init_lock = threading.Lock()
_initialised: set[str] = set()


def now_iso() -> str:
    now = datetime.now(timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def open_meta(path: Path | None = None) -> sqlite3.Connection:
    path = path or get_config().meta_db
    key = str(path)
    conn = sqlite3.connect(key, timeout=60)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=60000")
    if key not in _initialised or not path.exists():
        with _init_lock:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            conn.executescript(SCHEMA)
            for table, column, ddl in _MIGRATIONS:
                if column not in {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}:
                    conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")
            conn.commit()
            _chain_audit_entries(conn)
            _initialised.add(key)
    return conn


def _chain_audit_entries(conn: sqlite3.Connection) -> None:
    """Audit entries written before the hash chain existed get their place in it, in id order
    (audit.chain_legacy_rows). Nothing to do on a database created by this build."""
    if conn.execute("SELECT 1 FROM audit_events WHERE hash IS NULL LIMIT 1").fetchone():
        from . import audit              # imported here: audit imports this module
        conn.execute("BEGIN IMMEDIATE")
        try:
            audit.chain_legacy_rows(conn)
            conn.commit()
        except BaseException:
            conn.rollback()
            raise


@contextmanager
def meta(write: bool = False):
    """Short-lived metadata connection; commits on success, rolls back on error.

    ``write=True`` takes the write lock up front (BEGIN IMMEDIATE) so read-then-write
    sequences such as state transitions are atomic."""
    conn = open_meta()
    try:
        if write:
            conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_meta() -> None:
    get_config().ensure_dirs()
    _initialised.discard(str(get_config().meta_db))
    with meta():
        pass


def wipe_meta() -> None:
    with meta(write=True) as conn:
        for table in META_TABLES:
            conn.execute(f"DELETE FROM {table}")
        conn.execute("DELETE FROM sqlite_sequence")
