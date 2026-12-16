"""Keep a written copy current: standing approval, refresh, schedule, and the demo aid that grows the source.

A **refresh** takes a published run and produces a new published copy of the same dataset from the
source as it is now. It is a new run over the same source, tables, objective, options and
destination. It reads the whole source again and rewrites the whole dataset in one transaction;
it is a full re-read and rewrite, not an append of the new rows.

The rule of this product does not bend for it: nothing is transformed or published without a human
approval that covers it. A refresh can therefore end in two ways.

* **A person approves it.** The refresh scans, proposes a plan, carries the methods of the approved
  plan over to the matching fields and stops in AWAITING_APPROVAL. This is what always happens
  when no standing approval exists, and what happens when the scan found something the approved
  plan does not cover (drift).
* **A standing approval covers it.** A person can say in advance, on a written copy: keep writing
  this dataset under this exact plan while the scan finds the same columns and the same kinds of
  sensitive data. That is recorded with who and when, for one *scope digest*
  (``policy_service.plan_scope_digest``: objective, destination, options and, per column, the kind
  of data found and the method chosen). A refresh whose plan has exactly that scope is approved by
  it, with an approval row bound to the new run's own policy digest, source snapshot and
  destination, and is then transformed, validated and published like any other run.

Only ``_decide`` writes such an approval, in one transaction that re-checks everything. Every later
gate (start of the transformation, the validation check, the publish) calls
``policy_service.approval_binding_ok``, which for a standing approval also requires the scope to
still match and the standing approval to still be in force. Switching it off, or reopening the
copy it was given on, stops a refresh that has not been written yet.
"""
from __future__ import annotations

import json
import logging
import os
import sqlite3
import sys
import threading
from datetime import datetime, timedelta, timezone

from . import audit, config, jobs, policy_service, runs, seeding
from .config import SEEDED_SOURCE_ID, get_config, reviewer_name, reviewer_role
from .db import meta, now_iso
from .destinations import owns_destination
from .enums import ACTIVE_STATES, INFO_LABELS
from .errors import ApiError, invalid_state
from .events import emit
from .policies import evaluate_checks, is_allowed, is_sensitive
from .scanner import scan_job
from .state import STATE_LABELS, destination_string, load_run, run_options, run_tables, transition
from .transforms.engine import transform_job

log = logging.getLogger("datashield.refresh")

INTERVALS = {"hourly": timedelta(hours=1), "daily": timedelta(days=1)}
MAX_GROW = 2000
DEFAULT_GROW = 250
MAX_SEEDED_CUSTOMERS = 99_999            # SUB-00001 … SUB-99999: the identifier keeps its five digits

# A refresh in one of these states is still open: a job is working on it or a person has to decide.
_OPEN_STATES = ("DRAFT", "SOURCE_READY", "SCANNING", "SCANNED", "POLICY_PROPOSED", "AWAITING_APPROVAL", "APPROVED",
                "TRANSFORMING", "VALIDATING", "READY_TO_PUBLISH", "PUBLISHING")
_TS = "%Y-%m-%dT%H:%M:%S.%fZ"

_start_lock = threading.Lock()           # one refresh is started at a time (check → create → submit)


# ───────────────────────── stored records ─────────────────────────

def _load(run: sqlite3.Row, column: str) -> dict | None:
    try:
        value = run[column]
    except (IndexError, KeyError):
        return None
    if not value:
        return None
    try:
        data = json.loads(value)
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def standing_of(run: sqlite3.Row) -> dict | None:
    """The standing-approval record stored on a run (in force only when ``enabled`` is true)."""
    return _load(run, "standing_json")


def schedule_of(run: sqlite3.Row) -> dict | None:
    return _load(run, "schedule_json")


def refresh_of(run: sqlite3.Row) -> dict | None:
    return _load(run, "refresh_json")


def _store(conn: sqlite3.Connection, run_id: str, column: str, value: dict | None) -> None:
    assert column in ("standing_json", "schedule_json", "refresh_json")
    conn.execute(f"UPDATE runs SET {column} = ? WHERE id = ?", (json.dumps(value) if value is not None else None, run_id))


def _parse(ts: str | None) -> datetime | None:
    try:
        return datetime.strptime(ts, _TS).replace(tzinfo=timezone.utc) if ts else None
    except ValueError:
        return None


def _iso(moment: datetime) -> str:
    moment = moment.astimezone(timezone.utc)
    return moment.strftime("%Y-%m-%dT%H:%M:%S.") + f"{moment.microsecond // 1000:03d}Z"


def running_refresh(conn: sqlite3.Connection, origin_id: str) -> sqlite3.Row | None:
    """The refresh of this copy that a job is working on right now, if any."""
    for row in conn.execute("SELECT * FROM runs WHERE refreshed_from = ? ORDER BY created_at DESC, id DESC", (origin_id,)):
        if (refresh_of(row) or {}).get("status") == "running" and jobs.is_running(row["id"]):
            return row
    return None


def _open_refresh(conn: sqlite3.Connection, origin_id: str) -> sqlite3.Row | None:
    """The latest refresh of this copy if it is still open (running, or waiting for a person)."""
    row = conn.execute("SELECT * FROM runs WHERE refreshed_from = ? ORDER BY created_at DESC, id DESC LIMIT 1",
                       (origin_id,)).fetchone()
    return row if row is not None and row["state"] in _OPEN_STATES else None


# ───────────────────────── run JSON ─────────────────────────

