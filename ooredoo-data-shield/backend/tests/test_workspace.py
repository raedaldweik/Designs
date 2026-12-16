"""The one-screen flow: auto-recommend → live preview → pick a method → approve & write → passport."""
import json
import sqlite3
import time

from app.config import get_config
from app.transforms import crypto
from app.transforms.masking import mask_text

from .helpers import (accept_reviews, approved, awaiting, create_run, error_code, policy, published, rule, scanned,
                      wait_run, wait_state)
from .test_upload import sample_bytes, upload

TERMINAL = ("PUBLISHED", "VALIDATION_FAILED", "FAILED", "CANCELLED")


def source_conn():
    return sqlite3.connect(str(get_config().source_db))


def dest_conn():
    return sqlite3.connect(str(get_config().protected_db))


def events(client, rid):
    return client.get(f"/api/runs/{rid}/events/list").json()["events"]


def audit_types(client, rid):
    return [e["type"] for e in client.get(f"/api/runs/{rid}/audit").json()["events"]]


# ───────────────────────── flow shortcuts ─────────────────────────

def test_auto_recommend_chains_the_plan_after_the_scan(client):
    run = create_run(client, options={"auto_recommend": True})
    rid = run["id"]
    assert run["state"] == "SOURCE_READY"
    assert client.post(f"/api/runs/{rid}/scan").status_code == 200
    run = wait_state(client, rid, "AWAITING_APPROVAL")
    assert run["policy_version"] == 1 and run["waiting_on"]["actor"] == "analyst"
    types = [e["type"] for e in events(client, rid)]
    assert types.index("scan.completed") < types.index("policy.proposed") < types.index("review.required")
    assert policy(client, rid)["rules"]
    r = client.post(f"/api/runs/{rid}/recommend")                       # already done: cannot be repeated
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"

    # without the option the run waits for the analyst after the scan, exactly as before
    plain = scanned(client, dataset="plain")
    time.sleep(0.2)
    assert client.get(f"/api/runs/{plain['id']}").json()["state"] == "SCANNED"
    assert plain["waiting_on"]["cta"] == {"action": "recommend", "label": "Generate recommendations"}


def test_approve_and_write_publishes_automatically_after_validation(client):
    run = approved(client)
    rid = run["id"]
    r = client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True})
    assert r.status_code == 200 and r.json()["state"] == "TRANSFORMING"
    run = wait_state(client, rid, TERMINAL)
    assert run["state"] == "PUBLISHED" and run["stats"]["publish"]["rows"] == 525
    assert run["stats"]["validation"]["status"] == "passed" and run["stats"]["validation"]["failed"] == 0
    trail = client.get(f"/api/runs/{rid}/audit").json()["events"]
    types = [e["type"] for e in trail]
    assert types.index("validation.passed") < types.index("publish.authorised") < types.index("publish.completed")
    authorised = next(e for e in trail if e["type"] == "publish.authorised")
    assert "authorised together with the approval" in authorised["message"] and authorised["policy_version"] == run["policy_version"]
    r = client.post(f"/api/runs/{rid}/publish", json={"confirm": True})     # still idempotent
    assert r.status_code == 200 and client.get(f"/api/runs/{rid}/destination").json()["publish"]["idempotent_replay"] is True
    assert dest_conn().execute('SELECT COUNT(*) FROM "churn_analytics__customer_profiles"').fetchone()[0] == 50


def test_auto_publish_never_bypasses_a_failed_validation(client):
    run = approved(client)
    rid = run["id"]
    client.patch("/api/settings", json={"fault_injection_enabled": True})
    r = client.post(f"/api/runs/{rid}/transform", json={"inject_fault": True, "auto_publish": True})
    assert r.status_code == 200
    run = wait_state(client, rid, TERMINAL)
    assert run["state"] == "VALIDATION_FAILED" and run["stats"]["publish"] is None
    assert "publish.authorised" not in audit_types(client, rid)
    assert not get_config().protected_db.exists() or dest_conn().execute(
        "SELECT COUNT(*) FROM sqlite_master WHERE name LIKE 'churn_analytics__%'").fetchone()[0] == 0
    # a clean retry keeps what the analyst authorised and completes the write
    assert client.post(f"/api/runs/{rid}/retry").status_code == 200
    run = wait_state(client, rid, ("PUBLISHED", "FAILED", "CANCELLED"))
    assert run["state"] == "PUBLISHED" and "publish.authorised" in audit_types(client, rid)


