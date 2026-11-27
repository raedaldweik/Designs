# Ooredoo Data Shield — Intelligent Data Privacy & Protection

A working, end-to-end presales demonstration: **discover sensitive data, classify it, choose protection for a business purpose, get human approval, transform, validate, and publish protected data that is still useful for analytics.**

> **Concept demo · synthetic data only · simulated on-prem.**
> This is not an official Ooredoo product, an approved architecture, or a privacy / compliance / residency guarantee. Branding is concept artwork pending approval. Never load real customer data into it.

![Home — build vs. reference](design/screenshots/00-reference-vs-build-home.jpg)

More captures of every screen are in [`design/screenshots/`](design/screenshots/).

---

## 1. Run it

Prerequisites: **Node 20+** (built on 22) and **Python 3.11+** (built on 3.13).

```bash
npm install
```

```bash
pip install -r backend/requirements.txt
```

```bash
npm run dev:all
```

Open <http://localhost:3000>. The engine runs on <http://localhost:8000> (`/api/health`, interactive docs at `/docs`).

On first start the engine seeds the synthetic source database (52,500 rows), writes the sample spreadsheet and generates two local demo keys under `backend/data/` (git-ignored). Nothing else needs configuring — the default is offline **local rules mode**.

| Command | What it does |
|---|---|
| `npm run dev:all` | Engine (8000) + web app (3000) together |
| `npm run backend` / `npm run dev` | Start each side separately |
| `npm run seed` / `npm run seed:fixture` | Re-seed the full 52,500-row source / a 525-row fast fixture (deterministic) |
| `npm run sample` | Regenerate the synthetic sample spreadsheet |
| `npm run test:backend` | 52 engine tests (pytest, isolated temp data) |
| `npm run test:e2e` | 5 browser tests driving the real UI against the real engine (needs `dev:all` running) |
| `npm run smoke` | API-level run of both demo scenarios over HTTP + SSE (needs the engine running) |
| `npm run build` | Production build of the web app |

Configuration is optional and documented in [`.env.example`](.env.example). **Reset** the demo any time from *Settings → Reset demo* (or `POST /api/demo/reset`); it wipes runs, uploads, staging, exports and the protected database and re-seeds with the same fixed seed.

---

## 2. The demo in 15 minutes

**One click:** *Home → Watch Demo* creates a real run on the seeded database and turns on the **guide bar**, which names the next step at each stage. It never approves or publishes for you.

| Time | Screen | Show |
|---|---|---|
| 0–1 | Landing → Home | "Your data, protected." State the synthetic / simulated-on-prem caveat (always visible in the top bar). |
| 1–3 | Data Sources, Data Explorer | Seeded SQLite source, five tables, churn objective, destination. Relationships on `subscriber_id`. |
| 3–5 | Pipeline → Discovery | Start the scan and watch real progress. Open **Hidden in free text** — an e-mail or ID found inside `support_tickets.notes`. |
| 5–7 | Policy Review | Read the rationale, override `mobile_number` to *Hash* (rationale required), open `full_name` and press **Attempt anyway** on a blocked action to see the engine reject it. Accept flagged items, approve the exact version. |
| 7–10 | Transformation Studio | Side-by-side original vs. protected: `[REDACTED]`, `psn:v1:…` pseudonyms, `enc:v1:…` envelopes. Read the validation evidence. |
| 10–11 | Deployment | Publish explicitly; preview the protected table; audit trail. |
| 11–14 | Data Sources → Upload | *Try sample spreadsheet*, upload it (generic headers `reference, notes, amount_qar, category`), run the same pipeline, download the protected workbook. |
| 14–15 | Protected Analytics | Churn insight joined on pseudonyms. "More possibilities. Less exposure." |

Optional: *Settings → Validation fault injection* adds a checkbox in Transformation Studio that deliberately leaves three raw values in staging, so you can show the validation gate **blocking** a publish (see `design/screenshots/13-validation-gate-blocked.jpg`).

---

## 3. What is real, simulated, or not built