def _effective_status(run: sqlite3.Row, record: dict) -> str:
    status = record.get("status") or "running"
    if status != "running" or jobs.is_running(run["id"]):
        return status
    # no job owns it any more (e.g. the service restarted): say what the run state says
    state = run["state"]
    if state == "PUBLISHED":
        return "published"
    if state in ("AWAITING_APPROVAL", "APPROVED", "READY_TO_PUBLISH", "REJECTED"):
        return "needs_review"
    if state == "VALIDATION_FAILED":
        return "validation_failed"
    return "cancelled" if state == "CANCELLED" else "failed"


def run_fields(conn: sqlite3.Connection, run: sqlite3.Row) -> dict:
    """The refresh-related part of the run JSON (see runs.serialize_run)."""
    record = refresh_of(run) if run["refreshed_from"] else None
    refresh = None
    if record:
        refresh = {
            "from_run": run["refreshed_from"],
            # true when this refresh was approved by a standing approval (no person reviewed this run)
            "standing_approval": bool(record.get("standing_approval")),
            # true when a standing approval was in force on the copy when the refresh was decided
            "standing_available": bool(record.get("standing_available")),
            "drift": record.get("drift") or [],
            "rows_before": int(record.get("rows_before") or 0),
            "rows_after": int(record.get("rows_after") or 0),
            "new_rows": int(record.get("new_rows") or 0),
            "tables": record.get("tables") or [],
            "status": _effective_status(run, record),
            "reason": record.get("reason"),
            "trigger": record.get("trigger") or "manual",
            "prefilled": record.get("prefilled"),
            "started_at": record.get("started_at"), "finished_at": record.get("finished_at"),
        }
    standing = standing_of(run)
    schedule = schedule_of(run) or {}
    newer = conn.execute("SELECT id FROM runs WHERE refreshed_from = ? ORDER BY created_at DESC, id DESC LIMIT 1",
                         (run["id"],)).fetchone()
    return {
        "refresh": refresh,
        # by / at: who gave it and when (for one that was switched off: who switched it off and when)
        "standing_approval": ({"enabled": bool(standing.get("enabled")), "by": standing.get("by"),
                               "at": standing.get("at"), "plan_digest": standing.get("plan_digest"),
                               "ended": standing.get("ended"), "moved_to": standing.get("moved_to")}
                              if standing else None),
        "refreshed_by": newer["id"] if newer else None,
        "schedule": {"every": schedule.get("every") if schedule.get("every") in INTERVALS else "off",
                     "next_run_at": schedule.get("next_run_at"), "last_run_at": schedule.get("last_run_at"),
                     "last_result": schedule.get("last_result")},
    }


# ───────────────────────── standing approval ─────────────────────────

def end_standing(conn: sqlite3.Connection, run: sqlite3.Row, reason: str) -> bool:
    """Switch a standing approval off (inside the caller's transaction). → whether one was in force."""
    current = standing_of(run)
    if not current or not current.get("enabled"):
        return False
    _store(conn, run["id"], "standing_json",
           {"enabled": False, "by": reviewer_name(), "role": reviewer_role(), "at": now_iso(), "ended": reason,
            "given_by": current.get("by"), "given_at": current.get("at"), "plan_digest": current.get("plan_digest")})
    audit.log(conn, "refresh.standing_approval", run["id"], status="info", policy_version=run["policy_version"],
              message=f"Standing approval ended ({reason}). It was given by {current.get('by')} on {current.get('at')} "
                      f"for plan digest {str(current.get('plan_digest'))[:12]}…. Refreshes of dataset "
                      f"“{run['dest_dataset']}” wait for a person again.")
    return True


def standing_in_force(conn: sqlite3.Connection, run: sqlite3.Row, standing: dict) -> tuple[bool, str]:
    """Is the standing approval a refresh was approved under still in force where it was given?

    ``standing`` is what the approval row of the refresh carries. Used by
    ``policy_service.approval_binding_ok`` for a refresh that has not been published yet."""
    origin_id = standing.get("from_run")
    if not origin_id or run["refreshed_from"] != origin_id:
        return False, "The standing approval was not given for the copy this run refreshes."
    origin = conn.execute("SELECT * FROM runs WHERE id = ?", (origin_id,)).fetchone()
    if origin is None:
        return False, "The copy the standing approval was given on no longer exists."
    current = standing_of(origin)
    if origin["state"] != "PUBLISHED" or not current or not current.get("enabled"):
        return False, "The standing approval was switched off, or its copy reopened, before this refresh was written."
    if current.get("scope_digest") != standing.get("scope_digest") or current.get("at") != standing.get("given_at"):
        return False, "The standing approval in force is not the one this refresh was approved under."
    return True, ""


