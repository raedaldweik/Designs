# Procurement integrity demo — Republic of Iraq (V5)

**Version 5.** Built on [`../iraq-procurement-integrity-v4`](../iraq-procurement-integrity-v4) (V4).
V1 (black and gold), V2 (graphite grey), V3 and V4 sit in their own folders and are kept as they were.
V5 keeps V4's look and adds what a ministry would ask for next:

| Part | Change from V4 |
| --- | --- |
| Contracts (new section) | What happens after signature. *Payment queue*: payment requests that carry an indicator and are not yet released, grouped by four checks (payment ahead of progress, value raised by variation orders, bank account changed before payment, duplicate invoice). A row opens the request: bill-of-quantities lines as contracted, invoiced, certified and seen in imagery, the checks run on it, and *Hold this payment*. *Contract monitor*: one contract at a time with paid, certified and imagery progress on one chart, the contract value stepping up with each variation order against the ministry estimate, the variation orders with their reasons, recent payments, advance recovery and retention |
| Tender file | A tender whose contract is in delivery says so in its summary and links to that contract in the monitor |
| Weekly brief | *Print version* on the Analytics brief opens a two-page A4 document on white paper: letterhead, the week's headline and four figures, summary, decisions due, tenders not yet signed, movement this week, contract payments, the ministry table, the basis of the brief and a sign-off block. *Print or save as PDF* prints exactly those two sheets, in the language of the interface |
| Methodology and data | Three tabs instead of one long page: *Indicator library*, *Data coverage*, *Architecture*. An indicator opens its settings: the live threshold on a slider, a back-test on 2026 records (alerts raised, share upheld, review hours a week) for the live and the proposed value, the alert curve, the change-control steps and the version history. *Send for approval* marks the indicator as awaiting approval; nothing changes a live threshold from this screen |
| Empty states | A search or filter that matches nothing shows what happened and a *Clear filters* button (tenders, payment requests, suppliers). The supplier register gained a search box |
| Narrow windows | Checked at 1024, 1280 and 1366 px in both languages. The top bar now holds seven sections: it drops the clock, the shortcut hint, the icons and then the brand text as the window narrows, and the sections scroll sideways below 1240 px. The supplier register sheds bids and awards at 1280 px and win rate at 1090 px; the payment queue drops the contractor column at 1180 px |
| Entrance | Seven cards in one row; on a short window the hero tightens and the cards lose their descriptions so the page still fits a laptop screen without scrolling |
| Arabic terms | Procurement terms were checked against the text of Iraq's public-contract instructions and corrected (see *Arabic*) |
| Built file | Drawers, tooltips, map controls and the entrance cards keep their blur in Chrome, Edge and Firefox. In V4's built file they were see-through there (see *Run*) |

A concept platform for following public procurement across the ministries of Iraq: it scores tenders
against integrity indicators, shows the evidence behind each score, traces links between bidders, and
prepares the paperwork for an officer to approve.

**This is a design demonstration, not an official system.** It has no back end. Every tender, supplier,
person, figure and ranking comes from sample data in `src/data`. Ministry and governorate names are real;
everything attached to them is synthetic. The interface says so on every screen, and the *Methodology and
data* page lists which parts are running and which are scripted.

The platform carries no product name. The bar reads "Republic of Iraq · Procurement integrity platform".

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

In the stylesheets, write `-webkit-backdrop-filter` before `backdrop-filter`. The build's minifier keeps
only the last of the pair, and Chrome, Edge and Firefox ignore the prefixed one, so the other order
builds a file whose glass has no blur there. V4 and earlier have that order on drawers, tooltips, map
controls and the entrance cards; V5 corrects it. The development server does not minify, so this shows
only in a build: check a build, not just `npm run dev`.

## Design direction

Iraq the way it looks from orbit at night: a dark country with a line of light along the Tigris and the
Euphrates. Everything else stays out of the way of that picture.

- **Colour** — a near-black page (`#15171a`) with graphite cards a clear step lighter, and ivory type.
  Cards carry a hairline edge and a soft shadow. **Gold is the only accent**: the border of Iraq, city
  lights, the key figure on a page, the outline on the open section, and the one primary action on a
  screen, which is a gold button. Cream marks what is selected. Red, orange and amber appear only as risk,
  always with a label. Charts use neutral marks unless colour carries identity.
