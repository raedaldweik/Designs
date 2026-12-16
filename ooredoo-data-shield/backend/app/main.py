"""Ooredoo Data Protection: FastAPI application.

Detection, policy gates, cryptographic transforms, validation, transactional
publish and export. The engine makes no outbound calls; the network boundary
around it is the job of the environment it is deployed in.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import shutil
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import ask as ask_engine
from . import ml
from . import (analytics, assistant, audit, connectors, dataset_classification, destinations, graph, identity, jobs, passport,
               policy_catalog, policy_service, recommendations, runs, sample_sheet, seeding, settings_store, validation,
               views)
from . import risk
from . import refresh
from .config import (ALLOWED_EXTENSIONS, ENVIRONMENT_LABEL, SAMPLE_FILENAME, VERSION, get_config, reviewer_name,
                     reviewer_role)
from . import lake
from .db import init_meta, meta, wipe_meta
from .documents import service as documents
from .documents.router import router as documents_router
from .detectors.engine import SPEC_BY_ID, SPECS
from .enums import OBJECTIVES
from .errors import ApiError
from .events import list_events
from .keys_api import router as keys_router
from .reid import router as reid_router
from .sources import registry
from .sources.upload import ingest_upload
from .state import load_run
from .transforms import crypto

log = logging.getLogger("datashield")


def bootstrap() -> None:
    """Idempotent start-up: directories, metadata schema, source data, sample file, keys, crash recovery."""
    cfg = get_config()
    cfg.ensure_dirs()
    init_meta()
    seeding.ensure_seeded()
    sample_sheet.ensure_sample()
    documents.ensure_sample()
    crypto.key_info()           # creates the key file on first run (never logged or returned)
    policy_catalog.ensure_initialised()
    runs.recover_interrupted()


@asynccontextmanager
async def lifespan(_: FastAPI):
    bootstrap()
    if "PYTEST_CURRENT_TEST" not in os.environ:
        ml.warm_async()             # train on the current copy in the background, so the analyst's first screen is ready
    refresh.start_scheduler()       # refresh schedules; off under pytest and with DATASHIELD_SCHEDULER=0
    yield
    refresh.stop_scheduler()


app = FastAPI(title="Ooredoo Data Protection API", version=VERSION, lifespan=lifespan,
              description="Detection, policy, protection, validation and publish engine.")
class UploadSizeGuard:
    """Pure ASGI middleware: reject oversized uploads from Content-Length before the body is read.

    (Deliberately not a BaseHTTPMiddleware so streaming responses and client-disconnect
    detection for the SSE endpoint are untouched.)"""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["method"] == "POST" and scope["path"] in (
                "/api/sources/upload", "/api/documents"):
            limit_mb = get_config().max_upload_mb
            declared = 0
            for name, value in scope.get("headers", []):
                if name == b"content-length":
                    try:
                        declared = int(value)
                    except ValueError:
                        declared = 0
            if declared > limit_mb * 1024 * 1024 + 256 * 1024:
                err = ApiError(413, "FILE_TOO_LARGE", f"The file exceeds the {limit_mb} MB limit.",
                               {"max_upload_mb": limit_mb})
                await run_in_threadpool(audit.log_now, "upload.rejected", None, "blocked",
                                        "Upload rejected: FILE_TOO_LARGE.")
                await JSONResponse(err.body(), status_code=413)(scope, receive, send)
                return
        await self.inner(scope, receive, send)


app.include_router(documents_router)
app.include_router(keys_router)          # key versions, rotation, on-prem decrypt
app.include_router(reid_router)          # re-identification requests
app.add_middleware(UploadSizeGuard)
app.add_middleware(identity.IdentityMiddleware)
app.add_middleware(  # added last ⇒ outermost, so every response (including early rejections) carries CORS headers
    CORSMiddleware, allow_origins=list(get_config().cors_origins), allow_methods=["*"], allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

# Number of currently open SSE streams (diagnostics / tests).
open_streams = 0


# ───────────────────────── error handling ─────────────────────────

@app.exception_handler(ApiError)
async def _api_error(_: Request, exc: ApiError):
    return JSONResponse(exc.body(), status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def _validation_error(_: Request, exc: RequestValidationError):
    # Never echo submitted values back: keep location + message only.
    errors = [{"field": ".".join(str(p) for p in e.get("loc", ()) if p != "body"), "message": e.get("msg", "")}
              for e in exc.errors()]
    return JSONResponse({"detail": {"code": "VALIDATION_ERROR", "message": "The request is not valid.",
                                    "extra": {"errors": errors[:20]}}}, status_code=422)


@app.exception_handler(StarletteHTTPException)
async def _http_error(_: Request, exc: StarletteHTTPException):
    code = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(exc.status_code, "HTTP_ERROR")
    message = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return JSONResponse({"detail": {"code": code, "message": message}}, status_code=exc.status_code)


@app.exception_handler(Exception)
async def _unhandled(_: Request, exc: Exception):
    log.error("unhandled error type=%s", type(exc).__name__)   # type only: messages could echo data
    return JSONResponse({"detail": {"code": "INTERNAL_ERROR", "message": "Unexpected server error."}}, status_code=500)


# ───────────────────────── request models ─────────────────────────

class DestinationIn(BaseModel):
    type: str
    dataset: str | None = None


class RunOptionsIn(BaseModel):
    allow_email_recovery: bool | None = None
    scan_mode: str | None = None
    sample_size: int | None = None
    auto_recommend: bool | None = None


class CreateRunIn(BaseModel):
    source_id: str
    tables: list[str] | None = None
    objective: str
    custom_objective: str | None = None
    destination: DestinationIn
    options: RunOptionsIn | None = None


class PolicyChangeIn(BaseModel):
    rule_id: str
    action: str | None = None
    rationale: str | None = None
    accept_review: bool | None = None


class PolicyPatchIn(BaseModel):
    changes: list[PolicyChangeIn]


class ApproveIn(BaseModel):
    policy_version: int
    note: str | None = None


class RejectIn(BaseModel):
    reason: str


class PolicyApplyAllIn(BaseModel):
    action: str


class TransformIn(BaseModel):
    inject_fault: bool | None = False
    auto_publish: bool | None = False


class ConnectorParamsIn(BaseModel):
    params: dict[str, str | int | float | None] = {}


class ConnectorImportIn(BaseModel):
    params: dict[str, str | int | float | None] = {}
    tables: list[str] | None = None
    name: str | None = None
    classification: str | None = None


class SourcePatchIn(BaseModel):
    classification: str | None = None
    name: str | None = None


class PublishIn(BaseModel):
    confirm: bool = False


class StandingApprovalIn(BaseModel):
    enabled: bool


class ScheduleIn(BaseModel):
    every: str = Field(pattern="^(off|hourly|daily)$")


class GrowIn(BaseModel):
    customers: int = Field(default=refresh.DEFAULT_GROW, ge=1, le=refresh.MAX_GROW)


class AssistantIn(BaseModel):
    intent: str = "summary"
    rule_id: str | None = None
    finding_id: str | None = None
    info_type: str | None = None
    question: str | None = None


class GraphAskIn(BaseModel):
    question: str | None = Field(default=None, max_length=280)
    intent: str | None = Field(default=None, max_length=40)
    subscriber: str | None = Field(default=None, max_length=80)
    run_id: str | None = Field(default=None, max_length=64)


class AskTurnIn(BaseModel):
    question: str = Field(max_length=500)
    answer: str = Field(max_length=4000)


class AskIn(BaseModel):
    question: str = Field(max_length=500)
    run_id: str | None = Field(default=None, max_length=64)
    context: dict | None = None
    history: list[AskTurnIn] | None = Field(default=None, max_length=8)
    provider: str | None = Field(default=None, max_length=12)


class DetectorToggleIn(BaseModel):
    id: str
    enabled: bool


class SettingsPatchIn(BaseModel):
    ai_mode: str | None = None
    scan_mode: str | None = None
    sample_size: int | None = None
    chunk_size: int | None = None
    fault_injection_enabled: bool | None = None
    four_eyes: bool | None = None
    detectors: list[DetectorToggleIn] | None = None


class ResetIn(BaseModel):
    confirm: str


class CatalogDefaultIn(BaseModel):
    info_type: str
    method: str


class CatalogTierIn(BaseModel):
    sensitivity: str
    tier: str


class CatalogToggleIn(BaseModel):
    id: str
    enabled: bool


class PolicyCatalogPatchIn(BaseModel):
    defaults: list[CatalogDefaultIn] | None = None
    tiers: list[CatalogTierIn] | None = None
    metadata_rules: list[CatalogToggleIn] | None = None
    detectors: list[CatalogToggleIn] | None = None


# ───────────────────────── health / config ─────────────────────────

def _limits() -> dict:
    cfg = get_config()
    return {"max_upload_mb": cfg.max_upload_mb, "max_rows": cfg.max_rows, "max_columns": cfg.max_columns,
            "allowed_extensions": ALLOWED_EXTENSIONS}


def _slm_integration(ai: dict) -> dict:
    cfg = recommendations.slm_config()
    label = "Local language model (SLM)"
    if not cfg["configured"]:
        return {"status": "not_configured", "label": label,
                "detail": "No local model configured (DATASHIELD_SLM_URL / DATASHIELD_SLM_MODEL). Detection uses deterministic rules only."}
    if ai["mode"] == "rules":
        return {"status": "not_configured", "label": label,
                "detail": f"{cfg['model']} is configured but switched off in Settings. No model is called."}
    if ai["active"]:
        return {"status": "active", "label": label,
                "detail": f"{cfg['model']} at the local endpoint flags text columns the detectors could not classify. Review-only suggestions."}
    reachable = recommendations.slm_reachable()
    failure = recommendations.last_failure()
    if failure or not reachable:
        return {"status": "error", "label": label,
                "detail": failure or f"{cfg['model']} is configured but the local endpoint is not reachable. Rules only until it answers."}
    return {"status": "active", "label": label,
            "detail": f"{cfg['model']} is configured and its local endpoint is reachable; it is consulted on the next scan."}


def _analyst_model() -> dict:
    """The planner behind Ask on the analyst side. The on-prem agent never uses it."""
    p = ask_engine.provider()
    if p["id"] == "rules":
        return {"status": "not_configured", "label": "Analyst assistant model",
                "detail": "No model key is configured on the server, so Ask answers with the rules engine. "
                          "The on-prem agent does not use a cloud model in any configuration."}
    return {"status": "active", "label": "Analyst assistant model",
            "detail": f"{p['label']} ({p['model']}) plans the tool calls for Ask and words the answers. It is sent the "
                      "question and results from the protected copy over the internet; never a source value, an "
                      "encrypted value or a key. The on-prem agent does not use it."}


@app.get("/api/health")
def health():
    cfg = get_config()
    ai = recommendations.ai_status()
    return {
        "status": "ok", "version": VERSION,
        "environment": {"label": ENVIRONMENT_LABEL, "simulated_on_prem": True, "synthetic_only": True},
        "ai": ai, "limits": _limits(), "reviewer": {"name": reviewer_name(), "role": reviewer_role()},
        "integrations": {
            "sqlite": {"status": "active" if cfg.source_db.exists() else "error", "label": "SQLite source & protected destination",
                       "detail": f"Local databases: {cfg.source_db.name} (read-only source), isolated staging, {cfg.protected_db.name}."},
            "slm": _slm_integration(ai),
            "on_prem": {"status": "simulated", "label": "On-premises boundary",
                        "detail": "The engine makes no outbound calls; the optional model is a local endpoint. Network isolation is the job of the environment the engine is deployed in; the engine does not enforce it."},
            "bigquery": {"status": "not_configured", "label": "Google BigQuery",
                         "detail": next(c["status_detail"] for c in connectors.catalog() if c["id"] == "bigquery")},
            "analyst_model": _analyst_model(),
        },
    }


@app.get("/api/identity")
def identity_get(request: Request):
    """Who is acting in this request and who else there is. Roles, not authentication."""
    return {"acting": identity.acting(request), "identities": identity.identities(),
            "authentication": "none",
            "note": "Identities are chosen by the client and trusted. Put single sign-on in front for real use."}


@app.get("/api/overview")
def overview():
    sources = [registry.source_summary(s) for s in registry.list_sources()]
    with meta() as conn:
        latest = conn.execute("SELECT * FROM runs ORDER BY created_at DESC, id DESC LIMIT 1").fetchone()
        latest_run = runs.serialize_run(conn, latest) if latest else None
        totals = {"runs": conn.execute("SELECT COUNT(*) FROM runs").fetchone()[0],
                  "published": conn.execute("SELECT COUNT(*) FROM runs WHERE state = 'PUBLISHED'").fetchone()[0]}
    return {"latest_run": latest_run, "sources": sources, "activity": audit.list_audit(limit=12), "totals": totals}


@app.get("/api/objectives")
def objectives():
    return {"objectives": [{"id": k, "label": v["label"], "description": v["description"], "rationale": v["rationale"],
                            "default_dataset": v["default_dataset"], "highlights": v["highlights"]}
                           for k, v in OBJECTIVES.items()]}


@app.get("/api/destinations")
def destination_list():
    return {"destinations": runs.destination_options()}


# ───────────────────────── sources ─────────────────────────

@app.get("/api/sources")
def sources_list():
    return {"sources": [registry.source_summary(s) for s in registry.list_sources()]}


@app.post("/api/sources/seeded/grow")
def sources_grow(body: GrowIn | None = None):
    """Demo aid: append synthetic customers (and their related rows) to the built-in source,
    so that a refresh of a written copy has new data to pick up."""
    return refresh.grow_seeded_source(body.customers if body else refresh.DEFAULT_GROW)


@app.post("/api/sources/upload")
async def sources_upload(file: UploadFile = File(...), attestation: str = Form(""),
                         synthetic_attestation: str = Form("")):
    """``attestation=true`` confirms the caller is authorised to process the file
    (``synthetic_attestation`` is accepted as an older name for the same field)."""
    cfg = get_config()
    limit = cfg.max_upload_mb * 1024 * 1024
    try:
        data = await file.read(limit + 1)
    finally:
        await file.close()
    attested = any(v.strip().lower() in ("true", "1", "yes", "on") for v in (attestation, synthetic_attestation))
    filename = file.filename or "upload"
    try:
        summary, warnings = await run_in_threadpool(ingest_upload, filename, data, attested)
    except ApiError as exc:
        await run_in_threadpool(audit.log_now, "upload.rejected", None, "blocked",
                                f"Upload rejected: {exc.code}.", {"size_bytes": len(data)})
        raise
    except Exception:
        await run_in_threadpool(audit.log_now, "upload.rejected", None, "failed",
                                "Upload rejected: PARSE_ERROR.", {"size_bytes": len(data)})
        raise ApiError(422, "PARSE_ERROR", "The file could not be parsed.") from None
    await run_in_threadpool(
        audit.log_now, "upload.accepted", None, "ok",
        f"{summary['file']['format'].upper()} upload accepted: {summary['table_count']} table(s), "
        f"{summary['row_count']:,} row(s). Authorisation to process the file was confirmed by the uploader.",
        {"tables": summary["table_count"], "rows": summary["row_count"], "size_bytes": len(data),
         "warnings": len(warnings)})
    return {"source": summary, "warnings": warnings}


@app.get("/api/sources/{source_id}")
def source_get(source_id: str):
    return registry.source_summary(registry.get_source(source_id))


@app.patch("/api/sources/{source_id}")
def source_patch(source_id: str, body: SourcePatchIn):
    """Rename a dataset and / or record its owner-declared classification tier (C0–C4; null clears it)."""
    sent = body.model_fields_set
    record = registry.update_source(source_id, name=body.name if "name" in sent else None,
                                    classification=body.classification, set_classification="classification" in sent)
    if sent & {"name", "classification"}:
        audit.log_now("source.updated", status="info",
                      message=f"Dataset “{record.name}” updated: " + ", ".join(sorted(sent & {"name", "classification"}))
                              + (f" (classification {record.classification or 'not declared'})" if "classification" in sent else "") + ".")
    return registry.source_summary(record)


@app.get("/api/sources/{source_id}/classification")
def source_classification(source_id: str):
    """Tier computed from the dataset's metadata (keys, column names) and, once scanned, its content."""
    return dataset_classification.dataset_classification(registry.get_source(source_id))


