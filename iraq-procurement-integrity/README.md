# Procurement integrity demo — Republic of Iraq

A concept platform for following public procurement across the ministries of Iraq: it scores tenders
against integrity indicators, shows the evidence behind each score, traces links between bidders, and
prepares the paperwork for an officer to approve.

**This is a design demonstration, not an official system.** It has no back end. Every tender, supplier,
person, figure and ranking comes from sample data in `src/data`. Ministry and governorate names are real;
everything attached to them is synthetic. The interface says so on every screen, and the *Methodology and
data* page lists which parts are running and which are scripted.

The platform carries no product name. The bar reads "Procurement integrity · Republic of Iraq".

## Run

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

`npm run build:single` writes one self-contained HTML file to `dist-single/` (fonts, logos and map data
are inlined, so it opens with no network). Add `?lang=ar` to the address to open it in Arabic.

## Design direction

**Sawad.** *Ard al-Sawad*, the black land, is the old name for the alluvial plain between the two rivers.
The demo shows it the way it looks from orbit at night: a dark country with a line of light along the
Tigris and the Euphrates. Everything else stays out of the way of that picture.

- **Colour** — neutral near-black surfaces and ivory type. **Gold is the only accent**: the border of Iraq,
  city lights, the key figure on a page, the active state. Primary actions are ivory pills. Red, orange and
  amber appear only as risk, always with a label. Charts use neutral marks unless colour carries identity.
- **Type** — Geist for interface, titles and numerals; Geist Mono for identifiers; Readex Pro for Arabic.
  Amiri appears only in the facsimile of the tender document. Labels are sentence case, never tracked
  capitals. Page titles are large and tight.
- **Wording** — titles name the thing on the page ("Flagged tenders", "Risk drivers", "Bid analysis",
  "Data coverage by ministry"). No slogans, no questions as headings, no sentences as headlines. Figures
  are written as numerals. Body copy states what is shown and what it is based on.
- **Shell** — the top bar is the first card on the page and is built from the same parts as the cards
  below it: the panel surface, the segmented control (the sections, with a lit segment that slides), the
  search field (*Ask the assistant*, ⌘K / Ctrl+K) and the standard buttons (language, pending approvals).
  The state emblem and the demo-data marker sit at the start. No side rail.
- **Surfaces** — rounded cards (20 px) with a hairline edge and a soft highlight that follows the pointer.
  Figures sit in their own tiles; one tile per page carries the gold "key" treatment. Chips and filters are
  pills. Tokens live in `src/styles/base.css`.
- **Imagery** — `assets/geo/iraq-night.jpg` is NASA night-lights imagery over shaded relief, regraded to
  the palette. The map (`components/IraqMap.tsx`) projects it in Web Mercator under real governorate
  boundaries and river centre lines, so pins, flows and the choropleth register exactly.
- **Position** — indicators are for review only. An indicator opens a review; conclusions are reached by
  an officer, and letters, holds and referrals are issued only after a named officer approves them.

## Arabic

The **العربية / English** button in the top bar switches the whole interface: navigation, headings, data,
charts, the assistant and the agent run. Arabic is laid out right to left.

- The language is fixed for a page load. The button stores the choice and reloads with `?lang=ar` or
  `?lang=en`, so a link can open the demo directly in either language.
- `src/lib/i18n.ts` exposes two helpers. `tr('English text', vars)` looks an interface string up in
  `src/i18n/ar.ts` by its English text. `L(en, ar)` holds a pair inline and is used by the sample data.
- Layout uses logical CSS properties, so it mirrors without a second stylesheet. Three things are
  deliberately **not** mirrored: the map (geography), chart axes, and identifiers such as tender numbers.
- Numerals stay Western (186.4), months use the Iraqi names (كانون الأول), amounts read `186.4 مليار د.ع`.
- The Arabic was written for this demo and has not been reviewed by a native speaker.

## Emblems and logos