- **Palette** — every colour is a token in `src/styles/theme.css`: page and card greys, the tint laid on
  surfaces for fills and hairlines, shadow, text greys, gold, the risk scale and the chart series. No other
  stylesheet names a surface colour, so the base colour is changed in that one file. The V3 base was
  chosen as a default and has not been signed off.
- **Type** — Geist for interface, titles and numerals; Geist Mono for identifiers; Readex Pro for Arabic.
  Amiri appears only in the facsimile of the tender document. Labels are sentence case, never tracked
  capitals. Page titles are large and tight.
- **Wording** — titles name the thing on the page ("Flagged tenders", "Risk drivers", "Bid analysis",
  "Data coverage by ministry"). No slogans, no questions as headings, no sentences as headlines. Figures
  are written as numerals. Body copy states what is shown and what it is based on.
- **Shell** — the top bar has no surface of its own: the state emblem, "Republic of Iraq" and the
  demo-data marker at the start; the seven sections in the middle, the open one in a gold outline that
  slides; *Ask the assistant* (⌘K / Ctrl+K), the language, pending approvals and the officer at the end.
  At the top of a page it has no fill and no line, so where there is no picture it is simply the page.
  The page's picture runs up behind it and carries its own shade there (`.ph-photo::after`). Once the
  page scrolls, the bar takes the page colour as glass, with a hairline, and blurs what passes under it.
  No side rail.
- **Surfaces** — glass panels with a hairline edge and a soft highlight that follows the pointer: a
  half-transparent fill over a 22 px blur (`--glass`, `--glass-key`, `--glass-blur`), so whatever lies
  behind a panel, the map or a picture, shows through as a soft wash. Corners follow one scale: `--r`
  10 px for workspace panels and drawers, `--r-md` 8 px for figure tiles and secondary containers,
  `--r-sm` 6 px for buttons, fields, navigation and rows, `--r-xs` 4 px for tags and keys. `--pill` is
  kept for status badges, counts and markers only. Figures sit in their own tiles; one tile per page
  carries the gold "key" treatment. Sizes, radii and type tokens live in `src/styles/base.css`.
- **Imagery** — two kinds. The map is real: `assets/geo/iraq-night.jpg` is NASA night-lights imagery
  over shaded relief, regraded to black and gold and screened over the palette's night colour, and
  `components/IraqMap.tsx` projects it in Web Mercator under real governorate boundaries and river centre
  lines, so pins, flows and the choropleth register exactly. The pictures are not: the six files in
  `assets/photos/` (a container port, a civic building, a desert highway, a substation, a hospital-like
  campus, Iraq from orbit) are AI-generated illustrations supplied by the project owner. None shows a
  real site. `data/photos.ts` assigns one to each section and to each ministry's kind of works;
  ministries with no picture of their own (Oil, Water Resources, Industry, Agriculture) fall back to the
  view from orbit. Every picture is decorative, hidden from assistive technology, and fades into the page
  so no text sits on a hard edge. Where one is shown plainly beside a record (the tender file, the tender
  preview) it carries an *Illustrative image* caption, and the entrance says the same for all of them. In
  Arabic a scene is mirrored so its subject stays on the far side from the text; the view from orbit is
  cropped from its lit side instead, because a map is never mirrored. The border drawn on that picture
  is not accurate, so it is used as atmosphere only; the entrance and the overview keep the real map.
- **Position** — indicators are for review only. An indicator opens a review; conclusions are reached by
  an officer, and letters, holds and referrals are issued only after a named officer approves them.
- **Legibility and access** — checked against WCAG 2.2 AA with an automated scan (axe) and a pixel
  contrast measurement on 30 page states in both languages, including every tender-file tab, the three
  case views, the preview drawers, a governorate zoom, an open source record, the payment request, the
  contract monitor, the indicator settings and the printed brief. No text is below 12 px, map and chart
  labels included (the brief's sheets are previewed at 116% so their 7.8 pt small print reads at 12 px
  on screen; below 990 px the sheet drops to paper size), and text meets the AA contrast ratios on every surface, the pictures
  included: text over a picture sits on its faded side or on a plate, and was measured there. Each screen has
  one `h1`, headings in order, its own browser-tab title and a skip control. Drawers trap focus, close on
  Escape and return focus to the row that opened them. Map pins are 24 px targets that ease apart where they share a city, and
  governorate names give way to them. Nothing in a list or a figure tile is cut with an ellipsis where
  wrapping would show it.
