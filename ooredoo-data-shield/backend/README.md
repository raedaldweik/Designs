# Ooredoo Data Protection: backend

One on-prem agent that **reads one table and writes one table**. FastAPI + SQLite protection engine for the
concept demo. **Synthetic data only. The on-premises boundary is simulated.** Not a production privacy,
compliance or residency guarantee.

```
source table ──► scan (detectors, optional local SLM) ──► plan (Hash · Mask · Encrypt per field)
                                                          │  human in the loop: preview, change, approve
destination table ◄── publish ◄── validation gate ◄── transform (staging)
```

The engine makes **no outbound calls**. The optional language model is a *local* OpenAI-compatible endpoint.

**Wording.** Everything the API returns for a screen is written in plain product language (no "demo",
"synthetic" or "simulated" in labels, descriptions, messages or audit entries). That is presentation only:
the statements in this README still hold. The bundled data is synthetic, nothing enforces a network boundary,
and a few machine identifiers keep their names because clients depend on them: source id `seeded`, source
kind `sqlite_seeded`, connector id `sqlite_demo`, key source `generated_demo_file`, integration status
`simulated`, audit type `demo.reset`, the flags `environment.simulated_on_prem` / `synthetic_only`, and the
path `POST /api/demo/reset` (also available as `POST /api/workspace/reset`).

## Run

```bash
cd backend
pip install -r requirements.txt
python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

First start seeds the full synthetic source (52,500 rows) into `data/source.sqlite`, writes the sample
spreadsheet and generates a local key file (`data/keys/keys.json`, chmod 600) under `backend/data/`
(git-ignored). API docs: `http://127.0.0.1:8000/docs`.

```bash
python3 -m scripts.seed              # re-seed the full source (deterministic)
python3 -m scripts.seed --fixture    # 525-row fast fixture
python3 -m scripts.make_sample_spreadsheet [--out file.xlsx]
python3 -m scripts.e2e_smoke         # drives both demo scenarios against a live server (real HTTP + SSE)
python3 -m pytest -q                 # isolated temp data dir, fixture seed
```

Environment variables are listed in `.env.example`. The reviewer shown on approvals and in the audit trail is
one identity per deployment: `DATASHIELD_REVIEWER_NAME` (default "Privacy Office") and
`DATASHIELD_REVIEWER_ROLE` (default "Approver"). There is no login; see *What is real*.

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

## Policy catalogue (`GET` / `PATCH /api/policy`)

One versioned document (metadata DB) that says, per infoType, what it is, how it is recognised, how sensitive
it is, which classification tier that maps to and which method the agent proposes. Everything in it is read
from the running engine; four things can be changed, each change is one new catalogue version with an audit
entry (`policy.catalog.changed`, listing what changed) and the reviewer as `updated_by`:

