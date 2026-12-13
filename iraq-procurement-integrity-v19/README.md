# Public Spending Integrity — Republic of Iraq (V19)

**Version 19.** A design demo for the Government of Iraq of what a ministry could build on Google Cloud.
V1 to V18 sit in their own folders and are kept as they were. All tenders, companies, people and figures
are synthetic; the screens do not say so, this file does.

**The use case, in one sentence:** every government contract is checked by AI before the money leaves, and
leadership sees which ones to stop, how much that protects, and whether the work was built.

## The demo, in six clicks

The full talk track, click by click with the words to say, is in [`DEMO-SCRIPT.md`](DEMO-SCRIPT.md).

One contract carries the story: MRI and CT systems for six teaching hospitals, IQD 64.2 bn, due to be
signed on 15 December.

| # | Click | What the room sees | Capability shown |
|---|---|---|---|
| 1 | Overview | IQD 3.92 tn in flagged contracts, IQD 890 bn can still be stopped, IQD 1.31 tn paid for work not seen on site | Structured data: budget, payments, tenders in one place |
| 2 | "MRI and CT contract priced 42% above similar contracts" | The tender opens as a pop-up: why it is flagged, the price against similar contracts, the timeline, the suggested step | Anomaly scoring on tender records |
| 3 | Documents tab | 132 pages of scanned Arabic read by Gemini: the facts in plain words with page numbers, and clause 2.4, which only one of four models meets | Unstructured data: Arabic document understanding |
| 4 | Bidders tab, then Open in Suppliers | The only bidder shares a signatory and a phone with two other companies; the grid shows who bid and who won on each tender | Record matching across company, tax and bid records |
| 5 | Ask Gemini (top bar, any page) | A question in Arabic or English, answered with figures, a chart and its sources | Gemini over the same data |
| 6 | Tenders, price-cap slider; Spending, what-if switches | "What if prices were capped at +10%?": IQD 58.4 bn saved on the tenders not yet signed. Spending shows the year-end forecast move | What-if simulation and forecasting |

Projects closes the loop: payments compared with what satellite images show on site.

## What V19 changes: teal, and a mirrored background in Arabic

Same pages, data, charts and click path as V18.

- **Teal instead of blue.** Every blue (page, panels, bars, lines, icons, glows) is moved to the teal of
  the landscape photograph behind the pages, so the interface and the picture read as one. Champagne,
  amber, green, red and the sand-coloured maps are unchanged.
- **The background mirrors in Arabic.** With the page reading from the right, the photograph is flipped so
  the light sits at the top left (`src/styles/v19.css`). The maps of Iraq are not flipped.

## What V18 changes: plain charts of more than one kind, and the script

Same pages, data, click path and colours as V17.

- **Flagged value by ministry** (Tenders) is now ordinary vertical columns. Click a column to filter the
  list and the what-if; click it again to clear.
- **The price check** in the tender pop-up is three vertical columns (similar contracts, ministry
  estimate, recommended bid) with a dashed line at the price of similar contracts; a bid above it is red.
- **Horizontal bars stay** where the chart is a ranked list of names: spending by ministry, reasons for
  flags, and the Now / Capped pair in the price-cap what-if.
- **`DEMO-SCRIPT.md`** holds the whole demo script: what to click, what to say, a short run, and honest
  answers to the questions the room will ask.

Styles are in `src/styles/v18.css`.

## What V17 changes: the header, and everything answers

Same pages, data and click path as V16, in V15's colours (`src/styles/v17.css`).

- **Header in two rows.** The page's question sits beside the state emblem, followed by the gradient rule;
  the tabs run underneath, with the page's one line of context at the far end. Each page hands its title
  to the bar through `BarHead` (`src/components/BarHead.tsx`), so nothing is repeated in the page.
- **The open tab is a colour, not a bubble.** Cyan text with a thin lit underline that slides between tabs.
- **Colours are V15's again.** Ink-blue page, sky-blue bars, champagne accents, and the country in its own
  sand colour. V16's blue-and-violet family is not used here; from V16 this version keeps only the budget
  dial, the projects ring and the motion (`src/styles/v16.css`).