- **Decisions** — on the case screen no option is selected in advance. The recommendation is labelled
  and its score explained; the approve button stays inactive until the officer chooses.
- **Motion** — a change of view fades in over about 0.2 s and nothing slides or lifts on hover. Reduced
  motion is respected.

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
- Procurement terms follow the wording of the Instructions for Implementing Public Contracts No. 1 of
  2025 (published in the official gazette, issue 4849, 17 November 2025, replacing No. 2 of 2014) and of
  Ministry of Planning documents: مقدّم العطاء for a bidder, المناقص الفائز for the winner, مجهّز for a
  supplier, إحالة for an award, الكلفة التخمينية for the estimate, لجنة تحليل وتقييم العطاءات for the
  evaluation committee, مدة الاعتراض for the objection period, أمر التغيير for a variation order (the
  2014 text says أمر الغيار, still heard in practice), ملحق العقد for an amendment, السلفة المقدَّمة for
  the advance, الاستقطاعات النقدية for retention, القائمة التجارية for an invoice, معاملة صرف for a payment
  request, and إحالة الملف إلى هيئة النزاهة الاتحادية for a referral. A hold is written التريّث.
  The Commission of Integrity's own site could not be read during the check and the Federal Board of
  Supreme Audit's usage was not consulted, so their terms for referrals and audit findings are unverified.
- The Arabic was written for this demo and has not been reviewed by a native speaker or a procurement
  lawyer. The terminology check narrows that gap; it does not close it.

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
| **Entrance** | Anyone | Iraq at night with beams on flagged sites; seven cards as ways in; the demonstration notice |
| **Overview** | Head of oversight | The night map across the page with five figure tiles, the priority queue and the risk summary floating on it. A governorate, picked on the map or from the list, zooms the map and shows that governorate's share, rank, most frequent indicator and queued tenders. Below: flags by indicator, flagged value by stage, flagged value by ministry, recent alerts |
| **Tenders** | Integrity officer | Three stage tiles (correction possible, hold possible, monitoring and recovery) that filter the worklist: score, tender, ministry, value, primary indicator, available action, case. A row opens a preview drawer with the score, the indicators and the available action |
| **Tender file** | Reviewer | A pinned strip (risk score, contract value, estimated overpayment, time left, *Review and decide*) over five tabs: *Risk overview* (six drivers, financial exposure, recommended actions, four evidence cards), *Procurement timeline*, *Bid analysis*, *Document analysis*, *Bidder relationships*. A driver opens its tab and marks the figure it rests on. Where the contract is in delivery, the summary links to it in *Contracts* |
| **Contracts** | Payment controller | *Payment queue*: three figures (requests screened, flagged and unpaid, value withheld or recovered); four check tiles that filter the list; the requests with contract, contractor, amount, indicator and release date. A row opens the request with its quantity check against the bill of quantities and imagery, and *Hold this payment*. *Contract monitor*: a contract list beside the open contract: five figures from value at signature to progress seen in imagery, paid against certified and seen, the contract value with each variation order, the variation orders, payments, advance recovery and retention |
| **Suppliers** | Investigator | *Networks*: one connected group at a time as a graph of firms, people, addresses and awards. A node keeps its links lit; a link opens its source record (register, reference, match confidence, fields). Group detail, award rotation, link evidence and name matching sit beside it. *Risk register*: every supplier with a score, group, bids, awards, win rate, indicators and screening result; a row opens a preview with the links on record |
| **Cases** | Duty officer | Pending decisions and the nearest deadline; the pipeline with median days per stage; the case queue beside the open case, in three views. *Agent run*: the agents, their hand-offs and tools as a diagram that replays the run. *Decisions*: pending decisions with options, and the review observations. *Audit trail*: every step with who did it and when |
| **Analytics** | Leadership and policy | *Ministry benchmarking*: weekly brief with a *Print version*, four figure tiles, ministry scorecard and profile. *Change analysis*: the change in flagged value between two periods as one tree, from the net change through ministry, procurement method and indicator to supplier group, with change by effect and the largest contributors. *Scenario simulation*: case threshold, reviewers and hold policy against workload, upheld rate, backlog and value protected, with a side-by-side comparison |
| **Weekly brief (print)** | Minister's office | Two A4 sheets on white, outside the app shell: headline and four figures, summary, decisions due this week, tenders not yet signed, movement this week, contract payments, ministries, basis of the brief, sign-off. A side rail holds *Print or save as PDF* and the language |
| **Methodology and data** | Data owner or auditor | *Indicator library*: four rules of use and the 24 indicators across six stages (planning to payment) with how often each was upheld on review; an indicator opens its threshold, back-test, change control and history. *Data coverage*: record types by ministry and the data sources. *Architecture*: processing stages, models and demonstration scope |

