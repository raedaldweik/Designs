"""Run lifecycle: creation, serialisation, job launch, cancel and retry."""
from __future__ import annotations

import json
import secrets
import sqlite3
from datetime import datetime, timezone

from . import audit, jobs, policy_service, validation
from .config import get_config, reviewer_name
from .db import meta, now_iso
from .destinations import owns_destination, publish_job, sanitize_dataset
from .enums import ACTIONS, ACTIVE_STATES, OBJECTIVES, STAGES
from .errors import ApiError, invalid_state
from .events import emit
from .scanner import clear_scan_results, scan_job
from .settings_store import get_raw as get_settings
from .sources.registry import get_source
from .state import destination_label, load_run, run_options, run_tables, transition
from .transforms.engine import transform_job

MAX_CUSTOM_OBJECTIVE = 280


def destination_options() -> list[dict]:
    return [
        {"type": "sqlite", "label": destination_label("sqlite"),
         "description": f"Transactional write to a separate protected SQLite database ({get_config().protected_db.name}).",
         "status": "active", "detail": "Written in one transaction after validation passes."},
        {"type": "file", "label": destination_label("file"),
         "description": "Protected XLSX / CSV download. The validated data is also written to the protected SQLite database.",
         "status": "active", "detail": "Formula-safe export generated from the published tables."},
        {"type": "bigquery", "label": destination_label("bigquery"),
         "description": "Optional cloud warehouse destination for protected data only.",
         "status": "not_configured",
         "detail": "Not configured: no project, dataset or service identity. Nothing is sent to BigQuery."},
    ]


# ───────────────────────── creation ─────────────────────────

def create_run(body: dict) -> str:
    source = get_source(body["source_id"])
    src = source.adapter()
    if not src.exists():
        raise ApiError(409, "SOURCE_MISSING", "The source database file is missing. Reset the workspace to restore it.")
    available = src.tables()
    tables = body.get("tables") or available
    unknown = [t for t in tables if t not in available]
    if unknown or not tables:
        raise ApiError(422, "VALIDATION_ERROR", "One or more selected tables do not exist in the source.",
                       {"unknown_tables": [str(t)[:60] for t in unknown]})
    tables = [t for t in available if t in set(tables)]  # source order, de-duplicated

    objective = body.get("objective")
    if objective not in OBJECTIVES:
        raise ApiError(422, "VALIDATION_ERROR", "Unknown business objective.")
    custom_text = None
    if objective == "custom":
        custom_text = " ".join(str(body.get("custom_objective") or "").split())
        if not custom_text:
            raise ApiError(422, "VALIDATION_ERROR", "Describe the custom objective.")
        if len(custom_text) > MAX_CUSTOM_OBJECTIVE:
            raise ApiError(422, "VALIDATION_ERROR",
                           f"The custom objective is limited to {MAX_CUSTOM_OBJECTIVE} characters.")

    destination = body.get("destination") or {}
    dest_type = destination.get("type")
    option = next((d for d in destination_options() if d["type"] == dest_type), None)
    if option is None:
        raise ApiError(422, "VALIDATION_ERROR", "Unknown destination type.")
    if option["status"] != "active":
        raise ApiError(422, "DESTINATION_NOT_CONFIGURED",
                       f"{option['label']} is not configured. Choose the protected SQLite or file destination.")
    short_hex = secrets.token_hex(3)
    default_dataset = (OBJECTIVES[objective]["default_dataset"] if source.kind == "sqlite_seeded"
                       else f"{'upload' if source.connector_id == 'file' else source.connector_id}_{source.id.split('_')[-1]}")
    raw_dataset = destination.get("dataset")
    dataset = sanitize_dataset(raw_dataset) if raw_dataset else default_dataset
    if not dataset:
        raise ApiError(422, "VALIDATION_ERROR", "The destination dataset name must contain letters or digits.")

    settings = get_settings()
    opts = body.get("options") or {}
    scan_mode = opts.get("scan_mode") or settings["scan_mode"]
    if scan_mode not in ("full", "sample"):
        raise ApiError(422, "VALIDATION_ERROR", "scan_mode must be 'full' or 'sample'.")
    if source.kind == "upload":
        # A novel file is always inspected in full, whatever the sampling setting says.
        scan_mode = "full"
    sample_size = None
    if scan_mode == "sample":
        sample_size = int(opts.get("sample_size") or settings["sample_size"])
        if not 1 <= sample_size <= 1_000_000:
            raise ApiError(422, "VALIDATION_ERROR", "sample_size must be between 1 and 1,000,000.")
    options = {"allow_email_recovery": bool(opts.get("allow_email_recovery", False)),
               "scan_mode": scan_mode, "sample_size": sample_size,
               "auto_recommend": bool(opts.get("auto_recommend", False))}

    now = now_iso()
    run_id = f"run_{datetime.now(timezone.utc).strftime('%Y%m%d')}_{short_hex}"
    short_id = "R-" + short_hex.upper()
    with meta(write=True) as conn:
        conn.execute(
            "INSERT INTO runs (id, short_id, source_id, source_name, source_kind, engine_label, tables_json, objective, "
            "custom_text, dest_type, dest_dataset, options_json, state, created_at, updated_at, actor) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?)",
            (run_id, short_id, source.id, source.name, source.kind, source.engine_label, json.dumps(tables),
             objective, custom_text, dest_type, dataset, json.dumps(options), now, now, reviewer_name()))
        for i, t in enumerate(tables):
            conn.execute(
                "INSERT INTO run_tables (run_id, name, display_name, ord, row_count) VALUES (?, ?, ?, ?, ?)",
                (run_id, t, src.table_display(t), i, src.row_count(t)))
        conn.execute("UPDATE runs SET stats_json = ? WHERE id = ?",
                     (json.dumps({"fields_total": sum(len(src.columns(t)) for t in tables)}), run_id))
    # Fix the source snapshot (real hash over schema + ordered rows of the selected tables).
    snapshot = src.snapshot_hash(tables)
    with meta(write=True) as conn:
        total = conn.execute("SELECT SUM(row_count) FROM run_tables WHERE run_id = ?", (run_id,)).fetchone()[0] or 0
        transition(conn, run_id, "SOURCE_READY", expect={"DRAFT"}, snapshot_hash=snapshot)
        emit(conn, run_id, "run.created", "source",
             f"Run created on {source.name}: {len(tables)} table(s), {total:,} record(s); snapshot fixed.",
             level="success", counts={"tables": len(tables), "records": total})
        audit.log(conn, "source.selected", run_id,
                  message=f"Source “{source.name}” ({source.engine_label}), {len(tables)} table(s), {total:,} records.",
                  counts={"tables": len(tables), "records": total})
        audit.log(conn, "run.created", run_id,
                  message=f"Objective: {OBJECTIVES[objective]['label']}; destination: {destination_label(dest_type)} · {dataset}; "
                          f"snapshot {snapshot[:12]}…"
                          + ("; the plan is prepared automatically after the scan." if options["auto_recommend"] else "."),
                  counts={"tables": len(tables), "records": total})
    return run_id


