# Public spending demo — Republic of Iraq (V8)

**Version 8.** V7 ([`../iraq-procurement-integrity-v7`](../iraq-procurement-integrity-v7)) in a new look: deep
teal glass and sage over a landscape at dusk, with champagne and sandstone for what to act on. The pages, data
and functions are V7's. V1 to V7 sit in their own folders and are kept as they were.

What V8 changes:

- **The landscape.** The background is the owner's picture of terrain at dusk, shown as supplied: no overall
  darkening and no grain on the Overview. Where text sits on it, a local gradient and the glass's blur keep
  it legible.
- **Frosted glass.** Panels are a translucent gradient (`rgba(190, 205, 195, 0.13)` to `rgba(15, 34, 38,
  0.72)`) behind a 24 px blur, with a thin edge, an inset highlight, a soft shadow and 10 px corners.
- **The Overview, recomposed** from the owner's reference (`src/views/Overview.tsx`,
  `src/views/overview/parts.tsx`, `src/styles/overview8.css`): the page's name and description at the top
  left, four headline figures beside them, spending by ministry, a large map of Iraq in natural colour with
  the projects as dots, the morning briefing as three short rows and a full-width *Review full briefing*,
  then budget execution, allocation by sector, the project portfolio and the largest gap to verify. Sizes
  are set in units of the reference (1671 × 941) so 1366 × 768 and 1920 × 1080 keep its proportions.
- **The map in daylight.** On the Overview the country is NASA Blue Marble relief in natural colour, with a
  light shadow, thin governorate lines and shaded layers at lower strength.
- **Off the Overview,** with their content kept elsewhere: the list of projects to watch (now the dots on
  the map), *Value protected*, the ask box and the forecast and paid-ahead figures (now in the briefing,
  the execution chart, the map legend and the figure tooltips).

The other pages take the new colours and glass but keep V7's layout; they are next.

V7, which V8 keeps, was a focused revision of V6. Features were frozen after it.

V5 was an investigation tool: a worklist, case files and decisions for an integrity officer. That is one
use of the data, and a narrow one to open a first meeting with. From V6 on, the demo shows what the same
data and AI can do along the whole path of public money: **budget → tender → contract → payment → what is
built.** It is one solution, not a set of products, and no product or vendor name appears on screen
outside the *How it's built* drawer.

V7 follows **one contract across every page**: sprinkler irrigation in Wasit (`PRJ-WA-0418`). Certificate 6
of 1 December lists 33 of the 40 pivot units as installed; imagery of 7 December shows 13 running. By value,
70% is paid, 68% certified and 31% seen built, a gap of about IQD 3.7 bn, and payment request `PR-0418-06`
(IQD 900 million) waits for release. The demo calls this a payment–progress gap to verify, never a finding:
an installed pivot that is not running shows no irrigated circle, and buried pipework cannot be seen from
above. The next step is a site visit. The figures live in `src/data/story.ts`, which every page reads.

What V7 changed from V6:

- **Overview.** The morning briefing leads with the Wasit item and links to the agent review.
- **Agents**, a new page: the review of `PR-0418-06` on an orchestration canvas, ending in an Arabic
  briefing for a person to approve. The run is simulated on synthetic data.
- **Ask** is an analytical workspace: one answer builds a map, a ranked table, charts, figures and its
  sources, with *Start an agent review*.
- **Data** opens on a source-to-output flow that can be clicked into, with an inspector and *Follow the
  Wasit certificate*.
- **Spending** is one page around an interactive projection with what-if levers (V6 had three tabs).
- **Projects** shows the 7 December scene after certificate 6 of 1 December, labels shares *by value* and
  calls the difference a *gap to verify*.
- **Entrance** shows six capabilities.
- **How it's built.** Each page has a discreet drawer that separates what the demo implements from what is
  proposed on Google Cloud, marked *Not connected*.
- Accuracy and confidence figures are marked *Illustrative*.

