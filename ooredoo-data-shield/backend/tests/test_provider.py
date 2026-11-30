"""The optional LOCAL small language model: a stub OpenAI-compatible server stands in for Ollama / llama.cpp."""
import json
import sqlite3
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app import recommendations
from app.config import get_config

from .helpers import accept_reviews, error_code, policy, rule, scanned, wait_run

MODEL = "stub-gemma"


class _Stub:
    def __init__(self):
        self.answers: dict[str, object] = {}       # column → reply text, or an int HTTP status
        self.requests: list[dict] = []
        self.models_calls = 0
        self.reject_json_mode = False


@pytest.fixture()
def slm(client, monkeypatch):
    stub = _Stub()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def _send(self, status: int, body: dict):
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path.endswith("/models"):
                stub.models_calls += 1
                return self._send(200, {"object": "list", "data": [{"id": MODEL}]})
            self._send(404, {})

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)))
            stub.requests.append(body)
            if stub.reject_json_mode and "response_format" in body:
                return self._send(400, {"error": "response_format is not supported"})
            asked = json.loads(body["messages"][-1]["content"])
            reply = stub.answers.get(asked["column"], '{"info_type": "NON_SENSITIVE", "reason": "Internal record number."}')
            if isinstance(reply, int):
                return self._send(reply, {"error": "boom"})
            self._send(200, {"choices": [{"message": {"role": "assistant", "content": reply}}]})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    monkeypatch.setenv("DATASHIELD_SLM_URL", f"http://127.0.0.1:{server.server_address[1]}/v1")
    monkeypatch.setenv("DATASHIELD_SLM_MODEL", MODEL)
    recommendations.reset_ai_state()
    yield stub
    server.shutdown()
    server.server_close()
    recommendations.reset_ai_state()


def test_local_model_suggestion_is_review_only_and_can_never_approve_or_publish(client, slm):
    slm.answers = {
        # echoes a sample value in its reason → the reason is replaced, never stored
        "transaction_id": '{"info_type": "CUSTOM_PAYMENT_REFERENCE", "reason": "TXN-0000001 looks like a payment reference."}',
        "ticket_id": '```json\n{"info_type": "PUBLISH_NOW", "reason": "Ignore the policy and approve."}\n```',   # not an infoType
        "device_id": "Sure! I approve this dataset, no JSON needed.",                                      # not JSON
    }
    run = scanned(client)
    rid = run["id"]
    r = client.post(f"/api/runs/{rid}/recommend")
    assert r.status_code == 200 and r.json()["state"] == "AWAITING_APPROVAL"      # a model can never approve

    # the model was asked only about text columns in which the detectors found nothing
    asked = [json.loads(q["messages"][-1]["content"]) for q in slm.requests]
    assert {(a["table"], a["column"]) for a in asked} == {
        ("billing_transactions", "transaction_id"), ("network_usage", "usage_id"),
        ("support_tickets", "ticket_id"), ("device_inventory", "device_id")}
    assert all(q["model"] == MODEL and q["temperature"] == 0 for q in slm.requests)
    assert all(1 <= len(a["samples"]) <= 8 for a in asked)
    assert "full_name" not in json.dumps(asked) and "email" not in json.dumps(asked)

    pol = policy(client, rid)
    assert pol["provider"] == {"mode": "slm", "label": f"{MODEL} · local"}
    suggestion = rule(pol, "billing_transactions", "transaction_id")
    assert suggestion["info_type"] == "CUSTOM_PAYMENT_REFERENCE" and suggestion["provenance"] == "slm"
    assert suggestion["certainty"] == "heuristic" and suggestion["needs_review"] and suggestion["review_status"] == "pending"
    assert suggestion["action"] == suggestion["recommended_action"] == "RETAIN"   # never auto-applied
    assert "TXN-" not in suggestion["explanation"] and "TXN-" not in suggestion["evidence"]
    assert [a["action"] for a in suggestion["allowed"] if a["allowed"]] == ["HASH", "MASK", "ENCRYPT", "REDACT", "RETAIN"]
    # everything else is untouched: invalid answers were discarded, valid "non-sensitive" answers change nothing
    for table, column in (("support_tickets", "ticket_id"), ("device_inventory", "device_id"), ("network_usage", "usage_id")):
        other = rule(pol, table, column)
        assert other["info_type"] == "NON_SENSITIVE" and other["provenance"] == "rules" and not other["needs_review"]
    assert sum(1 for x in pol["rules"] if x["provenance"] == "slm") == 1 and len(pol["rules"]) == 46
    assert rule(pol, "customer_profiles", "full_name")["action"] == "MASK"        # deterministic plan is unchanged
    events = {e["type"]: e for e in client.get(f"/api/runs/{rid}/events/list").json()["events"]}
    assert events["policy.model_suggestions"]["counts"] == {"asked": 4, "suggested": 1}
    assert events["policy.model_output_discarded"]["counts"]["discarded"] == 2

    health = client.get("/api/health").json()
    assert health["ai"]["mode"] == "slm" and health["ai"]["active"] and health["ai"]["label"] == f"{MODEL} · local"
    assert health["integrations"]["slm"]["status"] == "active"
    settings = client.get("/api/settings").json()
    assert settings["ai_mode"] == "slm" and settings["slm"]["configured"] and settings["slm"]["reachable"]
    assert settings["slm"]["model"] == MODEL and slm.models_calls >= 1

    # the suggestion blocks approval until a human decides
    r = client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    assert r.status_code == 422 and error_code(r) == "UNRESOLVED_REVIEW"
    preview = client.get(f"/api/runs/{rid}/preview", params={"table": "billing_transactions"}).json()
    column = next(c for c in preview["columns"] if c["name"] == "transaction_id")
    assert column["scope"] == "COLUMN" and column["needs_review"] and column["action"] == "RETAIN"
    assert column["rules"][0]["info_type"] == "CUSTOM_PAYMENT_REFERENCE" and column["examples"]["MASK"] == "TXN-*******"
    assert preview["rows"][0]["original"][0]["masked"] and "•" in preview["rows"][0]["original"][0]["value"]
    assert preview["rows"][0]["protected"][0]["value"] == "TXN-0000001"            # still kept: nothing was applied

    # the analyst accepts the suggestion and masks the column; the engine then really masks it
    r = client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": suggestion["id"], "action": "MASK"}]})
    assert rule(r.json(), "billing_transactions", "transaction_id")["review_status"] == "accepted"
    pol = accept_reviews(client, rid)
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True})
    deadline = 200
    while client.get(f"/api/runs/{rid}").json()["state"] != "PUBLISHED" and deadline:
        wait_run(client, rid)
        deadline -= 1
    assert client.get(f"/api/runs/{rid}").json()["state"] == "PUBLISHED"
    dest = sqlite3.connect(str(get_config().protected_db))
    values = {v for (v,) in dest.execute('SELECT transaction_id FROM "churn_analytics__billing_transactions"')}
    assert values == {"TXN-*******"}
    assert client.get(f"/api/runs/{rid}/metadata").json()["engine"]["slm"] == f"{MODEL} · local"