# ───────────────────────── serialisation ─────────────────────────

def _stage_statuses(run: sqlite3.Row, tables: list[sqlite3.Row], stats: dict, validation_counts: dict,
                    pending_reviews: int, rules_total: int, approval: dict | None) -> list[dict]:
    state, failed_stage = run["state"], run["failed_stage"]
    order = [k for k, _ in STAGES]
    done_upto = {   # index of the first stage that is NOT completed
        "DRAFT": 0, "SOURCE_READY": 1, "SCANNING": 1, "SCANNED": 2, "POLICY_PROPOSED": 2, "AWAITING_APPROVAL": 3,
        "REJECTED": 3, "APPROVED": 4, "TRANSFORMING": 4, "VALIDATING": 4, "VALIDATION_FAILED": 4,
        "READY_TO_PUBLISH": 5, "PUBLISHING": 5, "PUBLISHED": 6,
    }
    if state in ("FAILED", "CANCELLED"):
        first_open = order.index(failed_stage) if failed_stage in order else 1
    else:
        first_open = done_upto[state]
    current = {
        "DRAFT": ("current", "Preparing"), "SOURCE_READY": ("current", "Ready"), "SCANNING": ("running", "Running"),
        "SCANNED": ("current", "Ready"), "POLICY_PROPOSED": ("running", "Running"),
        "AWAITING_APPROVAL": ("needs_review", "Needs review"), "REJECTED": ("blocked", "Rejected"),
        "APPROVED": ("current", "Ready"), "TRANSFORMING": ("running", "Transforming"),
        "VALIDATING": ("running", "Validating"), "VALIDATION_FAILED": ("failed", "Validation failed"),
        "READY_TO_PUBLISH": ("current", "Ready"), "PUBLISHING": ("running", "Publishing"),
        "FAILED": ("failed", "Failed"), "CANCELLED": ("cancelled", "Cancelled"),
    }
    records_total = stats.get("records_total", sum(t["row_count"] for t in tables))
    transform = json.loads(run["transform_json"]) if run["transform_json"] else None
    publish = json.loads(run["publish_json"]) if run["publish_json"] else None
    previous = policy_service.previous_publication(run)     # the copy still in place while the plan is reopened
    standing_note = " (standing approval)" if approval and approval.get("standing") is not None else ""

    details = {
        "source": f"{len(tables)} table(s) · {records_total:,} records · {run['engine_label']}",
        "scan": (f"{stats.get('records_scanned', 0):,} of {stats.get('planned', records_total):,} records · "
                 f"{stats.get('findings_total', 0):,} findings")
        if stats and (stats.get("records_scanned") or state not in ("DRAFT", "SOURCE_READY")) else "Not started",
        "recommend": (f"{rules_total} field rule(s) · {run['provider_mode']} mode" if rules_total else "Not started"),
        "review": ("Not started" if not rules_total else
                   f"Approved v{approval['policy_version']} by {approval['reviewer']}{standing_note}" if approval else
                   "Rejected — revision required" if state == "REJECTED" else
                   f"{pending_reviews} decision(s) pending · policy v{run['policy_version']}" if pending_reviews else
                   f"Policy v{run['policy_version']} awaiting approval"),
        "transform": ("Not started" if not transform else
                      f"{transform['rows_processed']:,} of {transform['rows_total']:,} records staged"
                      + (f" · {validation_counts['passed']}/{validation_counts['total']} checks passed"
                         if validation_counts["total"] else "")),
        "publish": (f"{publish['rows']:,} records in {publish['tables']} table(s) · {run['dest_dataset']}" if publish
                    else f"The copy written under v{previous['policy_version']} stays in place "
                         f"({int(previous.get('rows') or 0):,} records) until this one is published" if previous
                    else "Blocked until validation passes" if state == "VALIDATION_FAILED" else "Not started"),
    }
    out = []
    for i, (key, label) in enumerate(STAGES):
        if i < first_open:
            status, status_label = "completed", "Completed"
            if key == "source":
                status_label = "Connected"
            elif key == "review":
                status_label = "Approved"
        elif i == first_open:
            status, status_label = current.get(state, ("current", "Ready"))
        else:
            status, status_label = "queued", "Queued"
            if state == "VALIDATION_FAILED" and key == "publish":
                status, status_label = "blocked", "Blocked"
        out.append({"key": key, "index": i + 1, "label": label, "status": status, "status_label": status_label,
                    "detail": details[key]})
    return out


