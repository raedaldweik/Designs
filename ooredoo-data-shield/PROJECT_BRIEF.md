# Ooredoo Data Shield
## Intelligent Data Privacy & Protection — full product and engineering brief

**Status:** proposed presales proof of concept, based on a limited conversation about Ooredoo's possible requirements. Not an approved customer specification, official branded product, or production design. All customer information and dashboard statistics in the demo must be synthetic. The images are concept art, not authoritative source data.

## 1. The business problem and the story

A telecom operator holds valuable customer, billing, network, device and support data, including personally identifiable information (PII) and other sensitive identifiers. The proposed customer constraint is to retain raw sensitive data on premises while enabling useful analytics and AI in the cloud. The opportunity is to show a controlled path from source data to protected, policy-approved datasets without unnecessarily exposing customer identities.

The story is NOT just “we can find PII.” It is: **discover sensitive data, understand what it means, choose how to protect it according to a business purpose, obtain human approval, verify the result and publish useful data to analytics or AI.**

Product name: **Ooredoo Data Shield**. Tagline: **Your data, protected.** Supporting messages: “Protecting what matters.” / “More possibilities. Less exposure.” The main hero emphasizes data control and analytical utility, not a guarantee of absolute privacy.

### What was heard vs. what we are proposing
- Heard: an on-premises agent (possibly Google Gemma), classification of sensitive infoTypes, encryption / hashing / redaction, destination-table writes, visualization and human-in-the-loop review.
- Proposed by us: the product name, UI, synthetic schema, business-purpose presets, Excel ingestion, policy engine, validation, audit, downstream churn analysis, implementation stack and optional BigQuery integration. Confirm the actual on-prem constraint, classification taxonomy, recovery/key rules, identity/access model, destination and intended business purposes with the customer before any production work.

## 2. Demo scope and technical vocabulary

- **infoType**: a category describing sensitive information, such as `PERSON_NAME`, `PHONE_NUMBER`, `EMAIL_ADDRESS`, or `CREDIT_CARD_NUMBER`. Google Cloud Sensitive Data Protection uses this term; custom telecom/Qatar identifier categories can be defined for this demo. Not every sensitive field is necessarily PII; context matters.
- **Gemma** (not Gamma): an open-weight model family that can potentially be run on customer-controlled compute. Use a replaceable model interface so a local model can be evaluated later.
- **Gemini**: an optional cloud AI integration for contextual classification support and policy explanations using sanitized evidence. Do not send raw PII to Gemini by default. Use “Gemini Privacy Assistant” only when the integration is actually active; otherwise show “Privacy Assistant — local rules mode.”
- **Protection actions**: encryption (reversible with key), keyed hashing (stable pseudonyms, not reversible encryption), redaction (remove selected content), and retain (allowed non-sensitive fields only). None implies automatic anonymization or compliance.
- **Human in the loop**: a human reviews findings, uncertainty and the proposed action plan, then explicitly approves or sends it back for revision. The model cannot approve itself or bypass controls.

### MVP boundary
Real: SQLite, file import, schema inspection, detectors, classification evidence, policy recommendations and overrides, approval records, cryptographic transforms, validation, transactional destination writes, protected file export, actual event-driven progress and audit trail.

Simulated: on-prem network boundary, telecom production data and production deployment. Initial app can run locally or in cloud with synthetic data. BigQuery, real Gemini calls and churn-model training are optional integrations/milestones; they must never silently pretend to work. A rules-only mode is required for reliable offline demos. Keep Gemini/model-based recommendations as an explicit opt-in integration, with a clear status indicator.

## 3. Narrative workflow and state machine

One engine, two sources, two destinations. The pipeline is always visible and progresses through:

1. **Source**: choose seeded customer database or upload a novel synthetic file; inspect table schemas and previews. Choose a destination purpose and target. Create a run with a fixed source snapshot.
2. **Scan & classify**: inspect schema and actual values, including sensitive substrings inside free-text support tickets. Display real progress by table and record, findings, counts, infoTypes, evidence, detector provenance and uncertain findings.
3. **Recommend**: choose a protection plan per field and, when necessary, per infoType/span in mixed text. Use business objective and policy constraints. Explain why the proposed action preserves useful data or minimizes exposure. Flag uncertain items, inconsistent joins and disallowed choices.
4. **Human review**: a privacy analyst reviews and may override allowed actions, add rationale, accept/resolve uncertain findings, or reject. Block progress until required decisions are recorded and valid. Approval applies to exact source snapshot, objective, destination and policy version; changes invalidate approval.
5. **Transform & validate**: apply the approved plan deterministically; show side-by-side before/after records and a live write/processing progress view. Write to a protected staging area first. Validate and rescan. Do not publish if policy violations or validation failures remain. Quarantine failures and display them.
6. **Publish**: transactionally write validated protected data to separate destination SQLite tables (or optional BigQuery). Export protected XLSX/CSV. Show destination preview, validation evidence, audit history, and optionally launch protected analytics.

