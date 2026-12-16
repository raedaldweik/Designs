"""Re-identification risk of a protected copy: could the columns left readable single a row out?

Protection is decided column by column. This measures what the columns that stayed readable do
together, on the published protected tables only (never the source, never a key):

* **quasi-identifiers** of a table: the columns whose stored values can still be read, kept as-is
  or only partly masked (a birth date masked to its year is one). Not counted: keyed-hash
  pseudonyms, encrypted values, removed values, values masked until no character is left to read,
  the table's own record key and free text.
* rows are grouped by their combination of those columns. **k** is the size of the smallest group
  (k-anonymity), **unique** rows are alone in their group, **below 5** are in a group of 1 to 4.
* the same again with fine-grained numbers and dates generalised into bands (``banded``), to show
  what coarser values would buy, and with one column left out at a time (``drivers``), to show
  which columns do the splitting.

Informational only. It is not one of the validation checks, it blocks nothing, and a good figure
here is no statement that the copy cannot be traced back to people: see ``LIMITS``.
"""
from __future__ import annotations

import copy
import json
import math
import sqlite3
import threading

from .config import get_config
from .db import meta, now_iso
from .destinations import _manifest, dest_table, owns_destination
from .policy_service import load_rules
from .sources.adapter import open_readonly, q
from .sources.registry import get_source
from .state import load_run, run_tables

SMALL_GROUP = 5            # "below_5": rows in a group smaller than this
FINE_GRAINED = 10          # a number or date column with more distinct values than this is banded
TARGET_BANDS = 10          # bands cover the observed range in about this many steps
MAX_DRIVER_COLUMNS = 8     # leave-one-out is computed for at most this many columns per table
_CHUNK = 40                # columns per statistics query

METHOD_NOTE = (
    "k-anonymity and uniqueness over the columns kept readable in the published protected tables (kept as-is or "
    "only partly masked). Rows are grouped by their combination of those columns: k is the size of the smallest "
    "group, unique rows are alone in theirs. Hashed, encrypted and removed values, fully masked values, record "
    "keys and free text are not counted. The banded figures repeat the count with fine-grained numbers and dates "
    "put into bands. Informational: not a validation check, and it does not block publishing.")

LIMITS = [
    "This is one measure of one risk: being singled out by someone who already knows these facts about a person. "
    "Other routes to a person are not measured.",
    "Rows of one person stay linked across tables by the pseudonymous key. The pattern of those rows together can "
    "be more identifying than any single row; only single rows are counted here.",
    "A fully masked value still shows how long the original was, and free text can hold details no detector "
    "found. Neither is counted.",
    "The count is over this copy only. A group of k rows here can be narrowed further with data from elsewhere.",
]

# last word of a column name -> unit shown with its band width
_UNITS = {"qar": "QAR", "usd": "USD", "eur": "EUR", "gb": "GB", "mb": "MB", "months": "months", "years": "years",
          "days": "days", "hours": "hours", "minutes": "minutes", "seconds": "seconds"}

_NUMBER = "typeof({c}) IN ('integer', 'real')"
_TEXT = "typeof({c}) = 'text'"
_YEAR_KEPT = "({c} GLOB '[12][0-9][0-9][0-9][^0-9A-Za-z]*' AND substr({c}, 5) NOT GLOB '*[0-9A-Za-z]*')"     # 1972-**-**
# What every column is asked first: enough to tell tokens and removed values from readable ones.
_BASIC = (
    ("non_null", "COUNT({c})"),
    ("psn", "SUM(substr({c}, 1, 7) = 'psn:v1:')"),
    ("enc", "SUM(substr({c}, 1, 6) = 'enc:v1')"),
    ("redacted", "SUM({c} = '[REDACTED]')"),
    ("stars", f"SUM({_TEXT} AND instr({{c}}, '*') > 0)"),
)
# Asked only of the columns that may count: how many different values, and what they look like.
_DISTINCT = (("distinct", "COUNT(DISTINCT {c})"),)
_KEPT = _DISTINCT + (
    ("numeric", f"SUM({_NUMBER})"),
    ("integers", "SUM(typeof({c}) = 'integer')"),
    ("lo", f"MIN(CASE WHEN {_NUMBER} THEN {{c}} END)"),
    ("hi", f"MAX(CASE WHEN {_NUMBER} THEN {{c}} END)"),
    ("dates", f"SUM({_TEXT} AND {{c}} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*')"),      # ISO date / timestamp
    ("codes", f"SUM({_TEXT} AND {{c}} GLOB '*[0-9]*' AND {{c}} NOT GLOB '* *')"),                   # no space, a digit
)
_MASKED = _DISTINCT + (("year_kept", f"SUM({_TEXT} AND {_YEAR_KEPT})"),)