@app.delete("/api/sources/{source_id}")
def source_delete(source_id: str):
    record = registry.delete_source(source_id)
    audit.log_now("source.deleted", status="info",
                  message=f"Dataset “{record.name}” ({record.engine_label}) and its local snapshot were deleted.")
    return {"ok": True}


# ───────────────────────── policy catalogue ─────────────────────────

@app.get("/api/policy")
def policy_catalog_get():
    return policy_catalog.get_catalog()


@app.patch("/api/policy")
def policy_catalog_patch(body: PolicyCatalogPatchIn):
    return policy_catalog.patch_catalog(body.model_dump(exclude_none=True))


# ───────────────────────── connectors ─────────────────────────

@app.get("/api/connectors")
def connectors_list():
    return {"connectors": connectors.catalog()}


@app.post("/api/connectors/{connector_id}/test")
def connectors_test(connector_id: str, body: ConnectorParamsIn | None = None):
    return connectors.test_connector(connector_id, body.params if body else {})


@app.post("/api/connectors/{connector_id}/import")
def connectors_import(connector_id: str, body: ConnectorImportIn):
    summary, warnings = connectors.import_snapshot(connector_id, body.params, body.tables, body.name, body.classification)
    return {"source": summary, "warnings": warnings}


@app.get("/api/sources/{source_id}/tables")
def source_tables(source_id: str):
    record = registry.get_source(source_id)
    return {"tables": registry.table_summaries(record), "relationships": record.adapter().relationships()}