All figures, companies, people, projects and documents are invented. The bar says *Demo data* and the
entrance says the system is not an official one.

## Pages

| Page | Capability shown | What a visitor sees |
| --- | --- | --- |
| Entrance | The whole path in one line | Iraq at night with a beam per governorate's projects, six capabilities (joining data, reading documents and imagery, forecasting, connections, questions, agents) with one figure each, *Start the guided tour* and *Explore on your own* |
| Overview | Joined-up data, agents approved by a person | Four figures for the 2026 investment budget (budget, paid to date, active projects, stalled projects), spending by the seven largest ministries, a map of Iraq with the projects by status and two governorate layers, and the **morning briefing**: four agents ran overnight and drafted five items, each with its sources; three show on the page and *Review full briefing* opens them all, where a person drops what they disagree with and approves. Nothing is sent before that. Below: budget execution with the forecast range, allocation by sector, the project portfolio and the largest gap to verify (Wasit) |
| Spending | Forecasting and what-if | One page around the share of the budget paid: paid against plan by month, then the forecast to 31 December (68%, within 64–71%) as a fan. Four levers (release certificates waiting over 30 days, hold payments until imagery confirms works, re-tender or close stalled projects, move allocation) bend the forecast and the cash needed January to June 2027 live, with the arithmetic in *How it adds up* and every ministry below |
| Projects | Progress measured from satellite imagery | A map of delayed and stalled projects by governorate and ten sample projects, paid and seen built *by value*. A project opens on its site seen from above, scene by scene; the Wasit contract opens on 7 December, after certificate 6 of 1 December, with paid, certified and seen built by value, the *payment–progress gap to verify*, *Compare with July*, suggested next steps and a link to the agent review |
| Tenders | Prices checked against similar purchases | The tenders for review with a price-against-similar column. The tender file keeps V5's evidence tabs; *Bids and prices* opens on the line-by-line benchmark against 2.1 million past price lines |
| Suppliers | Graph analytics | V5's graph of companies, people, addresses, phones and accounts, with each group's projects in delivery, and the register. *Shown for review. A link on its own is not a finding.* |
| Ask | Questions in Arabic or English | An analytical workspace that one answer assembles: headline figures, a map, a ranked table, charts, the sources used and the steps taken. The lead example, asked in Arabic, is which projects are more than 60% paid but less than 40% complete in imagery: 41 projects in 11 governorates, Wasit irrigation first, with *Start an agent review*. Eleven prepared questions; a typed question is matched to the nearest one, and anything else gets a list of what the demo can answer |
| Agents | Agents that check a payment, approved by a person | The review of payment request `PR-0418-06` on an orchestration canvas: a coordinator hands the checks to a document, an imagery, a finance and a registry agent; each shows the tool calls it made and the sources it read; a reconciliation sets the findings side by side (two to verify, one with a person, one with nothing adverse). It ends in a briefing in Arabic (or English) recommending a site visit, waiting for a person to approve. *Simulated run on synthetic data*; it can be replayed and any step selected |
| Data | The foundation the rest stands on | *Data flow* (ten government systems through ingestion, quality checks, document reading and company matching into one joined record and on to every page; each source, step and page can be selected and opens in an inspector; *Follow the Wasit certificate* traces certificate 6 from its scan to the pages that use it), *Reading documents* (the Arabic certificate read into fields, the handwritten received date sent to a person), *Matching records* (seven spellings of one company joined, with the evidence and a review queue) and *Other uses* (customs, medicine supply, agriculture and citizen services on the same foundation) |

The one person in the demo is a senior analyst who may approve the morning briefing and the agent review,
and request site visits. The bell lists what waits on them.

Each page head has a small *How it's built* button. Its drawer says what the demo does (the interface,
working offline in both languages) and what is simulated on that page, then lists the services proposed
for it, marked *Not connected* (the mapping under *Moving it to Google Cloud* below). It is the only place
in the demo that names products.

## Guided tour

