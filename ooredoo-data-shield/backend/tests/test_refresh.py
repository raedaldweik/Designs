"""Refresh of a written copy when the source grows: standing approval, drift, schedule, and the grow aid.

The fixture source has 50 customers (525 rows). Growth is deterministic, so the cases are fixed:
4 new customers bring only kinds of data the plan already covers (no drift); 6 new customers bring a
ticket note with a Qatar ID, a kind of data that was not in that column before (drift)."""
import json
import sqlite3
import threading
from datetime import datetime, timedelta, timezone

from app import jobs, policy_service, refresh, seeding
from app.config import get_config
from app.db import meta
from app.sources.adapter import SqliteSource

from .helpers import accept_reviews, awaiting, error_code, policy, published, rule, wait_run

TABLES = ["customer_profiles", "billing_transactions", "network_usage", "support_tickets", "device_inventory"]
NO_DRIFT, DRIFT = 4, 6
ENGINEER = {"X-DS-User": "engineer"}
ANALYST = {"X-DS-User": "analyst"}


def source_conn():
    return sqlite3.connect(str(get_config().source_db))


def dest_conn():
    return sqlite3.connect(str(get_config().protected_db))


def written(dataset: str = "churn_analytics") -> tuple[set, int]:
    """(run ids in the dataset's manifest, customers in its protected profile table)."""
    conn = dest_conn()
    try:
        owners = {r[0] for r in conn.execute("SELECT run_id FROM _ds_manifest WHERE dataset = ?", (dataset,))}
        return owners, conn.execute(f'SELECT COUNT(*) FROM "{dataset}__customer_profiles"').fetchone()[0]
    finally:
        conn.close()


def grow(client, customers: int) -> dict:
    r = client.post("/api/sources/seeded/grow", json={"customers": customers})
    assert r.status_code == 200, r.text
    return r.json()


def start(client, run_id: str) -> dict:
    r = client.post(f"/api/runs/{run_id}/refresh")
    assert r.status_code == 200, r.text
    return r.json()


def finished(client, run_id: str) -> dict:
    """The run once its refresh job has ended (a refresh passes through states that do not look busy)."""
    jobs.wait_idle(120)
    return client.get(f"/api/runs/{run_id}").json()


def plan(client, run_id: str) -> dict:
    return {(r["table"], r["column"], r["info_type"]): (r["scope"], r["action"], r["review_status"])
            for r in policy(client, run_id)["rules"]}


def audit_of(client, run_id: str) -> list[dict]:
    return client.get(f"/api/runs/{run_id}/audit").json()["events"]


# ───────────────────────── make the source grow ─────────────────────────