`components/ministry.tsx` shows a ministry's own mark on an ivory plate. A PNG named after the ministry id
in `src/assets/logos/` is picked up automatically; a ministry with no file shows the state emblem.

| File | Mark | Source | Licence as stated there |
| --- | --- | --- | --- |
| `emblem.png` | Coat of arms of Iraq | Wikimedia Commons | Public domain |
| `moh.png` | Ministry of Health | Wikimedia Commons | Public domain |
| `mot.png` | Ministry of Transport | Wikimedia Commons | Public domain |
| `moed.png` | Ministry of Education | Wikimedia Commons | CC BY-SA 4.0 |
| `moe.png` | Ministry of Electricity | Arabic Wikipedia | Non-free, shown there under fair use |
| `moo.png` | Ministry of Oil (mark without the wordmark) | Arabic Wikipedia | Non-free, shown there under fair use |
| `mowr.png` | Ministry of Water Resources | Arabic Wikipedia | Non-free, shown there under fair use |
| `motr.png` | Ministry of Trade | Arabic Wikipedia | Non-free, shown there under fair use |
| `mohe.png` | Ministry of Higher Education and Scientific Research | Arabic Wikipedia | Non-free, shown there under fair use |

Construction and Housing, Communications, Industry and Minerals, and Agriculture use the state emblem
until a mark is added. The files were resized and trimmed to a square; nothing else was changed.

These are the ministries' own marks, placed here to make a design demonstration recognisable. A copyright
licence does not cover official insignia: **get permission before this is shown outside the team**, and
replace the five non-free files with artwork supplied by the ministries.

## Screens

Each page is built around the question one kind of reader brings to it, and puts the answer first.

| Screen | Reader | What is on it, in order |
| --- | --- | --- |
| **Entrance** | Anyone | Iraq at night with beams on flagged sites; six cards as ways in; the demonstration notice |
| **Overview** | Head of oversight | Five figure tiles, the priority queue, the night map, the risk summary for the selected tender; then flags by indicator, flagged value by stage, flagged value by ministry, recent alerts |
| **Tenders** | Integrity officer | Three stage tiles (correction possible, hold possible, monitoring and recovery) that filter the worklist: score, tender, ministry, value, primary indicator, available action, case |
| **Tender file** | Reviewer | Risk drivers (six, each linked to its evidence), financial exposure against benchmark and estimate, recommended actions with their status; then the evidence in four numbered sections: procurement timeline, bid analysis, document analysis, bidder relationships |
| **Suppliers** | Investigator | *Networks*: force-directed graph of firms, people, addresses and awards, with group detail, award rotation, link evidence and name matching. *Risk register*: every supplier with a score, group, bids, awards, win rate, indicators and screening result |
| **Cases** | Duty officer | Pending decisions and the nearest deadline; the pipeline with median days per stage; the case queue beside the open case: pending decisions, review observations and the activity log |
| **Analytics** | Leadership and policy | *Ministry benchmarking*: weekly brief, four figure tiles, ministry scorecard and profile. *Root cause analysis*: change in flagged value between two periods, broken down by ministry, procurement method, indicator and supplier group, with change by effect and the largest contributors. *Scenario simulation*: case threshold, reviewers and hold policy against workload, upheld rate, backlog and value protected, with a side-by-side comparison |
| **Methodology and data** | Data owner or auditor | Four rules of use; the 24 indicators across six stages (planning to payment) with how often each was upheld on review; data coverage by ministry; data sources; architecture; demonstration scope |

The detailed story runs through one tender, `MOE-2026-T-0417`, and its case. Other tenders and cases open
a short summary. A decision taken in *Cases* shows on the tender file. The assistant drawer and the agent
run are scripted. The simulation runs a small illustrative model in the browser (`src/data/analytics.ts`);
its assumptions are listed on the page.

## How this compares with established tools

Checked against public material in December 2026. Vendor pages describe what a product is sold as, not
how it performs, and this demo implements the interface only, so read the right-hand column as design
coverage.

