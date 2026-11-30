"""Connectors: where datasets come from and where protected tables go.

Every source connector lands a **snapshot** in a local SQLite file, so the agent
always reads one kind of table through one code path (the same one used for the
demo database and for uploaded files). Connection details are used for the import
only: credentials are never stored, logged, audited or returned.
"""
from __future__ import annotations

import datetime as _dt
import decimal
import importlib.util
import json
import os
import secrets
import sqlite3
import uuid

from . import audit
from .config import get_config
from .db import now_iso
from .enums import CLASSIFICATIONS
from .errors import ApiError, not_found
from .sources.registry import SourceRecord, clean_name, register_upload, source_summary
from .sources.upload import _identifier

MAX_TABLES = 40
CONNECT_TIMEOUT = 8          # seconds
DEMO_WARNING = "Demo build: import synthetic or test data only."

# How each connector was verified in this build (see backend/README.md → Connectors).
#   live       = exercised against a real system
#   tested     = automated tests only
#   unverified = implemented, never run against the real system
_VERIFIED = {
    "sqlite_demo": "live", "file": "live", "protected_sqlite": "live", "file_export": "live",
    "postgres": "live", "mysql": "unverified", "bigquery": "unverified", "oracle": "unverified",
    "sqlserver": "unverified",
}


def _field(name: str, label: str, type_: str = "text", required: bool = True, placeholder: str = "",
           secret: bool = False) -> dict:
    return {"name": name, "label": label, "type": type_, "required": required, "placeholder": placeholder,
            "secret": secret}


_SQL_FIELDS = [
    _field("host", "Host", placeholder="db.internal.example"),
    _field("port", "Port", "number", required=False),
    _field("database", "Database"),
    _field("user", "User"),
    _field("password", "Password", "password", required=False, secret=True),
]


def _has(module: str) -> bool:
    try:
        return importlib.util.find_spec(module) is not None
    except (ImportError, ValueError):
        return False


def _bigquery_credentials() -> bool:
    path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or ""
    return bool(path and os.path.isfile(path))


