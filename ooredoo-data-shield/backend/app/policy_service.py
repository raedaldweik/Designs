"""Policy lifecycle: propose → edit (versioned) → approve / reject. All gates server-side."""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3

from . import audit, recommendations, settings_store
from .classification import build_rules
from .config import reviewer_name, reviewer_role
from .db import meta, now_iso
from .enums import ACTIONS, METHODS, OBJECTIVES
from .errors import ApiError, invalid_state
from .events import emit
from .policies import (MAX_RATIONALE, PolicyContext, allowed_actions, evaluate_checks, is_allowed, is_sensitive,
                       join_groups, output_type)
from .sources.registry import get_source
from .state import destination_string, load_run, run_options, run_tables, transition

EDITABLE_STATES = {"POLICY_PROPOSED", "AWAITING_APPROVAL", "APPROVED", "REJECTED", "VALIDATION_FAILED",
                   "READY_TO_PUBLISH", "FAILED", "CANCELLED"}
REOPEN_STATES = {"APPROVED", "REJECTED", "VALIDATION_FAILED", "READY_TO_PUBLISH", "FAILED", "CANCELLED"}


def context_for(run: sqlite3.Row) -> PolicyContext:
    tables = run_tables(run)
    try:
        relationships = get_source(run["source_id"]).adapter().relationships(tables)
    except Exception:  # noqa: BLE001 - a missing source must not break policy reads
        relationships = []
    return PolicyContext(objective=run["objective"],
                         allow_email_recovery=bool(run_options(run).get("allow_email_recovery")),
                         relationships=relationships, table_count=len(tables))


def _rule_from_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"], "table": row["tbl"], "column": row["col"], "info_type": row["info_type"],
        "scope": row["scope"], "severity": row["severity"], "coarse": bool(row["coarse"]),
        "col_type": row["col_type"], "findings": row["findings"], "records": row["records"],
        "evidence": row["evidence"], "sample_masked": json.loads(row["sample_masked"] or "[]"),
        "recommended_action": row["recommended_action"], "action": row["action"],
        "explanation": row["explanation"], "provenance": row["provenance"], "certainty": row["certainty"],
        "needs_review": bool(row["needs_review"]), "review_status": row["review_status"],
        "rationale": row["rationale"],
    }


def load_rules(conn: sqlite3.Connection, run_id: str) -> list[dict]:
    rows = conn.execute("SELECT * FROM policy_rules WHERE run_id = ? ORDER BY ord", (run_id,)).fetchall()
    return [_rule_from_row(r) for r in rows]