def _waiting_on(run: sqlite3.Row, tables: list[sqlite3.Row], pending_reviews: int) -> dict:
    state = run["state"]
    v = run["policy_version"]
    if state == "SOURCE_READY":
        return {"actor": "analyst", "message": "Source snapshot is fixed. Start the scan to discover sensitive data.",
                "cta": {"action": "scan", "label": "Start scan"}}
    if state == "SCANNING":
        running = next((t for t in tables if t["scan_status"] == "running"), None)
        msg = (f"Scanning {running['name']} — {running['scanned_rows']:,} of {running['row_count']:,} records."
               if running else "Scan is queued and will start shortly.")
        return {"actor": "system", "message": msg, "cta": None}
    if state == "SCANNED" and run_options(run).get("auto_recommend") and jobs.is_running(run["id"]):
        return {"actor": "system", "message": "Scan complete. Preparing the protection plan.", "cta": None}
    if state == "SCANNED":
        return {"actor": "analyst", "message": "Scan complete. Generate the protection plan for your objective.",
                "cta": {"action": "recommend", "label": "Generate recommendations"}}
    if state in ("POLICY_PROPOSED", "DRAFT"):
        return {"actor": "system", "message": "Preparing the next step.", "cta": None}
    if state == "AWAITING_APPROVAL":
        msg = (f"{pending_reviews} decision(s) need your review before policy v{v} can be approved." if pending_reviews
               else f"Policy v{v} is ready for your approval.")
        previous = policy_service.previous_publication(run)
        if previous:
            msg += f" The copy written under v{previous['policy_version']} stays in place until this one is approved and written."
        elif run["refreshed_from"]:
            from . import refresh
            drift = (refresh.refresh_of(run) or {}).get("drift") or []
            msg += (f" This refresh found {len(drift)} difference(s) the approved plan does not cover; "
                    "the copy in place is not replaced until you approve." if drift else
                    " This is a refresh: the approved methods are filled in and the copy in place is not replaced "
                    "until you approve.")
        return {"actor": "analyst", "message": msg, "cta": {"action": "review", "label": "Review policy"}}
    if state == "REJECTED":
        return {"actor": "analyst", "message": f"Policy v{v} was rejected. Revise the plan and resubmit.",
                "cta": {"action": "revise", "label": "Revise policy"}}
    if state == "APPROVED":
        return {"actor": "analyst", "message": f"Policy v{v} is approved. Apply it to write the protected table.",
                "cta": {"action": "transform", "label": "Run transformation"}}
    if state == "TRANSFORMING":
        running = next((t for t in tables if t["transform_status"] == "running"), None)
        msg = (f"Transforming {running['name']} — {running['transformed_rows']:,} of {running['row_count']:,} records."
               if running else "Transformation is queued and will start shortly.")
        return {"actor": "system", "message": msg, "cta": None}
    if state == "VALIDATING":
        return {"actor": "system", "message": "Checking the staged output: integrity, cryptography, policy coverage and residual rescan.",
                "cta": None}
    if state == "VALIDATION_FAILED":
        return {"actor": "analyst", "message": "Validation failed. Publishing is blocked until the failures are resolved.",
                "cta": {"action": "view_validation", "label": "View validation"}}
    if state == "READY_TO_PUBLISH" and run["auto_publish"] and jobs.is_running(run["id"]):
        return {"actor": "system", "message": "Validation passed. Writing the protected table.", "cta": None}
    if state == "READY_TO_PUBLISH":
        return {"actor": "analyst", "message": "Validation passed. Review the evidence and publish explicitly.",
                "cta": {"action": "publish", "label": "Review & publish"}}
    if state == "PUBLISHING":
        return {"actor": "system", "message": "Writing validated data to the destination in one transaction.", "cta": None}
    if state == "PUBLISHED":
        return {"actor": "none", "message": "Protected dataset ready. Published and verified.",
                "cta": {"action": "view_destination", "label": "View protected dataset"}}
    stage = run["failed_stage"] or "scan"
    verb = "was cancelled" if state == "CANCELLED" else "failed"
    return {"actor": "analyst", "message": f"The {stage} stage {verb}. Nothing was published. You can retry safely.",
            "cta": {"action": "retry", "label": f"Retry {stage}"}}