def catalog() -> list[dict]:
    cfg = get_config()
    pg, my = _has("psycopg"), _has("pymysql")
    bq_pkg, bq_cred = _has("google.cloud.bigquery"), _bigquery_credentials()
    out = [
        {"id": "sqlite_demo", "name": "SQLite · demo database", "category": "database", "roles": ["source"],
         "status": "connected" if cfg.source_db.exists() else "needs_setup",
         "status_detail": "Seeded synthetic telecom database with five linked tables. Read-only."
         if cfg.source_db.exists() else "The demo database file is missing. Reset the demo to re-seed it.",
         "on_prem": True, "description": "The built-in source table the agent reads from.", "fields": []},
        {"id": "file", "name": "Excel / CSV file", "category": "file", "roles": ["source"], "status": "ready",
         "status_detail": f"Upload .xlsx or .csv, up to {cfg.max_upload_mb} MB and {cfg.max_rows:,} rows.",
         "on_prem": True, "description": "A spreadsheet is parsed once into a local table and scanned in full.",
         "fields": []},
        {"id": "postgres", "name": "PostgreSQL", "category": "database", "roles": ["source"],
         "status": "ready" if pg else "needs_setup",
         "status_detail": ("Reads a snapshot of the tables you choose (read-only session). Credentials are used once and not stored."
                           if pg else "Driver missing on this machine: pip install \"psycopg[binary]\"."),
         "on_prem": True, "description": "Snapshot import over the network inside your perimeter, including primary and foreign keys.",
         "fields": [*_SQL_FIELDS[:1], _field("port", "Port", "number", False, "5432"), *_SQL_FIELDS[2:],
                    _field("schema", "Schema", required=False, placeholder="public")]},
        {"id": "mysql", "name": "MySQL / MariaDB", "category": "database", "roles": ["source"],
         "status": "ready" if my else "needs_setup",
         "status_detail": ("Reads a snapshot of the tables you choose. Credentials are used once and not stored. "
                           "Not yet verified against a live server in this build."
                           if my else "Driver missing on this machine: pip install pymysql."),
         "on_prem": True, "description": "Snapshot import, including primary and foreign keys.",
         "fields": [*_SQL_FIELDS[:1], _field("port", "Port", "number", False, "3306"), *_SQL_FIELDS[2:]]},
        {"id": "bigquery", "name": "Google BigQuery", "category": "warehouse", "roles": ["source", "destination"],
         "status": "ready" if (bq_pkg and bq_cred) else "needs_setup",
         "status_detail": ("Cloud service, so not part of a fully on-prem deployment. "
                           + ("Reading a table snapshot is implemented but unverified in this build; "
                              "writing protected tables to BigQuery is not implemented."
                              if (bq_pkg and bq_cred) else
                              "Needs " + " and ".join(
                                  ([] if bq_pkg else ["pip install google-cloud-bigquery"])
                                  + ([] if bq_cred else ["a service-account key in GOOGLE_APPLICATION_CREDENTIALS"]))
                              + ". Nothing is sent to BigQuery.")),
         "on_prem": False, "description": "Optional cloud warehouse. Only ever for data that is allowed to leave the network.",
         "fields": [_field("project", "Project ID"), _field("dataset", "Dataset")]},
        {"id": "oracle", "name": "Oracle Database", "category": "database", "roles": ["source"], "status": "planned",
         "status_detail": "On the roadmap. Not implemented in this build.", "on_prem": True,
         "description": "Snapshot import through the same generic SQL importer.", "fields": []},
        {"id": "sqlserver", "name": "Microsoft SQL Server", "category": "database", "roles": ["source"],
         "status": "planned", "status_detail": "On the roadmap. Not implemented in this build.", "on_prem": True,
         "description": "Snapshot import through the same generic SQL importer.", "fields": []},
        {"id": "protected_sqlite", "name": "Protected SQLite database", "category": "database",
         "roles": ["destination"], "status": "connected",
         "status_detail": f"{cfg.protected_db.name}: a separate database, written in one transaction after validation.",
         "on_prem": True, "description": "The destination table the agent writes to.", "fields": []},
        {"id": "file_export", "name": "Protected file export", "category": "file", "roles": ["destination"],
         "status": "connected", "status_detail": "Formula-safe .xlsx or .csv generated from the published table.",
         "on_prem": True, "description": "Download the protected table as a file.", "fields": []},
    ]
    for c in out:
        c["verified"] = _VERIFIED.get(c["id"], "unverified")
    return out


def get_connector(connector_id: str) -> dict:
    for c in catalog():
        if c["id"] == connector_id:
            return c
    raise not_found("Connector")


# ───────────────────────── parameters ─────────────────────────

def _params(connector: dict, raw: dict | None) -> dict:
    """Validated connection parameters. Unknown keys are ignored; nothing here is ever stored."""
    raw = raw if isinstance(raw, dict) else {}
    out: dict = {}
    for f in connector["fields"]:
        value = raw.get(f["name"])
        if value is None or (isinstance(value, str) and not value.strip() and f["type"] != "password"):
            if f["required"]:
                raise ApiError(422, "VALIDATION_ERROR", f"{f['label']} is required.", {"field": f["name"]})
            continue
        if f["type"] == "number":
            try:
                number = int(value)
            except (TypeError, ValueError):
                raise ApiError(422, "VALIDATION_ERROR", f"{f['label']} must be a number.", {"field": f["name"]}) from None
            if not 1 <= number <= 65535:
                raise ApiError(422, "VALIDATION_ERROR", f"{f['label']} must be between 1 and 65535.", {"field": f["name"]})
            out[f["name"]] = number
            continue
        text = str(value) if f["type"] == "password" else str(value).strip()
        if len(text) > (1024 if f["type"] == "password" else 255) or "\x00" in text:
            raise ApiError(422, "VALIDATION_ERROR", f"{f['label']} is too long.", {"field": f["name"]})
        if f["name"] == "host" and any(ch.isspace() or ch in "/?#@" for ch in text):
            raise ApiError(422, "VALIDATION_ERROR", "Host must be a host name or IP address.", {"field": "host"})
        out[f["name"]] = text
    return out