_NOT_COUNTED = {
    "hashed": "keyed-hash pseudonym",
    "encrypted": "encrypted",
    "removed": "value removed",
    "empty": "no values",
    "free_text": "free text; not compared value by value",
    "primary_key": "record key of this table",
    "row_identifier": "every value is a different code: treated as the record key of this table",
}

# Results for the current publication of a run. The key holds everything the result depends on,
# including the protected file's modification time, so a new publish or a reset is never served stale.
_cache: dict[tuple, dict] = {}
_cache_lock = threading.Lock()
_CACHE_SIZE = 16


def _unavailable(reason: str, run_id: str, dataset: str | None = None) -> dict:
    return {"available": False, "reason": reason, "run_id": run_id, "dataset": dataset, "generated_at": now_iso(),
            "method_note": METHOD_NOTE, "limits": LIMITS, "small_group": SMALL_GROUP, "subject_table": None,
            "tables": [], "headline": None, "statement": None}


def _pct(part: int, whole: int) -> float:
    """Share in percent, one decimal, never rounded onto 0 or 100 when it is not exactly that."""
    if not whole:
        return 0.0
    value = round(100.0 * part / whole, 1)
    if value >= 100.0 and part < whole:
        return 99.9
    if value <= 0.0 and part > 0:
        return 0.1
    return value


# ───────────────────────── what is stored in each column ─────────────────────────

def _published_columns(conn: sqlite3.Connection, dataset: str, run_id: str) -> dict[tuple[str, str], dict]:
    """(table, column) -> the column's entry in the passport published with the tables (method, infoTypes…)."""
    try:
        row = conn.execute("SELECT passport_json FROM _ds_passport WHERE dataset = ? AND run_id = ?",
                           (dataset, run_id)).fetchone()
        doc = json.loads(row[0]) if row else {}
    except (sqlite3.Error, ValueError):
        return {}
    return {(t.get("name"), c.get("name")): c for t in doc.get("tables", []) for c in t.get("columns", [])}


def _aggregates(conn: sqlite3.Connection, table: str, columns: list[str], spec: tuple) -> dict[str, dict]:
    """One row of aggregates per column (``spec``: name and SQL with ``{c}`` for the column), a table scan per chunk."""
    out: dict[str, dict] = {}
    for start in range(0, len(columns), _CHUNK):
        chunk = columns[start:start + _CHUNK]
        parts = [sql.format(c=q(column)) for column in chunk for _, sql in spec]
        row = conn.execute(f"SELECT {', '.join(parts)} FROM {q(table)}").fetchone()
        for i, column in enumerate(chunk):
            values = row[i * len(spec):(i + 1) * len(spec)]
            out[column] = {name: (value if name in ("lo", "hi") else int(value or 0))
                           for (name, _), value in zip(spec, values)}
    return out


def _has_readable(conn: sqlite3.Connection, table: str, column: str) -> bool:
    """True when a masked column still shows a letter or digit somewhere (checked on its distinct values)."""
    cur = conn.execute(f"SELECT DISTINCT {q(column)} FROM {q(table)} WHERE {q(column)} IS NOT NULL LIMIT 20000")
    return any(ch.isalnum() for (value,) in cur for ch in str(value))


def _mask_detail(info: dict | None) -> str | None:
    """“year kept, month and day masked”, as the passport describes the mask."""
    text = str((info or {}).get("output_format") or "")
    return text[text.index("(") + 1:].rstrip(")") if "(" in text else None


def _stored_as(st: dict, info: dict | None, is_key: bool, free_text: bool) -> str:
    """First pass, from the passport's method and a look at the stored values: what a column holds."""
    method, n = str((info or {}).get("method") or ""), st["non_null"]
    if n == 0:
        return "removed" if method in ("REDACT", "MASK") else "empty"
    if method == "HASH" or st["psn"] == n:
        return "hashed"
    if method == "ENCRYPT" or st["enc"] == n:
        return "encrypted"
    if method == "REDACT" or st["redacted"] == n:
        return "removed"
    if method == "MIXED" or free_text:
        return "free_text"
    if is_key:
        return "primary_key"
    if method == "MASK" or (not method and st["stars"] == n):
        return "masked"
    return "kept"


