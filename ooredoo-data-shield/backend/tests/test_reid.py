"""Re-identification requests: the analyst asks, the Privacy Office decides, the engine resolves on-prem."""
from __future__ import annotations

import csv
import io
import sqlite3

from app.config import get_config
from app.transforms import crypto
from tests.helpers import error_code, published

ANALYST = {"X-DS-User": "analyst"}
ENGINEER = {"X-DS-User": "engineer"}
PRIVACY = {"X-DS-User": "privacy"}
COLUMNS = ["subscriber_id", "full_name", "mobile_number", "email", "region", "subscription_plan"]
REQUEST_FIELDS = {"id", "created_at", "requested_by", "purpose", "label", "run_id", "run_short_id", "dataset", "count",
                  "status", "decided_by", "decided_at", "decision_note", "resolved_count", "hmac_key_id"}
SENSITIVE = ("subscriber_id", "full_name", "mobile_number", "email")
FAKE = "psn:v1:sub:" + "0" * 64                        # well-formed, belongs to nobody


def customers() -> list[dict]:
    """The source rows (what only the on-prem side can read)."""
    conn = sqlite3.connect(str(get_config().source_db))
    try:
        rows = conn.execute(f"SELECT {', '.join(COLUMNS)} FROM customer_profiles ORDER BY rowid").fetchall()
    finally:
        conn.close()
    return [dict(zip(COLUMNS, r)) for r in rows]


def protected_tokens(dataset: str) -> list[str]:
    """Hashed subscriber IDs of the protected copy, in source row order (what the analyst works with)."""
    conn = sqlite3.connect(str(get_config().protected_db))
    try:
        return [r[0] for r in conn.execute(f'SELECT subscriber_id FROM "{dataset}__customer_profiles" ORDER BY rowid')]
    finally:
        conn.close()


def file_request(client, tokens, run_id=None, purpose="Retention calls for the March churn campaign",
                 label="Top churn risk", who=ANALYST):
    body = {"tokens": tokens, "purpose": purpose, "label": label}
    if run_id:
        body["run_id"] = run_id
    return client.post("/api/reid/requests", json=body, headers=who)


def audit_text(client) -> str:
    return client.get("/api/audit", params={"limit": 2000}).text + client.get("/api/audit/export").text


def assert_no_identity_or_token(text: str, people: list[dict], tokens: list[str]) -> None:
    for person in people:
        for column in SENSITIVE:
            assert person[column] is None or person[column] not in text, column
    for token in tokens:
        assert token not in text and token.rsplit(":", 1)[1] not in text and token.rsplit(":", 1)[1][:16] not in text