def _safe_message(exc: BaseException, params: dict) -> str:
    """Driver error text for the person who typed the connection details — never the password."""
    text = " ".join(str(exc).split())[:300] or type(exc).__name__
    secret = params.get("password")
    if secret:
        text = text.replace(str(secret), "•••")
    return text


def _require_importer(connector: dict) -> None:
    if connector["id"] not in _IMPORTERS:
        if connector["status"] == "planned":
            raise ApiError(409, "CONNECTOR_NOT_READY", f"{connector['name']} is planned and not implemented in this build.")
        raise ApiError(409, "CONNECTOR_NOT_IMPORTABLE",
                       f"{connector['name']} has nothing to import here"
                       + (": use the file upload instead." if connector["id"] == "file" else "."))
    if connector["status"] != "ready":
        raise ApiError(409, "CONNECTOR_NOT_READY", f"{connector['name']} is not ready: {connector['status_detail']}")


# ───────────────────────── generic SQL snapshot importer ─────────────────────────

_INT_TYPES = {"smallint", "integer", "bigint", "int", "tinyint", "mediumint", "smallserial", "serial", "bigserial",
              "int2", "int4", "int8", "year"}
_REAL_TYPES = {"numeric", "decimal", "real", "double precision", "double", "float", "money", "float4", "float8"}
_BOOL_TYPES = {"boolean", "bool", "bit"}
_BINARY_TYPES = {"bytea", "blob", "tinyblob", "mediumblob", "longblob", "binary", "varbinary"}


def _local_type(remote: str) -> str | None:
    t = (remote or "").strip().lower()
    if t in _BINARY_TYPES:
        return None                       # binary columns are not copied
    if t in _INT_TYPES or t in _BOOL_TYPES:
        return "INTEGER"
    if t in _REAL_TYPES:
        return "REAL"
    return "TEXT"


def _convert(value, local_type: str):
    if value is None:
        return None
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, int):
        return value if -(2 ** 63) <= value < 2 ** 63 else str(value)
    if isinstance(value, float):
        return value
    if isinstance(value, decimal.Decimal):
        return float(value) if local_type == "REAL" else str(value)
    if isinstance(value, (_dt.datetime, _dt.date, _dt.time)):
        return value.isoformat(sep=" ") if isinstance(value, _dt.datetime) else value.isoformat()
    if isinstance(value, _dt.timedelta):
        return str(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        if local_type == "INTEGER":        # MySQL BIT
            return int.from_bytes(bytes(value), "big")
        return None
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, default=str)
    return str(value)


class _Postgres:
    label = "PostgreSQL"

    def connect(self, p: dict):
        import psycopg
        conn = psycopg.connect(host=p["host"], port=p.get("port", 5432), dbname=p["database"], user=p["user"],
                               password=p.get("password") or None, connect_timeout=CONNECT_TIMEOUT,
                               autocommit=True, application_name="data-shield-snapshot",
                               options="-c default_transaction_read_only=on -c statement_timeout=120000")
        return conn

    def namespace(self, p: dict) -> str:
        return p.get("schema") or "public"

    def quote(self, ident: str) -> str:
        return '"' + ident.replace('"', '""') + '"'

    fk_sql = (
        "SELECT tc.constraint_name, kcu.table_name, kcu.column_name, ccu.table_name, ccu.column_name "
        "FROM information_schema.table_constraints tc "
        "JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name "
        " AND kcu.constraint_schema = tc.constraint_schema "
        "JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name "
        " AND ccu.constraint_schema = tc.constraint_schema "
        "WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = %s AND ccu.table_schema = %s"
    )


