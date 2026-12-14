# Public Spending Integrity — Republic of Iraq (V20)

**Version 20: the working one.** V1 to V19 were front-end designs with their figures written into the
page. V20 keeps the V19 look and puts a real backend behind it: a database, the checks that run on it, an
API, and an AI assistant that answers by querying that database. V1 to V19 sit in their own folders and
are kept as they were.

All tenders, companies, people and figures are synthetic. They are generated from a fixed seed, so every
deployment holds the same rows. The screens do not say so; this file does.

**The use case, in one sentence:** every government contract is checked by AI before the money leaves, and
leadership sees which ones to stop, how much that protects, and whether the work was built.

## What is live in V20

| On screen | What happens behind it |
| --- | --- |
| Headline figures on every page | Counted from the database when the app opens (`/api/bootstrap`). |
| Tenders list | All 1,204 flagged tenders, filtered, searched, sorted and paged by the server. All 12 ministries and all 18 reasons are in the filters. |
| Tender pop-up | Read from the database for any tender. The checks are run again as it opens (“Re-checked now · 5 of 5 found”). The Bidders tab lists the real bids. |
| “Record this step” | Saved with the time and the officer, kept after a reload, and can be undone; both go to the audit trail. |
| Price what-if on Tenders | Recomputed by the server over the tenders not yet signed, for the filters in force. |
| Suppliers search | Finds any of the 63,000 companies: what it shares with other companies, every tender it bid on. |
| Assistant (its own page and the pop-up on every page) | A language model with eleven tools over the database: SQL (read-only), tender and company look-ups, document search, linked groups, projects, both what-ifs. It shows each step as it works, then figures, a chart or table, sources and the SQL it ran. |

