# Ooredoo Data Shield

**An on-prem agent reads one table, protects what is sensitive, and writes one table — with a human in the loop.**

> **Concept demo · synthetic data only · simulated on-prem.**
> Not an official Ooredoo product, an approved architecture, or a privacy / compliance / residency guarantee. Branding is concept artwork pending approval. Never load real customer data into it.

![Sketch vs. build](design/screenshots/00-sketch-vs-build.jpg)

One screen does the whole job (more captures in [`design/screenshots/`](design/screenshots/)):

| | |
|---|---|
| **Source** (left) | The table the agent reads. Read-only, values masked on screen. |
| **Agent** (middle) | Reads every row, tags infoTypes, proposes a method per column. One switch flips every sensitive column between **Hash**, **Mask** and **Encrypt**. |
| **Destination** (right) | A live preview of exactly what will be written. Click any column to change just that one and see a real value under each method. |
| **Human in the loop** (bottom) | Anything the agent is unsure about waits here. Nothing is written until you press **Approve & write**. |

Plus **Connectors** (add datasets), **History** (runs and audit log) and **Settings**.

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

Open <http://localhost:3000>. The engine runs on <http://localhost:8000>. First start seeds a synthetic telecom database (52,500 rows, 5 tables), writes a sample spreadsheet and generates local demo keys under `backend/data/` (git-ignored).

| Command | What it does |
|---|---|
| `npm run dev:all` | Engine (8000) + web app (3000) |
| `npm run backend` / `npm run dev` | Each side separately |
| `npm run seed` / `npm run seed:fixture` | Re-seed the full source / a 525-row fixture |
| `npm run test:backend` | 114 engine tests |
| `npm run test:e2e` | 5 browser tests on the real UI and engine (needs `dev:all` running) |
| `npm run smoke` | Both scenarios over the API (needs the engine running) |

Optional settings are in [`.env.example`](.env.example). Reset everything from *Settings → Reset demo*.

### Demo in five minutes
1. **Workspace → Scan with agent.** Watch it read; columns get infoType tags.
2. Flip **Hash / Mask / Encrypt** and watch the right-hand table change. Click a column for a per-column choice.
3. Open the `support_tickets` table: phone numbers and e-mails hidden inside free-text `notes` are protected in place.
4. Resolve what the agent was unsure about in the bottom bar, then **Approve & write**.
5. Download the protected table, and open **Passport** to see what was done to every column.
6. **Connectors → Excel / CSV file**: upload the sample spreadsheet (generic headers) and run the same thing.

---

## 2. The three methods

| | What you get | Joins still work | Reversible |
|---|---|---|---|
| **Hash** | `psn:v1:sub:6d8c4c73…` — HMAC-SHA256 with a secret key ("seeded" hashing) | Yes | No |
| **Mask** | `+974 **** **35` — characters starred out, shape kept | No | No |
| **Encrypt** | `enc:v1:k1:PGl6Gh3yt…` — AES-256-GCM | Only for join keys (deterministic AES-SIV, `enc:v1d:`) | Yes, with the key |

- **Why the hash is keyed:** a plain SHA-256 of a phone number or national ID can be brute-forced in seconds because there are so few possible values. With a secret key held on-prem, nobody without the key can recompute it. Same key + same value → same token, so tables still join.
- **One hard rule:** a sensitive value can never be written as-is. Everything else is the analyst's choice.
- Keys never appear in a response, log, export or the browser. There is no decrypt endpoint.

---

## 3. What is real, and what is not

| Area | Status |
|---|---|
| Detection, masking, hashing, encryption, validation (16 checks), write, export, audit | **Real** — every number on screen comes from the engine |
| Seeded SQLite source, Excel / CSV upload | **Real** |
| PostgreSQL connector | **Real**, verified against a live PostgreSQL 16 server (needs `pip install "psycopg[binary]"`) |
| MySQL / MariaDB connector | Written, **not verified** against a server |
| BigQuery | **Needs setup.** Read path written but never run; write path not implemented |
| Oracle, SQL Server | **Planned** — shown greyed out |
| Local model (SLM) | **Optional.** Off by default. Verified once during the build against Gemma 3 1B on CPU via llama.cpp (see §5) |
| On-premises boundary | **Simulated** — this demo runs wherever you start it |
| SSO / roles, key management, Kubernetes packaging | **Not built** (see §4) |

---

## 4. Architecture — demo vs. on-prem production

