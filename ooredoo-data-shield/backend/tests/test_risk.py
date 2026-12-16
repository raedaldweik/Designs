"""Re-identification risk: k-anonymity and uniqueness over the columns kept readable in the protected copy.
Measured on published tables only, informational, and never a claim that the copy cannot be traced back."""
import math
import re
import sqlite3
from collections import Counter

from app import risk
from app.config import get_config
from app.sources.adapter import open_readonly

from .helpers import accept_reviews, awaiting, error_code, policy, published, ready, rule, wait_run

FIGURES = ("combinations", "k", "unique_rows", "below_5_rows")
YEAR_KEPT = re.compile(r"[12]\d{3}[^0-9A-Za-z][^0-9A-Za-z]*\Z")          # 1972-**-**


def dest_conn():
    return sqlite3.connect(str(get_config().protected_db))


def get_risk(client, run_id: str, **headers) -> dict:
    r = client.get(f"/api/runs/{run_id}/risk", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def table(report: dict, name: str) -> dict:
    return next(t for t in report["tables"] if t["table"] == name)


def columns_of(t: dict) -> list[str]:
    return [c["column"] for c in t["quasi_identifiers"]]


def stored(dest_table: str, columns: list[str]) -> list[tuple]:
    if not columns:
        return [()] * dest_conn().execute(f'SELECT COUNT(*) FROM "{dest_table}"').fetchone()[0]
    return dest_conn().execute(f'SELECT {", ".join(chr(34) + c + chr(34) for c in columns)} FROM "{dest_table}"').fetchall()


def summarise(keys: list) -> dict:
    """Group sizes counted in plain Python: the figures the endpoint must agree with."""
    sizes = Counter(keys).values()
    return {"combinations": len(sizes), "k": min(sizes), "unique_rows": sum(1 for n in sizes if n == 1),
            "below_5_rows": sum(n for n in sizes if n < 5)}


def band(value, label: str):
    """What a band label says is done to a value, written independently of the SQL in app.risk."""
    if value is None:
        return None
    if label == "by month":
        return value[:7]
    if isinstance(value, str):                                           # a birth date masked to its year
        assert label == "bands of 10 years"
        return int(value[:4]) // 10 if YEAR_KEPT.match(value) else value
    return math.floor(value / float(re.match(r"bands of ([0-9.]+)", label).group(1)))


def pct(part: int, whole: int) -> float:
    return 100.0 * part / whole


def published_with(client, changes: dict[tuple[str, str], str], dataset: str) -> dict:
    """Publish the built-in database with some columns protected differently, into its own dataset."""
    run = awaiting(client, dataset=dataset)
    pol = policy(client, run["id"])
    body = [{"rule_id": rule(pol, t, c)["id"], "action": action} for (t, c), action in changes.items()]
    r = client.patch(f"/api/runs/{run['id']}/policy", json={"changes": body})
    assert r.status_code == 200, r.text
    pol = accept_reviews(client, run["id"])
    assert client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"]}).status_code == 200
    assert client.post(f"/api/runs/{run['id']}/transform", json={}).status_code == 200
    run = wait_run(client, run["id"])
    assert run["state"] == "READY_TO_PUBLISH", client.get(f"/api/runs/{run['id']}/validation").json()
    assert client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True}).status_code == 200
    run = wait_run(client, run["id"])
    assert run["state"] == "PUBLISHED", run
    return run


# ───────────────────────── availability ─────────────────────────

def test_risk_is_measured_only_on_the_current_published_tables_of_a_run(client):
    missing = client.get("/api/runs/run_nope/risk")
    assert missing.status_code == 404 and error_code(missing) == "NOT_FOUND"

    run = ready(client)                                                   # transformed and validated, not written
    pending = get_risk(client, run["id"])
    assert pending["available"] is False and "not published" in pending["reason"]
    assert pending["tables"] == [] and pending["headline"] is None and pending["statement"] is None
    assert pending["run_id"] == run["id"] and pending["dataset"] == "churn_analytics" and pending["method_note"]

    assert client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True}).status_code == 200
    assert wait_run(client, run["id"])["state"] == "PUBLISHED"
    report = get_risk(client, run["id"])
    assert report["available"] is True and report["reason"] is None and report["dataset"] == "churn_analytics"
    assert [t["table"] for t in report["tables"]] == [t["name"] for t in run["tables"]]
    assert [t["dest_table"] for t in report["tables"]] == [f"churn_analytics__{t['name']}" for t in run["tables"]]
    # the analyst works on the protected copy and may read its risk
    assert get_risk(client, run["id"], **{"X-DS-User": "analyst"})["headline"] == report["headline"]

    newer = published(client)                                             # same dataset: replaces the first copy
    superseded = get_risk(client, run["id"])
    assert superseded["available"] is False and "no longer the current publication" in superseded["reason"]
    assert get_risk(client, newer["id"])["available"] is True