# ───────────────────────── one method for everything ─────────────────────────

def test_apply_all_sets_one_method_everywhere_and_stays_approvable(client):
    run = awaiting(client)
    rid = run["id"]
    pol = policy(client, rid)
    sensitive, pending = pol["summary"]["sensitive_rules"], pol["summary"]["unresolved"]
    assert pending == 3
    r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "RECOMMENDED"})
    assert r.status_code == 200 and r.json()["version"] == pol["version"]                 # nothing to change: no new version

    version = pol["version"]
    for method in ("HASH", "MASK", "ENCRYPT"):
        r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": method})
        assert r.status_code == 200, r.text
        after = r.json()
        version += 1
        assert after["version"] == version                                                # exactly one new version
        assert after["summary"]["actions"] == {a: (sensitive if a == method else 0) for a in after["summary"]["actions"]}
        assert after["summary"]["unresolved"] == pending                                  # reviews are not touched
        assert all(x["action"] == "RETAIN" for x in after["rules"] if x["info_type"] in ("NON_SENSITIVE", "FREE_TEXT"))
        join = next(c for c in after["checks"] if c["id"] == "join_consistency")
        assert join["status"] == ("warn" if method == "MASK" else "pass")
        assert after["can_approve"] is False and len(after["blocking"]) == 1              # only the pending reviews block
    for bad in ("RETAIN", "REDACT", "everything", ""):
        r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": bad})
        assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR"

    # once the uncertain findings are reviewed, every choice is approvable
    reviewed = accept_reviews(client, rid)
    for method in ("HASH", "MASK", "ENCRYPT", "RECOMMENDED"):
        after = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": method}).json()
        assert after["can_approve"] is True and after["blocking"] == [] and after["summary"]["unresolved"] == 0, method
    assert after["summary"]["overrides"] == 0 and after["version"] > reviewed["version"]
    assert rule(after, "customer_profiles", "email")["action"] == "ENCRYPT"
    assert "policy.applied_all" in audit_types(client, rid)

    # RECOMMENDED also restores a non-sensitive field the analyst had changed
    plan = rule(after, "customer_profiles", "subscription_plan")
    client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": plan["id"], "action": "MASK"}]})
    hashed = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "HASH"}).json()
    assert rule(hashed, "customer_profiles", "subscription_plan")["action"] == "MASK"     # not a sensitive rule
    restored = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "RECOMMENDED"}).json()
    assert rule(restored, "customer_profiles", "subscription_plan")["action"] == "RETAIN"


def test_apply_all_invalidates_an_approval_and_is_refused_once_published(client):
    run = approved(client)
    rid = run["id"]
    r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "HASH"})
    assert r.status_code == 200 and r.json()["state"] == "AWAITING_APPROVAL" and r.json()["approval"] is None
    r = client.post(f"/api/runs/{rid}/transform", json={})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    done = published(client, dataset="other")
    r = client.post(f"/api/runs/{done['id']}/policy/apply-all", json={"action": "MASK"})
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    assert client.post("/api/runs/run_nope/policy/apply-all", json={"action": "MASK"}).status_code == 404