def test_grow_appends_synthetic_rows_deterministically_and_reset_restores_the_source(client):
    cfg = get_config()
    original = SqliteSource(cfg.source_db).snapshot_hash(TABLES)
    src = source_conn()
    before = {t: src.execute(f"SELECT * FROM {t} ORDER BY rowid").fetchall() for t in TABLES}
    assert sum(len(v) for v in before.values()) == 525

    for bad in (0, -3, 2001):
        r = client.post("/api/sources/seeded/grow", json={"customers": bad})
        assert r.status_code == 422, r.text
    assert client.post("/api/sources/seeded/grow", json={"customers": 5}, headers=ANALYST).status_code == 403
    assert SqliteSource(cfg.source_db).snapshot_hash(TABLES) == original          # refused requests wrote nothing

    out = grow(client, 4)
    assert out["customers_added"] == 4 and out["rows_added"] == 42 and out["rows"] == 567
    assert out["added"] == {"customer_profiles": 4, "billing_transactions": 12, "network_usage": 20,
                            "support_tickets": 2, "device_inventory": 4}
    assert out["row_counts"] == {"customer_profiles": 54, "billing_transactions": 162, "network_usage": 270,
                                 "support_tickets": 27, "device_inventory": 54}
    after = {t: src.execute(f"SELECT * FROM {t} ORDER BY rowid").fetchall() for t in TABLES}
    for t in TABLES:                                                              # append only: nothing changed or removed
        assert after[t][:len(before[t])] == before[t] and len(after[t]) == out["row_counts"][t]
    new_ids = [r[0] for r in after["customer_profiles"][50:]]
    assert new_ids == ["SUB-00051", "SUB-00052", "SUB-00053", "SUB-00054"]        # continue, never collide
    assert after["billing_transactions"][150][0] == "TXN-0000151" and after["device_inventory"][50][0] == "DEV-000051"
    assert after["support_tickets"][25][0] == "TCK-000026" and after["network_usage"][250][0] == "USG-0000251"
    for t in TABLES[1:]:                                                          # the new rows belong to the new customers
        assert {r[1] for r in after[t][len(before[t]):]} <= set(new_ids)
    # same generator as the seed, seeded from the row count: the batch is reproducible
    expected = seeding.generate({"customers": 4, "billing": 12, "usage": 20, "tickets": 2, "devices": 4},
                                seed=seeding.SEED + 525,
                                start={"customers": 50, "billing": 150, "usage": 250, "tickets": 25, "devices": 50})
    for t in TABLES:
        assert after[t][len(before[t]):] == expected[t]
    assert all(r[3] is None or r[3].lower().endswith(("@example.com", "@example.org", "@example.net"))
               for r in after["customer_profiles"][50:])                          # reserved example domains only
    entry = client.get("/api/audit", params={"type": "source.grown"}).json()["events"][0]
    assert entry["counts"] == {"customers": 4, "rows_added": 42, "rows": 567} and "appended" in entry["message"]
    assert "SUB-" not in json.dumps(entry)

    assert grow(client, 1)["row_counts"]["customer_profiles"] == 55               # default body also works
    assert client.post("/api/sources/seeded/grow").json()["customers_added"] == refresh.DEFAULT_GROW

    # a run that fixed its snapshot before the growth can no longer be transformed; a reset restores the source
    r = client.post("/api/workspace/reset", json={"confirm": "RESET"})
    assert r.status_code == 200 and r.json()["seeded"] == {"tables": 5, "rows": 525}
    assert SqliteSource(cfg.source_db).snapshot_hash(TABLES) == original


def test_growing_the_source_is_refused_while_a_run_reads_it(client):
    client.patch("/api/settings", json={"chunk_size": 50})
    gate, entered = threading.Event(), threading.Event()

    def hook(run_id, stage):
        entered.set()
        gate.wait(20)

    run = client.post("/api/runs", json={"source_id": "seeded", "objective": "churn_analytics",
                                         "destination": {"type": "sqlite"}}).json()
    jobs.chunk_hook = hook
    client.post(f"/api/runs/{run['id']}/scan")
    assert entered.wait(20)
    try:
        r = client.post("/api/sources/seeded/grow", json={"customers": 3})
        assert r.status_code == 409 and error_code(r) == "SOURCE_BUSY"
    finally:
        jobs.chunk_hook = None
        gate.set()
    assert wait_run(client, run["id"])["state"] == "SCANNED"
    assert source_conn().execute("SELECT COUNT(*) FROM customer_profiles").fetchone()[0] == 50


# ───────────────────────── standing approval → automatic refresh ─────────────────────────