| Area | Status |
|---|---|
| Seeded SQLite source; XLSX/CSV upload parsed into the **same** adapter and pipeline | **Real** |
| Detection (patterns, Luhn checksums, dictionary, context), span-level findings in free text, masked evidence | **Real** |
| Deterministic hard policy, versioned edits, review + approval bound to version, snapshot and destination | **Real** |
| AES-256-GCM encryption, keyed HMAC-SHA256 pseudonyms, redaction; staging and quarantine | **Real** |
| Validation gate (15 checks incl. crypto re-verification, join integrity and a full residual rescan) | **Real** |
| Transactional publish to a separate `protected_demo.sqlite`; formula-safe XLSX / CSV export | **Real** |
| Progress, activity feed and every KPI (persisted engine events over SSE, query-derived stats) | **Real** |
| Append-only audit log (metadata only) | **Real** — local SQLite, not tamper-evident |
| Protected churn analytics | **Real**, descriptive only — no model is trained |
| On-premises boundary, telecom production data, production deployment | **Simulated** |
| Privacy Assistant | **Rules mode**: deterministic answers grounded in run state |
| Gemini recommendations | Written and opt-in, **never verified against a live endpoint** (no key here). Output validation and fallback are tested with a fake provider. |
| BigQuery destination | **Not implemented** — shown as *Not configured*; creating a run with it is refused (422) |
| Gemma / local NER, churn prediction model, SSO / RBAC, Arabic / RTL | **Not implemented** |

---

## 4. How it works

```
src/                    Next.js 16 + React 19 + TypeScript (custom CSS, no UI kit)
  app/                  /  landing · (app)/home, sources, pipeline, explorer, review,
                        transform, deployment, analytics, audit, settings
  components/           shell, pipeline diagram, charts (hand-written SVG), UI primitives
  lib/types.ts          the API contract — single source of truth for both sides
backend/app/            FastAPI engine
  sources/              SQLite adapter + hardened upload ingest
  detectors/            typed detectors, overlap resolution
  policies.py           hard policy table · recommendations/ (rules + optional Gemini)
  transforms/           crypto.py (AES-GCM, HMAC), transformation engine
  validation.py         the gate · destinations.py · runs.py (state machine)
backend/tests/          pytest suite
e2e/                    Playwright suite
design/                 supplied references, asset map, screenshots of this build
public/assets/ooredoo/  supplied artwork (+ hd/ derivatives, see §7)
```

**State machine (enforced by the engine, not by disabled buttons).**
`SOURCE_READY → SCANNING → SCANNED → POLICY_PROPOSED → AWAITING_APPROVAL → APPROVED → TRANSFORMING → VALIDATING → READY_TO_PUBLISH → PUBLISHING → PUBLISHED`, plus `REJECTED`, `VALIDATION_FAILED`, `FAILED`, `CANCELLED` with retry paths. A run fixes a SHA-256 snapshot of its source. Editing the policy bumps the version and invalidates the approval; transform re-checks the approval binding and re-hashes the source.

**Detection.** Deterministic detectors inspect actual values: e-mail, phone formats, card numbers (Luhn), IPv4, dates of birth (context), names (synthetic dictionary + heuristics), street-style addresses, and custom demo infoTypes for subscriber ID, payment reference, Qatar-ID-shaped numbers, IMEI (Luhn) and IMSI. Column names only ever produce *hints*. Custom types are demo definitions — they recognise formats and do **not** validate real identifiers.

**Policy.** One rule per (table, column, infoType). Retaining a sensitive value is prohibited; names, cards, national IDs and dates of birth can only be redacted; the subscriber key is hashed with one keyed domain in every table (inconsistent choices block approval); e-mail may be encrypted only when the run explicitly authorises the recovery scenario. Overrides of sensitive rules require a written rationale.

**Protection.**
- *Encrypt* — AES-256-GCM (`cryptography`), fresh 96-bit random nonce per value, authenticated context, envelope `enc:v1:<key-id>:<base64url>`.
- *Hash* — HMAC-SHA256 with a separate key, per-infoType domain and normalisation, `psn:v1:<domain>:<64 hex>`. Stable within a join domain; not reversible; still personal data.
- *Redact* — `[REDACTED]` for values and for spans inside text (NULL for non-text columns).
- Keys come from the environment or a generated local demo file; they never appear in a response, event, audit row, export or the browser. There is no decrypt endpoint — round-trips are verified inside the validation process.

**Uploads.** `.xlsx` / `.csv` only, ≤ 10 MB, ≤ 100,000 rows, ≤ 200 columns. Content is sniffed (not the filename), macros / external links / zip bombs are rejected, formulas are never evaluated, and the temp file is always deleted. A synthetic-only attestation is required.

---

## 5. Tests and what was verified

