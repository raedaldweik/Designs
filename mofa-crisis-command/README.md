# Crisis Management Command Center — demo

A concept intelligence platform for a foreign ministry's crisis operations room.

**This is a demonstration environment.** All incidents, figures, feeds and agent actions come from sample
data in `src/data`. The interface says so on every screen, and the *Data & Models* page lists exactly
which capabilities are implemented and which are simulated.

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

`npm run build:single` writes one self-contained HTML file to `dist-single/` (fonts, imagery and the
offline globe are inlined, so it runs with no network).

## Design direction

Cinematic diplomatic intelligence with restrained glass. The references were the original MOFA concept
(globe as the hero, routes from Doha, emblem lock-up) and the Dubai Police command-centre screens
(neutral near-black, one brand accent, a seal-and-rings landing, artwork ghosted behind glass).

- **Colour** — obsidian and charcoal surfaces. Qatar maroon is reserved for the active section, primary
  actions and the flag edge in the top bar. Champagne gold carries structure: rules, overlines, meters.
- **Type** — Cormorant Garamond for titles and the written brief, Inter for interface and all numerals,
  IBM Plex Sans Arabic and Amiri for Arabic.
- **Surfaces** — glass only for things that float (navigation, overlays, decisions). Content that belongs
  to a page sits on the page under a hairline rule. Tokens live in `src/styles/base.css`.
- **Artwork** — all rendered or drawn, no stock photography: the Earth (WebGL shader), the Doha skyline
  (`components/Skyline.tsx`, original line-art), a blueprint grid, and the kit's aircraft image.
- **Charts** — the series palette and its order are validated for colour-blind separation on the dark
  surface; status colours always carry an icon and label.

## Screens

| Screen | Composition | Purpose |
| --- | --- | --- |
| **Entrance** | One cinematic frame: Earth at dawn, the seal, four ways in | Set the tone; state that the environment is simulated |
| **Global Watch** | The Earth fills the page; panes of glass in front of it | Sense: priority queue, assistant, crisis dossier |
| **Response Desk** | Mission control: clock and decisions forward, team and plan behind | Decide and act: agent run, approvals, evacuation and relief plan |
| **Executive Brief** | An editorial document: note, figures, then evidence | Report: funding, reach, citizens abroad, speed, outlook |
| **Data & Models** | A systems schematic with ledgers | Trust: pipeline, live-vs-simulated ledger, sources, models |

## The globe

**Offline (default).** A realistic Earth rendered by `lib/earthMaterial.ts`: natural-colour daylight
imagery, terrain relief, sun glint on water, night-side city lights across a soft terminator, and
atmospheric shading. It carries every data layer (hotspots, citizens, missions, routes, impact
footprint) and works with no network.

**Google Maps Platform 3D.** With a Maps key the same layers are drawn on Google's photorealistic globe
(`components/GoogleGlobe.tsx`), with a fly-in from orbit to terrain when a crisis is opened.

1. In a Google Cloud project with billing, enable **Maps JavaScript API** (and **Map Tiles API** if the
   globe stays blank), then create an API key restricted to your demo's URL.
2. Either copy `.env.example` to `.env.local` and set `VITE_GOOGLE_MAPS_API_KEY`, or use the
   **Offline globe ▾** button above the globe to paste the key (kept in that browser only).

If Google rejects the key or the network drops, the app switches back to the offline Earth by itself.

## Where things live

```
src/
  data/        sample data — one file per future warehouse table family
  lib/         Earth shader, Google Maps loader, formatting
  components/  globes, crisis dossier, assistant, skyline artwork, chart kit
  views/       Landing and the four sections
  styles/      base.css holds the design tokens; one stylesheet per screen
  assets/      emblem and aircraft from the concept kit; Earth textures
```

All numbers on screen are computed from `src/data`, so figures, charts and generated text always agree.

## Moving it to Google Cloud

The data layer is shaped so each file can be swapped for a query without touching the interface.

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

Earth imagery is NASA Blue Marble / Black Marble as packaged with `three-globe` (MIT). Replace the emblem
and aircraft artwork with approved assets before any client-facing use.
