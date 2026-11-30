# Ooredoo Data Shield — backend

One on-prem agent that **reads one table and writes one table**. FastAPI + SQLite protection engine for the
concept demo. **Synthetic data only. The on-premises boundary is simulated.** Not a production privacy,
compliance or residency guarantee.

```
source table ──► scan (detectors, optional local SLM) ──► plan (Hash · Mask · Encrypt per field)
                                                          │  human in the loop: preview, change, approve
destination table ◄── publish ◄── validation gate ◄── transform (staging)
```

The engine makes **no outbound calls**. The optional language model is a *local* OpenAI-compatible endpoint.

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
python3 -m pytest -q                 # isolated temp data dir, fixture seed
```

Environment variables are listed in `.env.example`.

## The three methods

| Method | What is written | Joinable | Reversible |
|---|---|---|---|
| **HASH** | `psn:v1:<domain>:<64 hex>` — HMAC-SHA256 with a secret key ("seeded" hash), per-type normalisation | yes | no |
| **MASK** | the same value with `*` in place of letters/digits, format and length kept (e.g. `+974 **** **34`, `****@example.com`, `**** **** **** 1111`, `1990-**-**`, `192.0.*.**`) | no | no |
| **ENCRYPT** | `enc:v1:k1:<b64url>` — AES-256-GCM, random nonce. For a join key (primary/foreign key of a declared relationship) or a subscriber ID: `enc:v1d:k1:<b64url>` — AES-SIV, deterministic, so joins survive | join keys only | yes, with the key |

`REDACT` (`[REDACTED]`) and `RETAIN` stay available through the API. Masking a non-text column writes `NULL`.
Keys never leave `app/transforms/crypto.py`; the AES-SIV key is derived from the encryption key with HKDF-SHA256.

## Policy (one hard gate)

**A sensitive value may not be kept as-is.** Every sensitive field must be hashed, masked or encrypted.
Exceptions exist only as an explicit reviewed decision: coarse location, digit strings the detectors could not
classify, and local-model suggestions. No rationale is ever required (a note is stored if sent).

Defaults (the agent's pick): subscriber ID → HASH · e-mail → ENCRYPT · name, phone, national-ID shape, card,
birth date, IP, address, payment reference, IMEI, IMSI → MASK (network objective: IMEI/IMSI/IP → HASH; revenue
objective: payment reference → HASH) · coarse region → keep + review · unclassified digits → MASK + review.

Policy checks: *no sensitive value kept as-is* · *uncertain findings reviewed* · *join keys protected
consistently* (changing a join key in one table changes it in every linked table; masking or removing a join
key is allowed but reported as "joins intentionally not preserved").

## Flow shortcuts used by the one-screen workspace

| Call | Effect |
|---|---|
| `POST /api/runs` with `options.auto_recommend: true` | the scan job chains the plan; the run lands in `AWAITING_APPROVAL` |
| `GET /api/runs/{id}/preview?table=&page=&page_size=&reveal=` | source next to protected rows. `mode: "preview"` = in-memory dry run with the real transform code (nothing written); `mode: "written"` = rows read back from staging / destination. Includes per-column rules, allowed actions and one real example per method |
| `POST /api/runs/{id}/policy/apply-all` `{action: HASH\|MASK\|ENCRYPT\|RECOMMENDED}` | one method for every sensitive rule, or back to the agent's pick; one new policy version; reviews untouched |
| `POST /api/runs/{id}/transform` with `auto_publish: true` | "Approve & write": publishes as soon as validation passes (audited as authorised with the approval); a failed validation stops in `VALIDATION_FAILED` |
| `GET /api/runs/{id}/metadata[?download=1]` | data passport (JSON): source, classification, snapshot hash, policy version/digest/approver, method per column, joinable/reversible, key ids, validation. Also stored in the destination (`_ds_passport`) at publish |
| `GET /api/connectors`, `POST /api/connectors/{id}/test`, `POST /api/connectors/{id}/import` | connector catalog, connection test, snapshot import |
| `PATCH /api/sources/{id}` `{classification?, name?}`, `DELETE /api/sources/{id}` | owner-declared classification tier (C0–C4), rename, delete an imported/uploaded dataset |

## Connectors

Every source connector lands a **snapshot in a local SQLite file**, so the agent always reads one kind of table
through one code path. Credentials are used for the import and are never stored, logged, audited or returned.

| Connector | Role | State in this build |
|---|---|---|
| SQLite demo database | source | connected · verified live |
| Excel / CSV upload | source | ready · verified live |
| PostgreSQL | source | ready when `psycopg` is installed · **verified live** against a local PostgreSQL 16 server (tables, types, primary/foreign keys, row limit, full pipeline) — `tests/test_connectors.py` starts a throw-away server and skips when none is available |
| MySQL / MariaDB | source | same generic SQL importer; ready when `pymysql` is installed · **not verified against a live server** |
| Google BigQuery | source + destination | needs `google-cloud-bigquery` and a service-account key; cloud service, not on-prem. Read path implemented but **unverified**; **writing to BigQuery is not implemented** |
| Oracle, SQL Server | source | planned, not implemented |
| Protected SQLite database, protected file export | destination | connected · verified live |

## Local language model (optional, on-prem)

Set `DATASHIELD_SLM_URL` (e.g. `http://localhost:11434/v1` for Ollama) and `DATASHIELD_SLM_MODEL` to any
OpenAI-compatible **local** chat endpoint (Ollama, vLLM, llama.cpp server, LM Studio). There is no cloud model.