# ───────────────────────── bands ─────────────────────────

def _band_width(column: str, lo: float, hi: float, integers: bool) -> tuple[float | int, str]:
    """Band width for a number column: 12 for months, else the range in about ten steps of 1, 2 or 5 × 10ⁿ."""
    unit = _UNITS.get(column.lower().rsplit("_", 1)[-1])
    if unit == "months":
        width: float | int = 12
    else:
        raw = (hi - lo) / TARGET_BANDS
        base = 10.0 ** math.floor(math.log10(raw))
        width = float(f"{next(m * base for m in (1, 2, 5, 10) if m * base >= raw * (1 - 1e-9)):.6g}")
        if integers:
            width = max(2.0, width)                     # a band of 1 would change nothing
        if width.is_integer():
            width = int(width)
    return width, f"bands of {width:g} {unit}" if unit else f"bands of {width:g}"


def _generalised(column: str, stored_as: str, st: dict) -> tuple[str, str] | None:
    """(SQL expression, label) that puts a fine-grained quasi-identifier into bands, or None to leave it."""
    c, n = q(column), st["non_null"]
    if st["distinct"] <= FINE_GRAINED:
        return None
    if stored_as == "kept" and st["numeric"] == n and st["hi"] > st["lo"]:
        width, label = _band_width(column, st["lo"], st["hi"], st["integers"] == n)
        x = f"({c} * 1.0 / {width!r})"
        return f"(CAST({x} AS INTEGER) - ({x} < CAST({x} AS INTEGER)))", label           # floor(value / width)
    if stored_as == "kept" and st["dates"] == n:
        return f"substr({c}, 1, 7)", "by month"
    if stored_as == "partly_masked" and st["year_kept"] > 0:
        return (f"(CASE WHEN {_YEAR_KEPT.format(c=c)} THEN CAST(substr({c}, 1, 4) AS INTEGER) / 10 ELSE {c} END)",
                "bands of 10 years")
    return None


# ───────────────────────── counting ─────────────────────────

def _groups(conn: sqlite3.Connection, table: str, exprs: list[str], rows: int) -> dict:
    """Group the rows by ``exprs`` and summarise the group sizes."""
    if rows == 0:
        return {"combinations": 0, "k": None, "unique_rows": 0, "unique_pct": 0.0, "below_5_rows": 0, "below_5_pct": 0.0}
    inner = f"SELECT COUNT(*) AS n FROM {q(table)}" + (f" GROUP BY {', '.join(exprs)}" if exprs else "")
    combos, k, unique, small = conn.execute(
        f"SELECT COUNT(*), MIN(n), SUM(n = 1), SUM(CASE WHEN n < {SMALL_GROUP} THEN n ELSE 0 END) FROM ({inner})").fetchone()
    unique, small = int(unique or 0), int(small or 0)
    return {"combinations": int(combos), "k": int(k), "unique_rows": unique, "unique_pct": _pct(unique, rows),
            "below_5_rows": small, "below_5_pct": _pct(small, rows)}