@app.get("/api/sources/{source_id}/tables/{table}/schema")
def source_schema(source_id: str, table: str, run_id: str | None = None):
    return views.table_schema(registry.get_source(source_id), table, run_id or None)


@app.get("/api/sources/{source_id}/tables/{table}/preview")
def source_preview(source_id: str, table: str, page: int = 1, page_size: int = 25, reveal: bool = False,
                   search: str = "", sort: str = "", order: str = "asc"):
    return views.preview_page(registry.get_source(source_id), table, page, page_size, reveal, search, sort, order)


@app.get("/api/sample-spreadsheet")
def sample_spreadsheet():
    path = sample_sheet.ensure_sample()
    return FileResponse(str(path), filename=SAMPLE_FILENAME,
                        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


# ───────────────────────── runs ─────────────────────────

@app.post("/api/runs")
def runs_create(body: CreateRunIn):
    run_id = runs.create_run(body.model_dump())
    return runs.get_run(run_id)


@app.get("/api/runs")
def runs_list(limit: int = 50):
    return {"runs": runs.list_runs(limit)}


@app.get("/api/runs/{run_id}")
def runs_get(run_id: str):
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/scan")
def runs_scan(run_id: str):
    runs.start_scan(run_id)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/cancel")
def runs_cancel(run_id: str):
    runs.cancel_run(run_id)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/retry")
def runs_retry(run_id: str):
    runs.retry_run(run_id)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/recommend")
def runs_recommend(run_id: str):
    policy_service.propose(run_id)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/revise")
def runs_revise(run_id: str):
    policy_service.revise(run_id)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/standing-approval")
def runs_standing_approval(run_id: str, body: StandingApprovalIn):
    """Give (or withdraw) the approval in advance for refreshes of this written copy under this exact plan."""
    refresh.set_standing_approval(run_id, body.enabled)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/schedule")
def runs_schedule(run_id: str, body: ScheduleIn):
    refresh.set_schedule(run_id, body.every)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/refresh")
def runs_refresh(run_id: str):
    """Start a refresh of this written copy; returns the new run at once (a background job works on it)."""
    return runs.get_run(refresh.start_refresh(run_id))


@app.get("/api/runs/{run_id}/events")
async def runs_events(run_id: str, request: Request, after: int = 0):
    def _exists():
        with meta() as conn:
            load_run(conn, run_id)
    await run_in_threadpool(_exists)
    try:
        last = int(request.headers.get("last-event-id") or after or 0)
    except ValueError:
        last = after

    async def stream():
        nonlocal last
        global open_streams
        open_streams += 1
        idle = 0.0
        try:
            yield "retry: 2000\n\n"
            while True:
                if await request.is_disconnected():
                    break
                events = await run_in_threadpool(list_events, run_id, last, 200)
                for ev in events:
                    last = ev["seq"]
                    yield f"id: {ev['seq']}\nevent: {ev['type']}\ndata: {json.dumps(ev, separators=(',', ':'))}\n\n"
                if events:
                    idle = 0.0
                else:
                    idle += 0.2
                    if idle >= 15.0:
                        idle = 0.0
                        yield ": heartbeat\n\n"
                    await asyncio.sleep(0.2)
        finally:
            open_streams -= 1

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
                                      "Connection": "keep-alive"})