Still prepared rather than computed: the four pictured supplier groups and their graphs, the sample of
projects with drawn satellite scenes, the document facsimiles, and the spending projection on the page
(the assistant uses the server's version of the same model).

### The assistant, and what it is called

The assistant runs on the Claude API, as asked. Because of that the screens no longer say “Gemini”: they
say **Assistant** and **Ask AI**, so nothing on screen names a model that is not the one answering. If you
want a name beside live answers, set `MODEL_LABEL`. The architecture page still describes Google Cloud as
the proposed platform. Swapping the model provider is contained in `backend/services/llm_client.py` and
`backend/services/agent.py`.

Without `ANTHROPIC_API_KEY` everything else still works, and the assistant answers from a simpler
analysis built into the page. `/api/health` says which mode is running.

## The data

`backend/scripts/generate_data.py` builds `backend/data/procurement.sqlite` (about 77 MB, not committed)
from `backend/data/seed.json` and a fixed random seed:

- 18,420 tenders across 12 ministries, 66,508 bids, 63,000 companies
- 3,615 risk flags on 1,204 tenders, from 24 indicators in `backend/services/risk.py`: 13 are rules computed
  from the raw rows, 11 are signals loaded as if from a document reader, a registry matcher and a payments
  system. Running the checks on the data finds exactly the flags stored with it
- 9 groups of connected companies, found from shared directors, owners, addresses, phones and accounts
- 4,180 projects, 214 of them paid ahead of the work seen
- 96,400 documents (1.9 million pages) with 9,826 searchable passages in Arabic and English

The story tenders from earlier versions (the MRI and CT tender, the Basra substations, the pumping
stations) are in the database with the same numbers as before.

## Run it

Two terminals. Python 3.11 or newer, Node 20 or newer.

```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then put your key in .env
uvicorn main:app --port 8000
```

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173, /api goes to port 8000
```

The first start builds the database (under a minute). Add `?lang=ar` for Arabic.

One process instead of two: `npm run build` in `frontend`, then the backend serves the built app at
`http://localhost:8000`.

`npm run build:single` still makes one self-contained HTML file (`frontend/dist-single/index.html`). Opened
from disk it has no backend, so it shows the bundled sample, as V19 did.

### Settings (`backend/.env`, or the service's variables)

| Variable | Default | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | empty | The key for live answers. Without it the assistant uses the built-in analysis. |
| `MODEL` | `claude-opus-5-5` | The model that answers. |
| `EFFORT` | `medium` | How hard the model works on each answer: `low`, `medium` or `high`. |
| `MODEL_LABEL` | empty | A name to show beside live answers. Empty shows none. |
| `FORCE_SCENARIOS` | off | `1` makes the suggested questions use their prepared answers even with a key: a safety net for a live demo. |
| `LLM_PROVIDER` | `auto` | `none` turns the model off even if a key is set. |
| `LLM_HTTP_TIMEOUT_MS` | `60000` | Time allowed for one model call. |

## Deploy on Railway

Same shape as G_Health: one `Dockerfile` (stage one builds the front end, stage two is the Python backend,
which builds the database and serves both) and `railway.toml` with a health check on `/api/health`.

1. New service from this repository. Set **Root Directory** to `iraq-procurement-integrity-v20`.
2. Add the variable `ANTHROPIC_API_KEY`.
3. Deploy. Open `/api/health`: `"mode": "live-assistant"` means the key was picked up.

Recorded steps are kept in `backend/data/runtime.sqlite` inside the container, so a redeploy clears them.
Attach a volume at `/app/backend/data` to keep them; the database is rebuilt there on first start.

## Where things live

```
backend/
  main.py                 app, start-up, serves the built front end
  routers/data.py         every page's data, the what-ifs, recorded steps, audit trail
  routers/chat.py         the assistant, streamed line by line
  services/store.py       the two databases
  services/risk.py        the checks: 13 rules and 11 loaded signals
  services/tenders.py     list, filters, one tender
  services/insights.py    projects, companies, linked groups, document search
  services/whatif.py      the price cap and the spending scenario
  services/tools.py       the assistant's tools and their input checks
  services/agent.py       the assistant: instructions, tool loop, the reply the page draws
  services/llm_client.py  model settings
  scripts/generate_data.py, scripts/vocab.py, data/seed.json
frontend/
  src/lib/api.ts          the one place the pages talk to the backend
  src/views/              the pages; tenders/live.ts and chat/store.ts hold the live wiring
Dockerfile, railway.toml
DEMO-SCRIPT.md            what to click and what to say
```

API, for reference: `GET /api/health`, `/api/bootstrap`, `/api/tenders`, `/api/tenders/{id}`,
`/api/projects`, `/api/projects/{id}`, `/api/suppliers/search`, `/api/suppliers/groups`,
`/api/suppliers/{id}`, `/api/documents/search`, `/api/whatif/price-cap`, `/api/actions`, `/api/audit`;
`POST /api/spending/scenario`, `/api/actions`, `/api/chat`; `DELETE /api/actions/{id}`,
`/api/chat/{session}`.

## Checked

- API: every endpoint, in both languages, against the numbers the pages show.
- Assistant: the full tool loop (several tools in one turn, bad tool input, a refused request, a cut-off
  answer, an unreachable model, a follow-up question) against a stand-in model, and in the browser on the
  Assistant page and the pop-up. **It has not been run against the real Claude API from here**, because
  no key was available; the first real answer will be on your deployment.
- Front end: type-check and build; every page at 1366 × 768, 1920 × 1080 and 1366 × 660 in English and
  Arabic for overflow and accessibility; the built app served by the backend with no key.
- Deployment: the image's build steps were run by hand in a clean folder. The image itself was not built
  here (no Docker daemon).

## Emblems and logos

`frontend/src/components/ministry.tsx` shows a ministry's own mark on an ivory plate. A PNG named after the ministry id
in `frontend/src/assets/logos/` is picked up automatically; a ministry with no file shows the state emblem.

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


## Before any client-facing use

- Get permission for the state emblem and the ministry marks, or swap them for approved artwork (see
  *Emblems and logos*). With real insignia on screen the demo can be mistaken for an official system, and
  the screens do not say that the data is invented: say so when you present it, and do not leave a public
  link to it lying around.
- Every figure is invented, but the ministries are real. A ministry shown furthest behind plan, or with
  the most stalled projects, can read as a claim. Consider reordering or using placeholder names.
- Supplier, contractor and personal names are fictional. Any resemblance to a real company or person is
  coincidental.
- The section pictures are AI-generated illustrations supplied by the project owner, and the satellite
  scenes and the document facsimiles are drawn. Keep the *Illustrative* captions.
- The assistant's answers come from a language model reading invented data. It can be wrong; the SQL and
  the sources under each answer are there so that a claim can be checked.
- Have a native speaker read the Arabic. Arabic and Kurdish are both official languages of Iraq, so plan
  for Kurdish (Sorani) before a federal audience sees it.
- Run the script once on the room's projector, with the key set, before the meeting.

## Credits

- Night lights and relief: NASA Black Marble (VIIRS) and Blue Marble, served by NASA GIBS. Public domain;
  NASA asks for credit. The image is regraded and is not a current observation. The Overview's daylight map
  (`frontend/src/assets/geo/iraq-day.webp`) is Blue Marble shaded relief, cropped to Iraq and lightly graded.
- Background (`frontend/src/assets/photos/terrain.webp`): supplied by the project owner, re-encoded as WebP and otherwise
  unchanged.
- Governorate boundaries: Natural Earth as packaged in `datamaps` (MIT). River centre lines: Natural Earth
  (public domain), simplified. Both are for illustration and carry no position on any boundary.
- Pictures in `frontend/src/assets/photos/`: five AI-generated illustrations supplied by the project owner,
  re-encoded as WebP and otherwise unchanged; they are not photographs. `orbit.webp` is rendered from
  the map artwork (NASA night-lights imagery and the Natural Earth boundary) and replaces an earlier
  AI-generated view whose border was wrong.
- Emblem and ministry marks: Wikimedia Commons and Arabic Wikipedia, as listed under *Emblems and logos*.
  They remain the property of the Republic of Iraq and its ministries.
- The satellite scenes on the Projects page and the completion certificate on *Reading documents* are
  drawn in code for the demo. They are not imagery or documents of any real site or contract.
- Fonts (Geist, Geist Mono, Readex Pro, Amiri) are bundled through Fontsource under the SIL Open Font
  Licence.
