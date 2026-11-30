"""Connectors: catalog honesty, credential handling, and a LIVE PostgreSQL snapshot import.

The PostgreSQL tests start a throw-away local server when the server binaries and the
`psycopg` driver are installed (or use DATASHIELD_TEST_PG=host:port:user:password), and skip otherwise.
"""
import datetime
import decimal
import glob
import os
import pwd
import secrets
import shutil
import socket
import sqlite3
import subprocess
import tempfile

import pytest

from app.config import get_config

from .helpers import accept_reviews, create_run, error_code, policy, rule, wait_state


def by_id(client) -> dict:
    return {c["id"]: c for c in client.get("/api/connectors").json()["connectors"]}


# ───────────────────────── catalog (always runs) ─────────────────────────

def test_catalog_states_what_is_real_and_what_is_not(client):
    cat = by_id(client)
    assert list(cat) == ["sqlite_demo", "file", "postgres", "mysql", "bigquery", "oracle", "sqlserver",
                         "protected_sqlite", "file_export"]
    for c in cat.values():
        assert set(c) == {"id", "name", "category", "roles", "status", "status_detail", "on_prem", "verified",
                          "description", "fields"}
        assert c["status"] in ("connected", "ready", "needs_setup", "planned") and c["status_detail"]
        assert c["verified"] in ("live", "tested", "unverified") and c["category"] in ("database", "warehouse", "file")
        for f in c["fields"]:
            assert set(f) == {"name", "label", "type", "required", "placeholder", "secret"}
            assert f["secret"] == (f["type"] == "password")
    assert (cat["sqlite_demo"]["status"], cat["file"]["status"]) == ("connected", "ready")
    assert cat["protected_sqlite"]["roles"] == cat["file_export"]["roles"] == ["destination"]
    assert cat["protected_sqlite"]["status"] == cat["file_export"]["status"] == "connected"
    for planned in ("oracle", "sqlserver"):
        assert cat[planned]["status"] == "planned" and cat[planned]["verified"] == "unverified" and not cat[planned]["fields"]
    # BigQuery is a cloud service: never "on-prem", never faked
    bq = cat["bigquery"]
    assert bq["roles"] == ["source", "destination"] and bq["on_prem"] is False and bq["verified"] == "unverified"
    assert bq["status"] == "needs_setup" and "Nothing is sent to BigQuery" in bq["status_detail"]
    assert all(c["on_prem"] for cid, c in cat.items() if cid != "bigquery")
    # SQL connectors are "ready" only when their driver is really importable
    for cid, module, package in (("postgres", "psycopg", "psycopg"), ("mysql", "pymysql", "pymysql")):
        try:
            __import__(module)
            assert cat[cid]["status"] == "ready"
        except ImportError:
            assert cat[cid]["status"] == "needs_setup" and package in cat[cid]["status_detail"]
        assert [f["name"] for f in cat[cid]["fields"]][:5] == ["host", "port", "database", "user", "password"]
    assert cat["mysql"]["verified"] == "unverified"


def test_connectors_that_cannot_import_say_so(client):
    for cid in ("oracle", "sqlserver", "bigquery"):
        r = client.post(f"/api/connectors/{cid}/test", json={"params": {"project": "p", "dataset": "d"}})
        assert r.status_code == 409 and error_code(r) == "CONNECTOR_NOT_READY", cid
        r = client.post(f"/api/connectors/{cid}/import", json={"params": {"project": "p", "dataset": "d"}})
        assert r.status_code == 409 and error_code(r) == "CONNECTOR_NOT_READY", cid
    for cid in ("file", "sqlite_demo", "protected_sqlite", "file_export"):
        r = client.post(f"/api/connectors/{cid}/import", json={"params": {}})
        assert r.status_code == 409 and error_code(r) == "CONNECTOR_NOT_IMPORTABLE", cid
    assert client.post("/api/connectors/nope/test", json={"params": {}}).status_code == 404
    assert client.post("/api/connectors/nope/import", json={"params": {}}).status_code == 404
    assert [s["id"] for s in client.get("/api/sources").json()["sources"]] == ["seeded"]