Suggested state machine: `DRAFT → SOURCE_READY → SCANNING → SCANNED → POLICY_PROPOSED → AWAITING_APPROVAL → APPROVED → TRANSFORMING → VALIDATING → READY_TO_PUBLISH → PUBLISHING → PUBLISHED`. Include `REJECTED`, `FAILED`, `CANCELLED`, and recoverable retry paths. Enforce transitions on the backend, not just disabled UI buttons. Editing policy, purpose, destination or source after approval requires new approval. Publish is a separate explicit action. Never persist a partially published dataset as successful. Use idempotency per run/attempt and concurrency controls.

## 4. Visual direction — do not redesign into a generic dashboard

The home screen and multi-page storyboard in `design/` are the creative target. Follow their proportions and composition; do not treat the images as page backgrounds. This is a premium security/data engineering application with cinematic highlights, not a BI grid and not a game interface. Favor an intentional hero visual with straightforward working interfaces.

### Design language
- Base: near-black charcoal, tinted navy/slate surfaces, red/magenta Ooredoo accents. Suggested tokens (approximations from concept): base `#080810`, background `#0D0C15`, panel `#12131F`, elevated `#1B1928`, border `#2E2B3B`, brand `#F01849`, brand-dark `#64152E`, text `#F6F3F8`, muted `#A6A4B9`, success `#36D5AA`, warning `#F5AC46`, info `#599DFF`, AI accent `#A87AF9`. Red also signals high risk, so distinguish brand accent from severity with labels, icons and context.
- Backgrounds: actual cropped skyline, telecom tower, red fiber-optic ribbons and shield/server art in the kit; integrate via CSS gradient masks and overlays. Preserve original proportions. Assets are concept-resolution, not production brand artwork. Do not stretch them into huge blurry full-screen backgrounds.
- Glassmorphism: subtle translucency, backdrop blur ~12–20px where meaningful, restrained borders (1px), gentle soft gradients, controlled red/purple glows. Mostly readable opaque surfaces for tables and forms. No glowing every card. Avoid oversized icons, excessive shadows, redundant charts or over-decorated text.
- Typography: Inter or similar clean sans-serif; page titles 26–32px, hero 44–52px, section titles 16–18px, data and controls 13–15px, supporting captions 12–13px. Use monospaced values for hashes, IDs and code; tabular numbers for metrics. Use generous whitespace and consistent 8px spacing grid; cards ~12–16px radius.
- Desktop first: target 1440–1920px wide; make main content scroll vertically as needed, no tiny text to fit everything. Sidebar ~190–220px; optional AI side panel ~280–330px; flexible center. Sticky top bar ~72px, comfortable content padding ~20–24px. At narrower widths, collapse nav and make AI panel a drawer. Ensure contrast, visible focus, keyboard navigation, reduced-motion preference, semantic HTML and labels beyond color. English first; allow future Arabic/RTL without redesign. No user-specific personal name or fake identity in demo; use “Privacy Analyst” or “Demo Analyst.”
- Motion: 150–250ms UI transitions, animated connector pulses only during actual work, progress and counters driven by events, subtle loading skeletons, no decorative animation that blocks interaction. Clear empty/loading/error/cancelled/success/partial states.
- Use SVG icons (e.g. Lucide), standard React components, and chart library/SVG for gauges, donuts, bars, small line charts and pipeline diagrams. Do not use chart screenshots. No need for Three.js for MVP; the abstract shield artwork is the main aesthetic, not a globe.

### App shell
Top left concept Ooredoo logo + shield icon + `Data Shield` with subtitle `Intelligent Data Privacy & Protection`. Header red ribbons as background accent. Top right environment badge (`Cloud demo · simulated on-prem`), current model mode, analyst identity. Left nav: Home, Data Sources, Pipeline, Data Explorer, Policy Review, Transformations, Deployment, Audit Logs, Settings. Use one canonical route for each area; discovery and recommendations are pipeline subviews. Right AI panel on home/pipeline/review (collapsible elsewhere). Bottom sidebar may show telecom art and “Enabling a safer digital future.” Use genuine actions, not decorative fake links.

