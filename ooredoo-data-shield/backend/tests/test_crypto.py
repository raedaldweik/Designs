import base64
import json
import os
import stat

import pytest

from app.config import get_config
from app.transforms import crypto


@pytest.fixture(autouse=True)
def _isolated_keys(tmp_path, monkeypatch):
    monkeypatch.setenv("DATASHIELD_DATA_DIR", str(tmp_path))
    monkeypatch.delenv("DATASHIELD_ENC_KEY", raising=False)
    monkeypatch.delenv("DATASHIELD_HMAC_KEY", raising=False)
    crypto.reset_key_cache()
    yield
    crypto.reset_key_cache()


def test_aes_gcm_round_trip_and_envelope_format():
    token = crypto.encrypt_value("ahmed.alsayed12@example.com")
    assert crypto.ENC_TOKEN_RE.fullmatch(token) and token.startswith("enc:v1:k1:")
    assert "ahmed" not in token
    assert crypto.decrypt_value(token) == "ahmed.alsayed12@example.com"
    assert crypto.decrypt_value(crypto.encrypt_value("يوسف — unicode ✓")) == "يوسف — unicode ✓"


def test_repeated_plaintext_yields_different_ciphertexts_with_unique_nonces():
    tokens = {crypto.encrypt_value("same value") for _ in range(200)}
    assert len(tokens) == 200
    nonces = {base64.urlsafe_b64decode(t.rsplit(":", 1)[1] + "==")[:12] for t in tokens}
    assert len(nonces) == 200


def test_tampered_ciphertext_fails_authentication():
    token = crypto.encrypt_value("secret")
    head, payload = token.rsplit(":", 1)
    flipped = payload[:-3] + ("AAA" if payload[-3:] != "AAA" else "BBB")
    with pytest.raises(crypto.DecryptionError):
        crypto.decrypt_value(f"{head}:{flipped}")
    with pytest.raises(crypto.DecryptionError):
        crypto.decrypt_value(token.replace("enc:v1:k1:", "enc:v1:k9:"))
    with pytest.raises(crypto.DecryptionError):
        crypto.decrypt_value("enc:v1:k1:short")
    with pytest.raises(crypto.DecryptionError):
        crypto.decrypt_value("not a token")


def test_hmac_pseudonym_is_stable_normalised_and_domain_separated():
    a = crypto.pseudonym("sub", "SUB-00001")
    assert a == crypto.pseudonym("sub", "  sub-00001 ")
    assert crypto.PSN_TOKEN_RE.fullmatch(a) and len(a.rsplit(":", 1)[1]) == 64
    assert a != crypto.pseudonym("sub", "SUB-00002")
    assert crypto.pseudonym("sub", "SUB-00001") != crypto.pseudonym("generic", "SUB-00001")
    assert crypto.pseudonym("phone", "+974 5550 1234") == crypto.pseudonym("phone", "5550-1234") \
        == crypto.pseudonym("phone", "97455501234")
    assert crypto.pseudonym("email", "A.B@Example.com") == crypto.pseudonym("email", "a.b@example.com")
    # keyed: not a plain SHA-256 of the value
    import hashlib
    assert hashlib.sha256(b"SUB-00001").hexdigest() not in a


def test_keys_are_separate_private_and_never_exposed():
    info = crypto.key_info()
    assert info == {"encryption_key_id": "k1", "hmac_key_id": "h1", "source": "generated_demo_file"}
    path = get_config().keys_file
    assert stat.S_IMODE(os.stat(path).st_mode) == 0o600
    data = json.loads(path.read_text())
    assert data["encryption_key"] != data["hmac_key"]
    assert data["encryption_key"] not in json.dumps(info) and data["hmac_key"] not in json.dumps(info)


def test_keys_from_environment(monkeypatch):
    enc, mac = os.urandom(32), os.urandom(32)
    monkeypatch.setenv("DATASHIELD_ENC_KEY", base64.b64encode(enc).decode())
    monkeypatch.setenv("DATASHIELD_HMAC_KEY", base64.b64encode(mac).decode())
    crypto.reset_key_cache()
    assert crypto.key_info()["source"] == "env"
    token = crypto.encrypt_value("x")
    assert crypto.decrypt_value(token) == "x"
    monkeypatch.setenv("DATASHIELD_ENC_KEY", base64.b64encode(os.urandom(32)).decode())
    crypto.reset_key_cache()
    crypto._cache.clear()
    with pytest.raises(crypto.DecryptionError):          # a different key cannot decrypt
        crypto.decrypt_value(token)


def test_token_helpers_blank_only_well_formed_tokens():
    psn = crypto.pseudonym("sub", "SUB-00001")
    enc = crypto.encrypt_value("demo@example.com")
    text = f"case {psn} mail {enc} id 28599912345 [REDACTED]"
    blanked = crypto.blank_tokens(text)
    assert len(blanked) == len(text)
    assert "28599912345" in blanked and "psn:" not in blanked and "enc:" not in blanked and "REDACTED" not in blanked
    assert "psn:v1:sub:abc" in crypto.blank_tokens("psn:v1:sub:abc")      # malformed tokens are NOT skipped
