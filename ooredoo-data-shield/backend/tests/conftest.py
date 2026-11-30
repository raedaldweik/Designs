"""Shared fixtures: every test gets an isolated data directory seeded with the small fixture."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATASHIELD_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("DATASHIELD_SEED_MODE", "fixture")
    monkeypatch.delenv("DATASHIELD_SLM_URL", raising=False)
    monkeypatch.delenv("DATASHIELD_SLM_MODEL", raising=False)
    monkeypatch.delenv("DATASHIELD_ENC_KEY", raising=False)
    monkeypatch.delenv("DATASHIELD_HMAC_KEY", raising=False)

    from app import jobs, recommendations
    from app.main import app
    from app.transforms import crypto

    crypto.reset_key_cache()
    recommendations.reset_ai_state()
    recommendations.provider_override = None
    jobs.chunk_hook = None
    with TestClient(app) as c:
        yield c
    jobs.chunk_hook = None
    recommendations.provider_override = None
    jobs.wait_idle(60)
