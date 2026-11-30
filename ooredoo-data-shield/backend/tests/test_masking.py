"""MASK: deterministic, format-preserving, and never re-detected as sensitive."""
import sqlite3

import pytest

from app.config import get_config
from app.detectors.engine import ColumnContext, detect, schema_hint
from app.transforms.masking import MASK_CHAR, mask_rule, mask_text

from .helpers import accept_reviews, awaiting, wait_run

# infoType → (column name, raw value, expected mask, max characters that may stay visible)
CASES = [
    ("PHONE_NUMBER", "mobile_number", "+974 5555 1234", "+974 **** **34", 5),
    ("PHONE_NUMBER", "mobile_number", "97455551234", "974******34", 5),
    ("PHONE_NUMBER", "phone", "5555-1234", "****-**34", 2),
    ("PHONE_NUMBER", "contact", "+974-3312-9087", "+974-****-**87", 5),
    ("EMAIL_ADDRESS", "email", "ahmed.al-sayed12@example.com", "*****.**-*******@example.com", 10),
    ("EMAIL_ADDRESS", "contact_email", "a@b.qa", "*@b.qa", 3),
    ("CREDIT_CARD_NUMBER", "card_test_value", "4111 1111 1111 1111", "**** **** **** 1111", 4),
    ("CREDIT_CARD_NUMBER", "card", "5555555555554444", "************4444", 4),
    ("CUSTOM_IMEI", "imei", "001010123456789", "00101012*******", 8),
    ("CUSTOM_IMSI", "imsi", "427010123456789", "42701**********", 5),
    ("DATE_OF_BIRTH", "date_of_birth", "1990-04-20", "1990-**-**", 4),
    ("DATE_OF_BIRTH", "dob", "20/04/1990", "**/**/****", 0),
    ("IP_ADDRESS", "session_ip", "192.0.2.44", "192.0.*.**", 4),
    ("IP_ADDRESS", "ip", "198.51.100.7", "198.51.***.*", 5),
    ("CUSTOM_QATAR_ID", "national_id", "28463412345", "***********", 0),
    ("PERSON_NAME", "full_name", "Ahmed Al-Sayed", "***** **-*****", 0),
    ("CUSTOM_SUBSCRIBER_ID", "subscriber_id", "SUB-00123", "SUB-*****", 3),
    ("CUSTOM_PAYMENT_REFERENCE", "payment_reference", "PAY-202401-000123", "PAY-******-******", 3),
    ("LOCATION", "address", "Villa 12, Al Waab St", "***** **, ** **** **", 0),
    ("UNKNOWN_REVIEW", "notes", "0012345678901", "*************", 0),
]


@pytest.mark.parametrize("info_type,column,raw,expected,max_kept", CASES)
def test_mask_is_format_preserving_and_exposes_no_more_than_the_rule_allows(info_type, column, raw, expected, max_kept):
    masked = mask_text(info_type, raw)
    assert masked == expected == mask_text(info_type, raw)                # deterministic
    assert len(masked) == len(raw) and masked != raw
    kept = 0
    for before, after in zip(raw, masked):
        if before.isalnum():
            assert after in (before, MASK_CHAR)
            kept += after == before
        else:
            assert after == before                                        # separators survive
    assert kept <= max_kept, f"{kept} characters stay visible"
    assert mask_rule(info_type)


@pytest.mark.parametrize("info_type,column,raw,expected,max_kept", CASES)
def test_masked_values_produce_no_residual_findings(info_type, column, raw, expected, max_kept):
    """Correctly masked output is not sensitive any more: the same detectors find nothing in it,
    neither in its own column nor quoted inside free text."""
    masked = mask_text(info_type, raw)
    assert detect(masked, ColumnContext("t", column, "TEXT", schema_hint(column))) == ()
    sentence = f"Customer mentioned {masked} on the call; follow up with {masked}."
    assert detect(sentence, ColumnContext("t", "notes", "TEXT", schema_hint("notes"))) == ()


def test_mask_everything_run_validates_and_leaves_no_raw_value_behind(client):
    """Whole pipeline with every sensitive field masked: validation recomputes each mask independently,
    the residual rescan finds nothing, and the join key is knowingly not joinable any more."""
    run = awaiting(client)
    rid = run["id"]
    r = client.post(f"/api/runs/{rid}/policy/apply-all", json={"action": "MASK"})
    assert r.status_code == 200 and r.json()["summary"]["actions"]["MASK"] == r.json()["summary"]["sensitive_rules"]
    pol = accept_reviews(client, rid)
    assert pol["can_approve"]
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{rid}/transform", json={})
    run = wait_run(client, rid)
    val = client.get(f"/api/runs/{rid}/validation").json()
    assert run["state"] == "READY_TO_PUBLISH", val
    checks = {c["id"]: c for c in val["checks"]}
    total = pol["summary"]["findings_by_action"]["MASK"]
    assert checks["mask_recompute"]["status"] == "pass" and checks["mask_recompute"]["actual"] == f"{total:,} verified, 0 failed"
    assert checks["residual_rescan"]["status"] == "pass" and val["residual"]["unprotected_findings"] == 0
    assert val["residual"]["accepted_findings"] == 0                       # nothing is kept as-is any more
    for check_id in ("referential_integrity", "join_counts"):
        assert checks[check_id]["status"] == "warn" and "intentionally not preserved" in checks[check_id]["detail"]
    assert run["stats"]["transform"]["action_counts"] == {"HASH": 0, "MASK": total, "ENCRYPT": 0, "REDACT": 0, "RETAIN": 0}

    client.post(f"/api/runs/{rid}/publish", json={"confirm": True})
    assert wait_run(client, rid)["state"] == "PUBLISHED"
    src = sqlite3.connect(str(get_config().source_db))
    dst = sqlite3.connect(str(get_config().protected_db))
    blob = "\n".join("|".join("" if v is None else str(v) for v in row)
                     for (name,) in dst.execute("SELECT name FROM sqlite_master WHERE name LIKE 'churn_analytics__%'").fetchall()
                     for row in dst.execute(f'SELECT * FROM "{name}"'))
    for table, col in (("customer_profiles", "subscriber_id"), ("customer_profiles", "full_name"),
                       ("customer_profiles", "mobile_number"), ("customer_profiles", "email"),
                       ("customer_profiles", "national_id"), ("customer_profiles", "date_of_birth"),
                       ("billing_transactions", "payment_reference"), ("billing_transactions", "card_test_value"),
                       ("device_inventory", "imei"), ("device_inventory", "imsi"), ("network_usage", "session_ip")):
        for (value,) in src.execute(f"SELECT DISTINCT {col} FROM {table} WHERE {col} IS NOT NULL"):
            assert str(value) not in blob, (table, col)
    assert {v for (v,) in dst.execute('SELECT subscriber_id FROM "churn_analytics__customer_profiles"')} == {"SUB-*****"}
    regions = {v for (v,) in dst.execute('SELECT region FROM "churn_analytics__customer_profiles"')}
    assert regions and all(not any(ch.isalnum() for ch in v) for v in regions)       # coarse location masked too
    passport = client.get(f"/api/runs/{rid}/metadata").json()
    key = next(c for c in passport["tables"][0]["columns"] if c["name"] == "subscriber_id")
    assert key["method"] == "MASK" and key["joinable"] is False and key["reversible"] is False