| Capability | Who has it (as described publicly) | In this demo |
| --- | --- | --- |
| Red-flag indicator library across the procurement cycle | World Bank GRAS (about 60 main red flags), Open Contracting Partnership guide (73), EU Arachne (100+ in 7 categories), ProZorro (35 automatic indicators), SAS (predefined scenarios and rules) | 24 indicators in six stages, each with its method and upheld rate. Fewer than the leaders; the layout takes more |
| Hybrid scoring: rules, anomaly detection, predictive models, link analysis | SAS Payment Integrity for Procurement, Quantexa | Shown: every indicator is tagged rule, statistics, ML model, graph or Gemini, and the score lists its drivers |
| Entity resolution and network analysis | SAS, Quantexa, Arachne (company links) | Supplier networks, name matching, link evidence |
| Supplier-level risk score and screening | SAS, Quantexa, Arachne (reputational and fraud alerts) | Supplier risk register with debarment, sanctions and PEP screening result |
| Payment and invoice monitoring | SAS (its core), GRAS (contract execution flags) | Four payment-stage indicators only. No invoice or purchase-to-pay screens |
| Alert triage and case management | SAS (case workflows and disposition) | Worklist, case pipeline, pending decisions, activity log |
| Pre-award intervention | Brazil CGU Alice (alerts auditors before award) | The stage split and the hold-before-signature flow are built around it |
| Bid-rigging screens | Korea KFTC BRIAS, OECD screening guidance | Cover-bid pattern, bid rotation, lowest-bidder withdrawal, line-by-line price comparison |
| Learning from reviewer outcomes | Ukraine DOZORRO (model trained on expert assessments) | Upheld-on-review rate per indicator; no retraining loop shown |
| Scenario testing before a rule goes live | SAS Visual Investigator (scenario test results) | Scenario simulation on threshold, capacity and hold policy. Indicator authoring is not shown |
| Root cause or variance analysis | Not advertised by any of the above | Root cause analysis tab |
| Arabic document reading, data-coverage transparency, satellite progress check | Not advertised by any of the above | Document analysis, data coverage by ministry, site-progress model |
| Open Contracting Data Standard alignment | OCP Cardinal library, ProZorro | Not shown. Worth adopting for the data model on Google Cloud |

