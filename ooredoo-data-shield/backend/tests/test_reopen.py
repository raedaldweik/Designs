"""Changing a written copy: a published run is reopened, changed, approved again and rewritten.

The copy that is already in the destination stays in place, and readable, until the rewrite is published."""
import io
import sqlite3
import threading
import zipfile

from app import jobs
from app.config import get_config
from app.db import meta

from .helpers import error_code, policy, published, rule, wait_run

P = "churn_analytics__"


def dest_conn():
    return sqlite3.connect(str(get_config().protected_db))


def emails(conn) -> list[str]:
    return [r[0] for r in conn.execute(f'SELECT email FROM "{P}customer_profiles" WHERE email IS NOT NULL ORDER BY rowid')]


def exported_profiles(client, run_id: str) -> str:
    """customer_profiles.csv from the CSV export of the copy this run has in the destination."""
    r = client.get(f"/api/runs/{run_id}/export", params={"format": "csv"})
    assert r.status_code == 200, r.text
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        return zf.read("customer_profiles.csv").decode("utf-8")


def manifest(conn) -> list[tuple]:
    return conn.execute("SELECT source_table, run_id, policy_version, rows, published_at FROM _ds_manifest "
                        "WHERE dataset = 'churn_analytics' ORDER BY source_table").fetchall()


