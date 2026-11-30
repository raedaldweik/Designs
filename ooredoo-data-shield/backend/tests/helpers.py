from __future__ import annotations

import time

BUSY = {"DRAFT", "SCANNING", "POLICY_PROPOSED", "TRANSFORMING", "VALIDATING", "PUBLISHING"}


def wait_run(client, run_id: str, timeout: float = 90.0) -> dict:
    end = time.time() + timeout
    run = client.get(f"/api/runs/{run_id}").json()
    while run["state"] in BUSY:
        if time.time() > end:
            raise AssertionError(f"run stuck in {run['state']}")
        time.sleep(0.03)
        run = client.get(f"/api/runs/{run_id}").json()
    return run


def wait_state(client, run_id: str, states, timeout: float = 90.0) -> dict:
    """Poll until the run reaches one of ``states`` (chained jobs pass through non-busy states)."""
    states = {states} if isinstance(states, str) else set(states)
    end = time.time() + timeout
    while True:
        run = client.get(f"/api/runs/{run_id}").json()
        if run["state"] in states:
            return run
        if time.time() > end:
            raise AssertionError(f"run is {run['state']}, expected one of {sorted(states)}")
        time.sleep(0.03)


def create_run(client, source_id: str = "seeded", objective: str = "churn_analytics", recovery: bool = True,
               tables: list[str] | None = None, options: dict | None = None, dataset: str | None = None,
               dest_type: str = "sqlite") -> dict:
    body = {"source_id": source_id, "objective": objective,
            "destination": {"type": dest_type, **({"dataset": dataset} if dataset else {})},
            "options": {"allow_email_recovery": recovery, **(options or {})}}
    if tables:
        body["tables"] = tables
    r = client.post("/api/runs", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def scanned(client, **kw) -> dict:
    run = create_run(client, **kw)
    r = client.post(f"/api/runs/{run['id']}/scan")
    assert r.status_code == 200, r.text
    run = wait_run(client, run["id"])
    assert run["state"] == "SCANNED", run
    return run


def awaiting(client, **kw) -> dict:
    run = scanned(client, **kw)
    r = client.post(f"/api/runs/{run['id']}/recommend")
    assert r.status_code == 200, r.text
    assert r.json()["state"] == "AWAITING_APPROVAL"
    return r.json()


def policy(client, run_id: str) -> dict:
    return client.get(f"/api/runs/{run_id}/policy").json()


def rule(pol: dict, table: str, column: str, info_type: str | None = None) -> dict:
    for r in pol["rules"]:
        if r["table"] == table and r["column"] == column and (info_type is None or r["info_type"] == info_type):
            return r
    raise AssertionError(f"rule not found: {table}.{column} {info_type}")


def accept_reviews(client, run_id: str) -> dict:
    pol = policy(client, run_id)
    pending = [{"rule_id": r["id"], "accept_review": True} for r in pol["rules"] if r["review_status"] == "pending"]
    if pending:
        r = client.patch(f"/api/runs/{run_id}/policy", json={"changes": pending})
        assert r.status_code == 200, r.text
        pol = r.json()
    return pol


def approved(client, **kw) -> dict:
    run = awaiting(client, **kw)
    pol = accept_reviews(client, run["id"])
    r = client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"], "note": "test approval"})
    assert r.status_code == 200, r.text
    assert r.json()["state"] == "APPROVED"
    return r.json()


def ready(client, **kw) -> dict:
    run = approved(client, **kw)
    r = client.post(f"/api/runs/{run['id']}/transform", json={})
    assert r.status_code == 200, r.text
    run = wait_run(client, run["id"])
    assert run["state"] == "READY_TO_PUBLISH", client.get(f"/api/runs/{run['id']}/validation").json()
    return run


def published(client, **kw) -> dict:
    run = ready(client, **kw)
    r = client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True})
    assert r.status_code == 200, r.text
    run = wait_run(client, run["id"])
    assert run["state"] == "PUBLISHED", run
    return run


def error_code(response) -> str:
    return response.json()["detail"]["code"]
