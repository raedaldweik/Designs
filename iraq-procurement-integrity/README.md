# Mizan · ميزان — procurement integrity demo

A concept platform for following public procurement across the ministries of Iraq: it scores tenders
against integrity indicators, shows the evidence behind each score, traces links between bidders, and
prepares the paperwork for an officer to approve.

**This is a design demonstration, not an official system.** It has no back end. Every tender, supplier,
person, figure and ranking comes from sample data in `src/data`. Ministry and governorate names are real;
everything attached to them is synthetic. The interface says so on every screen, and the *Data and Models*
page lists which parts are running and which are scripted.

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
  capitals. Page titles are large and tight, with a quiet second half ("From a scanned page *to an
  explained score*").
- **Shell** — one floating bar: state emblem and name, a capsule of sections with a sliding highlight,
  then *Ask Mizan* (⌘K / Ctrl+K), the language button, approvals and the officer. No side rail.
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

| Screen | Composition | Purpose |
| --- | --- | --- |
| **Entrance** | Iraq at night, tilted in space, with beams on flagged sites; six glass cards as ways in | Set the tone; state that the data is simulated |
| **National Oversight** | The night map fills the page; figure tiles, priority queue and risk brief float over it | Sense: where the leads are and which can still be paused |
| **Tender File** | Score and countdown, lifecycle timeline, bids, price evidence, the Arabic document, score drivers | Understand: why one tender scored 94 |
| **Supplier Networks** | Force-directed graph of firms, people, addresses and awards; ring detail | Connect: who bids together and wins in turn |
| **Case Desk** | Clock and decisions forward; agent team and run behind; case register | Decide: approve a hold, a letter or a referral |
| **Ministries Brief** | A headline, a short written note and four figure tiles, then the ministry scorecard | Report: the weekly brief for senior readers |
| **Data and Models** | Pipeline, indicator library, models, sources, running-versus-scripted ledger | Trust: how it would be built, and what is real here |

The detailed story runs through one tender, `MOE-2026-T-0417`. Other tenders open a short summary.
The assistant drawer ("Ask Mizan") and the agent run are scripted.

## Where things live

```
src/
  data/         sample data in both languages, one file per future table family
  i18n/ar.ts    the Arabic interface strings, keyed by their English text
  lib/          language, formatting, map projection, seeded random numbers
  components/   map of Iraq, chart kit, ministry marks, assistant drawer, shared UI
  views/        Landing and the six sections
  styles/       base.css holds the design tokens; one stylesheet per screen
  assets/geo/   governorate boundaries (TopoJSON), night-lights image
  assets/logos/ state emblem and ministry marks
```

Routes are hash-based (`#oversight`, `#tender/MOE-2026-T-0417`, `#networks`, `#cases`, `#ministries`,
`#fabric`), so the single-file build can be opened straight from disk.

## Moving it to Google Cloud

The data layer is shaped so each file can be replaced by a query without touching the interface.

| Demo piece | Replace with |
| --- | --- |
| `data/tenders.ts`, `ministries.ts`, `governorates.ts` | BigQuery tables and views fed by Pub/Sub and Datastream from ministry systems |
| The Arabic document page and extracted clauses | Document AI for layout and OCR; Gemini on Vertex AI for clause extraction and comparison |
| Name variants in `data/network.ts` | Embeddings and BigQuery vector search for entity resolution across Arabic, Kurdish and Latin scripts |
| Supplier graph and rings | Spanner Graph (or BigQuery graph queries) with community detection |
| Scores and drivers in `data/indicators.ts`, `tenders.ts` | SQL rules plus BigQuery ML and Vertex AI models, with per-indicator contributions stored beside the score |
| Map values | BigQuery GIS; Google Maps Platform if a basemap is wanted |
| Site-progress indicator | Earth Engine change detection against payment milestones |
| Assistant answers (`data/assistant.ts`) | Gemini on Vertex AI, grounded with SQL and document tools, answering in Arabic or English |
| Agent run and approvals (`data/cases.ts`) | Agent Development Kit agents on Vertex AI Agent Engine, with approvals as tool confirmations |
| Hosting | Cloud Run behind Identity-Aware Proxy, with audit logging |

## Before any client-facing use

- Get permission for the state emblem and the ministry marks, or swap them for approved artwork (see
  *Emblems and logos*). With real insignia on screen the demo can be mistaken for an official system, so
  keep the "Demo data" marker in the bar and the notes on each page.
- Confirm the name. "Mizan" (the balance) is a working title.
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