def serialize_run(conn: sqlite3.Connection, run: sqlite3.Row) -> dict:
    run_id = run["id"]
    tables = conn.execute("SELECT * FROM run_tables WHERE run_id = ? ORDER BY ord", (run_id,)).fetchall()
    stats_raw = json.loads(run["stats_json"]) if run["stats_json"] else {}
    options = run_options(run)
    approval = policy_service.current_approval(conn, run) if run["policy_version"] else None
    rules_total = pending = 0
    if run["policy_version"]:
        row = conn.execute(
            "SELECT COUNT(*) AS n, SUM(CASE WHEN review_status = 'pending' THEN 1 ELSE 0 END) AS p "
            "FROM policy_rules WHERE run_id = ?", (run_id,)).fetchone()
        rules_total, pending = row["n"] or 0, row["p"] or 0
    vcounts = validation.summary_counts(conn, run)
    records_total = sum(t["row_count"] for t in tables)
    scanned = sum(t["scanned_rows"] for t in tables)
    planned = stats_raw.get("planned") or records_total
    transform = json.loads(run["transform_json"]) if run["transform_json"] else None
    publish = json.loads(run["publish_json"]) if run["publish_json"] else None
    fields_total = stats_raw.get("fields_total") or 0
    stats = {
        "records_total": records_total,
        "records_scanned": scanned,
        "findings_total": sum(t["findings"] for t in tables),
        "records_with_findings": sum(t["records_with_findings"] for t in tables),
        "records_with_high_risk": sum(t["records_high_risk"] for t in tables),
        "fields_with_findings": stats_raw.get("fields_with_findings", 0),
        "fields_total": fields_total,
        "info_types_detected": stats_raw.get("info_types_detected", 0),
        "needs_review_open": pending if run["policy_version"] else stats_raw.get("needs_review_fields", 0),
        "scan_coverage": round(scanned / records_total, 6) if records_total else 0.0,
        "transform": {
            "rows_processed": transform["rows_processed"], "rows_total": transform["rows_total"],
            "action_counts": {a: int(transform["action_counts"].get(a, 0)) for a in ACTIONS},
            "quarantined": transform["quarantined"],
        } if transform else None,
        "validation": vcounts,
        "publish": {"tables": publish["tables"], "rows": publish["rows"], "published_at": publish["published_at"]}
        if publish and run["state"] == "PUBLISHED" else None,
    }
    stage_stats = {**stats_raw, "records_total": records_total, "records_scanned": scanned, "planned": planned,
                   "findings_total": stats["findings_total"]} if (stats_raw or scanned) else {}
    duration = None
    if run["started_at"]:
        end = run["finished_at"] or (run["updated_at"] if run["state"] not in ACTIVE_STATES else now_iso())
        try:
            fmt = "%Y-%m-%dT%H:%M:%S.%fZ"
            duration = max(0, int((datetime.strptime(end, fmt) - datetime.strptime(run["started_at"], fmt)).total_seconds() * 1000))
        except ValueError:
            duration = None
    objective = OBJECTIVES.get(run["objective"], OBJECTIVES["custom"])
    from . import refresh                                    # refresh imports this module
    previous = policy_service.previous_publication(run)
    if previous:
        # in_place: the earlier copy is still the dataset's publication (nothing else replaced it meanwhile)
        previous = {"published_at": previous.get("published_at"), "policy_version": previous.get("policy_version"),
                    "rows": previous.get("rows"), "tables": previous.get("tables"), "in_place": owns_destination(run)}
    return {
        "id": run_id, "short_id": run["short_id"],
        "source": {"id": run["source_id"], "name": run["source_name"], "kind": run["source_kind"],
                   "engine_label": run["engine_label"]},
        "tables": [{
            "name": t["name"], "display_name": t["display_name"], "row_count": t["row_count"],
            "scanned_rows": t["scanned_rows"], "findings": t["findings"], "scan_status": t["scan_status"],
            "transformed_rows": t["transformed_rows"], "transform_status": t["transform_status"],
        } for t in tables],
        "objective": {"id": run["objective"], "label": objective["label"], "custom_text": run["custom_text"]},
        "destination": {"type": run["dest_type"], "label": destination_label(run["dest_type"]),
                        "dataset": run["dest_dataset"], "status": "active"},
        "options": {"allow_email_recovery": bool(options.get("allow_email_recovery")),
                    "scan_mode": options.get("scan_mode", "full"), "sample_size": options.get("sample_size")},
        "state": run["state"], "failed_stage": run["failed_stage"],
        "error": json.loads(run["error_json"]) if run["error_json"] and run["state"] in ("FAILED", "CANCELLED") else None,
        "snapshot_hash": run["snapshot_hash"], "policy_version": run["policy_version"], "approval": approval,
        # set while a published run is back in review: the copy it wrote earlier is still the one in the destination
        "previous_publication": previous,
        # refresh (this run refreshes a copy) · standing_approval / schedule (on a written copy) · refreshed_by
        **refresh.run_fields(conn, run),
        "stages": _stage_statuses(run, tables, stage_stats, vcounts, pending, rules_total, approval),
        "waiting_on": _waiting_on(run, tables, pending),
        "stats": stats,
        "created_at": run["created_at"], "updated_at": run["updated_at"], "started_at": run["started_at"],
        "finished_at": run["finished_at"], "duration_ms": duration, "actor": run["actor"],
    }