```
 laptop ──► CI (build images) ──► CD (deploy) ──►  ┌──────────── customer network ────────────┐
                                                   │  Web + REST API   Agent workers   SLM     │
            source table ◄── read ─────────────────┤  metadata DB      key store (HSM/Vault)   │──── write ──► destination table
                                                   └───────────────────────────────────────────┘
```

**Demo:** two processes on one machine, SQLite for everything. No containers needed.

**Production recommendation: Kubernetes, on-prem.**
- The agent is a batch job → one Kubernetes Job per run, scaled out by table or partition.
- The SLM needs a GPU node pool, served behind an internal Service (vLLM or Ollama).
- A deny-all egress NetworkPolicy is what makes "nothing leaves" enforceable rather than a promise: pods may reach the source databases and the approved destination, nothing else.
- Your sketch's Laptop → CI → CD maps to GitOps: CI builds signed images, CD (e.g. Argo CD) deploys; an air-gapped site pulls from an internal registry.
- Swap SQLite for PostgreSQL, the demo key file for an HSM or Vault, and the snapshot import for streaming reads in partitions.
- Which distribution (Google Distributed Cloud, OpenShift, plain upstream) depends on what the customer already runs — confirm with their platform team.

**How infoTypes are recognised.** Two small things, not one big system:
1. *Detection — what is it?* Deterministic detectors (patterns, checksums, dictionaries) run on every value. Column names are only hints. The local model is asked only about text columns where the detectors found nothing; its answer is a suggestion a human must confirm.
2. *Policy — what do we do about it?* A table: infoType → default method. Versioned, one hard rule (never keep a sensitive value raw), and every human override is recorded. No rules engine is needed at this stage. Customer-specific types (Qatar ID, IMSI, subscriber ID) are config entries: a pattern, a validator and test samples.

**What the metadata is for.** Every run produces a *passport*: per column, the infoType, method, key id, whether it is still joinable or reversible, plus policy version, approver and source snapshot. It travels with the table (JSON download, also written into the destination). Uses: tagging columns in a data catalogue so access control follows the tag; lineage and audit; evidence for the data owner when deciding whether the protected table can be treated at a lower classification; spotting new sensitive columns on a re-scan.

**"C3 data".** Qatar's National Data Classification Policy (NCSA, 2023) defines tiers C0 (public) to C4 (top secret). C3 is the second-highest tier — confidential customer and business data. Published sources label the middle tiers differently, so confirm the customer's exact wording and handling rules. In the app a dataset's tier is a label its owner declares under Connectors; the app never assigns or lowers a tier itself.

---

## 5. Tests and what was verified

| Suite | Result |
|---|---|
| `npm run test:backend` | **114 passed** — detectors, masking per infoType, AES-GCM / AES-SIV round-trip and tamper, keyed-hash joins, policy gate, approval binding, validation incl. a deliberately injected failure, transactional write, formula-safe export, connectors, local-model stub, no keys or raw values in logs |
| `npm run test:e2e` | **5 passed** — full flow on the seeded database (all three methods, a single-column change, the keep-raw rule rejected, approve & write, passport, reload), a new spreadsheet end to end with download, unsafe upload rejected, engine refuses to write without approval |

Measured on the full seed (4 vCPU): scan and proposal ≈ 4 s; approve & write incl. checks ≈ 6–16 s depending on method; 137,815 sensitive values found in 18 of 42 columns.

**Local model, honestly:** with Gemma 3 1B on CPU it took about 3.5 s per column and correctly flagged an address column in an uploaded CSV; on the seeded database it added nothing the detectors had not already found. A 1B model is weak at this — plan on a larger local model for real use.

---

## 6. Limits

- Detectors miss unusual formats, other languages and names they have not seen. "No unprotected values found" is not proof that none exist.
- Protected is not anonymous: hashed keys stay linkable, and kept columns can identify people in combination.
- Every connector takes a snapshot onto this machine — fine for a demo, wrong for very large tables.
- One local reviewer identity; the audit log is append-only by convention, not tamper-evident.
- Visuals were checked at 1440, 1536 and 1920 px wide. A stacked layout for narrower windows exists but was not checked; phones were not a target.
- The supplied artwork in `public/assets/ooredoo/` is untouched; `hd/` holds 4× upscaled copies of the same images (`scripts/upscale_artwork.py`). All branding is unverified concept art.
- `AGENTS.md`, `PROJECT_BRIEF.md` and `design/0*.png` are the original brief and references, kept for the record. The product was deliberately simplified from that brief to the single-screen model above.
