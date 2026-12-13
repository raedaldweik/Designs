"""
Public Spending Integrity: the demonstration's backend.

FastAPI over a generated SQLite database: tenders and the checks that flag them, companies and the groups among
them, projects, the budget what-ifs, what officers record, and an assistant that answers from the same data.
Serves the built React front end from frontend/dist in production (one container, Railway-ready).
"""
from __future__ import annotations

import os
import time
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.middleware.gzip import GZipMiddleware  # noqa: E402
from fastapi.responses import FileResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

from routers import chat, data  # noqa: E402
from services import agent, insights, store  # noqa: E402
from services import llm_client as LC  # noqa: E402

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    t0 = time.time()
    store.ensure()
    b = insights.bootstrap("en")
    insights.bootstrap("ar")
    print(f"✓ Data ready: {b['totals']['tenders']:,} tenders, {b['totals']['flagged']:,} flagged · {b['suppliers']['companies']:,} companies, {b['suppliers']['groups']} linked groups · "
          f"{b['projects']['active']:,} projects · {b['documents']['count']:,} documents ({time.time() - t0:.1f}s)", flush=True)
    print(f"✓ Assistant: {LC.describe()}" if LC.enabled() else "· Assistant: no model key, the interface answers from its built-in analysis (set ANTHROPIC_API_KEY for live answers)", flush=True)
    store.audit("system", "start", {"assistant": "live" if LC.enabled() else "offline"})
    print(f"✓ Startup complete in {time.time() - t0:.1f}s", flush=True)
    yield


app = FastAPI(title="Public Spending Integrity", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.add_middleware(GZipMiddleware, minimum_size=2000)
app.include_router(data.router)
app.include_router(chat.router)


@app.get("/api/health")
def health():
    live = LC.enabled()
    return {
        "status": "ok", "app": "public-spending-integrity", "mode": "live-assistant" if live else "built-in-analysis",
        "model": LC.MODEL if live else None, "model_label": LC.label() or None, "last_answer": agent.LAST if live else None,
        "tenders": insights.bootstrap("en")["totals"]["tenders"],
    }


# ── the built front end (production) ──
if FRONTEND_DIST.exists():
    if (FRONTEND_DIST / "assets").exists():
        app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "no such endpoint")
        candidate = (FRONTEND_DIST / path).resolve()
        if path and candidate.is_file() and FRONTEND_DIST.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