* Used for one thing: a text column in which the detectors found **nothing** is shown to the model (column name +
  up to 8 sample values) and it answers `{info_type, reason}` restricted to the known infoTypes.
* A positive answer becomes a **suggestion that needs review** (`provenance: "slm"`, kept as-is until a human
  picks a method). The model never chooses a method, never approves, never publishes. Invalid output is
  discarded; any transport failure falls back to rules only.
* Verified live against `gemma-3-1b-it` (Q4_K_M GGUF) served by `llama-cpp-python` on CPU: about 3–4 s per
  column on 4 cores. A 1B model is a weak classifier — treat its suggestions as hints; a larger local model
  (4B+) is the realistic choice. Automated tests use a stub HTTP server.

## What is real

| Area | Status |
|---|---|
| Seeded SQLite source, upload ingestion, PostgreSQL snapshot import, one shared adapter and pipeline | real |
| Detection (pattern / checksum / dictionary / context), span-level findings, masked evidence | real |
| Hard policy, versioned edits, review + approval bound to version, rule digest, snapshot and destination | real |
| HMAC-SHA256 pseudonyms, format-preserving masking, AES-256-GCM and AES-SIV encryption, staging, quarantine | real |
| Live preview (dry run of the same transform code) | real |
| Validation gate: independent recomputation of masks and pseudonyms, decrypt round-trip, join checks, residual rescan | real |
| Transactional publish to `protected_demo.sqlite`, data passport, formula-safe XLSX/CSV export | real |
| Run events (persisted, SSE), append-only audit | real |
| On-premises boundary, telecom production data | **simulated** |
| Kubernetes / CI-CD packaging, key management service, RBAC/SSO | **not part of this build** |

## Layout

```
app/main.py            routes, error shape {"detail": {"code", "message", "extra"}}
app/state.py           run state machine (single transition function)
app/runs.py            run creation, serialisation, scan/transform/publish launch, cancel, retry
app/scanner.py         chunked, cancellable scan job (chains the plan with auto_recommend)
app/detectors/         detection engine + synthetic name dictionary
app/classification.py  scan aggregates → one rule per (table, column, infoType)
app/policies.py        the hard gate, allowed actions, defaults, policy checks
app/policy_service.py  propose / edit / apply-all / approve
app/recommendations/   rules provider + optional LOCAL SLM client (suggestions only)
app/transforms/        crypto.py (HMAC, AES-GCM, AES-SIV) · masking.py · engine.py (transform job → staging)
app/validation.py      validation gate                             app/destinations.py    publish, export
app/views.py           schema, masked preview, live run preview, findings, comparison
app/passport.py        data passport                               app/connectors.py      catalog + snapshot importers
app/sources/           SQLite adapter, registry (classification, delete), hardened XLSX/CSV upload
app/assistant.py       grounded, deterministic assistant           app/analytics.py       protected churn analytics
```

## Notes for integrators

* SSE (`GET /api/runs/{id}/events`) uses **named events** (`event: <type>`): with `EventSource`, register
  listeners per type (or use `GET /api/runs/{id}/events/list?after=<seq>` as a polling fallback).
* With `auto_recommend` the run passes briefly through `SCANNED` (`waiting_on.actor == "system"`) before
  `AWAITING_APPROVAL`; with `auto_publish` it passes briefly through `READY_TO_PUBLISH` before `PUBLISHING`.
* The preview is available as soon as a plan exists (`available: false` with empty `columns`/`rows` before).
* `allow_email_recovery` is still accepted on run creation but no longer gates anything.
* Run with `--no-access-log` so preview search terms do not end up in access logs.

## Limits and assumptions

Uploads: `.xlsx` / `.csv`, ≤ 10 MB, ≤ 100,000 rows and ≤ 200 columns per sheet, cells ≤ 32,767 characters;
formulas are never evaluated; macros, external links, encrypted/legacy workbooks and decompression-bomb-like
archives are rejected. Connector snapshots copy at most `DATASHIELD_MAX_ROWS` rows per table (with a warning),
skip binary columns and model single-column foreign keys only. Detectors are deterministic rules — they can miss
unusual formats and unknown names; the local model only looks at columns with no findings at all.
Masking keeps some characters by design (e.g. the last two digits of a phone number) and keeps length.
Keyed-hash pseudonyms and deterministic (AES-SIV) envelopes reveal which values are equal and remain linkable
personal data. Demo keys live in a local file; production key management and rotation, RBAC/SSO,
tamper-evident audit and network isolation are out of scope.