- **The landscape shows a little more** behind the top of the working pages, in its own colours.
- **Everything answers the pointer.** One readout for the whole app (`src/components/HoverTip.tsx`):
  any element carrying `hint(...)` shows what the figure means on hover or keyboard focus, and says what a
  click will do.
  - Figure strips on every page: hover explains the number, click filters the list, opens the evidence or
    asks Gemini.
  - Overview: the budget dial and its key open the what-if; the ring and map key filter Projects.
  - Tenders: the what-if bars read out; the strip filters to tenders awaiting signature.
  - Tender pop-up: each reason opens its evidence; a document lights the facts read from it and the facts
    light their document; clause-table cells, price bars, timeline steps, bidder checks and the group's
    other tenders all read out or open.
  - Suppliers: the graph key picks out companies, people or shared details; every mark in the grid reads out.
  - Projects: the map keys filter the list; the bar keys explain themselves.
- Code: `src/styles/v17.css`, `src/components/BarHead.tsx`, `src/components/HoverTip.tsx`, `src/App.tsx`
  (bar), `src/views/TenderModal.tsx`, and the figure strips in each view.

## What V16 changes: one colour family, and motion

Same pages, data and click path as V15 (`src/styles/v16.css`).

- **One colour family.** Everything is cyan to blue to violet on near-black navy. Red, amber and green
  appear only where they mean risk, warning and money protected; violet marks payments ahead of the work
  on every page. The gold, orange and brown are gone.
- **The map.** The country is drawn in the same light: relief in blue, border and rivers lit, project
  dots that pulse. On Projects the shading is one hue, brighter where more projects are late.
- **Overview.** "Will the budget be spent?" is a dial (paid, forecast, plan) and "Are projects on track?"
  is a ring with its four figures.
- **Entrance.** The landscape is graded to blue hour to match the pages.
- **Gemini.** One gradient for everything Gemini: the top-bar button, the pop-up button, the page mark and
  the question box.
- **Motion.** Pages rise in, bars and arcs draw, headline figures count up. All of it is off when the
  system asks for reduced motion.
- Code: `src/styles/v16.css`, `src/lib/countup.ts`, `src/views/Overview.tsx` (dial),
  `src/views/overview/parts.tsx` (ring), `src/components/IraqMap.tsx` (tint layer).

## What V15 changes: the look

Same pages, data and click path as V14. Only the visual layer changed (`src/styles/v15.css`).

- **Palette.** The murky green-teal is replaced by deep ink blue. One clean set of accents: sky blue for
  data, amber for value at risk, red for risk, green for money protected, violet for people.
- **Depth.** Coloured light sits behind translucent glass panels. The landscape photograph is on the
  entrance only.
- **Figures strip.** Bare coloured icons and larger numbers, no boxed tiles.
- **Charts.** Thicker bars with a gradient and a soft glow. Card titles are small capitals with the
  accent bar.
- **Tenders table.** The risk score is a badge and the status is a pill.
- **Supplier graph.** One colour per kind of thing: companies blue, people violet, shared details amber.

## What V14 changes

- **Fraud is back at the centre.** Page titles are the questions leadership asks: Where is public money at
  risk? Which contracts need a second look? Who is behind the companies that win? Is the work being built?
- **Header.** The government mark with "جمهورية العراق / Republic of Iraq". The platform name is gone.
- **Readable figures.** One strip of five figures per page, coloured icons, white labels.
- **Quiet background.** The landscape stays on the entrance only; the working pages are a dark dashboard
  surface, and the Gemini page has no picture at all.
- **Tenders.** 40 flagged tenders with filters for period, name or number, ministry, reason, risk level,
  status and value; sortable columns; three charts that also filter the table; the price-cap what-if.
- **Tender pop-up.** A row opens a pop-up over the page, not a new page, with three tabs: Summary,
  Documents, Bidders.
- **Gemini on every page.** "Ask Gemini" in the top bar opens a chat panel with questions suited to the
  page; it can be expanded to the full Gemini page.
- **Suppliers.** The prose panel is replaced by data: four connected groups, the picture of one group with
  each link named (same address, same account, owner), and a grid of who bid and who won on each tender.
- Code: `src/styles/v14.css`, `src/components/Head14.tsx`, `src/views/Tenders.tsx`,
  `src/views/TenderModal.tsx`, `src/views/GeminiDock.tsx`, `src/views/Suppliers.tsx`,
  `src/data/tenderList.ts`, `src/views/tenders/detail.ts`.

