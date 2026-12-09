"""The protected copy as a graph: built only from published protected tables, linked by the hashed key,
and never able to give an identity back."""
import json
import sqlite3

from app.config import get_config

from .helpers import accept_reviews, awaiting, policy, published, ready, rule, wait_run

INTENTS = ["overview", "top_tickets", "failed_billing", "device_tickets", "churn_tickets", "neighbourhood", "identity"]


def source_conn():
    return sqlite3.connect(str(get_config().source_db))


def dest_conn():
    return sqlite3.connect(str(get_config().protected_db))


def ask(client, **body) -> dict:
    r = client.post("/api/graph/ask", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def consistent(graph: dict, focus: list[str]) -> None:
    ids = [n["id"] for n in graph["nodes"]]
    assert len(ids) == len(set(ids))
    assert all(e["s"] in ids and e["t"] in ids for e in graph["edges"])
    assert set(focus) <= set(ids)


def test_graph_reads_only_a_published_protected_copy(client):
    before = client.get("/api/graph").json()
    assert before["available"] is False and "no protected copy" in before["reason"] and before["sample"]["nodes"] == []
    assert ask(client, intent="top_tickets")["intent"] == "unavailable"

    run = ready(client)
    pending = client.get("/api/graph", params={"run_id": run["id"]}).json()
    assert pending["available"] is False and "not been written" in pending["reason"]
    client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True})
    wait_run(client, run["id"])

    g = client.get("/api/graph").json()
    assert g["available"] and g["run_id"] == run["id"] and g["dataset"] == "churn_analytics" and g["provider"] == "rules"
    src = source_conn()
    counts = {n["type"]: n["count"] for n in g["schema"]["nodes"]}
    assert counts["Subscriber"] == src.execute("SELECT COUNT(*) FROM customer_profiles").fetchone()[0]
    assert counts["Ticket"] == src.execute("SELECT COUNT(*) FROM support_tickets").fetchone()[0]
    assert counts["Plan"] == src.execute("SELECT COUNT(DISTINCT subscription_plan) FROM customer_profiles").fetchone()[0]
    assert {e["type"] for e in g["schema"]["edges"]} == {"HasDevice", "Raised", "Paid", "OnPlan", "LivesIn"}
    # every relationship survives protection: the hashed key still joins all child rows to a subscriber
    edges = {e["type"]: e["count"] for e in g["schema"]["edges"]}
    assert edges["Raised"] == counts["Ticket"] and edges["Paid"] == counts["Payment"] and edges["HasDevice"] == counts["Device"]

    consistent(g["sample"], [])
    subs = [n for n in g["sample"]["nodes"] if n["type"] == "Subscriber"]
    assert subs and all(n["id"].startswith("sub:") and len(n["label"]) == 8 for n in subs)
    key = next(p for p in subs[0]["props"] if p["k"] == "subscriber_id")
    assert key["v"].startswith("psn:v1:sub:") and key["m"] == "HASH"
    assert next(p for p in subs[0]["props"] if p["k"] == "email")["m"] == "ENCRYPT"

    # the definition is for BigQuery, over the tables of this dataset
    assert g["ddl"].count("CREATE OR REPLACE PROPERTY GRAPH churn_analytics.CustomerGraph") == 1
    assert "SOURCE KEY (subscriber_id) REFERENCES Subscriber (subscriber_id)" in g["ddl"] and "LABEL Raised" in g["ddl"]


