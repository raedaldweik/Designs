# Ooredoo Data Shield — backend

FastAPI + SQLite protection engine for the concept demo. **Synthetic data only. The on-premises
boundary is simulated.** Not a production privacy, compliance or residency guarantee.

## Run

```bash
cd backend
pip install -r requirements.txt
python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

First start seeds the full synthetic source (52,500 rows), writes the sample spreadsheet and generates
demo keys under `backend/data/` (git-ignored). API docs: `http://127.0.0.1:8000/docs`.

```bash
python3 -m scripts.seed              # re-seed the full source (deterministic)
python3 -m scripts.seed --fixture    # 525-row fast fixture
python3 -m scripts.make_sample_spreadsheet [--out file.xlsx]
python3 -m scripts.e2e_smoke         # drives both demo scenarios against a live server (real HTTP + SSE)
python3 -m pytest -q                 # 52 tests, isolated temp data dir, fixture seed
```

Environment variables are listed in `.env.example`.

## What is real

| Area | Status |
|---|---|
| Seeded SQLite source, upload ingestion (XLSX/CSV → SQLite), one shared adapter and pipeline | real |
| Detection (pattern / checksum / dictionary / context), span-level findings, masked evidence | real |
| Hard policy, versioned edits, review + approval bound to version, rule digest, snapshot and destination | real |
| AES-256-GCM encryption, HMAC-SHA256 pseudonyms, redaction, staging, quarantine | real |
| Validation gate incl. independent crypto re-verification and residual rescan | real |
| Transactional publish to `protected_demo.sqlite`, formula-safe XLSX/CSV export | real |
| Run events (persisted, SSE), append-only audit | real |
| Protected churn analytics (descriptive, no model) | real |
| On-premises boundary, telecom production data | **simulated** |
| BigQuery destination | **not configured** (creating a run with it is refused) |
| Gemini recommendations/explanations | optional, opt-in, **not verified against a live endpoint** |
| Gemma / local model | not part of this demo |

## Layout

```
app/main.py            routes, error shape {"detail": {"code", "message", "extra"}}
app/state.py           run state machine (single transition function)
app/runs.py            run creation, serialisation, scan/transform/publish launch, cancel, retry
app/scanner.py         chunked, cancellable scan job
app/detectors/         detection engine + synthetic name dictionary
app/classification.py  scan aggregates → one rule per (table, column, infoType)
app/policies.py        hard policy table + policy checks          app/policy_service.py  propose/edit/approve
app/recommendations/   provider interface, rules provider, optional Gemini provider, output validator
app/transforms/        crypto.py (AES-GCM, HMAC, tokens) · engine.py (transform job → staging)
app/validation.py      validation gate                             app/destinations.py    publish, preview, export
app/views.py           schema, masked preview, findings, before/after comparison
app/assistant.py       grounded rules-mode assistant               app/analytics.py       protected churn analytics
app/seeding.py         deterministic synthetic data                app/sample_sheet.py    sample spreadsheet
```

## Notes for integrators

* SSE (`GET /api/runs/{id}/events`) uses **named events** (`event: <type>`): with `EventSource`, register
  listeners per type (or use `GET /api/runs/{id}/events/list?after=<seq>` as a polling fallback).
* `POST /recommend` returns the run already in `AWAITING_APPROVAL`; `POST /transform` chains validation and ends
  in `READY_TO_PUBLISH` or `VALIDATION_FAILED`. Publish is always a separate explicit call with `confirm: true`.
* `allow_email_recovery` defaults to `false`; send `true` to make reversible e-mail encryption available.
* Run with `--no-access-log` so preview search terms do not end up in access logs.

## Limits and assumptions

Uploads: `.xlsx` / `.csv`, ≤ 10 MB, ≤ 100,000 rows and ≤ 200 columns per sheet, cells ≤ 32,767 characters;
formulas are never evaluated; macros, external links, encrypted/legacy workbooks and decompression-bomb-like
archives are rejected. Detectors are deterministic rules — they can miss unusual formats and unknown names.
Keyed-hash pseudonyms remain linkable personal data. Demo keys live in a local file; production key management,
RBAC/SSO, tamper-evident audit and network isolation are out of scope.
