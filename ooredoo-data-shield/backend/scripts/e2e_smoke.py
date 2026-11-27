"""End-to-end smoke run against a LIVE backend (real HTTP, real SSE).

    cd backend && python3 -m uvicorn app.main:app --port 8000      # terminal 1
    cd backend && python3 -m scripts.e2e_smoke                     # terminal 2

Drives the seeded-database scenario and the novel-spreadsheet upload scenario
through the same API the UI uses. Nothing is auto-approved silently: the script
plays the analyst and records explicit review decisions, approval and publish.
"""
from __future__ import annotations

import argparse
import json
import sys
import threading
import time

import httpx

BUSY = {"DRAFT", "SCANNING", "POLICY_PROPOSED", "TRANSFORMING", "VALIDATING", "PUBLISHING"}


def wait(client: httpx.Client, run_id: str, timeout: float = 300.0) -> dict:
    end = time.time() + timeout
    while True:
        run = client.get(f"/api/runs/{run_id}").json()
        if run["state"] not in BUSY:
            return run
        if time.time() > end:
            raise SystemExit(f"timeout in state {run['state']}")
        time.sleep(0.1)


def sse_listener(base: str, run_id: str, sink: list, stop: threading.Event) -> None:
    with httpx.Client(base_url=base, timeout=None) as c:
        with c.stream("GET", f"/api/runs/{run_id}/events") as r:
            event = {}
            for line in r.iter_lines():
                if stop.is_set():
                    break
                if line.startswith("id: "):
                    event["id"] = int(line[4:])
                elif line.startswith("event: "):
                    event["event"] = line[7:]
                elif line.startswith("data: "):
                    event["data"] = json.loads(line[6:])
                elif line == "" and event:
                    sink.append(event)
                    event = {}