class _MySql:
    label = "MySQL"

    def connect(self, p: dict):
        import pymysql
        return pymysql.connect(host=p["host"], port=p.get("port", 3306), database=p["database"], user=p["user"],
                               password=p.get("password") or "", connect_timeout=CONNECT_TIMEOUT, read_timeout=120,
                               autocommit=True, charset="utf8mb4")

    def namespace(self, p: dict) -> str:
        return p["database"]

    def quote(self, ident: str) -> str:
        return "`" + ident.replace("`", "``") + "`"

    fk_sql = (
        "SELECT constraint_name, table_name, column_name, referenced_table_name, referenced_column_name "
        "FROM information_schema.key_column_usage "
        "WHERE table_schema = %s AND referenced_table_schema = %s AND referenced_table_name IS NOT NULL"
    )


_TABLES_SQL = ("SELECT table_name FROM information_schema.tables WHERE table_schema = %s "
               "AND table_type = 'BASE TABLE' ORDER BY table_name")
_COLUMNS_SQL = ("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = %s "
                "AND table_name = %s ORDER BY ordinal_position")
_PK_SQL = (
    "SELECT kcu.column_name FROM information_schema.table_constraints tc "
    "JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name "
    " AND kcu.table_schema = tc.table_schema AND kcu.table_name = tc.table_name "
    "WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = %s AND tc.table_name = %s "
    "ORDER BY kcu.ordinal_position"
)


def _sql_tables(dialect, cur, namespace: str) -> list[str]:
    cur.execute(_TABLES_SQL, (namespace,))
    return [str(r[0]) for r in cur.fetchall()]


def _sql_test(dialect, params: dict) -> dict:
    conn = dialect.connect(params)
    try:
        cur = conn.cursor()
        namespace = dialect.namespace(params)
        names = _sql_tables(dialect, cur, namespace)
        tables = []
        for name in names[:MAX_TABLES]:
            count = None
            try:
                cur.execute(f"SELECT COUNT(*) FROM {dialect.quote(namespace)}.{dialect.quote(name)}")
                count = int(cur.fetchone()[0])
            except Exception:  # noqa: BLE001 - no privilege / timeout on one table: report it without a count
                count = None
            tables.append({"name": name, "row_count": count})
    finally:
        conn.close()
    message = (f"Connected. {len(names)} table(s) found in {namespace}." if names
               else f"Connected, but no tables were found in {namespace}.")
    if len(names) > MAX_TABLES:
        message += f" Showing the first {MAX_TABLES}."
    return {"ok": True, "message": message, "tables": tables}