def set_standing_approval(run_id: str, enabled: bool) -> None:
    """Give or withdraw a standing approval on a written copy.

    Giving it means: keep writing this dataset under this exact plan to this destination while the
    scan finds the same columns and the same kinds of sensitive data. It is an approval, so it is
    recorded with who and when, and only the approver role may call it (identity.py)."""
    with meta() as conn:
        run = load_run(conn, run_id)
    if not enabled:
        with meta(write=True) as conn:
            run = load_run(conn, run_id)
            if run["state"] != "PUBLISHED":      # reopening a copy has already ended its standing approval
                raise invalid_state("A standing approval exists only on a written copy.", run["state"])
            if end_standing(conn, run, "switched off"):
                emit(conn, run_id, "refresh.standing_approval", "review",
                     f"Standing approval switched off by {reviewer_name()}. Refreshes of this copy wait for a person again.",
                     level="info")
        return
    if run["state"] != "PUBLISHED":
        raise invalid_state("A standing approval can only be given on a written copy.", run["state"])
    if not owns_destination(run):
        raise ApiError(409, "NOT_CURRENT_COPY",
                       "This copy was replaced by a later write to the same dataset. Give the standing approval on the current copy.")
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        if run["state"] != "PUBLISHED":
            raise invalid_state("A standing approval can only be given on a written copy.", run["state"])
        ok, reason = policy_service.approval_binding_ok(conn, run)
        if not ok:
            raise ApiError(409, "STALE_APPROVAL", f"{reason} A standing approval needs an intact approval of this copy.")
        approval = policy_service.current_approval(conn, run)
        rules = policy_service.load_rules(conn, run_id)
        record = {"enabled": True, "by": reviewer_name(), "role": reviewer_role(), "at": now_iso(),
                  "plan_digest": approval["policy_digest"],
                  "scope_digest": policy_service.plan_scope_digest(run, rules), "given_on_run": run_id}
        _store(conn, run_id, "standing_json", record)
        sensitive = sum(1 for r in rules if is_sensitive(r["info_type"]))
        emit(conn, run_id, "refresh.standing_approval", "review",
             f"Standing approval given by {record['by']}: refreshes of “{run['dest_dataset']}” are written under this "
             "plan without a new review while the scan finds the same columns and the same kinds of sensitive data.",
             level="success", counts={"rules": len(rules), "sensitive_rules": sensitive})
        audit.log(conn, "refresh.standing_approval", run_id, policy_version=run["policy_version"],
                  message=f"Standing approval given for plan digest {record['plan_digest'][:12]}… (policy "
                          f"v{run['policy_version']}, scope {record['scope_digest'][:12]}…) → {destination_string(run)}. "
                          "A refresh is written without a new review only while its scan finds the same columns and "
                          "the same kinds of sensitive data; anything else waits for a person.",
                  counts={"rules": len(rules), "sensitive_rules": sensitive})


# ───────────────────────── schedule ─────────────────────────

def set_schedule(run_id: str, every: str) -> None:
    """Set how often a written copy is refreshed: ``off``, ``hourly`` or ``daily``.

    A due schedule starts a refresh only while a standing approval is in force on the copy."""
    if every not in ("off", *INTERVALS):
        raise ApiError(422, "VALIDATION_ERROR", "every must be 'off', 'hourly' or 'daily'.")
    with meta() as conn:
        run = load_run(conn, run_id)
    if every != "off":
        if run["state"] != "PUBLISHED":
            raise invalid_state("Only a written copy can be refreshed on a schedule.", run["state"])
        if not owns_destination(run):
            raise ApiError(409, "NOT_CURRENT_COPY",
                           "This copy was replaced by a later write to the same dataset. Schedule the current copy.")
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        previous = schedule_of(run) or {}
        if every != "off" and run["state"] != "PUBLISHED":
            raise invalid_state("Only a written copy can be refreshed on a schedule.", run["state"])
        now = datetime.now(timezone.utc)
        record = {"every": every, "next_run_at": _iso(now + INTERVALS[every]) if every != "off" else None,
                  "last_run_at": previous.get("last_run_at"), "last_result": previous.get("last_result")}
        _store(conn, run_id, "schedule_json", record)
        standing = standing_of(run)
        covered = bool(standing and standing.get("enabled"))
        audit.log(conn, "refresh.scheduled", run_id, status="info",
                  message=(f"Refresh schedule switched off for dataset “{run['dest_dataset']}”." if every == "off" else
                           f"Refresh schedule set to {every} for dataset “{run['dest_dataset']}”; next run {record['next_run_at']}. "
                           + ("A standing approval is in force." if covered else
                              "No standing approval is in force, so a due refresh is skipped until one is given.")))
        emit(conn, run_id, "refresh.scheduled", "publish",
             "Refresh schedule switched off." if every == "off" else f"Refresh schedule set to {every}.", level="info")


def scheduler_enabled() -> bool:
    """``DATASHIELD_SCHEDULER=0`` switches the background scheduler off, ``=1`` on.
    Unset: on, except inside a test process, where tests call ``scheduler_tick`` themselves."""
    flag = (os.environ.get("DATASHIELD_SCHEDULER") or "").strip().lower()
    if flag in ("0", "off", "false", "no"):
        return False
    if flag in ("1", "on", "true", "yes"):
        return True
    return "pytest" not in sys.modules


def _note_schedule(run_id: str, result: str) -> None:
    with meta(write=True) as conn:
        run = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
        record = schedule_of(run) if run is not None else None
        if record and record.get("last_result") != result:
            _store(conn, run_id, "schedule_json", {**record, "last_result": result})


def scheduler_tick(now: datetime | None = None) -> list[dict]:
    """One pass over the refresh schedules: start a refresh for every due schedule that has a
    standing approval in force. → what was done, one entry per due schedule.

    A due schedule without a standing approval is skipped (it stays due). So is one whose last
    refresh is still open, so a refresh that waits for a person does not pile up copies of itself."""
    now = now or datetime.now(timezone.utc)
    with meta() as conn:
        rows = conn.execute("SELECT * FROM runs WHERE schedule_json IS NOT NULL ORDER BY created_at, id").fetchall()
    done: list[dict] = []
    acting = config.set_acting("Scheduler", "System")       # scheduled work is attributed to the scheduler
    try:
        for run in rows:
            record = schedule_of(run)
            due = _parse((record or {}).get("next_run_at"))
            if not record or record.get("every") not in INTERVALS or due is None or due > now:
                continue
            standing = standing_of(run)
            skip = None
            if run["state"] != "PUBLISHED":
                skip = "not_a_written_copy"
            elif not (standing and standing.get("enabled")):
                skip = "no_standing_approval"
            else:
                with meta() as conn:
                    waiting = _open_refresh(conn, run["id"])
                if waiting is not None:
                    skip = "refresh_running" if jobs.is_running(waiting["id"]) else "waiting_for_review"
            if skip is None:
                try:
                    new_id = start_refresh(run["id"], trigger="schedule")
                except ApiError as exc:
                    skip = "refused_" + exc.code.lower()
                else:
                    with meta(write=True) as conn:
                        fresh = load_run(conn, run["id"])
                        current = schedule_of(fresh) or record
                        _store(conn, run["id"], "schedule_json",
                               {**current, "next_run_at": _iso(now + INTERVALS[record["every"]]),
                                "last_run_at": _iso(now), "last_result": "started"})
                    done.append({"run_id": run["id"], "action": "started", "new_run_id": new_id})
                    continue
            _note_schedule(run["id"], "skipped_" + skip)
            done.append({"run_id": run["id"], "action": "skipped", "reason": skip})
    finally:
        config.reset_acting(acting)
    return done


