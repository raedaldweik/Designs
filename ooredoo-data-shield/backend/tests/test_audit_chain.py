"""The audit log as a hash chain: tamper-evident (an edit or a removal shows), not tamper-proof."""
import csv
import hashlib
import io
import json
import sqlite3
import threading

from app import audit, db
from app.config import get_config

from .helpers import published

CONTENT = ("ts", "run_id", "actor", "role", "type", "label", "status", "policy_version", "message", "counts")


def meta_conn():
    conn = sqlite3.connect(str(get_config().meta_db))
    conn.row_factory = sqlite3.Row
    return conn


def verify(client) -> dict:
    r = client.get("/api/audit/verify")
    assert r.status_code == 200, r.text
    assert set(r.json()) == {"ok", "entries", "head", "first_broken_id", "checked_at"}
    return r.json()


def trail(client) -> list[dict]:
    return client.get("/api/audit", params={"limit": 2000}).json()["events"][::-1]      # oldest first


def recompute(entry: dict) -> str:
    """The documented hash, rebuilt from nothing but what the API returns for an entry."""
    payload = {key: entry[key] for key in CONTENT} | {"prev_hash": entry["prev_hash"]}
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def test_chain_verifies_after_a_pipeline_run_and_can_be_recomputed_from_the_api(client):
    run = published(client)
    events = trail(client)
    assert len(events) > 8 and {e["type"] for e in events} >= {"run.created", "policy.approved", "publish.completed"}

    report = verify(client)
    assert report["ok"] is True and report["first_broken_id"] is None
    assert report["entries"] == len(events) and report["head"] == events[-1]["hash"]

    assert events[0]["prev_hash"] == audit.GENESIS_HASH
    for before, entry in zip(events, events[1:]):
        assert entry["prev_hash"] == before["hash"]
    for entry in events:
        assert len(entry["hash"]) == 64 and entry["hash"] == recompute(entry)
    assert len({e["hash"] for e in events}) == len(events)

    # the per-run view and the CSV export carry the same hashes
    assert all(e["hash"] and e["prev_hash"] for e in client.get(f"/api/runs/{run['id']}/audit").json()["events"])
    rows = list(csv.DictReader(io.StringIO(client.get("/api/audit/export").text)))
    assert [(int(r["id"]), r["prev_hash"], r["hash"]) for r in rows] == [(e["id"], e["prev_hash"], e["hash"]) for e in events]