def _sql_snapshot(dialect, params: dict, wanted: list[str] | None, db_path, warnings: list[str]) -> tuple[dict, int]:
    """Copy the chosen tables into a new local SQLite file. → (tables_meta, total_rows)."""
    cfg = get_config()
    conn = dialect.connect(params)
    local = sqlite3.connect(str(db_path))
    try:
        cur = conn.cursor()
        namespace = dialect.namespace(params)
        available = _sql_tables(dialect, cur, namespace)
        if wanted:
            unknown = [t for t in wanted if t not in available]
            if unknown:
                raise ApiError(422, "VALIDATION_ERROR", "One or more selected tables do not exist in the database.",
                               {"unknown_tables": [str(t)[:60] for t in unknown]})
            chosen = [t for t in available if t in set(wanted)]
        else:
            chosen = available
        if not chosen:
            raise ApiError(422, "EMPTY_SOURCE", f"No tables were found in {namespace}.")
        if len(chosen) > MAX_TABLES:
            warnings.append(f"{len(chosen)} tables found; only the first {MAX_TABLES} were imported.")
            chosen = chosen[:MAX_TABLES]

        taken_tables: set[str] = set()
        local_name = {t: _identifier(t, "table", taken_tables) for t in chosen}
        columns: dict[str, list[tuple[str, str, str]]] = {}     # remote table → [(remote col, local col, local type)]
        pks: dict[str, list[str]] = {}
        for t in chosen:
            cur.execute(_COLUMNS_SQL, (namespace, t))
            taken_cols: set[str] = set()
            cols = []
            for name, data_type in cur.fetchall():
                local_type = _local_type(str(data_type))
                if local_type is None:
                    warnings.append(f"{t}.{name}: binary column was not imported.")
                    continue
                cols.append((str(name), _identifier(str(name), f"column_{len(cols) + 1}", taken_cols), local_type))
            if not cols:
                raise ApiError(422, "EMPTY_SOURCE", f"Table {t[:60]} has no importable columns.")
            if len(cols) > cfg.max_columns:
                raise ApiError(422, "TOO_MANY_COLUMNS", f"Table {t[:60]} exceeds the {cfg.max_columns}-column limit.")
            columns[t] = cols
            cur.execute(_PK_SQL, (namespace, t))
            by_remote = {c[0]: c[1] for c in cols}
            pk = [by_remote[str(r[0])] for r in cur.fetchall() if str(r[0]) in by_remote]
            pks[t] = pk

        # single-column foreign keys between imported tables become real relationships (= join keys)
        fks: dict[str, list[tuple[str, str, str]]] = {t: [] for t in chosen}
        try:
            cur.execute(dialect.fk_sql, (namespace, namespace))
            grouped: dict[str, list[tuple]] = {}
            for name, ft, fc, tt, tc in cur.fetchall():
                grouped.setdefault(f"{ft}|{name}", []).append((str(ft), str(fc), str(tt), str(tc)))
            for rows in grouped.values():
                if len(rows) != 1:
                    continue                                   # composite keys are not modelled
                ft, fc, tt, tc = rows[0]
                if ft in columns and tt in columns:
                    lf = {c[0]: c[1] for c in columns[ft]}.get(fc)
                    lt = {c[0]: c[1] for c in columns[tt]}.get(tc)
                    if lf and lt:
                        fks[ft].append((lf, local_name[tt], lt))
        except ApiError:
            raise
        except Exception:  # noqa: BLE001 - relationships are optional metadata
            warnings.append("Foreign keys could not be read; tables were imported without relationships.")

        tables_meta: dict = {}
        total = 0
        for t in chosen:
            cols = columns[t]
            ddl = [f'"{lc}" {lt}' for _rc, lc, lt in cols]
            if pks[t]:
                ddl.append("PRIMARY KEY (" + ", ".join(f'"{c}"' for c in pks[t]) + ")")
            for lf, ref_table, ref_col in fks[t]:
                ddl.append(f'FOREIGN KEY ("{lf}") REFERENCES "{ref_table}"("{ref_col}")')
            local.execute(f'CREATE TABLE "{local_name[t]}" ({", ".join(ddl)})')
            select = ", ".join(dialect.quote(rc) for rc, _lc, _lt in cols)
            cur.execute(f"SELECT {select} FROM {dialect.quote(namespace)}.{dialect.quote(t)} LIMIT {cfg.max_rows + 1}")
            insert = f'INSERT INTO "{local_name[t]}" VALUES ({",".join("?" * len(cols))})'
            copied = 0
            truncated = False
            while True:
                batch = cur.fetchmany(1000)
                if not batch:
                    break
                if copied + len(batch) > cfg.max_rows:
                    batch = batch[:cfg.max_rows - copied]
                    truncated = True
                local.executemany(insert, [tuple(_convert(v, cols[i][2]) for i, v in enumerate(row)) for row in batch])
                copied += len(batch)
                if truncated:
                    break
            if truncated:
                while cur.fetchmany(5000):                     # drain the cursor
                    pass
                warnings.append(f"{t}: more than {cfg.max_rows:,} rows; only the first {cfg.max_rows:,} were imported.")
            total += copied
            tables_meta[local_name[t]] = {
                "display_name": t[:80],
                "description": f"{dialect.label} table {namespace}.{t}"[:160] + f" · {len(cols)} columns",
                "columns": {lc: rc[:80] for rc, lc, _lt in cols},
            }
        local.commit()
    finally:
        local.close()
        conn.close()
    return tables_meta, total


