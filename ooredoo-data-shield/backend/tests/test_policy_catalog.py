"""Policy catalogue, metadata classification, reviewer identity and production wording."""
from __future__ import annotations

import json
import re
import sqlite3

from app.config import get_config
from app.detectors.engine import NAME_RULES, SPECS, ColumnContext, detect, schema_hint
from app.enums import DEFAULT_SEVERITY
from app.transforms import crypto
from app.transforms.masking import mask_text

from .helpers import (accept_reviews, awaiting, error_code, policy, published, rule, scanned, wait_run, wait_state)

DEFAULT_TIERS = {"CRITICAL": "C3", "HIGH": "C3", "MEDIUM": "C2", "LOW": "C1", "NONE": "C0"}
TERMINAL = {"PUBLISHED", "VALIDATION_FAILED", "FAILED", "CANCELLED"}


def catalog(client) -> dict:
    r = client.get("/api/policy")
    assert r.status_code == 200, r.text
    return r.json()


def by_type(cat: dict) -> dict:
    return {t["info_type"]: t for t in cat["info_types"]}


def patch(client, **body):
    return client.patch("/api/policy", json=body)


def audit_types(client) -> list[str]:
    return [e["type"] for e in client.get("/api/audit", params={"limit": 500}).json()["events"]]


def classification(client, source_id: str = "seeded") -> dict:
    r = client.get(f"/api/sources/{source_id}/classification")
    assert r.status_code == 200, r.text
    return r.json()


def columns(cls: dict, table: str) -> dict:
    return {c["name"]: c for c in next(t for t in cls["tables"] if t["name"] == table)["columns"]}