Sources: [SAS Payment Integrity for Procurement](https://www.sas.com/en_us/software/payment-integrity-for-procurement/features.html),
[SAS Visual Investigator scenario administration](https://communities.sas.com/t5/SAS-Communities-Library/SAS-Visual-Investigator-and-Scenario-Administration/tac-p/485363/highlight/true),
[World Bank on GRAS](https://blogs.worldbank.org/en/governance/data-analytics-against-corruption--advancing-accountability-in-p),
[OCP red flags guide](https://open-contracting.org/wp-content/uploads/2024/12/OCP2024-RedFlagProcurement-1.pdf),
[OCP Cardinal](https://www.open-contracting.org/2024/06/12/cardinal-an-open-source-library-to-calculate-public-procurement-red-flags/),
[EU Arachne](https://antifraud-knowledge-centre.ec.europa.eu/useful-tools/what-arachne_en),
[OECD OPSI on Alice](https://oecd-opsi.org/innovations/robot-alice-bid-contract-and-notice-analyser),
[TI Ukraine on DOZORRO](https://ti-ukraine.org/en/news/dozorro-artificial-intelligence-to-find-violations-in-prozorro-how-it-works/),
[OECD note on BRIAS](https://one.oecd.org/document/DAF/COMP/WP3/WD(2022)31/en/pdf),
[Quantexa on government counter-fraud](https://www.quantexa.com/blog/enabling-the-future-of-government-counter-fraud).

## Where things live

```
src/
  data/         sample data in both languages, one file per future table family
  i18n/ar.ts    the Arabic interface strings, keyed by their English text
  lib/          language, formatting, map projection, seeded random numbers
  components/   map of Iraq, chart kit, ministry marks, assistant drawer, shared UI
  views/        Landing, the six sections, the tender file, and the three Analytics views
  styles/       base.css holds the design tokens; one stylesheet per screen
  assets/geo/   governorate boundaries (TopoJSON), night-lights image
  assets/logos/ state emblem and ministry marks
```

Routes are hash-based (`#oversight`, `#tender` for the worklist, `#tender/MOE-2026-T-0417` for a file,
`#networks`, `#networks/register`, `#cases`, `#analytics`, `#analytics/rootcause`, `#analytics/simulation`,
`#fabric`), so the single-file build can be opened straight from disk.

## Moving it to Google Cloud

The data layer is shaped so each file can be replaced by a query without touching the interface.

| Demo piece | Replace with |
| --- | --- |
| `data/tenders.ts`, `ministries.ts`, `governorates.ts` | BigQuery tables and views fed by Pub/Sub and Datastream from ministry systems |
| The Arabic document page and extracted clauses | Document AI for layout and OCR; Gemini on Vertex AI for clause extraction and comparison |
| Name variants in `data/network.ts` | Embeddings and BigQuery vector search for entity resolution across Arabic, Kurdish and Latin scripts |
| Supplier graph and connected groups | Spanner Graph (or BigQuery graph queries) with community detection |
| Supplier risk register (`data/suppliers.ts`) | A supplier-level score table in BigQuery; debarment, sanctions and PEP screening by name matching against the published lists |
| Root cause breakdown (`data/analytics.ts`) | BigQuery ML contribution analysis over the flagged-value fact table (check the current BigQuery ML reference for the model type) |
| Scenario simulation (`data/analytics.ts`) | The same model as a BigQuery table function or a Cloud Run service, calibrated on officer dispositions and case timestamps |
| Scores and drivers in `data/indicators.ts`, `tenders.ts` | SQL rules plus BigQuery ML and Vertex AI models, with per-indicator contributions stored beside the score |
| Upheld-on-review rates in `data/indicators.ts` | Officer dispositions from the case system, joined back to the indicators that opened each case |
| Record coverage in `data/fabric.ts` | Dataplex data-quality scans and feed freshness from the ingestion logs |
| Map values | BigQuery GIS; Google Maps Platform if a basemap is wanted |
| Site-progress indicator | Earth Engine change detection against payment milestones |
| Assistant answers (`data/assistant.ts`) | Gemini on Vertex AI, grounded with SQL and document tools, answering in Arabic or English |
| Agent run and approvals (`data/cases.ts`) | Agent Development Kit agents on Vertex AI Agent Engine, with approvals as tool confirmations |
| Hosting | Cloud Run behind Identity-Aware Proxy, with audit logging |

## Before any client-facing use

- Get permission for the state emblem and the ministry marks, or swap them for approved artwork (see
  *Emblems and logos*). With real insignia on screen the demo can be mistaken for an official system, so
  keep the "Demo data" marker in the bar and the notes on each page.
- The demo has no product name by design. If one is chosen later, it goes in `src/App.tsx` (bar) and
  `src/views/Landing.tsx`.
- Review the ministry scorecard: the order is invented, and a real ministry ranked first can read as a
  claim. Consider reordering it or using placeholder names.
- Supplier and personal names are fictional. Any resemblance to a real company or person is coincidental.
- Have a native speaker review the Arabic, and add Kurdish if the audience needs it.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation.
- Governorate boundaries: Natural Earth as packaged in `datamaps` (MIT). River centre lines: Natural Earth
  (public domain), simplified. Both are for illustration and carry no position on any boundary.
- Emblem and ministry marks: Wikimedia Commons and Arabic Wikipedia, as listed under *Emblems and logos*.
  They remain the property of the Republic of Iraq and its ministries.
- Fonts (Geist, Geist Mono, Readex Pro, Amiri) are bundled through Fontsource under the SIL Open Font
  Licence.