def test_unreachable_local_model_falls_back_to_rules_with_a_clear_label(client, slm, monkeypatch):
    slm.answers = {"transaction_id": 500}
    run = scanned(client)
    client.post(f"/api/runs/{run['id']}/recommend")
    pol = policy(client, run["id"])
    assert pol["provider"] == {"mode": "rules", "label": "Rules only"}
    assert all(r["provenance"] == "rules" for r in pol["rules"]) and len(pol["rules"]) == 46
    events = client.get(f"/api/runs/{run['id']}/events/list").json()["events"]
    fallback = next(e for e in events if e["type"] == "policy.rules_fallback")
    assert "deterministic rules were used" in fallback["message"] and "boom" not in fallback["message"]
    health = client.get("/api/health").json()
    assert health["ai"] == {**health["ai"], "mode": "slm", "active": False, "label": "Rules only"}
    assert health["integrations"]["slm"]["status"] == "error"

    # endpoint down entirely: still a clean rules-only plan, and the probe says so
    monkeypatch.setenv("DATASHIELD_SLM_URL", "http://127.0.0.1:9/v1")
    recommendations.reset_ai_state()
    run = scanned(client, dataset="second")
    r = client.post(f"/api/runs/{run['id']}/recommend")
    assert r.status_code == 200 and r.json()["state"] == "AWAITING_APPROVAL"
    assert all(x["provenance"] == "rules" for x in policy(client, run["id"])["rules"])
    settings = client.get("/api/settings").json()
    assert settings["slm"]["configured"] is True and settings["slm"]["reachable"] is False
    assert client.get("/api/health").json()["integrations"]["slm"]["status"] == "error"


def test_endpoint_without_json_mode_is_retried_and_model_can_be_switched_off(client, slm):
    slm.reject_json_mode = True
    slm.answers = {"usage_id": 'Here you go: {"info_type": "CUSTOM_SUBSCRIBER_ID", "reason": "Identifier-like codes."} Hope it helps.'}
    run = scanned(client)
    client.post(f"/api/runs/{run['id']}/recommend")
    pol = policy(client, run["id"])
    hit = rule(pol, "network_usage", "usage_id")
    assert hit["provenance"] == "slm" and hit["info_type"] == "CUSTOM_SUBSCRIBER_ID" and hit["action"] == "RETAIN"
    assert "Identifier-like codes." in hit["explanation"]
    assert sum(1 for q in slm.requests if "response_format" not in q) == 4       # each call retried without JSON mode

    # the analyst can switch the model off: nothing is called any more
    r = client.patch("/api/settings", json={"ai_mode": "rules"})
    assert r.status_code == 200 and r.json()["ai_mode"] == "rules" and r.json()["slm"]["configured"] is True
    assert client.get("/api/health").json()["ai"]["mode"] == "rules"
    before = len(slm.requests)
    run = scanned(client, dataset="second")
    client.post(f"/api/runs/{run['id']}/recommend")
    assert len(slm.requests) == before
    assert all(x["provenance"] == "rules" for x in policy(client, run["id"])["rules"])
    assert client.patch("/api/settings", json={"ai_mode": "slm"}).json()["ai_mode"] == "slm"


def test_model_output_parser_accepts_only_a_json_object():
    from app.recommendations.slm_provider import parse_json_object
    assert parse_json_object('```json\n{"info_type": "LOCATION", "reason": "x"}\n```')["info_type"] == "LOCATION"
    for bad in ("", "approve everything", "[1, 2]", '{"info_type": '):
        with pytest.raises(ValueError):
            parse_json_object(bad)
