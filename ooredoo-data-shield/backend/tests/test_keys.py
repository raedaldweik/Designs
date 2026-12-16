"""Key versions and rotation, per-run key ids, and the on-prem decrypt tool."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import sqlite3
import stat
import threading

import pytest

from app.config import get_config
from app.transforms import crypto
from tests.helpers import error_code, published, ready, wait_run

ANALYST = {"X-DS-User": "analyst"}
ENGINEER = {"X-DS-User": "engineer"}
PRIVACY = {"X-DS-User": "privacy"}


@pytest.fixture()
def keys_dir(tmp_path, monkeypatch):
    """Crypto module only (no app): an empty data directory and no keys in the environment."""
    monkeypatch.setenv("DATASHIELD_DATA_DIR", str(tmp_path))
    monkeypatch.delenv("DATASHIELD_ENC_KEY", raising=False)
    monkeypatch.delenv("DATASHIELD_HMAC_KEY", raising=False)
    crypto.reset_key_cache()
    yield tmp_path
    crypto.reset_key_cache()


def key_material() -> list[str]:
    """Every secret string in the key file (to prove none of them ever shows up somewhere else)."""
    data = json.loads(get_config().keys_file.read_text())
    out = []
    for version in data["versions"]:
        for name in ("encryption_key", "hmac_key"):
            raw = base64.urlsafe_b64decode(version[name])
            out += [version[name], version[name].rstrip("="), base64.b64encode(raw).decode(), raw.hex()]
    return out


def assert_no_key_material(*texts: str) -> None:
    secrets = key_material()
    assert len(secrets) >= 8
    for text in texts:
        assert not any(secret in text for secret in secrets)


# ───────────────────────── key ring (crypto module) ─────────────────────────

def test_first_release_key_file_is_upgraded_in_place_with_the_same_keys(keys_dir):
    enc, mac = os.urandom(32), os.urandom(32)
    path = get_config().keys_file
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps({                       # exactly what the first release wrote
        "note": "Generated locally on first start. Never commit, copy or reuse.",
        "encryption_key_id": "k1", "hmac_key_id": "h1",
        "encryption_key": base64.urlsafe_b64encode(enc).decode(), "hmac_key": base64.urlsafe_b64encode(mac).decode()}))
    os.chmod(path, 0o644)

    assert crypto.key_info() == {"encryption_key_id": "k1", "hmac_key_id": "h1", "source": "generated_demo_file"}
    data = json.loads(path.read_text())
    assert data["format"] == 2 and "encryption_key" not in data and "hmac_key" not in data
    (version,) = data["versions"]
    assert {k: version[k] for k in ("version", "encryption_key_id", "hmac_key_id", "status", "retired_at")} == {
        "version": 1, "encryption_key_id": "k1", "hmac_key_id": "h1", "status": "active", "retired_at": None}
    assert version["created_at"].endswith("Z")
    assert base64.urlsafe_b64decode(version["encryption_key"]) == enc                  # the same keys, not new ones
    assert base64.urlsafe_b64decode(version["hmac_key"]) == mac
    assert stat.S_IMODE(os.stat(path).st_mode) == 0o600 and not path.with_name("keys.json.tmp").exists()
    # tokens written by the first release are unchanged: same HMAC key, same AES key
    assert crypto.pseudonym("sub", "SUB-00001") == \
        "psn:v1:sub:" + hmac.new(mac, b"sub\x1fSUB-00001", hashlib.sha256).hexdigest()
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    nonce = os.urandom(12)
    blob = nonce + AESGCM(enc).encrypt(nonce, b"written before the upgrade", b"ooredoo-data-shield:v1:k1")
    assert crypto.decrypt_value("enc:v1:k1:" + base64.urlsafe_b64encode(blob).rstrip(b"=").decode()) \
        == "written before the upgrade"
    crypto.reset_key_cache()                                                           # and it reads back as a ring
    assert crypto.key_ring_info()["versions"][0]["encryption_key_id"] == "k1"


def test_rotation_adds_a_version_and_every_known_version_still_decrypts(keys_dir):
    gcm, siv, psn = crypto.encrypt_value("a@example.com"), crypto.encrypt_deterministic("SUB-00001"), \
        crypto.pseudonym("sub", "SUB-00001")
    assert crypto.active_key_ids() == ("k1", "h1") == crypto.first_key_ids()

    old, new = crypto.rotate_keys()
    assert (old, new) == (("k1", "h1"), ("k2", "h2"))
    assert crypto.key_info() == {"encryption_key_id": "k2", "hmac_key_id": "h2", "source": "generated_demo_file"}
    assert crypto.active_key_ids() == ("k2", "h2") and crypto.first_key_ids() == ("k1", "h1")
    ring = crypto.key_ring_info()
    assert ring["can_rotate"] and ring["active"] == {"encryption_key_id": "k2", "hmac_key_id": "h2"}
    assert [(v["encryption_key_id"], v["hmac_key_id"], v["status"]) for v in ring["versions"]] == [
        ("k2", "h2", "active"), ("k1", "h1", "retired")]                               # newest first
    assert ring["versions"][1]["retired_at"] == ring["versions"][0]["created_at"]

    # new values use the active version …
    assert crypto.encrypt_value("x").startswith("enc:v1:k2:") and crypto.encrypt_deterministic("x").startswith("enc:v1d:k2:")
    # … a value written under the retired version still decrypts (the envelope names its key) …
    assert crypto.decrypt_value(gcm) == "a@example.com" and crypto.decrypt_value(siv) == "SUB-00001"
    assert crypto.envelope_key(gcm) == ("k1", False) and crypto.envelope_key(siv) == ("k1", True)
    # … and its key cannot be swapped for the new one by relabelling the envelope
    with pytest.raises(crypto.DecryptionError) as exc:
        crypto.decrypt_value(gcm.replace("enc:v1:k1:", "enc:v1:k2:"))
    assert exc.value.code == "AUTHENTICATION_FAILED"

    # the consequence of a new HMAC key: new tokens. Old tokens are reproduced only with their own version.
    assert crypto.pseudonym("sub", "SUB-00001") != psn
    assert crypto.pseudonym("sub", "SUB-00001", "h1") == psn
    assert crypto.pseudonym("sub", "SUB-00001", "h2") == crypto.pseudonym("sub", "SUB-00001")
    assert crypto.encrypt_deterministic("SUB-00001", "k1") == siv != crypto.encrypt_deterministic("SUB-00001")
    assert crypto.decrypt_value(crypto.encrypt_value("pinned", "k1")) == "pinned"

    # the ring is on disk (0600, one active version) and survives a restart
    path = get_config().keys_file
    data = json.loads(path.read_text())
    assert stat.S_IMODE(os.stat(path).st_mode) == 0o600
    assert [v["status"] for v in data["versions"]] == ["retired", "active"]
    assert len({v[k] for v in data["versions"] for k in ("encryption_key", "hmac_key")}) == 4   # four different keys
    crypto.reset_key_cache()
    assert crypto.decrypt_value(gcm) == "a@example.com" and crypto.pseudonym("sub", "SUB-00001", "h1") == psn
    assert crypto.rotate_keys() == (("k2", "h2"), ("k3", "h3"))
    assert [v["status"] for v in crypto.key_ring_info()["versions"]] == ["active", "retired", "retired"]
    assert crypto.decrypt_value(gcm) == "a@example.com"


def test_unknown_key_ids_are_refused_with_a_code(keys_dir):
    token = crypto.encrypt_value("x")
    with pytest.raises(crypto.DecryptionError) as exc:
        crypto.decrypt_value(token.replace("enc:v1:k1:", "enc:v1:k9:"))
    assert exc.value.code == "UNKNOWN_KEY"
    with pytest.raises(crypto.DecryptionError) as exc:
        crypto.decrypt_value("not a token")
    assert exc.value.code == "MALFORMED_TOKEN"
    with pytest.raises(crypto.UnknownKeyError):
        crypto.pseudonym("sub", "SUB-00001", "h9")
    with pytest.raises(crypto.UnknownKeyError):
        crypto.encrypt_value("x", "k9")


def test_a_key_file_without_exactly_one_active_version_is_refused(keys_dir):
    crypto.rotate_keys()
    path = get_config().keys_file
    data = json.loads(path.read_text())
    for version in data["versions"]:
        version["status"] = "active"
    path.write_text(json.dumps(data))
    crypto.reset_key_cache()
    with pytest.raises(ValueError):
        crypto.key_info()


def test_environment_keys_are_one_version_and_cannot_be_rotated(keys_dir, monkeypatch):
    monkeypatch.setenv("DATASHIELD_ENC_KEY", base64.b64encode(os.urandom(32)).decode())
    monkeypatch.setenv("DATASHIELD_HMAC_KEY", base64.b64encode(os.urandom(32)).decode())
    crypto.reset_key_cache()
    ring = crypto.key_ring_info()
    assert ring["source"] == "env" and ring["can_rotate"] is False
    assert ring["versions"] == [{"version": 1, "encryption_key_id": "k1", "hmac_key_id": "h1", "created_at": None,
                                 "status": "active", "retired_at": None}]
    token = crypto.encrypt_value("x")
    with pytest.raises(crypto.KeyRotationError):
        crypto.rotate_keys()
    assert crypto.key_info()["encryption_key_id"] == "k1" and crypto.decrypt_value(token) == "x"
    assert not get_config().keys_file.exists()                                         # nothing was written either


# ───────────────────────── API: key ring ─────────────────────────

def test_keys_endpoint_lists_versions_and_never_key_material(client):
    r = client.get("/api/keys")
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "generated_demo_file" and body["can_rotate"] is True
    assert body["active"] == {"encryption_key_id": "k1", "hmac_key_id": "h1"}
    (version,) = body["versions"]
    assert version["encryption_key_id"] == "k1" and version["hmac_key_id"] == "h1" and version["status"] == "active"
    assert version["created_at"] and version["runs"] == 0
    assert body["kms"]["status"] == "not_configured" and body["kms"]["label"] == "Cloud KMS / HSM"
    assert "not implemented" in body["kms"]["detail"]
    assert set(body) == {"source", "can_rotate", "active", "versions", "kms"}
    assert client.get("/api/settings").json()["keys"] == {
        "encryption_key_id": "k1", "hmac_key_id": "h1", "source": "generated_demo_file"}
    assert_no_key_material(r.text, client.get("/api/settings").text)


def test_rotation_needs_confirmation_is_audited_with_ids_only_and_is_for_the_privacy_office(client):
    assert client.post("/api/keys/rotate", json={"confirm": "yes"}).status_code == 422
    assert error_code(client.post("/api/keys/rotate", json={"confirm": "yes"})) == "CONFIRMATION_REQUIRED"
    for who in (ANALYST, ENGINEER):                                                    # refused centrally by role
        r = client.post("/api/keys/rotate", json={"confirm": "ROTATE"}, headers=who)
        assert r.status_code == 403 and error_code(r) == "FORBIDDEN_ROLE"
    assert client.get("/api/keys", headers=ANALYST).status_code == 403                 # the analyst sees no key screen
    assert client.get("/api/keys", headers=ENGINEER).status_code == 200
    assert client.get("/api/keys").json()["active"]["encryption_key_id"] == "k1"       # nothing was rotated so far

    r = client.post("/api/keys/rotate", json={"confirm": "ROTATE"}, headers=PRIVACY)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["active"] == {"encryption_key_id": "k2", "hmac_key_id": "h2"}
    assert [(v["encryption_key_id"], v["status"], v["runs"]) for v in body["versions"]] == [
        ("k2", "active", 0), ("k1", "retired", 0)]
    assert client.get("/api/settings").json()["keys"]["encryption_key_id"] == "k2"     # settings report the active ids

    (event,) = client.get("/api/audit", params={"type": "keys.rotated"}).json()["events"]
    assert event["label"] == "Keys rotated" and event["actor"] == "Privacy Office" and event["status"] == "ok"
    assert "k1/h1 retired" in event["message"] and "k2/h2 active" in event["message"]
    assert event["counts"] == {"versions": 2}
    assert_no_key_material(r.text, client.get("/api/keys").text, client.get("/api/settings").text,
                           client.get("/api/audit", params={"limit": 2000}).text, client.get("/api/audit/export").text)


def test_environment_keys_refuse_rotation_through_the_api(client, monkeypatch):
    monkeypatch.setenv("DATASHIELD_ENC_KEY", base64.b64encode(os.urandom(32)).decode())
    monkeypatch.setenv("DATASHIELD_HMAC_KEY", base64.b64encode(os.urandom(32)).decode())
    crypto.reset_key_cache()
    body = client.get("/api/keys").json()
    assert body["source"] == "env" and body["can_rotate"] is False and len(body["versions"]) == 1
    assert "environment" in body["kms"]["detail"]
    r = client.post("/api/keys/rotate", json={"confirm": "ROTATE"})
    assert r.status_code == 409 and error_code(r) == "KEYS_MANAGED_EXTERNALLY"
    assert client.get("/api/keys").json()["active"] == {"encryption_key_id": "k1", "hmac_key_id": "h1"}
    assert client.get("/api/audit", params={"type": "keys.rotated"}).json()["events"] == []
    crypto.reset_key_cache()


def test_rotation_is_refused_while_a_run_is_transforming(client):
    from app import jobs
    from tests.helpers import approved

    run = approved(client)
    entered, gate = threading.Event(), threading.Event()

    def hook(_run_id, stage):
        if stage == "transform":
            entered.set()
            gate.wait(20)

    jobs.chunk_hook = hook
    try:
        assert client.post(f"/api/runs/{run['id']}/transform", json={}).status_code == 200
        assert entered.wait(20)
        r = client.post("/api/keys/rotate", json={"confirm": "ROTATE"})
        assert r.status_code == 409 and error_code(r) == "RUN_IN_PROGRESS" and r.json()["detail"]["extra"] == {"runs": 1}
        assert client.get("/api/keys").json()["active"]["encryption_key_id"] == "k1"
    finally:
        jobs.chunk_hook = None
        gate.set()
    assert wait_run(client, run["id"])["state"] == "READY_TO_PUBLISH"
    assert client.post("/api/keys/rotate", json={"confirm": "ROTATE"}).status_code == 200     # allowed once it finished


# ───────────────────────── per-run key ids ─────────────────────────

def protected_rows(dataset: str, table: str = "customer_profiles") -> list[tuple]:
    conn = sqlite3.connect(str(get_config().protected_db))
    try:
        return conn.execute(f'SELECT * FROM "{dataset}__{table}" ORDER BY rowid').fetchall()
    finally:
        conn.close()


def source_rows(table: str = "customer_profiles") -> list[tuple]:
    conn = sqlite3.connect(str(get_config().source_db))
    try:
        return conn.execute(f'SELECT * FROM "{table}" ORDER BY rowid').fetchall()
    finally:
        conn.close()


def test_a_run_keeps_the_key_version_it_was_written_with_across_a_rotation(client):
    from app import jobs, validation
    from app.db import meta

    # run A is transformed and validated under k1/h1, then the keys are rotated before it is published
    run_a = ready(client, dataset="before_rotation")
    rid_a = run_a["id"]
    assert client.get(f"/api/runs/{rid_a}/metadata").json()["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}
    assert client.post("/api/keys/rotate", json={"confirm": "ROTATE"}).status_code == 200
    assert client.get("/api/settings").json()["keys"]["hmac_key_id"] == "h2"

    # it still reports its own ids, and the validation gate still verifies it with them
    assert client.get(f"/api/runs/{rid_a}/metadata").json()["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}
    with meta(write=True) as conn:                     # re-run the gate on the staged output (test-only state change)
        conn.execute("UPDATE runs SET state = 'VALIDATING', validation_status = 'running' WHERE id = ?", (rid_a,))
    with meta() as conn:
        validation.run_validation(conn, rid_a, jobs.cancel_event(rid_a))
    report = client.get(f"/api/runs/{rid_a}/validation").json()
    checks = {c["id"]: c for c in report["checks"]}
    assert report["status"] == "passed" and not [c for c in report["checks"] if c["status"] == "fail"]
    assert checks["hmac_recompute"]["status"] == "pass" and "HMAC key h1" in checks["hmac_recompute"]["detail"]
    assert checks["encryption_roundtrip"]["status"] == "pass" and "key k1" in checks["encryption_roundtrip"]["detail"]
    assert "0 failed" in checks["hmac_recompute"]["actual"] and not checks["hmac_recompute"]["actual"].startswith("0 ")

    # the written-table preview still recognises its tokens (they are located with h1, not with the active h2)
    preview = client.get(f"/api/runs/{rid_a}/preview", params={"table": "customer_profiles"}).json()
    assert preview["mode"] == "written"
    cell = preview["rows"][0]["protected"][0]
    assert cell["action"] == "HASH" and cell["tokens"][0]["info_type"] == "CUSTOM_SUBSCRIBER_ID"
    comparison = client.get(f"/api/runs/{rid_a}/comparison", params={"table": "customer_profiles"}).json()
    assert comparison["rows"][0]["protected"][0]["tokens"][0]["info_type"] == "CUSTOM_SUBSCRIBER_ID"

    # published after the rotation, the copy is still a k1/h1 copy: in the API and in the passport stored next to it
    assert client.post(f"/api/runs/{rid_a}/publish", json={"confirm": True}).status_code == 200
    assert wait_run(client, rid_a)["state"] == "PUBLISHED"
    assert client.get(f"/api/runs/{rid_a}/metadata").json()["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}
    dest = sqlite3.connect(str(get_config().protected_db))
    stored = json.loads(dest.execute("SELECT passport_json FROM _ds_passport WHERE run_id = ?", (rid_a,)).fetchone()[0])
    dest.close()
    assert stored["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}

    # run B is written after the rotation: k2/h2, validated with them
    run_b = published(client, dataset="after_rotation")
    rid_b = run_b["id"]
    assert client.get(f"/api/runs/{rid_b}/metadata").json()["engine"]["key_ids"] == {"encryption": "k2", "pseudonym": "h2"}
    assert client.get(f"/api/runs/{rid_b}/validation").json()["status"] == "passed"
    assert "HMAC key h2" in {c["id"]: c for c in client.get(f"/api/runs/{rid_b}/validation").json()["checks"]}[
        "hmac_recompute"]["detail"]
    assert client.get(f"/api/runs/{rid_a}/metadata").json()["engine"]["key_ids"]["pseudonym"] == "h1"   # A unchanged

    source, before, after = source_rows(), protected_rows("before_rotation"), protected_rows("after_rotation")
    assert len(source) == len(before) == len(after) == 50
    for raw, a, b in zip(source, before, after):
        assert a[0] == crypto.pseudonym("sub", raw[0], "h1") and b[0] == crypto.pseudonym("sub", raw[0], "h2")
        assert a[0] != b[0]                              # the two copies no longer join on the hashed subscriber ID
        assert a[3].startswith("enc:v1:k1:") and b[3].startswith("enc:v1:k2:")
        assert crypto.decrypt_value(a[3]) == crypto.decrypt_value(b[3]) == raw[3]      # both still decrypt
    assert not {r[0] for r in before} & {r[0] for r in after}

    versions = {v["encryption_key_id"]: v for v in client.get("/api/keys").json()["versions"]}
    assert (versions["k1"]["status"], versions["k1"]["runs"]) == ("retired", 1)
    assert (versions["k2"]["status"], versions["k2"]["runs"]) == ("active", 1)
    with meta() as conn:
        recorded = {(r["run_id"], r["encryption_key_id"], r["hmac_key_id"], r["published_at"] is not None)
                    for r in conn.execute("SELECT * FROM run_keys")}
    assert recorded == {(rid_a, "k1", "h1", True), (rid_b, "k2", "h2", True)}
    assert_no_key_material(client.get(f"/api/runs/{rid_a}/metadata").text, client.get("/api/keys").text,
                           client.get("/api/audit", params={"limit": 2000}).text, json.dumps(stored))


def test_a_copy_written_before_key_ids_were_recorded_counts_as_the_first_version(client):
    """A metadata database from the first release has no ``run_keys`` rows: every copy in it was written
    with the only key pair there was, which the upgraded key file keeps as version 1."""
    from app import jobs, validation
    from app.db import meta

    run = published(client)
    rid = run["id"]
    with meta(write=True) as conn:
        conn.execute("DELETE FROM run_keys")
    assert client.post("/api/keys/rotate", json={"confirm": "ROTATE"}).json()["active"]["hmac_key_id"] == "h2"

    assert client.get(f"/api/runs/{rid}/metadata").json()["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}
    versions = {v["encryption_key_id"]: v["runs"] for v in client.get("/api/keys").json()["versions"]}
    assert versions == {"k1": 1, "k2": 0}
    cell = client.get(f"/api/runs/{rid}/preview", params={"table": "customer_profiles"}).json()["rows"][0]["protected"][0]
    assert cell["action"] == "HASH" and cell["tokens"][0]["info_type"] == "CUSTOM_SUBSCRIBER_ID"
    tokens = [r[0] for r in protected_rows(run["destination"]["dataset"])[:2]]
    req = client.post("/api/reid/requests", json={"tokens": tokens, "purpose": "check"}, headers=ANALYST).json()
    assert req["hmac_key_id"] == "h1"
    client.post(f"/api/reid/requests/{req['id']}/approve", json={})
    assert client.get(f"/api/reid/requests/{req['id']}/result").json()["resolved"] == 2
    with meta(write=True) as conn:                     # the gate, run again on that copy, verifies it with k1/h1
        conn.execute("UPDATE runs SET state = 'VALIDATING', validation_status = 'running' WHERE id = ?", (rid,))
    with meta() as conn:
        validation.run_validation(conn, rid, jobs.cancel_event(rid))
    report = client.get(f"/api/runs/{rid}/validation").json()
    assert report["status"] == "passed"
    assert "HMAC key h1" in {c["id"]: c for c in report["checks"]}["hmac_recompute"]["detail"]


def test_a_plan_that_is_not_written_yet_reports_the_active_key_version(client):
    from tests.helpers import awaiting
    run = awaiting(client)
    assert client.get(f"/api/runs/{run['id']}/metadata").json()["engine"]["key_ids"] == {"encryption": "k1", "pseudonym": "h1"}
    client.post("/api/keys/rotate", json={"confirm": "ROTATE"})
    assert client.get(f"/api/runs/{run['id']}/metadata").json()["engine"]["key_ids"] == {"encryption": "k2", "pseudonym": "h2"}


# ───────────────────────── API: decrypt one value ─────────────────────────

def test_decrypt_tool_returns_the_value_for_any_known_key_version(client):
    gcm, siv = crypto.encrypt_value("ahmed.alsayed12@example.com"), crypto.encrypt_deterministic("SUB-00123")
    r = client.post("/api/keys/decrypt", json={"token": gcm})
    assert r.status_code == 200 and r.json() == {"plaintext": "ahmed.alsayed12@example.com", "key_id": "k1",
                                                 "deterministic": False}
    assert client.post("/api/keys/decrypt", json={"token": f"  {siv}\n"}).json() == {
        "plaintext": "SUB-00123", "key_id": "k1", "deterministic": True}

    client.post("/api/keys/rotate", json={"confirm": "ROTATE"})                         # the old key is retired, not gone
    assert client.post("/api/keys/decrypt", json={"token": gcm}).json()["key_id"] == "k1"
    fresh = crypto.encrypt_value("after rotation")
    assert client.post("/api/keys/decrypt", json={"token": fresh}).json() == {
        "plaintext": "after rotation", "key_id": "k2", "deterministic": False}

    bulk = client.post("/api/keys/decrypt", json={"tokens": [gcm, fresh, "nonsense", siv]})
    assert bulk.status_code == 200
    assert bulk.json() == {"results": [
        {"token": gcm, "plaintext": "ahmed.alsayed12@example.com", "key_id": "k1", "deterministic": False, "error": None},
        {"token": fresh, "plaintext": "after rotation", "key_id": "k2", "deterministic": False, "error": None},
        {"token": "nonsense", "plaintext": None, "key_id": None, "deterministic": None, "error": "MALFORMED_TOKEN"},
        {"token": siv, "plaintext": "SUB-00123", "key_id": "k1", "deterministic": True, "error": None},
    ]}

    # audited with key ids and counts only: no value, no envelope
    events = client.get("/api/audit", params={"type": "keys.decrypted"}).json()["events"]
    assert len(events) == 5 and {e["label"] for e in events} == {"Value decrypted"}
    assert events[0]["counts"] == {"requested": 4, "decrypted": 3, "failed": 1}
    assert "key k1, k2" in events[0]["message"] and "MALFORMED_TOKEN" in events[0]["message"]
    assert events[-1]["counts"] == {"requested": 1, "decrypted": 1, "failed": 0} and "(key k1)" in events[-1]["message"]
    log = client.get("/api/audit", params={"limit": 2000}).text + client.get("/api/audit/export").text
    for secret in ("ahmed", "alsayed", "SUB-00123", "after rotation", gcm, siv, fresh,
                   gcm.rsplit(":", 1)[1], siv.rsplit(":", 1)[1][:24]):
        assert secret not in log
    assert_no_key_material(log, bulk.text)


def test_decrypt_tool_refuses_bad_input_with_a_code_and_no_leak(client):
    token = crypto.encrypt_value("top secret value")
    head, payload = token.rsplit(":", 1)
    tampered = f"{head}:{payload[:-3]}{'AAA' if payload[-3:] != 'AAA' else 'BBB'}"
    cases = [
        ("not a token", "MALFORMED_TOKEN"),
        ("enc:v1:k1:short", "MALFORMED_TOKEN"),
        (token.replace("enc:v1:k1:", "enc:v1:k9:"), "UNKNOWN_KEY"),
        (tampered, "AUTHENTICATION_FAILED"),
        ("enc:v1d:k1:" + payload, "AUTHENTICATION_FAILED"),                           # a GCM payload is not a SIV envelope
    ]
    for bad, code in cases:
        r = client.post("/api/keys/decrypt", json={"token": bad})
        assert r.status_code == 422 and error_code(r) == code, (bad[:20], r.text)
        assert set(r.json()["detail"]) == {"code", "message"}
        assert "top secret" not in r.text and payload[:16] not in r.text and bad not in r.text
    hashed = client.post("/api/keys/decrypt", json={"token": crypto.pseudonym("sub", "SUB-00001")})
    assert hashed.status_code == 422 and error_code(hashed) == "MALFORMED_TOKEN"
    assert "cannot be decrypted" in hashed.json()["detail"]["message"]                # a hash has no way back

    assert client.post("/api/keys/decrypt", json={}).status_code == 422
    assert client.post("/api/keys/decrypt", json={"token": token, "tokens": [token]}).status_code == 422
    assert client.post("/api/keys/decrypt", json={"tokens": []}).status_code == 422
    too_many = client.post("/api/keys/decrypt", json={"tokens": [token] * 201})
    assert too_many.status_code == 422 and too_many.json()["detail"]["extra"] == {"max_tokens": 200}
    assert "top secret" not in too_many.text
    assert client.post("/api/keys/decrypt", json={"tokens": [token] * 200}).status_code == 200

    failed = [e for e in client.get("/api/audit", params={"type": "keys.decrypted"}).json()["events"]
              if e["status"] == "failed"]
    assert len(failed) == len(cases) + 1 and all(e["counts"] == {"requested": 1, "decrypted": 0, "failed": 1} for e in failed)
    assert "top secret" not in client.get("/api/audit", params={"limit": 2000}).text


def test_only_the_privacy_office_may_decrypt(client):
    token = crypto.encrypt_value("for the privacy office only")
    for who in (ANALYST, ENGINEER):
        for body in ({"token": token}, {"tokens": [token]}):
            r = client.post("/api/keys/decrypt", json=body, headers=who)
            assert r.status_code == 403 and error_code(r) == "FORBIDDEN_ROLE"
            assert "privacy office only" not in r.text
    assert client.get("/api/audit", params={"type": "keys.decrypted"}).json()["events"] == []   # nothing happened
    r = client.post("/api/keys/decrypt", json={"token": token}, headers=PRIVACY)
    assert r.status_code == 200 and r.json()["plaintext"] == "for the privacy office only"
    (event,) = client.get("/api/audit", params={"type": "keys.decrypted"}).json()["events"]
    assert event["actor"] == "Privacy Office"