## Run it

```bash
npm install
npm run dev
```

`npm run build:single` writes one self-contained file to `dist-single/index.html`.

## V13 (what this version builds on)

### What V13 changes: less is more

**Who it is for:** national leadership, not investigators. The demo is one drill-down, from the country to
one contract:

| Step | Page | Question it answers |
|---|---|---|
| 1 | Overview | How is the 2026 budget doing, and what needs attention today? |
| 2 | Spending | Will the budget be spent by 31 December? |
| 3 | Projects | Is the work actually being built? |
| 4 | Tenders | Which contracts need a second look? |
| 5 | One tender | Why is this one flagged: the reasons, the price, what happened and when |
| 6 | Its documents | What do the tender documents say, in plain words? |
| 7 | Suppliers | Who is behind the companies that win? |
| 8 | Gemini | Ask anything. |

- **Lighter containers.** Every panel on every page is the same translucent teal glass over the landscape.
  The near-black panels are gone, including on the Overview and the Gemini chat.
- **One page pattern.** A question as the title, one line under it, three figures, then two or three cards
  with one chart or one list each. Nothing else.
- **Six tabs:** Overview, Spending, Projects, Tenders, Suppliers, Gemini. **Documents is no longer a tab.**
- **What Documents is for.** Nobody at this level reads 132 pages of scanned Arabic. Gemini reads them and
  the page shows three things: the documents read, what they say in plain words (each fact with its page),
  and the one thing that stands out: clause 2.4 is met by only one of four MRI models, and the only bidder
  is that model's sole distributor. It opens from the tender (`#tender/MOH-2026-T-1162/documents`); old
  `#documents` links land there.
- **Tenders.** Three figures (checked, flagged, awaiting signature), why tenders are flagged (one bar
  chart), the price-limit what-if (one slider), and the list of flagged tenders. A row opens the tender.
- **One tender.** Three cards: why it is flagged, the price against the ministry estimate and similar
  contracts, and what happened and when. Three links below: the documents, the bidder's connections, Gemini.
- **Suppliers.** Four connected groups on the left, the picture of one group in the middle (companies and
  what they share, nothing else), and on the right what connects them and their tenders.
- **Spending and Projects** keep their charts and lose their breadcrumbs, footers and extra links.
- Code: `src/styles/v13.css` (the glass and the page pattern), `src/views/Tenders.tsx`,
  `src/views/TenderPage.tsx`, `src/views/Suppliers.tsx`, `src/views/tenders/plain.ts`; Arabic in
  `src/i18n/ar-v13.ts`. The old tender file, Documents page and supplier inspector are removed.

## V12 (what this version builds on)

**Who uses it:** leadership at the Prime Minister's Office, Finance and Planning, and the audit bodies.
**What data they have:** budget and payments, the investment project register, tender and contract records,
the company registry, scanned Arabic tender documents, satellite images.
**The story follows the money, one question per tab:**

| Tab | Question |
|---|---|
| Overview | How is the 2026 budget doing? |
| Spending | Will the 2026 budget be spent by 31 December? (the what-if lives here) |
| Projects | Is the work actually being built? |
| Tenders | Which contracts need a check before signing? |
| Suppliers | Who is behind the companies that win? |
| Documents | What do the tender documents actually say? |
| Gemini | Ask anything. |

- **Spending and Projects are tabs again,** so the what-if is no longer hidden.
- **Back button.** Clicking through from one page to another (for example Oil on the Overview) shows
  "Back to Overview" in the top bar; using the tabs does not.
- **Plain words.** Each page title is its question, with one or two sentences saying what it shows and why.
  "Pre-signature" and "approval" wording is gone: "Not yet signed", "Check before the contract is signed".
- **Overview rebuilt.** Four plain figures (budget, paid so far against plan, likely paid by 31 December,
  projects stalled) with no icons or chips; "Needs attention today" lists three items, each linking to the
  page that explains it; the lower row asks three questions with simple charts: *Will the budget be spent?*
  (one bar: paid, likely, plan for today), *Are projects on track?*, *Contracts to check before signing*.
  The sector donut and the forecast chart are gone. Flatter panels; the background keeps V10's brightness.
- **Documents opens on its finding:** Clause 2.4 fits only one MRI model, and the only bidder is that
  model's sole distributor. The documents read are listed below it.
