# Crisis Management Command Center — demo

Concept dashboard for a foreign ministry's crisis operations room, built from the `MOFA_frontend_kit`
visual direction (maroon glass panels, Doha skyline header, crisis globe).

All data shown is sample data generated in `src/data`.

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

`npm run build:single` writes one self-contained HTML file to `dist-single/` (fonts, images and the
offline globe are inlined, so it runs with no network).

## The globe: Google Maps 3D, with an offline fallback

The Global Watch globe uses **Google Maps Platform 3D Maps** (`Map3DElement`, photorealistic Earth) when a
Maps key is available, and flies from orbit down to street-level terrain when a crisis is opened.

1. In a Google Cloud project with billing, enable **Maps JavaScript API** (and **Map Tiles API** if the
   globe stays blank), then create an API key restricted to your demo's URL.
2. Either copy `.env.example` to `.env.local` and set `VITE_GOOGLE_MAPS_API_KEY`, or run the app and use the
   **Offline globe ▾** button above the globe to paste the key (kept in that browser only).

Without a key — or if Google rejects it, or the network drops — the app switches by itself to the bundled
offline globe (night-time Earth imagery), so the demo never shows an empty stage.

## What is in it

| Tab | Purpose | Shows |
| --- | --- | --- |
| **Global Watch** | Sense | Interactive globe, AI-ranked priority queue, Gemini assistant, deep-dive crisis file |
| **Response Desk** | Decide and act | Agent team, step-by-step agent run, human approval queue, evacuation and relief plan |
| **Executive Brief** | Report | AI-written brief (EN/AR), aid spend, who was reached, citizens abroad, response speed, risk outlook |
| **Data & Models** | Trust | Pipeline, 30-source catalogue, live signal stream, model registry, governance |

Small tags on each component say what produced it: `Gemini` (generative), `Agent` (agentic),
`ML model` (predictive) or `Analytics` (SQL).

## Where things live

```
src/
  data/        sample data — one file per future warehouse table family
  components/  Google + offline globes, crisis file, assistant, chart kit
  views/       the four tabs
  styles/      tokens (from the kit's layout.json) and per-view CSS
  assets/mofa/ artwork from the frontend kit
```

All numbers on screen are computed from `src/data`, so KPIs, charts and AI text always agree.

## Moving it to Google Cloud

The data layer is shaped so each file can be swapped for a query without touching the UI.

| Demo piece | Replace with |
| --- | --- |
| `data/sources.ts` feeds | Cloud Run jobs + Pub/Sub for polled APIs; GDELT read directly from the BigQuery public dataset; Datastream for internal systems |
| `data/crises.ts`, `citizens.ts`, `aid.ts` | BigQuery tables and views (`ops.crises`, `consular.registrations`, `aid.fact_commitments`) |
| Citizen exposure counts | BigQuery GIS (`ST_DWITHIN`, `ST_INTERSECTS`) |
| Forecasts, severity, anomaly scores | BigQuery ML and `AI.FORECAST`; Vertex AI for custom models |
| Incident fusion | Embeddings + BigQuery vector search |
| Assistant answers (`data/assistant.ts`) | Gemini on Vertex AI, grounded with Vertex AI Search and SQL tools |
| Agent run (`data/agents.ts`) | Agent Development Kit agents on Vertex AI Agent Engine, with approvals as tool confirmations |
| Globe | Already on Google Maps Platform 3D Maps when a key is set |
| Hosting | Cloud Run behind Identity-Aware Proxy |
