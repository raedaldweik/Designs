# Procurement integrity demo — Republic of Iraq (V2, colour themes)

**Version 2.** The same screens as [`../iraq-procurement-integrity`](../iraq-procurement-integrity) (V1, black
and gold), with the colour moved into themes so a base colour other than black can be chosen. Four are
offered: navy, teal, green and purple. Black is kept in the list for comparison with V1.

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
are inlined, so it opens with no network). Add `?lang=ar` to the address to open it in Arabic, and
`?theme=green` (or `navy`, `teal`, `purple`, `black`) to open it in a given colour.

## Design direction

Iraq the way it looks from orbit at night: a dark country with a line of light along the Tigris and the
Euphrates. Everything else stays out of the way of that picture.

- **Colour** — deep coloured surfaces and ivory type. **Gold is the only accent**: the border of Iraq,
  city lights, the key figure on a page, the active state. Primary actions are ivory pills. Red, orange and
  amber appear only as risk, always with a label. Charts use neutral marks unless colour carries identity.
  The base colour is a theme; see *Colour themes* below.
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
  pills. Colour tokens live in `src/styles/themes.css`; sizes, radii and type in `src/styles/base.css`.
- **Imagery** — `assets/geo/iraq-night.jpg` is NASA night-lights imagery over shaded relief, regraded to
  black and gold and screened over the theme's night colour, so the dark parts of the image take the
  theme. The map (`components/IraqMap.tsx`) projects it in Web Mercator under real governorate
  boundaries and river centre lines, so pins, flows and the choropleth register exactly.
- **Position** — indicators are for review only. An indicator opens a review; conclusions are reached by
  an officer, and letters, holds and referrals are issued only after a named officer approves them.
- **Legibility and access** — checked against WCAG 2.2 AA with an automated scan and a pixel contrast
  measurement, in both languages. No text is below 12 px, map and chart labels included; muted text
  holds 5:1 or better on every surface. Each screen has one `h1`, headings in order, its own browser-tab
  title and a skip control. Map pins are 24 px targets that ease apart where they share a city, and
  governorate names give way to them. Nothing in a list or a figure tile is cut with an ellipsis where
  wrapping would show it.
- **Decisions** — on the case screen no option is selected in advance. The recommendation is labelled
  and its score explained; the approve button stays inactive until the officer chooses.
- **Motion** — a change of view fades in over about 0.2 s and nothing slides or lifts on hover. Reduced
  motion is respected.

## Colour themes

The palette button in the top bar (and on the entrance page) lists the themes. Choosing one changes every
screen at once and is remembered; `?theme=navy`, `teal`, `green`, `purple` or `black` opens the demo in
that colour.

- **Where the colour is.** `src/styles/themes.css` has one block per theme, and every block sets the same
  tokens: page and card colours, the tint laid on surfaces for fills and hairlines, shadow colour, text
  greys, gold, the risk scale and the chart series. No other stylesheet names a surface colour, so a theme
  is a change to that file only. `src/lib/theme.ts` lists the themes for the picker.
- **What stays the same.** Ivory type, gold as the accent, the risk colours and the chart series are shared
  by all themes. Text greys lean slightly toward each theme's hue.
- **Checks.** In each of the four colours, the pixel contrast measurement finds no text below WCAG AA on
  any screen, and the chart series pass the colour-vision separation and 3:1 contrast checks against the
  card colour. In the black theme the screens match V1 apart from the picker button; a comparison of
  screenshots finds no other difference above a few levels of brightness.
- **Settling on one.** Move that theme's block to the top of `themes.css` under `:root`, delete the other
  blocks, and remove `ThemeButton` from `src/App.tsx` and `src/views/Landing.tsx` along with
  `src/lib/theme.ts`.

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
| Red-flag indicator library across the procurement cycle | World Bank GRAS (about 60 main red flags), Open Contracting Partnership guide (73), EU Arachne+ (78 indicators since April 2026), ProZorro (35 automatic indicators), SAS (predefined scenarios and rules) | 24 indicators in six stages, each with its method and upheld rate. Fewer than the leaders; the layout takes more |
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
  lib/          language, colour theme, formatting, map projection, seeded random numbers
  components/   map of Iraq, chart kit, ministry marks, assistant drawer, shared UI
  views/        Landing, the six sections, the tender file, and the three Analytics views
  styles/       themes.css holds the colours, base.css the other tokens; one stylesheet per screen
  assets/geo/   governorate boundaries (TopoJSON), night-lights image
  assets/logos/ state emblem and ministry marks
```

Routes are hash-based (`#oversight`, `#tender` for the worklist, `#tender/MOE-2026-T-0417` for a file,
`#networks`, `#networks/register`, `#cases`, `#analytics`, `#analytics/rootcause`, `#analytics/simulation`,
`#fabric`), so the single-file build can be opened straight from disk.

## Moving it to Google Cloud