- Code: `src/App.tsx` (tabs, Back), `src/views/Overview.tsx`, `src/styles/v12-overview.css`. Arabic in
  `src/i18n/ar-v12.ts`.

## V11 (what this version builds on)

V11 is V10 cut down for an executive audience.

- **Five tabs:** Overview, Tenders, Suppliers, Documents, Gemini. Data and Architecture are gone; Ask and
  Agents are one tab, **Gemini**. Old links to those pages land on Gemini.
- **Removed from the screens:** the guided tour, the notifications bell, the "Demo data" pill, the
  synthetic-data and "How it's built" footers, the technology chips, the query buttons and the review notes
  at the foot of panels.
- **Gemini.** Opens on a welcome, one large box and four suggested questions. Once asked it becomes one
  card the height of the screen: a thin title bar with *New chat*, the conversation, and a one-line box. Each
  answer shows the agents working live (Coordinator, Data, Price, Documents, Registry, Analyst, Governance),
  then the answer, figures, chart, sources, links, a folded "Agent reasoning" trace with the SQL, and a
  short footer (agents, steps, MB, seconds). The page never scrolls.
- **Overview.** A dark scrim over the landscape, solid panels instead of frosted glass, type a sixth
  smaller, and each governorate lights up under the pointer with its tooltip.
- **Tenders.** The price dot-strip is replaced by a **what-if simulator**: pick T-1162, the tenders before
  signature, or the whole worklist; set how far above the comparable price a price may go (0 to +40%); see
  what would not be paid, and the bid against the limit and the comparable price. At 0% T-1162 gives the
  IQD 19.0 bn shown elsewhere.
- **Tender files fit one screen.** A compact head; the open section scrolls inside its own area.
- Code: `src/views/Ask.tsx`, `src/views/chat/Message.tsx`, `src/views/tenders/WhatIf.tsx`, and
  `src/styles/v11-*.css`. Arabic in `src/i18n/ar-v11.ts`.

## V10 (what this version builds on)

V10 is V9 with one page rebuilt: **Ask is now a chat page**, in the style of a general-purpose AI assistant.

- **One glass surface, no history.** The page's name sits on the landscape (gold eyebrow, title, one line);
  under it a single frosted panel with a champagne hairline holds the conversation. *New chat* in the header
  starts again. A new chat opens on a greeting, a large box, four suggested questions as cards with an icon
  tile, and six chart requests as chips with an icon each.
- **One column of messages.** The question on the right; the answer on the left with its figures, a chart or
  table (with a Chart/Table switch), a caveat, numbered sources, links into the other pages, Copy and Replay,
  and follow-up questions under the last answer.
- **"How this was answered"** stays collapsed under each answer once it is written: the steps, the tables
  chosen, the SQL and the job (rows, MB, seconds). While an answer is being prepared the steps appear live.
- **Ask anything.** A new chat opens on a large box with four example questions and a row of chart requests.
  Typed questions, in Arabic or English, are read in the browser (`src/views/chat/engine.ts`): 18 measures
  (budget, paid share, year-end forecast, projects delayed or stalled, tender value, single-bid share, risk
  index and others) by ministry, governorate or month, top N, thresholds, comparisons of ministries, a
  profile of one ministry or governorate, the tender worklist and any worklist tender by number. Each answer
  is drawn from the demo data with a bar, line or table and the BigQuery SQL that would produce it. Questions
  that ask whether someone is corrupt get a note that the platform flags things to review and does not decide.
- **Honest labels.** The prepared T-1162 answer is played back from a script; typed questions are answered
  from the demo data in the browser. Nothing calls Google Cloud.
- Ask buttons in the tender file and the worklist start a conversation about that tender.
- Code: `src/views/Ask.tsx`, `src/views/chat/` (`engine.ts`, `store.ts`, `Message.tsx`, `Lines.tsx`),
  `src/styles/v10-chat.css`, Arabic in `src/i18n/ar-v10-chat.ts`. The V9 workspace files were removed.

## V9 (what this version builds on)

V8 put frosted glass on every page and followed a sprinkler-irrigation contract in Wasit. V9 takes a
reviewer's critique of it: too much glass, too much on each page, and a storyline that did not show what
the platform is for. V9 is narrower and each page has one job:

- **The Overview sells the vision.** The national picture and a morning briefing drafted overnight.
- **Documents sells Gemini.** Arabic tender documents read into fields that cite their page and line, and a
  clause compared with four datasheets.
- **Data sells BigQuery.** The lineage, the tables, the price query with its result and job, record
  matching, and one query as each role sees it.
- **Ask sells conversational analytics.** A question asked in Arabic, answered as a workspace that
  assembles itself step by step.
- **Agents sells agentic AI.** A coordinator and five agents compile an assessment, with an execution
  trace and checked citations; a person decides.

### What V9 changes

- **Three surfaces, not one.** Frosted glass only for headline figures, briefing cards and selected insights;
  a smoked, nearly solid teal for tables, documents and detailed analytics; an open canvas with no box for
  maps, graphs and agent orchestration (`src/styles/v9.css`).
- **One background, shown in measure.** The same landscape on every page, fully visible on the entrance and
  the Overview, a trace at the top of the working pages, and dimmed behind documents, the supplier graph and
  the agents (`body[data-bg]`, set by `App.tsx`).
- **The storyline.** One tender followed across every page: `MOH-2026-T-1162`, MRI and CT systems for six
  teaching hospitals, Ministry of Health (`src/data/imaging.ts`, which every page reads).
- **Google Cloud named where it does work.** Each technology moment carries a chip with the product and what
  the demo really does there: *Live* (a real call; none yet), *Simulated* (played back from a script),
  *Prepared in advance* (computed beforehand from the synthetic data) or *Proposed* (not built). No product
  artwork.
- **An Architecture page** for a technical audience (see *Pages*).
- **Removed:** the Wasit irrigation storyline and its imagery from the main demo, the entrance's country
  cutout with beams and six cards, the photographs behind the supplier graph, and the Overview's "largest
  gap to verify", which other pages contradicted.
- Spending and Projects remain, out of the main navigation (`#spending`, `#projects`).

### The storyline

T-1162 has one bid, from Lamassu Medical Systems, out of 7 registered suppliers: IQD 64.2 bn against a
ministry estimate of IQD 52.0 bn. Priced line by line against 9 comparable supply contracts from 2024 to 2026,
the bid is 42% above the median unit prices, IQD 19.0 bn more (MRI 46%, CT 39%, five-year maintenance 73%).
Clause 2.4 of the Arabic specification asks for a 71 cm bore and a coil connector built into the patient
table: of four 1.5 T models on the market (fictional Models A to D) only Model A meets it, and Lamassu is
Model A's sole distributor in Iraq. A request to accept 70 cm was declined on 22 October. One person signs for
Lamassu and for two firms, Nimrud and Ashur, that bid against it on two earlier imaging tenders; Nimrud and
Ashur list the same phone and did not bid this time. The objection period closes on 10 December and signature
is planned for 15 December. The agents' assessment `PA-1162-01` recommends asking the committee to justify the
prices and clause 2.4 before signature.

Every one of these is an indicator for review. The demo never says a named company or person did wrong: a
difference in price is a question for the committee, and a link on its own is not a finding.

All figures, companies, people, hospitals and documents are invented. Manufacturers are Models A to D. The
bar says *Demo data* and the entrance says the system is not an official one.

## Pages