@app.get("/api/runs/{run_id}/events/list")
def runs_events_list(run_id: str, after: int = 0, limit: int = 500):
    with meta() as conn:
        load_run(conn, run_id)
    return {"events": list_events(run_id, after, limit)}


@app.get("/api/runs/{run_id}/findings")
def runs_findings(run_id: str, table: str | None = None, column: str | None = None, info_type: str | None = None,
                  severity: str | None = None, needs_review: bool | None = None, scope: str | None = None,
                  page: int = 1, page_size: int = 25):
    filters = {"table": table, "column": column, "info_type": info_type, "severity": severity,
               "needs_review": needs_review, "scope": scope}
    return views.findings_page(run_id, filters, page, page_size)


@app.get("/api/runs/{run_id}/findings/summary")
def runs_findings_summary(run_id: str):
    return views.findings_summary(run_id)


@app.get("/api/runs/{run_id}/policy")
def runs_policy(run_id: str):
    return policy_service.get_policy(run_id)


@app.patch("/api/runs/{run_id}/policy")
def runs_policy_patch(run_id: str, body: PolicyPatchIn):
    return policy_service.patch_policy(run_id, [c.model_dump(exclude_none=True) for c in body.changes])


@app.post("/api/runs/{run_id}/policy/apply-all")
def runs_policy_apply_all(run_id: str, body: PolicyApplyAllIn):
    return policy_service.apply_all(run_id, body.action)


