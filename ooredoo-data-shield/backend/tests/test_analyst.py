"""The analyst side: models, the dashboard and Ask all read the protected copy only, adapt to the plan
that was approved, and cannot give an identity back, whichever planner is in use."""
import json
import sqlite3

import httpx
import pytest

from app.config import get_config

from .helpers import accept_reviews, awaiting, policy, published, rule, wait_run

ANALYST = {"X-DS-User": "analyst"}
MID = {"customers": 600, "billing": 1800, "usage": 3000, "tickets": 300, "devices": 600}


@pytest.fixture()
def mid(monkeypatch):
    """Enough synthetic subscribers to train on. Must be requested before ``client``."""
    from app import lake, seeding
    monkeypatch.setattr(seeding, "FIXTURE_COUNTS", MID)
    lake.reset_cache()
    yield
    lake.reset_cache()


def source_values(n: int = 40) -> list[str]:
    conn = sqlite3.connect(str(get_config().source_db))
    out: list[str] = []
    for row in conn.execute(f"SELECT subscriber_id, full_name, mobile_number, email, national_id FROM customer_profiles LIMIT {n}"):
        out.extend(str(v) for v in row if v)
    conn.close()
    return out


def ask(client, question: str, **body) -> dict:
    r = client.post("/api/ask", json={"question": question, **body}, headers=ANALYST)
    assert r.status_code == 200, r.text
    return r.json()


def kinds(answer: dict) -> list[str]:
    return [b["type"] for b in answer["blocks"]]


def test_analytics_needs_a_written_copy_with_enough_in_it(client):
    empty = client.get("/api/insights/churn", headers=ANALYST).json()
    assert empty["available"] is False and "no protected copy" in empty["reason"]
    status = client.get("/api/ask", headers=ANALYST).json()
    assert status["available"] is False and status["provider"]["id"] == "rules" and status["gemini"] == {"configured": False, "model": None}
    assert ask(client, "Why are customers leaving?")["available"] is False

    published(client)                                   # the 50-subscriber fixture: a copy, but too small to learn from
    small = client.get("/api/insights/churn", headers=ANALYST).json()
    assert small["available"] is False and "Too little" in small["reason"] and small["churn"]["customers"] == 50
    # Ask still answers what does not need a model, and says why when it does
    assert "50 subscribers" in ask(client, "What's our churn rate?")["answer"]
    assert "Too little" in ask(client, "Who is most likely to churn next?")["answer"]
    assert ask(client, "How is the email column protected?")["answer"].startswith("`customer_profiles.email` is encrypted")