The detailed story runs through one tender, `MOE-2026-T-0417`, and its case. Other tenders and cases open
a short summary. A decision taken in *Cases* shows on the tender file. The contract story runs through
`MOCH-2025-C-0731` (five variation orders) and the payment story through request `PR-0418-06` (quantities
against imagery); the other eight requests and three contracts open a shorter view. The back-test behind
each indicator's settings is a smooth illustrative curve (`backtest` in `src/data/indicators.ts`), not a
replay of records. The assistant drawer and the agent
run are scripted. The source records behind network links are generated from the link itself
(`src/data/records.ts`) and stand in for register extracts. The simulation runs a small illustrative model
in the browser (`src/data/analytics.ts`); its assumptions are listed on the page.

The demo clock (`src/lib/now.ts`) starts at Wednesday 9 December 2026, 10:48 in Baghdad on every page load
and runs from there, so "3 days left" matches the 12 December deadline shown beside it.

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
| Payment and invoice monitoring | SAS (its core), GRAS (contract execution flags) | *Contracts*: a pre-release payment queue with four checks, a quantity check against the bill of quantities and imagery, and a per-contract monitor of payments, progress and variation orders. No purchase-order or goods-receipt matching, which SAS covers |
| Alert triage and case management | SAS (case workflows and disposition) | Worklist, case pipeline, pending decisions, activity log |
| Pre-award intervention | Brazil CGU Alice (alerts auditors before award) | The stage split and the hold-before-signature flow are built around it |
| Bid-rigging screens | Korea KFTC BRIAS, OECD screening guidance | Cover-bid pattern, bid rotation, lowest-bidder withdrawal, line-by-line price comparison |
| Learning from reviewer outcomes | Ukraine DOZORRO (model trained on expert assessments) | Upheld-on-review rate per indicator; no retraining loop shown |
| Scenario testing before a rule goes live | SAS Visual Investigator (scenario test results) | Each indicator's threshold has a back-test and a change-control path; the scenario simulation covers case threshold, capacity and hold policy. Writing a new indicator is not shown |
| Root cause or variance analysis | Not advertised by any of the above | Change analysis tab. It attributes a change to its parts; it does not establish a cause, hence the name |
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
  lib/          language, formatting, map projection and zoom, the demo clock, seeded random numbers
  components/   map of Iraq, chart kit, ministry marks, drawers (assistant, previews), shared UI
  views/        Landing, the seven sections, the tender file, the agent run, the three Analytics views,
                the printed brief and the indicator settings drawer
  styles/       theme.css holds the colours, base.css the other tokens; one stylesheet per screen
  assets/geo/   governorate boundaries (TopoJSON), night-lights image
  assets/logos/ state emblem and ministry marks
  assets/photos/ the six illustrative pictures (WebP, 1672 × 941, about 660 KB together)
