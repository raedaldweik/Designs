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

`npm run build:single` writes one self-contained HTML file to `dist-single/` (fonts and map data are
inlined, so it opens with no network).

## Design direction

**Sawad.** *Ard al-Sawad*, the black land, is the old name for the alluvial plain between the two rivers.
The demo shows it the way it looks from orbit at night: a dark country with a line of light along the
Tigris and the Euphrates. Everything else stays out of the way of that picture. It is a sibling of the MOFA
crisis demo (near-black, cinematic imagery, glass for floating things, a serif for titles).

- **Colour** — neutral near-black surfaces and ivory type. **Gold is the only accent**: the border of Iraq,
  city lights, hairline rules, the active section. Primary actions are ivory buttons. Red, orange and amber
  appear only as risk, always with a label. Charts use neutral marks unless colour carries identity.
- **Type** — Newsreader (light) for titles and the written brief, Inter for interface and numerals, Amiri
  for Arabic titles and the tender-document facsimile, IBM Plex Sans Arabic for Arabic interface text,
  JetBrains Mono for identifiers.
- **Shell** — a quiet rail on the left and a slim strip on top (lock-up, simulated-data marker, Baghdad
  time, assistant, approvals).
- **Surfaces** — glass only for things that float (panes over the map, decisions, the drawer). Content
  that belongs to a page sits on the page under a hairline rule. Tokens live in `src/styles/base.css`.
- **Imagery** — `assets/geo/iraq-night.jpg` is NASA night-lights imagery over shaded relief, regraded to
  the palette. The map (`components/IraqMap.tsx`) projects it in Web Mercator under real governorate
  boundaries and river centre lines, so pins, flows and the choropleth register exactly.
- **Language** — "leads, not findings". An indicator opens a review; only an officer reaches a conclusion.

## Screens

| Screen | Composition | Purpose |
| --- | --- | --- |
| **Entrance** | Iraq at night, tilted in space, with beams on flagged sites; six ways in | Set the tone; state that the data is simulated |
| **National Oversight** | The night map fills the page; headline figures, priority queue and risk brief float over it | Sense: where the leads are and which can still be paused |
| **Tender File** | Score and countdown, lifecycle timeline, bids, price evidence, the Arabic document, score drivers | Understand: why one tender scored 94 |
| **Supplier Networks** | Force-directed graph of firms, people, addresses and awards; ring detail | Connect: who bids together and wins in turn |
| **Case Desk** | Clock and decisions forward; agent team and run behind; case register | Decide: approve a hold, a letter or a referral |
| **Ministries Brief** | An editorial note (English and Arabic), then the ministry scorecard | Report: the weekly brief for senior readers |
| **Data and Models** | Pipeline, indicator library, models, sources, running-versus-scripted ledger | Trust: how it would be built, and what is real here |

The detailed story runs through one tender, `MOE-2026-T-0417`. Other tenders open a short summary.
The assistant drawer ("Ask Mizan") and the agent run are scripted.

## Where things live

```
src/
  data/        sample data, one file per future table family
  lib/         formatting, map projection, seeded random numbers
  components/  seal, map of Iraq, chart kit, assistant drawer, shared UI
  views/       Landing and the six sections
  styles/      base.css holds the design tokens; one stylesheet per screen
  assets/geo/  governorate boundaries (TopoJSON), night-lights image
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

- Replace the seal and the ministry glyphs with approved emblems, or keep them clearly generic.
- Confirm the name. "Mizan" (the balance) is a working title.
- Review the ministry scorecard: the order is invented, and a real ministry ranked first can read as a
  claim. Consider reordering it or using placeholder names.
- Supplier and personal names are fictional. Any resemblance to a real company or person is coincidental.
- Have a native speaker review the Arabic copy, and add Kurdish if the audience needs it.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation.
- Governorate boundaries: Natural Earth as packaged in `datamaps` (MIT). River centre lines: Natural Earth
  (public domain), simplified. Both are for illustration and carry no position on any boundary.
- Fonts are bundled through Fontsource under their open licences.