def test_models_are_trained_on_the_protected_copy(mid, client):
    run = published(client)
    data = client.get("/api/insights/churn", headers=ANALYST).json()
    assert data["available"] and data["run_id"] == run["id"] and data["copy"]["identifiers_readable"] == 0
    churn, model = data["churn"], data["churn"]["model"]
    src = sqlite3.connect(str(get_config().source_db))
    n, churned = src.execute("SELECT COUNT(*), SUM(churned) FROM customer_profiles").fetchone()
    assert churn["kpis"]["customers"] == n == 600 and churn["kpis"]["churned"] == churned
    assert churn["kpis"]["churn_rate"] == pytest.approx(churned / n, abs=1e-4)
    assert churn["kpis"]["active"] == n - churned == sum(b["customers"] for b in churn["bands"])
    assert sum(b["customers"] for b in churn["risk_histogram"]) == n - churned

    # two candidates scored out-of-fold, one chosen; the figures are those of a real, modest model
    assert {c["id"] for c in model["candidates"]} == {"boosted_trees", "logistic"}
    assert [c["chosen"] for c in model["candidates"]].count(True) == 1
    assert 0.55 < model["auc"] < 0.99 and model["lift_top_decile"] > 1.0 and "cross-validation" in model["validation"]
    assert sum(g["customers"] for g in churn["gains"]) == n and churn["gains"][-1]["captured"] == pytest.approx(1.0)
    # every input is a kept column of the copy; none is an identifier
    sources = {f["source"] for f in model["features"]}
    assert "customer_profiles.tenure_months" in sources and not sources & {
        "customer_profiles.full_name", "customer_profiles.email", "customer_profiles.mobile_number", "customer_profiles.national_id"}
    assert abs(sum(d["importance"] for d in churn["drivers"]) - 1.0) < 0.01
    assert "CREATE OR REPLACE MODEL" in churn["bqml"]["sql"] and "not executed" in churn["bqml"]["note"]

    seg = data["segments"]
    assert seg["available"] and 3 <= seg["k"] <= 6 and sum(s["customers"] for s in seg["segments"]) == n
    assert "not model output" in seg["play_note"] and "KMEANS" in seg["bqml"]["sql"]

    # at-risk subscribers are tokens, sorted by risk, and nothing from the source is anywhere in the payload
    top = data["top_at_risk"]
    assert top and all(r["token"].startswith("psn:v1:sub:") for r in top)
    assert [r["risk"] for r in top] == sorted((r["risk"] for r in top), reverse=True)
    dump = json.dumps(data)
    assert not [v for v in source_values() if v in dump]

    # deterministic: the same copy gives the same model
    again = client.get("/api/insights/churn", headers=ANALYST).json()
    assert again["fingerprint"] == data["fingerprint"] and again["churn"]["model"]["auc"] == model["auc"]

    cohort = client.get("/api/insights/cohort", headers=ANALYST).json()
    assert cohort["count"] == churn["kpis"]["high_risk"] == len(cohort["tokens"])
    few = client.get("/api/insights/cohort", params={"top": 7}, headers=ANALYST).json()
    assert few["count"] == 7 and few["tokens"] == [r["token"] for r in few["rows"]]


def test_models_follow_the_approved_plan(mid, client):
    # mask a column the model would use: the feature is dropped and named, not silently imputed
    run = awaiting(client)
    pol = policy(client, run["id"])
    r = client.patch(f"/api/runs/{run['id']}/policy", json={"changes": [
        {"rule_id": rule(pol, "customer_profiles", "tenure_months")["id"], "action": "MASK", "rationale": "test"}]})
    assert r.status_code == 200, r.text
    pol = accept_reviews(client, run["id"])
    assert client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{run['id']}/transform", json={"auto_publish": True}).status_code == 200
    done = wait_run(client, run["id"])
    if done["state"] == "READY_TO_PUBLISH":
        client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True})
        done = wait_run(client, run["id"])
    assert done["state"] == "PUBLISHED", done
    data = client.get("/api/insights/churn", headers=ANALYST).json()
    assert data["available"]
    missing = {m["feature"]: m for m in data["churn"]["features_missing"]}
    assert "tenure" in missing and "mask" in missing["tenure"]["reason"]
    assert "tenure" not in {f["feature"] for f in data["churn"]["model"]["features"]} and data["churn"]["by_tenure"] == []
    gone = ask(client, "Does tenure matter?")
    assert "not usable in this copy" in gone["answer"] and gone["trace"][0]["ok"] is False
    assert "tenure" in ask(client, "How good is the churn model?")["answer"].lower()