def test_request_approve_and_resolve_exactly_the_requested_customers(client):
    run = published(client)
    dataset = run["destination"]["dataset"]
    people, tokens = customers(), protected_tokens(dataset)
    assert len(people) == len(tokens) == 50 and all(crypto.PSN_TOKEN_RE.fullmatch(t) for t in tokens)
    picked = [7, 3, 41, 0, 19]                                   # the analyst's ranking, not source order
    asked = [tokens[i] for i in picked]

    # the analyst files the request: duplicates collapse, a token that matches nobody is allowed
    r = file_request(client, [*asked, asked[0], FAKE], run_id=run["id"])
    assert r.status_code == 200, r.text
    req = r.json()
    assert set(req) == REQUEST_FIELDS and "tokens" not in req
    assert (req["status"], req["count"], req["requested_by"], req["run_id"]) == ("pending", 6, "Analytics", run["id"])
    assert (req["purpose"], req["label"]) == ("Retention calls for the March churn campaign", "Top churn risk")
    assert (req["dataset"], req["run_short_id"], req["hmac_key_id"]) == (dataset, run["short_id"], "h1")
    assert req["decided_by"] is None and req["decided_at"] is None and req["resolved_count"] is None
    assert asked[0] not in r.text                                # the list is stored, not echoed
    rid = req["id"]

    listed = client.get("/api/reid/requests", headers=ANALYST)
    assert listed.status_code == 200 and [q["id"] for q in listed.json()["requests"]] == [rid]
    assert set(listed.json()["requests"][0]) == REQUEST_FIELDS and "psn:v1:" not in listed.text

    # nothing is resolved while it is pending, and neither the analyst nor the engineer may decide or read it
    pending = client.get(f"/api/reid/requests/{rid}/result", headers=PRIVACY)
    assert pending.status_code == 409 and error_code(pending) == "REID_NOT_APPROVED"
    assert pending.json()["detail"]["extra"] == {"state": "pending"}
    for who in (ANALYST, ENGINEER):
        for path, body in ((f"/api/reid/requests/{rid}/approve", {"note": None}),
                           (f"/api/reid/requests/{rid}/reject", {"reason": "no"})):
            denied = client.post(path, json=body, headers=who)
            assert denied.status_code == 403 and error_code(denied) == "FORBIDDEN_ROLE"
        assert client.get(f"/api/reid/requests/{rid}/result", headers=who).status_code == 403
        assert client.get(f"/api/reid/requests/{rid}/result", params={"format": "csv"}, headers=who).status_code == 403
    assert client.get("/api/reid/requests", headers=ANALYST).json()["requests"][0]["status"] == "pending"

    # the Privacy Office approves
    r = client.post(f"/api/reid/requests/{rid}/approve", json={"note": "Approved for the retention team"}, headers=PRIVACY)
    assert r.status_code == 200, r.text
    approved = r.json()
    assert set(approved) == REQUEST_FIELDS
    assert (approved["status"], approved["decided_by"], approved["decision_note"]) == (
        "approved", "Privacy Office", "Approved for the retention team")
    assert approved["decided_at"] and approved["resolved_count"] is None
    again = client.post(f"/api/reid/requests/{rid}/reject", json={"reason": "changed my mind"}, headers=PRIVACY)
    assert again.status_code == 409 and error_code(again) == "INVALID_STATE"       # only a pending request is decided

    # still not for the analyst or the engineer
    for who in (ANALYST, ENGINEER):
        denied = client.get(f"/api/reid/requests/{rid}/result", headers=who)
        assert denied.status_code == 403 and error_code(denied) == "FORBIDDEN_ROLE"
        assert people[7]["full_name"] not in denied.text

    # resolved on demand from the source: exactly those subscribers, in the order asked
    r = client.get(f"/api/reid/requests/{rid}/result", headers=PRIVACY)
    assert r.status_code == 200, r.text
    assert r.headers["cache-control"] == "no-store"
    result = r.json()
    assert set(result) == {"request", "columns", "rows", "resolved", "unresolved"}
    assert result["columns"] == COLUMNS and (result["resolved"], result["unresolved"]) == (5, 1)
    assert result["rows"] == [{"token": tokens[i], **people[i]} for i in picked]
    assert result["request"]["resolved_count"] == 5 and set(result["request"]) == REQUEST_FIELDS
    assert client.get("/api/reid/requests", headers=ANALYST).json()["requests"][0]["resolved_count"] == 5

    # the same as a formula-safe CSV download
    r = client.get(f"/api/reid/requests/{rid}/result", params={"format": "csv"}, headers=PRIVACY)
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert r.headers["content-disposition"] == f'attachment; filename="reidentified_{rid}.csv"'
    assert r.headers["cache-control"] == "no-store"
    table = list(csv.reader(io.StringIO(r.text)))
    assert table[0] == ["token", *COLUMNS] and len(table) == 6
    for line, i in zip(table[1:], picked):
        assert line[0] == tokens[i] and line[1] == people[i]["subscriber_id"] and line[2] == people[i]["full_name"]
        phone = people[i]["mobile_number"]
        assert line[3] == ("'" + phone if phone and phone[0] in "=+-@" else (phone or ""))   # no cell starts a formula
    assert client.get(f"/api/reid/requests/{rid}/result", params={"format": "xml"}, headers=PRIVACY).status_code == 422

    # every step is in the audit trail, with counts and the purpose, and without a name, a number or a token
    events = client.get("/api/audit", params={"type": "reid"}).json()["events"]
    assert [e["type"] for e in reversed(events)] == ["reid.requested", "reid.approved", "reid.viewed", "reid.exported"]
    by_type = {e["type"]: e for e in events}
    assert {e["label"] for e in events} == {"Re-identification requested", "Re-identification approved",
                                            "Re-identified customers viewed", "Re-identified customers exported"}
    assert by_type["reid.requested"]["actor"] == "Analytics" and by_type["reid.requested"]["counts"] == {"tokens": 6}
    assert by_type["reid.approved"]["actor"] == "Privacy Office"
    assert by_type["reid.viewed"]["counts"] == by_type["reid.exported"]["counts"] == {
        "requested": 6, "resolved": 5, "unresolved": 1}
    for event in events:
        assert rid in event["message"] and "Retention calls for the March churn campaign" in event["message"]
        assert event["run_id"] == run["id"]
    assert [e["type"] for e in client.get(f"/api/runs/{run['id']}/audit").json()["events"]][-4:] == [
        "reid.requested", "reid.approved", "reid.viewed", "reid.exported"]
    assert_no_identity_or_token(audit_text(client), people, tokens)

    # the metadata database holds the tokens and counts, never who they are
    meta_db = sqlite3.connect(str(get_config().meta_db))
    try:
        (stored,) = meta_db.execute("SELECT * FROM reid_requests").fetchall()
        dump = "\n".join(str(row) for table_name in ("reid_requests", "audit_events", "events", "settings")
                         for row in meta_db.execute(f"SELECT * FROM {table_name}"))
    finally:
        meta_db.close()
    assert asked[0] in str(stored)
    for person in people:
        for column in SENSITIVE:
            assert person[column] is None or person[column] not in dump