def test_risk_is_informational_and_makes_no_safety_claim(client):
    run = published(client)                                               # publishing was not held up by it
    report = get_risk(client, run["id"])
    checks = client.get(f"/api/runs/{run['id']}/validation").json()["checks"]
    assert len(checks) == 16 and not any("risk" in c["id"] or "anonym" in c["id"] for c in checks)

    said = " ".join([report["statement"], report["method_note"], *report["limits"]]).lower()
    for claim in ("anonymous", "anonymised", "anonymized", "risk-free", "risk free", "de-identified", "is safe",
                  "cannot be re-identified", "compliant"):
        assert claim not in said, claim
    assert "not a guarantee" in report["statement"] and "not a validation check" in report["method_note"]
    assert report["statement"].count(". ") <= 1                           # one or two plain sentences
    assert len(report["limits"]) >= 3 and report["small_group"] == 5


# ───────────────────────── what counts as a quasi-identifier ─────────────────────────

def test_tokens_removed_values_keys_and_free_text_are_never_quasi_identifiers(client):
    default = published(client)
    variant = published_with(client, {
        ("customer_profiles", "subscription_plan"): "HASH", ("customer_profiles", "region"): "ENCRYPT",
        ("customer_profiles", "monthly_spend_qar"): "REDACT", ("customer_profiles", "mobile_number"): "REDACT",
        ("device_inventory", "device_model"): "REDACT", ("billing_transactions", "payment_method"): "ENCRYPT",
    }, dataset="risk_variant")

    for run in (default, variant):
        report = get_risk(client, run["id"])
        passport = {(t["name"], c["name"]): c for t in client.get(f"/api/runs/{run['id']}/metadata").json()["tables"]
                    for c in t["columns"]}
        conn = dest_conn()
        for t in report["tables"]:
            all_columns = [r[1] for r in conn.execute(f'PRAGMA table_info("{t["dest_table"]}")')]
            counted, left_out = columns_of(t), [c["column"] for c in t["not_counted"]]
            assert sorted(counted + left_out) == sorted(all_columns) and not set(counted) & set(left_out)
            for qi in t["quasi_identifiers"]:
                method = passport[(t["table"], qi["column"])]["method"]
                assert method in ("RETAIN", "MASK"), (t["table"], qi)
                assert qi["stored_as"] == {"RETAIN": "kept", "MASK": "partly_masked"}[method]
                values = [v for (v,) in conn.execute(f'SELECT "{qi["column"]}" FROM "{t["dest_table"]}"') if v is not None]
                assert values and qi["distinct"] == len(set(values))
                assert not any(str(v).startswith(("psn:", "enc:")) or v == "[REDACTED]" for v in values)
                assert any(ch.isalnum() for v in values for ch in str(v))             # something is left to read
            for c in t["not_counted"]:
                assert c["stored_as"] in ("hashed", "encrypted", "removed", "masked", "free_text", "primary_key") and c["detail"]
                method = passport[(t["table"], c["column"])]["method"]
                if method in ("HASH", "ENCRYPT", "REDACT"):
                    assert c["stored_as"] == {"HASH": "hashed", "ENCRYPT": "encrypted", "REDACT": "removed"}[method]

    profile = table(get_risk(client, default["id"]), "customer_profiles")
    assert columns_of(profile) == ["mobile_number", "date_of_birth", "region", "subscription_plan", "monthly_spend_qar",
                                   "tenure_months", "churned"]
    dob = next(c for c in profile["quasi_identifiers"] if c["column"] == "date_of_birth")
    assert dob["stored_as"] == "partly_masked" and dob["detail"] == "year kept, month and day masked"
    left_out = {c["column"]: c["stored_as"] for t in get_risk(client, default["id"])["tables"] for c in t["not_counted"]}
    assert left_out == {
        "subscriber_id": "hashed", "full_name": "masked", "email": "encrypted", "national_id": "masked",
        "transaction_id": "primary_key", "usage_id": "primary_key", "ticket_id": "primary_key", "notes": "free_text",
        "device_id": "primary_key"}
    name = next(c for c in profile["not_counted"] if c["column"] == "full_name")
    assert "no readable character" in name["detail"] and "length pattern" in name["detail"]   # the limit is stated

    changed = table(get_risk(client, variant["id"]), "customer_profiles")
    assert columns_of(changed) == ["date_of_birth", "tenure_months", "churned"]
    assert {c["column"]: c["stored_as"] for c in changed["not_counted"]} == {
        "subscriber_id": "hashed", "full_name": "masked", "mobile_number": "removed", "email": "encrypted",
        "national_id": "masked", "region": "encrypted", "subscription_plan": "hashed", "monthly_spend_qar": "removed"}
    # fewer readable columns can only merge groups
    assert changed["exact"]["unique_rows"] <= profile["exact"]["unique_rows"]
    assert changed["exact"]["k"] >= profile["exact"]["k"]
    assert changed["exact"]["combinations"] <= profile["exact"]["combinations"]
    assert {k: changed["exact"][k] for k in FIGURES} == summarise(stored(changed["dest_table"], columns_of(changed)))
    assert changed["banded"]["unique_rows"] < profile["banded"]["unique_rows"]      # in bands, three columns split less


