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
4. **Digital Assistant** – the Gemini chat on a page of its own, connected to
   the watchlist, both investigations, the briefs and the data sources. The
   same conversation is available docked on every other page from the header.

The site walks two cases: a recycled image presented as a new fire near Basra
(Case A), and a claimed 75% fall in Al-Hammar Marshes surface water (Case B).

Everything on screen responds: filters, legend and summary figures narrow the
watchlist; evidence items, graph nodes, timeline events, chart tiles and agent
steps point at each other; citations lead to their sources; answers from the
assistant link to the page they are about.

## Run it

```bash
npm install
npm run dev      # http://localhost:5174
```

Production build and server (what the container runs):

```bash
npm run build
npm start        # serves dist/ on $PORT (default 8080), health check at /api/health
```

Requires Node 20 or newer.

## Deploy on Railway

The folder is self-contained: `Dockerfile` builds the site and runs
`server.js`, a dependency-free Node server that binds `0.0.0.0:$PORT`.

1. New service → deploy from this GitHub repository.
2. In the service settings set **Root Directory** to `fusion`. Railway then
   finds the `Dockerfile` there and builds it.
3. Generate a public domain for the service. No variables are required.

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
| | The assistant: 23 prepared topics matched to the question and filled from the live state of the app, each with citations; other questions get a short "not found" reply |

The assistant does not call a model. Connecting it to Gemini needs a server
endpoint (so the API key stays off the browser) that receives the question and
the app state and returns cited text; `src/data/assistant.js` and
`src/context/AppContext.jsx` (`ask`) are the two places to change.

App state lives in memory, so a reload returns to the 08:00 starting point.
If the map tiles cannot be reached, the map falls back to a bundled outline
basemap and says so.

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
  components/             WatchMap, Chat, Assistant (dock), studio views, shared UI
  geo/                    Natural Earth extracts for Iraq
public/                   emblem, imagery, RTL text plugin
server.js                 production server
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