@app.post("/api/runs/{run_id}/approve")
def runs_approve(run_id: str, body: ApproveIn):
    policy_service.approve(run_id, body.policy_version, body.note)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/reject")
def runs_reject(run_id: str, body: RejectIn):
    policy_service.reject(run_id, body.reason)
    return runs.get_run(run_id)


@app.post("/api/runs/{run_id}/transform")
def runs_transform(run_id: str, body: TransformIn | None = None):
    runs.start_transform(run_id, bool(body.inject_fault) if body else False,
                         bool(body.auto_publish) if body else False)
    return runs.get_run(run_id)


@app.get("/api/runs/{run_id}/preview")
def runs_preview(run_id: str, table: str | None = None, page: int = 1, page_size: int = 12, reveal: bool = False):
    return views.run_preview(run_id, table or None, page, page_size, reveal)


@app.get("/api/runs/{run_id}/metadata")
def runs_metadata(run_id: str, download: bool = False):
    data = passport.data_passport(run_id)
    if not download:
        return data
    name = "".join(ch for ch in f"data-passport-{run_id}.json" if ch.isalnum() or ch in "._-")
    return JSONResponse(data, headers={"Content-Disposition": f'attachment; filename="{name}"'})


@app.get("/api/runs/{run_id}/comparison")
def runs_comparison(run_id: str, table: str | None = None, page: int = 1, page_size: int = 10, reveal: bool = False):
    return views.comparison(run_id, table or None, page, page_size, reveal)