def _table_risk(conn: sqlite3.Connection, table: str, name: str, published: dict, keys: set[str] | None,
                free_text: set[str]) -> dict:
    """The figures of one protected table. ``keys``: its declared primary key, None when the source is gone."""
    columns = [r[1] for r in conn.execute(f"PRAGMA table_info({q(name)})")]
    rows = conn.execute(f"SELECT COUNT(*) FROM {q(name)}").fetchone()[0]
    info = {c: published.get((table, c)) for c in columns}
    basic = _aggregates(conn, name, columns, _BASIC)
    stored = {c: _stored_as(basic[c], info[c], c in (keys or ()), c in free_text) for c in columns}
    subject_keys = [c for c in columns if _is_subject_key(info[c]) and stored[c] in ("hashed", "encrypted")]
    shape = {**_aggregates(conn, name, [c for c in columns if stored[c] == "kept"], _KEPT),
             **_aggregates(conn, name, [c for c in columns if stored[c] == "masked"], _MASKED),
             **_aggregates(conn, name, subject_keys, _DISTINCT)}
    stats = {c: {**basic[c], **shape.get(c, {})} for c in columns}

    counted, not_counted = [], []
    for c in columns:
        st, kind, detail = stats[c], stored[c], None
        if kind == "masked":
            if _has_readable(conn, name, c):
                kind, detail = "partly_masked", _mask_detail(info[c])
            else:
                detail = (f"masked with no readable character left; {st['distinct']:,} distinct length pattern(s) "
                          "remain and are not counted")
        elif kind == "kept" and not keys and rows >= 2 and st["non_null"] == rows == st["distinct"] == st["codes"] \
                and st["dates"] != rows:
            kind = "row_identifier"                    # no declared key: a column of all-different codes is taken as one
        if kind in ("kept", "partly_masked"):
            counted.append({"column": c, "stored_as": kind, "detail": detail, "distinct": st["distinct"]})
        else:
            not_counted.append({"column": c, "stored_as": kind, "detail": detail or _NOT_COUNTED[kind]})

    exact = {e["column"]: q(e["column"]) for e in counted}
    banded, bands = dict(exact), {}
    for e in counted:
        generalised = _generalised(e["column"], e["stored_as"], stats[e["column"]])
        if generalised:
            banded[e["column"]], bands[e["column"]] = generalised

    drivers = []
    for e in sorted(counted, key=lambda e: -e["distinct"])[:MAX_DRIVER_COLUMNS]:
        without = _groups(conn, name, [x for c, x in exact.items() if c != e["column"]], rows)
        without_banded = _groups(conn, name, [x for c, x in banded.items() if c != e["column"]], rows)
        drivers.append({"column": e["column"], "k_without": without["k"], "unique_pct_without": without["unique_pct"],
                        "banded_k_without": without_banded["k"],
                        "banded_unique_pct_without": without_banded["unique_pct"]})
    drivers.sort(key=lambda d: (d["banded_unique_pct_without"], d["unique_pct_without"]))     # stable: ties stay by distinct

    return {
        "table": table, "dest_table": name, "rows": rows, "subject_level": False,
        "quasi_identifiers": counted, "not_counted": not_counted,
        "exact": _groups(conn, name, list(exact.values()), rows),
        "banded": {"bands": bands, **_groups(conn, name, list(banded.values()), rows)},
        "drivers": drivers,
        "_subject_key_unique": any(rows > 0 and stats[c]["non_null"] == rows == stats[c]["distinct"]
                                   for c in subject_keys),
    }


# ───────────────────────── which table is about people ─────────────────────────

def _is_subject_key(info: dict | None) -> bool:
    """A column typed as a subscriber ID whose stored values still compare (equal in, equal out)."""
    info = info or {}
    return "CUSTOM_SUBSCRIBER_ID" in (info.get("info_types") or []) and bool(info.get("joinable")) \
        and info.get("method") != "MIXED"


def _subject_table(results: list[dict], published: dict, relationships: list[dict]) -> str | None:
    """The table with one row per subject, when that can be told; else None.

    Told by the subject key: a subscriber-ID column, hashed or deterministically encrypted, that is
    different on every row. If the key was masked or removed, by the table the foreign keys point at."""
    def typed(table: str, column: str) -> bool:
        return "CUSTOM_SUBSCRIBER_ID" in ((published.get((table, column)) or {}).get("info_types") or [])

    referenced = {r["to_table"] for r in relationships if typed(r["to_table"], r["to_column"])}
    unique = [r["table"] for r in results if r["_subject_key_unique"]]
    candidates = ([t for t in unique if t in referenced] or unique
                  or [r["table"] for r in results if r["table"] in referenced])
    return candidates[0] if candidates else None


def _statement(table: dict, basis: str) -> str:
    exact, banded, rows = table["exact"], table["banded"], table["rows"]
    n = len(table["quasi_identifiers"])
    if not rows:
        return f"{table['table']} has no rows, so there is nothing to count."
    if not n:
        return (f"No column of {table['table']} is stored in a readable form that is compared here, so this count "
                "finds nothing to tell its rows apart. Free text, the length of masked values and the linked rows "
                "of one person are not part of the count.")
    what = "one row per subject" if basis == "subject_table" else "the table with the largest share of unique rows"
    whom, whose = ("a person", "that person's row") if basis == "subject_table" else ("a record", "that row")
    first = (f"In {table['table']} ({what}), {exact['unique_rows']:,} of {rows:,} rows ({exact['unique_pct']}%) are the "
             f"only row with their combination of the {n} readable column{'s' if n != 1 else ''}, so the smallest "
             f"group has {exact['k']:,} row{'s' if exact['k'] != 1 else ''} (k = {exact['k']})")
    if banded["bands"]:
        first += (f"; with {', '.join(banded['bands'])} put into bands it is {banded['unique_rows']:,} rows "
                  f"({banded['unique_pct']}%, k = {banded['k']}).")
    else:
        first += "; no column is fine-grained enough to band."
    if min(exact["k"], banded["k"]) < SMALL_GROUP:
        second = (f" Someone who already knows these facts about {whom} could pick out {whose}: the copy is "
                  "pseudonymised, and this count is information for the reviewer, not a guarantee.")
    else:
        second = (" That limits singling out by these columns only: it is not a guarantee, and other routes to "
                  f"{whom} are not measured.")
    return first + second