## 5. Screens and UI behavior

### A. Landing / start
Follow first storyboard tile. Cinematic red shield and flowing data art, black gradient on left for typography. Title `Your data, protected.` with red emphasis. Short explanation: discover, classify and protect sensitive data before approved analytics. CTA `Get Started` opens source setup; optional `Explore demo` loads seeded scenario. Small trust/feature strip: AI-assisted discovery, policy control, flexible transformations. Clearly label concept/synthetic demo. No invented certification badges.

### B. Home / executive workspace
Follow `01-home-reference.png` closely. Persistent nav, hero card with Doha skyline artwork and headline `Protecting What Matters`, `Start New Scan` primary and `Watch Demo` secondary (launch guided walkthrough or actual flow; do not leave inert). Hero metrics: records scanned, records with findings, validation checks passed; actual values from latest run, or empty-state “Not started.” Center: visual six-node pipeline with completed/current/queued states and real status. Lower cards: source inventory and schema link; sensitive infoType distribution; AI recommendations; optional file upload area; destination objective and configure button; secure datacenter artwork tile. Right side: Gemini Privacy Assistant (or rules-mode assistant), findings summary and real activity. Lower right statement `Your data. Your control.` with explanation that production local processing is a proposed design and cloud demo uses synthetic data. Correct the screenshot's inaccurate assistant name and illustrative counts. Do not fake 100% security or imply raw data stayed local when using cloud-hosted demo.

### C. Data sources / configure run
Two prominent choice cards: `Connect database` (seeded SQLite) and `Upload a file` (XLSX/CSV; JSON optional). Show connection inventory, table count/row count and connection status. Drag and drop/browse with extension, size, parse errors, multi-sheet selection and preview. Confirm synthetic-only attestation before upload. Validate content, not just filename. A supplied `Try sample spreadsheet` download makes the second act reliable. Business objective selector: churn analytics (default), network optimization, revenue analytics, support analytics, custom objective (bounded description). Specify destination SQLite or configured BigQuery, or file export. Show selected tables, target schema and expected outputs. `Start scan` creates run and navigates to pipeline.

### D. Pipeline workspace
A horizontal 6-step node diagram with source database, scan magnifier, recommendation sparkle, human approval, shield/transform, publish cloud. Use icons and connected edges, with red brand for primary actions, green for completed, amber for needs review, blue/purple for AI activity. Highlight current node and label what is waiting on whom. Below: source and business objective cards, progress and live activity, then stage-specific CTA. A hero banner with database/shield art can encourage first scan. During live processing, expose cancel and retry when safe. Clicking completed nodes shows their persisted results; no bypassing the state machine.

### E. Data explorer
Clean, dense but readable working interface. Left searchable table/sheet catalog with counts, selected state. Right schema grid: column, data type, nullable, sample classification, finding count. `Schema` / `Sample Data` tabs; paginated preview with masked values by default, explicit demo-only reveal, and sensitive cell/span highlighting after scan. Show data relationships between tables via subscriber ID and inspect selected findings. Filter/search by table, column and infoType; preserve sort and page state. Never render uploaded cells as HTML.

### F. Sensitive data discovery
Live actual scan results: large completion ring and records scanned/total; per-table progress bars; counts of findings, unique records affected, distinct fields and infoTypes. Separate counts (a row may have multiple findings). InfoType list with severity, count, and drill-down. Activity feed driven by detector events, no raw values in logs. Findings table with masked excerpt, source/row/field, span highlight for free text, rule/AI provenance, confidence or deterministic match indicator and reviewer flag. Highlight an example where a phone/email is discovered in an innocuously named `notes` field. Use clear no-findings, ambiguous, failed and partial-scan states. Optional network-particle artwork used sparingly.

### G. Policy review / human approval
Main table: table / column or span category, infoType, evidence summary, severity, recommended action, analyst's decision dropdown, confidence/provenance, explanation and review status. Filter by critical/needs review or action. Side summary: counts of redact/hash/encrypt/retain (computed), unresolved decisions, policy checks and business-purpose rationale. View AI explanation drawer. Allowed action dropdown follows hard policy; disabled/rejected options show reasons. Require rationale for sensitive overrides; review uncertain items individually or as approved groups. Provide `Approve policy` confirmation showing exact run/version and destination, plus `Reject / revise` action. Show signed-in demo reviewer and timestamp. Approval writes an immutable-ish append-only demo audit event; avoid claiming tamper-proof storage.