# ───────────────────────── the figures ─────────────────────────

def test_figures_are_consistent_and_match_an_independent_count(client):
    run = published(client)
    report = get_risk(client, run["id"])
    assert report["subject_table"] == "customer_profiles"
    assert [t["table"] for t in report["tables"] if t["subject_level"]] == ["customer_profiles"]

    for t in report["tables"]:
        rows, names = t["rows"], columns_of(t)
        assert rows == dest_conn().execute(f'SELECT COUNT(*) FROM "{t["dest_table"]}"').fetchone()[0] > 0
        for figures in (t["exact"], t["banded"]):
            assert 1 <= figures["k"] <= rows and 1 <= figures["combinations"] <= rows
            assert 0 <= figures["unique_rows"] <= figures["below_5_rows"] <= rows
            assert figures["unique_rows"] <= figures["combinations"]
            assert (figures["k"] == 1) == (figures["unique_rows"] > 0)
            assert (figures["k"] >= 5) == (figures["below_5_rows"] == 0)
            assert abs(figures["unique_pct"] - pct(figures["unique_rows"], rows)) <= 0.1
            assert abs(figures["below_5_pct"] - pct(figures["below_5_rows"], rows)) <= 0.1
        assert all(1 <= c["distinct"] <= rows for c in t["quasi_identifiers"])

        values = stored(t["dest_table"], names)
        assert {k: t["exact"][k] for k in FIGURES} == summarise(values)
        # the bands named in the report, applied in Python, give the banded figures
        assert set(t["banded"]["bands"]) <= set(names)
        generalised = [tuple(band(v, t["banded"]["bands"][c]) if c in t["banded"]["bands"] else v
                             for c, v in zip(names, row)) for row in values]
        assert {k: t["banded"][k] for k in FIGURES} == summarise(generalised)

        # leave-one-out: each quasi-identifier once, counted the same way without it
        assert sorted(d["column"] for d in t["drivers"]) == sorted(names)
        order = [(d["banded_unique_pct_without"], d["unique_pct_without"]) for d in t["drivers"]]
        assert order == sorted(order)
        for d in t["drivers"]:
            keep = [i for i, c in enumerate(names) if c != d["column"]]
            without = summarise([tuple(row[i] for i in keep) for row in values])
            without_banded = summarise([tuple(row[i] for i in keep) for row in generalised])
            assert d["k_without"] == without["k"] and d["banded_k_without"] == without_banded["k"]
            assert abs(d["unique_pct_without"] - pct(without["unique_rows"], rows)) <= 0.1
            assert abs(d["banded_unique_pct_without"] - pct(without_banded["unique_rows"], rows)) <= 0.1

    head, profile = report["headline"], table(report, "customer_profiles")
    assert (head["table"], head["basis"], head["rows"]) == ("customer_profiles", "subject_table", profile["rows"])
    assert head["quasi_identifiers"] == len(profile["quasi_identifiers"]) and head["top_driver"] == profile["drivers"][0]
    assert (head["k"], head["unique_rows"], head["unique_pct"], head["below_5_pct"]) == tuple(
        profile["exact"][k] for k in ("k", "unique_rows", "unique_pct", "below_5_pct"))
    assert (head["banded_k"], head["banded_unique_rows"], head["banded_unique_pct"], head["banded_below_5_pct"]) == tuple(
        profile["banded"][k] for k in ("k", "unique_rows", "unique_pct", "below_5_pct"))
    assert f"{head['unique_rows']:,} of {head['rows']:,} rows" in report["statement"] and "customer_profiles" in report["statement"]