# ───────────────────────── BigQuery (cloud, optional, unverified) ─────────────────────────

def _bq_local_type(field_type: str) -> str | None:
    t = (field_type or "").upper()
    if t in ("INTEGER", "INT64", "BOOLEAN", "BOOL"):
        return "INTEGER"
    if t in ("FLOAT", "FLOAT64", "NUMERIC", "BIGNUMERIC"):
        return "REAL"
    if t in ("BYTES",):
        return None
    return "TEXT"


class _BigQuery:
    label = "BigQuery"

    def test(self, params: dict) -> dict:
        from google.cloud import bigquery
        client = bigquery.Client(project=params["project"])
        tables = [{"name": t.table_id, "row_count": None}
                  for t in client.list_tables(f"{params['project']}.{params['dataset']}", max_results=MAX_TABLES)]
        return {"ok": True, "message": f"Connected. {len(tables)} table(s) found in {params['dataset']}.", "tables": tables}

    def snapshot(self, params: dict, wanted: list[str] | None, db_path, warnings: list[str]) -> tuple[dict, int]:
        from google.cloud import bigquery
        cfg = get_config()
        client = bigquery.Client(project=params["project"])
        dataset = f"{params['project']}.{params['dataset']}"
        available = [t.table_id for t in client.list_tables(dataset, max_results=MAX_TABLES)]
        chosen = [t for t in available if (not wanted or t in set(wanted))]
        if wanted and len(chosen) != len(set(wanted)):
            raise ApiError(422, "VALIDATION_ERROR", "One or more selected tables do not exist in the dataset.")
        if not chosen:
            raise ApiError(422, "EMPTY_SOURCE", "No tables were found in the dataset.")
        local = sqlite3.connect(str(db_path))
        tables_meta, total, taken = {}, 0, set()
        try:
            for t in chosen:
                table = client.get_table(f"{dataset}.{t}")
                taken_cols: set[str] = set()
                cols = [(f.name, _identifier(f.name, f"column_{i + 1}", taken_cols), _bq_local_type(f.field_type))
                        for i, f in enumerate(table.schema)]
                cols = [c for c in cols if c[2] is not None]
                if not cols:
                    continue
                name = _identifier(t, "table", taken)
                local.execute(f'CREATE TABLE "{name}" ({", ".join(f"""\"{lc}\" {lt}""" for _rc, lc, lt in cols)})')
                rows = client.list_rows(table, selected_fields=[f for f in table.schema if f.name in {c[0] for c in cols}],
                                        max_results=cfg.max_rows)
                batch = [tuple(_convert(row[rc], lt) for rc, _lc, lt in cols) for row in rows]
                local.executemany(f'INSERT INTO "{name}" VALUES ({",".join("?" * len(cols))})', batch)
                if table.num_rows and table.num_rows > cfg.max_rows:
                    warnings.append(f"{t}: more than {cfg.max_rows:,} rows; only the first {cfg.max_rows:,} were imported.")
                total += len(batch)
                tables_meta[name] = {"display_name": t[:80], "description": f"BigQuery table {params['dataset']}.{t}"[:160],
                                     "columns": {lc: rc[:80] for rc, lc, _lt in cols}}
            local.commit()
        finally:
            local.close()
        if not tables_meta:
            raise ApiError(422, "EMPTY_SOURCE", "No importable tables were found in the dataset.")
        return tables_meta, total