_scheduler_stop = threading.Event()
_scheduler_thread: threading.Thread | None = None


def start_scheduler(interval: float = 60.0) -> bool:
    """Start the background thread that calls ``scheduler_tick`` once a minute (app lifespan)."""
    global _scheduler_thread
    if not scheduler_enabled() or (_scheduler_thread is not None and _scheduler_thread.is_alive()):
        return False
    _scheduler_stop.clear()

    def loop() -> None:
        while not _scheduler_stop.wait(interval):
            try:
                scheduler_tick()
            except Exception as exc:  # noqa: BLE001 - the scheduler never dies; type only, messages could echo data
                log.error("scheduler tick failed type=%s", type(exc).__name__)

    _scheduler_thread = threading.Thread(target=loop, name="datashield-scheduler", daemon=True)
    _scheduler_thread.start()
    return True


def stop_scheduler() -> None:
    global _scheduler_thread
    _scheduler_stop.set()
    thread, _scheduler_thread = _scheduler_thread, None
    if thread is not None and thread.is_alive():
        thread.join(timeout=2)


# ───────────────────────── drift ─────────────────────────

def _key(rule: dict) -> tuple[str, str, str]:
    return rule["table"], rule["column"], rule["info_type"]


def _label(info_type: str | None) -> str:
    return INFO_LABELS.get(info_type, info_type) if info_type else "column"


def compute_drift(approved: list[dict], found: list[dict], ctx) -> list[dict]:
    """What the new scan found that the approved plan does not cover. Metadata only: table, column, infoType.

    ``approved``: the rules of the copy being refreshed; ``found``: the rules proposed from the new scan."""
    old = {_key(r): r for r in approved}
    new = {_key(r): r for r in found}
    old_cols = {(t, c) for t, c, _ in old}
    new_cols = {(t, c) for t, c, _ in new}
    out: list[dict] = []

    def add(kind: str, table: str, column: str, info_type: str | None, detail: str) -> None:
        out.append({"kind": kind, "table": table, "column": column, "info_type": info_type, "detail": detail})

    for table, column in sorted(new_cols - old_cols):
        types = sorted(it for t, c, it in new if (t, c) == (table, column) and is_sensitive(it))
        for info_type in types or ["NON_SENSITIVE"]:
            add("new_column", table, column, info_type,
                f"New column, not in the approved plan ({_label(info_type)}).")
    for table, column in sorted(old_cols - new_cols):
        add("column_removed", table, column, None, "A column of the approved plan is no longer in the source.")
    for table, column, info_type in sorted(new.keys() - old.keys()):
        if (table, column) in old_cols and is_sensitive(info_type):
            add("new_info_type", table, column, info_type,
                f"{_label(info_type)} was found in this column; the approved plan has no method for it here.")
    for table, column, info_type in sorted(old.keys() - new.keys()):
        if (table, column) in new_cols and is_sensitive(info_type):
            add("info_type_gone", table, column, info_type,
                f"{_label(info_type)} was in this column when the plan was approved and is no longer found.")
    for key in sorted(old.keys() & new.keys()):
        before, after = old[key], new[key]
        table, column, info_type = key
        if before["scope"] != after["scope"]:
            add("scope_changed", table, column, info_type,
                f"{_label(info_type)} was approved as {before['scope'].lower()}-level data and is now found as "
                f"{after['scope'].lower()}-level data.")
        elif not is_allowed(after, before["action"], ctx)[0]:
            add("action_unavailable", table, column, info_type,
                f"The approved method ({before['action']}) is not available for this field any more.")
        elif after["needs_review"] and not (before["needs_review"] and before["review_status"] == "accepted"):
            add("review_new", table, column, info_type,
                f"The scan now flags uncertain {_label(info_type)} findings here that nobody has reviewed.")
    return out


def _prefill(approved: list[dict], found: list[dict], ctx) -> tuple[dict[str, dict], int, int]:
    """Carry the approved method, review decision and note over to every field the new scan found again.
    → (changed rules by id, methods carried over, review decisions carried over)."""
    old = {_key(r): r for r in approved}
    updated: dict[str, dict] = {}
    n_actions = n_reviews = 0
    for rule in found:
        before = old.get(_key(rule))
        if before is None or before["scope"] != rule["scope"]:
            continue                                     # nothing was approved for this exact finding
        changed = dict(rule)
        if before["action"] != rule["action"] and is_allowed(rule, before["action"], ctx)[0]:
            changed["action"] = before["action"]
            n_actions += 1
        if rule["needs_review"] and rule["review_status"] == "pending" and before["needs_review"] \
                and before["review_status"] == "accepted":
            changed["review_status"] = "accepted"        # the decision a person already made on this field
            n_reviews += 1
        if (before["rationale"] or None) != (rule["rationale"] or None):
            changed["rationale"] = before["rationale"] or None
        if (changed["action"], changed["review_status"], changed["rationale"]) != \
                (rule["action"], rule["review_status"], rule["rationale"]):
            updated[rule["id"]] = changed
    return updated, n_actions, n_reviews