def test_banding_names_its_bands_and_never_makes_things_worse(client):
    run = published(client)
    report = get_risk(client, run["id"])
    for t in report["tables"]:
        exact, banded = t["exact"], t["banded"]
        assert banded["k"] >= exact["k"] and banded["combinations"] <= exact["combinations"]
        assert banded["unique_rows"] <= exact["unique_rows"] and banded["unique_pct"] <= exact["unique_pct"]
        assert banded["below_5_rows"] <= exact["below_5_rows"] and banded["below_5_pct"] <= exact["below_5_pct"]
        for d in t["drivers"]:                                            # leaving a column out cannot split groups either
            assert d["k_without"] >= exact["k"] and d["unique_pct_without"] <= exact["unique_pct"]
            assert d["banded_k_without"] >= banded["k"] and d["banded_unique_pct_without"] <= banded["unique_pct"]
            assert d["banded_unique_pct_without"] <= d["unique_pct_without"]

    bands = {t["table"]: t["banded"]["bands"] for t in report["tables"]}
    assert bands["customer_profiles"]["tenure_months"] == "bands of 12 months"
    assert bands["customer_profiles"]["date_of_birth"] == "bands of 10 years"
    assert re.fullmatch(r"bands of \d+ QAR", bands["customer_profiles"]["monthly_spend_qar"])
    assert "region" not in bands["customer_profiles"] and "churned" not in bands["customer_profiles"]
    assert bands["billing_transactions"]["billing_date"] == "by month"
    assert re.fullmatch(r"bands of \d+ QAR", bands["billing_transactions"]["amount_qar"])
    # here banding does change the picture: exact amounts and dates make almost every payment row unique
    billing = table(report, "billing_transactions")
    assert billing["banded"]["unique_rows"] < billing["exact"]["unique_rows"]
    assert billing["drivers"][0]["column"] == "amount_qar"


def test_band_widths_and_percentages():
    assert risk._band_width("monthly_spend_qar", 27.69, 773.65, False) == (100, "bands of 100 QAR")
    assert risk._band_width("tenure_months", 1, 120, True) == (12, "bands of 12 months")
    assert risk._band_width("dropped_calls", 0, 13, True) == (2, "bands of 2")
    assert risk._band_width("data_gb", 0.33, 201.19, False) == (50, "bands of 50 GB")
    assert risk._band_width("ratio", 0.0, 1.0, False) == (0.1, "bands of 0.1")
    assert risk._band_width("score", 0, 10, True) == (2, "bands of 2")
    assert risk._pct(0, 0) == 0.0 and risk._pct(0, 50) == 0.0 and risk._pct(50, 50) == 100.0
    assert risk._pct(4999, 5000) == 99.9 and risk._pct(1, 100000) == 0.1 and risk._pct(1, 3) == 33.3


# ───────────────────────── tables without a passport, a key or a subject ─────────────────────────

