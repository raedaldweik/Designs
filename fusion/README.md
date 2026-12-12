# FUSION · National Watch Center

An Arabic-first national open-source intelligence watch center for the
Government of Iraq, with an English toggle. Four pages:

1. **Global Watch** – live map of Iraq, a watchlist of consolidated
   developments with verification status, evidence and status filters, layers
   and a seven-day timeline.
2. **Fusion Studio** – one intelligence question, its evidence library, and one
   canvas with four views (imagery comparison, knowledge graph, timeline,
   quantitative analysis), findings with citations, evidence limitations and
   the analyst's verdict.
3. **Briefings** – the daily national brief built only from reviewed findings,
   in Arabic and English, with human approval and PDF export. Earlier briefs
   open from the list.
4. **Digital Assistant** – a chat with a supervisor and five specialist agents
   (reporting, imagery, structured data, verification, briefing). It keeps
   recent conversations, streams each agent step as it happens, takes typed or
   spoken questions in Arabic or English and can read answers aloud. Answers
   come with charts, a map, citations that open the cited source, drafts
   queued for the analyst, a collapsible agent trace and a full-trace view
   (every tool call, what went in, what came out, token usage). "Ask the
   assistant about this" on the watch map opens the same chat.

The site walks two cases: a recycled image presented as a new fire near Basra
(Case A), and a claimed 75% fall in Al-Hammar Marshes surface water (Case B).

Everything on screen responds: filters, legend and summary figures narrow the
watchlist; evidence items, graph nodes, timeline events, chart tiles and agent
steps point at each other; citations lead to their sources; answers from the
assistant link to the page they are about.

The assistant never decides. It can queue a verdict review, a collection
request or a brief entry as a draft; confirming a verdict and approving a
brief stay with the analyst in Fusion Studio and Briefings.

## Run it

```bash
npm install
npm run dev:api  # the assistant API on http://localhost:8080
npm run dev      # the site on http://localhost:5174 (proxies /api to :8080)
```

Production build and server (what the container runs):

```bash
npm run build
npm start        # serves dist/ and the API on $PORT (default 8080)
```

Requires Node 20 or newer.

## The assistant

One Node process serves the site and the assistant API.

| Route | What it does |
| --- | --- |
| `GET /api/health` | Liveness, plus which model the assistant resolved and its start-up self-test |
| `GET /api/scenarios?lang=ar\|en` | The suggested questions, and whether a model is configured |
| `POST /api/chat` | One chat turn, streamed as newline-delimited JSON: `step` events while agents work, `delta` text as the answer is written, then one `final` with the answer, trace, charts, citations, drafts and usage |

The browser sends the language, the current case and brief state and the last
turns of the conversation with every question, so the server keeps no session.

**Without model credentials** the six suggested questions still run in full:
each is a scripted run of the real tools, with the same steps, charts,
citations and drafts. A typed question is routed to the closest of those runs
when its subject is recognised; otherwise the assistant says that free-form
chat needs the model credentials.

**With credentials** every question, typed or suggested, goes to the live
agents: a function-calling supervisor that delegates to the five specialists,
each with its own tools over the same records the pages show. If the model is
overloaded or stalls the server switches to the next model in its list, and if
the live run fails altogether a suggested question falls back to its scripted
run.

Set these on the server (Railway → service → Variables). Keys never reach the
browser.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | Use Gemini through the Gemini API |
| `ANTHROPIC_API_KEY` | Use Claude through the Anthropic API |
| `LLM_PROVIDER` | `auto` (default: Claude if its key is set, otherwise Gemini), `gemini`, `anthropic` or `none`. Set `gemini` to stay on Gemini when both keys are present |
| `MODEL` | Pin one model. Default: the newest Gemini Flash the key can use, or `claude-opus-5-5` |
| `MODEL_LABEL` | Name shown under answers when using Claude |
| `THINKING_LEVEL` | `LOW` (default), `MEDIUM` or `HIGH` |
| `FORCE_SCENARIOS` | `1` keeps suggested questions on their scripted runs even with a key |
| `CHAT_RATE_PER_MINUTE` | Questions per minute per address (default 30) |
| `CHAT_MAX_CONCURRENT` | Questions answered at once (default 12) |
| `AGENT_STALL_SECONDS`, `AGENT_TURN_DEADLINE_SECONDS`, `LLM_HTTP_TIMEOUT_MS` | Watchdog limits (40 s, 150 s, 45 s) |

