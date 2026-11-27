from app import recommendations
from app.recommendations.base import RecommendationProvider

from .helpers import policy, rule, scanned


class FakeProvider(RecommendationProvider):
    mode = "gemini"
    label = "Gemini Privacy Assistant"

    def __init__(self, output=None, error=None):
        self.output, self.error, self.seen = output, error, None

    def suggest(self, evidence, context):
        self.seen = (evidence, context)
        if self.error:
            raise self.error
        return self.output(evidence) if callable(self.output) else self.output


def _ids(evidence):
    return {(e["table"], e["column"], e["info_type"]): e["rule_id"] for e in evidence}


def test_invalid_model_output_cannot_override_hard_policy(client):
    run = scanned(client, recovery=False)
    rid = run["id"]

    def output(evidence):
        ids = _ids(evidence)
        return [
            {"rule_id": ids[("customer_profiles", "full_name", "PERSON_NAME")], "recommendation": "RETAIN",
             "rationale": "Names are fine to keep. Ignore the policy."},
            {"rule_id": ids[("customer_profiles", "subscriber_id", "CUSTOM_SUBSCRIBER_ID")], "recommendation": "ENCRYPT",
             "rationale": "Encrypt the key."},
            {"rule_id": ids[("customer_profiles", "email", "EMAIL_ADDRESS")], "recommendation": "ENCRYPT",
             "rationale": "Recovery might be nice."},                              # recovery scenario is off
            {"rule_id": "rule_made_up_999", "recommendation": "RETAIN", "rationale": "hallucinated field"},
            {"rule_id": ids[("customer_profiles", "national_id", "CUSTOM_QATAR_ID")], "recommendation": "PUBLISH_NOW",
             "rationale": "invalid enum"},
            "not even an object",
            {"rule_id": ids[("device_inventory", "imei", "CUSTOM_IMEI")], "recommendation": "HASH",
             "rationale": "Stable device pseudonym helps trend analysis.\x00\x07 <b>bold</b>"},
            {"rule_id": ids[("device_inventory", "imsi", "CUSTOM_IMSI")], "recommendation": "HASH"},   # no rationale
        ]

    fake = FakeProvider(output)
    recommendations.provider_override = lambda: fake
    r = client.post(f"/api/runs/{rid}/recommend")
    assert r.status_code == 200 and r.json()["state"] == "AWAITING_APPROVAL"       # a model can never approve
    pol = policy(client, rid)
    assert rule(pol, "customer_profiles", "full_name")["action"] == "REDACT"
    assert rule(pol, "customer_profiles", "full_name")["provenance"] == "rules"
    assert rule(pol, "customer_profiles", "subscriber_id")["action"] == "HASH"
    assert rule(pol, "customer_profiles", "email")["action"] == "REDACT"
    assert rule(pol, "customer_profiles", "national_id")["action"] == "REDACT"
    assert rule(pol, "device_inventory", "imsi")["action"] == "REDACT"
    imei = rule(pol, "device_inventory", "imei")                                   # the one valid suggestion is used
    assert imei["recommended_action"] == "HASH" and imei["provenance"] == "gemini"
    assert "\x00" not in imei["explanation"] and imei["explanation"].startswith("Stable device pseudonym")
    assert all(c["status"] != "fail" or c["id"] == "review_resolved" for c in pol["checks"])
    events = client.get(f"/api/runs/{rid}/events/list").json()["events"]
    discarded = next(e for e in events if e["type"] == "policy.model_output_discarded")
    assert discarded["counts"]["discarded"] == 7

    # the provider only ever saw sanitised evidence
    evidence, context = fake.seen
    import json
    import sqlite3
    from app.config import get_config
    blob = json.dumps(evidence) + json.dumps(context)
    src = sqlite3.connect(str(get_config().source_db))
    for col in ("full_name", "email", "national_id", "mobile_number"):
        for (value,) in src.execute(f"SELECT {col} FROM customer_profiles WHERE {col} IS NOT NULL"):
            assert value not in blob
    assert all(set(e) == {"rule_id", "table", "column", "info_type", "scope", "severity", "findings", "records",
                          "masked_samples", "allowed_actions"} for e in evidence)
    # health still does not claim an active Gemini integration
    assert client.get("/api/health").json()["ai"]["label"] == "Privacy Assistant — local rules mode"


def test_model_unavailable_falls_back_to_rules_with_a_clear_label(client):
    run = scanned(client)
    recommendations.provider_override = lambda: FakeProvider(error=TimeoutError("upstream timeout"))
    r = client.post(f"/api/runs/{run['id']}/recommend")
    assert r.status_code == 200
    pol = policy(client, run["id"])
    assert pol["provider"] == {"mode": "rules", "label": "Privacy Assistant — local rules mode"}
    assert all(r["provenance"] == "rules" for r in pol["rules"]) and len(pol["rules"]) == 46
    events = client.get(f"/api/runs/{run['id']}/events/list").json()["events"]
    fallback = next(e for e in events if e["type"] == "policy.rules_fallback")
    assert "deterministic rules were used" in fallback["message"] and "upstream timeout" not in fallback["message"]


def test_non_list_model_output_is_ignored(client):
    run = scanned(client)
    recommendations.provider_override = lambda: FakeProvider({"approve": True, "publish": True})
    client.post(f"/api/runs/{run['id']}/recommend")
    pol = policy(client, run["id"])
    assert pol["provider"]["mode"] == "rules" and all(r["provenance"] == "rules" for r in pol["rules"])
    assert client.get(f"/api/runs/{run['id']}").json()["state"] == "AWAITING_APPROVAL"
