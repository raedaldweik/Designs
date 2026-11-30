"""Hardened XLSX / CSV ingestion.

An accepted upload is parsed once into its own SQLite file and afterwards flows
through the same adapter and pipeline as the seeded database. Content is
validated (not just the file name); formulas are never evaluated; macros,
external links, oversized and decompression-bomb-like files are rejected.
"""
from __future__ import annotations

import csv
import io
import os
import re
import secrets
import sqlite3
import tempfile
import zipfile
from datetime import date, datetime, time

from ..config import ALLOWED_EXTENSIONS, MAX_CELL_CHARS, get_config
from ..db import now_iso
from ..errors import ApiError
from .registry import SourceRecord, register_upload, source_summary

_OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_ZIP_MAGIC = b"PK\x03\x04"
_INT_RE = re.compile(r"^-?(?:0|[1-9]\d{0,8})$")          # ≤ 9 digits: longer digit strings stay TEXT (identifiers)
_FLOAT_RE = re.compile(r"^-?(?:0|[1-9]\d{0,14})\.\d{1,10}$")
_RESERVED = {"rowid", "oid", "_rowid_"}


def safe_display_name(filename: str) -> str:
    name = os.path.basename((filename or "").replace("\\", "/"))
    name = "".join(ch for ch in name if ch.isprintable() and ch not in '<>:"|?*')
    name = name.strip().strip(".")
    return name[:120] or "upload"


def _identifier(raw: str, fallback: str, taken: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", (raw or "").strip().lower()).strip("_")[:60]
    if not base:
        base = fallback
    if base[0].isdigit():
        base = "c_" + base
    if base in _RESERVED or base.startswith(("sqlite_", "_ds_", "_quarantine")):
        base = base + "_col"
    name, n = base, 2
    while name in taken:
        name = f"{base}_{n}"
        n += 1
    taken.add(name)
    return name


def _reject(status: int, code: str, message: str, extra: dict | None = None) -> ApiError:
    return ApiError(status, code, message, extra)


def _check_zip(data: bytes) -> None:
    cfg = get_config()
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise _reject(422, "CORRUPT_FILE", "The workbook is not a readable .xlsx archive.") from exc
    with zf:
        infos = zf.infolist()
        if len(infos) > cfg.max_zip_entries:
            raise _reject(422, "ZIP_LIMIT_EXCEEDED", "The workbook archive contains too many entries.")
        total = sum(i.file_size for i in infos)
        if total > cfg.max_zip_uncompressed_mb * 1024 * 1024:
            raise _reject(422, "ZIP_LIMIT_EXCEEDED", "The workbook expands beyond the allowed uncompressed size.")
        if total > max(1, len(data)) * cfg.max_zip_ratio and total > 5 * 1024 * 1024:
            raise _reject(422, "ZIP_LIMIT_EXCEEDED", "The workbook has a suspicious compression ratio.")
        names = {i.filename for i in infos}
        lowered = {n.lower() for n in names}
        if "[Content_Types].xml" not in names or "xl/workbook.xml" not in names:
            raise _reject(415, "UNSUPPORTED_FILE", "The file content is not an Excel .xlsx workbook.")
        if any(n.endswith("vbaproject.bin") for n in lowered):
            raise _reject(415, "MACROS_NOT_ALLOWED", "Macro-enabled workbooks are not accepted.")
        if any(n.startswith("xl/externallinks/") for n in lowered):
            raise _reject(422, "EXTERNAL_LINKS_NOT_ALLOWED", "Workbooks with external links are not accepted. Remove the links and retry.")
        try:
            content_types = zf.read("[Content_Types].xml")[:200_000].lower()
        except Exception as exc:  # noqa: BLE001
            raise _reject(422, "CORRUPT_FILE", "The workbook is not a readable .xlsx archive.") from exc
        if b"macroenabled" in content_types:
            raise _reject(415, "MACROS_NOT_ALLOWED", "Macro-enabled workbooks are not accepted.")


def _cell(value):
    """Normalise a parsed cell to None | int | float | str. Never evaluates anything."""
    if value is None:
        return None
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (int, float)):
        if isinstance(value, float) and value.is_integer() and abs(value) < 1e15:
            return int(value)
        return value
    if isinstance(value, datetime):
        return value.isoformat(sep=" ") if (value.hour or value.minute or value.second) else value.date().isoformat()
    if isinstance(value, (date, time)):
        return value.isoformat()
    text = value if isinstance(value, str) else (getattr(value, "text", None) or str(value))
    if len(text) > MAX_CELL_CHARS:
        raise _reject(422, "CELL_TOO_LARGE", f"A cell exceeds the {MAX_CELL_CHARS:,}-character limit.")
    text = text.replace("\x00", "")
    return text if text.strip() != "" else None