def test_connection_details_are_validated_and_failures_never_echo_the_password(client):
    pytest.importorskip("psycopg")
    secret = "s3cr3t-" + secrets.token_hex(6)
    good = {"host": "127.0.0.1", "port": 9, "database": "crm", "user": "reader", "password": secret}
    for params, field in (({**good, "host": ""}, "host"), ({k: v for k, v in good.items() if k != "database"}, "database"),
                          ({**good, "port": "abc"}, "port"), ({**good, "port": 70000}, "port"),
                          ({**good, "host": "db.internal/evil?x"}, "host"), ({**good, "user": "u" * 300}, "user")):
        r = client.post("/api/connectors/postgres/test", json={"params": params})
        assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR" and r.json()["detail"]["extra"]["field"] == field
        assert secret not in r.text
    # nothing listens on port 9: a failed connection is a normal answer, not an error
    r = client.post("/api/connectors/postgres/test", json={"params": good})
    assert r.status_code == 200
    assert r.json()["ok"] is False and r.json()["tables"] == [] and r.json()["message"].startswith("Could not connect")
    assert secret not in r.text
    r = client.post("/api/connectors/postgres/import", json={"params": good, "classification": "C7"})
    assert r.status_code == 422 and error_code(r) == "VALIDATION_ERROR"
    r = client.post("/api/connectors/postgres/import", json={"params": good})
    assert r.status_code == 422 and error_code(r) == "CONNECTOR_IMPORT_FAILED" and secret not in r.text
    assert [s["id"] for s in client.get("/api/sources").json()["sources"]] == ["seeded"]
    assert not list(get_config().uploads_dir.glob("imp_*"))                     # no half-written snapshot left behind
    trail = client.get("/api/audit", params={"limit": 100}).json()["events"]
    assert {"connector.tested", "connector.rejected"} <= {e["type"] for e in trail}
    assert all(secret not in e["message"] and "reader" not in e["message"] for e in trail)
    meta = get_config().meta_db.read_bytes()
    assert secret.encode() not in meta


# ───────────────────────── live PostgreSQL ─────────────────────────

def _pg_bin(name: str) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    hits = sorted(glob.glob(f"/usr/lib/postgresql/*/bin/{name}"))
    return hits[-1] if hits else None


def _seed(psycopg, server: dict) -> None:
    with psycopg.connect(dbname="postgres", autocommit=True, **server) as conn:
        conn.execute("DROP DATABASE IF EXISTS shield_crm")
        conn.execute("CREATE DATABASE shield_crm")
    with psycopg.connect(dbname="shield_crm", **server) as conn:
        conn.execute("""CREATE TABLE customers (customer_id integer PRIMARY KEY, full_name varchar(80) NOT NULL,
                        email text, msisdn text, birth_date date, plan text, monthly_spend numeric(10,2),
                        is_active boolean, avatar bytea)""")
        conn.execute("""CREATE TABLE "Orders" (order_id bigserial PRIMARY KEY,
                        customer_id integer NOT NULL REFERENCES customers(customer_id),
                        "Order Notes" text, amount numeric(10,2), placed_on timestamp)""")
        conn.execute("CREATE TABLE plans (code text PRIMARY KEY, label text)")
        names = ["Ahmed Al-Sayed", "Fatima Haddad", "Yousef Rahman", "Mariam Nasser", "Omar Farouk", "Noor Mansour"]
        for i in range(1, 41):                                   # invented people, reserved example domains / numbers
            conn.execute("INSERT INTO customers VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                         (i, names[i % len(names)], f"customer{i}@example.org" if i % 7 else None, f"+974 5550 {1000 + i}",
                          datetime.date(1970 + i % 30, 1 + i % 12, 1 + i % 27), ["Prepaid 50", "Postpaid 250"][i % 2],
                          decimal.Decimal(i * 5) + decimal.Decimal("0.25"), bool(i % 3), b"\x89PNG"))
        for i in range(1, 91):
            note = ["Delivered.", f"Call back on +974 5551 {2000 + i}", f"Send the invoice to buyer{i}@example.com", ""][i % 4]
            conn.execute('INSERT INTO "Orders" (customer_id, "Order Notes", amount, placed_on) VALUES (%s,%s,%s,%s)',
                         (1 + i % 40, note, decimal.Decimal(i) + decimal.Decimal("0.5"), datetime.datetime(2025, 1 + i % 12, 1 + i % 27, 9, 30)))
        conn.execute("INSERT INTO plans VALUES ('P50', 'Prepaid 50'), ('P250', 'Postpaid 250')")