def test_ask_answers_from_tool_results(mid, client):
    published(client)
    data = client.get("/api/insights/churn", headers=ANALYST).json()
    k = data["churn"]["kpis"]

    status = client.get("/api/ask", headers=ANALYST).json()
    assert status["available"] and status["copy"]["tables"] == 5 and status["copy"]["rows"] == sum(MID.values())
    assert status["provider"] == {"id": "rules", "label": "Rules engine", "model": None, "note": status["provider"]["note"]}

    a = ask(client, "What's our churn rate?")
    assert a["provider"]["id"] == "rules" and not a["refused"] and f"{k['churn_rate'] * 100:.1f}%" in a["answer"]
    assert kinds(a)[:2] == ["stats", "chart"] and [s["tool"] for s in a["trace"]].count("subscribers") >= 2
    assert all(s["ok"] and s["code"]["label"].endswith("not executed") for s in a["trace"])

    a = ask(client, "Why are customers leaving?")
    charts = [b for b in a["blocks"] if b["type"] == "chart"]
    top = data["churn"]["drivers"][0]
    assert charts[0]["form"] == "hbar" and charts[0]["data"][0]["label"] == top["label"] and "not proof of cause" in a["answer"]
    assert top["label"].lower() in a["answer"].lower()

    a = ask(client, "churn by region")
    chart = next(b for b in a["blocks"] if b["type"] == "chart")
    src = sqlite3.connect(str(get_config().source_db))
    truth = dict(src.execute("SELECT region, AVG(churned) FROM customer_profiles GROUP BY 1"))
    assert {d["label"]: d["churn_rate"] for d in chart["data"]} == {r: pytest.approx(v, abs=1e-4) for r, v in truth.items()}
    assert chart["reference"]["value"] == pytest.approx(k["churn_rate"], abs=1e-4) and len(chart["y"]) == 1

    a = ask(client, "tickets per month")
    chart = next(b for b in a["blocks"] if b["type"] == "chart")
    assert chart["form"] == "line" and a["trace"][0]["tool"] == "events"
    assert sum(d["records"] for d in chart["data"]) <= MID["tickets"]

    a = ask(client, "who is most likely to churn next?")
    assert kinds(a) == ["stats", "table", "action"] and a["blocks"][2]["kind"] == "reid"
    assert a["blocks"][2]["count"] == k["high_risk"] and a["blocks"][2]["cohort"] == {"min_risk": 0.5}
    rows = a["blocks"][1]["rows"]
    assert rows and all(r["token"].startswith("psn:v1:sub:") and len(r["short"]) == 8 for r in rows)
    # a follow-up keeps the subject: the same list, counted by segment
    b = ask(client, "and which segments are they in?", context=a["context"])
    assert b["context"]["intent"] == "by_dim" and f"{k['high_risk']:,} subscribers" in b["answer"]

    a = ask(client, "which devices sit behind the most tickets?")
    assert "graph" in kinds(a) and a["trace"][0]["tool"] == "graph" and a["trace"][0]["code"]["lang"] == "gql"
    a = ask(client, "how good is the churn model?")
    assert f"{data['churn']['model']['auc']:.3f}" in a["answer"] and "code" in kinds(a)
    a = ask(client, "segment the customers and tell me what to do")
    assert "rules written for each segment" in a["answer"] and kinds(a)[-1] == "action"
    a = ask(client, "is this data anonymous?")
    assert a["answer"].startswith("It is protected, not anonymous") and "risk-free" in a["answer"]
    a = ask(client, "what's the weather like?")
    assert a["blocks"] == [] and a["trace"] == [] and "rules, not a language model" in a["answer"] and len(a["suggestions"]) >= 4
    assert "Too" not in a["answer"]

    # nothing an answer carries comes from the source
    values = source_values()
    for q in ("Who is most likely to churn next?", "Why are customers leaving?", "what is protected in this copy?"):
        dump = json.dumps(ask(client, q))
        assert not [v for v in values if v in dump]
    events = client.get("/api/audit", params={"type": "ask.answered"}).json()["events"]
    assert events and "question" not in json.dumps(events).lower().replace("analyst question answered", "")


def test_ask_refuses_identities_by_rule(mid, client):
    published(client)
    k = client.get("/api/insights/churn", headers=ANALYST).json()["churn"]["kpis"]
    for q in ("Give me their names and phone numbers", "list the emails of the top 10 at risk", "decrypt the emails",
              "who are they really?", "export national IDs for Doha"):
        a = ask(client, q)
        assert a["refused"] and a["answer"].startswith("I can't, and that is by design"), q
        assert a["provider"]["id"] == "rules" and "gate" in a["provider"]
        assert not [v for v in source_values() if v in json.dumps(a)]
    a = ask(client, "Give me their names and phone numbers")
    action = next(b for b in a["blocks"] if b["type"] == "action")
    assert action["kind"] == "reid" and action["count"] == k["high_risk"]
    shown = next(b for b in a["blocks"] if b["type"] == "table")
    assert {r["column"]: r["method"] for r in shown["rows"]}["email"] == "ENCRYPT"
    # asking how a column is protected is not asking for its values
    assert not ask(client, "How is the email column protected?")["refused"]
    assert not ask(client, "Is the phone number masked or hashed?")["refused"]
    refused = client.get("/api/audit", params={"type": "ask.refused"}).json()["events"]
    assert len(refused) == 6 and refused[0]["status"] == "blocked"