| `PATCH` field | Effect | Rejected with 422 when |
|---|---|---|
| `defaults: [{info_type, method}]` | the method proposed for that infoType in every **new** proposal (and what *apply-all RECOMMENDED* restores in runs proposed afterwards). Runs already proposed keep theirs. Setting the built-in default again removes the override | the method is not allowed for every finding of the type — `POLICY_VIOLATION` (e.g. `RETAIN` for anything but unclassified digits) |
| `tiers: [{sensitivity, tier}]` | sensitivity → classification tier (default CRITICAL→C3, HIGH→C3, MEDIUM→C2, LOW→C1; NONE is always C0) | a higher sensitivity would map to a lower tier than a lower one — `VALIDATION_ERROR` |
| `metadata_rules: [{id, enabled}]` | switches a column-name rule. Off = that name no longer gives a hint in the schema, the classification or the context detectors that rely on it (stated in the rule's `effect`) | the id is unknown, or it is the built-in key / numeric-type rule |
| `detectors: [{id, enabled}]` | switches a detector (the same store as `PATCH /api/settings`); `model.local` switches the local model when one is configured | the id is unknown |

A patch is all-or-nothing. Objective-specific defaults (network: IMEI/IMSI/IP → HASH; revenue: payment
reference → HASH) and "coarse region → keep + review" apply only while the catalogue default of that type is
the built-in one. `info_types[].example` is one built-in sample value run through the real HASH / MASK /
ENCRYPT code on every read (ENCRYPT therefore differs per call, except for the subscriber ID, which is
encrypted deterministically). `hard_rules` lists the guarantees no setting can change.

A run remembers which detectors **and** which column-name rules were on when it was scanned and uses that
same set for the preview, the transformation and the validation gate, so switching a rule never makes a run
in flight inconsistent.

## Dataset classification (`GET /api/sources/{id}/classification`)

Per column: `key` (primary / foreign, from the table definition), `name_hint` (switched-on column-name rules;
nothing is read), `found` (infoTypes in the latest completed scan of that table, any run), then `sensitivity`
(what was found, else what the name suggests), `tier` through the catalogue mapping and `signal`
(`content` / `name` / `none`). A column with no finding and no hint is C0 only if it was actually scanned;
otherwise its tier is `null` (unknown). Table = highest column tier, dataset = highest table tier, `basis` =
`content` once a completed scan exists, else `metadata`. `under_classified` is true when the computed tier is
higher than the tier the owner declared; the declared tier is never changed. At publish the computed tier of
the source (from that run's own scan) is written into the manifest JSON stored next to the tables
(`_ds_passport.passport_json.source_classification`); the `GET /api/runs/{id}/metadata` shape is unchanged.

## Documents (`/api/documents`)

PDF de-identification, in `app/documents/`. Libraries: pypdfium2 (text extraction, rendering, writing) and
Pillow (drawing). No AGPL dependency.

| Endpoint | What it does |
|---|---|
| `POST /api/documents` (multipart `file`, `attestation=true`) | Parse, extract words with positions, run the same detectors as tables, return a `DocumentSummary` with one rule per infoType |
| `GET /api/documents`, `GET /api/documents/{id}`, `DELETE /api/documents/{id}` | List, read, remove |
| `GET /api/documents/{id}/pages/{n}` | Findings on a page, rectangles as page fractions |
| `GET /api/documents/{id}/pages/{n}/original.png[?reveal=true]` | Page image with sensitive regions blurred; `reveal` is written to the audit log |
| `GET /api/documents/{id}/pages/{n}/protected.png` | Exactly the page that will be written under the current policy |
| `PATCH /api/documents/{id}/policy` `{apply_all?, changes?}` | Method per infoType (`HASH`, `MASK`, `ENCRYPT`). Keeping a value is refused |
| `POST /api/documents/{id}/approve` | Rebuild every page as an image, write the PDF, run eight output checks (nine when OCR was used: the written pages are read again with OCR) |
| `GET /api/documents/{id}/download`, `/manifest` | The protected PDF, and a list of replacements without original values |
| `GET /api/sample-document` | A generated two-page example |

How the output is made: each page is rendered at 144 DPI, the found rectangles are painted over and the
replacement drawn in place, and the new PDF holds only those images. The checks then reopen the file and require
the same page count, no extractable text, nothing but image objects, full coverage of every finding, no carried-over
document properties, a complete manifest, valid tokens, and no original value in the bytes.

Scanned pages and pictures inside a page are read with a local OCR engine (`app/documents/ocr.py`: RapidOCR with
the PP-OCR models, ONNX Runtime on CPU, model files checked by hash, nothing downloaded at run time).
`GET /api/documents/capabilities` says whether it is installed and what it reads; `GET /api/sample-document?kind=scanned|picture`
serves two samples. A document JSON carries an `ocr` block (pages read, findings, values read with low confidence,
lines that could not be read). Without the OCR packages a page with content but no text blocks the document.

Limits: the OCR reads printed Latin letters and digits only (no Arabic script, handwriting, signatures, stamps,
rotated or very small print) and can misread or miss text; at most 20 scanned pages. Annotations and form values
are dropped, not inspected. Encrypted PDFs, more than
40 pages or more than the upload limit are refused. Approve is synchronous.

## Keys and the way back (`/api/keys`, `/api/reid`)

Keys are a **key ring** in `data/keys/keys.json` (chmod 600): versions `k1`/`h1`, `k2`/`h2`, … (one AES-256 key and
one separate HMAC key each), exactly one `active`, the others `retired` and kept. A key file written by the first
release (one key pair at the top level) is read and rewritten as version 1 with the same keys. Keys from the
environment are a single version managed outside the engine and cannot be rotated here. Wrapping the key file with
a KMS / HSM key is not implemented.

| Endpoint | What it does |
|---|---|
| `GET /api/keys` | source, active ids, every version with `created_at`, `status` and the number of published runs written with it. Never key material |
| `POST /api/keys/rotate` `{"confirm": "ROTATE"}` | adds a version and retires the previous one. `409` while a run is transforming or when the keys come from the environment. Audited (`keys.rotated`, ids only) |
| `POST /api/keys/decrypt` `{"token"}` or `{"tokens": [...]}` (≤ 200) | decrypts envelopes of any known version. Bad input is a `422` with `MALFORMED_TOKEN`, `UNKNOWN_KEY` or `AUTHENTICATION_FAILED`. Audited (`keys.decrypted`: key ids and counts, no value, no envelope) |
| `POST /api/reid/requests` `{run_id?, tokens, purpose, label?}` | an analyst hands back 1–5,000 hashed subscriber IDs (`psn:v1:sub:…`) of a published run with a purpose |
| `GET /api/reid/requests` | the requests, newest first, without tokens or identities |
| `POST /api/reid/requests/{id}/approve` `{note?}`, `…/reject` `{reason}` | the decision; only a pending request can be decided |
| `GET /api/reid/requests/{id}/result[?format=csv]` | approved requests only: the customers behind the tokens, resolved at that moment |

What a rotation means: an envelope names its key, so values encrypted under a retired version still decrypt. A
pseudonym does not, and a new HMAC key gives every value a new token: **a copy written before a rotation and one
written after it no longer join on hashed (or deterministically encrypted) columns, and existing copies are not
re-keyed**; that takes a new run. Each transformation therefore fixes one key version when it starts and records
it (`run_keys`: run, attempt, key ids, published or not). The passport (`engine.key_ids`), the validation gate, the
written-table preview and re-identification all use the version recorded for that run, not the active one.

Re-identification resolves on demand and stores nothing: the source is opened read-only, every `subscriber_id` in
`customer_profiles` is hashed with the HMAC version of that run and matched against the requested tokens. The
metadata database keeps the tokens, the purpose, the decision and counts; the audit trail keeps request id, purpose
and counts (`reid.requested`, `.approved`, `.rejected`, `.viewed`, `.exported`). It works for the built-in customer
database only. Roles are enforced in `identity.py`: the POST routes under `/api/keys`, the decision and the result
are for the approver; the analyst may file and list requests and nothing else here.

## Two sides: identities and the analyst's API

Every request acts as one of three identities, named by the `X-DS-User` header (`GET /api/identity` lists them):

| Header value | Who | May |
|---|---|---|
| `privacy` (default when the header is missing) | Privacy Office, on-prem | Everything: prepare, approve, hold keys, decide re-identification requests |
| `engineer` | Data Engineering, on-prem | Connect sources, scan, edit a plan, refresh. Not approve, not keys, not decisions: 403 `FORBIDDEN_ROLE` |
| `analyst` | Analytics, cloud side | Read the written copy only: `/api/ask`, `/api/insights`, `/api/graph`, file a re-identification request. No source, no original value, no key |

This is separation of roles, **not authentication**: the client states who it is and the server believes it. With
the two-person rule on (`PATCH /api/settings {"four_eyes": true}`), the identity that last changed a plan cannot
approve it (409 `FOUR_EYES`).

`POST /api/ask {"question"}` answers from the written copy with a fixed set of tools (`app/ask/tools.py`: counts,
breakdowns, the churn model, segments, a cohort of hashed IDs, graph patterns). The planner is keyword rules by
default; with `DATASHIELD_GEMINI_API_KEY` set, Gemini picks the tools and writes the text, and falls back to the
rules on any error. A question asking who people are is refused by a rule before any model call and answered with
an offer to file a request. The response carries the answer, typed blocks (stats, chart, table, graph, code,
action) and a trace of the tools that ran. The question text itself is not logged.

`GET /api/insights/churn` returns the dashboard: logistic regression and boosted trees compared on out-of-fold
predictions, permutation importance, a risk score per hashed subscriber, k-means segments chosen by silhouette,
and the BigQuery ML statements for the same models as text (not executed). Models are trained in-process with
scikit-learn the first time they are needed after a copy is written (`app/ml.py`), from columns the plan left
readable or hashed.

## Keeping a written copy current, and changing it

| Call | Effect |
|---|---|
| `POST /api/runs/{id}/revise` on a written run | Reopens its plan. The copy stays in place and readable; the next approved write replaces it in one transaction. Refused if the source changed since (409 `SOURCE_CHANGED`: refresh instead) |
| `POST /api/runs/{id}/refresh` | A new run that reads the source again with the approved methods filled in. It waits for approval unless a standing approval covers it |
| `POST /api/runs/{id}/standing-approval {"enabled"}` | Privacy Office only. Later refreshes are written under this exact plan without asking, and it ends by itself when a column or a kind of sensitive data appears that the plan did not cover |
| `POST /api/runs/{id}/schedule {"every": "off"\|"hourly"\|"daily"}` | Refresh on a timer, inside the backend process |
| `POST /api/sources/seeded/grow {"customers"}` | Appends generated customers to the built-in source, so a refresh has something to pick up |
| `GET /api/runs/{id}/risk` | k-anonymity and uniqueness over the readable columns of each written table, exact and with values in bands, and which column contributes most. Informational |
| `GET /api/audit/verify` | Walks the audit hash chain: `{ok, entries, head, first_broken_id}` |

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

| Connector | Role | State |
|---|---|---|
| SQLite (built-in database, id `sqlite_demo`) | source | connected · verified live |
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
| Transactional publish to `protected.sqlite`, data passport, formula-safe XLSX/CSV export | real |
| Policy catalogue (versioned defaults, tier mapping, switchable name rules and detectors), dataset classification from metadata and content | real |
| Run events (persisted, SSE), hash-chained audit (`GET /api/audit/verify`) | real |
| Roles (`X-DS-User: privacy` \| `engineer` \| `analyst`), two-person rule | real checks on a **claimed** identity: no authentication |
| Analyst side: `POST /api/ask`, `GET /api/insights/churn` (models trained on the written copy) | real; the Gemini planner is optional and was only tested with a stand-in |
| Re-identification requests, key versions and rotation, decrypting one value | real |
| Reopen a written copy (`/revise`), refresh, standing approval, schedule, `GET /api/runs/{id}/risk` | real |
| On-premises boundary, telecom production data | **simulated** |
| Kubernetes / CI-CD packaging, key management service, SSO (identities are chosen by the client and trusted) | **not part of this build** |

## Layout

```
app/main.py            routes, error shape {"detail": {"code", "message", "extra"}}
app/state.py           run state machine (single transition function)
app/runs.py            run creation, serialisation, scan/transform/publish launch, cancel, retry
app/scanner.py         chunked, cancellable scan job (chains the plan with auto_recommend)
app/detectors/         detection engine, column-name rules + synthetic name dictionary
app/classification.py  scan aggregates → one rule per (table, column, infoType)
app/policies.py        the hard gate, allowed actions, defaults, policy checks
app/policy_catalog.py  versioned catalogue: infoTypes, defaults, tier mapping, name rules, hard rules
app/dataset_classification.py  tier per column / table / dataset from keys, names and scan content
app/policy_service.py  propose / edit / apply-all / approve
app/recommendations/   rules provider + optional LOCAL SLM client (suggestions only)
app/transforms/        crypto.py (key ring, HMAC, AES-GCM, AES-SIV) · masking.py · engine.py (transform job → staging)
app/run_keys.py        key version per run and attempt             app/keys_api.py        key ring, rotation, decrypt
app/reid.py            re-identification requests (analyst asks, approver decides, resolved on-prem)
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
* Upload: send the form field `attestation=true` (the uploader confirms they are authorised to process the
  file); `synthetic_attestation` is still accepted as an older name. Without it: 422 `ATTESTATION_REQUIRED`.
* The sample spreadsheet downloads as `sample_support_cases.xlsx`.
* Run with `--no-access-log` so preview search terms do not end up in access logs.

## Limits and assumptions

Uploads: `.xlsx` / `.csv`, ≤ 10 MB, ≤ 100,000 rows and ≤ 200 columns per sheet, cells ≤ 32,767 characters;
formulas are never evaluated; macros, external links, encrypted/legacy workbooks and decompression-bomb-like
archives are rejected. Connector snapshots copy at most `DATASHIELD_MAX_ROWS` rows per table (with a warning),
skip binary columns and model single-column foreign keys only. Detectors are deterministic rules — they can miss
unusual formats and unknown names; the local model only looks at columns with no findings at all.
Masking keeps some characters by design (e.g. the last two digits of a phone number) and keeps length.
Keyed-hash pseudonyms and deterministic (AES-SIV) envelopes reveal which values are equal and remain linkable
personal data. Keys live in a local file (or the environment); key versions and rotation exist, a key management
service or HSM and re-keying of existing copies do not. Authentication, SSO and network isolation are out of
scope: the role checks act on the identity the client claims. The audit chain detects an edited, removed or
inserted entry but is not keyed or anchored outside this machine. The singling-out count is one measure of one
risk and never blocks a write. A refresh rewrites the whole copy; it is not incremental. The classification is a computed
floor from detected infoTypes and column names; it is not a legal determination of a dataset's tier.