def test_encrypting_everything_keeps_joins_and_is_recoverable(client):
    run = awaiting(client)
    rid = run["id"]
    client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "ENCRYPT"})
    pol = accept_reviews(client, rid)
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True})
    run = wait_state(client, rid, TERMINAL)
    val = client.get(f"/api/runs/{rid}/validation").json()
    assert run["state"] == "PUBLISHED", val
    checks = {c["id"]: c for c in val["checks"]}
    for check_id in ("encryption_roundtrip", "referential_integrity", "join_counts", "pk_uniqueness", "residual_rescan"):
        assert checks[check_id]["status"] == "pass", checks[check_id]
    assert "AES-SIV" in checks["encryption_roundtrip"]["label"]

    src, dst = source_conn(), dest_conn()
    P = "churn_analytics__"
    raw = [r[0] for r in src.execute("SELECT subscriber_id FROM customer_profiles ORDER BY rowid")]
    out = [r[0] for r in dst.execute(f'SELECT subscriber_id FROM "{P}customer_profiles" ORDER BY rowid')]
    assert all(o.startswith("enc:v1d:k1:") for o in out) and len(set(out)) == len(set(raw))
    assert [crypto.decrypt_value(o) for o in out] == raw                                   # recoverable with the key
    assert out[0] == crypto.encrypt_deterministic(raw[0])                                  # deterministic: equal in → equal out
    for t in ("billing_transactions", "network_usage", "support_tickets", "device_inventory"):
        joined_src = src.execute(f"SELECT COUNT(*) FROM {t} c JOIN customer_profiles p USING (subscriber_id)").fetchone()[0]
        joined_dst = dst.execute(f'SELECT COUNT(*) FROM "{P}{t}" c JOIN "{P}customer_profiles" p USING (subscriber_id)').fetchone()[0]
        assert joined_src == joined_dst > 0                                                # joins survive under ENCRYPT
    # non-key fields use randomised AES-256-GCM: equal values do not look equal
    names = [r[0] for r in dst.execute(f'SELECT full_name FROM "{P}customer_profiles"')]
    assert all(n.startswith("enc:v1:k1:") for n in names) and len(set(names)) == len(names)
    regions = [r[0] for r in dst.execute(f'SELECT region FROM "{P}customer_profiles"')]
    assert len(set(regions)) == len(regions) > len({r[0] for r in src.execute("SELECT region FROM customer_profiles")})

    passport = client.get(f"/api/runs/{rid}/metadata").json()
    cols = {c["name"]: c for c in passport["tables"][0]["columns"]}
    assert cols["subscriber_id"] == {**cols["subscriber_id"], "method": "ENCRYPT", "joinable": True, "reversible": True}
    assert "AES-SIV" in cols["subscriber_id"]["output_format"]
    assert cols["full_name"] == {**cols["full_name"], "method": "ENCRYPT", "joinable": False, "reversible": True}


# ───────────────────────── live preview ─────────────────────────

def test_preview_is_unavailable_until_a_plan_exists(client):
    run = create_run(client)
    rid = run["id"]
    empty = client.get(f"/api/runs/{rid}/preview").json()
    assert empty == {"mode": "preview", "available": False, "table": "customer_profiles",
                     "tables": [t["name"] for t in run["tables"]], "page": 1, "page_size": 12, "total_rows": 50,
                     "revealed": False, "policy_version": 0, "columns": [], "rows": []}
    client.post(f"/api/runs/{rid}/scan")
    wait_run(client, rid)
    assert client.get(f"/api/runs/{rid}/preview").json()["available"] is False       # scanned, but no plan yet
    r = client.get(f"/api/runs/{rid}/metadata")
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"
    assert client.get("/api/runs/run_nope/preview").status_code == 404