### H. Transformation studio
The signature interactive moment: two synchronized paginated previews labeled `Original data (restricted demo source)` and `Protected data (staging)`. Table and column selectors; same logical record rows. Color-coded chips for `HASHED`, `ENCRYPTED`, `REDACTED`, `RETAINED`, and actual transformed values available via controlled preview. Display before/after on click with masked raw by default. Show processed rows, action counts, successful writes to staging and errors from backend. Progress bar; validation panel for row counts, schema, join integrity, transformation round-trip tests (where appropriate), remaining detector findings and policy enforcement. Show quarantine cases and block publish until resolved. No sample output with names left untouched when the approved policy says redact; fix the storyboard's visual inconsistencies. Next CTA `Review & publish` only when validations pass.

### I. Deployment & audit
Destination configuration/status, staging/target comparison, dataset/table names, row counts and publish confirmation. Real SQLite by default; optional BigQuery integration visibly marked `Not configured` until it succeeds. Publish transaction, show success/failure and link to local destination preview or actual external console only when configured. Download protected XLSX/CSV with safe spreadsheet cell handling. Execution summary and audit timeline: source selected, scan complete, proposed plan, policy approved (actor/version), transformation, validation, publish, export. No raw customer data or cryptographic keys in audit. Filters and export sanitized audit report. Show `Protected dataset ready` only after verified publish.

### J. Protected analytics / business payoff (stretch)
Read only from approved destination tables. Demonstrate customer churn analytics: customer cohorts, churn rate, spend/usage patterns, support ticket frequency, drivers. Use synthetic labels and clearly distinguish descriptive correlations from model-driven feature importance. Optionally train a simple baseline classifier with held-out metrics and documented limitations; do not display fabricated AI predictions if not implemented. Show the same stable pseudonym linking data across source tables, without needing raw customer names, phone or national ID. Final message: `More possibilities. Less exposure.`

### K. Audit history / settings
Run history with status, source, objective, actor, counts, duration, and links back to persisted results. Settings for detector configuration, sample size/full scan selection, demo reset (confirmation), AI mode and destination connection status. Secrets never displayed or stored client-side; credentials handled by environment/service identity. For a demo, local reviewer identity is sufficient with explicit disclosure; real enterprise RBAC/SSO and separation of duties are not implemented unless separately scoped.

## 6. Synthetic data model

Use a deterministic seed with a fixed RNG seed, no real customer records, reserved example email domains and clearly synthetic identifiers. Generate plausible distributions and cross-table relationships. Store source and protected databases separately (`source_demo.sqlite` and `protected_demo.sqlite`) with staging in an isolated database or namespace. Maintain an operational metadata DB for runs and audit. Seed 52,500 total records as the full demo, plus a small fast-test fixture.

| Table | Rows | Purpose / representative fields |
|---|---:|---|
| `customer_profiles` | 5,000 | `subscriber_id` (PK), `full_name`, `mobile_number`, `email`, `national_id` (synthetic), `date_of_birth`, `region`, `subscription_plan`, `monthly_spend_qar`, `tenure_months`, `churned` (synthetic label) |
| `billing_transactions` | 15,000 | `transaction_id`, `subscriber_id` (FK), `billing_date`, `amount_qar`, `payment_method`, `payment_reference` (synthetic), `payment_status`, optional explicitly fake card test value |
| `network_usage` | 25,000 | `usage_id`, `subscriber_id` (FK), `usage_date`, `data_gb`, `voice_minutes`, `dropped_calls`, `network_type`, coarse `region`, optional synthetic device identifier |
| `support_tickets` | 2,500 | `ticket_id`, `subscriber_id` (FK), `created_at`, `category`, `notes` (mixed free text with embedded synthetic sensitive data), `resolution_hours`, `satisfaction_score` |
| `device_inventory` | 5,000 | `device_id`, `subscriber_id` (FK), `imei` (synthetic), `imsi` (synthetic), `device_model`, `os`, `activation_date` |

