"""End-to-end smoke run against a LIVE backend (real HTTP, real SSE).

    cd backend && python3 -m uvicorn app.main:app --port 8000      # terminal 1
    cd backend && python3 -m scripts.e2e_smoke                     # terminal 2

Drives the seeded-database scenario and the novel-spreadsheet upload scenario
through the same API the one-screen workspace uses:

    create (auto_recommend) → scan → plan → live preview → Hash / Mask / Encrypt for
    everything → approve → write (auto_publish) → written preview → data passport → export

Nothing is approved silently: the script plays the analyst and records explicit
review decisions and the approval.
"""
from __future__ import annotations

import argparse
import json
import sys
import threading
import time

import httpx


def wait_for(client: httpx.Client, run_id: str, states: tuple[str, ...], timeout: float = 600.0) -> dict:
    end = time.time() + timeout
    while True:
        run = client.get(f"/api/runs/{run_id}").json()
        if run["state"] in states:
            return run
        if run["state"] in ("FAILED", "CANCELLED") or time.time() > end:
            raise SystemExit(f"run stopped in state {run['state']}: {run.get('error')}")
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


def timed_get(client: httpx.Client, url: str, **params) -> tuple[dict, float]:
    started = time.perf_counter()
    r = client.get(url, params=params)
    r.raise_for_status()
    return r.json(), (time.perf_counter() - started) * 1000