def test_preview_is_a_real_dry_run_that_writes_nothing(client):
    run = awaiting(client)
    rid = run["id"]
    before_events, before_audit = len(events(client, rid)), len(audit_types(client, rid))
    started = time.perf_counter()
    r = client.get(f"/api/runs/{rid}/preview", params={"table": "customer_profiles"})
    elapsed = time.perf_counter() - started
    assert r.status_code == 200 and elapsed < 1.0
    pv = r.json()
    assert pv["mode"] == "preview" and pv["available"] and pv["policy_version"] == 1 and pv["revealed"] is False
    assert (pv["page"], pv["page_size"], pv["total_rows"], len(pv["rows"])) == (1, 12, 50, 12)
    assert [row["row_id"] for row in pv["rows"]] == list(range(1, 13))
    # nothing was written and nothing was logged
    assert not (get_config().staging_dir / f"{rid}.sqlite").exists() and not get_config().protected_db.exists()
    assert len(events(client, rid)) == before_events and len(audit_types(client, rid)) == before_audit

    cols = {c["name"]: c for c in pv["columns"]}
    assert [c["name"] for c in pv["columns"]][:4] == ["subscriber_id", "full_name", "mobile_number", "email"]
    sub = cols["subscriber_id"]
    assert (sub["scope"], sub["action"], sub["recommended"], sub["join_key"], sub["severity"]) == ("COLUMN", "HASH", "HASH", True, "MEDIUM")
    assert sub["rules"][0]["allowed"] == ["HASH", "MASK", "ENCRYPT", "REDACT"] and sub["rules"][0]["findings"] == 50
    assert set(sub["rules"][0]) == {"id", "info_type", "action", "recommended_action", "findings", "needs_review",
                                    "review_status", "allowed", "explanation"}
    assert cols["full_name"]["join_key"] is False and cols["full_name"]["action"] == "MASK"
    assert cols["email"]["action"] == "ENCRYPT" and "AES-256-GCM" in cols["email"]["output_type"]
    region = cols["region"]
    assert region["needs_review"] and region["action"] == "RETAIN" and "RETAIN" in region["rules"][0]["allowed"]
    plan = cols["subscription_plan"]
    assert (plan["scope"], plan["info_types"], plan["rules"], plan["examples"], plan["action"]) == ("NONE", [], [], None, "RETAIN")

    # every example is the first real value of the page under each of the three methods
    src = source_conn()
    first = src.execute("SELECT subscriber_id, full_name, mobile_number, email FROM customer_profiles ORDER BY rowid LIMIT 1").fetchone()
    assert sub["examples"] == {
        "original_masked": "S••-•••••",
        "HASH": crypto.shorten_token(crypto.pseudonym("sub", first[0])),
        "MASK": "SUB-*****",
        "ENCRYPT": crypto.shorten_token(crypto.encrypt_deterministic(first[0])),          # join key → deterministic
    }
    name = cols["full_name"]["examples"]
    assert name["MASK"] == mask_text("PERSON_NAME", first[1]) and name["HASH"].startswith("psn:v1:generic:")
    assert name["ENCRYPT"].startswith("enc:v1:k1:") and name["ENCRYPT"].endswith("…")
    assert first[1] not in json.dumps(pv) and first[3] not in json.dumps(pv)                # originals are masked by default

    row = pv["rows"][0]
    assert row["original"][1]["masked"] and "•" in row["original"][1]["value"]
    assert row["protected"][0] == {"value": crypto.pseudonym("sub", first[0]),
                                   "display": crypto.shorten_token(crypto.pseudonym("sub", first[0])), "action": "HASH",
                                   "tokens": [{"start": 0, "end": 22, "action": "HASH", "info_type": "CUSTOM_SUBSCRIBER_ID"}]}
    assert row["protected"][1]["value"] == mask_text("PERSON_NAME", first[1]) and row["protected"][1]["action"] == "MASK"
    assert crypto.decrypt_value(row["protected"][3]["value"]) == first[3]                   # a real envelope, not a mock-up
    assert row["protected"][7] == {"value": row["original"][7]["value"], "display": row["original"][7]["value"],
                                   "action": "RETAIN", "tokens": []}

    # changing the method changes the preview at once
    phone = cols["mobile_number"]["rules"][0]
    client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": phone["id"], "action": "HASH"}]})
    pv2 = client.get(f"/api/runs/{rid}/preview", params={"table": "customer_profiles", "page": 2, "page_size": 5}).json()
    assert pv2["policy_version"] == 2 and [r["row_id"] for r in pv2["rows"]] == [6, 7, 8, 9, 10]
    col2 = next(c for c in pv2["columns"] if c["name"] == "mobile_number")
    assert col2["action"] == "HASH" and col2["recommended"] == "MASK"
    cells = [r["protected"][2] for r in pv2["rows"] if r["protected"][2]["value"] is not None]
    assert cells and all(c["action"] == "HASH" and c["value"].startswith("psn:v1:phone:") for c in cells)

    # reveal is explicit and audited
    shown = client.get(f"/api/runs/{rid}/preview", params={"reveal": "true", "page_size": 2}).json()
    assert shown["revealed"] and shown["rows"][0]["original"][1] == {**shown["rows"][0]["original"][1], "value": first[1], "masked": False}
    assert audit_types(client, rid).count("preview.revealed") == 1
    assert client.get(f"/api/runs/{rid}/preview", params={"table": "nope"}).status_code == 404
    assert client.get(f"/api/runs/{rid}/preview", params={"page_size": 5000}).json()["page_size"] == 100