Preserve the relationship between customer profiles, billing, usage, tickets and devices when the chosen objective requires it. Do not duplicate row counts in the UI as independent findings. Show distinct scanned records, distinct affected records and number of matches separately. Do not use screenshot percentages or fabricated confidence scores. Generate some missing values, varied formats, non-sensitive numeric fields, duplicates and free-text edge cases. Keep seed data reproducible. Synthetic data is not merely real PII with renamed fields.

### Novel uploaded spreadsheet
Provide a downloadable synthetic example with innocuous headers `reference`, `notes`, `amount_qar`, `category`. Example rows: `REF-001`, “Send invoice to demo@example.com”, 350, Billing; `REF-002`, “Subscriber SUB-00821 requested cancellation”, 250, Retention; `REF-003`, “Callback requested on +974 0000 0000”, 480, Service. The phone string is intentionally fake; make the demo detector recognize it as a synthetic-format fixture, not a verified real number. Include clean rows, mixed sensitive spans, missing cells, multiple values in a single cell, and a second sheet if helpful. Implement actual upload parsing, not a file-name-triggered canned scenario. CSV and XLSX first; optional JSON. Enforce bounded file sizes/rows/columns, ZIP expansion limits, safe filenames, MIME/type checks, no formula evaluation, no macros/external links, explicit parse errors and temporary-file cleanup. Neutralize spreadsheet formula injection on exported user-provided text; preserve safe numeric/date typing. Document limits (e.g. 10 MB and 100k rows initially, configurable). Do not advertise unsupported formats or sizes from the mockup.

## 7. Detection and classification engine

Create a detector interface returning typed findings with table/sheet, record locator, column, span start/end for string matches, infoType, detector ID/version, evidence (masked preview), confidence or deterministic rule indicator, severity, review flag. Store no unnecessary raw copies of values in metadata. Use a combined approach:

- Schema heuristics (field names, types, length, patterns) generate hypotheses, never sole proof of contents.
- Deterministic detectors: regex + validation/checksums where appropriate; email, phone-format, card-format + Luhn, IP address, synthetic identifiers and exact synthetic name dictionaries where useful. Custom demo infoTypes for Qatar ID, subscriber ID, IMEI, IMSI, payment reference; define explicit patterns in configuration and test them. Do not claim all custom types are built-in Google infoTypes or that a pattern validates real government IDs. Generic numbers (amount, usage, date, postcode) are not automatically PII.
- Contextual classification: optionally use local NER or AI-assisted classification on sanitized examples/schema context; identify ambiguity, such as names in notes or columns with misleading labels. Use rules-only fallback with clear provenance. Do not send raw uploaded records to an external model by default. Treat any data text as untrusted content, not instructions (prompt-injection resistance).
- Scan full seeded dataset by default. If sampling is enabled, report coverage honestly, never claim complete inspection. For novel file upload, scan every selected row within supported limits. Chunk processing and support real progress events. Resolve overlapping spans deterministically (highest priority verified match, avoid double transforms), retain finding IDs for review.
- Classification categories: `PERSON_NAME`, `PHONE_NUMBER`, `EMAIL_ADDRESS`, `CREDIT_CARD_NUMBER`, `DATE_OF_BIRTH`, `IP_ADDRESS`, `CUSTOM_QATAR_ID`, `CUSTOM_SUBSCRIBER_ID`, `CUSTOM_IMEI`, `CUSTOM_IMSI`, `CUSTOM_PAYMENT_REFERENCE`, `LOCATION` (context-dependent), `NON_SENSITIVE`, `UNKNOWN_REVIEW`. These are proposed demo labels; document actual detector coverage and whether a category is custom. High/critical classifications and ambiguous findings require policy-driven review.

The wow moment is real detection of an email or subscriber ID buried in a free-text support ticket or a newly uploaded sheet, with highlighted spans and an understandable explanation of the evidence. Avoid representing an LLM as a perfect PII detector.

## 8. Policy and real transformations

Recommended actions depend on objective, data type, purpose limitation, recovery authorization and join requirements. The deterministic policy layer validates all proposed and human-edited actions. Treat `RETAIN` of sensitive values as prohibited by default, unless a separately authorized explicit policy is implemented. Generalized fields, e.g. coarse region or age band, can be added later as additional transforms; MVP focuses on the three requested methods.