@app.get("/api/runs/{run_id}/validation")
def runs_validation(run_id: str):
    with meta() as conn:
        return validation.get_report(conn, run_id)


@app.post("/api/runs/{run_id}/publish")
def runs_publish(run_id: str, body: PublishIn | None = None):
    runs.start_publish(run_id, bool(body.confirm) if body else False)
    return runs.get_run(run_id)


@app.get("/api/runs/{run_id}/destination")
def runs_destination(run_id: str, table: str | None = None, page: int = 1, page_size: int = 10):
    return destinations.destination_view(run_id, table or None, page, page_size)


@app.get("/api/runs/{run_id}/export")
def runs_export(run_id: str, format: str = Query("xlsx")):
    path, filename, media = destinations.build_export(run_id, format.lower())
    return FileResponse(str(path), filename=filename, media_type=media)


@app.get("/api/runs/{run_id}/audit")
def runs_audit(run_id: str):
    with meta() as conn:
        load_run(conn, run_id)
    return {"events": audit.list_audit(run_id=run_id, limit=1000, newest_first=False)}


@app.post("/api/runs/{run_id}/assistant")
def runs_assistant(run_id: str, body: AssistantIn):
    return assistant.answer(run_id, body.model_dump())


@app.post("/api/assistant")
def assistant_global(body: AssistantIn):
    return assistant.answer(None, body.model_dump())