def test_refresh_under_a_standing_approval_writes_a_new_copy_without_a_new_review(client):
    origin = published(client)
    oid = origin["id"]
    assert origin["standing_approval"] is None and origin["refresh"] is None and origin["refreshed_by"] is None
    assert origin["schedule"] == {"every": "off", "next_run_at": None, "last_run_at": None, "last_result": None}

    # a standing approval is an approval: the engineer may prepare, not give it; the analyst reaches none of this
    r = client.post(f"/api/runs/{oid}/standing-approval", json={"enabled": True}, headers=ENGINEER)
    assert r.status_code == 403 and error_code(r) == "FORBIDDEN_ROLE"
    for path, body in (("standing-approval", {"enabled": True}), ("refresh", None), ("schedule", {"every": "daily"})):
        assert client.post(f"/api/runs/{oid}/{path}", json=body, headers=ANALYST).status_code == 403
    assert client.post(f"/api/runs/{oid}/standing-approval", json={}).status_code == 422
    r = client.post(f"/api/runs/{oid}/standing-approval", json={"enabled": True})
    assert r.status_code == 200, r.text
    standing = r.json()["standing_approval"]
    assert standing["enabled"] is True and standing["by"] == "Privacy Office" and standing["at"]
    assert standing["plan_digest"] == origin["approval"]["policy_digest"]         # this exact plan
    entry = next(e for e in audit_of(client, oid) if e["type"] == "refresh.standing_approval")
    assert entry["actor"] == "Privacy Office" and standing["plan_digest"][:12] in entry["message"]
    assert client.post(f"/api/runs/{oid}/schedule", json={"every": "daily"}).json()["schedule"]["every"] == "daily"

    grow(client, NO_DRIFT)
    new = start(client, oid)                                                      # returns at once with the new run
    nid = new["id"]
    assert nid != oid and new["refresh"]["from_run"] == oid and new["refresh"]["status"] == "running"
    assert new["refresh"]["rows_before"] == 525 and new["refresh"]["rows_after"] == 567 and new["refresh"]["new_rows"] == 42
    assert new["snapshot_hash"] != origin["snapshot_hash"]
    assert (new["destination"], new["objective"], new["options"]) == (origin["destination"], origin["objective"], origin["options"])

    new = finished(client, nid)
    assert new["state"] == "PUBLISHED", new
    assert new["refresh"]["status"] == "published" and new["refresh"]["standing_approval"] is True
    assert new["refresh"]["drift"] == [] and new["refresh"]["new_rows"] == 42 and new["refresh"]["rows_after"] == 567
    assert {t["name"]: t["new_rows"] for t in new["refresh"]["tables"]} == {
        "customer_profiles": 4, "billing_transactions": 12, "network_usage": 20, "support_tickets": 2, "device_inventory": 4}
    assert new["stats"]["publish"]["rows"] == 567 and [s["status"] for s in new["stages"]] == ["completed"] * 6
    assert "standing approval" in new["stages"][3]["detail"]

    # the approval is honest about what it is, and it is bound to THIS run's plan, snapshot and destination
    approval = new["approval"]
    assert approval["note"].startswith("Standing approval, no drift.") and "No person reviewed this run" in approval["note"]
    assert approval["reviewer"] == "Privacy Office" and standing["at"] in approval["note"]
    assert approval["standing"]["from_run"] == oid and approval["standing"]["given_by"] == "Privacy Office"
    assert approval["standing"]["given_at"] == standing["at"] and approval["standing"]["plan_digest"] == standing["plan_digest"]
    assert approval["snapshot_hash"] == new["snapshot_hash"] and approval["policy_version"] == new["policy_version"]
    assert approval["policy_digest"] != origin["approval"]["policy_digest"]        # its own digest, not a copied one
    assert plan(client, nid) == plan(client, oid)                                 # same columns, findings and methods
    val = client.get(f"/api/runs/{nid}/validation").json()
    assert val["status"] == "passed" and len(val["checks"]) == 16 and all(c["status"] == "pass" for c in val["checks"])
    binding = next(c for c in val["checks"] if c["id"] == "approval_binding")
    assert binding["detail"].startswith("Standing approval given by Privacy Office") and "same scope" in binding["detail"]

    # the new copy replaced the old one in the destination
    assert written() == ({nid}, 54)
    assert client.get(f"/api/runs/{nid}/destination").json()["preview"]["total_rows"] == 54
    assert client.get("/api/analytics/churn").json()["kpis"]["customers"] == 54

    # the standing approval and the schedule moved to the new copy
    assert new["standing_approval"]["enabled"] is True and new["standing_approval"]["by"] == "Privacy Office"
    assert new["standing_approval"]["at"] == standing["at"] and new["standing_approval"]["plan_digest"] == standing["plan_digest"]
    assert new["schedule"]["every"] == "daily" and new["schedule"]["next_run_at"] and new["schedule"]["last_result"] == "published"
    old = client.get(f"/api/runs/{oid}").json()
    assert old["state"] == "PUBLISHED" and old["refreshed_by"] == nid
    assert old["standing_approval"]["enabled"] is False and old["standing_approval"]["moved_to"] == nid
    assert old["schedule"]["every"] == "off" and old["schedule"]["next_run_at"] is None

    trail = audit_of(client, nid)
    types = [e["type"] for e in trail]
    for expected in ("refresh.started", "scan.completed", "policy.proposed", "policy.approved", "transform.completed",
                     "validation.passed", "publish.completed", "refresh.completed"):
        assert expected in types, (expected, types)
    approved = next(e for e in trail if e["type"] == "policy.approved")
    assert approved["actor"] == "Privacy Office" and "standing approval" in approved["role"]
    assert "under the standing approval given by Privacy Office" in approved["message"] and "no drift" in approved["message"]
    assert "full rewrite" in next(e for e in trail if e["type"] == "refresh.completed")["message"]
    events = client.get(f"/api/runs/{nid}/events/list").json()["events"]
    assert "SUB-" not in json.dumps([new, trail, events])                         # metadata only

    # the moved standing approval covers the next refresh as well; the replaced copy can no longer be refreshed
    r = client.post(f"/api/runs/{oid}/refresh")
    assert r.status_code == 409 and error_code(r) == "NOT_CURRENT_COPY"
    grow(client, 1)
    third = finished(client, start(client, nid)["id"])
    assert third["state"] == "PUBLISHED" and third["refresh"]["standing_approval"] is True
    assert third["approval"]["standing"]["from_run"] == nid and third["approval"]["standing"]["given_at"] == standing["at"]
    assert third["standing_approval"]["enabled"] is True and written() == ({third["id"]}, 55)

    # switching it off: the next refresh waits for a person again
    r = client.post(f"/api/runs/{third['id']}/standing-approval", json={"enabled": False})
    assert r.status_code == 200 and r.json()["standing_approval"]["enabled"] is False
    fourth = finished(client, start(client, third["id"])["id"])
    assert fourth["state"] == "AWAITING_APPROVAL" and fourth["refresh"]["reason"] == "no_standing_approval"
    assert written() == ({third["id"]}, 55)