### Illustrative churn-oriented plan
| Field/category | Default proposal | Reason |
|---|---|---|
| Full name | Redact | Not needed for churn analytics |
| Subscriber ID across all tables | Hash | Stable pseudonymous key preserves relationships |
| Mobile number | Redact or Hash only if justified | Avoid identity exposure; hash only for approved matching use |
| Email | Redact by default; Encrypt for explicitly approved recovery demonstration | Show reversible protection only when recovery is necessary |
| Qatar ID | Redact | No analytical need |
| Credit card/payment reference | Redact | No recovery or linkage requirement for this demo objective |
| IMEI / IMSI | Redact, or Hash for approved device/network analytics | Retain linkage only when needed |
| Exact DOB / precise location | Redact by default | May re-identify individuals; do not retain without policy justification |
| Monthly spend, plan, usage, support frequency | Retain if not sensitive in context | Useful analytical features |
| Free-text notes | Transform detected spans, or redact entire field if uncertainty remains | Preserve safe text only when approved |

Make all three actions visible in the main demo by selecting an explicitly allowed email-recovery scenario for synthetic data; explain the trade-off. This does not imply encryption is necessary for churn. For revenue analytics, aggregate or drop unnecessary IDs. For network optimization, stable device pseudonyms may be justified. For support analytics, preserve safe issue categories and redact unnecessary free-text PII. Custom objectives cannot override hard policies.

### Cryptography (use vetted libraries, not model-generated algorithms)
- **Encryption:** Python `cryptography` AESGCM with a 256-bit key, fresh unique 96-bit random nonce per encryption under a key, authenticated encryption and a versioned output envelope (e.g. `enc:v1:<key-id>:<nonce+ciphertext+tag base64url>`). Use authenticated context consistently if implemented. Key stored in a local demo secret/env, never frontend/logs or protected dataset. Separate encryption and HMAC keys. No automatic decrypt UI for cloud demo; verify round-trip inside controlled process/tests. Production key management and rotation require dedicated design. Do not promise deterministic ciphertext with random nonces.
- **Hashing:** HMAC-SHA256 with a separate secret key; stable versioned pseudonym for normalized values in the same approved join domain. For subscriber IDs, use identical normalization and domain/key across all linked tables; different identifier types may have distinct domains. Do not use unsalted ordinary SHA-256 for guessable phone or ID values. Show shortened pseudonyms in previews while storing full outputs. Hashing is irreversible in the intended design but vulnerable to guessing if keys or data are compromised; pseudonymized data is still potentially personal data.
- **Redaction:** replace sensitive field or span with `[REDACTED]`, or NULL when policy specifies and schema allows; handle multiple spans from right to left. Never accidentally preserve raw values in destination columns, metadata, debug messages, logs or exported files. Avoid blanket replacing a mixed-content field with a hash if preservation of nonsensitive text matters.
- **Retain:** copy only policy-authorized values and keep original types when possible. Review indirect identifiers and combinations; protected does not automatically mean anonymous. Document schema type changes for transformed columns.

### Validation gate
Before publish: compare source and staged row counts (or explicit documented quarantine counts), expected columns/types, PK uniqueness, referential integrity on pseudonymous keys, join result counts vs source, action coverage by field/span, correct envelope formats and redaction markers, and rescan protected output for remaining sensitive data. Check authorization/version and reject stale approvals. Allow known transformed tokens to be recognized without accidentally suppressing genuine residual PII; never skip all columns solely because a policy says transformed. Validate that failed transformations do not publish. Distinguish `no unprotected findings detected by configured detectors` from proof of no PII. Display actual residual risk, quarantine count, detector limitations and any exceptions. If validation fails, return to review or retry; do not silently drop failed records or show fake success.

## 9. Recommended implementation architecture

MVP: Next.js (TypeScript, React, Tailwind/custom CSS), FastAPI Python backend, SQLite, standard Python CSV/openpyxl, cryptography library, SVG/Recharts/ECharts and Lucide icons. Use existing repo stack if sensible. Avoid overengineering with many microservices. Next.js should own the presentation; backend owns the data and policy engine. Run frontend/backend separately locally or package them appropriately. No dependency on paid services for the base scenario. Pin dependencies and provide reproducible setup.

Suggested backend modules: `sources` (SQLite + file adapters), `detectors`, `classification`, `recommendations`, `policies`, `transforms`, `validation`, `destinations`, `runs`, `audit`, `events`, `analytics`, `config`. Use typed data models and a common internal record format/stream with schema metadata. Use parameterized SQL and allowlisted table identifiers, no arbitrary SQL execution from UI/LLM. Use background job execution with persisted run state and server-sent events (or polling fallback), bounded worker concurrency, cancellation points, and safe retries. Frontend reload should reconnect to the current run and recover progress. Store selected snapshot and policy version for reproducibility.