@pytest.fixture(scope="module")
def postgres():
    psycopg = pytest.importorskip("psycopg", reason="PostgreSQL driver not installed (pip install 'psycopg[binary]')")
    external = os.environ.get("DATASHIELD_TEST_PG")
    if external:
        host, port, user, password = external.split(":", 3)
        server = {"host": host, "port": int(port), "user": user, "password": password}
        _seed(psycopg, server)
        yield server
        return
    initdb, pg_ctl = _pg_bin("initdb"), _pg_bin("pg_ctl")
    if not initdb or not pg_ctl:
        pytest.skip("no local PostgreSQL server binaries (initdb / pg_ctl) and DATASHIELD_TEST_PG is not set")
    prefix: list[str] = []
    owner = None
    if os.geteuid() == 0:                                        # the server refuses to run as root
        try:
            owner = pwd.getpwnam("postgres")
        except KeyError:
            pytest.skip("running as root without a 'postgres' system user")
        if not shutil.which("runuser"):
            pytest.skip("running as root without runuser")
        prefix = ["runuser", "-u", "postgres", "--"]
    root = tempfile.mkdtemp(prefix="ds-pg-")
    data, pwfile = os.path.join(root, "data"), os.path.join(root, "pw")
    password = secrets.token_urlsafe(18)
    with open(pwfile, "w") as fh:
        fh.write(password)
    if owner:
        os.chmod(root, 0o755)
        for path in (root, pwfile):
            os.chown(path, owner.pw_uid, owner.pw_gid)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    started = False
    try:
        try:
            subprocess.run([*prefix, initdb, "-D", data, "-U", "shield", "--auth=scram-sha-256", f"--pwfile={pwfile}",
                            "-E", "UTF8"], check=True, capture_output=True, timeout=120)
            subprocess.run([*prefix, pg_ctl, "-D", data, "-l", os.path.join(root, "log"), "-w", "-t", "60", "-o",
                            f"-p {port} -c listen_addresses=127.0.0.1 -c unix_socket_directories={root}", "start"],
                           check=True, capture_output=True, timeout=120)
            started = True
        except (subprocess.SubprocessError, OSError) as exc:
            pytest.skip(f"could not start a temporary PostgreSQL server ({type(exc).__name__})")
        server = {"host": "127.0.0.1", "port": port, "user": "shield", "password": password}
        _seed(psycopg, server)
        yield server
    finally:
        if started:
            subprocess.run([*prefix, pg_ctl, "-D", data, "-m", "immediate", "stop"], capture_output=True, timeout=60)
        shutil.rmtree(root, ignore_errors=True)


def _params(server: dict, **extra) -> dict:
    return {"host": server["host"], "port": server["port"], "database": "shield_crm", "user": server["user"],
            "password": server["password"], **extra}


def test_postgres_live_test_lists_tables_and_rejects_bad_credentials(client, postgres):
    r = client.post("/api/connectors/postgres/test", json={"params": _params(postgres)})
    assert r.status_code == 200 and r.json() == {
        "ok": True, "message": "Connected. 3 table(s) found in public.",
        "tables": [{"name": "Orders", "row_count": 90}, {"name": "customers", "row_count": 40}, {"name": "plans", "row_count": 2}]}
    r = client.post("/api/connectors/postgres/test", json={"params": _params(postgres, password="not-the-password")})
    assert r.status_code == 200 and r.json()["ok"] is False and "not-the-password" not in r.text
    assert "password authentication failed" in r.json()["message"]
    r = client.post("/api/connectors/postgres/test", json={"params": _params(postgres, schema="nowhere")})
    assert r.json()["ok"] is True and r.json()["tables"] == [] and "no tables" in r.json()["message"]