def get_run(run_id: str) -> dict:
    with meta() as conn:
        return serialize_run(conn, load_run(conn, run_id))


def list_runs(limit: int = 50) -> list[dict]:
    limit = max(1, min(int(limit), 200))
    with meta() as conn:
        rows = conn.execute("SELECT * FROM runs ORDER BY created_at DESC, id DESC LIMIT ?", (limit,)).fetchall()
        return [serialize_run(conn, r) for r in rows]


# ───────────────────────── actions ─────────────────────────

def begin_scan(run_id: str) -> None:
    """Move the run to SCANNING (the caller runs or submits the scan job)."""
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        transition(conn, run_id, "SCANNING", expect={"SOURCE_READY"}, action="Starting a scan",
                   started_at=run["started_at"] or now_iso(), failed_stage=None, error_json=None)
        audit.log(conn, "scan.started", run_id,
                  message=f"Scan started ({run_options(run)['scan_mode']} mode) on {len(run_tables(run))} table(s).")


def start_scan(run_id: str) -> None:
    begin_scan(run_id)
    jobs.submit(run_id, scan_job)


def start_transform(run_id: str, inject_fault: bool = False, auto_publish: bool = False) -> None:
    """``auto_publish``: the analyst pressed "Approve & write" — publish as soon as validation passes."""
    begin_transform(run_id, inject_fault, auto_publish)
    jobs.submit(run_id, transform_job, bool(inject_fault), bool(auto_publish))