Notes:

- With Claude, the server-side refusal fallback is enabled on the models that
  support it.
- Vertex AI service-account sign-in is not included; use a Gemini API key.
- Voice input and spoken answers use the browser's speech features. Chrome and
  Edge support both; where a browser lacks them the microphone says so.
- The live-model path has been exercised against stand-in model servers that
  speak the two APIs, not yet against a real key. Check `/api/health` after
  adding a key: it reports the resolved model and the self-test result.

## Deploy on Railway

The folder is self-contained: `Dockerfile` builds the site and runs
`server.js`, which serves the site and the assistant API on `0.0.0.0:$PORT`.

1. New service → deploy from this GitHub repository.
2. In the service settings set **Root Directory** to `fusion`. Railway then
   finds the `Dockerfile` there and builds it.
3. Generate a public domain for the service.
4. For free-form chat add `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` under
   Variables (see above). Without one the site deploys and the suggested
   questions work.

Optional:

- `railway.toml` sets the health check (`/api/health`) and restart policy.
  Railway does not follow the root directory for this file, so point the
  service's config-file path at `/fusion/railway.toml` if you want it applied.
  Without it the app still deploys; set the health check path in the service
  settings instead.
- `VITE_BASEMAP_STYLE` (build-time variable) points the map at a different
  MapLibre vector style. It defaults to OpenFreeMap Positron.

## What is real and what is simulated

At the client's request the interface carries no "simulated data" or
classification labels. The data behind it is still sample data, so say so when
presenting:

| Real | Sample data |
| --- | --- |
| Places, governorates, rivers and lakes (Natural Earth, OpenStreetMap) | Every figure, date, count, source and verdict |
| The basemap (OpenFreeMap) | The watchlist developments and the report volumes |
| Two NASA MODIS Terra scenes of Al-Hammar (Aug 2019, Aug 2026) | The surface-water series and the −75% / −55% results |
| | Case A's image: a drawn scene, not a photograph |
| The assistant's agents, tools, routing and streaming | What those tools return: the same sample records the pages show |

Verdict decisions and brief approval live in memory, so a reload returns them
to the 08:00 starting point. Conversations and the chosen language are kept in
the browser. If the map tiles cannot be reached, the map falls back to a
bundled outline basemap.

Before the site is shown as fact, replace the sample items with real ones: a
real historical event for Case A, the measured Al-Hammar number from Earth
Engine, and live GDELT clusters.

## Structure

```
src/
  App.jsx                 header, navigation, page switch
  context/AppContext.jsx  language, page, case, briefing and conversation state
  data/                   all bilingual content ({ ar, en } pairs)
  pages/                  GlobalWatch, FusionStudio, Briefings, AssistantPage
  components/             WatchMap, studio views, the chat's answer card, charts,
                          map card, trace, source and full-trace popups, voice
  services/api.js         the browser's client for the assistant API
  geo/                    Natural Earth extracts for Iraq
public/                   emblem, imagery, RTL text plugin
server.js                 production server: the site and the API routes
server/
  chat.js                 routing: scripted run, live agents, fallbacks
  scenarios.js            the suggested questions as direct tool runs
  agent.js                live supervisor and specialists, streaming, watchdog
  llm.js                  Gemini and Claude clients, model choice and fallback
  tools.js                agents, their tools and instructions
  store.js                data access over src/data
```

## Credits and licences

- Basemap: © OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors.
- Boundaries, rivers and lakes: Natural Earth (public domain).
- Satellite imagery: NASA Worldview / MODIS Terra, corrected reflectance 7-2-1.
- Arabic map labels: `@mapbox/mapbox-gl-rtl-text` (BSD-2-Clause), in `public/vendor/`.
- Emblem of Iraq: Wikimedia Commons, released into the public domain by its
  authors. Use of national insignia can be restricted regardless of copyright,
  so confirm clearance before a public deployment.
- Fonts: Manrope and Tajawal (SIL Open Font License).
- The Google "G" used as the assistant's avatar and watermark is a Google
  trademark; it is there because the platform runs on Google Cloud. Swap
  `public/google-g.svg` if another mark is wanted.