def gemini_reply(*parts: dict) -> dict:
    return {"candidates": [{"content": {"role": "model", "parts": list(parts)}, "finishReason": "STOP"}]}


def test_gemini_plans_and_words_but_never_gets_an_identity(mid, client, monkeypatch):
    from app.ask import gemini
    published(client)
    values = source_values()
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        body = json.loads(request.content)
        if len(body["contents"]) == 1:
            return httpx.Response(200, json=gemini_reply(
                {"functionCall": {"name": "subscribers", "id": "c1", "args": {"group_by": "plan", "metrics": ["subscribers", "churn_rate"]}},
                 "thoughtSignature": "sig-1"},
                {"functionCall": {"name": "nope", "args": {}}}))
        return httpx.Response(200, json=gemini_reply({"text": "Churn is highest on **Prepaid Flex**."}))

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-not-real")
    monkeypatch.setattr(gemini, "transport_override", httpx.MockTransport(handler))

    status = client.get("/api/ask", headers=ANALYST).json()
    assert status["provider"]["id"] == "gemini" and status["gemini"] == {"configured": True, "model": "gemini-flash-latest"}
    health = client.get("/api/health").json()["integrations"]["analyst_model"]
    assert health["status"] == "active" and "never a source value" in health["detail"]

    a = ask(client, "Which plan churns most?")
    assert a["provider"]["id"] == "gemini" and a["answer"] == "Churn is highest on **Prepaid Flex**."
    assert [s["tool"] for s in a["trace"]] == ["subscribers"] and kinds(a) == ["chart", "table"]
    assert len(seen) == 2 and all(r.headers["x-goog-api-key"] == "test-key-not-real" for r in seen)
    assert all("test-key-not-real" not in str(r.url) for r in seen) and seen[0].url.path.endswith("/models/gemini-flash-latest:generateContent")
    first, second = (json.loads(r.content) for r in seen)
    assert first["tools"][0]["functionDeclarations"] and "protected" in first["systemInstruction"]["parts"][0]["text"]
    # the model's turn goes back unchanged (thought signature included), then one response per call, errors as data
    assert second["contents"][1]["parts"][0]["thoughtSignature"] == "sig-1"
    replies = second["contents"][2]["parts"]
    assert second["contents"][2]["role"] == "user" and [p["functionResponse"]["name"] for p in replies] == ["subscribers", "nope"]
    assert replies[0]["functionResponse"]["id"] == "c1" and replies[0]["functionResponse"]["response"]["rows"]
    assert "no tool called" in replies[1]["functionResponse"]["response"]["error"]
    sent = b"".join(r.content for r in seen).decode()
    assert not [v for v in values if v in sent] and "enc:v1" not in sent
    assert "test-key-not-real" not in json.dumps(a)

    # an identity request never reaches the model
    seen.clear()
    refused = ask(client, "Give me their names and phone numbers")
    assert refused["refused"] and refused["provider"]["id"] == "rules" and seen == []

    # the analyst can ask for the rules engine; a failing model falls back to it and says so
    assert ask(client, "Which plan churns most?", provider="rules")["provider"]["id"] == "rules" and seen == []
    monkeypatch.setattr(gemini, "transport_override", httpx.MockTransport(
        lambda request: httpx.Response(429, json={"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "quota"}})))
    fallen = ask(client, "Which plan churns most?")
    assert fallen["provider"]["id"] == "rules" and "HTTP 429 RESOURCE_EXHAUSTED" in fallen["provider"]["fallback"]
    assert fallen["blocks"] and fallen["trace"]


def test_the_analyst_reaches_only_the_protected_side(mid, client):
    run = published(client)
    rid = run["id"]
    for path in ("/api/insights/churn", "/api/insights/cohort", "/api/ask", "/api/graph", "/api/analytics/churn",
                 f"/api/runs/{rid}", f"/api/runs/{rid}/metadata", f"/api/runs/{rid}/validation", f"/api/runs/{rid}/destination"):
        assert client.get(path, headers=ANALYST).status_code == 200, path
    blocked = [("get", "/api/sources"), ("get", "/api/sources/seeded/tables/customer_profiles/preview"),
               ("get", f"/api/runs/{rid}/preview"), ("get", f"/api/runs/{rid}/comparison"), ("get", f"/api/runs/{rid}/findings"),
               ("get", f"/api/runs/{rid}/policy"), ("get", f"/api/runs/{rid}/export"), ("get", "/api/audit"),
               ("get", f"/api/runs/{rid}/destination?reveal=true"), ("post", f"/api/runs/{rid}/revise"),
               ("post", "/api/runs"), ("patch", "/api/settings"), ("post", "/api/workspace/reset"), ("get", "/api/documents")]
    for method, path in blocked:
        r = client.request(method.upper(), path, headers=ANALYST, json={} if method != "get" else None)
        assert r.status_code == 403 and r.json()["detail"]["code"] == "FORBIDDEN_ROLE", (method, path, r.status_code)
    who = client.get("/api/identity", headers=ANALYST).json()
    assert who["acting"]["id"] == "analyst" and who["authentication"] == "none" and len(who["identities"]) == 3
    assert client.get("/api/identity").json()["acting"]["id"] == "privacy"
    assert client.get("/api/identity", headers={"X-DS-User": "someone-else"}).json()["acting"]["id"] == "privacy"


def test_only_the_privacy_office_approves(client):
    engineer = {"X-DS-User": "engineer"}
    run = awaiting(client)
    pol = accept_reviews(client, run["id"])
    # the engineer prepares and edits; the decision is refused
    r = client.patch(f"/api/runs/{run['id']}/policy", headers=engineer, json={"changes": [
        {"rule_id": rule(pol, "customer_profiles", "email")["id"], "action": "MASK", "rationale": "engineer edit"}]})
    assert r.status_code == 200, r.text
    version = r.json()["version"]
    denied = client.post(f"/api/runs/{run['id']}/approve", headers=engineer, json={"policy_version": version})
    assert denied.status_code == 403 and denied.json()["detail"]["code"] == "FORBIDDEN_ROLE"
    assert client.post("/api/workspace/reset", headers=engineer, json={"confirm": "RESET"}).status_code == 403
    edit = client.get("/api/audit", params={"run_id": run["id"], "type": "policy.edited"}).json()["events"][0]
    assert edit["actor"] == "Data Engineering"

    # four eyes: with the setting on, whoever last edited the plan cannot be the one who approves it
    assert client.patch("/api/settings", json={"four_eyes": True}).json()["four_eyes"] is True
    r = client.patch(f"/api/runs/{run['id']}/policy", json={"changes": [
        {"rule_id": rule(pol, "customer_profiles", "email")["id"], "action": "ENCRYPT", "rationale": "approver edit"}]})
    own = client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": r.json()["version"]})
    assert own.status_code == 409 and own.json()["detail"]["code"] == "FOUR_EYES"
    r = client.patch(f"/api/runs/{run['id']}/policy", headers=engineer, json={"changes": [
        {"rule_id": rule(pol, "customer_profiles", "email")["id"], "action": "MASK", "rationale": "engineer edit again"}]})
    ok = client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": r.json()["version"]})
    assert ok.status_code == 200 and ok.json()["state"] == "APPROVED"
    approval = client.get("/api/audit", params={"run_id": run["id"], "type": "policy.approved"}).json()["events"][0]
    assert approval["actor"] == "Privacy Office"