def test_refresh_without_a_standing_approval_waits_for_a_person_with_the_same_methods_filled_in(client):
    run = awaiting(client)
    oid = run["id"]
    pol = accept_reviews(client, oid)
    email = rule(pol, "customer_profiles", "email")
    r = client.patch(f"/api/runs/{oid}/policy", json={"changes": [
        {"rule_id": email["id"], "action": "REDACT", "rationale": "Recovery is not needed for this dataset."}]})
    assert r.status_code == 200
    assert client.post(f"/api/runs/{oid}/approve", json={"policy_version": r.json()["version"]}).status_code == 200
    assert client.post(f"/api/runs/{oid}/transform", json={"auto_publish": True}).status_code == 200
    jobs.wait_idle(120)
    origin = client.get(f"/api/runs/{oid}").json()
    assert origin["state"] == "PUBLISHED"

    grow(client, NO_DRIFT)
    new = finished(client, start(client, oid)["id"])
    nid = new["id"]
    assert new["state"] == "AWAITING_APPROVAL" and new["approval"] is None       # always stops without a standing approval
    assert new["refresh"]["status"] == "needs_review" and new["refresh"]["reason"] == "no_standing_approval"
    assert new["refresh"]["standing_approval"] is False and new["refresh"]["drift"] == []
    assert new["refresh"]["prefilled"]["actions"] >= 1 and new["refresh"]["prefilled"]["reviews"] >= 1
    assert "refresh" in new["waiting_on"]["message"] and new["waiting_on"]["cta"]["action"] == "review"
    # the same methods, review decisions and notes are filled in; the plan differs from a fresh proposal
    assert plan(client, nid) == plan(client, oid)
    new_pol = policy(client, nid)
    new_email = rule(new_pol, "customer_profiles", "email")
    assert new_email["action"] == "REDACT" and new_email["recommended_action"] == "ENCRYPT"
    assert new_email["rationale"] == "Recovery is not needed for this dataset."
    assert new_pol["summary"]["unresolved"] == 0 and new_pol["can_approve"] is True
    trail = audit_of(client, nid)
    assert [e["actor"] for e in trail if e["type"] == "refresh.prefilled"] == ["system"]
    assert any(e["type"] == "refresh.review_required" for e in trail)
    assert not any(e["type"] in ("policy.approved", "transform.started", "publish.completed") for e in trail)

    # nothing was written: the old copy is still the publication, and nothing can be written without an approval
    assert written() == ({oid}, 50)
    r = client.post(f"/api/runs/{nid}/transform", json={})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    assert client.post(f"/api/runs/{nid}/publish", json={"confirm": True}).status_code == 409
    assert client.get(f"/api/runs/{oid}").json()["refreshed_by"] == nid

    # a person approves; the refresh is then written like any other run
    assert client.post(f"/api/runs/{nid}/approve", json={"policy_version": new_pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{nid}/transform", json={"auto_publish": True}).status_code == 200
    new = finished(client, nid)
    assert new["state"] == "PUBLISHED" and new["approval"]["standing"] is None
    assert new["refresh"]["status"] == "published" and new["refresh"]["standing_approval"] is False
    assert new["standing_approval"] is None and written() == ({nid}, 54)
    assert len(client.get(f"/api/runs/{nid}/validation").json()["checks"]) == 16


# ───────────────────────── drift ─────────────────────────

def test_refresh_stops_on_drift_and_a_standing_approval_cannot_cover_it(client):
    origin = published(client)
    oid = origin["id"]
    assert client.post(f"/api/runs/{oid}/standing-approval", json={"enabled": True}).status_code == 200
    assert ("support_tickets", "notes", "CUSTOM_QATAR_ID") not in plan(client, oid)

    grow(client, DRIFT)                       # one of the new ticket notes contains a Qatar ID
    new = finished(client, start(client, oid)["id"])
    nid = new["id"]
    assert new["state"] == "AWAITING_APPROVAL" and new["approval"] is None
    assert new["refresh"]["status"] == "needs_review" and new["refresh"]["reason"] == "drift"
    assert new["refresh"]["standing_approval"] is False and new["refresh"]["standing_available"] is True
    drift = new["refresh"]["drift"]
    assert [(d["kind"], d["table"], d["column"], d["info_type"]) for d in drift] == [
        ("new_info_type", "support_tickets", "notes", "CUSTOM_QATAR_ID")]
    assert set(drift[0]) == {"kind", "table", "column", "info_type", "detail"}                 # metadata only
    assert ("support_tickets", "notes", "CUSTOM_QATAR_ID") in plan(client, nid)
    assert "1 difference(s)" in new["waiting_on"]["message"]
    entry = next(e for e in audit_of(client, nid) if e["type"] == "refresh.drift")
    assert entry["status"] == "blocked" and "support_tickets.notes (CUSTOM_QATAR_ID): new_info_type" in entry["message"]
    assert entry["counts"] == {"drift": 1, "new_info_type": 1}
    events = client.get(f"/api/runs/{nid}/events/list").json()["events"]
    event = next(e for e in events if e["type"] == "refresh.drift")
    assert event["level"] == "warning" and "support_tickets.notes" in event["message"]
    assert "SUB-" not in json.dumps([new, entry, events])

    # nothing was written and the standing approval is untouched on the copy it was given on
    assert written() == ({oid}, 50)
    assert client.get(f"/api/runs/{oid}").json()["standing_approval"]["enabled"] is True
    assert client.post(f"/api/runs/{nid}/transform", json={}).status_code == 409

    # even a standing-approval row forged for this run cannot bind: the plan is outside the approved scope
    with meta(write=True) as conn:
        run = conn.execute("SELECT * FROM runs WHERE id = ?", (nid,)).fetchone()
        given = json.loads(conn.execute("SELECT standing_json FROM runs WHERE id = ?", (oid,)).fetchone()[0])
        conn.execute("UPDATE policy_rules SET review_status = 'accepted' WHERE run_id = ? AND review_status = 'pending'", (nid,))
        rules = policy_service.load_rules(conn, nid)
        conn.execute(
            "INSERT INTO approvals (run_id, policy_version, policy_digest, snapshot_hash, objective, destination, reviewer, "
            "role, approved_at, note, valid, standing_json) VALUES (?, ?, ?, ?, ?, ?, 'x', 'x', 'x', 'forged', 1, ?)",
            (nid, run["policy_version"], policy_service.policy_digest(run, rules), run["snapshot_hash"], run["objective"],
             "SQLite · churn_analytics", json.dumps({"from_run": oid, "plan_digest": given["plan_digest"],
                                                      "scope_digest": given["scope_digest"], "given_by": given["by"],
                                                      "given_at": given["at"]})))
        conn.execute("UPDATE runs SET state = 'APPROVED' WHERE id = ?", (nid,))
    r = client.post(f"/api/runs/{nid}/transform", json={})
    assert r.status_code == 409 and error_code(r) == "STALE_APPROVAL" and "does not cover this plan" in r.json()["detail"]["message"]
    assert written() == ({oid}, 50)

    # a person reviews the drifted plan and approves it; the standing approval, given for the old scope, ends
    assert client.post(f"/api/runs/{nid}/revise").status_code == 200
    pol = accept_reviews(client, nid)
    assert client.post(f"/api/runs/{nid}/approve", json={"policy_version": pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{nid}/transform", json={"auto_publish": True}).status_code == 200
    new = finished(client, nid)
    assert new["state"] == "PUBLISHED" and new["approval"]["standing"] is None and written() == ({nid}, 56)
    assert new["standing_approval"] is None
    old = client.get(f"/api/runs/{oid}").json()["standing_approval"]
    assert old["enabled"] is False and "different scope" in old["ended"]


def test_drift_names_new_and_removed_columns_and_changed_findings():
    from app.policies import PolicyContext

    def r(table, column, info_type, scope="COLUMN", action="MASK", needs_review=False, review_status="none"):
        return {"id": f"{table}.{column}.{info_type}", "table": table, "column": column, "info_type": info_type,
                "scope": scope, "action": action, "needs_review": needs_review, "review_status": review_status,
                "rationale": None, "severity": "HIGH", "coarse": False, "col_type": "TEXT", "findings": 1, "records": 1,
                "recommended_action": action, "certainty": "high", "provenance": "rule", "evidence": "", "explanation": "",
                "sample_masked": []}

    ctx = PolicyContext(objective="churn_analytics", allow_email_recovery=True, relationships=[], table_count=1)
    approved = [r("t", "email", "EMAIL_ADDRESS", action="ENCRYPT"), r("t", "phone", "PHONE_NUMBER"),
                r("t", "notes", "FREE_TEXT", action="RETAIN"), r("t", "notes", "EMAIL_ADDRESS", scope="SPAN"),
                r("t", "plan", "NON_SENSITIVE", action="RETAIN")]
    assert refresh.compute_drift(approved, [dict(x) for x in approved], ctx) == []
    found = [r("t", "email", "EMAIL_ADDRESS", action="ENCRYPT"),                     # unchanged
             r("t", "notes", "FREE_TEXT", action="RETAIN"),
             r("t", "notes", "IP_ADDRESS", scope="SPAN"),                           # new kind of data in a known column
             r("t", "plan", "NON_SENSITIVE", action="RETAIN"),
             r("t", "passport_no", "PASSPORT_NUMBER"),                              # new sensitive column
             r("t", "segment", "NON_SENSITIVE", action="RETAIN")]                   # new column without findings
    drift = {(d["kind"], d["column"], d["info_type"]) for d in refresh.compute_drift(approved, found, ctx)}
    assert drift == {("new_column", "passport_no", "PASSPORT_NUMBER"), ("new_column", "segment", "NON_SENSITIVE"),
                     ("column_removed", "phone", None), ("new_info_type", "notes", "IP_ADDRESS"),
                     ("info_type_gone", "notes", "EMAIL_ADDRESS")}
    moved = [dict(x) for x in approved]
    moved[0] = r("t", "email", "EMAIL_ADDRESS", scope="SPAN", action="ENCRYPT")
    assert [(d["kind"], d["column"]) for d in refresh.compute_drift(approved, moved, ctx)] == [("scope_changed", "email")]


def test_standing_approval_withdrawn_during_the_write_stops_the_refresh_before_it_is_published(client):
    origin = published(client)
    oid = origin["id"]
    assert client.post(f"/api/runs/{oid}/standing-approval", json={"enabled": True}).status_code == 200
    grow(client, NO_DRIFT)
    gate, entered = threading.Event(), threading.Event()

    def hook(run_id, stage):
        if stage == "transform":
            entered.set()
            gate.wait(20)

    jobs.chunk_hook = hook
    nid = start(client, oid)["id"]
    assert entered.wait(30)                                # approved under the standing approval, now transforming
    try:
        mid = client.get(f"/api/runs/{nid}").json()
        assert mid["state"] == "TRANSFORMING" and mid["approval"]["standing"]["from_run"] == oid
        assert client.post(f"/api/runs/{oid}/standing-approval", json={"enabled": False}).status_code == 200
    finally:
        jobs.chunk_hook = None
        gate.set()
    new = finished(client, nid)
    assert new["state"] == "VALIDATION_FAILED" and new["refresh"]["status"] == "validation_failed"
    val = client.get(f"/api/runs/{nid}/validation").json()
    failed = [c for c in val["checks"] if c["status"] == "fail"]
    assert [c["id"] for c in failed] == ["approval_binding"] and "switched off" in failed[0]["detail"]
    assert written() == ({oid}, 50)                        # nothing was published
    r = client.post(f"/api/runs/{nid}/publish", json={"confirm": True})
    assert r.status_code == 409
    r = client.post(f"/api/runs/{nid}/retry")              # and a retry cannot get around it
    assert r.status_code == 409 and error_code(r) == "STALE_APPROVAL"
    assert written() == ({oid}, 50)


# ───────────────────────── schedule ─────────────────────────

def test_scheduler_tick_starts_due_refreshes_that_have_a_standing_approval_and_skips_the_others(client, monkeypatch):
    assert refresh.scheduler_enabled() is False                                   # never on its own under pytest
    monkeypatch.setenv("DATASHIELD_SCHEDULER", "1")
    assert refresh.scheduler_enabled() is True
    monkeypatch.setenv("DATASHIELD_SCHEDULER", "0")
    assert refresh.scheduler_enabled() is False and refresh.start_scheduler() is False

    covered = published(client, dataset="covered")
    uncovered = published(client, dataset="uncovered")
    cid, uid = covered["id"], uncovered["id"]
    assert client.post(f"/api/runs/{cid}/standing-approval", json={"enabled": True}).status_code == 200
    assert client.post(f"/api/runs/{cid}/schedule", json={"every": "weekly"}).status_code == 422
    draft = client.post("/api/runs", json={"source_id": "seeded", "objective": "churn_analytics",
                                           "destination": {"type": "sqlite", "dataset": "draft"}}).json()
    r = client.post(f"/api/runs/{draft['id']}/schedule", json={"every": "hourly"})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    r = client.post(f"/api/runs/{draft['id']}/standing-approval", json={"enabled": True})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    r = client.post(f"/api/runs/{draft['id']}/refresh")
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"

    for rid in (cid, uid):
        r = client.post(f"/api/runs/{rid}/schedule", json={"every": "hourly"})
        assert r.status_code == 200 and r.json()["schedule"]["every"] == "hourly"
        due = datetime.strptime(r.json()["schedule"]["next_run_at"], "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)
        assert timedelta(minutes=59) < due - datetime.now(timezone.utc) <= timedelta(hours=1)
    now = datetime.now(timezone.utc)
    assert refresh.scheduler_tick(now) == []                                      # nothing is due yet
    assert client.get("/api/runs").json()["runs"][0]["id"] == draft["id"]         # and no run was created

    later = now + timedelta(hours=2)
    grow(client, NO_DRIFT)
    done = {d["run_id"]: d for d in refresh.scheduler_tick(later)}
    assert done[cid]["action"] == "started" and done[uid] == {"run_id": uid, "action": "skipped",
                                                              "reason": "no_standing_approval"}
    nid = done[cid]["new_run_id"]
    new = finished(client, nid)
    assert new["state"] == "PUBLISHED" and new["refresh"]["trigger"] == "schedule" and new["actor"] == "Scheduler"
    assert new["refresh"]["standing_approval"] is True and new["approval"]["reviewer"] == "Privacy Office"
    assert written("covered") == ({nid}, 54) and written("uncovered") == ({uid}, 50)
    started = next(e for e in audit_of(client, nid) if e["type"] == "refresh.started")
    assert started["actor"] == "Scheduler" and "by the schedule" in started["message"]

    # the schedule moved to the new copy, one interval after the tick that started the refresh
    assert new["schedule"]["every"] == "hourly" and new["schedule"]["last_result"] == "published"
    next_due = datetime.strptime(new["schedule"]["next_run_at"], "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)
    assert abs(next_due - (later + timedelta(hours=1))) < timedelta(seconds=1)
    assert client.get(f"/api/runs/{cid}").json()["schedule"]["every"] == "off"
    skipped = client.get(f"/api/runs/{uid}").json()
    assert skipped["schedule"]["last_result"] == "skipped_no_standing_approval" and skipped["schedule"]["last_run_at"] is None
    assert skipped["refreshed_by"] is None

    # same moment again: the moved schedule is not due, the uncovered one is still skipped; nothing new starts
    again = refresh.scheduler_tick(later)
    assert again == [{"run_id": uid, "action": "skipped", "reason": "no_standing_approval"}]
    with meta() as conn:
        assert conn.execute("SELECT COUNT(*) FROM runs WHERE refreshed_from IS NOT NULL").fetchone()[0] == 1

    # switching a schedule off stops it
    assert client.post(f"/api/runs/{uid}/schedule", json={"every": "off"}).json()["schedule"]["next_run_at"] is None
    assert client.post(f"/api/runs/{nid}/schedule", json={"every": "off"}).json()["schedule"]["every"] == "off"
    assert refresh.scheduler_tick(later + timedelta(days=3)) == []


# ───────────────────────── one at a time ─────────────────────────

def test_a_refresh_cannot_start_while_one_is_running(client):
    client.patch("/api/settings", json={"chunk_size": 50})
    origin = published(client)
    oid = origin["id"]
    gate, entered = threading.Event(), threading.Event()

    def hook(run_id, stage):
        entered.set()
        gate.wait(20)

    jobs.chunk_hook = hook
    first = start(client, oid)
    assert entered.wait(20)
    try:
        assert client.get(f"/api/runs/{first['id']}").json()["refresh"]["status"] == "running"
        r = client.post(f"/api/runs/{oid}/refresh")
        assert r.status_code == 409 and error_code(r) == "REFRESH_RUNNING"
        assert r.json()["detail"]["extra"] == {"run_id": first["id"]}
        r = client.post(f"/api/runs/{oid}/revise")                               # nor can the copy be reopened meanwhile
        assert r.status_code == 409 and error_code(r) == "RUN_BUSY"
        with meta() as conn:
            assert conn.execute("SELECT COUNT(*) FROM runs WHERE refreshed_from = ?", (oid,)).fetchone()[0] == 1
    finally:
        jobs.chunk_hook = None
        gate.set()
    done = finished(client, first["id"])
    assert done["state"] == "AWAITING_APPROVAL" and done["refresh"]["status"] == "needs_review"
    # once it has stopped (here: waiting for a person) another one may be started
    second = finished(client, start(client, oid)["id"])
    assert second["id"] != first["id"] and second["state"] == "AWAITING_APPROVAL"
    assert client.get(f"/api/runs/{oid}").json()["refreshed_by"] == second["id"]