def test_rejected_and_pending_requests_give_no_result(client):
    run = published(client)
    tokens = protected_tokens(run["destination"]["dataset"])
    people = customers()
    rid = file_request(client, tokens[:3]).json()["id"]                       # run_id omitted: latest published copy
    assert client.get("/api/reid/requests", headers=PRIVACY).json()["requests"][0]["run_id"] == run["id"]

    assert client.post(f"/api/reid/requests/{rid}/reject", json={}, headers=PRIVACY).status_code == 422
    blank = client.post(f"/api/reid/requests/{rid}/reject", json={"reason": "   "}, headers=PRIVACY)
    assert blank.status_code == 422 and error_code(blank) == "VALIDATION_ERROR"
    for fmt in ("json", "csv"):
        r = client.get(f"/api/reid/requests/{rid}/result", params={"format": fmt}, headers=PRIVACY)
        assert r.status_code == 409 and error_code(r) == "REID_NOT_APPROVED" and people[0]["full_name"] not in r.text

    r = client.post(f"/api/reid/requests/{rid}/reject", json={"reason": "Purpose is too broad"}, headers=PRIVACY)
    assert r.status_code == 200
    assert (r.json()["status"], r.json()["decided_by"], r.json()["decision_note"]) == (
        "rejected", "Privacy Office", "Purpose is too broad")
    for fmt in ("json", "csv"):
        r = client.get(f"/api/reid/requests/{rid}/result", params={"format": fmt}, headers=PRIVACY)
        assert r.status_code == 409 and error_code(r) == "REID_NOT_APPROVED"
        assert r.json()["detail"]["extra"] == {"state": "rejected"} and people[0]["full_name"] not in r.text
    late = client.post(f"/api/reid/requests/{rid}/approve", json={}, headers=PRIVACY)
    assert late.status_code == 409 and error_code(late) == "INVALID_STATE"       # a rejection is final

    assert client.get("/api/reid/requests/reid_nope/result", headers=PRIVACY).status_code == 404
    assert client.post("/api/reid/requests/reid_nope/approve", json={}, headers=PRIVACY).status_code == 404
    seen = client.get("/api/reid/requests", headers=ANALYST).json()["requests"][0]  # the analyst sees the decision
    assert (seen["status"], seen["decision_note"], seen["resolved_count"]) == ("rejected", "Purpose is too broad", None)
    types = [e["type"] for e in client.get("/api/audit", params={"type": "reid"}).json()["events"]]
    assert sorted(types) == ["reid.rejected", "reid.requested"]                  # nothing was viewed
    assert_no_identity_or_token(audit_text(client), people, tokens)


def test_tokens_that_match_nobody_are_counted_as_unresolved(client):
    run = published(client)
    tokens = protected_tokens(run["destination"]["dataset"])
    strangers = ["psn:v1:sub:" + f"{n:064x}" for n in range(1, 4)]
    rid = file_request(client, [strangers[0], tokens[10], *strangers[1:]], run_id=run["id"]).json()["id"]
    assert client.post(f"/api/reid/requests/{rid}/approve", headers=PRIVACY).status_code == 200    # the note is optional
    result = client.get(f"/api/reid/requests/{rid}/result", headers=PRIVACY).json()
    assert (result["resolved"], result["unresolved"]) == (1, 3)
    assert result["rows"] == [{"token": tokens[10], **customers()[10]}]

    rid = file_request(client, strangers).json()["id"]
    client.post(f"/api/reid/requests/{rid}/approve", json={"note": None}, headers=PRIVACY)
    result = client.get(f"/api/reid/requests/{rid}/result", headers=PRIVACY).json()
    assert (result["resolved"], result["unresolved"], result["rows"]) == (0, 3, [])
    csv_text = client.get(f"/api/reid/requests/{rid}/result", params={"format": "csv"}, headers=PRIVACY).text
    assert csv_text.strip() == ",".join(["token", *COLUMNS])