def _drift_text(drift: list[dict], limit: int = 8) -> str:
    parts = [f"{d['table']}.{d['column']}" + (f" ({d['info_type']})" if d["info_type"] else "") + f": {d['kind']}"
             for d in drift[:limit]]
    return "; ".join(parts) + (f"; and {len(drift) - limit} more" if len(drift) > limit else "")


# ───────────────────────── start ─────────────────────────

def start_refresh(run_id: str, trigger: str = "manual") -> str:
    """Start a refresh of a written copy. → id of the new run (a background job is working on it).

    The new run is created at once (so its source snapshot is fixed and it can be returned); the job
    then scans, proposes, compares with the approved plan and either stops for a person or, under a
    standing approval and without drift, transforms, validates and publishes."""
    with _start_lock:
        with meta() as conn:
            origin = load_run(conn, run_id)
            if origin["state"] != "PUBLISHED":
                raise invalid_state("Only a written copy can be refreshed.", origin["state"])
            busy = running_refresh(conn, run_id)
            if busy is not None:
                raise ApiError(409, "REFRESH_RUNNING",
                               f"A refresh of this copy is already running ({busy['short_id']}).", {"run_id": busy["id"]})
            published = conn.execute("SELECT rows, tables_json FROM publish_results WHERE run_id = ?", (run_id,)).fetchone()
        if not owns_destination(origin):
            raise ApiError(409, "NOT_CURRENT_COPY",
                           "This copy was replaced by a later write to the same dataset. Refresh the current copy instead.")
        options = run_options(origin)
        new_id = runs.create_run({
            "source_id": origin["source_id"], "tables": run_tables(origin), "objective": origin["objective"],
            "custom_objective": origin["custom_text"],
            "destination": {"type": origin["dest_type"], "dataset": origin["dest_dataset"]},
            "options": {"allow_email_recovery": options.get("allow_email_recovery", False),
                        "scan_mode": options.get("scan_mode"), "sample_size": options.get("sample_size"),
                        "auto_recommend": options.get("auto_recommend", False)},
        })
        before = json.loads(published["tables_json"]) if published else {}
        with meta(write=True) as conn:
            new = load_run(conn, new_id)
            after = {r["name"]: r["row_count"] for r in conn.execute(
                "SELECT name, row_count FROM run_tables WHERE run_id = ? ORDER BY ord", (new_id,))}
            rows_before, rows_after = sum(int(v) for v in before.values()), sum(after.values())
            standing = standing_of(origin)
            record = {
                "from_run": run_id, "trigger": trigger, "status": "running", "reason": None,
                "standing_approval": False, "standing_available": bool(standing and standing.get("enabled")),
                "drift": [], "rows_before": rows_before, "rows_after": rows_after, "new_rows": rows_after - rows_before,
                "tables": [{"name": t, "rows_before": int(before.get(t, 0)), "rows_after": n,
                            "new_rows": n - int(before.get(t, 0))} for t, n in after.items()],
                "prefilled": None, "started_at": now_iso(), "finished_at": None,
            }
            conn.execute("UPDATE runs SET refreshed_from = ?, refresh_json = ? WHERE id = ?",
                         (run_id, json.dumps(record), new_id))
            how = "by the schedule" if trigger == "schedule" else f"by {reviewer_name()}"
            emit(conn, new_id, "refresh.started", "source",
                 f"Refresh of the copy written by {origin['short_id']} started {how}: the source now holds "
                 f"{rows_after:,} record(s), the copy {rows_before:,} ({rows_after - rows_before:+,}). "
                 "The whole dataset is read again and rewritten.",
                 counts={"rows_before": rows_before, "rows_after": rows_after, "new_rows": rows_after - rows_before})
            emit(conn, run_id, "refresh.started", "publish",
                 f"A refresh of this copy started ({new['short_id']}). This copy stays in place until the refresh is published.",
                 counts={"rows_before": rows_before, "rows_after": rows_after})
            audit.log(conn, "refresh.started", new_id,
                      message=f"Refresh of dataset “{origin['dest_dataset']}” started {how} from {origin['short_id']} "
                              f"(policy v{origin['policy_version']}): full re-read and rewrite, {rows_before:,} → "
                              f"{rows_after:,} record(s). "
                              + ("A standing approval is in force." if record["standing_available"]
                                 else "No standing approval: it will wait for a person."),
                      counts={"rows_before": rows_before, "rows_after": rows_after,
                              "new_rows": rows_after - rows_before})
        runs.begin_scan(new_id)
        jobs.submit(new_id, refresh_job)
        return new_id


def resume(run_id: str) -> bool:
    """Retry of a refresh whose scan failed or was cancelled: run the refresh job again, not a plain scan.
    → False when the run is not an unfinished refresh (the caller then starts an ordinary scan)."""
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        record = refresh_of(run) if run["refreshed_from"] else None
        if not record or record.get("settled"):
            return False
        _store(conn, run_id, "refresh_json", {**record, "status": "running", "reason": None, "finished_at": None})
    runs.begin_scan(run_id)
    jobs.submit(run_id, refresh_job)
    return True


# ───────────────────────── the job ─────────────────────────

def _state(run_id: str) -> str | None:
    with meta() as conn:
        row = conn.execute("SELECT state FROM runs WHERE id = ?", (run_id,)).fetchone()
    return row["state"] if row else None