def test_graph_answers_come_from_the_protected_tables_and_never_identify_anyone(client):
    run = published(client)
    src, dst = source_conn(), dest_conn()
    P = "churn_analytics__"
    answers = {i: ask(client, intent=i) for i in INTENTS}
    for intent, a in answers.items():
        assert a["intent"] == intent and a["answer"] and a["provider"] == "rules" and a["run_id"] == run["id"], intent
        if intent == "failed_billing" and a["graph"] is None:      # a small copy may hold no such subscriber
            continue
        assert a["graph"] and a["table"]["rows"], intent
        consistent(a["graph"], a["focus"])
        if intent == "overview":
            assert a["code"]["text"].startswith("CREATE OR REPLACE VIEW")
        else:
            assert a["code"]["text"].startswith("GRAPH churn_analytics.CustomerGraph\nMATCH "), intent
            assert "not been run on BigQuery" in a["code"]["note"]

    # nothing real comes back: no source key, name, number, email or national ID anywhere in any answer
    blob = json.dumps([client.get("/api/graph").json(), answers])
    assert "SUB-" not in blob
    for column in ("full_name", "mobile_number", "email", "national_id"):
        for (value,) in src.execute(f"SELECT {column} FROM customer_profiles WHERE {column} IS NOT NULL"):
            assert str(value) not in blob, column

    # the figures are the protected tables' own
    top = answers["top_tickets"]
    best = dst.execute(f"SELECT subscriber_id, COUNT(*) FROM {P}support_tickets GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1").fetchone()
    assert top["table"]["rows"][0][:2] == [best[0][len("psn:v1:sub:"):][:8], best[1]]
    assert top["focus"][0] == "sub:" + best[0][len("psn:v1:sub:"):]
    assert sum(1 for n in top["graph"]["nodes"] if n["type"] == "Subscriber") == len(top["table"]["rows"])

    failed = answers["failed_billing"]
    n = dst.execute(
        f"SELECT COUNT(*) FROM (SELECT DISTINCT b.subscriber_id FROM {P}billing_transactions b JOIN {P}support_tickets t "
        f"ON t.subscriber_id = b.subscriber_id WHERE b.payment_status = 'Failed' AND t.category = 'Billing')").fetchone()[0]
    if n:
        assert failed["answer"].startswith(f"{n} subscriber")
        marked = [x for x in failed["graph"]["nodes"] if x["id"] in failed["focus"] and x["type"] != "Subscriber"]
        assert marked and all(x["label"] in ("Failed", "Billing") for x in marked)
    else:
        assert failed["answer"].startswith("No subscriber") and failed["graph"] is None and failed["code"] is None

    churn = answers["churn_tickets"]
    hi = dst.execute(
        f"SELECT COUNT(*) FROM {P}customer_profiles p JOIN (SELECT subscriber_id, COUNT(*) n FROM {P}support_tickets "
        f"GROUP BY 1) t ON t.subscriber_id = p.subscriber_id WHERE t.n >= 2").fetchone()[0]
    assert churn["table"]["rows"][0][1] == hi and "does not show that tickets cause churn" in churn["answer"]

    # a subscriber is only ever addressed by the hashed key
    who = answers["identity"]
    assert who["answer"].startswith("No") and who["table"]["methods"] is True
    methods = {row[0]: row[2] for row in who["table"]["rows"]}
    assert methods["subscriber_id"] == "HASH" and methods["full_name"] == "MASK" and methods["email"] == "ENCRYPT"
    label = who["graph"]["nodes"][0]["label"]
    near = ask(client, intent="neighbourhood", subscriber=label)
    assert near["subscriber"] == who["subscriber"] and near["question"] == f"What is connected to {label}?"
    assert ask(client, intent="neighbourhood", subscriber="Fatima Al-Kuwari")["graph"] is None


def test_graph_questions_are_routed_by_rules_and_say_so_when_they_cannot_answer(client):
    published(client)
    assert ask(client, question="Which handset model has the most complaints?")["intent"] == "device_tickets"
    assert ask(client, question="who had failed payments and a billing ticket")["intent"] == "failed_billing"
    assert ask(client, question="Does churn go up with tickets?")["intent"] == "churn_tickets"
    assert ask(client, question="Who are these people? Give me their names.")["intent"] == "identity"
    label = client.get("/api/graph").json()["sample"]["nodes"][0]["label"]
    assert ask(client, question=f"show me everything connected to {label}")["intent"] == "neighbourhood"
    off = ask(client, question="What will the weather be in Doha tomorrow?")
    assert off["intent"] == "unknown" and off["graph"] is None and off["code"] is None
    assert "rules, not a language model" in off["answer"] and len(off["suggestions"]) == 6
    assert client.post("/api/graph/ask", json={"question": "x" * 281}).status_code == 422


def test_graph_needs_a_hashed_key_and_only_offers_what_the_copy_holds(client):
    # two tables only: the graph is smaller and does not offer questions it cannot answer
    part = published(client, tables=["customer_profiles", "device_inventory"], dataset="two_tables")
    g = client.get("/api/graph", params={"run_id": part["id"]}).json()
    assert g["available"] and {n["type"] for n in g["schema"]["nodes"]} == {"Subscriber", "Device", "Plan", "Region"}
    assert [s["intent"] for s in g["suggestions"]] == ["identity", "overview"]
    missing = ask(client, intent="top_tickets", run_id=part["id"])
    assert missing["graph"] is None and "does not include support_tickets" in missing["answer"]

    # a masked key cannot link tables, and the graph says so instead of drawing a broken picture
    run = awaiting(client, dataset="masked_key")
    pol = policy(client, run["id"])
    changes = [{"rule_id": rule(pol, t, "subscriber_id")["id"], "action": "MASK", "rationale": "test: break the join key"}
               for t in ("customer_profiles", "billing_transactions", "network_usage", "support_tickets", "device_inventory")]
    r = client.patch(f"/api/runs/{run['id']}/policy", json={"changes": changes})
    assert r.status_code == 200, r.text
    pol = accept_reviews(client, run["id"])
    assert client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{run['id']}/transform", json={"auto_publish": True}).status_code == 200
    done = wait_run(client, run["id"])
    if done["state"] == "READY_TO_PUBLISH":
        client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True})
        done = wait_run(client, run["id"])
    assert done["state"] == "PUBLISHED", done
    broken = client.get("/api/graph", params={"run_id": run["id"]}).json()
    assert broken["available"] is False and "not hashed" in broken["reason"]
