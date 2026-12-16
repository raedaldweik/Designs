"""Runtime configuration. Everything is read from the environment on demand so
tests can point the whole backend at a temporary data directory."""
from __future__ import annotations

import os
from contextvars import ContextVar
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
VERSION = "0.1.0"
# The name on every approval. A department by default; set a person's name per deployment.
DEFAULT_REVIEWER_NAME = "Privacy Office"
DEFAULT_REVIEWER_ROLE = "Approver"
ENVIRONMENT_LABEL = "On-premises"
SEEDED_SOURCE_ID = "seeded"
SEEDED_SOURCE_NAME = "Ooredoo Customer Database"
ALLOWED_EXTENSIONS = [".xlsx", ".csv"]
MAX_CELL_CHARS = 32_767
SAMPLE_FILENAME = "sample_support_cases.xlsx"


def _identity_env(name: str, default: str) -> str:
    text = " ".join("".join(ch for ch in (os.environ.get(name) or "") if ch.isprintable()).split())[:80]
    return text or default


# Who is acting in the current request, set by identity.IdentityMiddleware: (name, role label).
# Unset outside a request (start-up, tests calling functions directly) ⇒ the deployment's approver.
_acting: ContextVar[tuple[str, str] | None] = ContextVar("datashield_acting", default=None)


def approver_name() -> str:
    """The approver identity of this deployment (DATASHIELD_REVIEWER_NAME)."""
    return _identity_env("DATASHIELD_REVIEWER_NAME", DEFAULT_REVIEWER_NAME)


def approver_role() -> str:
    return _identity_env("DATASHIELD_REVIEWER_ROLE", DEFAULT_REVIEWER_ROLE)


def set_acting(name: str, role: str):
    return _acting.set((name, role))


def reset_acting(token) -> None:
    _acting.reset(token)


def reviewer_name() -> str:
    """Who is acting now: the identity of the current request, else the deployment's approver."""
    acting = _acting.get()
    return acting[0] if acting else approver_name()


def reviewer_role() -> str:
    acting = _acting.get()
    return acting[1] if acting else approver_role()


def __getattr__(name: str):
    # Older call sites imported these as constants; they are read from the environment now.
    if name == "REVIEWER_NAME":
        return reviewer_name()
    if name == "REVIEWER_ROLE":
        return reviewer_role()
    raise AttributeError(name)


def _int_env(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, "") or default)
    except ValueError:
        return default


@dataclass(frozen=True)
class Config:
    data_dir: Path
    seed_mode: str
    max_upload_mb: int
    max_rows: int
    max_columns: int
    max_zip_entries: int
    max_zip_uncompressed_mb: int
    max_zip_ratio: int
    cors_origins: tuple[str, ...]

    @property
    def source_db(self) -> Path:
        return self.data_dir / "source.sqlite"

    @property
    def protected_db(self) -> Path:
        return self.data_dir / "protected.sqlite"

    @property
    def meta_db(self) -> Path:
        return self.data_dir / "meta.sqlite"

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"

    @property
    def staging_dir(self) -> Path:
        return self.data_dir / "staging"

    @property
    def exports_dir(self) -> Path:
        return self.data_dir / "exports"

    @property
    def keys_file(self) -> Path:
        return self.data_dir / "keys" / "keys.json"

    @property
    def sample_file(self) -> Path:
        return self.data_dir / "sample" / SAMPLE_FILENAME

    @property
    def tmp_dir(self) -> Path:
        return self.data_dir / "tmp"

    def ensure_dirs(self) -> None:
        for p in (self.data_dir, self.uploads_dir, self.staging_dir, self.exports_dir,
                  self.keys_file.parent, self.sample_file.parent, self.tmp_dir):
            p.mkdir(parents=True, exist_ok=True)


def get_config() -> Config:
    data_dir = Path(os.environ.get("DATASHIELD_DATA_DIR") or (BACKEND_DIR / "data")).resolve()
    origins = os.environ.get("DATASHIELD_CORS_ORIGINS") or "http://localhost:3000,http://127.0.0.1:3000"
    return Config(
        data_dir=data_dir,
        seed_mode=(os.environ.get("DATASHIELD_SEED_MODE") or "full").lower(),
        max_upload_mb=_int_env("DATASHIELD_MAX_UPLOAD_MB", 10),
        max_rows=_int_env("DATASHIELD_MAX_ROWS", 100_000),
        max_columns=_int_env("DATASHIELD_MAX_COLUMNS", 200),
        max_zip_entries=_int_env("DATASHIELD_MAX_ZIP_ENTRIES", 2000),
        max_zip_uncompressed_mb=_int_env("DATASHIELD_MAX_ZIP_UNCOMPRESSED_MB", 200),
        max_zip_ratio=_int_env("DATASHIELD_MAX_ZIP_RATIO", 200),
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()),
    )