def refresh_job(run_id: str, cancel: threading.Event) -> None:
    """scan → plan → compare with the approved plan → stop for a person, or (standing approval, no
    drift) transform → validate → publish. Every stage is the ordinary one; only ``_decide`` is new."""
    try:
        scan_job(run_id, cancel)                           # records its own failure or cancellation
        if _state(run_id) == "SCANNED":                    # (auto_recommend runs have proposed already)
            policy_service.propose(run_id, cancel.is_set)
        if _state(run_id) != "AWAITING_APPROVAL" or cancel.is_set():
            return
        if _decide(run_id) != "approved":
            return
        try:
            runs.begin_transform(run_id, False, True)
        except ApiError as exc:
            # the approval stopped binding between the decision and the write (standing approval
            # withdrawn, or the source changed again): back to a person
            _back_to_review(run_id, exc.code.lower(), exc.message)
            return
        transform_job(run_id, cancel, False, True)         # validates, then publishes only if every check passed
    finally:
        _settle(run_id)


def _back_to_review(run_id: str, reason: str, why: str) -> None:
    try:
        policy_service.revise(run_id)
    except ApiError:
        pass
    with meta(write=True) as conn:
        run = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
        record = refresh_of(run) if run is not None else None
        if record:
            _store(conn, run_id, "refresh_json", {**record, "status": "needs_review", "reason": reason,
                                                  "standing_approval": False, "finished_at": now_iso()})
            emit(conn, run_id, "refresh.review_required", "review",
                 f"The refresh was not written: {why} It waits for a person.", level="warning")
            audit.log(conn, "refresh.review_required", run_id, status="blocked", policy_version=run["policy_version"],
                      actor="system", role="Refresh",
                      message=f"Refresh not written under the standing approval ({reason}): {why}")


def _decide(run_id: str) -> str:
    """Carry the approved plan over, compare, and either record the standing approval or stop.
    → ``approved`` (the run is APPROVED under a standing approval) or ``review``.

    One write transaction: the standing approval is read, checked and applied atomically."""
    acting = config.set_acting("system", "Refresh")        # plan changes made here are the engine's, not a person's
    try:
        with meta(write=True) as conn:
            run = load_run(conn, run_id)
            record = refresh_of(run) or {}
            if run["state"] != "AWAITING_APPROVAL" or not run["refreshed_from"]:
                return "review"
            origin = conn.execute("SELECT * FROM runs WHERE id = ?", (run["refreshed_from"],)).fetchone()
            if origin is None:
                _store(conn, run_id, "refresh_json", {**record, "status": "needs_review", "reason": "origin_missing",
                                                      "finished_at": now_iso()})
                return "review"
            ctx = policy_service.context_for(run)
            approved = policy_service.load_rules(conn, origin["id"])
            found = policy_service.load_rules(conn, run_id)
            drift = compute_drift(approved, found, ctx)

            # 1. the methods and review decisions of the approved plan, on every field found again
            updated, n_actions, n_reviews = _prefill(approved, found, ctx)
            policy_service._commit_edit(
                conn, run, "AWAITING_APPROVAL", {r["id"]: r for r in found}, updated,
                headline=f"carried over from the approved plan of {origin['short_id']}: {n_actions} method(s), "
                         f"{n_reviews} review decision(s)", audit_action="refresh.prefilled")
            run = load_run(conn, run_id)
            rules = policy_service.load_rules(conn, run_id)
            record["prefilled"] = {"actions": n_actions, "reviews": n_reviews, "rules": len(updated)}

            # 2. does a standing approval cover exactly this plan?
            standing = standing_of(origin)
            in_force = bool(standing and standing.get("enabled") and origin["state"] == "PUBLISHED")
            record["standing_available"] = in_force
            scope = policy_service.plan_scope_digest(run, rules)
            reason = None
            if drift:
                reason = "drift"
            elif not in_force:
                reason = "no_standing_approval"
            elif not policy_service.approval_binding_ok(conn, origin)[0] or \
                    standing.get("scope_digest") != policy_service.plan_scope_digest(origin, approved):
                reason = "standing_approval_not_intact"   # the copy's own approval or plan is not what was approved
            elif scope != standing.get("scope_digest"):
                reason = "drift"                           # belt and braces: any difference the list did not name
                drift = [{"kind": "plan_differs", "table": "", "column": "", "info_type": None,
                          "detail": "The plan of this refresh does not have the scope the standing approval covers."}]
            elif any(r["review_status"] == "pending" for r in rules) or \
                    any(c["status"] == "fail" for c in evaluate_checks(rules, ctx)):
                reason = "policy_checks"                   # the gates of an ordinary approval apply here too

            if reason is None:
                digest = policy_service.policy_digest(run, rules)
                v = run["policy_version"]
                note = (f"Standing approval, no drift. Given by {standing['by']} on {standing['at']} for plan digest "
                        f"{str(standing.get('plan_digest'))[:12]}…; applied to this refresh of {origin['short_id']} "
                        "because its scan found the same columns and the same kinds of sensitive data and every "
                        "field keeps its approved method. No person reviewed this run.")
                conn.execute("UPDATE approvals SET valid = 0 WHERE run_id = ?", (run_id,))
                conn.execute(
                    "INSERT INTO approvals (run_id, policy_version, policy_digest, snapshot_hash, objective, destination, "
                    "reviewer, role, approved_at, note, valid, standing_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
                    (run_id, v, digest, run["snapshot_hash"], run["objective"], destination_string(run),
                     standing["by"], standing.get("role") or "Approver", now_iso(), note,
                     json.dumps({"from_run": origin["id"], "plan_digest": standing.get("plan_digest"),
                                 "scope_digest": standing["scope_digest"], "given_by": standing["by"],
                                 "given_at": standing["at"]})))
                transition(conn, run_id, "APPROVED", expect={"AWAITING_APPROVAL"}, action="Standing approval",
                           rejected_json=None)
                record.update(standing_approval=True, drift=[], reason=None)
                _store(conn, run_id, "refresh_json", record)
                emit(conn, run_id, "policy.approved", "review",
                     f"Policy v{v} approved under the standing approval given by {standing['by']} on "
                     f"{standing['at'][:10]}: no drift, same methods. Writing the refreshed copy.",
                     level="success", counts={"version": v, "standing": 1})
                audit.log(conn, "policy.approved", run_id, policy_version=v,
                          actor=standing["by"], role=f"{standing.get('role') or 'Approver'} · standing approval",
                          message=f"Approved policy v{v} (digest {digest[:12]}…) for snapshot {run['snapshot_hash'][:12]}… "
                                  f"→ {destination_string(run)} under the standing approval given by {standing['by']} on "
                                  f"{standing['at']} for plan digest {str(standing.get('plan_digest'))[:12]}…: no drift "
                                  f"against {origin['short_id']}, same scope ({scope[:12]}…). No person reviewed this run.",
                          counts={"rules": len(rules), "standing": 1})
                return "approved"

            record.update(standing_approval=False, drift=drift, status="needs_review", reason=reason,
                          finished_at=now_iso())
            _store(conn, run_id, "refresh_json", record)
            if drift:
                kinds: dict[str, int] = {}
                for d in drift:
                    kinds[d["kind"]] = kinds.get(d["kind"], 0) + 1
                emit(conn, run_id, "refresh.drift", "review",
                     f"The source changed in a way the approved plan does not cover ({len(drift)} difference(s)): "
                     f"{_drift_text(drift, 4)}. Nothing was written; a person has to review this plan.",
                     level="warning", counts={"drift": len(drift), **kinds})
                audit.log(conn, "refresh.drift", run_id, status="blocked" if in_force else "info",
                          policy_version=run["policy_version"], actor="system", role="Refresh",
                          message=f"Refresh stopped for review: {len(drift)} difference(s) against the approved plan of "
                                  f"{origin['short_id']}: {_drift_text(drift)}. "
                                  + ("The standing approval does not cover this; nothing was written."
                                     if in_force else "No standing approval was in force."),
                          counts={"drift": len(drift), **kinds})
            else:
                text = {
                    "no_standing_approval": "No standing approval is in force on the copy, so this refresh waits for a person. "
                                            "The approved methods are filled in.",
                    "standing_approval_not_intact": "The standing approval could not be matched to the approved plan of the "
                                                    "copy, so this refresh waits for a person.",
                    "policy_checks": "The carried-over plan does not pass the approval checks, so this refresh waits for a person.",
                }[reason]
                emit(conn, run_id, "refresh.review_required", "review", text, level="info",
                     counts={"methods_carried_over": n_actions, "reviews_carried_over": n_reviews})
                audit.log(conn, "refresh.review_required", run_id, status="info", policy_version=run["policy_version"],
                          actor="system", role="Refresh", message=f"Refresh waits for approval ({reason}). {text}",
                          counts={"methods_carried_over": n_actions, "reviews_carried_over": n_reviews})
            return "review"
    finally:
        config.reset_acting(acting)