_IMPORTERS = {"postgres": _Postgres(), "mysql": _MySql(), "bigquery": _BigQuery()}


# ───────────────────────── public API ─────────────────────────

def test_connector(connector_id: str, raw_params: dict | None) -> dict:
    """Try the connection and list the tables. A failed connection is a normal answer (ok: false)."""
    connector = get_connector(connector_id)
    _require_importer(connector)
    params = _params(connector, raw_params)
    importer = _IMPORTERS[connector_id]
    try:
        result = importer.test(params) if hasattr(importer, "test") else _sql_test(importer, params)
    except ApiError:
        raise
    except Exception as exc:  # noqa: BLE001 - driver errors are reported to the caller, never logged
        audit.log_now("connector.tested", status="failed",
                      message=f"{connector['name']} connection test failed ({type(exc).__name__}).")
        return {"ok": False, "message": f"Could not connect: {_safe_message(exc, params)}", "tables": []}
    audit.log_now("connector.tested", status="ok",
                  message=f"{connector['name']} connection test succeeded: {len(result['tables'])} table(s) visible.",
                  counts={"tables": len(result["tables"])})
    return result


def import_snapshot(connector_id: str, raw_params: dict | None, tables: list[str] | None, name: str | None,
                    classification: str | None) -> tuple[dict, list[str]]:
    """Copy a snapshot into a local SQLite file and register it as a dataset. → (SourceSummary, warnings)."""
    connector = get_connector(connector_id)
    _require_importer(connector)
    params = _params(connector, raw_params)
    if classification is not None and classification not in CLASSIFICATIONS:
        raise ApiError(422, "VALIDATION_ERROR", "classification must be one of C0, C1, C2, C3, C4.")
    if tables is not None:
        tables = [str(t) for t in tables][:MAX_TABLES * 4]
    cfg = get_config()
    cfg.ensure_dirs()
    source_id = "imp_" + secrets.token_hex(4)
    db_path = cfg.uploads_dir / f"{source_id}.sqlite"
    warnings: list[str] = [DEMO_WARNING]
    importer = _IMPORTERS[connector_id]
    try:
        if hasattr(importer, "snapshot"):
            tables_meta, total = importer.snapshot(params, tables, db_path, warnings)
        else:
            tables_meta, total = _sql_snapshot(importer, params, tables, db_path, warnings)
    except Exception as exc:  # noqa: BLE001
        for suffix in ("", "-wal", "-shm", "-journal"):
            try:
                os.unlink(str(db_path) + suffix)
            except OSError:
                pass
        code = exc.code if isinstance(exc, ApiError) else type(exc).__name__
        audit.log_now("connector.rejected", status="failed",
                      message=f"{connector['name']} import failed ({code}). Nothing was imported.")
        if isinstance(exc, ApiError):
            raise
        raise ApiError(422, "CONNECTOR_IMPORT_FAILED",
                       f"The import failed: {_safe_message(exc, params)}") from None
    origin = str(params.get("database") or params.get("dataset") or connector["name"])
    record = SourceRecord(
        id=source_id, kind="upload", name=clean_name(name) if name and str(name).strip() else f"{origin} · {connector['name']}"[:120],
        description=f"Snapshot of {len(tables_meta)} table(s) ({total:,} rows) imported from {connector['name']}. "
                    "Connection details were not stored.",
        engine_label=f"{connector['name']} snapshot", path=db_path, created_at=now_iso(), file=None,
        meta={"tables": tables_meta, "origin": {"connector": connector_id}},
        connector_id=connector_id, classification=classification,
    )
    register_upload(record)
    audit.log_now("connector.imported", status="ok",
                  message=f"{connector['name']} snapshot imported as “{record.name}”: {len(tables_meta)} table(s), "
                          f"{total:,} row(s). Credentials were used for the import only and were not stored.",
                  counts={"tables": len(tables_meta), "rows": total, "warnings": len(warnings) - 1})
    return source_summary(record), warnings