def finish(client, run_id: str) -> dict:
    """Accept reviews, approve and write a run that is awaiting approval."""
    pol = accept_reviews(client, run_id)
    assert client.post(f"/api/runs/{run_id}/approve", json={"policy_version": pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{run_id}/transform", json={"auto_publish": True}).status_code == 200
    return wait_state(client, run_id, TERMINAL)


# ───────────────────────── catalogue ─────────────────────────

def test_catalog_shape_is_read_from_the_engine_and_examples_are_real(client):
    cat = catalog(client)
    assert set(cat) == {"version", "updated_at", "updated_by", "info_types", "metadata_rules", "tiers", "hard_rules"}
    assert cat["version"] == 1 and cat["updated_by"] == "System" and cat["updated_at"].endswith("Z")
    types = by_type(cat)
    assert set(types) == {t for t in DEFAULT_SEVERITY if t not in ("NON_SENSITIVE", "FREE_TEXT")} and len(types) == 13
    for t, entry in types.items():
        assert set(entry) == {"info_type", "name", "description", "custom", "sensitivity", "tier", "detection",
                              "default_method", "allowed", "needs_review", "example"}
        assert entry["name"] and entry["description"] and "(custom)" not in entry["name"]
        assert entry["custom"] == t.startswith("CUSTOM_")
        assert entry["sensitivity"] == DEFAULT_SEVERITY[t] and entry["tier"] == DEFAULT_TIERS[entry["sensitivity"]]
        # detection = the real detectors of that type, nothing invented (no model: none is configured)
        assert [(d["id"], d["kind"], d["label"], d["description"]) for d in entry["detection"]] == [
            (s.id, s.kind, s.label, s.description) for s in SPECS if s.info_type == t]
        assert entry["detection"] and all(d["enabled"] for d in entry["detection"])
        assert entry["default_method"] == {"CUSTOM_SUBSCRIBER_ID": "HASH", "EMAIL_ADDRESS": "ENCRYPT"}.get(t, "MASK")
        assert entry["default_method"] in entry["allowed"]
        assert entry["allowed"] == ["HASH", "MASK", "ENCRYPT", "REDACT"] + (["RETAIN"] if t == "UNKNOWN_REVIEW" else [])
        assert entry["needs_review"] == (t == "UNKNOWN_REVIEW")
    assert types["LOCATION"]["sensitivity"] == "HIGH" and "LOW" in types["LOCATION"]["description"]
    assert "Network optimisation" in types["CUSTOM_IMEI"]["description"]          # objective default, read from the policy code
    assert "Revenue analytics" in types["CUSTOM_PAYMENT_REFERENCE"]["description"]

    # examples: one built-in value per type through the real HASH / MASK / ENCRYPT code — full values
    again = by_type(catalog(client))
    for t, entry in types.items():
        ex = entry["example"]
        assert set(ex) == {"input", "HASH", "MASK", "ENCRYPT"}
        column = {"DATE_OF_BIRTH": "date_of_birth"}.get(t, "value")
        found = detect(ex["input"], ColumnContext("t", column, "TEXT", schema_hint(column)))
        assert [(m.info_type, m.start, m.end) for m in found] == [(t, 0, len(ex["input"]))]      # the engine recognises it
        assert ex["HASH"] == crypto.pseudonym(crypto.domain_for(t), ex["input"]) and re.fullmatch(r"psn:v1:\w+:[0-9a-f]{64}", ex["HASH"])
        assert ex["MASK"] == mask_text(t, ex["input"]) and len(ex["MASK"]) == len(ex["input"]) and "*" in ex["MASK"]
        assert crypto.decrypt_value(ex["ENCRYPT"]) == ex["input"] and "…" not in ex["ENCRYPT"]
        assert again[t]["example"]["HASH"] == ex["HASH"] and again[t]["example"]["MASK"] == ex["MASK"]
        # random nonce per call; only the subscriber ID is encrypted deterministically (it is the join key)
        assert (again[t]["example"]["ENCRYPT"] == ex["ENCRYPT"]) == (t == "CUSTOM_SUBSCRIBER_ID")
    assert types["CUSTOM_SUBSCRIBER_ID"]["example"]["ENCRYPT"].startswith("enc:v1d:")
    assert types["EMAIL_ADDRESS"]["example"]["MASK"].endswith("@example.com")

    assert cat["tiers"] == [{"sensitivity": s, "tier": t} for s, t in DEFAULT_TIERS.items()]
    rules = {r["id"]: r for r in cat["metadata_rules"]}
    assert [r["id"] for r in cat["metadata_rules"]] == [r.id for r in NAME_RULES] + ["key.relationships", "type.numeric"]
    for r in cat["metadata_rules"]:
        assert set(r) == {"id", "label", "target", "pattern", "suggests", "effect", "enabled"} and r["enabled"] is True
    for nr in NAME_RULES:
        entry = rules[nr.id]
        assert (entry["target"], entry["suggests"]) == ("column_name", nr.info_type)
        assert entry["effect"].startswith("Hint only. Values are still inspected")
        for keyword in entry["pattern"].split(", "):                              # the keywords really are what the rule matches
            assert schema_hint(keyword) == nr.info_type, keyword
    assert "coarse-location detector depends on it" in rules["column.location"]["effect"]
    assert (rules["key.relationships"]["target"], rules["key.relationships"]["suggests"]) == ("key", None)
    assert (rules["type.numeric"]["target"], rules["type.numeric"]["suggests"]) == ("data_type", None)
    assert "joins survive" in rules["key.relationships"]["effect"] and "Not scanned as text" in rules["type.numeric"]["effect"]
    assert [h["id"] for h in cat["hard_rules"]] == ["no_raw_sensitive", "approval_binding", "validate_before_write", "keys_stay_inside"]
    assert all(h["label"] and h["detail"] for h in cat["hard_rules"])
    keys = json.loads(get_config().keys_file.read_text())["versions"][0]     # the key ring's only version
    blob = json.dumps(cat)
    assert keys["encryption_key"] not in blob and keys["hmac_key"] not in blob

    # reading never creates a version; an empty or no-op patch does not either
    assert patch(client).json()["version"] == 1
    assert patch(client, defaults=[{"info_type": "PHONE_NUMBER", "method": "MASK"}],
                 tiers=[{"sensitivity": "NONE", "tier": "C0"}, {"sensitivity": "HIGH", "tier": "C3"}],
                 metadata_rules=[{"id": "column.phone", "enabled": True}, {"id": "key.relationships", "enabled": True}],
                 detectors=[{"id": "email.pattern", "enabled": True}]).json()["version"] == 1
    assert "policy.catalog.changed" not in audit_types(client)


def test_local_model_is_listed_as_a_detection_path_only_when_configured(client, monkeypatch):
    assert not any(d["kind"] == "model" for t in catalog(client)["info_types"] for d in t["detection"])
    r = patch(client, detectors=[{"id": "model.local", "enabled": False}])
    assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR"

    monkeypatch.setenv("DATASHIELD_SLM_URL", "http://127.0.0.1:9/v1")
    monkeypatch.setenv("DATASHIELD_SLM_MODEL", "local-test-model")
    types = by_type(catalog(client))
    for t, entry in types.items():
        models = [d for d in entry["detection"] if d["kind"] == "model"]
        if t == "UNKNOWN_REVIEW":                       # the model is never asked for this type
            assert not models
            continue
        assert models == [{"id": "model.local", "label": "local-test-model · local", "kind": "model", "enabled": True,
                           "description": models[0]["description"]}] and "reviewer" in models[0]["description"]
        assert entry["needs_review"] is False           # the model entry does not change how detector findings are treated
    cat = patch(client, detectors=[{"id": "model.local", "enabled": False}]).json()
    assert cat["version"] == 2
    assert all(d["enabled"] is False for t in cat["info_types"] for d in t["detection"] if d["kind"] == "model")
    assert client.get("/api/settings").json()["ai_mode"] == "rules"
    assert patch(client, detectors=[{"id": "model.local", "enabled": True}]).json()["version"] == 3
    assert client.get("/api/settings").json()["ai_mode"] == "slm"


def test_changing_a_default_changes_the_next_proposal_and_recommended(client):
    first = awaiting(client, dataset="before_change")
    assert rule(policy(client, first["id"]), "customer_profiles", "mobile_number")["recommended_action"] == "MASK"

    r = patch(client, defaults=[{"info_type": "PHONE_NUMBER", "method": "HASH"}])
    assert r.status_code == 200, r.text
    cat = r.json()
    assert cat["version"] == 2 and cat["updated_by"] == "Privacy Office"
    assert by_type(cat)["PHONE_NUMBER"]["default_method"] == "HASH"
    event = client.get("/api/audit", params={"type": "policy.catalog.changed"}).json()["events"][0]
    assert event["label"] == "Policy catalogue changed" and event["actor"] == "Privacy Office"
    assert "default for Phone number MASK → HASH" in event["message"] and event["counts"] == {"version": 2, "changes": 1}

    # a run proposed earlier keeps its own recommendation …
    client.post(f"/api/runs/{first['id']}/policy/apply-all", json={"action": "ENCRYPT"})
    restored = client.post(f"/api/runs/{first['id']}/policy/apply-all", json={"action": "RECOMMENDED"}).json()
    old = rule(restored, "customer_profiles", "mobile_number")
    assert (old["recommended_action"], old["action"]) == ("MASK", "MASK")

    # … every proposal made afterwards uses the new default, also for spans inside free text
    second = awaiting(client, dataset="after_change")
    pol = policy(client, second["id"])
    phones = [r for r in pol["rules"] if r["info_type"] == "PHONE_NUMBER"]
    assert len(phones) >= 2 and {r["scope"] for r in phones} == {"COLUMN", "SPAN"}
    assert all((r["recommended_action"], r["action"], r["overridden"]) == ("HASH", "HASH", False) for r in phones)
    assert all("policy catalogue" in r["explanation"] for r in phones)
    assert rule(pol, "customer_profiles", "full_name")["recommended_action"] == "MASK"          # other types untouched
    assert rule(pol, "customer_profiles", "email")["recommended_action"] == "ENCRYPT"
    client.post(f"/api/runs/{second['id']}/policy/apply-all", json={"action": "MASK"})
    restored = client.post(f"/api/runs/{second['id']}/policy/apply-all", json={"action": "RECOMMENDED"}).json()
    assert all(r["action"] == "HASH" for r in restored["rules"] if r["info_type"] == "PHONE_NUMBER")
    assert finish(client, second["id"])["state"] == "PUBLISHED"                                 # and it really is written that way
    dest = sqlite3.connect(str(get_config().protected_db))
    try:
        written = [v for (v,) in dest.execute("SELECT mobile_number FROM after_change__customer_profiles WHERE mobile_number IS NOT NULL")]
    finally:
        dest.close()
    assert written and all(v.startswith("psn:v1:phone:") for v in written)

    # an objective's own default keeps working while the catalogue default is the built-in one …
    network = awaiting(client, objective="network_optimization", dataset="net_one", tables=["device_inventory"])
    assert rule(policy(client, network["id"]), "device_inventory", "imei")["recommended_action"] == "HASH"
    # … and gives way once a reviewer sets a default for that type
    cat = patch(client, defaults=[{"info_type": "CUSTOM_IMEI", "method": "ENCRYPT"}]).json()
    assert cat["version"] == 3 and "Network optimisation" not in by_type(cat)["CUSTOM_IMEI"]["description"]
    network = awaiting(client, objective="network_optimization", dataset="net_two", tables=["device_inventory"])
    pol = policy(client, network["id"])
    assert rule(pol, "device_inventory", "imei")["recommended_action"] == "ENCRYPT"
    assert rule(pol, "device_inventory", "imsi")["recommended_action"] == "HASH"
    # back to the built-in default: the override is gone, the objective default returns
    cat = patch(client, defaults=[{"info_type": "CUSTOM_IMEI", "method": "MASK"}]).json()
    assert cat["version"] == 4 and "Network optimisation" in by_type(cat)["CUSTOM_IMEI"]["description"]
    network = awaiting(client, objective="network_optimization", dataset="net_three", tables=["device_inventory"])
    assert rule(policy(client, network["id"]), "device_inventory", "imei")["recommended_action"] == "HASH"

    # a default for the join key applies in every linked table, so joins stay consistent
    patch(client, defaults=[{"info_type": "CUSTOM_SUBSCRIBER_ID", "method": "ENCRYPT"}])
    joined = policy(client, awaiting(client, dataset="join_default")["id"])
    keys = [r for r in joined["rules"] if r["column"] == "subscriber_id" and r["info_type"] == "CUSTOM_SUBSCRIBER_ID"]
    assert len(keys) == 5 and all(r["action"] == "ENCRYPT" for r in keys)
    assert next(c for c in joined["checks"] if c["id"] == "join_consistency")["status"] == "pass"


def test_a_default_the_hard_policy_forbids_is_rejected(client):
    for info_type in ("PERSON_NAME", "CUSTOM_QATAR_ID", "LOCATION"):
        r = patch(client, defaults=[{"info_type": info_type, "method": "RETAIN"}])
        assert r.status_code == 422 and error_code(r) == "POLICY_VIOLATION", info_type
        assert "may not be kept as-is" in r.json()["detail"]["message"]
    # all or nothing: the allowed change in the same request is not applied either
    r = patch(client, defaults=[{"info_type": "EMAIL_ADDRESS", "method": "HASH"}, {"info_type": "PERSON_NAME", "method": "RETAIN"}],
              tiers=[{"sensitivity": "LOW", "tier": "C0"}])
    assert r.status_code == 422 and error_code(r) == "POLICY_VIOLATION"
    assert [v["info_type"] for v in r.json()["detail"]["extra"]["violations"]] == ["PERSON_NAME"]
    cat = catalog(client)
    assert cat["version"] == 1 and by_type(cat)["EMAIL_ADDRESS"]["default_method"] == "ENCRYPT"
    assert cat["tiers"][3] == {"sensitivity": "LOW", "tier": "C1"}
    blocked = client.get("/api/audit", params={"type": "policy.catalog.blocked"}).json()["events"]
    assert len(blocked) == 4 and blocked[0]["status"] == "blocked" and "policy.catalog.changed" not in audit_types(client)

    for body in ({"info_type": "NON_SENSITIVE", "method": "MASK"}, {"info_type": "FREE_TEXT", "method": "MASK"},
                 {"info_type": "NOPE", "method": "MASK"}, {"info_type": "PHONE_NUMBER", "method": "SHRED"}):
        r = patch(client, defaults=[body])
        assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR", body
    assert catalog(client)["version"] == 1

    # keeping is allowed where the hard policy allows it for every finding of the type — and still needs a reviewer
    cat = patch(client, defaults=[{"info_type": "UNKNOWN_REVIEW", "method": "RETAIN"}]).json()
    assert cat["version"] == 2 and by_type(cat)["UNKNOWN_REVIEW"]["default_method"] == "RETAIN"
    patch(client, defaults=[{"info_type": "PERSON_NAME", "method": "REDACT"}])
    run = awaiting(client, tables=["customer_profiles"])
    pol = policy(client, run["id"])
    assert rule(pol, "customer_profiles", "full_name")["recommended_action"] == "REDACT"
    assert pol["can_approve"] is False and pol["summary"]["unresolved"] >= 1


def test_tier_mapping_must_stay_monotonic(client):
    for tiers in ([{"sensitivity": "HIGH", "tier": "C1"}],                      # HIGH below MEDIUM (C2)
                  [{"sensitivity": "HIGH", "tier": "C4"}],                      # HIGH above CRITICAL (C3)
                  [{"sensitivity": "LOW", "tier": "C3"}],                       # LOW above MEDIUM (C2)
                  [{"sensitivity": "CRITICAL", "tier": "C4"}, {"sensitivity": "MEDIUM", "tier": "C4"}]):
        r = patch(client, tiers=tiers)
        assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR", tiers
        assert "higher sensitivity cannot map to a lower tier" in r.json()["detail"]["message"]
    for tiers in ([{"sensitivity": "NONE", "tier": "C1"}], [{"sensitivity": "HIGH", "tier": "C9"}],
                  [{"sensitivity": "SEVERE", "tier": "C3"}]):
        assert patch(client, tiers=tiers).status_code == 422
    assert catalog(client)["version"] == 1 and catalog(client)["tiers"][1] == {"sensitivity": "HIGH", "tier": "C3"}

    cat = patch(client, tiers=[{"sensitivity": "CRITICAL", "tier": "C4"}, {"sensitivity": "LOW", "tier": "C0"}]).json()
    assert cat["version"] == 2
    assert cat["tiers"] == [{"sensitivity": "CRITICAL", "tier": "C4"}, {"sensitivity": "HIGH", "tier": "C3"},
                            {"sensitivity": "MEDIUM", "tier": "C2"}, {"sensitivity": "LOW", "tier": "C0"},
                            {"sensitivity": "NONE", "tier": "C0"}]
    types = by_type(cat)
    assert types["CUSTOM_QATAR_ID"]["tier"] == types["CREDIT_CARD_NUMBER"]["tier"] == "C4" and types["PHONE_NUMBER"]["tier"] == "C3"
    event = client.get("/api/audit", params={"type": "policy.catalog.changed"}).json()["events"][0]
    assert "tier for CRITICAL C3 → C4" in event["message"] and "tier for LOW C1 → C0" in event["message"]
    # the mapping drives the dataset classification straight away
    cls = classification(client)
    assert cls["computed"] == "C4" and cls["declared"] == "C3" and cls["under_classified"] is True
    assert columns(cls, "customer_profiles")["national_id"]["tier"] == "C4"


def test_switching_off_a_column_name_rule_really_removes_the_hint(client):
    def hint(table, column):
        schema = client.get(f"/api/sources/seeded/tables/{table}/schema").json()
        return next(c for c in schema["columns"] if c["name"] == column)["schema_hint"]

    def location_fields(run_id):
        summary = client.get(f"/api/runs/{run_id}/findings/summary").json()
        return {(f["table"], f["column"]) for f in summary["by_field"] if f["info_type"] == "LOCATION"}

    assert hint("customer_profiles", "region") == "LOCATION"
    assert columns(classification(client), "customer_profiles")["region"]["name_hint"] == "LOCATION"
    with_rule = awaiting(client, dataset="with_rule")
    assert {("customer_profiles", "region"), ("network_usage", "region")} <= location_fields(with_rule["id"])

    for rule_id in ("key.relationships", "type.numeric"):                      # built in: cannot be switched off
        r = patch(client, metadata_rules=[{"id": rule_id, "enabled": False}])
        assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR" and "built in" in r.json()["detail"]["message"]
    assert patch(client, metadata_rules=[{"id": "column.nope", "enabled": False}]).status_code == 422

    cat = patch(client, metadata_rules=[{"id": "column.location", "enabled": False}]).json()
    assert cat["version"] == 2
    assert {r["id"]: r["enabled"] for r in cat["metadata_rules"]}["column.location"] is False
    assert sum(1 for r in cat["metadata_rules"] if not r["enabled"]) == 1
    event = client.get("/api/audit", params={"type": "policy.catalog.changed"}).json()["events"][0]
    assert "rule “Location columns” switched off" in event["message"]

    # the hint is gone from the schema, the classification and from detection that relied on it
    assert hint("customer_profiles", "region") is None and hint("customer_profiles", "email") == "EMAIL_ADDRESS"
    region = columns(classification(client), "customer_profiles")["region"]
    assert region["name_hint"] is None and region["found"] == ["LOCATION"]     # still known from the earlier scan
    without_rule = awaiting(client, dataset="without_rule")
    assert not {("customer_profiles", "region"), ("network_usage", "region")} & location_fields(without_rule["id"])
    assert not any(r["info_type"] == "LOCATION" and r["column"] == "region" for r in policy(client, without_rule["id"])["rules"])
    region = columns(classification(client), "customer_profiles")["region"]    # latest scan: nothing found, no hint
    assert (region["name_hint"], region["found"], region["signal"], region["sensitivity"], region["tier"]) == (None, [], "none", "NONE", "C0")

    # a run scanned before the switch keeps the rule set it was scanned with: it still validates and writes
    assert finish(client, with_rule["id"])["state"] == "PUBLISHED"
    assert finish(client, without_rule["id"])["state"] == "PUBLISHED"
    assert client.get(f"/api/runs/{with_rule['id']}/validation").json()["status"] == "passed"

    cat = patch(client, metadata_rules=[{"id": "column.location", "enabled": True}]).json()
    assert cat["version"] == 3 and all(r["enabled"] for r in cat["metadata_rules"])
    assert hint("customer_profiles", "region") == "LOCATION"


def test_detectors_are_switched_in_the_same_store_as_settings(client):
    cat = patch(client, detectors=[{"id": "ip.v4", "enabled": False}]).json()
    assert cat["version"] == 2
    assert [d["enabled"] for d in by_type(cat)["IP_ADDRESS"]["detection"]] == [False]
    assert next(d for d in client.get("/api/settings").json()["detectors"] if d["id"] == "ip.v4")["enabled"] is False
    assert patch(client, detectors=[{"id": "nope", "enabled": False}]).status_code == 422
    # … and the other way round: a detector switched in Settings is a new catalogue version too
    client.patch("/api/settings", json={"detectors": [{"id": "ip.v4", "enabled": True}, {"id": "name.dictionary", "enabled": False}]})
    cat = catalog(client)
    assert cat["version"] == 3 and by_type(cat)["IP_ADDRESS"]["detection"][0]["enabled"] is True
    names = by_type(cat)["PERSON_NAME"]
    assert {d["id"]: d["enabled"] for d in names["detection"]} == {"name.dictionary": False, "name.heuristic": True}
    assert names["needs_review"] is True                # only the heuristic is left: every name finding waits for review


# ───────────────────────── metadata classification ─────────────────────────

def test_classification_from_metadata_only_and_then_from_content(client):
    before = classification(client)
    assert set(before) == {"source_id", "declared", "computed", "basis", "run_id", "under_classified", "tables"}
    assert (before["source_id"], before["declared"], before["basis"], before["run_id"]) == ("seeded", "C3", "metadata", None)
    assert before["computed"] == "C3" and before["under_classified"] is False
    assert [t["name"] for t in before["tables"]] == ["customer_profiles", "billing_transactions", "network_usage",
                                                    "support_tickets", "device_inventory"]
    profile = columns(before, "customer_profiles")
    for c in profile.values():
        assert set(c) == {"name", "data_type", "key", "name_hint", "found", "sensitivity", "tier", "signal"} and c["found"] == []
    assert (profile["subscriber_id"]["key"], columns(before, "billing_transactions")["subscriber_id"]["key"]) == ("primary", "foreign")
    assert columns(before, "billing_transactions")["transaction_id"]["key"] == "primary" and profile["email"]["key"] is None
    # names only: a hint gives the type's sensitivity, no hint gives no tier at all (nothing was inspected)
    assert (profile["national_id"]["name_hint"], profile["national_id"]["signal"], profile["national_id"]["sensitivity"],
            profile["national_id"]["tier"]) == ("CUSTOM_QATAR_ID", "name", "CRITICAL", "C3")
    assert (profile["region"]["signal"], profile["region"]["sensitivity"], profile["region"]["tier"]) == ("name", "HIGH", "C3")
    assert (profile["tenure_months"]["name_hint"], profile["tenure_months"]["signal"], profile["tenure_months"]["sensitivity"],
            profile["tenure_months"]["tier"], profile["tenure_months"]["data_type"]) == (None, "none", "NONE", None, "INTEGER")
    notes = columns(before, "support_tickets")["notes"]
    assert (notes["signal"], notes["tier"]) == ("none", None)
    assert next(t for t in before["tables"] if t["name"] == "support_tickets")["computed"] == "C2"      # subscriber_id by name

    # a scan that has not finished does not count
    draft = client.post("/api/runs", json={"source_id": "seeded", "objective": "churn_analytics", "destination": {"type": "sqlite"}}).json()
    assert classification(client)["basis"] == "metadata" and draft["state"] == "SOURCE_READY"

    run = scanned(client)
    after = classification(client)
    assert (after["basis"], after["run_id"], after["computed"], after["under_classified"]) == ("content", run["id"], "C3", False)
    summary = client.get(f"/api/runs/{run['id']}/findings/summary").json()
    expected: dict = {}
    for f in summary["by_field"]:                       # ordered by severity, then findings
        expected.setdefault((f["table"], f["column"]), []).append(f["info_type"])
    seen = {(t["name"], c["name"]): c for t in after["tables"] for c in t["columns"]}
    assert {k: sorted(c["found"]) for k, c in seen.items() if c["found"]} == {k: sorted(v) for k, v in expected.items()}
    assert all(c["signal"] == ("content" if c["found"] else "name" if c["name_hint"] else "none") for c in seen.values())
    profile = columns(after, "customer_profiles")
    assert (profile["national_id"]["found"], profile["national_id"]["signal"], profile["national_id"]["tier"]) == (["CUSTOM_QATAR_ID"], "content", "C3")
    # content corrects the name: the region column holds coarse regions (LOW), not addresses
    assert (profile["region"]["found"], profile["region"]["sensitivity"], profile["region"]["tier"]) == (["LOCATION"], "LOW", "C1")
    assert (profile["tenure_months"]["signal"], profile["tenure_months"]["tier"]) == ("none", "C0")       # inspected, nothing found
    notes = columns(after, "support_tickets")["notes"]                       # found inside a column whose name says nothing
    assert notes["name_hint"] is None and notes["signal"] == "content" and {"EMAIL_ADDRESS", "PHONE_NUMBER"} <= set(notes["found"])
    assert notes["sensitivity"] in ("HIGH", "CRITICAL") and notes["tier"] == "C3"
    for t in after["tables"]:
        assert t["computed"] == max(c["tier"] for c in t["columns"])
    assert after["computed"] == max(t["computed"] for t in after["tables"])
    assert client.get("/api/sources/nope/classification").status_code == 404
    # SourceSummary itself is unchanged
    assert "computed" not in client.get("/api/sources/seeded").json()


def test_uploaded_file_is_classified_by_its_headers_until_it_is_scanned(client):
    csv = "ref,contact,remark\n" + "".join(f"R{i},+974 5550 {1000 + i},call back {i}\n" for i in range(30))
    r = client.post("/api/sources/upload", files={"file": ("callbacks.csv", csv.encode())}, data={"attestation": "true"})
    assert r.status_code == 200, r.text
    sid = r.json()["source"]["id"]
    cls = classification(client, sid)
    cols = columns(cls, cls["tables"][0]["name"])
    assert (cls["declared"], cls["basis"], cls["computed"], cls["under_classified"]) == (None, "metadata", "C3", False)
    assert (cols["contact"]["name_hint"], cols["contact"]["signal"], cols["contact"]["tier"]) == ("PHONE_NUMBER", "name", "C3")
    assert cols["remark"]["tier"] is None and cols["ref"]["key"] is None
    client.patch(f"/api/sources/{sid}", json={"classification": "C1"})
    assert classification(client, sid)["under_classified"] is True
    run = scanned(client, source_id=sid)
    cls = classification(client, sid)
    cols = columns(cls, cls["tables"][0]["name"])
    assert (cls["basis"], cls["run_id"], cls["computed"], cls["under_classified"]) == ("content", run["id"], "C3", True)
    assert (cols["contact"]["found"], cols["contact"]["signal"]) == (["PHONE_NUMBER"], "content") and cols["remark"]["tier"] == "C0"


def test_under_classified_flag_compares_computed_with_declared(client):
    scanned(client)
    for declared, flag in (("C3", False), ("C4", False), ("C2", True), ("C0", True), (None, False)):
        assert client.patch("/api/sources/seeded", json={"classification": declared}).status_code == 200
        cls = classification(client)
        assert (cls["declared"], cls["computed"], cls["under_classified"]) == (declared, "C3", flag), declared
    # the declared tier is the owner's: the engine reports the gap and never changes it
    client.patch("/api/sources/seeded", json={"classification": "C2"})
    patch(client, tiers=[{"sensitivity": "CRITICAL", "tier": "C2"}, {"sensitivity": "HIGH", "tier": "C2"}])
    cls = classification(client)
    assert (cls["declared"], cls["computed"], cls["under_classified"]) == ("C2", "C2", False)
    assert client.get("/api/sources/seeded").json()["classification"] == "C2"


def test_published_manifest_carries_the_computed_tier(client):
    client.patch("/api/sources/seeded", json={"classification": "C2"})
    run = published(client, tables=["customer_profiles", "network_usage"], dataset="tiered")
    dest = sqlite3.connect(str(get_config().protected_db))
    try:
        stored = json.loads(dest.execute("SELECT passport_json FROM _ds_passport WHERE dataset = 'tiered'").fetchone()[0])
    finally:
        dest.close()
    assert stored["source_classification"] == {
        "declared": "C2", "computed": "C3", "basis": "content", "under_classified": True,
        "tables": [{"name": "customer_profiles", "computed": "C3"}, {"name": "network_usage", "computed": "C2"}]}
    api = client.get(f"/api/runs/{run['id']}/metadata").json()               # the DataPassport contract is unchanged
    assert set(api) == {"run_id", "generated_at", "source", "destination", "policy", "engine", "tables", "validation"}
    assert {k: v for k, v in stored.items() if k not in ("source_classification", "generated_at")} == {
        k: v for k, v in api.items() if k != "generated_at"}


# ───────────────────────── reviewer identity ─────────────────────────

def test_reviewer_identity_comes_from_the_environment(client, monkeypatch):
    assert client.get("/api/health").json()["reviewer"] == {"name": "Privacy Office", "role": "Approver"}
    monkeypatch.setenv("DATASHIELD_REVIEWER_NAME", "  Amal   Nasser ")
    monkeypatch.setenv("DATASHIELD_REVIEWER_ROLE", "Data Protection Officer")
    assert client.get("/api/health").json()["reviewer"] == {"name": "Amal Nasser", "role": "Data Protection Officer"}
    assert patch(client, defaults=[{"info_type": "IP_ADDRESS", "method": "HASH"}]).json()["updated_by"] == "Amal Nasser"
    run = awaiting(client, tables=["customer_profiles"])
    pol = accept_reviews(client, run["id"])
    client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"]})
    approval = policy(client, run["id"])["approval"]
    assert (approval["reviewer"], approval["role"]) == ("Amal Nasser", "Data Protection Officer")
    events = client.get(f"/api/runs/{run['id']}/audit").json()["events"]
    approved = next(e for e in events if e["type"] == "policy.approved")
    assert (approved["actor"], approved["role"]) == ("Amal Nasser", "Data Protection Officer")
    assert "approved by Amal Nasser" in json.dumps(client.get(f"/api/runs/{run['id']}/events/list").json())
    assert client.get(f"/api/runs/{run['id']}/metadata").json()["policy"]["approved_by"] == "Amal Nasser"
    monkeypatch.setenv("DATASHIELD_REVIEWER_NAME", "   ")                     # blank falls back to the default
    assert client.get("/api/health").json()["reviewer"]["name"] == "Privacy Office"


# ───────────────────────── production wording ─────────────────────────

# Machine identifiers that are part of the API contract (never shown as text by a UI).
IDENTIFIERS = {"seeded", "sqlite_demo", "sqlite_seeded", "generated_demo_file", "simulated", "demo.reset"}
BANNED = re.compile(r"demo|synthetic|simulated|seeded|this build", re.IGNORECASE)


def _strings(node, path=""):
    if isinstance(node, str):
        yield path, node
    elif isinstance(node, dict):
        for key, value in node.items():
            yield from _strings(value, f"{path}.{key}")
    elif isinstance(node, list):
        for i, value in enumerate(node):
            yield from _strings(value, f"{path}[{i}]")


def offending(payload) -> list[tuple[str, str]]:
    return [(path, text) for path, text in _strings(payload) if text not in IDENTIFIERS and BANNED.search(text)]


def test_production_wording_in_everything_a_screen_could_show(client, tmp_path):
    client.patch("/api/settings", json={"fault_injection_enabled": True})
    # a run that fails validation on purpose, is retried and written: every stage leaves its messages
    run = awaiting(client)
    rid = run["id"]
    pol = accept_reviews(client, rid)
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{rid}/transform", json={"inject_fault": True})
    assert wait_run(client, rid)["state"] == "VALIDATION_FAILED"
    failed_report = client.get(f"/api/runs/{rid}/validation").json()
    client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True})
    assert wait_state(client, rid, TERMINAL)["state"] == "PUBLISHED"
    client.get(f"/api/runs/{rid}/preview", params={"reveal": True})
    client.get("/api/sources/seeded/tables/customer_profiles/preview", params={"reveal": True})

    sample = client.get("/api/sample-spreadsheet")
    assert not BANNED.search(sample.headers["content-disposition"])
    rejected = client.post("/api/sources/upload", files={"file": ("sample.xlsx", sample.content)})
    assert rejected.status_code == 422 and error_code(rejected) == "ATTESTATION_REQUIRED"
    assert rejected.json()["detail"]["message"] == "Confirm you are authorised to process this file."
    for field in ("attestation", "synthetic_attestation"):                    # the older field name still works
        up = client.post("/api/sources/upload", files={"file": ("sample.xlsx", sample.content)}, data={field: "true"})
        assert up.status_code == 200, up.text
    upload = up.json()
    errors = [
        client.post("/api/demo/reset", json={"confirm": "no"}).json(),
        client.patch("/api/sources/seeded", json={"name": "Mine"}).json(),
        client.delete("/api/sources/seeded").json(),
        client.post("/api/connectors/oracle/test", json={"params": {}}).json(),
        client.post("/api/runs", json={"source_id": "seeded", "objective": "churn_analytics", "destination": {"type": "bigquery"}}).json(),
        client.post(f"/api/runs/{rid}/transform", json={}).json(),
    ]
    client.patch("/api/settings", json={"fault_injection_enabled": False})
    errors.append(client.post(f"/api/runs/{awaiting(client, dataset='second')['id']}/transform", json={"inject_fault": True}).json())

    payloads = {
        "health": client.get("/api/health").json(),
        "overview": client.get("/api/overview").json(),
        "objectives": client.get("/api/objectives").json(),
        "sources": client.get("/api/sources").json(),
        "tables": client.get("/api/sources/seeded/tables").json(),
        "schema": client.get("/api/sources/seeded/tables/customer_profiles/schema").json(),
        "classification": classification(client),
        "connectors": client.get("/api/connectors").json(),
        "destinations": client.get("/api/destinations").json(),
        "settings": client.get("/api/settings").json(),
        "catalog": catalog(client),
        "upload": upload,
        "errors": errors,
        "runs": client.get("/api/runs").json(),
        "run": client.get(f"/api/runs/{rid}").json(),
        "events": client.get(f"/api/runs/{rid}/events/list").json(),
        "findings": client.get(f"/api/runs/{rid}/findings", params={"page_size": 200}).json(),
        "findings_summary": client.get(f"/api/runs/{rid}/findings/summary").json(),
        "policy": policy(client, rid),
        "validation_failed": failed_report,
        "validation": client.get(f"/api/runs/{rid}/validation").json(),
        "destination": client.get(f"/api/runs/{rid}/destination").json(),
        "passport": client.get(f"/api/runs/{rid}/metadata").json(),
        "audit": client.get("/api/audit", params={"limit": 2000}).json(),
        "analytics": client.get("/api/analytics/churn").json(),
    }
    assert failed_report["status"] == "failed" and failed_report["fault_injected"] is True
    labels = {e["type"]: e["label"] for e in payloads["audit"]["events"]}
    assert {"upload.accepted", "upload.rejected", "preview.revealed", "transform.fault_injected", "publish.completed",
            "validation.failed", "settings.changed"} <= set(labels)
    assert labels["upload.accepted"] == "Upload authorised"
    for name, payload in payloads.items():
        assert offending(payload) == [], name
    assert not BANNED.search(client.get("/api/audit/export").text.replace("demo.reset", ""))
    assert not BANNED.search(json.dumps(client.get("/openapi.json").json()["info"]))

    # what the wording now says, in plain product language
    health = payloads["health"]
    assert health["environment"]["label"] == "On-premises"
    seeded = payloads["sources"]["sources"][-1] if payloads["sources"]["sources"][-1]["id"] == "seeded" else payloads["sources"]["sources"][0]
    assert (seeded["name"], seeded["engine_label"]) == ("Ooredoo Customer Database", "SQLite")
    assert seeded["description"] == "Customer, billing, usage, support and device tables."
    connectors = {c["id"]: c for c in payloads["connectors"]["connectors"]}
    assert [connectors[c]["name"] for c in ("sqlite_demo", "file", "postgres")] == ["SQLite", "Excel / CSV file", "PostgreSQL"]
    assert connectors["oracle"]["status_detail"] == connectors["sqlserver"]["status_detail"] == "Not available yet."
    assert "No BigQuery credentials configured" in connectors["bigquery"]["status_detail"]
    assert [d["label"] for d in payloads["destinations"]["destinations"]][:2] == ["Protected SQLite", "Protected file export"]
    limits = payloads["validation"]["limitations"]
    assert len(limits) == 8
    for topic in ("Detectors", "PERSON_NAME", "linkable", "quasi-identifiers", "holding the encryption key", "tamper-evident"):
        assert any(topic in text for text in limits), topic

    # the reset is worded the same way, under either path
    r = client.post("/api/workspace/reset", json={"confirm": "RESET"})
    assert r.status_code == 200 and r.json()["ok"] is True
    after = client.get("/api/audit").json()
    assert after["events"][0]["label"] == "Workspace reset" and offending(after) == []
    assert catalog(client)["version"] == 1