def test_preview_of_free_text_shows_the_first_detected_span(client):
    run = awaiting(client)
    rid = run["id"]
    pv = client.get(f"/api/runs/{rid}/preview", params={"table": "support_tickets", "page_size": 100}).json()
    notes = next(c for c in pv["columns"] if c["name"] == "notes")
    idx = [c["name"] for c in pv["columns"]].index("notes")
    assert notes["scope"] == "SPAN" and notes["action"] == "MIXED" and notes["output_type"] == "TEXT · mixed inline tokens"
    assert {r["info_type"] for r in notes["rules"]} == set(notes["info_types"]) >= {"PHONE_NUMBER", "EMAIL_ADDRESS", "CUSTOM_SUBSCRIBER_ID"}
    assert "FREE_TEXT" not in notes["info_types"]                               # the residual-text rule is not listed
    # the example is the first sensitive span of the first note that has one — not the whole note
    first = next(row for row in pv["rows"] if row["original"][idx]["spans"])
    span = first["original"][idx]["spans"][0]
    revealed = client.get(f"/api/runs/{rid}/preview", params={"table": "support_tickets", "page_size": 100, "reveal": "true"}).json()
    text = next(r for r in revealed["rows"] if r["row_id"] == first["row_id"])["original"][idx]["value"]
    raw_span = text[span["start"]:span["end"]]
    assert len(notes["examples"]["original_masked"]) == len(raw_span) < len(text)
    assert notes["examples"]["MASK"] == mask_text(span["info_type"], raw_span)
    # inline tokens point into the shortened display string
    mixed = [r["protected"][idx] for r in pv["rows"] if r["protected"][idx]["action"] == "MIXED"]
    assert mixed
    for cell in mixed:
        for tok in cell["tokens"]:
            piece = cell["display"][tok["start"]:tok["end"]]
            assert piece and tok["action"] in ("HASH", "MASK", "ENCRYPT")
            assert piece.startswith({"HASH": "psn:v1:", "ENCRYPT": "enc:v1"}.get(tok["action"], "")) and (tok["action"] != "MASK" or "*" in piece)
    untouched = [r for r in pv["rows"] if not r["original"][idx]["spans"] and r["original"][idx]["value"]]
    assert untouched and all(r["protected"][idx]["value"] == r["original"][idx]["value"] for r in untouched)


def test_preview_switches_to_written_rows_and_back(client):
    run = approved(client)
    rid = run["id"]
    assert client.get(f"/api/runs/{rid}/preview").json()["mode"] == "preview"            # approved, nothing written yet
    client.post(f"/api/runs/{rid}/transform", json={})
    assert wait_run(client, rid)["state"] == "READY_TO_PUBLISH"
    pv = client.get(f"/api/runs/{rid}/preview", params={"table": "customer_profiles", "page_size": 5}).json()
    assert pv["mode"] == "written" and pv["total_rows"] == 50
    stg = sqlite3.connect(str(get_config().staging_dir / f"{rid}.sqlite"))
    staged = stg.execute("SELECT subscriber_id, full_name, mobile_number, email FROM customer_profiles ORDER BY rowid LIMIT 5").fetchall()
    stg.close()
    assert [[row["protected"][i]["value"] for i in range(4)] for row in pv["rows"]] == [list(r) for r in staged]
    assert pv["rows"][0]["protected"][3]["action"] == "ENCRYPT" and pv["rows"][0]["protected"][1]["tokens"][0]["action"] == "MASK"

    client.post(f"/api/runs/{rid}/publish", json={"confirm": True})
    assert wait_run(client, rid)["state"] == "PUBLISHED"
    for suffix in ("", "-wal", "-shm"):                                                  # staging gone: read the destination
        (get_config().staging_dir / f"{rid}.sqlite{suffix}").unlink(missing_ok=True)
    pub = client.get(f"/api/runs/{rid}/preview", params={"table": "customer_profiles", "page_size": 5}).json()
    assert pub["mode"] == "written"
    assert [[row["protected"][i]["value"] for i in range(4)] for row in pub["rows"]] == [list(r) for r in staged]

    # editing a plan that was already written discards the staged rows: back to a dry run
    again = approved(client, dataset="second")
    client.post(f"/api/runs/{again['id']}/transform", json={})
    wait_run(client, again["id"])
    assert client.get(f"/api/runs/{again['id']}/preview").json()["mode"] == "written"
    client.post(f"/api/runs/{again['id']}/policy/apply-all", json={"action": "HASH"})
    back = client.get(f"/api/runs/{again['id']}/preview").json()
    assert back["mode"] == "preview" and back["rows"][0]["protected"][1]["action"] == "HASH"