The audience is not known in advance, so the demo works two ways: a **guided tour** that a presenter
runs from the entrance (or from *Tour* in the bar), and **free exploration** of every page. The tour has
nine stops, about six minutes, and follows the Wasit contract:

1. Overview figures: the 2026 investment budget, joined from many systems, as of this morning
2. Spending projection: where spending will land, and how a lever bends the forecast
3. Data flow: ten government systems, one record; follow the Wasit certificate
4. Reading documents: certificate 6 read from the scan, the handwritten date sent to a person
5. The project from above: 13 of 40 pivot units running; by value 70% paid, 31% seen built
6. Supplier graph: connections no single record shows
7. Ask: one question in Arabic, answered as a map and a ranked table, with its figures and sources beside
   them
8. Agents: five agents check payment request `PR-0418-06` (simulated)
9. The briefing in Arabic, waiting for a person's approval

Each stop opens its page, lights the part it is about and explains it in two or three sentences. The arrow keys
move between stops (reversed in Arabic) and Escape ends the tour. A visitor can click around during the
tour; *Return to this stop* brings them back.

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

`npm run build:single` writes one self-contained HTML file to `dist-single/` (fonts, logos, pictures and
map data are inlined, so it opens from disk with no network; about 4.6 MB). Add `?lang=ar` to the address
to open it in Arabic.

In the stylesheets, write `-webkit-backdrop-filter` before `backdrop-filter`. The build's minifier keeps
only the last of the pair, and the other order builds a file whose glass has no blur in Chrome, Edge and
Firefox. The development server does not minify, so check a build, not just `npm run dev`.

## Checked

- Every page, in English and Arabic, at 1280 × 720, 1366 × 660, 1366 × 768 and 1920 × 1080: the page
  fits the window without scrolling and logs no errors. The tender file is a document and scrolls. The
  Overview scrolls by about 56 px at 1366 × 660 rather than squeeze its panels; at the other sizes it fits
  and no panel clips or fades its content.
- axe-core reports no violations on any page in either language.
- The tour, end to end in both languages at 1280 × 720, 1366 × 768 and 1920 × 1080: all nine stops light
  their target and the card sits clear of it.
- Every interface string has an Arabic entry.
- The single-file build opens from disk in both languages with no errors and no network requests.

## Design direction