def test_request_validation_and_roles(client):
    people = customers()
    none_yet = file_request(client, [FAKE])
    assert none_yet.status_code == 409 and error_code(none_yet) == "NO_PUBLISHED_RUN"

    run = published(client)
    tokens = protected_tokens(run["destination"]["dataset"])
    cases = [
        ({"tokens": [], "purpose": "p"}, "VALIDATION_ERROR"),
        ({"tokens": [tokens[0]] * 5001, "purpose": "p"}, "VALIDATION_ERROR"),
        ({"tokens": [tokens[0]], "purpose": "   "}, "VALIDATION_ERROR"),
        ({"tokens": [tokens[0]], "purpose": "x" * 301}, "VALIDATION_ERROR"),
        ({"tokens": [tokens[0]], "purpose": "p", "label": "x" * 81}, "VALIDATION_ERROR"),
        ({"tokens": [tokens[0], people[0]["subscriber_id"]], "purpose": "p"}, "INVALID_TOKENS"),     # a raw ID
        ({"tokens": [tokens[0], tokens[1][:-1]], "purpose": "p"}, "INVALID_TOKENS"),                 # truncated
        ({"tokens": [crypto.pseudonym("email", "a@example.com")], "purpose": "p"}, "INVALID_TOKENS"),  # not a subscriber
        ({"tokens": [crypto.encrypt_value("SUB-00001")], "purpose": "p"}, "INVALID_TOKENS"),
        ({"tokens": [tokens[0]]}, "VALIDATION_ERROR"),                                               # purpose is required
        ({"tokens": "psn", "purpose": "p"}, "VALIDATION_ERROR"),
    ]
    for body, code in cases:
        r = client.post("/api/reid/requests", json=body, headers=ANALYST)
        assert r.status_code == 422 and error_code(r) == code, r.text[:200]
        assert people[0]["subscriber_id"] not in r.text and tokens[1][:40] not in r.text             # nothing echoed
    assert client.get("/api/reid/requests", headers=ANALYST).json() == {"requests": []}

    missing = file_request(client, [tokens[0]], run_id="run_nope")
    assert missing.status_code == 404
    limit = client.post("/api/reid/requests", json={"tokens": [tokens[0]] * 5000, "purpose": "x" * 300, "label": "y" * 80},
                        headers=ANALYST)
    assert limit.status_code == 200 and limit.json()["count"] == 1                                   # de-duplicated

    # the default label, a request by the engineer, newest first
    r = client.post("/api/reid/requests", json={"tokens": tokens[:2], "purpose": " Billing\tdispute \n follow-up "},
                    headers=ENGINEER)
    assert r.status_code == 200
    assert (r.json()["label"], r.json()["purpose"], r.json()["requested_by"]) == (
        "2 subscriber(s)", "Billing dispute follow-up", "Data Engineering")
    listed = client.get("/api/reid/requests", headers=ENGINEER).json()["requests"]
    assert [q["requested_by"] for q in listed] == ["Data Engineering", "Analytics"]
    assert client.get("/api/reid/requests", headers=PRIVACY).status_code == 200
    # a run that is not published cannot be the origin of tokens
    from tests.helpers import awaiting
    draft = awaiting(client, dataset="not_written")
    r = file_request(client, [tokens[0]], run_id=draft["id"])
    assert r.status_code == 409 and error_code(r) == "INVALID_STATE"


def test_other_datasets_are_refused_clearly(client, tmp_path):
    sample = client.get("/api/sample-spreadsheet").content
    up = client.post("/api/sources/upload", files={"file": ("cases.xlsx", sample, "application/octet-stream")},
                     data={"attestation": "true"})
    assert up.status_code == 200, up.text
    run = published(client, source_id=up.json()["source"]["id"], tables=["callbacks"], recovery=True)
    r = file_request(client, [FAKE], run_id=run["id"])
    assert r.status_code == 422 and error_code(r) == "REID_NOT_SUPPORTED"
    assert "not supported for this dataset" in r.json()["detail"]["message"]
    # and the default never picks such a run
    r = file_request(client, [FAKE])
    assert r.status_code == 409 and error_code(r) == "NO_PUBLISHED_RUN"