| Page | What a visitor sees | Google Cloud, as shown |
| --- | --- | --- |
| Entrance | *National Data & AI Platform*, one visual, two sentences on what it is, *Start the guided tour* and *Explore the platform* | Named in one line at the foot |
| Overview | Four figures for the 2026 investment budget, spending by ministry, the map of Iraq with projects by status, the **morning briefing** (drafted overnight by agents, waiting for approval; it leads with the T-1162 assessment and clause 2.4), budget execution, allocation by sector, the project portfolio and *Price check before signature* (T-1162, IQD 19.0 bn above 9 comparable contracts) | — |
| Tenders | **Procurement intelligence** on top: every worklist tender's price against comparable contracts, and the T-1162 card (before signature, +42%, bid against estimate and comparable prices). The worklist beneath on a solid panel, in larger type. The tender file for T-1162: risk overview, timeline with the clarification, the five price lines against their medians, clause 2.4 in Arabic with Models A to D, the bidder's relationships and the six spellings of its name | BigQuery, prepared; the query opens from the price chart |
| Suppliers | A dedicated graph canvas (no photographs, no boxed labels) with four groups, medical imaging first, and a wide inspector: what links the firms, the tenders between them, entity resolution for the bidder (6 spellings, 97%), and each link's source record. The register is a second view in the same frame | BigQuery Graph, prepared; the GQL query and its rows |
| Documents | The six documents of the T-1162 file. A facsimile of each page in Arabic or English beside the fields read from it; each field cites its document, page and lines, with its confidence, and the field and its region light each other. Four fields go to a person to confirm. *Structured output* shows the instruction, schema and JSON. *Clause 2.4 compared with Models A to D*: the clause, a matrix of requirements against the four datasheets, and three findings with citations | Document AI and Gemini, prepared |
| Ask | A chat page. The first conversation is the lead question, asked in Arabic: how much higher the MRI and CT prices in T-1162 are than comparable contracts, answered with figures, a chart of each price line against its comparable range, sources, links and follow-ups, with “How this was answered” (steps, tables, SQL) collapsed beneath. A new chat takes any question about spending, tenders, suppliers or projects in Arabic or English and answers it with a chart or table from the demo data | Conversational Analytics API and Gemini, simulated; BigQuery, prepared |
| Agents | Assessment `PA-1162-01`. An open canvas of the coordinator, the document, price, registry and graph agents and the writer, with the hand-offs between them; an execution trace of 26 spans with each call's input, query, output and sources; the assessment with 14 citations checked, the options for the reviewer, and *Approve* or *Return to analyst*. Opens on the finished assessment; *Replay* runs it again | Agent Development Kit and Agent Runtime, simulated |
| Data | *Lineage* from sources to pages, with the specification and the bid followed through it; *Tables and query*: 4 datasets and 16 tables, the price query and its result and job; *Matching*: six spellings of one company and the identifiers that join them; *Access and audit*: one query as each role sees it (rows filtered, names and accounts masked, one role denied), the row-access policy, policy tags and the audit log | BigQuery and Knowledge Catalog, prepared; IAM, proposed |
| Architecture | How it would run: five lanes from sources to use (Datastream and Cloud Storage; Document AI, Gemini and entity resolution; BigQuery, BigQuery Graph and Knowledge Catalog; the Conversational Analytics API, ADK and Agent Runtime, Cloud Run), each of five paths lit on demand, the guards across every lane (IAM, VPC Service Controls, Cloud KMS, Cloud Audit Logs), the five moments shown in the demo, who may see what, how an answer stays within access, where it runs, what the demo is, and what changes before a government service. It scrolls as a document | All proposed |
| Spending, Projects | Kept from V8, out of the main navigation | — |

The one person in the demo is a senior analyst who may approve the morning briefing and the assessment. The
bell lists what waits on them. Each page head also keeps V8's *How it's built* drawer.

## Guided tour

A presenter runs it from the entrance or from *Tour* in the bar. Ten stops follow T-1162; each card names the
Google Cloud product at work there, with its state:

1. Overview figures: the 2026 investment budget, as of this morning
2. Morning briefing: drafted overnight, waiting for approval (ADK, simulated)
3. Tenders: prices against comparable contracts; T-1162 is the furthest above (BigQuery, prepared)
4. The tender file: each price line against past contracts (BigQuery, prepared)
5. Documents: clause 2.4 against four models (Gemini, prepared)
6. Data: one query over the national record (BigQuery, prepared)
7. Ask: asked in Arabic, answered in a conversation (Conversational Analytics API, simulated)
8. Suppliers: three firms, one signatory (BigQuery Graph, prepared)
9. Agents: five agents, one assessment (ADK, simulated)
10. Architecture: how it would run on Google Cloud

The arrow keys move between stops (reversed in Arabic) and Escape ends the tour. A visitor can click around
during the tour; *Return to this stop* brings them back.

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
map data are inlined, so it opens from disk with no network; about 6.7 MB). Add `?lang=ar` to the address
to open it in Arabic.

In the stylesheets, write `-webkit-backdrop-filter` before `backdrop-filter`. The build's minifier keeps
only the last of the pair, and the other order builds a file whose glass has no blur in Chrome, Edge and
Firefox. The development server does not minify, so check a build, not just `npm run dev`.

## Checked