def test_editing_an_entry_in_place_is_reported_at_that_entry(client):
    published(client)
    events = trail(client)
    target = events[len(events) // 2]
    conn = meta_conn()
    conn.execute("UPDATE audit_events SET message = message || ' (edited)' WHERE id = ?", (target["id"],))
    conn.commit()
    report = verify(client)
    assert report["ok"] is False and report["first_broken_id"] == target["id"]
    assert report["entries"] == len(events) and report["head"] == events[-1]["hash"]

    # any hashed field counts, not just the message; counts that are no longer JSON are a break, not a crash
    conn.execute("UPDATE audit_events SET message = ? WHERE id = ?", (target["message"], target["id"]))
    conn.commit()
    assert verify(client)["ok"] is True
    first = events[1]
    for column, value in (("actor", "Somebody Else"), ("status", "ok!"), ("ts", "2020-01-01T00:00:00.000Z"),
                          ("counts", '{"rows": 1}'), ("counts", "not json"), ("policy_version", 99)):
        original = conn.execute(f"SELECT {column} FROM audit_events WHERE id = ?", (first["id"],)).fetchone()[0]
        conn.execute(f"UPDATE audit_events SET {column} = ? WHERE id = ?", (value, first["id"]))
        conn.commit()
        assert verify(client)["first_broken_id"] == first["id"], column
        conn.execute(f"UPDATE audit_events SET {column} = ? WHERE id = ?", (original, first["id"]))
        conn.commit()
    assert verify(client)["ok"] is True
    conn.close()


def test_removing_an_entry_from_the_middle_or_the_start_is_reported(client):
    published(client)
    events = trail(client)
    middle = len(events) // 2
    conn = meta_conn()
    conn.execute("DELETE FROM audit_events WHERE id = ?", (events[middle]["id"],))
    conn.commit()
    report = verify(client)
    assert report["ok"] is False and report["first_broken_id"] == events[middle + 1]["id"]
    assert report["entries"] == len(events) - 1

    conn.execute("DELETE FROM audit_events WHERE id = ?", (events[0]["id"],))
    conn.commit()
    assert verify(client)["first_broken_id"] == events[1]["id"]          # no longer starts at the genesis value
    conn.close()


def test_what_the_chain_alone_does_not_show(client):
    """The limits in the docstring, pinned: only a head kept elsewhere shows these."""
    published(client)
    events = trail(client)
    anchored = verify(client)
    conn = meta_conn()

    # the newest entries cut off the end: still a valid chain, but the head is another one
    conn.execute("DELETE FROM audit_events WHERE id = ?", (events[-1]["id"],))
    conn.commit()
    cut = verify(client)
    assert cut["ok"] is True and cut["entries"] == anchored["entries"] - 1
    assert cut["head"] == events[-2]["hash"] != anchored["head"]

    # an edit followed by recomputing every hash after it: verifies, and again the head moved
    target = events[2]
    conn.execute("UPDATE audit_events SET message = 'rewritten' WHERE id = ?", (target["id"],))
    conn.commit()
    assert verify(client)["first_broken_id"] == target["id"]
    prev = events[1]["hash"]
    for row in conn.execute("SELECT * FROM audit_events WHERE id >= ? ORDER BY id", (target["id"],)).fetchall():
        forged = audit.entry_hash(prev, {**dict(row), "counts": json.loads(row["counts"])})
        conn.execute("UPDATE audit_events SET prev_hash = ?, hash = ? WHERE id = ?", (prev, forged, row["id"]))
        prev = forged
    conn.commit()
    conn.close()
    forged_report = verify(client)
    assert forged_report["ok"] is True and forged_report["head"] not in (anchored["head"], cut["head"])


def test_chain_starts_again_after_a_workspace_reset(client):
    published(client)
    before = verify(client)
    assert before["ok"] is True and before["entries"] > 8
    assert client.post("/api/workspace/reset", json={"confirm": "RESET"}).status_code == 200

    after = verify(client)
    events = trail(client)
    assert after["ok"] is True and after["first_broken_id"] is None
    assert 1 <= after["entries"] == len(events) < before["entries"]
    assert events[0]["id"] == 1 and events[0]["prev_hash"] == audit.GENESIS_HASH
    assert events[-1]["type"] == "demo.reset" and after["head"] == events[-1]["hash"] != before["head"]

    published(client)                                                       # and it keeps growing as one chain
    again = verify(client)
    assert again["ok"] is True and again["entries"] > after["entries"]


def test_an_empty_log_verifies_with_no_head(client):
    conn = meta_conn()
    conn.execute("DELETE FROM audit_events")
    conn.commit()
    conn.close()
    report = verify(client)
    assert (report["ok"], report["entries"], report["head"], report["first_broken_id"]) == (True, 0, None, None)
    audit.log_now("settings.changed", status="info", message="first entry")
    report = verify(client)
    assert report["ok"] is True and report["entries"] == 1 and len(report["head"]) == 64


def test_concurrent_writers_cannot_chain_onto_the_same_entry(client):
    before = verify(client)["entries"]
    errors: list[Exception] = []

    def explicit():                                   # the usual way: the write lock is taken first
        try:
            for i in range(15):
                audit.log_now("settings.changed", status="info", message=f"explicit {i}", counts={"i": i})
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    def bare():                                       # a caller that never asked for the write lock
        try:
            for i in range(15):
                conn = db.open_meta()
                try:
                    audit.log(conn, "settings.changed", status="info", message=f"bare {i}")
                    conn.commit()
                finally:
                    conn.close()
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=fn) for fn in (explicit, bare, explicit, bare, explicit, bare)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(60)
    assert errors == []
    report = verify(client)
    assert report["ok"] is True and report["entries"] == before + 90
    events = trail(client)
    assert len({e["prev_hash"] for e in events}) == len(events)             # no two entries share a predecessor