| Suite | Result | Covers |
|---|---|---|
| `npm run test:backend` | **52 passed** | Seed counts (52,500) and FK validity, detectors incl. spans and false-positive guards, upload acceptance / rejection, state-machine bypass attempts, stale approvals, policy violations, AES-GCM round-trip / uniqueness / tamper, HMAC stability and join preservation, redaction, type preservation, fault-injected validation failure, transactional + idempotent publish, formula-safe export, event ordering, no key material or raw values in events / audit / errors, invalid provider output cannot override policy, cancel, reset |
| `npm run test:e2e` | **5 passed** | Landing + shell; direct API calls cannot skip the human gate; full seeded flow through the UI (blocked action, override with rationale, approval invalidated by a later edit, transform, publish, idempotent re-publish, analytics, reload restores state); novel spreadsheet upload → protected download; unsafe upload rejected |

Measured on the full seed (4 vCPU container): scan ≈ 5–6 s for 52,500 records → **137,815 findings, 13 infoTypes, 18 of 42 fields**; plan = 52 rules (27 sensitive); transform ≈ 5–6 s; validation ≈ 7 s, **15 / 15 checks**; publish ≈ 0.1 s.

Independently checked after a full run: 306,242 protected text cells contained **zero** raw names, e-mails, phones or subscriber IDs from the source; cross-table joins returned identical row counts on pseudonyms; the source database was unchanged; events and audit rows contained no key material or raw values.

---

## 6. Visual fidelity

Screens were rendered in Chromium at 1440, 1536 and 1920 px wide and compared against `design/01-home-reference.png` and `design/02-product-storyboard.png`. The composition, palette, glass surfaces, artwork placement, pipeline nodes and typography follow the references. Known, deliberate differences:

- **Density.** Type follows the brief's sizes (no tiny text), so at 1536×1024 the home screen's third row sits below the fold; the reference squeezes everything into one viewport.
- **Numbers are real.** The reference's `8,742 (16.6%)` and `100%` are illustrative. Here every record carries a subscriber ID, so *records with findings* is 100%; the more telling figure — 22.9% of records hold a high- or critical-severity identifier — is shown beside the donut. The donut's centre is total findings, not a percentage.
- **Corrected content.** "Gemini Crisis Assistant" is "Privacy Assistant" (rules mode) and only becomes "Gemini Privacy Assistant" when a model call has actually succeeded. No personal name is shown; the reviewer is "Demo Analyst". Certainty is a label (deterministic / validated / contextual / heuristic), never a fabricated percentage. The storyboard's sample rows that kept names un-redacted are not reproduced.
- **Added.** A persistent demo notice, a Protected Analytics nav item, a guide bar, and a summary strip above the Policy Review table when the assistant is docked below ~1750 px.
- **Narrow widths.** Below 1320 px the assistant becomes a drawer; below 1080 px the navigation collapses to icons. Phone layouts were not a target.

---

## 7. Artwork

The seven supplied crops in `public/assets/ooredoo/` are untouched. They are concept-resolution (the skyline is 580×166), so `public/assets/ooredoo/hd/` holds 4× derivatives of the **same** images produced with the open Real-ESRGAN x4plus model (`scripts/upscale_artwork.py`), plus `ooredoo-logo-concept-alpha.png`, the supplied wordmark with its dark background keyed out. No new artwork was generated. Ribbons, particles and glows around the art are vector / canvas effects. All Ooredoo branding remains unverified concept artwork — replace it with approved assets before any external use.

---

## 8. Limits and security assumptions

- Detectors are pattern, checksum, dictionary and context rules. They miss unusual formats, other languages and unseen name spellings. "No unprotected findings detected by the configured detectors" is **not** proof that no personal data remains.
- Protected ≠ anonymous. Pseudonyms stay linkable; retained fields (region, plan, spend, dates) can re-identify people in combination.
- Local reviewer identity only — no SSO, RBAC or separation of duties. The audit log is append-only by convention.
- Demo keys live in a local file; production key management, rotation and escrow are out of scope.
- SQLite files on local disk. On ephemeral hosting (e.g. Cloud Run) state is lost on restart and multi-instance use is unsupported — treat it as a disposable single-instance demo.
- The explorer's row search matches raw synthetic values server-side; the engine is started with `--no-access-log` so queries are not logged.
- The run ID and the guide on/off flag are the only things kept in browser storage.
- Sampling mode (Settings) reports its coverage and never claims a complete inspection; uploads are always scanned in full.
