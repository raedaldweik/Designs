import sqlite3

from app import seeding
from app.config import get_config
from app.sources.adapter import SqliteSource

EXPECTED_FULL = {"customer_profiles": 5000, "billing_transactions": 15000, "network_usage": 25000,
                 "support_tickets": 2500, "device_inventory": 5000}
CHILDREN = ("billing_transactions", "network_usage", "support_tickets", "device_inventory")


def _orphans(conn) -> int:
    total = 0
    for t in CHILDREN:
        total += conn.execute(
            f"SELECT COUNT(*) FROM {t} c LEFT JOIN customer_profiles p ON p.subscriber_id = c.subscriber_id "
            "WHERE p.subscriber_id IS NULL").fetchone()[0]
    return total


def test_full_seed_counts_equal_52500_and_relationships_valid(tmp_path):
    path = tmp_path / "full.sqlite"
    result = seeding.write_database(path, seeding.FULL_COUNTS)
    assert result["rows"] == 52_500
    assert result["per_table"] == EXPECTED_FULL
    conn = sqlite3.connect(str(path))
    for table, rows in EXPECTED_FULL.items():
        assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == rows
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    assert _orphans(conn) == 0
    # the synthetic churn label varies and is not degenerate
    rate = conn.execute("SELECT AVG(churned) FROM customer_profiles").fetchone()[0]
    assert 0.1 < rate < 0.35
    # notes: a realistic share embeds sensitive spans, the rest is clean
    with_at = conn.execute("SELECT COUNT(*) FROM support_tickets WHERE notes LIKE '%@example.%'").fetchone()[0]
    assert 100 < with_at < 1000


def test_seed_is_reproducible(tmp_path):
    a, b = tmp_path / "a.sqlite", tmp_path / "b.sqlite"
    seeding.write_database(a, seeding.FIXTURE_COUNTS)
    seeding.write_database(b, seeding.FIXTURE_COUNTS)
    tables = list(EXPECTED_FULL)
    assert SqliteSource(a).snapshot_hash(tables) == SqliteSource(b).snapshot_hash(tables)
    c = tmp_path / "c.sqlite"
    seeding.write_database(c, seeding.FIXTURE_COUNTS, seed=1)
    assert SqliteSource(c).snapshot_hash(tables) != SqliteSource(a).snapshot_hash(tables)


def test_fixture_seed_works_and_is_visibly_synthetic(client):
    src = client.get("/api/sources/seeded").json()
    assert src["status"] == "connected"
    assert src["row_count"] == 525 and src["table_count"] == 5
    assert {t["name"]: t["row_count"] for t in src["tables"]} == {
        "customer_profiles": 50, "billing_transactions": 150, "network_usage": 250,
        "support_tickets": 25, "device_inventory": 50}
    assert len(src["relationships"]) == 4
    assert all(r["to_table"] == "customer_profiles" and r["from_column"] == "subscriber_id" for r in src["relationships"])
    conn = sqlite3.connect(str(get_config().source_db))
    assert _orphans(conn) == 0
    for (email,) in conn.execute("SELECT email FROM customer_profiles WHERE email IS NOT NULL"):
        assert email.lower().split("@")[1] in ("example.com", "example.org", "example.net")
    for (nid,) in conn.execute("SELECT national_id FROM customer_profiles WHERE national_id IS NOT NULL"):
        assert len(nid) == 11 and nid[3:6] == "999"          # unassigned country code ⇒ synthetic
    for (ip,) in conn.execute("SELECT session_ip FROM network_usage WHERE session_ip IS NOT NULL"):
        assert ip.rsplit(".", 1)[0] in ("192.0.2", "198.51.100", "203.0.113")   # documentation ranges
    for (imei,) in conn.execute("SELECT imei FROM device_inventory"):
        assert imei.startswith("00") and len(imei) == 15