```

Routes are hash-based (`#oversight`, `#tender` for the worklist, `#tender/MOE-2026-T-0417` for a file,
`#contracts`, `#contracts/monitor`, `#networks`, `#networks/register`, `#cases`, `#analytics`,
`#analytics/rootcause`, `#analytics/simulation`, `#fabric`, `#fabric/data`, `#fabric/architecture`, `#brief`),
so the single-file build can be opened straight from disk. `#analytics/rootcause` is the
Change analysis view; the address was kept so V2 links still open it.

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
| Source record behind a link (`data/records.ts`) | The matched rows themselves, read from the company register, tax, bank and tender tables in BigQuery, with the match confidence from the entity-resolution step | Custom build |
| Supplier risk register (`data/suppliers.ts`) | A supplier-level score table in BigQuery; debarment, sanctions and PEP screening by name matching against the published lists, which are not supplied through Google | Custom build |
| Change analysis breakdown (`data/analytics.ts`) | BigQuery contribution analysis (`CONTRIBUTION_ANALYSIS` model with `ML.GET_INSIGHTS`, or `AI.KEY_DRIVERS`) over the flagged-value fact table | Available |
| Scenario simulation (`data/analytics.ts`) | The same model as a BigQuery table function or a Cloud Run service, calibrated on officer dispositions and case timestamps. There is no native what-if product | Custom build |
| Scores and drivers in `data/indicators.ts`, `tenders.ts` | SQL rules plus BigQuery ML boosted trees, with drivers from `ML.EXPLAIN_PREDICT` stored beside the score. Vertex Explainable AI is being retired, so the explanations stay in BigQuery ML | Available |
| Anomalies and trends | `AI.DETECT_ANOMALIES` and `AI.FORECAST` in BigQuery | Available |
| Upheld-on-review rates in `data/indicators.ts` | Officer dispositions from the case system, joined back to the indicators that opened each case | Custom build |
| Record coverage in `data/fabric.ts` | Knowledge Catalog data-quality scans and feed freshness from the ingestion logs | Available |
| Map values | Geospatial analytics in BigQuery; Google Maps Platform tiles and geocoding if a basemap is wanted (address validation does not cover Iraq) | Available |
| Site-progress indicator | Change detection written on Earth Engine imagery against payment milestones | Custom build |
| Payment queue and contract monitor (`data/contracts.ts`) | Payment requests, certificates, variation orders and bank details from the ministries' finance systems in BigQuery; the four checks as SQL rules run before release; the quantity check joins bill-of-quantities lines to the Earth Engine progress estimate | Custom build |
| Indicator thresholds and back-test (`SETTINGS`, `backtest`) | Thresholds as versioned parameters in Dataform; the back-test as a parameterised BigQuery query over last year's records and officer dispositions; approval recorded before a release | Available |
| Printed weekly brief (`views/Brief.tsx`) | The same page rendered on Cloud Run from the week's BigQuery snapshot, with Gemini drafting the summary for an officer to check | Available |
| Assistant answers (`data/assistant.ts`) | Gemini on Gemini Enterprise Agent Platform, grounded with SQL and document tools, answering in Arabic or English with a citation per statement | Available |
| Agent run and approvals (`data/cases.ts`) | Agent Development Kit agents on Agent Runtime, with approvals as tool confirmations (test confirmation support on the chosen session service). The run diagram reads the agents' trace | Available |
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
- Replace the pictures before a client sees them as anything but placeholders. They are AI-generated,
  show no real site, and the view from orbit has an inaccurate border. Commissioned or licensed
  photography of real Iraqi sites would do more for the demo; keep the captions either way.
- The demo has no product name by design. If one is chosen later, it goes in `src/App.tsx` (bar) and
  `src/views/Landing.tsx`.
- Review the ministry scorecard: the order is invented, and a real ministry ranked first can read as a
  claim. Consider reordering it or using placeholder names.
- Supplier and personal names are fictional. Any resemblance to a real company or person is coincidental.
- Have a native speaker review the Arabic, and someone who works with Iraqi public contracts check the
  terms listed under *Arabic*. Arabic and Kurdish are both official languages of Iraq, so plan for
  Kurdish (Sorani) before a federal audience sees it.
- The printed brief puts the state emblem on a letterhead, and paper travels further than a screen. The
  line "Demonstration document. Not an official record" is printed on both pages: keep it, and do not
  circulate a printed copy outside the team.
- Nobody who does this work has used the demo. Sit an integrity officer and a payment controller in
  front of the worklist, the tender file and the payment queue before the flows are treated as settled.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation.
- Governorate boundaries: Natural Earth as packaged in `datamaps` (MIT). River centre lines: Natural Earth
  (public domain), simplified. Both are for illustration and carry no position on any boundary.
- Pictures in `assets/photos/`: AI-generated illustrations supplied by the project owner, re-encoded as
  WebP and otherwise unchanged. They are not photographs.
- Emblem and ministry marks: Wikimedia Commons and Arabic Wikipedia, as listed under *Emblems and logos*.
  They remain the property of the Republic of Iraq and its ministries.
- Fonts (Geist, Geist Mono, Readex Pro, Amiri) are bundled through Fontsource under the SIL Open Font
  Licence.
