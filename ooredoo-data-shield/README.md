# Ooredoo · Data Protection

**An agent reads one table or document, protects what is sensitive, and writes a protected copy after a person approves. An analyst then works on that copy: asks questions in plain words, gets charts and models, and never sees who anyone is.**

> **Read this first.** This is a concept build for a presales conversation. All data in it is synthetic. It runs wherever you start it, so the on-premises boundary is not enforced here. It is not an official Ooredoo product, an approved architecture, or a privacy, compliance or residency guarantee, and the branding is concept artwork. Never load real customer data into it.
>
> The interface itself carries no demo or sample labels. That was a deliberate choice by the project owner so it reads like the finished product; it departs from rule 3 of the original brief in `AGENTS.md`, and this notice is where that disclosure now lives.

![Tables: the agent's proposal waiting for approval](design/screenshots/02-agent-proposal.jpg)

The app has two sides, switched at the top right. **Privacy Office** is the on-prem side that protects the data. **Analyst** is the cloud side that uses the protected copy. They are roles, not logins (see [§6](#6-limits)).

Screens (captures in [`design/screenshots/`](design/screenshots/)):

| Side | Screen | What it does |
|---|---|---|
| Privacy Office | **Tables** | One bar across the top holds the source, the agent and the protected copy; the line between them fills as each step runs. Below it is one table of the protected output and a review panel. One switch flips every sensitive column between **Hash**, **Mask** and **Encrypt**; click a column to change just that one. Nothing is written until **Approve & write**. A written copy is not final: **Update** refreshes it when the source has new rows, and any column's method can be chosen again. |
| | **Documents** | The same thing for PDFs. Original page on the left, protected page on the right. Sensitive regions are removed from the page, not covered. Scanned pages and pictures inside a page are read with OCR on this machine. |
| | **Policy** | The infoType catalogue (how each type is detected, its sensitivity, tier and default method), metadata rules, the tier map, and the classification of any dataset. |
| | **Connectors** | Add datasets from a database or a file. |
| | **Requests** | The analyst cannot see who a customer is. When a business action needs names (a retention call list), the analyst asks, and the Privacy Office approves or refuses here. Only an approved request is resolved, on-prem, and every step is logged. |
| | **History** | Runs, who did what, and the audit log. The log is a hash chain and the page says whether it holds. |
| | **Settings** (gear) | Who you are working as, the two-person rule, the keys (versions, rotation, opening one encrypted value) and the optional local model. |
| Analyst | **Ask** | One input in the middle of the page. A question is answered from the protected copy with text, charts and tables, and the steps it took can be opened. Asked for names or numbers, it refuses and offers a request to the Privacy Office instead. |
| | **Insights** | A churn dashboard trained on the protected copy: headline figures, what drives churn, the risk distribution, the model's quality, customer segments, who is most likely to leave next (as hashed IDs), and expected loss by plan, region and tenure. |
| | **Graph** | The protected copy drawn as a graph: subscribers with their devices, tickets and payments, joined to plans and regions. Ask a question beside it and the graph redraws around the answer, with the same question shown as GQL for BigQuery. |

**Why this belongs on Google Cloud.** The on-prem side does only what must happen next to the source: read, detect, protect, approve, hold the keys. Everything after that is analytics on data that no longer names anyone, which is what BigQuery, BigQuery ML, BigQuery Graph and Gemini are for. In this build the analyst's side runs locally on the protected copy so the whole story can be shown without a cloud account; each model and each graph question also shows the BigQuery statement that would do the same there (as text, not executed).

**Design.** One light theme. The whole app sits in a single clear glass window on a warm cream ground, with the navigation as the window's top edge. The panels inside are the same clear glass as the window, so the ground's light and shade runs unbroken behind all of them; a panel is its rim, not a fill. Everything that opens on top of a page (column popover, menus, drawers, dialogs, toasts) is a denser sheet of the same material so text stays readable. The ground is cream at the upper left and sand at the lower right, with a very faint cool pearl as its counter and one faint red light at the top right. The agent is one tile from the same family as the other icon tiles, carrying the Gemini mark in its own colours (`public/assets/gemini/gemini-icon.svg`, Google's 2025 Gemini icon as published on Wikimedia Commons; a Google trademark); a thin light runs round it only while it works. The mark is branding only: this build makes no Gemini call, the agent runs on the rules engine, and the status label beside it reports that. On Tables the bar across the top is the whole story in one line, read left to right as three labelled stages: the source on-prem, the agent, the protected copy in the cloud. One arrow runs from each stage to the next: dashed until its step has run, filling in red with the real progress while it runs, solid once it has. The agent's stage is labelled "Agent · on-prem": it reads the source where the source is, and only the protected copy leaves. The stage names describe the target deployment; in this build the copy is written to the local protected database listed on Connectors, and BigQuery is the optional cloud destination. Once a run is written the panel beside the table leads with the proof rather than the status: who approved it and when, then the result of the rescan ("0 unprotected values found", with the number of checks passed, opening the full list), the values hashed, masked and encrypted, and a count that accounts for every sensitive column (so "18 sensitive" on the bar is answered by "16 protected · 2 kept readable" here). A last line says the keys stay on-prem and are never in the copy; the passport carries the key ids only. The approver's name also appears on History (with the policy version), on the Passport tab and on a written document. It is the deployment's reviewer identity (`DATASHIELD_REVIEWER_NAME`, default "Privacy Office"), not a login. There is no landing page: `/` opens Tables.

On the Tables page the table shows the protected output, and *Show original* puts the original value above each protected one. Open decisions are grouped by the kind of data found, so a dataset with many flagged columns is a handful of decisions; a group is decided in one click and can be opened to set single columns. The review panel also lists every table of the dataset with its progress, and *Approve & write* sits under the decisions.

On the Graph page the tables that were written are read as one graph. It works because hashing is deterministic: the same subscriber gets the same key in every table, so the tables still link up after protection, and nothing that identifies a person is needed to link them. Subscribers are ink discs, what hangs off them is white glass, and hollow means missing (a churned subscriber, an unpaid bill). Red marks only what the current answer is about. Hover a node to see the values the graph actually holds, each in the colour of its method; click a subscriber to see what it connects to. *Definition* shows the `CREATE PROPERTY GRAPH` statement that would define the same graph over the same tables on BigQuery.

The target on-prem architecture (Kubernetes, CI/CD, ADK, Gemma, key management, Google stack mapping, compliance) is written up separately: see [§4](#4-architecture).

---

## 1. Run it

Prerequisites: **Node 20+** and **Python 3.11+**.

```bash
npm install
```

```bash
pip install -r backend/requirements.txt
```

```bash
npm run dev:all
```

Open <http://localhost:3000>. The engine runs on <http://localhost:8000>. First start seeds a synthetic telecom database (52,500 rows, 5 tables), writes a sample spreadsheet and a sample PDF, and generates local keys under `backend/data/` (git-ignored).

| Command | What it does |
|---|---|
| `npm run dev:all` | Engine (8000) + web app (3000) |
| `npm run backend` / `npm run dev` | Each side separately |
| `npm run seed` / `npm run seed:fixture` | Re-seed the full source / a 525-row fixture |
| `npm run test:backend` | 147 engine tests |
| `npm run test:e2e` | 8 browser tests on the real UI and engine (needs `dev:all` running) |
| `npm run smoke` | Both table scenarios over the API (needs the engine running) |

Optional settings are in [`.env.example`](.env.example). Reset everything from *Settings → Reset workspace*.

### Walkthrough
1. **Tables → Scan with agent.** Columns get infoType tags as it reads.
2. Flip **Hash / Mask / Encrypt** and watch the right-hand table change. Click a column for a per-column choice with a real value under each method.
3. Open `support_tickets`: phone numbers and e-mails inside free-text `notes` are protected in place.
4. Resolve what the agent was unsure about in the review panel, then **Approve & write**. Download the result; open **Passport** to see what was done to every column.
5. Click the green proof line. Under the checks, **Singling out** counts how many rows are still unique on the columns left readable, and which column contributes most. It is information, not a pass mark.
6. Switch to **Analyst** (top right, or *Analyse this copy*). On **Ask**, pick *Why are customers leaving?*, then *How much revenue is at risk, by plan?*. Open *How I got this* under an answer.
7. Ask *Give me their names and phone numbers*. It refuses, and offers a request. Give a purpose and send it.
8. Switch back to **Privacy Office → Requests**. Approve the request and open the list: names and numbers, resolved on-prem, logged.
9. **Insights**: the churn model, its quality, the segments, and the BigQuery ML statement for the same model.
10. **Graph**: the copy as a graph. Pick *Who had a failed payment and a billing ticket?* and the matching pattern lights up.
11. Back on **Tables → Update**: add 250 customers to the source, **Refresh now**, approve. Switch **Standing approval** on first and the same refresh writes without asking, as long as nothing new appears.
12. A month later the mask on `mobile_number` turns out to be the wrong choice: click the column, **Change methods**, pick Hash, **Approve & write**. The earlier copy stays in place until the new one has passed its checks. Open *Singling out* again and compare.
13. **Documents**: try *a scanned page*. The values are found in the picture of the page. **Approve & write**, download, and try to select text in the result: there is none.
14. **Policy**: change a default method, switch a metadata rule off, open **Classification** to compare a dataset's declared tier with what its content says.
15. **Connectors → Excel / CSV file**: upload the sample spreadsheet (generic headers) and run the same flow.

---

## 2. The three methods

| | What you get | Joins still work | Reversible |
|---|---|---|---|
| **Hash** | `psn:v1:sub:6d8c4c73…`, HMAC-SHA-256 with a secret key per domain | Yes | No |
| **Mask** | `+974 **** **35`, characters starred out, shape kept | No | No |
| **Encrypt** | `enc:v1:k1:PGl6Gh3yt…`, AES-256-GCM | Only for join keys (deterministic AES-SIV, `enc:v1d:`) | Yes, with the key |

- **Why the hash is keyed ("hash with a seed").** There are at most 100 million eight-digit Qatar mobile numbers. A plain SHA-256 of every one can be computed in seconds, so an unkeyed hash is a lookup table away from the number. With a secret key, nobody without the key can recompute a token. Same key and value give the same token, so tables still join.
- **One hard rule.** A sensitive value can never be written as-is. Everything else is the reviewer's choice, and the Policy screen cannot switch this off.
- Keys never appear in a response, log, export or the browser. Decrypting a value and turning a hashed ID back into a customer are separate, audited actions of the Privacy Office on the on-prem side (`/api/keys/decrypt`, `/api/reid`).
- Hashed and encrypted output is *pseudonymised*. It is still personal data.

---

## 3. What is real, and what is not

| Area | Status |
|---|---|
| Detection, masking, hashing, encryption, validation, write, export, audit | **Real.** Every number on screen comes from the engine |
| Policy catalogue, metadata rules, tier map, dataset classification | **Real.** Changes are versioned and apply to the next scan |
| PDF de-identification | **Real**, for text and for scanned pages and pictures inside a page (local OCR: RapidOCR with the PP-OCR models, nothing is sent anywhere). The OCR reads printed Latin letters and digits. It does not read Arabic script, handwriting, signatures or stamps |
| Ask: answers, charts, tables | **Real** numbers, every one computed from the protected tables by a fixed set of tools. The planner that picks the tools is **rules, not a model**, by default, and the label on screen says so |
| Ask with Gemini | **Written, not run against Google.** If a Gemini API key is set, Gemini chooses the tools and writes the text; it still only receives tool results from the protected copy. This path was tested with a stand-in for the Gemini service only, never against the real one. Requests for identities are refused by a rule before any model is called |
| Churn model, segments | **Real.** Logistic regression and boosted trees compared by cross-validation, k-means segments, trained in the backend on the protected copy with scikit-learn. On synthetic data, so the figures show the method, not Ooredoo's churn |
| BigQuery ML statements | **Text only**, not executed |
| Re-identification on request | **Real.** Request, approve or refuse, resolve on-prem from the source by hashed key, log |
| Change a method after writing, refresh, standing approval, schedule | **Real.** A rewrite or a refresh re-reads the source, runs every check again and replaces the copy in one transaction |
| Singling-out count | **Real**: k-anonymity and uniqueness over the readable columns of the written copy. One measure of one risk |
| Keys | **Real** versions and rotation on local key files. Cloud KMS / HSM is **not connected** and the screen says so |
| Roles | **Roles, not authentication.** The app trusts the identity the client claims. Put single sign-on in front for real use |
| Audit log | **Real** hash chain: an edited or removed entry is detected. Not keyed and not anchored outside this machine |
| Seeded SQLite source, Excel / CSV upload | **Real** |
| PostgreSQL connector | **Real**, verified against a live PostgreSQL 16 server (needs `pip install "psycopg[binary]"`) |
| MySQL / MariaDB connector | Written, **not verified** against a server |
| Graph page: nodes, links, figures | **Real**, on the local protected copy. Every node, link and number is SQL over the written tables, and only a written (approved, validated) copy is read |
| Graph page: questions | **Rules, not a model.** A fixed set of questions matched by keywords; anything else is declined and it says so |
| BigQuery Graph (GQL, `CREATE PROPERTY GRAPH`) | **Text only.** Written from Google's documentation to show how the same graph and questions look on BigQuery. **Never run on BigQuery** from this build, so treat the syntax as unverified |
| BigQuery | **Needs setup.** Read path written but never run; write path not implemented |
| Oracle, SQL Server | **Planned**, shown greyed out |
| Local model | **Optional.** Off by default; any OpenAI-compatible endpoint (see §5) |
| ADK | **Not yet.** The agent is a plain Python pipeline today. The ADK design is in the architecture write-up |
| On-premises boundary | **Not enforced here.** This build runs wherever you start it |
| SSO, HSM key management, Kubernetes packaging | **Not built** |

---

## 4. Architecture

The full write-up, with diagrams and sources, is published as a separate page: <https://claude.ai/artifact/9QmcQBdHK7DScdQ8EcX2da> (private link; a standalone copy is in [`docs/architecture.html`](docs/architecture.html))

Summary of the target:

```
 laptop ─► Git ─► CI (test, evaluate, scan, sign) ─► registry ─┊─► on-prem mirror ─► GitOps controller
                                                               ┊
                                          on-prem boundary ────┊──────────────────────────────────────────┐
   source ── read-only ─► connector ─► transform Job ─► validation ─► destination                         │
                              │              ▲   ▲                                                         │
                       schema, samples       │   └── data keys from HSM                                    │
                              ▼              │                                                             │
                 agent (ADK): detectors · Gemma on vLLM · policy engine ─► review (person approves) ───────┘
```

- **Kubernetes, on-prem.** Four workloads: UI and API, the ADK agent, a Gemma model server on a GPU node, and one short-lived Job per approved run. Only Jobs have routes and credentials for the source, destination and key service. Default-deny network policy; no pod reaches the internet.
- **CI/CD is pull-based.** CI builds, tests, evaluates detectors and the agent, scans and signs. A GitOps controller inside the boundary pulls images, the policy catalogue and model weights from an on-prem mirror. Policy and model changes are releases.
- **ADK and Gemma.** ADK is open source and runs in any container with no connection to Google Cloud. It drives a local Gemma model through LiteLLM and vLLM. The model only suggests infoTypes for columns the rules could not place; it cannot approve, transform or write.
- **What Google cannot provide on-prem.** Sensitive Data Protection (data has to be sent to the service), Model Armor, Agent Runtime and the Gemini Decisions API (hosted, and probabilistic rather than a rules engine). The design mirrors Sensitive Data Protection's concepts so policies port if lower-tier data is later processed in the cloud.
- **How infoTypes and metadata are classified.** Three kinds of evidence per column: metadata rules (name, type, key), value detectors (pattern, checksum, dictionary, context) and, last, the local model. Content outranks a name. InfoType gives sensitivity, sensitivity gives a tier (C0–C4), a table takes its highest column, and a dataset's declared tier is compared with the computed one.
- **Metadata out.** Every run produces a passport: per column, the infoType, method, key id, joinable or reversible, policy version and approver. It travels with the protected table.
- **"C3".** Qatar's national data classification runs C0 to C4; C3 is the second-highest tier. Tier names differ between published sources, so take the handling rules from the customer's security office. In the app the owner declares a tier and the scan computes one; the app never lowers a tier by itself.

---

## 5. Tests and what was verified

| Suite | Result |
|---|---|
| `npm run test:backend` | **217 passed** |
| `npm run test:e2e` | **12 passed** |

What the suites cover:

- **Engine.** Detectors, masking per infoType, AES-GCM and AES-SIV round-trip and tamper, keyed-hash joins, the policy gate, approval binding, validation including a deliberately injected failure, transactional write, formula-safe export, connectors, the local-model stub, no keys or raw values in logs, the policy catalogue (versioning, the keep-raw rule refused, metadata rules, tier map, dataset classification) PDF handling (scan, per-type methods, approve, eight output checks, rotated pages, encrypted and oversized files refused, no original value in the output bytes or the manifest), and the graph (read only from a written copy, counts equal to the source, every child row still linked by the hashed key, each answer's figures recomputed from the protected tables, no source name, number, e-mail or ID in any graph response, a masked key refused as unlinkable). Added with the analyst's side: the three identities and what each may call, the two-person rule, the Ask tools and the identity refusal (including with a stand-in for Gemini that tries to obtain identities), the churn model and segments (trained only from the written copy, no source value in any response), re-identification requests (who may ask, who may decide, what is logged), key versions and rotation (old copies still open with their own key), reopening a written copy, refresh with and without a standing approval and what ends one, the schedule, the audit hash chain (an edit, a removal and an insertion are each detected), the singling-out count, and OCR (a scanned page, a picture inside a page, low-confidence text flagged, the written file read again with OCR).
- **Browser.** The full table flow on the seeded database (all three methods, a single-column change, the keep-raw rule rejected, approve and write, passport, reload), a new spreadsheet end to end with download, an unsafe upload rejected, the engine refusing to write without approval, a policy default changed and reverted, a PDF scanned, approved, written and downloaded, and the graph (hover shows protected values, an answer redraws the graph and shows its GQL, the identity question is refused, an unknown question is declined). Added: the analyst asks a question and gets a chart; a request for names is refused and becomes a request that the Privacy Office approves and opens; the analyst is refused a source preview and Data Engineering is refused an approval; the dashboard renders from the trained model; a scanned PDF is read, approved and written with nine checks; and a written copy is refreshed with new rows, then reopened, one column changed to Hash, and written again.

Checked separately by hand: the written PDF has zero extractable characters, contains only image objects, has no attachments or form, and none of the known sample values appear in its bytes or in the manifest.

Measured on the full seed (4 vCPU): scan and proposal about 4 s; approve and write including checks 6 to 16 s depending on method; 137,815 sensitive values found in 18 of 42 columns. The two-page sample PDF scans in well under a second and writes in about 0.3 s.

**Local model.** With Gemma 3 1B on CPU via llama.cpp it took about 3.5 s per column and correctly flagged an address column in an uploaded CSV; on the seeded database it added nothing the detectors had not already found. A 1B model is weak at this. Plan on a larger local model and measure it.

---

## 6. Limits

- Detectors miss unusual formats, other languages and names they have not seen. "No unprotected values found" is not proof that none exist. Names and addresses in running prose need a model; the rules mostly find structured identifiers.
- Protected is not anonymous. Hashed keys stay linkable, and columns that are kept can identify people in combination. The *Singling out* count (under the checks of a written copy) measures one part of this: how many rows are unique on the readable columns of one table. On the recommended plan almost every customer row is unique, mostly because the masked phone number keeps its last digits. It does not measure what the rows of one person reveal together across tables, what free text holds, or what someone could add from other data. It informs the reviewer; it does not block a write.
- The two sides are roles, not security. The client says who it is (a header) and the server believes it. Links that download a file act as the Privacy Office. The role checks show who would be allowed to do what; single sign-on and network separation are what would enforce it.
- Ask answers a fixed range of questions by keyword unless a Gemini key is set. With a key, Gemini picks the tools and writes the text, and that path has only been tested against a stand-in for the service. Either way the answer can only contain what the tools return from the protected copy.
- The churn model is trained on about 5,000 synthetic customers whose churn was generated from a formula, so its drivers and its accuracy describe that formula. Features come only from columns the plan left readable or hashed; a column that is masked or encrypted gives the model nothing. The models retrain in a few seconds each time the copy is rewritten; nothing is stored or versioned.
- A hash or a mask cannot be undone on the copy. "Changing a method" means writing the copy again from the source after a new approval, which needs the source to be unchanged (otherwise it is a refresh). Encryption is the only method that can be reversed, one value at a time, by the Privacy Office.
- A refresh re-reads the whole source and rewrites the whole copy; it is not incremental. A standing approval covers exactly the plan it was given on and ends by itself when a column or a kind of sensitive data appears that the plan did not cover. The schedule runs only while the backend process runs.
- Key rotation gives new copies a new key and keeps old keys to read old copies. It does not re-encrypt copies already written, and the keys are files on this machine, not a KMS or HSM.
- The graph makes the previous point visible. Relationships survive protection on purpose, and a pattern of relationships can single a person out (the one subscriber in a small region with eight tickets) to anyone who already knows that about them. Sharing a protected graph is still sharing linkable data.
- The Graph page answers a fixed set of questions with rules. It draws a small neighbourhood (13 of the 5,000 subscribers, or the subscribers an answer is about), not the whole graph. The GQL and the graph definition were written from Google's documentation and not executed; per that documentation GQL needs an Enterprise or Enterprise Plus reservation, and the plan and region nodes need the two small views the definition creates. The graph is defined for the built-in customer database only.
- PDFs: output pages are images (about 170 KB per A4 page), so they are larger and not searchable. Scanned pages and pictures inside a page are read with OCR, which can misread or miss text; values read with low confidence are flagged for a look, and the written file is read again with OCR as a ninth check. The OCR does not read Arabic script, handwriting, signatures, stamps, or rotated and very small print, and scans are limited to 20 pages. Comments and typed form values are dropped without being inspected. Text converted to outlines, multi-column layouts and names split across table cells can be missed. Faces, signatures, stamps and handwriting are not detected.
- Every connector takes a snapshot onto this machine, which is wrong for very large tables.
- The audit log is a hash chain: changing, removing or inserting an entry breaks it and History says so. The chain is not keyed and not anchored anywhere else, so someone who can rewrite the whole database file can rebuild it. Export the head hash somewhere else to close that.
- AES-SIV is not on NIST's approved-modes list. If FIPS-approved modes are required, the deterministic method needs replacing.
- Visuals were checked at 1440, 1536 and 1920 px wide. Phones were not a target.
- In the stylesheets write `backdrop-filter` only. The build adds the `-webkit-` form itself; when both are written by hand it drops the standard one and Chrome renders no blur.
- The stylesheets still carry the earlier dark design as their base layer, with the light design applied on top (`src/styles/theme-light.css`). Nothing in the product switches to it; it is leftover code to fold together.
- The supplied artwork in `public/assets/ooredoo/` is untouched; `hd/` holds 4× upscaled copies (`scripts/upscale_artwork.py`). The current design uses only the logo from it. All branding is unverified concept art.
- `AGENTS.md`, `PROJECT_BRIEF.md` and `design/0*.png` are the original brief and references, kept for the record. The product was deliberately simplified from that brief.