# ───────────────────────── metadata passport ─────────────────────────

def test_passport_describes_the_dataset_and_travels_with_it(client):
    run = awaiting(client)
    rid = run["id"]
    draft = client.get(f"/api/runs/{rid}/metadata").json()
    assert set(draft) == {"run_id", "generated_at", "source", "destination", "policy", "engine", "tables", "validation"}
    assert draft["source"] == {"name": "Ooredoo Customer Database", "connector_id": "sqlite_demo", "classification": "C3",
                               "snapshot_hash": run["snapshot_hash"]}
    assert draft["destination"]["published"] is False and draft["destination"]["dataset"] == "churn_analytics"
    assert draft["policy"]["version"] == 1 and draft["policy"]["digest"] and draft["policy"]["approved_by"] is None
    assert draft["validation"] == {"status": "not_run", "passed": 0, "total": 0}
    assert draft["engine"]["slm"] is None and draft["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}
    cols = {c["name"]: c for c in draft["tables"][0]["columns"]}
    assert cols["subscriber_id"] == {"name": "subscriber_id", "data_type": "TEXT", "info_types": ["CUSTOM_SUBSCRIBER_ID"],
                                     "sensitivity": "MEDIUM", "method": "HASH",
                                     "output_format": "TEXT · psn:v1:sub pseudonym (HMAC-SHA256)", "joinable": True, "reversible": False}
    assert (cols["email"]["method"], cols["email"]["joinable"], cols["email"]["reversible"]) == ("ENCRYPT", False, True)
    assert (cols["full_name"]["method"], cols["full_name"]["joinable"], cols["full_name"]["reversible"]) == ("MASK", False, False)
    assert (cols["tenure_months"]["method"], cols["tenure_months"]["data_type"], cols["tenure_months"]["sensitivity"]) == ("RETAIN", "INTEGER", "NONE")
    notes = next(c for c in draft["tables"][3]["columns"] if c["name"] == "notes")
    assert notes["method"] == "MIXED" and not notes["joinable"] and not notes["reversible"]

    # it reflects the current plan …
    phone = rule(policy(client, rid), "customer_profiles", "mobile_number")
    client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": phone["id"], "action": "HASH"}]})
    edited = client.get(f"/api/runs/{rid}/metadata").json()
    assert edited["policy"]["version"] == 2 and edited["policy"]["digest"] != draft["policy"]["digest"]
    assert next(c for c in edited["tables"][0]["columns"] if c["name"] == "mobile_number")["joinable"] is True

    # … and is stored next to the published tables
    pol = accept_reviews(client, rid)
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True})
    assert wait_state(client, rid, TERMINAL)["state"] == "PUBLISHED"
    final = client.get(f"/api/runs/{rid}/metadata").json()
    assert final["destination"]["published"] is True and final["policy"]["approved_by"] == "Privacy Office"
    assert final["policy"]["approved_at"] and final["validation"]["status"] == "passed"
    assert final["validation"]["passed"] == final["validation"]["total"] >= 16
    assert [(t["name"], t["dest_table"], t["rows"]) for t in final["tables"]][0] == ("customer_profiles", "churn_analytics__customer_profiles", 50)
    stored = dest_conn().execute("SELECT run_id, passport_json FROM _ds_passport WHERE dataset = 'churn_analytics'").fetchone()
    assert stored[0] == rid
    travelled = json.loads(stored[1])
    assert travelled["policy"] == final["policy"] and travelled["tables"] == final["tables"] and travelled["destination"]["published"] is True
    r = client.get(f"/api/runs/{rid}/metadata", params={"download": 1})
    assert r.headers["content-disposition"] == f'attachment; filename="data-passport-{rid}.json"' and r.json()["run_id"] == rid
    # metadata only: no values, no key material
    blob = json.dumps(final) + stored[1]
    keys = json.loads(get_config().keys_file.read_text())["versions"][0]     # the key ring's only version
    assert keys["encryption_key"] not in blob and keys["hmac_key"] not in blob and "psn:v1:sub:" not in blob
    for (value,) in source_conn().execute("SELECT full_name FROM customer_profiles"):
        assert value not in blob