def begin_transform(run_id: str, inject_fault: bool = False, auto_publish: bool = False) -> None:
    """Every gate of a transformation start (approval binding, unchanged source), then TRANSFORMING.
    The caller runs or submits the transform job; a refresh (refresh.py) runs it in its own job."""
    if inject_fault and not get_settings()["fault_injection_enabled"]:
        raise ApiError(409, "FAULT_INJECTION_DISABLED",
                       "The validation self-test is switched off. Enable it in Settings before using it.")
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        if run["state"] not in ("APPROVED", "VALIDATION_FAILED"):
            audit.log(conn, "transform.blocked", run_id, status="blocked", policy_version=run["policy_version"] or None,
                      message=f"Transformation refused in state {run['state']}: an approved policy is required.")
            conn.commit()
            raise invalid_state("Transformation requires an approved policy.", run["state"])
        ok, reason = policy_service.approval_binding_ok(conn, run)
        snapshot_ok = True
        if ok:
            current = get_source(run["source_id"]).adapter().snapshot_hash(run_tables(run))
            snapshot_ok = current == run["snapshot_hash"]
            if not snapshot_ok:
                reason = "The source changed after approval; the approved snapshot no longer exists."
        if not ok or not snapshot_ok:
            audit.log(conn, "transform.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                      message=f"Transformation refused: stale approval. {reason}")
            conn.commit()
            raise ApiError(409, "STALE_APPROVAL", f"{reason} Re-approve the current policy before transforming.")
        transition(conn, run_id, "TRANSFORMING", expect={"APPROVED", "VALIDATION_FAILED"},
                   action="Starting the transformation", attempt=run["attempt"] + 1, validation_status="not_run",
                   fault_injected=0, transform_json=None, failed_stage=None, error_json=None,
                   auto_publish=1 if auto_publish else 0)
        conn.execute("UPDATE run_tables SET transformed_rows = 0, transform_status = 'pending' WHERE run_id = ?", (run_id,))


def start_publish(run_id: str, confirm: bool) -> bool:
    """Returns True when this call was an idempotent replay of an already published run."""
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        if run["state"] == "PUBLISHED":
            # Idempotent: an already published run is never written twice.
            conn.execute("UPDATE publish_results SET replays = replays + 1 WHERE run_id = ?", (run_id,))
            emit(conn, run_id, "publish.replayed", "publish",
                 "Publish requested again: the run is already published; the stored result was returned and nothing was rewritten.",
                 "info")
            return True
        if not confirm:
            raise ApiError(422, "CONFIRMATION_REQUIRED", "Publishing is an explicit action: send confirm=true.")
        if run["state"] != "READY_TO_PUBLISH" or run["validation_status"] != "passed":
            audit.log(conn, "publish.blocked", run_id, status="blocked", policy_version=run["policy_version"] or None,
                      message=f"Publish refused in state {run['state']} (validation: {run['validation_status']}).")
            conn.commit()
            raise invalid_state("Publishing requires a passed validation of the current staged output.", run["state"])
        ok, reason = policy_service.approval_binding_ok(conn, run)
        if not ok:
            audit.log(conn, "publish.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                      message=f"Publish refused: stale approval. {reason}")
            conn.commit()
            raise ApiError(409, "STALE_APPROVAL", reason)
        transition(conn, run_id, "PUBLISHING", expect={"READY_TO_PUBLISH"}, action="Publishing")
    jobs.submit(run_id, publish_job)
    return False


def cancel_run(run_id: str) -> None:
    with meta() as conn:
        run = load_run(conn, run_id)
    if run["state"] not in ("SCANNING", "TRANSFORMING", "VALIDATING"):
        raise invalid_state("Only a running scan, transformation or validation can be cancelled.", run["state"])
    jobs.request_cancel(run_id)
    if not jobs.is_running(run_id):
        # No worker owns this run (e.g. after a restart): settle the state directly.
        with meta(write=True) as conn:
            run = load_run(conn, run_id)
            if run["state"] in ("SCANNING", "TRANSFORMING", "VALIDATING"):
                stage = "scan" if run["state"] == "SCANNING" else "transform"
                transition(conn, run_id, "CANCELLED", failed_stage=stage)
                emit(conn, run_id, "run.cancelled", stage, f"The {stage} stage was cancelled.", "warning")
                audit.log(conn, f"{stage}.cancelled", run_id, status="info", message=f"{stage.capitalize()} cancelled.")


def retry_run(run_id: str) -> None:
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        state, stage = run["state"], run["failed_stage"]
        auto_publish = bool(run["auto_publish"])     # a retry keeps what the analyst authorised
        if state == "VALIDATION_FAILED":
            target = "transform"
        elif state in ("FAILED", "CANCELLED"):
            target = stage or "scan"
        else:
            raise invalid_state("There is nothing to retry in the current run state.", state)
        audit.log(conn, "run.retry", run_id, status="info", message=f"Retry requested for the {target} stage.")
        if target == "scan":
            clear_scan_results(conn, run_id)
            fields_total = (json.loads(run["stats_json"]) if run["stats_json"] else {}).get("fields_total", 0)
            conn.execute("UPDATE runs SET stats_json = ? WHERE id = ?",
                         (json.dumps({"fields_total": fields_total}), run_id))
            transition(conn, run_id, "SOURCE_READY", action="Retrying the scan", failed_stage=None, error_json=None)
        elif target == "transform" and state != "VALIDATION_FAILED":
            ok, reason = policy_service.approval_binding_ok(conn, run)
            if not ok:
                conn.commit()
                raise ApiError(409, "STALE_APPROVAL", f"{reason} Reopen the plan and approve it again.")
            transition(conn, run_id, "APPROVED", action="Retrying the transformation", failed_stage=None, error_json=None)
        elif target == "publish":
            if run["validation_status"] != "passed":
                conn.commit()
                raise invalid_state("Publishing can only be retried after a passed validation.", state)
            transition(conn, run_id, "READY_TO_PUBLISH", action="Retrying the publish", failed_stage=None, error_json=None)
    if target == "scan":
        from . import refresh
        if not refresh.resume(run_id):       # a refresh runs its whole job again, not only the scan
            start_scan(run_id)
    elif target == "transform":
        start_transform(run_id, False, auto_publish)
    else:
        start_publish(run_id, True)


def recover_interrupted() -> int:
    """On startup: runs left in an active state by a previous process are marked FAILED (retryable)."""
    n = 0
    with meta(write=True) as conn:
        rows = conn.execute("SELECT id, state FROM runs WHERE state IN ('SCANNING', 'TRANSFORMING', 'VALIDATING', 'PUBLISHING', 'DRAFT', 'POLICY_PROPOSED')").fetchall()
        for r in rows:
            if jobs.is_running(r["id"]):
                continue
            stage = {"SCANNING": "scan", "TRANSFORMING": "transform", "VALIDATING": "transform",
                     "PUBLISHING": "publish", "DRAFT": "scan", "POLICY_PROPOSED": "scan"}[r["state"]]
            err = {"code": "INTERRUPTED", "message": f"The {stage} stage was interrupted by a service restart. Nothing was published. Retry is safe."}
            if r["state"] in ("DRAFT", "POLICY_PROPOSED"):
                conn.execute("UPDATE runs SET state = 'FAILED', failed_stage = ?, error_json = ?, updated_at = ? WHERE id = ?",
                             (stage, json.dumps(err), now_iso(), r["id"]))
            else:
                transition(conn, r["id"], "FAILED", failed_stage=stage, error_json=json.dumps(err))
            conn.execute("UPDATE run_tables SET scan_status = 'failed' WHERE run_id = ? AND scan_status = 'running'", (r["id"],))
            conn.execute("UPDATE run_tables SET transform_status = 'failed' WHERE run_id = ? AND transform_status = 'running'", (r["id"],))
            emit(conn, r["id"], "run.failed", stage, err["message"], "error")
            audit.log(conn, f"{stage}.failed", r["id"], status="failed", message=err["message"], actor="system", role="Service")
            n += 1
    return n
