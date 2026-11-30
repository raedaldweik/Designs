"""Read-only SQLite source adapter.

The built-in database and every uploaded file (which is ingested into its own
SQLite file) are read through this single adapter, so scanning, policy, transform,
validation, publish and export run on identical code paths.
"""
from __future__ import annotations

import hashlib
import sqlite3
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote

from ..errors import ApiError, not_found

INTERNAL_PREFIXES = ("sqlite_", "_ds_", "_quarantine")


def q(identifier: str) -> str:
    """Quote an allow-listed identifier."""
    if '"' in identifier or "\x00" in identifier:
        raise ValueError("Unsafe identifier")
    return '"' + identifier + '"'


def is_text_type(declared: str) -> bool:
    t = (declared or "").upper()
    return t == "" or "CHAR" in t or "CLOB" in t or "TEXT" in t


@dataclass(frozen=True)
class Column:
    name: str
    data_type: str
    nullable: bool
    primary_key: bool


def open_readonly(path: Path) -> sqlite3.Connection:
    uri = "file:" + quote(str(path)) + "?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=30)
    conn.execute("PRAGMA query_only=ON")
    return conn


class SqliteSource:
    def __init__(self, path: Path, meta: dict | None = None):
        self.path = Path(path)
        self.meta = meta or {}
        self._tables: list[str] | None = None
        self._columns: dict[str, list[Column]] = {}

    # ── structure ──
    def exists(self) -> bool:
        return self.path.exists()

    def connect(self) -> sqlite3.Connection:
        if not self.path.exists():
            raise ApiError(409, "SOURCE_MISSING", "The source database file is missing. Reset the workspace to restore it.")
        return open_readonly(self.path)

    def tables(self) -> list[str]:
        if self._tables is None:
            conn = self.connect()
            try:
                rows = conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table' ORDER BY rowid").fetchall()
            finally:
                conn.close()
            self._tables = [r[0] for r in rows if not r[0].startswith(INTERNAL_PREFIXES)]
        return self._tables

    def require_table(self, table: str) -> str:
        if table not in self.tables():
            raise not_found(f"Table '{table[:60]}'")
        return table

    def columns(self, table: str) -> list[Column]:
        self.require_table(table)
        if table not in self._columns:
            conn = self.connect()
            try:
                rows = conn.execute(f"PRAGMA table_info({q(table)})").fetchall()
            finally:
                conn.close()
            self._columns[table] = [
                Column(name=r[1], data_type=(r[2] or "TEXT").upper(), nullable=not r[3] and not r[5],
                       primary_key=bool(r[5])) for r in rows
            ]
        return self._columns[table]

    def foreign_keys(self, table: str) -> list[dict]:
        self.require_table(table)
        conn = self.connect()
        try:
            rows = conn.execute(f"PRAGMA foreign_key_list({q(table)})").fetchall()
        finally:
            conn.close()
        return [{"from_table": table, "from_column": r[3], "to_table": r[2], "to_column": r[4]} for r in rows]

    def relationships(self, tables: list[str] | None = None) -> list[dict]:
        names = tables if tables is not None else self.tables()
        out = []
        for t in self.tables():
            for fk in self.foreign_keys(t):
                if fk["from_table"] in names and fk["to_table"] in names:
                    out.append(fk)
        return out

    def row_count(self, table: str) -> int:
        self.require_table(table)
        conn = self.connect()
        try:
            return conn.execute(f"SELECT COUNT(*) FROM {q(table)}").fetchone()[0]
        finally:
            conn.close()

    # ── display metadata ──
    def table_display(self, table: str) -> str:
        return (self.meta.get("tables", {}).get(table, {}) or {}).get("display_name") or table

    def table_description(self, table: str) -> str:
        return (self.meta.get("tables", {}).get(table, {}) or {}).get("description") or ""

    def column_display(self, table: str, column: str) -> str:
        cols = (self.meta.get("tables", {}).get(table, {}) or {}).get("columns") or {}
        return cols.get(column) or column

    # ── data ──
    def iter_chunks(self, table: str, chunk_size: int, limit: int | None = None):
        """Yield lists of (rowid, row_tuple) in rowid order."""
        cols = ", ".join(q(c.name) for c in self.columns(table))
        conn = self.connect()
        try:
            sql = f"SELECT rowid, {cols} FROM {q(table)} ORDER BY rowid"
            params: tuple = ()
            if limit is not None:
                sql += " LIMIT ?"
                params = (int(limit),)
            cur = conn.execute(sql, params)
            while True:
                rows = cur.fetchmany(chunk_size)
                if not rows:
                    break
                yield [(r[0], r[1:]) for r in rows]
        finally:
            conn.close()

    def page(self, table: str, page: int, page_size: int, search: str = "", sort: str = "",
             order: str = "asc") -> tuple[list[tuple], int, int]:
        """→ (rows as (rowid, values…), filtered_count, total_count)."""
        columns = self.columns(table)
        cols = ", ".join(q(c.name) for c in columns)
        where, params = "", []
        if search:
            like = "%" + search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            where = " WHERE " + " OR ".join(f"CAST({q(c.name)} AS TEXT) LIKE ? ESCAPE '\\'" for c in columns)
            params = [like] * len(columns)
        order_sql = "rowid"
        if sort:
            if sort not in {c.name for c in columns}:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown sort column.")
            order_sql = f"{q(sort)} {'DESC' if order.lower() == 'desc' else 'ASC'}, rowid"
        conn = self.connect()
        try:
            total = conn.execute(f"SELECT COUNT(*) FROM {q(table)}").fetchone()[0]
            filtered = total if not where else conn.execute(
                f"SELECT COUNT(*) FROM {q(table)}{where}", params).fetchone()[0]
            rows = conn.execute(
                f"SELECT rowid, {cols} FROM {q(table)}{where} ORDER BY {order_sql} LIMIT ? OFFSET ?",
                [*params, page_size, (page - 1) * page_size]).fetchall()
        finally:
            conn.close()
        return rows, filtered, total

    def rows_by_ids(self, table: str, row_ids: list[int]) -> dict[int, tuple]:
        if not row_ids:
            return {}
        cols = ", ".join(q(c.name) for c in self.columns(table))
        conn = self.connect()
        try:
            marks = ",".join("?" * len(row_ids))
            rows = conn.execute(
                f"SELECT rowid, {cols} FROM {q(table)} WHERE rowid IN ({marks})", row_ids).fetchall()
        finally:
            conn.close()
        return {r[0]: r[1:] for r in rows}

    def snapshot_hash(self, tables: list[str]) -> str:
        """SHA-256 over schema + ordered rows of the selected tables (fixes the source snapshot)."""
        h = hashlib.sha256()
        conn = self.connect()
        try:
            for table in sorted(tables):
                self.require_table(table)
                h.update(b"\x00T" + table.encode())
                for c in self.columns(table):
                    h.update(f"\x00C{c.name}|{c.data_type}|{int(c.nullable)}|{int(c.primary_key)}".encode())
                cols = ", ".join(q(c.name) for c in self.columns(table))
                cur = conn.execute(f"SELECT rowid, {cols} FROM {q(table)} ORDER BY rowid")
                while True:
                    rows = cur.fetchmany(2000)
                    if not rows:
                        break
                    h.update(repr(rows).encode("utf-8", "surrogatepass"))
        finally:
            conn.close()
        return h.hexdigest()