# ───────────────────────── datasets: classification, rename, delete ─────────────────────────

def test_dataset_classification_rename_and_delete(client, tmp_path):
    seeded = client.get("/api/sources/seeded").json()
    assert seeded["connector_id"] == "sqlite_demo" and seeded["classification"] == "C3"
    r = client.patch("/api/sources/seeded", json={"classification": "C2"})
    assert r.status_code == 200 and r.json()["classification"] == "C2"
    assert client.patch("/api/sources/seeded", json={"classification": None}).json()["classification"] is None
    assert client.patch("/api/sources/seeded", json={}).json()["classification"] is None      # nothing sent, nothing changed
    r = client.patch("/api/sources/seeded", json={"classification": "C9"})
    assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR"
    r = client.patch("/api/sources/seeded", json={"name": "Mine"})
    assert r.status_code == 409 and error_code(r) == "SOURCE_READ_ONLY"
    r = client.delete("/api/sources/seeded")
    assert r.status_code == 409 and error_code(r) == "SOURCE_READ_ONLY"

    src = upload(client, "novel.xlsx", sample_bytes(tmp_path)).json()["source"]
    sid = src["id"]
    assert src["connector_id"] == "file" and src["classification"] is None and src["kind"] == "upload"
    r = client.patch(f"/api/sources/{sid}", json={"name": "  Retail   requests \x07 ", "classification": "C3"})
    assert r.status_code == 200 and r.json()["name"] == "Retail requests" and r.json()["classification"] == "C3"
    assert client.patch(f"/api/sources/{sid}", json={"name": "   "}).status_code == 422
    listed = {s["id"]: s for s in client.get("/api/sources").json()["sources"]}
    assert listed[sid]["classification"] == "C3" and listed["seeded"]["classification"] is None

    run = create_run(client, source_id=sid, dest_type="file")
    assert run["destination"]["dataset"] == f"upload_{sid.split('_')[1]}"
    r = client.delete(f"/api/sources/{sid}")                                   # an unfinished run still needs it
    assert r.status_code == 409 and error_code(r) == "SOURCE_IN_USE" and r.json()["detail"]["extra"]["runs"] == 1
    client.post(f"/api/runs/{run['id']}/scan")
    wait_run(client, run["id"])
    client.post(f"/api/runs/{run['id']}/recommend")
    pol = accept_reviews(client, run["id"])
    client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{run['id']}/transform", json={"auto_publish": True})
    assert wait_state(client, run["id"], TERMINAL)["state"] == "PUBLISHED"
    assert client.get(f"/api/runs/{run['id']}/metadata").json()["source"]["classification"] == "C3"

    path = get_config().uploads_dir / f"{sid}.sqlite"
    assert path.exists()
    r = client.delete(f"/api/sources/{sid}")
    assert r.status_code == 200 and r.json() == {"ok": True} and not path.exists()
    assert client.get(f"/api/sources/{sid}").status_code == 404 and client.delete(f"/api/sources/{sid}").status_code == 404
    assert sid not in {s["id"] for s in client.get("/api/sources").json()["sources"]}
    # the finished run and its published table are still there; its passport falls back to stored facts
    assert client.get(f"/api/runs/{run['id']}").json()["state"] == "PUBLISHED"
    assert client.get(f"/api/runs/{run['id']}/metadata").json()["tables"][0]["columns"]
    types = [e["type"] for e in client.get("/api/audit", params={"limit": 200}).json()["events"]]
    assert "source.deleted" in types and types.count("source.updated") == 3