In V8 the graphite becomes deep teal glass over the landscape, and the single gold accent splits in two:
sage for what was paid or is on course (it still sits in the `--gold` tokens, so V7's rules carry over) and
champagne and sandstone for actions and the marks that name things. Red, amber and orange keep their
meaning. The rest of this section is V7's and still holds.

The look was V5's: a near-black graphite page, glass panels with a hairline edge and a blur, gold as the
only accent, the header blended into the page, a picture behind each page head, the night map of Iraq.
What V6 added, and V7 keeps:

- **Gold and greys in charts.** Paid is gold; certified, plan and comparisons are greys; seen built is
  ivory. Red, orange and amber still mean severity and nothing else.
- **Plain titles.** Pages and panels are named for what they hold (*Paid against built*, *Price
  benchmark*, *Morning briefing*). The capability is named once, small, in the tour card.
- **For review, not a finding.** A price above the range, a link between companies or a gap between paid
  and built opens a question. The demo never says a named company did wrong.
- **A person approves.** Agents draft, a person sends. The briefing, site visits and newer imagery wait
  for the analyst; the matching queue and the handwritten date wait for a person.
- **Illustrative pictures are marked.** The satellite scenes, the certificate and the *Other uses*
  drawings carry *Illustrative* captions.

What V7 adds:

- **One storyline.** Every page tells part of the Wasit contract with the same figures.
- **A centrepiece per page,** so the pages do not read as a set of identical dashboards: the map on the
  Overview, the projection on Spending, the scenes on Projects, the price evidence on Tenders, the graph on
  Suppliers, the workspace on Ask, the canvas on Agents, the flow on Data.
- **By value.** A share next to a unit count says *by value*: 13 of 40 units running is not 31%.
- **Illustrative and simulated, said so.** Accuracy and confidence figures carry *Illustrative*; the agent
  run says *Simulated run on synthetic data*.

## Arabic

The **العربية / English** button switches the whole interface, the data, the charts and the tour.
Arabic is laid out right to left.

- The language is fixed for a page load. The button stores the choice and reloads with `?lang=ar` or
  `?lang=en`, so a link can open the demo in either language.
- `tr('English text')` looks an interface string up by its English text in the dictionaries in
  `src/i18n/` (one per area). `L(en, ar)` holds a pair inline and is used by the sample data.
- The map, chart axes and identifiers such as tender numbers are not mirrored. Numerals stay Western,
  months use the Iraqi names, amounts read `186.4 مليار د.ع`.
- Procurement terms follow V5's check against the Instructions for Implementing Public Contracts No. 1 of
  2025 (see V5's README). The Arabic in the new pages was written for this demo and has not been read by
  a native speaker.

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

## Where things live

```
src/
  App.tsx        the bar, the eight sections, the bell, the tour layer
  data/          sample data: spend.ts (budget, projects, sources, shared by every page), story.ts (the
                 Wasit figures every page reads), agentrun.ts (the scripted agent review),
                 architecture.ts (the How it's built drawer), briefing.ts, tour.ts, spending.ts,
                 projects.ts, answers.ts, foundation.ts, and V5's tenders, suppliers and network files
  i18n/          Arabic strings, one file per area
  lib/           language, formatting, routes, the demo clock, the briefing state
  components/    map of Iraq, chart kit, tour, ministry marks, the How it's built drawer, shared UI
  views/         Landing, Overview, Spending, Projects, Tenders, TenderFile, Networks, Ask, Agents,
                 DataPage, and a folder per page for its parts
  styles/        theme.css holds the colours, base.css the other tokens; one stylesheet per page
```

Routes are hash-based so the single-file build opens from disk: `#overview`, `#spending` (V6's
`#spending/forecast` and `#spending/whatif` open the same page), `#projects?status=stalled&m=moch`,
`#projects/PRJ-WA-0418`, `#tender`, `#tender/MOE-2026-T-0417/bids`, `#networks`, `#networks/register`,
`#ask?q=exposure` (a prepared question) or `#ask?t=…` (typed text), `#agents?run=wasit` (add `&play=1` to
start the run), `#data`, `#data/reading`, `#data/matching`, `#data/uses`. The demo clock is fixed at Wednesday 9 December 2026, 10:48 in Baghdad.

## Moving it to Google Cloud

No product name is on screen outside the *How it's built* drawer, which shows this mapping page by page
from `src/data/architecture.ts`, marked *Not connected*. Names follow the December 2026 check in V5's
README, where the sources are listed.

| Demo piece | Built with | State |
| --- | --- | --- |
| Ten sources joined each morning (`data/spend.ts` `SOURCES`, `data/foundation.ts`) | Datastream and Pub/Sub from ministry systems into BigQuery, Dataform for the joins, Knowledge Catalog data-quality scans for the four checks | Available |
| Access by role, every query logged | IAM with BigQuery row- and column-level security and data masking; Cloud Audit Logs | Available |
| Overview figures and map | BigQuery views; geospatial analytics in BigQuery for the governorate layer | Available |
| Year-end forecast and its range | `AI.FORECAST` in BigQuery, or BigQuery ML `ARIMA_PLUS` per ministry, on six years of payments | Available |
| What-if | A BigQuery table function or a Cloud Run service over the forecast; there is no native what-if product | Custom build |
| Progress from imagery | Earth Engine for scenes and change over time; a detection model trained for each kind of works. Sentinel-2 at 10 m sees pivots and road works; buildings and units need commercial imagery at about 50 cm, bought separately | Custom build |
| Price benchmark | Past price lines in BigQuery, matched to new lines with text embeddings in Arabic and English, adjusted for region and date | Custom build on available parts |
| Supplier graph | Spanner Graph or BigQuery Graph for the links; community detection only as Spanner Graph algorithms | Links available, algorithms in Preview |
| Reading Arabic documents | Document AI OCR and layout (Arabic print and handwriting are listed), Gemini for field extraction; low-confidence fields to a person | Available, Arabic accuracy to be tested |
| Record matching | BigQuery embeddings and vector search to propose candidates, rules written for Arabic and Latin spellings, a review queue | Custom build |
| Ask | Gemini on Gemini Enterprise Agent Platform with SQL tools over the governed tables, answering in Arabic or English with its sources | Available |
| Morning briefing | Agent Development Kit agents on Agent Runtime, one per area, drafting overnight; sending is a tool that waits for a person's approval | Available |
| Agent review of a payment | Agent Development Kit: a coordinator and four agents whose tools read documents, scenes, payments and the registry; Agent Runtime keeps the trace shown on the canvas; Gemini drafts the Arabic briefing; sending waits for a person's approval | Available; the agents and their tools are a custom build |
| Interface | This front end on Cloud Run behind Identity-Aware Proxy. Looker has no Arabic or right-to-left locale, so the custom interface stays | Available |

### Hosting and data residency

Google Cloud has no region, edge site or interconnect in Iraq. There are two routes; V5's Method page shows them when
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

Google sells no public-spending or procurement-integrity product. The forecasts, the progress model on
imagery, the price benchmark, the record matching and the agents are built for the client from the
pieces above; the architecture has precedent, the cloud does not.

## Before any client-facing use

- Get permission for the state emblem and the ministry marks, or swap them for approved artwork (see
  *Emblems and logos*). With real insignia on screen the demo can be mistaken for an official system, so
  keep the *Demo data* marker in the bar and the note on the entrance.
- Every figure is invented, but the ministries are real. A ministry shown furthest behind plan, or with
  the most stalled projects, can read as a claim. Consider reordering or using placeholder names.
- Supplier, contractor and personal names are fictional. Any resemblance to a real company or person is
  coincidental.
- The section pictures are AI-generated illustrations supplied by the project owner, and the satellite
  scenes and the certificate are drawn. Keep the *Illustrative* captions.
- Accuracy and confidence figures are illustrative and the agent run is scripted. Keep the *Illustrative*
  and *Simulated* labels.
- Have a native speaker read the Arabic. Arabic and Kurdish are both official languages of Iraq, so plan
  for Kurdish (Sorani) before a federal audience sees it.
- Run the tour once on the room's projector. It was checked down to 1280 × 720.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation. The Overview's daylight map
  (`assets/geo/iraq-day.webp`) is Blue Marble shaded relief, cropped to Iraq and lightly graded.
- Background (`assets/photos/terrain.webp`): supplied by the project owner, re-encoded as WebP and otherwise
  unchanged.
- Governorate boundaries: Natural Earth as packaged in `datamaps` (MIT). River centre lines: Natural Earth
  (public domain), simplified. Both are for illustration and carry no position on any boundary.
- Pictures in `assets/photos/`: five AI-generated illustrations supplied by the project owner,
  re-encoded as WebP and otherwise unchanged; they are not photographs. `orbit.webp` is rendered from
  the map artwork (NASA night-lights imagery and the Natural Earth boundary) and replaces an earlier
  AI-generated view whose border was wrong.
- Emblem and ministry marks: Wikimedia Commons and Arabic Wikipedia, as listed under *Emblems and logos*.
  They remain the property of the Republic of Iraq and its ministries.
- The satellite scenes on the Projects page and the completion certificate on *Reading documents* are
  drawn in code for the demo. They are not imagery or documents of any real site or contract.
- Fonts (Geist, Geist Mono, Readex Pro, Amiri) are bundled through Fontsource under the SIL Open Font
  Licence.