def pipeline(client: httpx.Client, base: str, label: str, body: dict) -> dict:
    print(f"\n=== {label} ===")
    body = {**body, "options": {**body.get("options", {}), "auto_recommend": True}}
    run = client.post("/api/runs", json=body).json()
    rid = run["id"]
    print(f"run {run['short_id']} created · {len(run['tables'])} table(s) · {run['stats']['records_total']:,} records · snapshot {run['snapshot_hash'][:12]}…")
    sink: list = []
    stop = threading.Event()
    listener = threading.Thread(target=sse_listener, args=(base, rid, sink, stop), daemon=True)
    listener.start()
    empty, _ = timed_get(client, f"/api/runs/{rid}/preview")
    assert empty["available"] is False and empty["rows"] == []

    t = time.time()
    client.post(f"/api/runs/{rid}/scan").raise_for_status()
    run = wait_for(client, rid, ("AWAITING_APPROVAL",))                      # scan → plan, chained by auto_recommend
    s = run["stats"]
    print(f"scan + plan: {time.time() - t:.1f}s · {s['findings_total']:,} findings · {s['records_with_findings']:,} records with findings "
          f"· {s['fields_with_findings']}/{s['fields_total']} fields · {s['info_types_detected']} infoTypes")
    policy = client.get(f"/api/runs/{rid}/policy").json()
    print(f"policy v{policy['version']}: {policy['summary']['rules_total']} rules ({policy['summary']['sensitive_rules']} sensitive) · "
          f"actions {policy['summary']['actions']} · {policy['summary']['unresolved']} review(s) pending · provider {policy['provider']['label']}")

    # live preview: a dry run of the real transforms, nothing written
    table = run["tables"][0]["name"]
    preview, ms = timed_get(client, f"/api/runs/{rid}/preview", table=table)
    assert preview["available"] and preview["mode"] == "preview" and preview["rows"]
    print(f"preview ({table}, {len(preview['rows'])} rows): {ms:.0f} ms · mode {preview['mode']}")
    shown = 0
    for col in preview["columns"]:
        if col["examples"] and shown < 5:
            shown += 1
            e = col["examples"]
            print(f"   {col['name']:<20}{col['scope']:<7}{e['original_masked']:<22} HASH {e['HASH']:<26} MASK {e['MASK']:<22} ENCRYPT {e['ENCRYPT']}")
    slowest = max(timed_get(client, f"/api/runs/{rid}/preview", table=t_["name"])[1] for t_ in run["tables"])
    print(f"   slowest table preview: {slowest:.0f} ms")

    name_rule = next((r for r in policy["rules"] if r["info_type"] == "PERSON_NAME"), None)
    if name_rule:
        blocked = client.patch(f"/api/runs/{rid}/policy", json={"changes": [{"rule_id": name_rule["id"], "action": "RETAIN"}]})
        print(f"invalid choice (keep a name as-is): HTTP {blocked.status_code} {blocked.json()['detail']['code']}")
    early = client.post(f"/api/runs/{rid}/transform", json={})
    print(f"write before approval: HTTP {early.status_code} {early.json()['detail']['code']}")

    # the analyst reviews the uncertain findings, then tries each method on everything
    pending = [{"rule_id": r["id"], "accept_review": True} for r in policy["rules"] if r["review_status"] == "pending"]
    if pending:
        policy = client.patch(f"/api/runs/{rid}/policy", json={"changes": pending}).json()
    for method in ("HASH", "MASK", "ENCRYPT", "RECOMMENDED"):
        r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": method})
        r.raise_for_status()
        policy = r.json()
        assert policy["can_approve"], (method, policy["blocking"])
        join = next(c for c in policy["checks"] if c["id"] == "join_consistency")
        sample, ms = timed_get(client, f"/api/runs/{rid}/preview", table=table, page_size=1)
        cell = next((c for c in sample["rows"][0]["protected"] if c["tokens"]), None)
        print(f"apply-all {method:<12}→ v{policy['version']} · actions {policy['summary']['actions']} · joins: {join['status']} · "
              f"approvable · preview {ms:.0f} ms · e.g. {cell['display'] if cell else '—'}")
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": policy["version"], "note": "e2e smoke approval"}).raise_for_status()
    print(f"approved policy v{policy['version']} (explicit analyst decision recorded)")

    t = time.time()
    client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True}).raise_for_status()
    run = wait_for(client, rid, ("PUBLISHED", "VALIDATION_FAILED"))
    assert run["state"] == "PUBLISHED", client.get(f"/api/runs/{rid}/validation").json()
    v = run["stats"]["validation"]
    print(f"write (transform + validate + publish): {time.time() - t:.1f}s · {run['stats']['transform']['action_counts']} · "
          f"quarantined {run['stats']['transform']['quarantined']} · validation {v['passed']}/{v['total']} passed, {v['failed']} failed, {v['warnings']} warning(s)")
    dest = client.get(f"/api/runs/{rid}/destination").json()
    print(f"published: {dest['publish']['rows']:,} rows in {dest['publish']['tables']} table(s) → {dest['destination']['location']} · verified={dest['publish']['verified']}")
    written, ms = timed_get(client, f"/api/runs/{rid}/preview", table=table)
    assert written["mode"] == "written" and written["rows"]
    print(f"preview after write: mode {written['mode']} · {written['total_rows']:,} rows · {ms:.0f} ms")

    passport = client.get(f"/api/runs/{rid}/metadata").json()
    assert passport["destination"]["published"] and passport["validation"]["status"] == "passed"
    methods: dict[str, int] = {}
    for t_ in passport["tables"]:
        for c in t_["columns"]:
            methods[c["method"]] = methods.get(c["method"], 0) + 1
    download = client.get(f"/api/runs/{rid}/metadata", params={"download": 1})
    print(f"passport: source {passport['source']['name']} ({passport['source']['connector_id']}, {passport['source']['classification']}) · "
          f"policy v{passport['policy']['version']} by {passport['policy']['approved_by']} · columns by method {methods} · "
          f"{download.headers['content-disposition']}")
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
        print(f"seeded source: {seeded['table_count']} tables · {seeded['row_count']:,} rows · {seeded['status']} · classification {seeded['classification']}")
        print("connectors: " + " · ".join(f"{c['id']}={c['status']}({c['verified']})"
                                          for c in client.get("/api/connectors").json()["connectors"]))

        pipeline(client, args.base, "Seeded customer database → churn analytics", {
            "source_id": "seeded", "objective": "churn_analytics", "destination": {"type": "sqlite"}})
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
            "source_id": source["id"], "objective": "support_analytics", "destination": {"type": "file"}})
    print("\nE2E SMOKE OK")


if __name__ == "__main__":
    try:
        main()
    except httpx.ConnectError:
        sys.exit("Backend is not reachable. Start it first: cd backend && python3 -m uvicorn app.main:app --port 8000")
