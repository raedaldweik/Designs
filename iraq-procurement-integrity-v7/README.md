# Public spending demo — Republic of Iraq (V6)

**Version 6.** A new demo built on V5's look ([`../iraq-procurement-integrity-v5`](../iraq-procurement-integrity-v5)).
V1 to V5 sit in their own folders and are kept as they were.

V5 was an investigation tool: a worklist, case files and decisions for an integrity officer. That is one
use of the data, and a narrow one to open a first meeting with. V6 shows what the same data and AI can
do along the whole path of public money: **budget → tender → contract → payment → what is built.**
It is one solution, not a set of products, and no product or vendor name appears on screen.

All figures, companies, people, projects and documents are invented. The bar says *Demo data* and the
entrance says the system is not an official one.

## Pages

| Page | Capability shown | What a visitor sees |
| --- | --- | --- |
| Entrance | The whole path in one line | Iraq at night with a beam per governorate's projects, the five steps of public money with one figure each, the seven pages, *Start the guided tour* and *Explore on your own* |
| Overview | Joined-up data, agents approved by a person | Five figures for the 2026 investment budget, the projects to watch on a map, paid against plan, paid by ministry, value protected, and the **morning briefing**: four agents ran overnight and drafted five items, each with its sources. A person drops what they disagree with and approves; nothing is sent before that |
| Spending | Forecasting and what-if | *Budget execution* (paid against plan by month, where the gap is, every ministry), *Forecast* (68% by 31 December within 64–71%, what drives it, cash needed January to June 2027) and *What-if* (four policy choices, the effect on year-end execution, cash and projects, with the arithmetic shown) |
| Projects | Progress measured from satellite imagery | A map of delayed and stalled projects by governorate and ten sample projects. A project opens on its site seen from above, month by month, with what the model counted against what was certified and paid; *Compare with June*; *Request a site visit* |
| Tenders | Prices checked against similar purchases | The tenders for review with a price-against-similar column. The tender file keeps V5's evidence tabs; *Bids and prices* opens on the line-by-line benchmark against 2.1 million past price lines |
| Suppliers | Graph analytics | V5's graph of companies, people, addresses, phones and accounts, with each group's projects in delivery, and the register. *Shown for review. A link on its own is not a finding.* |
| Ask | Questions in Arabic or English | A conversation that answers with a sentence, a chart or table, the sources used, the steps taken and where to go next. Ten prepared questions; a typed question is matched to the nearest one, and anything else gets a list of what the demo can answer |
| Data | The foundation the rest stands on | *Sources* (ten government systems, this morning's load and its checks, who may see what), *Reading documents* (an Arabic completion certificate read into fields, one handwritten date sent to a person), *Matching records* (seven spellings of one company joined, with the evidence and a review queue) and *Other uses* (customs, medicine supply, agriculture and citizen services on the same foundation) |

The one person in the demo is a senior analyst who may approve the morning briefing and request site
visits. The bell lists what waits on them.

## Guided tour

The audience is not known in advance, so the demo works two ways: a **guided tour** that a presenter
runs from the entrance (or from *Tour* in the bar), and **free exploration** of every page. The tour has
ten stops, about six minutes, and follows the money:

1. Overview figures: one picture from many systems, refreshed every morning
2. Data sources: ten systems, each kept by its owner, checked at each load
3. Reading documents: Arabic paperwork, typed and handwritten, read into fields
4. Matching records: one company, seven spellings
5. A project from above: 13 pivot units seen, 33 certified, 70% paid
6. Tender prices: each unit price against similar purchases
7. Supplier graph: shared directors, addresses and accounts
8. Forecast: where 2026 spending will land
9. Ask: a question in Arabic answered with a chart and its sources
10. The morning briefing: drafted by agents, sent only when a person approves

Each stop opens its page, lights the part it is about and explains it in two sentences. The arrow keys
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
map data are inlined, so it opens from disk with no network). Add `?lang=ar` to the address to open it
in Arabic.

In the stylesheets, write `-webkit-backdrop-filter` before `backdrop-filter`. The build's minifier keeps
only the last of the pair, and the other order builds a file whose glass has no blur in Chrome, Edge and
Firefox. The development server does not minify, so check a build, not just `npm run dev`.

## Checked

- Every page, in English and Arabic, at 1280 × 720, 1280 × 800, 1366 × 660, 1366 × 768, 1440 × 900,
  1600 × 900 and 1920 × 1080: the page fits the window without scrolling. The tender file is a document
  and scrolls.
- axe-core reports no violations on any page in either language.
- The tour, end to end in both languages at 1280 × 720, 1366 × 768 and 1920 × 1080: every stop lights
  its target and its card sits clear of it.
- Every interface string has an Arabic entry.
- The single-file build opens from disk in both languages with no errors and no network requests.

## Design direction

The look is V5's: a near-black graphite page, glass panels with a hairline edge and a blur, gold as the
only accent, the header blended into the page, a picture behind each page head, the night map of Iraq.
What V6 adds:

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
  App.tsx        the bar, the seven sections, the bell, the tour layer
  data/          sample data: spend.ts (budget, projects, sources, shared by every page), briefing.ts,
                 tour.ts, spending.ts, projects.ts, answers.ts, foundation.ts, and V5's tenders,
                 suppliers and network files
  i18n/          Arabic strings, one file per area
  lib/           language, formatting, routes, the demo clock, the briefing state
  components/    map of Iraq, chart kit, tour, ministry marks, shared UI
  views/         Landing, Overview, Spending, Projects, Tenders, TenderFile, Networks, Ask, DataPage,
                 and a folder per page for its parts
  styles/        theme.css holds the colours, base.css the other tokens; one stylesheet per page
```

Routes are hash-based so the single-file build opens from disk: `#overview`, `#spending`,
`#spending/forecast`, `#spending/whatif?m=moh`, `#projects?status=stalled&m=moch`,
`#projects/PRJ-WA-0418`, `#tender`, `#tender/MOE-2026-T-0417/bids`, `#networks`, `#networks/register`,
`#ask?q=stalled` (a prepared question) or `#ask?t=…` (typed text), `#data`, `#data/reading`,
`#data/matching`, `#data/uses`. The demo clock is fixed at Wednesday 9 December 2026, 10:48 in Baghdad.

## Moving it to Google Cloud

No product name is on screen; this is for the team. Names follow the December 2026 check in V5's README,
where the sources are listed.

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
- Have a native speaker read the Arabic. Arabic and Kurdish are both official languages of Iraq, so plan
  for Kurdish (Sorani) before a federal audience sees it.
- Run the tour once on the room's projector. It was checked down to 1280 × 720.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation.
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