# ───────────────────────── audit / analytics / settings / reset ─────────────────────────

@app.get("/api/audit")
def audit_list(run_id: str | None = None, type: str | None = None, limit: int = 200):
    return {"events": audit.list_audit(run_id=run_id or None, type_=type or None, limit=limit)}


@app.get("/api/audit/export")
def audit_export(run_id: str | None = None):
    name = f"data_shield_audit_{run_id}.csv" if run_id else "data_shield_audit.csv"
    name = "".join(ch for ch in name if ch.isalnum() or ch in "._-")
    return PlainTextResponse(audit.export_csv(run_id or None), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": f'attachment; filename="{name}"'})


@app.get("/api/audit/verify")
def audit_verify():
    """Walk the audit hash chain. Tamper-evident, not tamper-proof: ``ok`` does not cover a rewrite with
    recomputed hashes or entries cut off the end; compare ``head`` with a copy kept elsewhere for those."""
    return audit.verify()


@app.get("/api/runs/{run_id}/risk")
def runs_risk(run_id: str):
    """Re-identification risk of the published protected tables: k-anonymity and uniqueness over the columns
    kept readable. Informational; not a validation check and not a guarantee."""
    return risk.run_risk(run_id)


@app.get("/api/analytics/churn")
def analytics_churn(run_id: str | None = None):
    return analytics.churn_analytics(run_id or None)


@app.get("/api/insights/churn")
def insights_churn(run_id: str | None = None):
    """The churn dashboard: models trained on the protected copy, and what they found."""
    return ml.insights(run_id or None)


@app.get("/api/insights/cohort")
def insights_cohort(top: int | None = None, min_risk: float | None = None, plan: str | None = None,
                    region: str | None = None, segment: str | None = None, run_id: str | None = None):
    """Active subscribers by risk, as tokens: what an analyst sends on-prem for re-identification."""
    ctx, gone = lake.open_copy(run_id or None)
    if gone:
        return {**gone, "rows": [], "count": 0, "tokens": []}
    try:
        if top is None and min_risk is None:
            min_risk = ml.HIGH
        return {**ml.cohort(ctx, top=top, min_risk=min_risk, plan=plan or None, region=region or None,
                            segment=segment or None), "run_id": ctx.run_id, "dataset": ctx.dataset}
    finally:
        ctx.conn.close()


@app.get("/api/ask")
def ask_status(run_id: str | None = None):
    ml.warm_async()
    return ask_engine.status(run_id or None)


@app.post("/api/ask")
def ask_post(body: AskIn):
    return ask_engine.answer(body.model_dump())


@app.get("/api/graph")
def graph_overview(run_id: str | None = None):
    return graph.overview(run_id or None)


@app.post("/api/graph/ask")
def graph_ask(body: GraphAskIn):
    return graph.ask(body.model_dump())


def _settings_payload() -> dict:
    raw = settings_store.get_raw()
    disabled = set(raw["detectors_disabled"])
    return {
        "ai_mode": recommendations.effective_mode(),
        "slm": {**recommendations.slm_config(), "reachable": recommendations.slm_reachable()},
        "scan_mode": raw["scan_mode"], "sample_size": int(raw["sample_size"]), "chunk_size": int(raw["chunk_size"]),
        "fault_injection_enabled": bool(raw["fault_injection_enabled"]),
        "four_eyes": bool(raw["four_eyes"]),
        "detectors": [{"id": s.id, "version": s.version, "kind": s.kind, "label": s.label, "info_type": s.info_type,
                       "enabled": s.id not in disabled, "custom": s.custom, "description": s.description}
                      for s in SPECS],
        "limits": _limits(), "keys": crypto.key_info(),
    }


@app.get("/api/settings")
def settings_get():
    return _settings_payload()


@app.patch("/api/settings")
def settings_patch(body: SettingsPatchIn):
    changes: dict = {}
    if body.ai_mode is not None:
        if body.ai_mode not in ("rules", "slm"):
            raise ApiError(422, "VALIDATION_ERROR", "ai_mode must be 'rules' or 'slm'.")
        if body.ai_mode == "slm" and not recommendations.slm_config()["configured"]:
            raise ApiError(422, "SLM_NOT_CONFIGURED",
                           "No local model is configured on the server (DATASHIELD_SLM_URL and DATASHIELD_SLM_MODEL). "
                           "The engine stays in rules-only mode.")
        changes["ai_mode"] = body.ai_mode
        recommendations.reset_ai_state()
    if body.scan_mode is not None:
        if body.scan_mode not in ("full", "sample"):
            raise ApiError(422, "VALIDATION_ERROR", "scan_mode must be 'full' or 'sample'.")
        changes["scan_mode"] = body.scan_mode
    if body.sample_size is not None:
        if not 1 <= body.sample_size <= 1_000_000:
            raise ApiError(422, "VALIDATION_ERROR", "sample_size must be between 1 and 1,000,000.")
        changes["sample_size"] = body.sample_size
    if body.chunk_size is not None:
        if not 50 <= body.chunk_size <= 5000:
            raise ApiError(422, "VALIDATION_ERROR", "chunk_size must be between 50 and 5,000.")
        changes["chunk_size"] = body.chunk_size
    if body.fault_injection_enabled is not None:
        changes["fault_injection_enabled"] = body.fault_injection_enabled
    if body.four_eyes is not None:
        changes["four_eyes"] = body.four_eyes
    toggled: list[str] = []
    if body.detectors is not None:
        disabled = set(settings_store.get_raw()["detectors_disabled"])
        for d in body.detectors:
            if d.id not in SPEC_BY_ID:
                raise ApiError(422, "VALIDATION_ERROR", "Unknown detector id.")
            if d.enabled == (d.id not in disabled):
                continue
            (disabled.discard if d.enabled else disabled.add)(d.id)
            toggled.append(f"detector “{SPEC_BY_ID[d.id].label}” switched {'on' if d.enabled else 'off'}")
        changes["detectors_disabled"] = sorted(disabled)
    if toggled:
        # detectors are part of the policy catalogue: the same store, one new catalogue version
        with meta(write=True) as conn:
            policy_catalog.record_change(conn, settings_store.read(conn),
                                         {"detectors_disabled": changes["detectors_disabled"]}, toggled)
    if changes:
        settings_store.set_values(changes)
        audit.log_now("settings.changed", status="info",
                      message="Settings changed: " + ", ".join(sorted(changes)) + ".",
                      counts={"detectors_disabled": len(changes.get("detectors_disabled", []))}
                      if "detectors_disabled" in changes else {})
    return _settings_payload()


@app.post("/api/workspace/reset")
@app.post("/api/demo/reset")          # older path, kept for existing clients
def demo_reset(body: ResetIn):
    if body.confirm != "RESET":
        raise ApiError(422, "CONFIRMATION_REQUIRED", 'Send {"confirm": "RESET"} to reset the workspace.')
    cfg = get_config()
    jobs.cancel_all()
    jobs.wait_idle(60)
    wipe_meta()
    for folder in (cfg.staging_dir, cfg.uploads_dir, cfg.exports_dir, cfg.tmp_dir):
        shutil.rmtree(folder, ignore_errors=True)
    for suffix in ("", "-wal", "-shm", "-journal"):
        try:
            os.unlink(str(cfg.protected_db) + suffix)
        except OSError:
            pass
    cfg.ensure_dirs()
    result = seeding.seed_source()
    sample_sheet.write_sample()
    documents.wipe()
    lake.reset_cache()
    recommendations.reset_ai_state()
    policy_catalog.ensure_initialised()
    audit.log_now("demo.reset", status="info",
                  message=f"Workspace reset: runs, staging, uploads, exports, written tables and settings cleared; "
                          f"source database restored ({result['rows']:,} rows in {result['tables']} tables).",
                  counts={"tables": result["tables"], "rows": result["rows"]})
    return {"ok": True, "seeded": {"tables": result["tables"], "rows": result["rows"]}}