def test_a_rolled_back_entry_leaves_no_trace_in_the_chain(client):
    before = verify(client)
    try:
        with db.meta(write=True) as conn:
            audit.log(conn, "settings.changed", status="info", message="never committed")
            raise RuntimeError("boom")
    except RuntimeError:
        pass
    after = verify(client)
    assert (after["ok"], after["entries"], after["head"]) == (True, before["entries"], before["head"])


OLD_AUDIT_DDL = """
CREATE TABLE audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, run_id TEXT, actor TEXT NOT NULL, role TEXT NOT NULL,
    type TEXT NOT NULL, label TEXT NOT NULL, status TEXT NOT NULL, policy_version INTEGER,
    message TEXT NOT NULL, counts TEXT NOT NULL
)"""


def test_a_database_from_before_the_chain_is_migrated_and_chained_in_id_order(tmp_path, monkeypatch):
    monkeypatch.setenv("DATASHIELD_DATA_DIR", str(tmp_path / "data"))
    cfg = get_config()
    cfg.ensure_dirs()
    old = sqlite3.connect(str(cfg.meta_db))
    old.execute(OLD_AUDIT_DDL)
    legacy = [
        ("2026-01-05T09:00:00.000Z", "run_a", "Privacy Office", "Approver", "run.created", "Run created", "ok", None,
         "Run created for “Customer Database”.", '{"tables": 5}'),
        ("2026-01-05T09:00:01.250Z", "run_a", "system", "Policy engine", "policy.proposed", "Protection plan proposed",
         "ok", 1, "Plan v1 proposed.", '{"rules": 41, "needs_review": 3}'),
        ("2026-01-05T09:02:00.000Z", None, "Privacy Office", "Approver", "settings.changed", "Settings changed", "info",
         None, "Settings changed: four_eyes.", "{}"),
    ]
    old.executemany("INSERT INTO audit_events (ts, run_id, actor, role, type, label, status, policy_version, message, "
                    "counts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", legacy)
    old.execute("DELETE FROM audit_events WHERE id = 2")          # ids need not be dense
    old.commit()
    old.close()

    db.init_meta()

    conn = sqlite3.connect(str(cfg.meta_db))
    conn.row_factory = sqlite3.Row
    assert {"prev_hash", "hash"} <= {r[1] for r in conn.execute("PRAGMA table_info(audit_events)")}
    rows = conn.execute("SELECT * FROM audit_events ORDER BY id").fetchall()
    conn.close()
    assert [r["id"] for r in rows] == [1, 3]
    assert [tuple(r[k] for k in CONTENT) for r in rows] == [legacy[0], legacy[2]]     # content untouched
    assert rows[0]["prev_hash"] == audit.GENESIS_HASH and rows[1]["prev_hash"] == rows[0]["hash"]

    report = audit.verify()
    assert report["ok"] is True and report["entries"] == 2 and report["head"] == rows[1]["hash"]
    events = audit.list_audit(newest_first=False)
    assert [e["hash"] for e in events] == [recompute(e) for e in events]

    audit.log_now("settings.changed", status="info", message="first entry written by this build")
    db.init_meta()                                                          # running the migration again changes nothing
    report = audit.verify()
    assert report["ok"] is True and report["entries"] == 3
    assert [e["hash"] for e in audit.list_audit(newest_first=False)][:2] == [rows[0]["hash"], rows[1]["hash"]]