- 21 routes (every page, the T-1162 file's tabs, the Documents, Data and Supplier views, Spending, Projects)
  in English and Arabic at 1366 × 768 and 1920 × 1080, and the one-screen pages also at 1366 × 660 and
  1600 × 900: no errors, and each working page fits the window. The tender file and Architecture are
  documents and scroll. The Overview scrolls by about 56 px at 1366 × 660, where its layout stops shrinking
  to keep text legible; there its briefing shows two rows.
- axe-core reports no violations on any route in either language.
- The tour, end to end, in both languages at 1366 × 768 and 1920 × 1080: every stop lights its target. At
  1366 × 768 the price lines (stop 4) and the architecture lanes (stop 10) are as wide as the window, so the
  card sits over their edge.
- Every interface string has an Arabic entry (`window.__missing` is empty on every route).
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
- **Illustrative pictures are marked.** The satellite scenes and the document facsimiles are drawn and
  carry *Illustrative* or *synthetic* notes.

What V9 holds to:

- **One storyline.** Every page tells part of T-1162 with the same figures, read from `data/imaging.ts`.
- **A centrepiece per page,** so the pages do not read as a set of identical dashboards: the map and
  briefing on the Overview, the price field on Tenders, the graph on Suppliers, the facsimile on
  Documents, the query on Data, the conversation on Ask, the canvas and trace on Agents.
- **The surface follows the content:** glass for a figure or an insight, solid for anything read closely,
  no box for a canvas.
- **Simulated and prepared, said so.** Every product chip carries its state, and confidence figures are
  illustrative.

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
  App.tsx        the bar, the sections, the background setting, the bell, the tour layer
  data/          sample data: imaging.ts (the T-1162 storyline every page reads), platform.ts (the
                 Architecture page), agentrun.ts (the scripted assessment run), documents.ts (fields read),
                 foundation.ts (tables, lineage, matching, roles, audit), answers.ts, network.ts, tenders.ts,
                 tenderRecords.ts, spend.ts and projects.ts (budget and projects), briefing.ts, tour.ts,
                 architecture.ts (the How it's built drawer)
  i18n/          Arabic strings, one file per area; ar-v9*.ts hold V9's
  lib/           language, formatting, routes, the demo clock, the briefing state
  components/    map of Iraq, chart kit, tour, tech chips (tech.tsx), the How it's built drawer, shared UI
  views/         one file per page, and a folder per page for its parts
  styles/        theme.css and base.css hold the tokens, v9.css the surfaces and backgrounds, then one
                 stylesheet per area
```

Routes are hash-based so the single-file build opens from disk: `#overview`, `#tender`,
`#tender/MOH-2026-T-1162/{bids,doc,parties,process}`, `#networks?ring=imaging`, `#networks/register?s=lam`,
`#documents`, `#documents/bid?f=bid.security`, `#documents/compare`, `#ask?q=imaging` (a prepared question) or
`#ask?t=…` (typed text), `#agents` (`#agents?play=1` runs it), `#data`, `#data/tables`, `#data/matching`,
`#data/governance`, `#architecture`, and `#spending`, `#projects`. The demo clock is fixed at Wednesday
9 December 2026, 10:48 in Baghdad.

## Moving it to Google Cloud

Products are named on screen where they do visible work, each with its state, and on the Architecture
page; nothing in the demo calls a service. The *How it's built* drawer still shows this mapping page by page
from `src/data/architecture.ts`. Names follow the December 2026 check in V5's README, where the sources are
listed.

The proposed first step is three services working for real on the client's own project: BigQuery running the
price query, Gemini reading the specification, and one ADK agent, on Cloud Run.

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
| Ask | The Conversational Analytics API over the governed BigQuery tables, answering in Arabic or English with its SQL and sources | Available; Arabic quality to be tested |
| Morning briefing | Agent Development Kit agents on Agent Runtime, one per area, drafting overnight; sending is a tool that waits for a person's approval | Available |
| Procurement assessment | Agent Development Kit: a coordinator and five agents whose tools read the documents (Document AI), price the bid (BigQuery), resolve the bidder (BigQuery) and query the graph (BigQuery Graph); Agent Runtime keeps the trace; Gemini drafts the assessment with citations; nothing is sent before a person approves | Available; the agents and their tools are a custom build |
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
  scenes and the document facsimiles are drawn. Keep the *Illustrative* captions.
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