def pipeline(client: httpx.Client, base: str, label: str, body: dict) -> dict:
    print(f"\n=== {label} ===")
    run = client.post("/api/runs", json=body).json()
    rid = run["id"]
    print(f"run {run['short_id']} created · {len(run['tables'])} table(s) · {run['stats']['records_total']:,} records · snapshot {run['snapshot_hash'][:12]}…")
    sink: list = []
    stop = threading.Event()
    listener = threading.Thread(target=sse_listener, args=(base, rid, sink, stop), daemon=True)
    listener.start()

    t = time.time()
    client.post(f"/api/runs/{rid}/scan").raise_for_status()
    run = wait(client, rid)
    scan_s = time.time() - t
    assert run["state"] == "SCANNED", run
    s = run["stats"]
    print(f"scan: {scan_s:.1f}s · {s['findings_total']:,} findings · {s['records_with_findings']:,} records with findings "
          f"({s['records_with_high_risk']:,} high risk) · {s['fields_with_findings']}/{s['fields_total']} fields · {s['info_types_detected']} infoTypes")
    summary = client.get(f"/api/runs/{rid}/findings/summary").json()
    for item in summary["by_info_type"]:
        print(f"   {item['info_type']:<26}{item['findings']:>8,}  in {item['fields']} field(s)")
    for h in summary["free_text_highlights"][:3]:
        print(f"   free-text example: {h['info_type']} in {h['table']}.{h['column']} ({h['record_locator']}): {h['masked_excerpt'][:80]}")

    client.post(f"/api/runs/{rid}/recommend").raise_for_status()
    policy = client.get(f"/api/runs/{rid}/policy").json()
    print(f"policy v{policy['version']}: {policy['summary']['rules_total']} rules ({policy['summary']['sensitive_rules']} sensitive) · "
          f"actions {policy['summary']['actions']} · {policy['summary']['unresolved']} review(s) pending · provider {policy['provider']['mode']}")
    name_rule = next((r for r in policy["rules"] if r["info_type"] == "PERSON_NAME"), None)
    if name_rule:
        blocked = client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": name_rule["id"], "action": "RETAIN"}]})
        print(f"invalid choice (RETAIN a name): HTTP {blocked.status_code} {blocked.json()['detail']['code']}")
    early = client.post(f"/api/runs/{rid}/transform", json={})
    print(f"transform before approval: HTTP {early.status_code} {early.json()['detail']['code']}")
    pending = [{"rule_id": r["id"], "accept_review": True} for r in policy["rules"] if r["review_status"] == "pending"]
    if pending:
        policy = client.patch(f"/api/runs/{rid}/policy", json={"changes": pending}).json()
    assert policy["can_approve"], policy["blocking"]
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": policy["version"], "note": "e2e smoke approval"}).raise_for_status()
    print(f"approved policy v{policy['version']} (explicit analyst decision recorded)")

    t = time.time()
    client.post(f"/api/runs/{rid}/transform", json={}).raise_for_status()
    while client.get(f"/api/runs/{rid}").json()["state"] == "TRANSFORMING":
        time.sleep(0.05)
    transform_s = time.time() - t
    run = wait(client, rid)
    validate_s = time.time() - t - transform_s
    assert run["state"] == "READY_TO_PUBLISH", client.get(f"/api/runs/{rid}/validation").json()
    v = run["stats"]["validation"]
    print(f"transform: {transform_s:.1f}s · {run['stats']['transform']['action_counts']} · quarantined {run['stats']['transform']['quarantined']}")
    print(f"validation: {validate_s:.1f}s · {v['passed']}/{v['total']} passed, {v['failed']} failed, {v['warnings']} warning(s)")

    t = time.time()
    client.post(f"/api/runs/{rid}/publish", json={"confirm": True}).raise_for_status()
    run = wait(client, rid)
    assert run["state"] == "PUBLISHED", run
    dest = client.get(f"/api/runs/{rid}/destination").json()
    print(f"publish: {time.time() - t:.1f}s · {dest['publish']['rows']:,} rows in {dest['publish']['tables']} table(s) → {dest['destination']['location']} · verified={dest['publish']['verified']}")
    for fmt in ("xlsx", "csv"):
        t = time.time()
        r = client.get(f"/api/runs/{rid}/export", params={"format": fmt})
        r.raise_for_status()
        print(f"export {fmt}: {len(r.content):,} bytes in {time.time() - t:.1f}s · {r.headers['content-disposition']}")

    time.sleep(0.6)
    stop.set()
    listed = client.get(f"/api/runs/{rid}/events/list", params={"limit": 2000}).json()["events"]
    ids = [e["id"] for e in sink]
    assert ids == sorted(ids) and len(set(ids)) == len(ids), "SSE ids must be strictly increasing"
    assert len(sink) >= len(listed) - 3, (len(sink), len(listed))
    print(f"SSE: received {len(sink)} live events (of {len(listed)} persisted), strictly ordered; first={sink[0]['event']} last={sink[-1]['event']}")
    audit = client.get(f"/api/runs/{rid}/audit").json()["events"]
    print("audit:", " → ".join(e["type"] for e in audit))
    return run


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    with httpx.Client(base_url=args.base, timeout=120.0) as client:
        health = client.get("/api/health").json()
        print(f"backend {health['version']} · {health['environment']['label']} · {health['ai']['label']}")
        cors = client.get("/api/health", headers={"Origin": "http://localhost:3000"})
        print("CORS allow-origin:", cors.headers.get("access-control-allow-origin"))
        seeded = client.get("/api/sources/seeded").json()
        print(f"seeded source: {seeded['table_count']} tables · {seeded['row_count']:,} rows · {seeded['status']}")

        pipeline(client, args.base, "Seeded customer database → churn analytics", {
            "source_id": "seeded", "objective": "churn_analytics", "destination": {"type": "sqlite"},
            "options": {"allow_email_recovery": True}})
        churn = client.get("/api/analytics/churn").json()
        assert churn["available"], churn["reason"]
        print(f"churn analytics (protected tables only): {churn['kpis']}")
        for d in churn["drivers"]:
            print(f"   {d['label']:<26} {d['churn_rate_high']:.1%} vs {d['churn_rate_low']:.1%}  lift {d['lift']}")

        sample = client.get("/api/sample-spreadsheet")
        sample.raise_for_status()
        up = client.post("/api/sources/upload", files={"file": ("novel_synthetic_sample.xlsx", sample.content)},
                         data={"synthetic_attestation": "true"})
        up.raise_for_status()
        source = up.json()["source"]
        print(f"\nupload accepted: {source['name']} · {source['table_count']} sheet(s) · {source['row_count']} rows · warnings: {up.json()['warnings']}")
        pipeline(client, args.base, "Novel uploaded spreadsheet → protected file export", {
            "source_id": source["id"], "objective": "support_analytics", "destination": {"type": "file"},
            "options": {"allow_email_recovery": False}})
    print("\nE2E SMOKE OK")


if __name__ == "__main__":
    try:
        main()
    except httpx.ConnectError:
        sys.exit("Backend is not reachable. Start it first: cd backend && python3 -m uvicorn app.main:app --port 8000")