def test_a_table_is_read_from_its_stored_values_when_nothing_else_is_known(tmp_path):
    """No passport, no declared key: tokens, removed values and a column of all-different codes are still told apart."""
    path = tmp_path / "copy.sqlite"
    conn = sqlite3.connect(str(path))
    conn.execute("CREATE TABLE t (ref TEXT, who TEXT, secret TEXT, gone TEXT, born TEXT, name TEXT, balance REAL, "
                 "seen TEXT, city TEXT, empty TEXT)")
    rows = []
    for i in range(40):
        rows.append((f"REQ-{i:04d}", f"psn:v1:sub:{i % 7:064x}", f"enc:v1:k1:{'A' * 30}{i:04d}", "[REDACTED]",
                     f"19{60 + i % 30}-**-**" if i % 4 else "**/**/****", "*" * (3 + i % 5) + " " + "*" * (4 + i % 3),
                     -10.0 + i * 0.5, f"2026-0{1 + i % 4}-{1 + i % 28:02d}", ("Doha", "Lusail")[i % 2], None))
    conn.executemany("INSERT INTO t VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
    conn.commit()
    conn.close()

    ro = open_readonly(path)
    result = risk._table_risk(ro, "t", "t", {}, None, set())
    ro.close()
    assert {c["column"]: c["stored_as"] for c in result["not_counted"]} == {
        "ref": "row_identifier", "who": "hashed", "secret": "encrypted", "gone": "removed", "name": "masked",
        "empty": "empty"}
    assert {c["column"]: c["stored_as"] for c in result["quasi_identifiers"]} == {
        "born": "partly_masked", "balance": "kept", "seen": "kept", "city": "kept"}
    assert result["banded"]["bands"] == {"born": "bands of 10 years", "balance": "bands of 2", "seen": "by month"}

    names = columns_of(result)
    values = [tuple(r[["ref", "who", "secret", "gone", "born", "name", "balance", "seen", "city", "empty"].index(c)]
                    for c in names) for r in rows]
    assert {k: result["exact"][k] for k in FIGURES} == summarise(values)
    generalised = [tuple(band(v, result["banded"]["bands"][c]) if c in result["banded"]["bands"] else v
                         for c, v in zip(names, row)) for row in values]
    assert {k: result["banded"][k] for k in FIGURES} == summarise(generalised)
    # bands are floors, also below zero: -0.5 and 0.5 are not in the same band
    expr, label = risk._generalised("balance", "kept", {"non_null": 40, "distinct": 40, "numeric": 40, "integers": 0,
                                                        "lo": -10.0, "hi": 9.5, "dates": 0})
    ro = open_readonly(path)
    in_sql = sorted(v for (v,) in ro.execute(f"SELECT DISTINCT {expr} FROM t"))
    ro.close()
    assert label == "bands of 2" and in_sql == sorted({math.floor(r[6] / 2) for r in rows}) == list(range(-5, 5))

    # a declared key decides instead of the guess: ref is then compared like any kept column
    ro = open_readonly(path)
    declared = risk._table_risk(ro, "t", "t", {}, {"who"}, set())
    ro.close()
    assert "ref" in columns_of(declared) and declared["exact"]["unique_rows"] == 40


def test_uploaded_file_has_no_subject_table_and_the_headline_says_so(client):
    sample = client.get("/api/sample-spreadsheet").content
    up = client.post("/api/sources/upload", files={"file": ("sample.xlsx", sample)}, data={"attestation": "true"})
    assert up.status_code == 200, up.text
    run = published(client, source_id=up.json()["source"]["id"], objective="support_analytics")
    report = get_risk(client, run["id"])
    assert report["available"] is True and report["subject_table"] is None
    assert not any(t["subject_level"] for t in report["tables"])

    worst = max(report["tables"], key=lambda t: (t["exact"]["unique_pct"], t["rows"]))
    assert report["headline"]["table"] == worst["table"] and report["headline"]["basis"] == "highest_unique_share"
    assert "largest share of unique rows" in report["statement"] and "not a guarantee" in report["statement"]

    requests = table(report, "requests")
    assert {c["column"]: c["stored_as"] for c in requests["not_counted"]} == {"reference": "row_identifier", "notes": "free_text"}
    assert columns_of(requests) == ["amount_qar", "category"]
    assert {k: requests["exact"][k] for k in FIGURES} == summarise(stored(requests["dest_table"], ["amount_qar", "category"]))
    assert 0 < requests["exact"]["unique_rows"] < requests["rows"]


def test_a_repeated_request_is_served_from_memory_until_the_copy_changes(client):
    run = published(client)
    first = get_risk(client, run["id"])
    assert get_risk(client, run["id"]) == first                           # same figures, same generated_at

    conn = dest_conn()                                                    # the copy changes underneath
    conn.execute('UPDATE "churn_analytics__customer_profiles" SET region = \'Doha\', monthly_spend_qar = 100.0')
    conn.commit()
    conn.close()
    after = get_risk(client, run["id"])
    profile = table(after, "customer_profiles")
    assert after["generated_at"] != first["generated_at"]
    assert {c["column"]: c["distinct"] for c in profile["quasi_identifiers"]}["region"] == 1
    assert "monthly_spend_qar" not in profile["banded"]["bands"]