# ───────────────────────── entry point ─────────────────────────

def run_risk(run_id: str) -> dict:
    """k-anonymity and uniqueness of the published protected tables of one run (404 for an unknown run)."""
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
    dataset, tables = run["dest_dataset"], run_tables(run)
    if not owns_destination(run):
        if run["state"] != "PUBLISHED":
            return _unavailable("This run is not published. Re-identification risk is measured on approved, published "
                                "destination tables only.", run_id, dataset)
        return _unavailable("The protected tables of this run are no longer the current publication of the dataset.",
                            run_id, dataset)

    free_text = sorted({(r["table"], r["column"]) for r in rules if r["info_type"] == "FREE_TEXT"})
    keys: dict[str, set[str] | None] = {t: None for t in tables}        # None: the source schema is not available
    relationships: list[dict] = []
    try:
        source = get_source(run["source_id"]).adapter()
        keys = {t: {c.name for c in source.columns(t) if c.primary_key} for t in tables}
        relationships = source.relationships(tables)
    except Exception:  # noqa: BLE001 - the dataset was removed after the run: record keys are then inferred
        pass

    path = get_config().protected_db
    manifest = _manifest(dataset)
    stat = path.stat()
    cache_key = (str(path), stat.st_mtime_ns, stat.st_size, run_id, tuple(tables), tuple(free_text),
                 tuple(sorted((t, m["dest_table"], m["published_at"], m["rows"]) for t, m in manifest.items())),
                 tuple((t, None if k is None else tuple(sorted(k))) for t, k in sorted(keys.items())),
                 tuple(sorted((r["from_table"], r["from_column"], r["to_table"], r["to_column"]) for r in relationships)))
    with _cache_lock:
        if cache_key in _cache:
            return copy.deepcopy(_cache[cache_key])

    conn = open_readonly(path)
    try:
        published = _published_columns(conn, dataset, run_id)
        results = [_table_risk(conn, t, manifest.get(t, {}).get("dest_table") or dest_table(dataset, t), published,
                               keys.get(t), {c for (tbl, c) in free_text if tbl == t}) for t in tables]
    finally:
        conn.close()

    subject = _subject_table(results, published, relationships)
    for result in results:
        result["subject_level"] = result["table"] == subject
        del result["_subject_key_unique"]
    if subject:
        head, basis = next(r for r in results if r["table"] == subject), "subject_table"
    else:
        head, basis = max(results, key=lambda r: (r["exact"]["unique_pct"], r["rows"])), "highest_unique_share"
    headline = {
        "table": head["table"], "basis": basis, "rows": head["rows"],
        "quasi_identifiers": len(head["quasi_identifiers"]),
        "k": head["exact"]["k"], "unique_rows": head["exact"]["unique_rows"], "unique_pct": head["exact"]["unique_pct"],
        "below_5_pct": head["exact"]["below_5_pct"],
        "banded_k": head["banded"]["k"], "banded_unique_rows": head["banded"]["unique_rows"],
        "banded_unique_pct": head["banded"]["unique_pct"], "banded_below_5_pct": head["banded"]["below_5_pct"],
        "top_driver": head["drivers"][0] if head["drivers"] else None,
    }
    result = {
        "available": True, "reason": None, "run_id": run_id, "dataset": dataset, "generated_at": now_iso(),
        "method_note": METHOD_NOTE, "limits": LIMITS, "small_group": SMALL_GROUP, "subject_table": subject,
        "tables": results, "headline": headline, "statement": _statement(head, basis),
    }
    with _cache_lock:
        while len(_cache) >= _CACHE_SIZE:
            _cache.pop(next(iter(_cache)))
        _cache[cache_key] = result
    return copy.deepcopy(result)