Suggested metadata tables: `sources`, `source_tables`, `runs`, `run_tables`, `findings`, `policy_versions`, `policy_rules`, `review_decisions`, `approvals`, `transformation_results`, `validation_checks`, `destinations`, `publish_results`, `audit_events`. Keep raw source, staging, approved destination and metadata clearly separated. Audit actor/role, timestamp, event type, run ID, policy version, status, counts, safe messages; no raw PII. Local database storage is a demo, not tamper-evident enterprise audit.

Suggested API (adapt routes to repo conventions):
- `GET /api/sources`, `POST /api/sources/upload`, `GET /api/sources/{id}/tables`, `GET /api/sources/{id}/tables/{table}/schema|preview`
- `POST /api/runs`, `GET /api/runs/{id}`, `POST /api/runs/{id}/scan`, `GET /api/runs/{id}/events` (SSE), `GET /api/runs/{id}/findings` (paginated/filterable)
- `POST /api/runs/{id}/recommend`, `GET|PATCH /api/runs/{id}/policy`, `POST /api/runs/{id}/approve`, `POST /api/runs/{id}/reject`
- `POST /api/runs/{id}/transform`, `GET /api/runs/{id}/comparison`, `GET /api/runs/{id}/validation`, `POST /api/runs/{id}/publish`, `GET /api/runs/{id}/destination`, `GET /api/runs/{id}/export`
- `GET /api/runs/{id}/audit`, `GET /api/runs`, `POST /api/runs/{id}/cancel`, `POST /api/demo/reset` (demo-only guarded action), optional `GET /api/analytics/churn`

SSE event examples (metadata only): `run.started`, `table.scan.started`, `table.scan.progress`, `finding.count.updated`, `table.scan.completed`, `policy.proposed`, `review.required`, `policy.approved`, `transform.progress`, `validation.completed`, `publish.completed`, `run.failed`. Include event ID, monotonic sequence, run ID, timestamp, stage, counts, and safe message; reconnect via last event ID or fetch snapshot. Do not fabricate timing just for animation. For very fast operations, UI can display completed stages clearly; a guided demo mode may pace display of real recorded events, labeled replay.

### AI integration
Define provider interface; rules mode works without credentials. Optional Gemini via approved Vertex AI configuration or model endpoint: provide only masked/sanitized schema evidence, infoType counts, approved business objective and permitted action list. Request structured output (JSON schema: field/rule ID, recommendation enum, rationale, uncertainty, references to evidence IDs). Validate output against schema and policy; discard hallucinated fields and disallowed actions, retry safely or fall back to rules. No agent tool may publish or approve. UI includes `Why this recommendation?`, `Explain detection`, `What is blocking publish?` and safe follow-up chat. Assistant must accurately reflect actual pipeline state and not invent findings. Any external model integration or raw-data processing must be explicitly scoped; do not claim cloud Gemini is an on-prem agent. Gemma/local NER may later support contextual inspection where raw records remain inside the customer-controlled environment.

### Cloud architecture / security posture
Current demonstration: frontend/API running locally or on cloud compute with synthetic SQLite datasets; UI represents a logical on-prem-to-cloud boundary only. If deployed to Cloud Run, local SQLite filesystem is ephemeral and not suitable for durable multi-instance state; use a suitable durable service or explicitly disposable single-instance demo and document persistence/reset behavior. Do not use real customer data. Optional BigQuery destination uses a configured service identity, least privilege, preconfigured project/dataset, explicit write authorization, staging and validated publish; never send raw source to BigQuery. No credentials in browser/client or source control. Use HTTPS, restricted ingress/authentication as appropriate, and no public demo uploads containing real information.

Proposed future customer architecture: on-prem source DB → customer-controlled detectors/local model (potentially Gemma) → local policy engine + human approval → local transform/key management → local validation + egress allowlist → protected data only → BigQuery → Looker/Vertex AI downstream. Raw PII and recovery keys remain on premises under this proposed design. Cloud-hosted Sensitive Data Protection hybrid inspection can send content to the cloud for inspection, so it is not the same as fully local inspection; do not use it to claim raw values never leave the premises. Confirm with customer and Google security/architecture teams which services meet residency and operational requirements. Production needs IAM/RBAC, SSO, key lifecycle, audit integrity, retention/deletion, network isolation, incident handling, compliance review and threat modeling; not claimed by this demo.