def _parse_xlsx(data: bytes, warnings: list[str]) -> list[tuple[str, list[list]]]:
    from openpyxl import load_workbook

    cfg = get_config()
    cfg.ensure_dirs()
    fd, tmp_path = tempfile.mkstemp(suffix=".xlsx", dir=str(cfg.tmp_dir))
    sheets: list[tuple[str, list[list]]] = []
    wb = None
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
        try:
            wb = load_workbook(tmp_path, read_only=True, data_only=False, keep_links=False)
        except ApiError:
            raise
        except Exception as exc:  # noqa: BLE001
            raise _reject(422, "PARSE_ERROR", "The workbook could not be parsed.") from exc
        formulas = 0
        for ws in wb.worksheets:
            rows: list[list] = []
            for raw in ws.iter_rows(values_only=True):
                if len(raw) > cfg.max_columns:
                    trimmed = list(raw)
                    while trimmed and trimmed[-1] is None:
                        trimmed.pop()
                    if len(trimmed) > cfg.max_columns:
                        raise _reject(422, "TOO_MANY_COLUMNS", f"A sheet exceeds the {cfg.max_columns}-column limit.")
                    raw = trimmed
                values = [_cell(v) for v in raw]
                while values and values[-1] is None:
                    values.pop()
                if not values:
                    continue
                formulas += sum(1 for v in values if isinstance(v, str) and v.startswith("="))
                rows.append(values)
                if len(rows) - 1 > cfg.max_rows:
                    raise _reject(422, "TOO_MANY_ROWS", f"A sheet exceeds the {cfg.max_rows:,}-row limit.")
            sheets.append((ws.title, rows))
        if formulas:
            warnings.append(f"{formulas} formula-like cell(s) were stored as literal text and were not evaluated.")
    finally:
        if wb is not None:
            try:
                wb.close()
            except Exception:  # noqa: BLE001
                pass
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
    return sheets


def _parse_csv(data: bytes, table_name: str, warnings: list[str]) -> list[tuple[str, list[list]]]:
    cfg = get_config()
    if b"\x00" in data:
        raise _reject(415, "UNSUPPORTED_FILE", "The file contains binary content and is not a text CSV.")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise _reject(422, "ENCODING_ERROR", "CSV files must be UTF-8 encoded.") from exc
    sample = text[:20_000]
    delimiter = ","
    try:
        delimiter = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
    except csv.Error:
        first_line = sample.splitlines()[0] if sample.splitlines() else ""
        counts = {d: first_line.count(d) for d in ",;\t|"}
        best = max(counts, key=counts.get)
        if counts[best] > 0:
            delimiter = best
    csv.field_size_limit(MAX_CELL_CHARS * 4)
    rows: list[list] = []
    formulas = 0
    try:
        for raw in csv.reader(io.StringIO(text, newline=""), delimiter=delimiter):
            if len(raw) > cfg.max_columns:
                raise _reject(422, "TOO_MANY_COLUMNS", f"The file exceeds the {cfg.max_columns}-column limit.")
            values = [_cell(v) for v in raw]
            while values and values[-1] is None:
                values.pop()
            if not values:
                continue
            formulas += sum(1 for v in values if isinstance(v, str) and v.startswith("="))
            rows.append(values)
            if len(rows) - 1 > cfg.max_rows:
                raise _reject(422, "TOO_MANY_ROWS", f"The file exceeds the {cfg.max_rows:,}-row limit.")
    except csv.Error as exc:
        raise _reject(422, "PARSE_ERROR", "The CSV could not be parsed.") from exc
    if formulas:
        warnings.append(f"{formulas} formula-like cell(s) were stored as literal text and were not evaluated.")
    return [(table_name, rows)]


def _infer_csv_value(v):
    if isinstance(v, str):
        s = v.strip()
        if _INT_RE.match(s):
            return int(s)
        if _FLOAT_RE.match(s):
            return float(s)
    return v


def _column_type(values: list) -> str:
    kinds = {type(v) for v in values if v is not None}
    if not kinds:
        return "TEXT"
    if kinds == {int}:
        return "INTEGER"
    if kinds <= {int, float}:
        return "REAL"
    return "TEXT"