def policy_digest(run: sqlite3.Row, rules: list[dict]) -> str:
    canonical = {
        "objective": run["objective"], "destination": destination_string(run),
        "options": run_options(run), "snapshot": run["snapshot_hash"],
        "rules": sorted([[r["id"], r["table"], r["column"], r["info_type"], r["scope"], r["action"],
                          r["review_status"], r["rationale"] or ""] for r in rules]),
    }
    return hashlib.sha256(json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def plan_scope_digest(run: sqlite3.Row, rules: list[dict]) -> str:
    """What a plan covers, independent of the run that carries it: objective, destination, options and,
    for every column, the kind of data found there and the method chosen for it.

    Unlike ``policy_digest`` it contains no rule ids and no source snapshot, so two runs over the same
    dataset have the same scope digest exactly when the scan found the same columns and the same kinds
    of sensitive data and every one of them is protected the same way. A standing approval is given for
    one scope digest and can never bind a plan with another (see ``approval_binding_ok``)."""
    canonical = {
        "objective": run["objective"], "destination": destination_string(run), "options": run_options(run),
        "rules": sorted([[r["table"], r["column"], r["info_type"], r["scope"], r["action"]] for r in rules]),
    }
    return hashlib.sha256(json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def current_approval(conn: sqlite3.Connection, run: sqlite3.Row) -> dict | None:
    row = conn.execute(
        "SELECT * FROM approvals WHERE run_id = ? AND valid = 1 AND policy_version = ? ORDER BY id DESC LIMIT 1",
        (run["id"], run["policy_version"])).fetchone()
    if not row:
        return None
    standing = None
    if row["standing_json"]:
        try:
            standing = json.loads(row["standing_json"])
        except ValueError:
            standing = {}                 # unreadable ⇒ still a standing approval, and it can bind nothing
    return {
        "policy_version": row["policy_version"], "reviewer": row["reviewer"], "role": row["role"],
        "approved_at": row["approved_at"], "policy_digest": row["policy_digest"],
        "snapshot_hash": row["snapshot_hash"], "destination": row["destination"], "note": row["note"],
        # None for an approval a person gave on this run; for a standing approval applied by a refresh:
        # {"from_run", "plan_digest", "scope_digest", "given_by", "given_at"}
        "standing": standing,
    }


def approval_binding_ok(conn: sqlite3.Connection, run: sqlite3.Row) -> tuple[bool, str]:
    """Is there an approval bound to exactly this policy version, rule set, snapshot and destination?

    A standing approval (applied by a refresh, see refresh.py) has to pass the same four comparisons
    against this run's own digest, snapshot and destination, and two more: the plan must still have
    exactly the scope the person approved in advance, and until the copy is written the standing
    approval must still be in force where it was given."""
    approval = current_approval(conn, run)
    if not approval:
        return False, "No valid approval exists for the current policy version."
    rules = load_rules(conn, run["id"])
    if approval["policy_digest"] != policy_digest(run, rules):
        return False, "The approved rule set no longer matches the current policy."
    if approval["snapshot_hash"] != run["snapshot_hash"]:
        return False, "The approval was given for a different source snapshot."
    if approval["destination"] != destination_string(run):
        return False, "The approval was given for a different destination."
    standing = approval["standing"]
    if standing is not None:
        if not standing.get("scope_digest") or standing["scope_digest"] != plan_scope_digest(run, rules):
            return False, "The standing approval does not cover this plan: its columns, findings or methods differ."
        if run["state"] != "PUBLISHED":
            from .refresh import standing_in_force
            ok, why = standing_in_force(conn, run, standing)
            if not ok:
                return False, why
        return True, (f"Standing approval given by {standing.get('given_by')} on {str(standing.get('given_at'))[:10]} "
                      f"for plan digest {str(standing.get('plan_digest'))[:12]}… covers policy "
                      f"v{approval['policy_version']}: same scope, this snapshot and destination.")
    return True, f"Approval v{approval['policy_version']} by {approval['reviewer']} matches policy, snapshot and destination."


def discard_staging(conn: sqlite3.Connection, run_id: str) -> None:
    from .config import get_config
    path = get_config().staging_dir / f"{run_id}.sqlite"
    for suffix in ("", "-wal", "-shm", "-journal"):
        try:
            os.unlink(str(path) + suffix)
        except OSError:
            pass
    conn.execute("UPDATE runs SET validation_status = 'not_run', transform_json = NULL, fault_injected = 0 WHERE id = ?",
                 (run_id,))
    conn.execute("UPDATE run_tables SET transformed_rows = 0, transform_status = 'pending' WHERE run_id = ?", (run_id,))


# ───────────────────────── propose ─────────────────────────

def propose(run_id: str, should_stop=None) -> None:
    with meta() as conn:
        run = load_run(conn, run_id)
        if run["state"] != "SCANNED":
            raise invalid_state("Recommendations can only be generated after a completed scan.", run["state"])
        ctx = context_for(run)
        # Defaults a reviewer set in the policy catalogue apply to every proposal made from now on.
        from .policy_catalog import default_overrides
        ctx.defaults = default_overrides(settings_store.read(conn))
        options = run_options(run)
        sample_note = ""
        if options.get("scan_mode") == "sample":
            sample_note = f" · sample of first {options.get('sample_size'):,} rows per table"
        rules = build_rules(conn, run_id, run_tables(run), sample_note)
    short = run["short_id"].lower()
    for i, rule in enumerate(rules, start=1):
        rule["id"] = f"rule_{short}_{i:03d}"
    recommendations.recommend(rules, ctx)
    # Optional local SLM: may flag text columns the detectors could not classify — review-only suggestions.
    try:
        outcome = recommendations.suggest_columns(rules, get_source(run["source_id"]).adapter(), ctx, should_stop)
    except Exception as exc:  # noqa: BLE001 - the model layer can never break a proposal
        outcome = {"mode": "rules", "model": None, "asked": 0, "accepted": 0, "discarded": [],
                   "fallback_reason": f"Local model step failed ({type(exc).__name__}); deterministic rules were used."}

    with meta(write=True) as conn:
        transition(conn, run_id, "POLICY_PROPOSED", expect={"SCANNED"}, action="Generating recommendations",
                   policy_version=1, provider_mode=outcome["mode"])
        conn.execute("DELETE FROM policy_rules WHERE run_id = ?", (run_id,))
        for i, r in enumerate(rules):
            r["action"] = r["recommended_action"]
            r["review_status"] = "pending" if r["needs_review"] else "not_required"
            conn.execute(
                "INSERT INTO policy_rules (id, run_id, ord, tbl, col, info_type, scope, severity, coarse, col_type, "
                "findings, records, evidence, sample_masked, recommended_action, action, explanation, provenance, "
                "certainty, needs_review, review_status, rationale) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)",
                (r["id"], run_id, i, r["table"], r["column"], r["info_type"], r["scope"], r["severity"],
                 1 if r["coarse"] else 0, r["col_type"], r["findings"], r["records"], r["evidence"],
                 json.dumps(r["sample_masked"]), r["recommended_action"], r["action"], r["explanation"],
                 r["provenance"], r["certainty"], 1 if r["needs_review"] else 0, r["review_status"]))
        run = load_run(conn, run_id)
        stored = load_rules(conn, run_id)
        conn.execute(
            "INSERT OR REPLACE INTO policy_versions (run_id, version, created_at, actor, digest, change_summary) "
            "VALUES (?, 1, ?, ?, ?, ?)",
            (run_id, now_iso(), "system", policy_digest(run, stored), "Initial proposal"))
        sensitive = [r for r in stored if is_sensitive(r["info_type"])]
        pending = sum(1 for r in stored if r["review_status"] == "pending")
        counts = {a.lower(): sum(1 for r in sensitive if r["action"] == a) for a in ACTIONS}
        provider_text = ("deterministic rules" if outcome["mode"] == "rules"
                         else f"deterministic rules + local model {outcome['model'] or ''}".strip())
        emit(conn, run_id, "policy.proposed", "recommend",
             f"Protection plan v1 proposed for {len(stored)} field rule(s) by {provider_text}.",
             level="success", counts={"rules": len(stored), "sensitive_rules": len(sensitive), **counts})
        if outcome["accepted"]:
            emit(conn, run_id, "policy.model_suggestions", "recommend",
                 f"The local model flagged {outcome['accepted']} column(s) the detectors could not classify. "
                 "They are suggestions only and wait for your review.",
                 level="warning", counts={"asked": outcome["asked"], "suggested": outcome["accepted"]})
        if outcome["discarded"]:
            emit(conn, run_id, "policy.model_output_discarded", "recommend",
                 f"{len(outcome['discarded'])} local-model answer(s) were invalid and discarded.",
                 level="warning", counts={"discarded": len(outcome["discarded"])})
        if outcome["fallback_reason"]:
            emit(conn, run_id, "policy.rules_fallback", "recommend", outcome["fallback_reason"], level="warning")
        audit.log(conn, "policy.proposed", run_id, policy_version=1, actor="system", role="Policy engine",
                  message=f"Plan v1: {len(stored)} rules ({len(sensitive)} sensitive), provider: {provider_text}."
                          + (f" {outcome['accepted']} local-model suggestion(s) await review." if outcome["accepted"] else "")
                          + (f" {len(outcome['discarded'])} invalid model answer(s) discarded." if outcome["discarded"] else ""),
                  counts={"rules": len(stored), **counts, "needs_review": pending,
                          "model_asked": outcome["asked"], "model_suggested": outcome["accepted"],
                          "model_discarded": len(outcome["discarded"])})
        transition(conn, run_id, "AWAITING_APPROVAL", expect={"POLICY_PROPOSED"})
        emit(conn, run_id, "review.required", "review",
             (f"{pending} decision(s) need analyst review before approval." if pending
              else "Plan is ready for analyst approval."),
             level="warning" if pending else "info", counts={"needs_review": pending})


# ───────────────────────── read ─────────────────────────

def _decorate(rule: dict, ctx: PolicyContext) -> dict:
    out = dict(rule)
    out["allowed"] = allowed_actions(rule, ctx)
    out["overridden"] = rule["action"] != rule["recommended_action"]
    out["output_type"] = output_type(rule, ctx)
    out.pop("coarse", None)
    out.pop("col_type", None)
    return out


def get_policy(run_id: str) -> dict:
    with meta() as conn:
        run = load_run(conn, run_id)
        rules = load_rules(conn, run_id)
        approval = current_approval(conn, run)
    ctx = context_for(run)
    objective = OBJECTIVES.get(run["objective"], OBJECTIVES["custom"])
    provider_mode = run["provider_mode"] if run["provider_mode"] in ("rules", "slm") else "rules"
    provider = {"mode": provider_mode,
                "label": (recommendations.slm_label(recommendations.slm_config()["model"]) if provider_mode == "slm"
                          else recommendations.RULES_LABEL)}
    base = {
        "run_id": run_id, "version": run["policy_version"], "state": run["state"],
        "objective": {"id": run["objective"], "label": objective["label"]},
        "destination": destination_string(run), "provider": provider,
        "approval": approval,
        "rejected": json.loads(run["rejected_json"]) if run["rejected_json"] and run["state"] == "REJECTED" else None,
        "rationale": objective["rationale"] + (
            f" Stated purpose: “{run['custom_text']}”." if run["objective"] == "custom" and run["custom_text"] else ""),
    }
    zero = {a: 0 for a in ACTIONS}
    if not rules:
        return {**base, "editable": False, "rules": [],
                "summary": {"actions": dict(zero), "findings_by_action": dict(zero), "rules_total": 0,
                            "sensitive_rules": 0, "unresolved": 0, "overrides": 0},
                "checks": [], "can_approve": False,
                "blocking": ["No protection plan has been proposed yet. Complete the scan and generate recommendations."]}
    checks = evaluate_checks(rules, ctx)
    sensitive = [r for r in rules if is_sensitive(r["info_type"])]
    actions, by_findings = dict(zero), dict(zero)
    for r in sensitive:
        actions[r["action"]] += 1
        by_findings[r["action"]] += r["findings"]
    unresolved = sum(1 for r in rules if r["review_status"] == "pending")
    blocking = [f"{c['label']}: {c['detail']}" for c in checks if c["status"] == "fail"]
    state = run["state"]
    if state != "AWAITING_APPROVAL":
        note = {
            "REJECTED": "The plan was rejected. Revise it and resubmit for approval.",
            "APPROVED": "This policy version is already approved.",
            "PUBLISHED": "The run is published; its policy is read-only.",
        }.get(state)
        if note and state == "REJECTED":
            blocking.insert(0, note)
    return {
        **base,
        "editable": state in EDITABLE_STATES,
        "rules": [_decorate(r, ctx) for r in rules],
        "summary": {"actions": actions, "findings_by_action": by_findings, "rules_total": len(rules),
                    "sensitive_rules": len(sensitive), "unresolved": unresolved,
                    "overrides": sum(1 for r in rules if r["action"] != r["recommended_action"])},
        "checks": checks,
        "can_approve": state == "AWAITING_APPROVAL" and not any(c["status"] == "fail" for c in checks),
        "blocking": blocking,
    }


# ───────────────────────── edit ─────────────────────────

def _open_for_edit(conn: sqlite3.Connection, run_id: str):
    run = load_run(conn, run_id)
    state = run["state"]
    if state == "PUBLISHED":
        # one explicit step: a written copy is changed only after it was reopened (POST …/revise)
        raise invalid_state("The run is published; its policy is read-only. Reopen the plan first to change "
                            "the written copy.", state)
    if state not in EDITABLE_STATES or run["policy_version"] < 1:
        raise invalid_state("The policy cannot be edited in the current run state.", state)
    if state in ("FAILED", "CANCELLED") and run["failed_stage"] == "scan":
        raise invalid_state("The policy cannot be edited before a completed scan.", state)
    return run, state, context_for(run), {r["id"]: r for r in load_rules(conn, run_id)}


def _commit_edit(conn: sqlite3.Connection, run: sqlite3.Row, state: str, rules: dict[str, dict],
                 updated: dict[str, dict], headline: str | None = None, audit_action: str = "policy.edited") -> bool:
    """Store changed rules as ONE new policy version; invalidate any approval. → whether anything changed."""
    run_id = run["id"]
    effective = {rid: r for rid, r in updated.items()
                 if (r["action"], r["review_status"], r["rationale"]) !=
                 (rules[rid]["action"], rules[rid]["review_status"], rules[rid]["rationale"])}
    if not effective:
        return False
    new_version = run["policy_version"] + 1
    for rid, r in effective.items():
        conn.execute("UPDATE policy_rules SET action = ?, review_status = ?, rationale = ? WHERE id = ? AND run_id = ?",
                     (r["action"], r["review_status"], r["rationale"], rid, run_id))
        conn.execute(
            "INSERT INTO review_decisions (run_id, rule_id, policy_version, action, review_status, has_rationale, actor, ts) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (run_id, rid, new_version, r["action"], r["review_status"], 1 if r["rationale"] else 0,
             reviewer_name(), now_iso()))
    conn.execute("UPDATE approvals SET valid = 0 WHERE run_id = ?", (run_id,))
    if state in REOPEN_STATES:
        transition(conn, run_id, "AWAITING_APPROVAL", action="Editing the policy",
                   policy_version=new_version, failed_stage=None, error_json=None, rejected_json=None)
        discard_staging(conn, run_id)
    else:
        conn.execute("UPDATE runs SET policy_version = ?, updated_at = ? WHERE id = ?",
                     (new_version, now_iso(), run_id))
    run2 = load_run(conn, run_id)
    stored = load_rules(conn, run_id)
    n_actions = sum(1 for rid, r in effective.items() if r["action"] != rules[rid]["action"])
    n_reviews = sum(1 for rid, r in effective.items() if r["review_status"] != rules[rid]["review_status"])
    summary = headline or f"{n_actions} action change(s), {n_reviews} review decision(s)"
    conn.execute(
        "INSERT OR REPLACE INTO policy_versions (run_id, version, created_at, actor, digest, change_summary) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (run_id, new_version, now_iso(), reviewer_name(), policy_digest(run2, stored), summary))
    msg = f"Policy edited → v{new_version}: {summary}."
    if state in REOPEN_STATES:
        msg += " Any earlier approval was invalidated and staged output discarded; re-approval is required."
    emit(conn, run_id, "policy.edited", "review", msg, counts={"version": new_version, "rules_changed": len(effective)})
    audit.log(conn, audit_action, run_id, policy_version=new_version, message=msg,
              counts={"rules_changed": len(effective), "action_changes": n_actions, "reviews": n_reviews})
    return True


def _propagate_join_key(rule: dict, ctx: PolicyContext, rules: dict[str, dict], updated: dict[str, dict]) -> None:
    """A join key must use one method in every linked table: mirror the change onto its peers."""
    if rule["scope"] != "COLUMN":
        return
    node = (rule["table"], rule["column"])
    for group in join_groups(ctx.relationships):
        if node not in group:
            continue
        for rid, other in rules.items():
            if rid == rule["id"] or other["scope"] != "COLUMN" or other["info_type"] != rule["info_type"] \
                    or (other["table"], other["column"]) not in group:
                continue
            peer = updated.get(rid) or dict(other)
            if peer["action"] != rule["action"] and is_allowed(peer, rule["action"], ctx)[0]:
                peer["action"] = rule["action"]
                updated[rid] = peer


def patch_policy(run_id: str, changes: list[dict]) -> dict:
    if not changes:
        raise ApiError(422, "VALIDATION_ERROR", "No policy changes were supplied.")
    violations: list[dict] = []
    with meta(write=True) as conn:
        run, state, ctx, rules = _open_for_edit(conn, run_id)
        updated: dict[str, dict] = {}
        for change in changes:
            rule_id = change.get("rule_id")
            rule = updated.get(rule_id) or (dict(rules[rule_id]) if rule_id in rules else None)
            if rule is None:
                violations.append({"rule_id": str(rule_id)[:80], "code": "UNKNOWN_RULE",
                                   "message": "This rule does not belong to the run."})
                continue
            where = f"{rule['table']}.{rule['column']} ({rule['info_type']})"
            action = change.get("action")
            rationale = change.get("rationale")
            if rationale is not None:                    # optional note; never required
                rationale = str(rationale).strip()
                if len(rationale) > MAX_RATIONALE:
                    violations.append({"rule_id": rule_id, "code": "RATIONALE_TOO_LONG",
                                       "message": f"{where}: the note is limited to {MAX_RATIONALE} characters."})
                    continue
                rule["rationale"] = rationale or None
            changed_action = False
            if action is not None:
                if action not in ACTIONS:
                    violations.append({"rule_id": rule_id, "code": "UNKNOWN_ACTION",
                                       "message": f"{where}: unknown action."})
                    continue
                ok, reason = is_allowed(rule, action, ctx)
                if not ok:
                    violations.append({"rule_id": rule_id, "code": "ACTION_NOT_ALLOWED",
                                       "message": f"{where}: {action} is not allowed. {reason}"})
                    continue
                changed_action = action != rule["action"]
                if changed_action and rule["needs_review"]:
                    rule["review_status"] = "accepted"   # an explicit analyst decision resolves the review
                rule["action"] = action
            if change.get("accept_review"):
                if not rule["needs_review"]:
                    violations.append({"rule_id": rule_id, "code": "REVIEW_NOT_REQUIRED",
                                       "message": f"{where}: this rule is not flagged for review."})
                    continue
                rule["review_status"] = "accepted"
            if action is not None and rationale is None and rule["action"] == rule["recommended_action"] \
                    and rules[rule_id]["action"] != rule["action"]:
                rule["rationale"] = None                 # back to the recommendation: the old note no longer applies
            updated[rule_id] = rule
            if changed_action:
                _propagate_join_key(rule, ctx, rules, updated)

        if violations:
            conn.rollback()
            conn.execute("BEGIN IMMEDIATE")
            audit.log(conn, "policy.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                      message=f"Policy edit rejected by hard policy: {len(violations)} violation(s). Nothing was changed.",
                      counts={"violations": len(violations)})
            emit(conn, run_id, "policy.edit_blocked", "review",
                 f"Policy edit blocked: {len(violations)} violation(s) of hard policy.", level="warning",
                 counts={"violations": len(violations)})
            conn.commit()
            raise ApiError(422, "POLICY_VIOLATION",
                           violations[0]["message"] if len(violations) == 1
                           else f"{len(violations)} changes violate the hard policy. Nothing was changed.",
                           {"violations": violations})
        _commit_edit(conn, run, state, rules, updated)
    return get_policy(run_id)


def apply_all(run_id: str, action: str) -> dict:
    """Set every sensitive rule to one method, or restore the agent's recommendation everywhere.
    Review statuses are left alone; the result is one new policy version."""
    if action not in METHODS and action != "RECOMMENDED":
        raise ApiError(422, "VALIDATION_ERROR", "action must be HASH, MASK, ENCRYPT or RECOMMENDED.")
    with meta(write=True) as conn:
        run, state, ctx, rules = _open_for_edit(conn, run_id)
        updated: dict[str, dict] = {}
        for rid, rule in rules.items():
            if action == "RECOMMENDED":
                target = rule["recommended_action"]
            elif is_sensitive(rule["info_type"]):
                target = action
            else:
                continue
            if target != rule["action"] and is_allowed(rule, target, ctx)[0]:
                updated[rid] = {**rule, "action": target}
        headline = ("restored the recommended method on " if action == "RECOMMENDED"
                    else f"applied {action} to ") + f"{len(updated)} rule(s)"
        _commit_edit(conn, run, state, rules, updated, headline=headline, audit_action="policy.applied_all")
    return get_policy(run_id)


# ───────────────────────── approve / reject / revise ─────────────────────────

def approve(run_id: str, policy_version: int, note: str | None) -> None:
    note = (note or "").strip()[:500] or None
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        if run["state"] != "AWAITING_APPROVAL":
            raise invalid_state("Only a plan that is awaiting approval can be approved.", run["state"])
        if int(policy_version) != run["policy_version"]:
            raise ApiError(409, "STALE_POLICY_VERSION",
                           f"You reviewed policy v{policy_version} but the current version is v{run['policy_version']}. "
                           "Reload and review the current version.",
                           {"current_version": run["policy_version"]})
        # four-eyes (optional): whoever last changed this version of the plan cannot be the one who approves it
        if settings_store.read(conn).get("four_eyes"):
            author = conn.execute("SELECT actor FROM policy_versions WHERE run_id = ? AND version = ?",
                                  (run_id, run["policy_version"])).fetchone()
            if author and author["actor"] == reviewer_name():
                audit.log(conn, "policy.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                          message="Approval blocked by four-eyes: the approver made the last change to this plan.")
                conn.commit()
                raise ApiError(409, "FOUR_EYES",
                               f"{reviewer_name()} made the last change to this plan, so someone else has to approve it. "
                               "Have the plan prepared by Data Engineering, or switch four-eyes off in Settings.",
                               {"last_changed_by": author["actor"]})
        ctx = context_for(run)
        rules = load_rules(conn, run_id)
        pending = [r for r in rules if r["review_status"] == "pending"]
        if pending:
            audit.log(conn, "policy.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                      message=f"Approval blocked: {len(pending)} review decision(s) unresolved.",
                      counts={"unresolved": len(pending)})
            conn.commit()
            raise ApiError(422, "UNRESOLVED_REVIEW",
                           f"{len(pending)} decision(s) still need analyst review before approval.",
                           {"rule_ids": [r["id"] for r in pending]})
        failed = [c for c in evaluate_checks(rules, ctx) if c["status"] == "fail"]
        if failed:
            audit.log(conn, "policy.blocked", run_id, status="blocked", policy_version=run["policy_version"],
                      message="Approval blocked by policy checks: " + ", ".join(c["id"] for c in failed) + ".",
                      counts={"failed_checks": len(failed)})
            conn.commit()
            raise ApiError(422, "POLICY_CHECK_FAILED", f"{failed[0]['label']}: {failed[0]['detail']}",
                           {"checks": [c["id"] for c in failed]})
        digest = policy_digest(run, rules)
        conn.execute("UPDATE approvals SET valid = 0 WHERE run_id = ?", (run_id,))
        conn.execute(
            "INSERT INTO approvals (run_id, policy_version, policy_digest, snapshot_hash, objective, destination, "
            "reviewer, role, approved_at, note, valid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
            (run_id, run["policy_version"], digest, run["snapshot_hash"], run["objective"], destination_string(run),
             reviewer_name(), reviewer_role(), now_iso(), note))
        transition(conn, run_id, "APPROVED", expect={"AWAITING_APPROVAL"}, action="Approval", rejected_json=None)
        sensitive = [r for r in rules if is_sensitive(r["info_type"])]
        counts = {a.lower(): sum(1 for r in sensitive if r["action"] == a) for a in ACTIONS}
        emit(conn, run_id, "policy.approved", "review",
             f"Policy v{run['policy_version']} approved by {reviewer_name()} for {destination_string(run)}.",
             level="success", counts={"version": run["policy_version"], **counts})
        audit.log(conn, "policy.approved", run_id, policy_version=run["policy_version"],
                  message=f"Approved policy v{run['policy_version']} (digest {digest[:12]}…) for snapshot "
                          f"{run['snapshot_hash'][:12]}… → {destination_string(run)}.",
                  counts={"rules": len(rules), **counts,
                          "overrides": sum(1 for r in rules if r["action"] != r["recommended_action"])})


def reject(run_id: str, reason: str) -> None:
    reason = (reason or "").strip()
    if len(reason) < 3:
        raise ApiError(422, "VALIDATION_ERROR", "A reason is required to reject the plan.")
    reason = reason[:500]
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        transition(conn, run_id, "REJECTED", expect={"AWAITING_APPROVAL"}, action="Rejecting the plan",
                   rejected_json=json.dumps({"reason": reason, "at": now_iso(), "reviewer": reviewer_name()}))
        emit(conn, run_id, "policy.rejected", "review",
             f"Policy v{run['policy_version']} rejected by {reviewer_name()}; revision required.", level="warning",
             counts={"version": run["policy_version"]})
        audit.log(conn, "policy.rejected", run_id, status="info", policy_version=run["policy_version"],
                  message=f"Policy v{run['policy_version']} rejected. Reviewer note recorded ({len(reason)} chars).")


def previous_publication(run: sqlite3.Row) -> dict | None:
    """The copy a reopened run wrote earlier: ``{published_at, policy_version, rows, tables}``.
    Set by ``revise`` on a published run and cleared by the publish that replaces the copy."""
    try:
        return json.loads(run["previous_publication_json"]) if run["previous_publication_json"] else None
    except (ValueError, IndexError, KeyError):
        return None


def _reopen_written(run_id: str) -> None:
    """Reopen the plan of a PUBLISHED run so its written copy can be changed.

    The run goes back to AWAITING_APPROVAL with the same plan and its approval is invalidated; a
    standing approval given on the copy ends, because the plan it covered is open again. The copy
    itself is not touched: it stays in the destination, readable, until the next publish of this
    run replaces it in one transaction (destinations._publish). Nothing can be rewritten without a
    new approval of the plan as it then stands."""
    import time

    from . import jobs, refresh
    from .destinations import owns_destination

    with meta() as conn:
        run = load_run(conn, run_id)
    if run["state"] != "PUBLISHED":
        raise invalid_state("There is no reviewed plan to reopen in the current run state.", run["state"])
    patience = time.monotonic() + 2.0            # the job that published may still be returning
    while jobs.is_running(run_id) and time.monotonic() < patience:
        time.sleep(0.02)
    if jobs.is_running(run_id):
        raise ApiError(409, "RUN_BUSY", "A job of this run is still running. Wait for it to finish, then reopen the plan.")
    if not owns_destination(run):
        raise ApiError(409, "NOT_CURRENT_COPY",
                       "This copy was replaced by a later write to the same dataset. Change the current copy instead.")
    try:
        unchanged = get_source(run["source_id"]).adapter().snapshot_hash(run_tables(run)) == run["snapshot_hash"]
    except ApiError:
        raise ApiError(409, "SOURCE_MISSING", "The source this copy was written from is no longer available, "
                                              "so the copy cannot be rewritten.") from None
    if not unchanged:
        raise ApiError(409, "SOURCE_CHANGED",
                       "The source has changed since this copy was written, so this run can no longer rewrite it. "
                       "Refresh the copy instead: the refresh re-reads the source and waits for your approval, "
                       "and the methods can be changed there.")
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        if run["state"] != "PUBLISHED":
            raise invalid_state("There is no reviewed plan to reopen in the current run state.", run["state"])
        busy = refresh.running_refresh(conn, run_id)
        if busy:
            raise ApiError(409, "RUN_BUSY", f"A refresh of this copy is running ({busy['short_id']}). "
                                            "Wait for it to finish or cancel it, then reopen the plan.",
                           {"run_id": busy["id"]})
        v = run["policy_version"]
        publish = json.loads(run["publish_json"]) if run["publish_json"] else {}
        previous = {"published_at": publish.get("published_at"), "policy_version": v,
                    "rows": publish.get("rows"), "tables": publish.get("tables")}
        conn.execute("UPDATE approvals SET valid = 0 WHERE run_id = ?", (run_id,))
        ended = refresh.end_standing(conn, run, "the plan was reopened")
        # finished_at is kept: it stays the time the copy in place was written until the rewrite finishes
        transition(conn, run_id, "AWAITING_APPROVAL", expect={"PUBLISHED"}, action="Reopening the plan",
                   failed_stage=None, error_json=None, rejected_json=None, publish_json=None,
                   previous_publication_json=json.dumps(previous))
        discard_staging(conn, run_id)
        tail = " The standing approval for refreshes of this copy ended with it." if ended else ""
        emit(conn, run_id, "policy.reopened", "review",
             f"Policy v{v} reopened from a written copy. The copy written under v{v} stays in place until a new one "
             f"is approved, validated and published; the earlier approval no longer counts.{tail}",
             level="info", counts={"version": v, "rows_in_place": previous["rows"] or 0})
        audit.log(conn, "policy.revised", run_id, status="info", policy_version=v,
                  message=f"Plan reopened from a written copy (policy v{v}, published {previous['published_at']}): "
                          f"approval invalidated, staging discarded; the written copy ({previous['rows'] or 0:,} records) "
                          f"stays in place until the next publish replaces it.{tail}",
                  counts={"rows_in_place": previous["rows"] or 0, "standing_approval_ended": 1 if ended else 0})


def revise(run_id: str) -> None:
    with meta() as conn:
        written = load_run(conn, run_id)["state"] == "PUBLISHED"
    if written:                      # a written copy: its own gates, and the copy stays in place
        _reopen_written(run_id)
        return
    with meta(write=True) as conn:
        run = load_run(conn, run_id)
        state = run["state"]
        if state not in REOPEN_STATES or run["policy_version"] < 1 or (
                state in ("FAILED", "CANCELLED") and run["failed_stage"] == "scan"):
            raise invalid_state("There is no reviewed plan to reopen in the current run state.", state)
        conn.execute("UPDATE approvals SET valid = 0 WHERE run_id = ?", (run_id,))
        transition(conn, run_id, "AWAITING_APPROVAL", action="Reopening the plan", failed_stage=None,
                   error_json=None, rejected_json=None)
        discard_staging(conn, run_id)
        emit(conn, run_id, "policy.reopened", "review",
             f"Policy v{run['policy_version']} reopened for revision. Any earlier approval and staged output were discarded.",
             level="info", counts={"version": run["policy_version"]})
        audit.log(conn, "policy.revised", run_id, status="info", policy_version=run["policy_version"],
                  message=f"Plan reopened from state {state}; approval invalidated, staging discarded.")