def _settle(run_id: str) -> None:
    """Record how the refresh job ended (the publish itself is settled by ``after_publish``)."""
    try:
        with meta(write=True) as conn:
            run = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            record = refresh_of(run) if run is not None else None
            if not record:
                return
            if record.get("status") == "running":
                state = run["state"]
                status = {"PUBLISHED": "published", "AWAITING_APPROVAL": "needs_review", "APPROVED": "needs_review",
                          "READY_TO_PUBLISH": "needs_review", "VALIDATION_FAILED": "validation_failed",
                          "CANCELLED": "cancelled"}.get(state, "failed")
                record = {**record, "status": status, "finished_at": now_iso(),
                          "reason": record.get("reason") or (None if status == "published" else
                                                             f"stopped while {STATE_LABELS.get(state, state)}")}
                _store(conn, run_id, "refresh_json", record)
            origin = conn.execute("SELECT * FROM runs WHERE id = ?", (run["refreshed_from"],)).fetchone()
            schedule = schedule_of(origin) if origin is not None else None
            if schedule and record.get("trigger") == "schedule" and record["status"] != "published":
                result = record["status"] + (f": {record['reason']}" if record.get("reason") else "")
                _store(conn, origin["id"], "schedule_json", {**schedule, "last_result": result})
    except Exception as exc:  # noqa: BLE001 - bookkeeping must not turn a finished job into a crash
        log.error("refresh settle failed run=%s type=%s", run_id, type(exc).__name__)


