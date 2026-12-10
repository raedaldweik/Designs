# Procurement integrity demo — Republic of Iraq

A concept platform for following public procurement across the ministries of Iraq: it scores tenders
against integrity indicators, shows the evidence behind each score, traces links between bidders, and
prepares the paperwork for an officer to approve.

**This is a design demonstration, not an official system.** It has no back end. Every tender, supplier,
person, figure and ranking comes from sample data in `src/data`. Ministry and governorate names are real;
everything attached to them is synthetic. The interface says so on every screen, and the *Method and Data*
page lists which parts are running and which are scripted.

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
  capitals. Page titles are large and tight, with a quiet second half ("What is checked, *and how far
  to trust it.*").
- **Shell** — one floating bar: state emblem, a capsule of sections with a sliding highlight, then the
  *Assistant* (⌘K / Ctrl+K), the language button, approvals and the officer. No side rail.
- **Surfaces** — rounded cards (20 px) with a hairline edge and a soft highlight that follows the pointer.
  Figures sit in their own tiles; one tile per page carries the gold "key" treatment. Chips and filters are
  pills. Tokens live in `src/styles/base.css`.
- **Imagery** — `assets/geo/iraq-night.jpg` is NASA night-lights imagery over shaded relief, regraded to
  the palette. The map (`components/IraqMap.tsx`) projects it in Web Mercator under real governorate
  boundaries and river centre lines, so pins, flows and the choropleth register exactly.
- **Language** — "leads, not findings". An indicator opens a review; only an officer reaches a conclusion.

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

| Screen | Reader and question | What is on it, in order |
| --- | --- | --- |
| **Entrance** | Anyone: what is this? | Iraq at night with beams on flagged sites; six cards as ways in; the simulated-data notice |
| **Overview** | Head of oversight: how much is at risk, where, and what can still be stopped? | Five figure tiles, the priority queue, the night map, the brief on the selected tender; then indicator mix, **flagged value by stage**, value by ministry, latest signals |
| **Tenders** | Integrity officer: what needs a second look today? | Three stage tiles (can be corrected, can be paused, monitor and recover) that filter a worklist: score, tender, ministry, value, main concern, what can be done, case |
| **Tender file** | Reviewer: why this one, how much, and what now? | **Why it is flagged** (six drivers, each linked to its evidence), **what is at stake** (possible overpayment against benchmark and estimate), **what can be done** (the three prepared actions and their status); then the evidence in four numbered sections: process, bids, document, bidders |
| **Suppliers** | Investigator: who is really behind the bids? | Force-directed graph of firms, people, addresses and awards; ring detail, rotation and name matching |
| **Cases** | Duty officer: what is waiting for my decision? | Decisions pending and the nearest deadline; the pipeline with median days per stage; a queue of cases beside the open case: decisions, what the review found, and the record of how the review was done |
| **Ministries** | Leadership: how do the ministries compare? | A headline, a short written note and four figure tiles, then the ministry scorecard |
| **Method and Data** | Data owner or auditor: what is checked, and how far can it be trusted? | Four rules of use; the sixteen indicators with how often each was upheld on review; which record types each ministry sends; sources; then how it is built and the running-versus-scripted ledger |

The detailed story runs through one tender, `MOE-2026-T-0417`, and its case. Other tenders and cases open
a short summary. A decision taken on the case desk shows on the tender file. The assistant drawer and
the agent run are scripted.

## Where things live

```
src/
  data/         sample data in both languages, one file per future table family
  i18n/ar.ts    the Arabic interface strings, keyed by their English text
  lib/          language, formatting, map projection, seeded random numbers
  components/   map of Iraq, chart kit, ministry marks, assistant drawer, shared UI
  views/        Landing, the six sections, and the tender file
  styles/       base.css holds the design tokens; one stylesheet per screen
  assets/geo/   governorate boundaries (TopoJSON), night-lights image
  assets/logos/ state emblem and ministry marks
```

Routes are hash-based (`#oversight`, `#tender` for the worklist, `#tender/MOE-2026-T-0417` for a file,
`#networks`, `#cases`, `#ministries`, `#fabric`), so the single-file build can be opened straight from disk.

## Moving it to Google Cloud

The data layer is shaped so each file can be replaced by a query without touching the interface.

| Demo piece | Replace with |
| --- | --- |
| `data/tenders.ts`, `ministries.ts`, `governorates.ts` | BigQuery tables and views fed by Pub/Sub and Datastream from ministry systems |
| The Arabic document page and extracted clauses | Document AI for layout and OCR; Gemini on Vertex AI for clause extraction and comparison |
| Name variants in `data/network.ts` | Embeddings and BigQuery vector search for entity resolution across Arabic, Kurdish and Latin scripts |
| Supplier graph and rings | Spanner Graph (or BigQuery graph queries) with community detection |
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
