"""The databases: the generated procurement data (read-only) and what officers do in the demo (writable)."""
from __future__ import annotations

import datetime as dt
import json
import sqlite3
import subprocess
import sys
import threading
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "procurement.sqlite"
RUNTIME = ROOT / "data" / "runtime.sqlite"
TODAY = dt.date(2026, 12, 9)  # the demonstration runs on Wednesday 9 December 2026
CLOCK = "2026-12-09T10:48:00+03:00"
_lock = threading.Lock()


def ensure() -> None:
    """Builds the data on first start, from the seed and a fixed random seed, so every deployment holds the same rows."""
    if not DB.exists():
        subprocess.run([sys.executable, str(ROOT / "scripts" / "generate_data.py")], check=True)
    with closing(sqlite3.connect(RUNTIME)) as con:
        con.executescript(
            """
            CREATE TABLE IF NOT EXISTS actions(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, kind TEXT, target TEXT, note TEXT, officer TEXT, status TEXT);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, who TEXT, what TEXT, detail TEXT);
            """
        )
        con.commit()


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True, check_same_thread=False)
    con.row_factory = sqlite3.Row
    return con


def q(sql: str, params: tuple | list | dict = ()) -> list[dict]:
    with closing(connect()) as con:
        return [dict(r) for r in con.execute(sql, params)]


def one(sql: str, params: tuple | list | dict = ()) -> dict | None:
    rows = q(sql, params)
    return rows[0] if rows else None


def now_iso() -> str:
    """The demonstration clock: 9 December 2026, with the real time of day."""
    t = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
    return f"{TODAY.isoformat()}T{t:%H:%M:%S}+03:00"


def record_action(kind: str, target: str, note: str, officer: str) -> dict:
    with _lock, closing(sqlite3.connect(RUNTIME)) as con:
        at = now_iso()
        cur = con.execute("INSERT INTO actions(at, kind, target, note, officer, status) VALUES(?,?,?,?,?,?)", (at, kind, target, note, officer, "recorded"))
        con.execute("INSERT INTO audit(at, who, what, detail) VALUES(?,?,?,?)", (at, officer, f"action:{kind}", json.dumps({"target": target, "note": note}, ensure_ascii=False)))
        con.commit()
        return {"id": cur.lastrowid, "at": at, "kind": kind, "target": target, "note": note, "officer": officer, "status": "recorded"}


def withdraw_action(action_id: int, officer: str) -> dict | None:
    """A decision taken back stays on the record, marked withdrawn."""
    with _lock, closing(sqlite3.connect(RUNTIME)) as con:
        con.row_factory = sqlite3.Row
        row = con.execute("SELECT * FROM actions WHERE id = ?", (action_id,)).fetchone()
        if not row:
            return None
        at = now_iso()
        con.execute("UPDATE actions SET status = 'withdrawn' WHERE id = ?", (action_id,))
        con.execute("INSERT INTO audit(at, who, what, detail) VALUES(?,?,?,?)", (at, officer, f"withdraw:{row['kind']}", json.dumps({"target": row["target"], "action": action_id}, ensure_ascii=False)))
        con.commit()
        return {**dict(row), "status": "withdrawn"}


def actions(target: str | None = None) -> list[dict]:
    with closing(sqlite3.connect(RUNTIME)) as con:
        con.row_factory = sqlite3.Row
        if target:
            rows = con.execute("SELECT * FROM actions WHERE target = ? ORDER BY id DESC", (target,))
        else:
            rows = con.execute("SELECT * FROM actions ORDER BY id DESC LIMIT 200")
        return [dict(r) for r in rows]


def audit(who: str, what: str, detail: dict) -> None:
    with _lock, closing(sqlite3.connect(RUNTIME)) as con:
        con.execute("INSERT INTO audit(at, who, what, detail) VALUES(?,?,?,?)", (now_iso(), who, what, json.dumps(detail, ensure_ascii=False)[:4000]))
        con.commit()


def audit_log(limit: int = 100) -> list[dict]:
    with closing(sqlite3.connect(RUNTIME)) as con:
        con.row_factory = sqlite3.Row
        return [dict(r) for r in con.execute("SELECT * FROM audit ORDER BY id DESC LIMIT ?", (limit,))]