The data layer is shaped so each file can be replaced by a query without touching the interface. Product
names and availability below were checked against Google's documentation in December 2026; several
products were renamed during 2026 (Vertex AI is now Gemini Enterprise Agent Platform, Agent Engine is
Agent Runtime, Dataplex Universal Catalog is Knowledge Catalog, BigQuery GIS is "geospatial analytics in
BigQuery"). The full findings, with sources, are in `reports/Google Cloud for procurement integrity.md`
(kept out of git).

| Demo piece | Replace with | State |
| --- | --- | --- |
| `data/tenders.ts`, `ministries.ts`, `governorates.ts` | BigQuery tables and views fed by Pub/Sub and Datastream from ministry systems | Available |
| The Arabic document page and extracted clauses | Document AI for OCR and layout (Arabic print and handwriting are listed); Gemini for clause extraction and comparison. Document AI's generative extractor is documented for English only, and no processor lists Kurdish | Available, Arabic accuracy to be tested |
| Name variants in `data/network.ts` | BigQuery embeddings and vector search to propose candidates, plus matching rules written for Arabic and Latin spellings. Google has no generally available matcher for organisation names | Custom build |
| Supplier graph and connected groups | Spanner Graph, or BigQuery Graph, for the links. Community detection exists only as Spanner Graph algorithms | Links available, algorithms in Preview |
| Supplier risk register (`data/suppliers.ts`) | A supplier-level score table in BigQuery; debarment, sanctions and PEP screening by name matching against the published lists, which are not supplied through Google | Custom build |
| Root cause breakdown (`data/analytics.ts`) | BigQuery contribution analysis (`CONTRIBUTION_ANALYSIS` model with `ML.GET_INSIGHTS`, or `AI.KEY_DRIVERS`) over the flagged-value fact table | Available |
| Scenario simulation (`data/analytics.ts`) | The same model as a BigQuery table function or a Cloud Run service, calibrated on officer dispositions and case timestamps. There is no native what-if product | Custom build |
| Scores and drivers in `data/indicators.ts`, `tenders.ts` | SQL rules plus BigQuery ML boosted trees, with drivers from `ML.EXPLAIN_PREDICT` stored beside the score. Vertex Explainable AI is being retired, so the explanations stay in BigQuery ML | Available |
| Anomalies and trends | `AI.DETECT_ANOMALIES` and `AI.FORECAST` in BigQuery | Available |
| Upheld-on-review rates in `data/indicators.ts` | Officer dispositions from the case system, joined back to the indicators that opened each case | Custom build |
| Record coverage in `data/fabric.ts` | Knowledge Catalog data-quality scans and feed freshness from the ingestion logs | Available |
| Map values | Geospatial analytics in BigQuery; Google Maps Platform tiles and geocoding if a basemap is wanted (address validation does not cover Iraq) | Available |
| Site-progress indicator | Change detection written on Earth Engine imagery against payment milestones | Custom build |
| Assistant answers (`data/assistant.ts`) | Gemini on Gemini Enterprise Agent Platform, grounded with SQL and document tools, answering in Arabic or English with a citation per statement | Available |
| Agent run and approvals (`data/cases.ts`) | Agent Development Kit agents on Agent Runtime, with approvals as tool confirmations (test confirmation support on the chosen session service) | Available |
| Interface | This front end on Cloud Run behind Identity-Aware Proxy, with audit logging. Looker has no Arabic or right-to-left locale, so the custom interface stays | Available |

### Hosting and data residency

Google Cloud has no region, edge site or interconnect in Iraq. The Method page shows the two routes when
its pipeline is switched to "On Google Cloud":

- **Regional cloud.** The Doha region under the Qatar Data Boundary, with encryption keys held outside
  Google. BigQuery, Spanner, Cloud Run and Cloud KMS run there. No Gemini model and no Document AI
  processor is served from a Middle East region, so document reading and drafting would be processed on
  EU endpoints. Google's boundary page and its location pages disagree on this point; confirm it in a
  live console or with Google.
- **In-country.** Google Distributed Cloud in a data centre inside Iraq, connected or air-gapped. Gemini,
  OCR, translation and embeddings are offered there; BigQuery, Spanner and Looker are not, so PostgreSQL
  (AlloyDB Omni) takes their place and the analytics are rebuilt on it.

Two things to settle before design: whether Google will contract with an Iraqi public body directly or
through a partner (Iraq is reported missing from self-service sign-up), and what Iraq's data-governance
framework will require on domestic hosting.

Google sells no procurement-integrity product, and no national red-flag system was found documented on
Google Cloud. The indicator library, the scoring, the matching, the screening and the case workflow are
built for the client; the architecture has precedent, the cloud does not.

## Before any client-facing use

- Get permission for the state emblem and the ministry marks, or swap them for approved artwork (see
  *Emblems and logos*). With real insignia on screen the demo can be mistaken for an official system, so
  keep the "Demo data" marker in the bar and the notes on each page.
- The demo has no product name by design. If one is chosen later, it goes in `src/App.tsx` (bar) and
  `src/views/Landing.tsx`.
- Review the ministry scorecard: the order is invented, and a real ministry ranked first can read as a
  claim. Consider reordering it or using placeholder names.
- Supplier and personal names are fictional. Any resemblance to a real company or person is coincidental.
- Have a native speaker review the Arabic. Arabic and Kurdish are both official languages of Iraq, so plan
  for Kurdish (Sorani) before a federal audience sees it.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation.
- Governorate boundaries: Natural Earth as packaged in `datamaps` (MIT). River centre lines: Natural Earth
  (public domain), simplified. Both are for illustration and carry no position on any boundary.
- Emblem and ministry marks: Wikimedia Commons and Arabic Wikipedia, as listed under *Emblems and logos*.
  They remain the property of the Republic of Iraq and its ministries.
- Fonts (Geist, Geist Mono, Readex Pro, Amiri) are bundled through Fontsource under the SIL Open Font
  Licence.