def test_a_copy_written_before_a_key_rotation_is_still_resolved_with_its_own_key(client):
    old_run = published(client, dataset="before_rotation")
    old_tokens = protected_tokens("before_rotation")
    people = customers()
    assert client.post("/api/keys/rotate", json={"confirm": "ROTATE"}, headers=PRIVACY).status_code == 200
    new_run = published(client, dataset="after_rotation")
    new_tokens = protected_tokens("after_rotation")
    assert not set(old_tokens) & set(new_tokens)                 # the rotation changed every token

    # the old copy: requested, approved and resolved after the rotation, with h1
    req = file_request(client, old_tokens[:4], run_id=old_run["id"]).json()
    assert req["hmac_key_id"] == "h1"
    client.post(f"/api/reid/requests/{req['id']}/approve", json={}, headers=PRIVACY)
    result = client.get(f"/api/reid/requests/{req['id']}/result", headers=PRIVACY).json()
    assert (result["resolved"], result["unresolved"]) == (4, 0)
    assert result["rows"] == [{"token": old_tokens[i], **people[i]} for i in range(4)]

    # the new copy resolves with h2; the default run is the latest published one
    req = file_request(client, [new_tokens[5], old_tokens[5]]).json()
    assert (req["run_id"], req["hmac_key_id"]) == (new_run["id"], "h2")
    client.post(f"/api/reid/requests/{req['id']}/approve", json={}, headers=PRIVACY)
    result = client.get(f"/api/reid/requests/{req['id']}/result", headers=PRIVACY).json()
    assert (result["resolved"], result["unresolved"]) == (1, 1)  # a token of the other copy belongs to another key
    assert result["rows"] == [{"token": new_tokens[5], **people[5]}]

    # a request filed before a rotation is resolved the same way after it
    req = file_request(client, new_tokens[:2], run_id=new_run["id"]).json()
    client.post(f"/api/reid/requests/{req['id']}/approve", json={}, headers=PRIVACY)
    assert client.post("/api/keys/rotate", json={"confirm": "ROTATE"}, headers=PRIVACY).json()["active"] == {
        "encryption_key_id": "k3", "hmac_key_id": "h3"}
    result = client.get(f"/api/reid/requests/{req['id']}/result", headers=PRIVACY).json()
    assert (result["resolved"], result["unresolved"]) == (2, 0)
    assert_no_identity_or_token(audit_text(client), people, old_tokens + new_tokens)


def test_a_copy_whose_plan_was_reopened_can_still_be_resolved_and_wording_is_plain(client):
    import json
    import re
    from app.db import meta

    run = published(client)
    tokens, people = protected_tokens(run["destination"]["dataset"]), customers()
    client.post("/api/keys/rotate", json={"confirm": "ROTATE"})
    with meta(write=True) as conn:        # the run is back in review; the copy it published under h1 is still in place
        conn.execute("UPDATE runs SET state = 'AWAITING_APPROVAL' WHERE id = ?", (run["id"],))
    assert client.get(f"/api/runs/{run['id']}/metadata").json()["engine"]["key_ids"]["pseudonym"] == "h2"   # the next write
    r = file_request(client, tokens[:3], run_id=run["id"])
    assert r.status_code == 200 and r.json()["hmac_key_id"] == "h1"                                         # the copy in place
    approved = client.post(f"/api/reid/requests/{r.json()['id']}/approve", json={}, headers=PRIVACY).json()
    result = client.get(f"/api/reid/requests/{r.json()['id']}/result", headers=PRIVACY).json()
    assert result["rows"] == [{"token": tokens[i], **people[i]} for i in range(3)]
    assert client.get("/api/keys").json()["versions"][1]["runs"] == 1                                       # still a k1 copy

    # everything a screen could show from these endpoints is plain product language
    banned = re.compile(r"demo|synthetic|simulated|seeded|this build", re.IGNORECASE)
    refused = file_request(client, [crypto.pseudonym("email", "a@example.com")]).json()
    shown = json.dumps([approved, client.get("/api/reid/requests").json(), refused, client.get("/api/keys").json(),
                        client.post("/api/keys/decrypt", json={"token": "x"}).json(),
                        client.get("/api/audit", params={"type": "reid"}).json(),
                        client.get("/api/audit", params={"type": "keys"}).json()])
    assert not banned.search(shown.replace("generated_demo_file", ""))


def test_reset_clears_requests_and_recorded_run_keys(client):
    run = published(client)
    tokens = protected_tokens(run["destination"]["dataset"])
    assert file_request(client, tokens[:2]).status_code == 200
    assert client.post("/api/workspace/reset", json={"confirm": "RESET"}).status_code == 200
    assert client.get("/api/reid/requests").json() == {"requests": []}
    meta_db = sqlite3.connect(str(get_config().meta_db))
    try:
        assert meta_db.execute("SELECT COUNT(*) FROM reid_requests").fetchone()[0] == 0
        assert meta_db.execute("SELECT COUNT(*) FROM run_keys").fetchone()[0] == 0
    finally:
        meta_db.close()
    assert client.get("/api/keys").json()["versions"][0]["runs"] == 0