def after_publish(conn: sqlite3.Connection, run_id: str, table_counts: dict[str, int]) -> None:
    """Called in the transaction that records a verified publish (destinations._publish).

    When the published run is a refresh, it is now the current copy of the dataset: the schedule
    moves to it, and so does the standing approval when the new plan has exactly the scope the
    standing approval covers. If a person approved a different plan (drift), the standing approval
    ends: it was given for the old scope and has to be given again on the new copy."""
    run = load_run(conn, run_id)
    record = refresh_of(run) if run["refreshed_from"] else None
    if not record or record.get("settled"):
        return                                             # not a refresh, or a later rewrite of one
    before = {t["name"]: int(t.get("rows_before") or 0) for t in record.get("tables") or []}
    rows_after = sum(int(n) for n in table_counts.values())
    rows_before = int(record.get("rows_before") or 0)
    record.update(status="published", reason=None, settled=True, finished_at=now_iso(), rows_after=rows_after,
                  new_rows=rows_after - rows_before,
                  tables=[{"name": t, "rows_before": before.get(t, 0), "rows_after": int(n),
                           "new_rows": int(n) - before.get(t, 0)} for t, n in table_counts.items()])
    _store(conn, run_id, "refresh_json", record)
    origin = conn.execute("SELECT * FROM runs WHERE id = ?", (run["refreshed_from"],)).fetchone()
    moved: list[str] = []
    if origin is not None:
        schedule = schedule_of(origin)
        if schedule and schedule.get("every") in INTERVALS:
            stamp = now_iso()
            _store(conn, run_id, "schedule_json", {"every": schedule["every"], "next_run_at": schedule.get("next_run_at"),
                                                   "last_run_at": stamp, "last_result": "published"})
            _store(conn, origin["id"], "schedule_json", {"every": "off", "next_run_at": None, "last_run_at": stamp,
                                                         "last_result": "published", "moved_to": run_id})
            moved.append("schedule")
        standing = standing_of(origin)
        if standing and standing.get("enabled"):
            rules = policy_service.load_rules(conn, run_id)
            if policy_service.plan_scope_digest(run, rules) == standing.get("scope_digest"):
                _store(conn, run_id, "standing_json", {**standing, "moved_from": origin["id"]})
                _store(conn, origin["id"], "standing_json",
                       {"enabled": False, "by": standing.get("by"), "role": standing.get("role"), "at": standing.get("at"),
                        "plan_digest": standing.get("plan_digest"), "moved_to": run_id,
                        "ended": "moved to the refreshed copy"})
                moved.append("standing approval")
            else:
                _store(conn, origin["id"], "standing_json",
                       {"enabled": False, "by": standing.get("by"), "role": standing.get("role"), "at": standing.get("at"),
                        "plan_digest": standing.get("plan_digest"),
                        "ended": "the copy was replaced under a plan with a different scope"})
                audit.log(conn, "refresh.standing_approval", run_id, status="info", actor="system", role="Refresh",
                          policy_version=run["policy_version"],
                          message=f"The standing approval given by {standing.get('by')} on {standing.get('at')} ended: the "
                                  "refreshed copy was approved by a person under a plan with a different scope. "
                                  "Give a new standing approval on this copy to keep refreshing it automatically.")
    how = "under the standing approval" if record.get("standing_approval") else "after a person approved it"
    emit(conn, run_id, "refresh.completed", "publish",
         f"Refreshed copy written {how}: {rows_after:,} record(s), {rows_after - rows_before:+,} against the copy it replaced."
         + (f" The {' and the '.join(moved)} moved to this copy." if moved else ""),
         level="success", counts={"rows_before": rows_before, "rows_after": rows_after, "new_rows": rows_after - rows_before})
    audit.log(conn, "refresh.completed", run_id, policy_version=run["policy_version"], actor="system", role="Refresh",
              message=f"Refresh of dataset “{run['dest_dataset']}” published {how}: {rows_before:,} → {rows_after:,} "
                      f"record(s) (full rewrite). It replaces the copy written by "
                      f"{origin['short_id'] if origin is not None else run['refreshed_from']}."
                      + (f" Moved to this copy: {', '.join(moved)}." if moved else ""),
              counts={"rows_before": rows_before, "rows_after": rows_after, "new_rows": rows_after - rows_before})
    if origin is not None:
        emit(conn, origin["id"], "refresh.completed", "publish",
             f"This copy was replaced by its refresh {run['short_id']} ({rows_after:,} record(s)).", level="info")


# ───────────────────────── demo aid: make the built-in source grow ─────────────────────────

def grow_seeded_source(customers: int = DEFAULT_GROW) -> dict:
    """Append ``customers`` new synthetic customers, with their billing, usage, ticket and device
    rows, to the built-in source database, so a refresh has something new to pick up.

    This is the one place the engine writes to a source, and only to the built-in synthetic one. It
    only ever appends rows made by the same generator as the seed (``seeding.append_customers``);
    it never changes or removes a row. A workspace reset rebuilds the source at its original size.
    Runs that fixed their snapshot before the growth can no longer be transformed (the source
    changed after they read it); a written copy is brought up to date with a refresh."""
    try:
        n = int(customers)
    except (TypeError, ValueError):
        raise ApiError(422, "VALIDATION_ERROR", f"customers must be a whole number between 1 and {MAX_GROW}.") from None
    if not 1 <= n <= MAX_GROW:
        raise ApiError(422, "VALIDATION_ERROR", f"customers must be between 1 and {MAX_GROW}.")
    cfg = get_config()
    if not cfg.source_db.exists():
        raise ApiError(409, "SOURCE_MISSING", "The source database file is missing. Reset the workspace to restore it.")
    with meta() as conn:      # a run that is reading the source right now must not see it change under it
        active = [r for r in conn.execute("SELECT id, short_id, state FROM runs WHERE source_id = ?", (SEEDED_SOURCE_ID,))
                  if r["state"] in ACTIVE_STATES or (r["state"] in _OPEN_STATES and jobs.is_running(r["id"]))]
    if active:
        raise ApiError(409, "SOURCE_BUSY",
                       f"A run is reading the source right now ({active[0]['short_id']}). Let it finish, then grow the source.",
                       {"run_id": active[0]["id"]})
    current = seeding.table_counts(cfg.source_db)
    if current["customer_profiles"] + n > MAX_SEEDED_CUSTOMERS:
        raise ApiError(409, "SOURCE_LIMIT", f"The built-in source is limited to {MAX_SEEDED_CUSTOMERS:,} customers.")
    result = seeding.append_customers(cfg.source_db, n)
    added = sum(result["added"].values())
    audit.log_now("source.grown", status="info",
                  message=f"Built-in source grew by {n:,} synthetic customer(s): {added:,} row(s) appended, now "
                          f"{result['rows']:,} rows in {result['tables']} tables. Rows were only appended; none was changed.",
                  counts={"customers": n, "rows_added": added, "rows": result["rows"]})
    return {"ok": True, "source_id": SEEDED_SOURCE_ID, "customers_added": n, "rows_added": added,
            "added": result["added"], "row_counts": result["per_table"], "rows": result["rows"]}