def test_published_run_is_reopened_changed_approved_again_and_rewritten(client):
    run = published(client)
    rid, v1 = run["id"], run["policy_version"]
    first = run["stats"]["publish"]
    assert run["previous_publication"] is None and run["approval"]["policy_version"] == v1
    before = emails(dest_conn())
    assert before and all(e.startswith("enc:v1:") for e in before)
    first_manifest = manifest(dest_conn())
    first_validation = client.get(f"/api/runs/{rid}/validation").json()
    assert first_validation["attempt"] == 1 and len(first_validation["checks"]) == 16

    # editing the plan of a written copy directly stays refused: reopening is one explicit step
    pol = policy(client, rid)
    email = rule(pol, "customer_profiles", "email")
    r = client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": email["id"], "action": "REDACT"}]})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE" and "Reopen the plan" in r.json()["detail"]["message"]
    r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "MASK"})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    assert client.get(f"/api/runs/{rid}").json()["state"] == "PUBLISHED"

    # ── reopen ──
    r = client.post(f"/api/runs/{rid}/revise")
    assert r.status_code == 200, r.text
    run = r.json()
    assert run["state"] == "AWAITING_APPROVAL" and run["policy_version"] == v1          # same plan
    assert run["approval"] is None                                                      # the first approval is gone
    assert run["previous_publication"] == {"published_at": first["published_at"], "policy_version": v1, "rows": 525,
                                           "tables": 5, "in_place": True}
    assert run["stats"]["publish"] is None and run["stats"]["transform"] is None
    assert run["stats"]["validation"] == {"status": "not_run", "passed": 0, "failed": 0, "warnings": 0, "total": 0}
    assert [s["status"] for s in run["stages"]] == ["completed"] * 3 + ["needs_review", "queued", "queued"]
    assert f"written under v{v1} stays in place" in run["stages"][5]["detail"]
    assert f"written under v{v1} stays in place" in run["waiting_on"]["message"]
    assert client.get(f"/api/runs/{rid}/validation").json()["checks"] == []            # nothing of the first write leaks
    assert not get_config().staging_dir.joinpath(f"{rid}.sqlite").exists()
    with meta() as conn:
        assert [r["valid"] for r in conn.execute("SELECT valid FROM approvals WHERE run_id = ?", (rid,))] == [0]
    # the approval of the first write no longer authorises anything
    r = client.post(f"/api/runs/{rid}/transform", json={})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    assert client.post(f"/api/runs/{rid}/publish", json={"confirm": True}).status_code == 409
    audit = client.get(f"/api/runs/{rid}/audit").json()["events"]
    revised = [e for e in audit if e["type"] == "policy.revised"]
    assert len(revised) == 1 and "reopened from a written copy" in revised[0]["message"]
    assert "stays in place" in revised[0]["message"] and revised[0]["counts"]["rows_in_place"] == 525
    events = client.get(f"/api/runs/{rid}/events/list").json()["events"]
    assert events[-1]["type"] == "policy.reopened" and "stays in place" in events[-1]["message"]

    # ── the first copy is still the publication, and still served ──
    def first_copy_is_served(label):
        assert emails(dest_conn()) == before, label
        assert manifest(dest_conn()) == first_manifest, label
        view = client.get(f"/api/runs/{rid}/destination").json()
        assert view["published"] is True and view["under_revision"] is True, label
        assert view["publish"]["published_at"] == first["published_at"] and view["publish"]["policy_version"] == v1
        assert view["publish"]["rows"] == 525 and view["preview"]["total_rows"] == 50
        assert all(t["published_rows"] == t["source_rows"] for t in view["tables"])
        cols = {c["name"]: c["action"] for c in view["preview"]["columns"]}
        assert cols["email"] == "ENCRYPT", label                    # labelled with the method it was written with
        assert all(e["available"] for e in view["exports"])
        export = exported_profiles(client, rid)
        assert "enc:v1:" in export and "[REDACTED]" not in export, label
        for params in ({}, {"run_id": rid}):
            churn = client.get("/api/analytics/churn", params=params).json()
            assert churn["available"] is True and churn["run_id"] == rid and churn["kpis"]["customers"] == 50, label
        assert client.get("/api/graph").json()["available"] is True, label
        assert client.get(f"/api/runs/{rid}/risk").json()["available"] is True, label

    first_copy_is_served("reopened")

    # ── change one column's method ──
    pol = policy(client, rid)
    assert pol["editable"] is True and pol["approval"] is None
    r = client.patch(f"/api/runs/{rid}/policy", json={"changes": [
        {"rule_id": email["id"], "action": "REDACT", "rationale": "Recovery is not needed any more."}]})
    assert r.status_code == 200 and r.json()["version"] == v1 + 1
    first_copy_is_served("edited")
    r = client.post(f"/api/runs/{rid}/approve", json={"policy_version": v1})
    assert r.status_code == 409 and error_code(r) == "STALE_POLICY_VERSION"
    r = client.post(f"/api/runs/{rid}/approve", json={"policy_version": v1 + 1, "note": "second write"})
    assert r.status_code == 200 and r.json()["approval"]["policy_version"] == v1 + 1
    first_copy_is_served("approved")

    # ── rewrite: transform and validate the new plan; the first copy stays until the publish ──
    assert client.post(f"/api/runs/{rid}/transform", json={}).status_code == 200
    run = wait_run(client, rid)
    assert run["state"] == "READY_TO_PUBLISH", client.get(f"/api/runs/{rid}/validation").json()
    assert run["previous_publication"]["in_place"] is True and run["stats"]["publish"] is None
    first_copy_is_served("validated")
    val = client.get(f"/api/runs/{rid}/validation").json()
    assert val["attempt"] == 2 and val["status"] == "passed" and len(val["checks"]) == 16
    assert all(c["status"] == "pass" for c in val["checks"])
    binding = next(c for c in val["checks"] if c["id"] == "approval_binding")
    assert f"Approval v{v1 + 1}" in binding["detail"]

    assert client.post(f"/api/runs/{rid}/publish", json={"confirm": True}).status_code == 200
    run = wait_run(client, rid)
    assert run["state"] == "PUBLISHED" and run["previous_publication"] is None
    assert run["policy_version"] == v1 + 1 and run["approval"]["policy_version"] == v1 + 1
    assert run["stats"]["publish"]["rows"] == 525 and run["stats"]["publish"]["published_at"] > first["published_at"]
    assert [s["status"] for s in run["stages"]] == ["completed"] * 6

    # the protected table holds the new representation and the old one is gone
    dst = dest_conn()
    after = emails(dst)
    assert len(after) == len(before) and set(after) == {"[REDACTED]"}
    blob = "\n".join("|".join("" if v is None else str(v) for v in row)
                     for row in dst.execute(f'SELECT * FROM "{P}customer_profiles"'))
    assert "enc:v1:" not in blob
    second_manifest = manifest(dst)
    assert len(second_manifest) == 5 and {m[1] for m in second_manifest} == {rid}
    assert {m[2] for m in second_manifest} == {v1 + 1} and all(m[4] > first["published_at"] for m in second_manifest)
    assert dst.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name LIKE 'churn_analytics__%'").fetchone()[0] == 5
    view = client.get(f"/api/runs/{rid}/destination").json()
    assert view["published"] is True and view["under_revision"] is False and view["publish"]["policy_version"] == v1 + 1
    assert view["publish"]["transaction"].endswith("_2") and view["publish"]["idempotent_replay"] is False
    assert {c["name"]: c["action"] for c in view["preview"]["columns"]}["email"] == "REDACT"
    export = exported_profiles(client, rid)
    assert "enc:v1:" not in export and "[REDACTED]" in export
    passport = client.get(f"/api/runs/{rid}/metadata").json()
    assert passport["policy"]["version"] == v1 + 1 and passport["destination"]["published"] is True
    profile = next(t for t in passport["tables"] if t["name"] == "customer_profiles")
    assert next(c for c in profile["columns"] if c["name"] == "email")["method"] == "REDACT"
    with meta() as conn:
        approvals = conn.execute("SELECT policy_version, valid FROM approvals WHERE run_id = ? ORDER BY id", (rid,)).fetchall()
        assert [(a["policy_version"], a["valid"]) for a in approvals] == [(v1, 0), (v1 + 1, 1)]
        assert conn.execute("SELECT COUNT(*) FROM publish_results WHERE run_id = ?", (rid,)).fetchone()[0] == 1