def test_postgres_live_snapshot_runs_through_the_same_engine(client, postgres, monkeypatch):
    r = client.post("/api/connectors/postgres/import",
                    json={"params": _params(postgres), "tables": ["customers", "nope"]})
    assert r.status_code == 422 and r.json()["detail"]["extra"]["unknown_tables"] == ["nope"]

    r = client.post("/api/connectors/postgres/import",
                    json={"params": _params(postgres), "tables": ["customers", "Orders"], "name": "CRM snapshot", "classification": "C3"})
    assert r.status_code == 200, r.text
    src, warnings = r.json()["source"], r.json()["warnings"]
    sid = src["id"]
    assert sid.startswith("imp_") and (src["kind"], src["connector_id"], src["classification"]) == ("upload", "postgres", "C3")
    assert (src["name"], src["engine_label"], src["file"], src["status"]) == ("CRM snapshot", "PostgreSQL snapshot", None, "connected")
    assert {t["name"]: (t["display_name"], t["row_count"], t["column_count"]) for t in src["tables"]} == {
        "orders": ("Orders", 90, 5), "customers": ("customers", 40, 8)}
    assert src["relationships"] == [{"from_table": "orders", "from_column": "customer_id",
                                     "to_table": "customers", "to_column": "customer_id"}]      # FK read from the catalog
    assert warnings[0].startswith("Demo build") and "customers.avatar: binary column was not imported." in warnings

    # the snapshot is a normal local table: real types, primary key, values identical to the server
    snap = sqlite3.connect(str(get_config().uploads_dir / f"{sid}.sqlite"))
    assert [(c[1], c[2], c[5]) for c in snap.execute("PRAGMA table_info(customers)")] == [
        ("customer_id", "INTEGER", 1), ("full_name", "TEXT", 0), ("email", "TEXT", 0), ("msisdn", "TEXT", 0),
        ("birth_date", "TEXT", 0), ("plan", "TEXT", 0), ("monthly_spend", "REAL", 0), ("is_active", "INTEGER", 0)]
    assert snap.execute("SELECT full_name, email, msisdn, birth_date, monthly_spend, is_active FROM customers WHERE customer_id = 1").fetchone() == (
        "Fatima Haddad", "customer1@example.org", "+974 5550 1001", "1971-02-02", 5.25, 1)
    assert snap.execute("SELECT order_notes, placed_on FROM orders WHERE order_id = 1").fetchone() == (
        "Call back on +974 5551 2001", "2025-02-02 09:30:00")
    schema = client.get(f"/api/sources/{sid}/tables/orders/schema").json()
    assert next(c for c in schema["columns"] if c["name"] == "order_notes")["display_name"] == "Order Notes"

    # same engine, same flow as the demo database
    run = create_run(client, source_id=sid, options={"auto_recommend": True})
    rid = run["id"]
    assert run["destination"]["dataset"] == f"postgres_{sid.split('_')[1]}" and run["source"]["kind"] == "upload"
    client.post(f"/api/runs/{rid}/scan")
    wait_state(client, rid, "AWAITING_APPROVAL")
    pol = policy(client, rid)
    assert rule(pol, "customers", "email")["action"] == "ENCRYPT" and rule(pol, "customers", "msisdn")["action"] == "MASK"
    assert rule(pol, "orders", "order_notes", "PHONE_NUMBER")["scope"] == "SPAN"
    assert next(c for c in pol["checks"] if c["id"] == "join_consistency")["status"] == "pass"
    preview = client.get(f"/api/runs/{rid}/preview", params={"table": "orders"}).json()
    assert next(c for c in preview["columns"] if c["name"] == "customer_id")["join_key"] is True
    pol = accept_reviews(client, rid)
    client.post(f"/api/runs/{rid}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{rid}/transform", json={"auto_publish": True})
    run = wait_state(client, rid, ("PUBLISHED", "VALIDATION_FAILED", "FAILED"))
    assert run["state"] == "PUBLISHED", client.get(f"/api/runs/{rid}/validation").json()
    dst = sqlite3.connect(str(get_config().protected_db))
    dataset = run["destination"]["dataset"]
    row = dst.execute(f'SELECT full_name, email, msisdn, birth_date, monthly_spend FROM "{dataset}__customers" WHERE customer_id = 1').fetchone()
    assert row[0] == "****** ******" and row[1].startswith("enc:v1:k1:") and row[2] == "+974 **** **01"
    assert row[3] == "1971-**-**" and row[4] == 5.25
    assert dst.execute(f'SELECT order_notes FROM "{dataset}__orders" WHERE order_id = 1').fetchone()[0] == "Call back on +974 **** **01"
    joined = dst.execute(f'SELECT COUNT(*) FROM "{dataset}__orders" o JOIN "{dataset}__customers" c USING (customer_id)').fetchone()[0]
    assert joined == 90                                                         # the key was kept, the join still works
    passport = client.get(f"/api/runs/{rid}/metadata").json()
    assert passport["source"] == {"name": "CRM snapshot", "connector_id": "postgres", "classification": "C3",
                                  "snapshot_hash": run["snapshot_hash"]}

    # the password was used once and exists nowhere on disk, in the API or in the audit trail
    secret = postgres["password"].encode()
    for folder, _dirs, files in os.walk(get_config().data_dir):
        for name in files:
            with open(os.path.join(folder, name), "rb") as fh:
                assert secret not in fh.read(), name
    assert postgres["password"] not in client.get(f"/api/sources/{sid}").text
    assert postgres["password"] not in client.get("/api/audit", params={"limit": 500}).text
    imported = next(e for e in client.get("/api/audit", params={"limit": 500}).json()["events"] if e["type"] == "connector.imported")
    assert "not stored" in imported["message"] and imported["counts"] == {"tables": 2, "rows": 130, "warnings": 1}

    # row limit is enforced per table, with an explicit warning
    monkeypatch.setenv("DATASHIELD_MAX_ROWS", "25")
    r = client.post("/api/connectors/postgres/import", json={"params": _params(postgres), "tables": ["Orders"]})
    assert r.status_code == 200 and r.json()["source"]["row_count"] == 25
    assert "Orders: more than 25 rows; only the first 25 were imported." in r.json()["warnings"]
    assert r.json()["source"]["name"] == "shield_crm · PostgreSQL" and r.json()["source"]["classification"] is None
    assert client.delete(f"/api/sources/{r.json()['source']['id']}").json() == {"ok": True}