def ingest_upload(filename: str, data: bytes, attested: bool) -> tuple[dict, list[str]]:
    """Validate + parse an upload and register it as a source. Returns (SourceSummary, warnings)."""
    cfg = get_config()
    display = safe_display_name(filename)
    if not attested:
        raise _reject(422, "ATTESTATION_REQUIRED",
                      "Confirm that the file contains synthetic data only before uploading.")
    ext = os.path.splitext(display)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        if ext in (".xlsm", ".xltm", ".xlsb"):
            raise _reject(415, "MACROS_NOT_ALLOWED", "Macro-enabled or binary workbooks are not accepted.")
        raise _reject(415, "UNSUPPORTED_FILE", "Only .xlsx and .csv files are supported.",
                      {"allowed_extensions": ALLOWED_EXTENSIONS})
    if len(data) == 0:
        raise _reject(422, "EMPTY_FILE", "The file is empty.")
    if len(data) > cfg.max_upload_mb * 1024 * 1024:
        raise _reject(413, "FILE_TOO_LARGE", f"The file exceeds the {cfg.max_upload_mb} MB limit.",
                      {"max_upload_mb": cfg.max_upload_mb})

    warnings: list[str] = []
    stem = os.path.splitext(display)[0]
    if ext == ".xlsx":
        if data[:8] == _OLE_MAGIC:
            raise _reject(415, "UNSUPPORTED_FILE", "Encrypted or legacy binary workbooks are not accepted.")
        if data[:4] != _ZIP_MAGIC:
            raise _reject(415, "UNSUPPORTED_FILE", "The file content is not an Excel .xlsx workbook.")
        _check_zip(data)
        sheets = _parse_xlsx(data, warnings)
        fmt = "xlsx"
    else:
        if data[:4] == _ZIP_MAGIC or data[:8] == _OLE_MAGIC:
            raise _reject(415, "UNSUPPORTED_FILE", "The file content is not a text CSV.")
        sheets = _parse_csv(data, stem, warnings)
        fmt = "csv"

    source_id = "upl_" + secrets.token_hex(4)
    tables_meta: dict = {}
    prepared: list[tuple[str, list[tuple[str, str]], list[tuple]]] = []
    taken_tables: set[str] = set()
    total_rows = 0
    for title, rows in sheets:
        if not rows:
            warnings.append(f"Sheet “{title[:60]}” is empty and was skipped.")
            continue
        header, body = rows[0], rows[1:]
        if not body:
            warnings.append(f"Sheet “{title[:60]}” has a header but no data rows and was skipped.")
            continue
        width = max(len(header), max(len(r) for r in body))
        if width > cfg.max_columns:
            raise _reject(422, "TOO_MANY_COLUMNS", f"A sheet exceeds the {cfg.max_columns}-column limit.")
        taken_cols: set[str] = set()
        col_names, col_display = [], {}
        seen_display: dict[str, int] = {}
        for i in range(width):
            raw = header[i] if i < len(header) else None
            raw_text = "" if raw is None else str(raw).strip()
            name = _identifier(raw_text, f"column_{i + 1}", taken_cols)
            shown = raw_text[:80] or f"Column {i + 1}"
            if shown in seen_display:
                seen_display[shown] += 1
                warnings.append(f"Duplicate header “{shown[:40]}” in sheet “{title[:40]}” was renamed.")
                shown = f"{shown} ({seen_display[shown]})"
            else:
                seen_display[shown] = 1
            col_names.append(name)
            col_display[name] = shown
        padded = [list(r) + [None] * (width - len(r)) for r in body]
        if fmt == "csv":
            columns = list(zip(*padded)) if padded else [[] for _ in range(width)]
            inferred = []
            for col in columns:
                candidate = [_infer_csv_value(v) for v in col]
                inferred.append(candidate if _column_type(candidate) != "TEXT" else list(col))
            padded = [list(r) for r in zip(*inferred)] if inferred else padded
        types = [_column_type([r[i] for r in padded]) for i in range(width)]
        for i, t in enumerate(types):
            if t == "TEXT":
                for r in padded:
                    if r[i] is not None and not isinstance(r[i], str):
                        r[i] = str(r[i])
        table = _identifier(title, "sheet", taken_tables)
        tables_meta[table] = {
            "display_name": str(title)[:80],
            "description": f"{'Sheet' if fmt == 'xlsx' else 'File'} “{str(title)[:60]}” · {width} columns",
            "columns": col_display,
        }
        prepared.append((table, list(zip(col_names, types)), [tuple(r) for r in padded]))
        total_rows += len(padded)

    if not prepared:
        raise _reject(422, "EMPTY_FILE", "The file contains no data rows.")

    cfg.ensure_dirs()
    db_path = cfg.uploads_dir / f"{source_id}.sqlite"
    conn = sqlite3.connect(str(db_path))
    try:
        for table, cols, rows in prepared:
            ddl = ", ".join(f'"{name}" {ctype}' for name, ctype in cols)
            conn.execute(f'CREATE TABLE "{table}" ({ddl})')
            conn.executemany(f'INSERT INTO "{table}" VALUES ({",".join("?" * len(cols))})', rows)
        conn.commit()
    except Exception:
        conn.close()
        try:
            db_path.unlink()
        except OSError:
            pass
        raise
    conn.close()

    record = SourceRecord(
        id=source_id, kind="upload", name=display,
        description=f"Uploaded synthetic {fmt.upper()} file ({total_rows:,} rows in {len(prepared)} "
                    f"{'sheet' if len(prepared) == 1 else 'sheets'}).",
        engine_label=f"{fmt.upper()} upload", path=db_path, created_at=now_iso(),
        file={"original_name": display, "size_bytes": len(data), "format": fmt, "sheets": len(prepared)},
        meta={"tables": tables_meta}, connector_id="file",
    )
    register_upload(record)
    return source_summary(record), warnings