def test_revise_is_refused_while_a_job_is_running_and_for_a_replaced_copy(client):
    run = published(client)
    rid = run["id"]
    assert client.post(f"/api/runs/{rid}/revise").status_code == 200

    # second write: while the transformation job runs the plan cannot be reopened or edited
    pol = policy(client, rid)
    assert client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]}).status_code == 200
    gate, entered = threading.Event(), threading.Event()

    def hook(run_id, stage):
        entered.set()
        gate.wait(20)

    jobs.chunk_hook = hook
    assert client.post(f"/api/runs/{rid}/transform", json={}).status_code == 200
    assert entered.wait(20)
    try:
        assert jobs.is_running(rid)
        r = client.post(f"/api/runs/{rid}/revise")
        assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
        email = rule(pol, "customer_profiles", "email")
        r = client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": email["id"], "action": "REDACT"}]})
        assert r.status_code == 409
        mid = client.get(f"/api/runs/{rid}").json()
        assert mid["state"] == "TRANSFORMING" and mid["previous_publication"]["in_place"] is True
        assert client.get(f"/api/runs/{rid}/destination").json()["published"] is True     # the first copy, still served
    finally:
        jobs.chunk_hook = None
        gate.set()
    assert wait_run(client, rid)["state"] == "READY_TO_PUBLISH"
    assert client.post(f"/api/runs/{rid}/publish", json={"confirm": True}).status_code == 200
    assert wait_run(client, rid)["state"] == "PUBLISHED"

    # a copy that a later run replaced in the same dataset cannot be reopened: it is not the publication any more
    newer = published(client)
    r = client.post(f"/api/runs/{rid}/revise")
    assert r.status_code == 409 and error_code(r) == "NOT_CURRENT_COPY"
    assert client.get(f"/api/runs/{rid}").json()["state"] == "PUBLISHED"
    assert client.post(f"/api/runs/{newer['id']}/revise").status_code == 200


def test_failed_rewrite_leaves_the_first_copy_in_place(client):
    """A rewrite that does not pass validation publishes nothing; the earlier copy stays the publication."""
    run = published(client)
    rid = run["id"]
    first = run["stats"]["publish"]["published_at"]
    before = emails(dest_conn())
    client.patch("/api/settings", json={"fault_injection_enabled": True})
    assert client.post(f"/api/runs/{rid}/revise").status_code == 200
    pol = policy(client, rid)
    assert client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{rid}/transform", json={"inject_fault": True}).status_code == 200
    run = wait_run(client, rid)
    assert run["state"] == "VALIDATION_FAILED" and run["previous_publication"]["in_place"] is True
    assert client.post(f"/api/runs/{rid}/publish", json={"confirm": True}).status_code == 409
    assert emails(dest_conn()) == before
    view = client.get(f"/api/runs/{rid}/destination").json()
    assert view["published"] is True and view["under_revision"] is True and view["publish"]["published_at"] == first
    assert client.get("/api/analytics/churn").json()["available"] is True