## 10. Demo script (15 minutes, proposed)

| Time | Show | Message / action |
|---|---|---|
| 0–1 min | Landing and home hero | “Your data, protected. How do we make sensitive telecom data useful for AI while maintaining control over customer identities?” State synthetic/cloud-demo caveat. |
| 1–3 min | Source configuration / explorer | Choose seeded on-prem-simulated SQLite database, five tables, churn objective, destination. Explain cross-table subscriber relationships. |
| 3–5 min | Live scan | Start actual scan; watch nodes/progress; drill into an email/ID discovered in free-text notes; explain infoTypes and evidence. |
| 5–7 min | Recommendations and human loop | Show policy rationale, override within allowed policy, show invalid choice blocked; approve exact version. Include all three methods under an explicit demo recovery scenario. |
| 7–10 min | Transformation studio | Watch original/protected preview update; show redacted, encrypted, HMAC values; validate preserved joins and row counts; discuss limitations. |
| 10–11 min | Publish and audit | Explicitly publish to separate destination SQLite (or configured BigQuery); inspect real protected table and audit trail. |
| 11–14 min | Novel XLSX/CSV challenge | Upload new synthetic sheet with generic headers, run same pipeline, approve, validate and download protected output. Demonstrate content detection, not preloaded results. |
| 14–15 min | Business payoff | Show protected analytical join and churn analytics if implemented; close with “More possibilities. Less exposure.” |

Provide a reset action, small seeded fixture for fast runs and full seeded dataset for the standard demonstration. Allow a guided mode that leads the presenter to the next step, without automatically approving or faking output.

## 11. Build sequence and acceptance criteria

**P0 — must work:** seed SQLite; source/file adapters; deterministic detection; policy rules and review; encryption/HMAC/redaction; validation; stage/publish to real separate SQLite; export; real event stream and audit. Implement home, source, pipeline, explorer, discovery, review, transform, deployment/history UI. Use provided art and preserve design fidelity. Support deterministic demo reset, unknown/empty/error states.

**P1 — high-value:** optional model-based explanations with safe evidence; better contextual detection and free-text span support (span support is required in P0 for at least deterministic detectors); objective-specific policies; richer cross-table validation; guided demo. Optional actual BigQuery integration if cloud environment/permissions are available.

**P2 — stretch:** protected churn analytics/model, Arabic/RTL, additional sources, production architecture integration, richer visual transitions. Prioritize functioning P0 before stretch.

Acceptance tests:
- Seed counts equal 52,500; relationships are valid. Reset is reproducible; small fixture also works.
- Source preview and discovery operate on actual DB records. A novel uploaded file with differently named columns yields real new findings, including multiple sensitive spans in notes; safe rows do not spuriously transform. Reject unsafe/oversized/unsupported files gracefully.
- Policies enforce valid actions and uncertain finding review; a direct API call cannot bypass approval, transform with stale approval, or publish before validation. A policy edit invalidates prior approval. Failed/cancelled runs don't appear completed.
- AES-GCM decrypts correctly in tests, repeated plaintext yields different encrypted outputs, tampered ciphertext fails, and keys never appear in responses/logs. HMAC is stable within the approved join domain and preserves cross-table joins. Redaction removes all selected spans. Mixed text and null values behave correctly. Retained fields preserve types.
- Staged and destination data differ from source where required; validation uses actual counts and rescan, with deliberate failure test proving publish is blocked. Source remains unchanged. Publish is transactional/idempotent; protected export is real and formula-safe.
- Progress and activity reflect backend events, not fake timers; run reload restores state. All KPI totals reconcile; visualizations use returned data. Every visible CTA works or is clearly disabled/unavailable with reason.
- Model unavailable → rules fallback, clear label; invalid model output cannot override policy. Uploaded prompt-like text is not treated as instructions. No real secrets or raw values in logs/telemetry/model calls by default.
- Visual review at 1440 and 1920 widths: reference-matching cinematic hero, appropriate artwork, coherent sidebar, readable tables, no overflow, balanced glass panels, responsive behavior, accessible controls. Compare screenshots to both supplied references. Report differences rather than claiming pixel perfection.
- Document local startup, dependencies, env setup, seed/reset, sample upload, test commands, demo steps, configured versus simulated integrations, limits, and security assumptions. Provide unit and end-to-end tests (e.g. pytest and Playwright). No live Ooredoo data, accounts, production integrations or branding approvals are assumed.
