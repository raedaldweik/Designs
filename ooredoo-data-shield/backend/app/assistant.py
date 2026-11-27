"""Privacy Assistant.

Rules mode builds every answer from persisted run state (findings aggregates,
policy rules, checks, validation). It never invents findings. When Gemini is
explicitly enabled and working, free-text follow-ups may be phrased by the model
from the same sanitised facts; the facts themselves always come from here.
"""
from __future__ import annotations

import json
import re

from . import recommendations, validation, views
from .db import meta
from .detectors.engine import SPECS
from .enums import ACTIONS, INFO_LABELS, OBJECTIVES
from .policies import allowed_actions, evaluate_checks, is_sensitive
from .policy_service import context_for, load_rules
from .runs import serialize_run
from .sources.registry import list_sources, source_summary
from .state import load_run

DEFAULT_SUGGESTIONS = [
    {"label": "Summarise this run", "intent": "summary"},
    {"label": "What is blocking publish?", "intent": "what_blocks_publish"},
    {"label": "What should I do next?", "intent": "next_step"},
]
_INFO_NAMES = {k: k for k in INFO_LABELS}
_ALIASES = {
    "email": "EMAIL_ADDRESS", "e-mail": "EMAIL_ADDRESS", "phone": "PHONE_NUMBER", "mobile": "PHONE_NUMBER",
    "name": "PERSON_NAME", "card": "CREDIT_CARD_NUMBER", "qatar id": "CUSTOM_QATAR_ID", "qid": "CUSTOM_QATAR_ID",
    "national id": "CUSTOM_QATAR_ID", "subscriber": "CUSTOM_SUBSCRIBER_ID", "imei": "CUSTOM_IMEI",
    "imsi": "CUSTOM_IMSI", "payment reference": "CUSTOM_PAYMENT_REFERENCE", "ip": "IP_ADDRESS",
    "birth": "DATE_OF_BIRTH", "dob": "DATE_OF_BIRTH", "location": "LOCATION", "region": "LOCATION",
    "address": "LOCATION", "unknown": "UNKNOWN_REVIEW",
}


def _provider() -> str:
    return "gemini" if recommendations.ai_status()["active"] else "rules"


def _resp(answer: str, bullets: list[str], grounded: list[str], suggestions: list[dict] | None = None) -> dict:
    return {"answer": answer, "bullets": bullets, "provider": "rules", "grounded_on": grounded,
            "suggestions": suggestions or DEFAULT_SUGGESTIONS}


def answer_without_run(req: dict) -> dict:
    sources = [source_summary(s) for s in list_sources()]
    with meta() as conn:
        n_runs = conn.execute("SELECT COUNT(*) FROM runs").fetchone()[0]
        n_pub = conn.execute("SELECT COUNT(*) FROM runs WHERE state = 'PUBLISHED'").fetchone()[0]
    seeded = sources[0]
    ai = recommendations.ai_status()
    bullets = [
        f"Seeded source: {seeded['name']} — {seeded['table_count']} tables, {seeded['row_count']:,} synthetic records ({seeded['status']}).",
        f"Uploaded sources: {len(sources) - 1}. Runs so far: {n_runs} ({n_pub} published).",
        f"Assistant mode: {ai['label']}.",
        "I can summarise a run, explain a detection or a recommendation, and tell you what blocks publishing once a run exists.",
    ]
    return _resp("No run is selected yet. Start a scan on the seeded database or upload a synthetic file; "
                 "everything I report comes from real pipeline state, and all data here is synthetic.",
                 bullets, ["sources", "runs.count", "ai.status"],
                 [{"label": "What should I do next?", "intent": "next_step"},
                  {"label": "Summarise", "intent": "summary"}])


def _blockers(conn, run_row, run: dict) -> tuple[str, list[str], list[str]]:
    state = run["state"]
    grounded = ["run.state"]
    if state == "PUBLISHED":
        return ("Nothing is blocking: this run is published and verified.",
                [f"{run['stats']['publish']['rows']:,} records in {run['stats']['publish']['tables']} table(s) were published to {run['destination']['dataset']}."],
                grounded + ["publish_results"])
    bullets: list[str] = []
    if state in ("SOURCE_READY", "SCANNING", "SCANNED", "DRAFT"):
        bullets.append({"SOURCE_READY": "The scan has not been started.", "SCANNING": "The scan is still running.",
                        "SCANNED": "No protection plan has been generated yet.", "DRAFT": "The run is still being prepared."}[state])
        bullets += ["A protection plan must be proposed, reviewed and approved.",
                    "The approved plan must be transformed into staging and pass validation."]
        return "Publishing is blocked because the pipeline has not reached an approved, validated state.", bullets, grounded
    rules = load_rules(conn, run["id"])
    ctx = context_for(run_row)
    checks = evaluate_checks(rules, ctx) if rules else []
    grounded += ["policy_rules", "policy.checks"]
    if state in ("AWAITING_APPROVAL", "REJECTED", "POLICY_PROPOSED"):
        pending = [r for r in rules if r["review_status"] == "pending"]
        if state == "REJECTED":
            bullets.append("The plan was rejected by the reviewer and must be revised and resubmitted.")
        for r in pending[:6]:
            bullets.append(f"Review pending: {r['table']}.{r['column']} ({r['info_type']}) — currently {r['action']}.")
        for c in checks:
            if c["status"] == "fail" and c["id"] != "review_resolved":
                bullets.append(f"Policy check failed — {c['label']}: {c['detail']}")
        bullets.append(f"Policy v{run['policy_version']} has not been approved yet.")
        bullets.append("After approval: transformation and the validation gate must pass.")
        return (f"Publishing is blocked by human review: {len(pending)} decision(s) pending and no approval for policy v{run['policy_version']}.",
                bullets, grounded)
    if state in ("APPROVED", "TRANSFORMING", "VALIDATING"):
        text = {"APPROVED": "The approved plan has not been applied yet — run the transformation.",
                "TRANSFORMING": "Transformation is still running.", "VALIDATING": "Validation is still running."}[state]
        return "Publishing is blocked until staged output exists and passes validation.", [text], grounded
    if state == "VALIDATION_FAILED":
        report = validation.get_report(conn, run["id"])
        grounded.append("validation_checks")
        for c in report["checks"]:
            if c["status"] == "fail":
                bullets.append(f"{c['label']}: expected {c['expected']}; actual {c['actual']}.")
        if report["fault_injected"]:
            bullets.append("A demo fault was deliberately injected into staging for this attempt; retry the transformation to clear it.")
        return (f"Publishing is blocked by the validation gate: {sum(1 for c in report['checks'] if c['status'] == 'fail')} check(s) failed.",
                bullets, grounded)
    if state == "READY_TO_PUBLISH":
        return ("Nothing is blocking. Validation passed; publishing is a separate explicit action that only you can take.",
                [f"{run['stats']['validation']['passed']} of {run['stats']['validation']['total']} checks passed."],
                grounded + ["validation_checks"])
    if state == "PUBLISHING":
        return "Publishing is in progress.", ["The destination transaction is running."], grounded
    stage = run["failed_stage"] or "scan"
    return (f"The {stage} stage {'was cancelled' if state == 'CANCELLED' else 'failed'}, so nothing can be published yet.",
            ["Retry the stage; no partial result was published."], grounded)


def _summary(conn, run: dict, summary: dict) -> dict:
    s = run["stats"]
    top = ", ".join(f"{t['info_type']} ({t['findings']:,})" for t in summary["by_info_type"][:5]) or "none yet"
    bullets = [
        f"Source: {run['source']['name']} · {len(run['tables'])} table(s) · objective: {run['objective']['label']}.",
        f"Scanned {s['records_scanned']:,} of {s['records_total']:,} records ({summary['coverage']['mode']} mode).",
        f"{s['findings_total']:,} findings in {s['records_with_findings']:,} records across {s['fields_with_findings']} of {s['fields_total']} fields; {s['info_types_detected']} infoTypes.",
        f"Most frequent infoTypes: {top}.",
    ]
    grounded = ["run.stats", "findings.summary"]
    if run["policy_version"]:
        rules = load_rules(conn, run["id"])
        sensitive = [r for r in rules if is_sensitive(r["info_type"])]
        counts = {a: sum(1 for r in sensitive if r["action"] == a) for a in ACTIONS}
        bullets.append(f"Policy v{run['policy_version']}: {counts['REDACT']} redact, {counts['HASH']} hash, "
                       f"{counts['ENCRYPT']} encrypt, {counts['RETAIN']} retain rule(s); "
                       f"{sum(1 for r in rules if r['review_status'] == 'pending')} review(s) pending.")
        grounded.append("policy_rules")
    v = s["validation"]
    if v["status"] in ("passed", "failed"):
        bullets.append(f"Validation {v['status']}: {v['passed']} passed, {v['failed']} failed, {v['warnings']} warning(s).")
        grounded.append("validation_checks")
    if s["publish"]:
        bullets.append(f"Published {s['publish']['rows']:,} records to {run['destination']['dataset']}.")
    return _resp(f"Run {run['short_id']} is {run['state'].replace('_', ' ').lower()}. {run['waiting_on']['message']}",
                 bullets, grounded)


def _why(conn, run_row, run: dict, rule_id: str | None) -> dict:
    rules = load_rules(conn, run["id"])
    if not rules:
        return _resp("There is no protection plan yet, so there are no recommendations to explain.",
                     ["Complete the scan and generate recommendations first."], ["run.state"])
    ctx = context_for(run_row)
    rule = next((r for r in rules if r["id"] == rule_id), None)
    if rule is None:
        sensitive = [r for r in rules if is_sensitive(r["info_type"])]
        counts = {a: sum(1 for r in sensitive if r["action"] == a) for a in ACTIONS}
        objective = OBJECTIVES.get(run["objective"]["id"], OBJECTIVES["custom"])
        return _resp(objective["rationale"],
                     [f"{counts['HASH']} rule(s) hash, {counts['REDACT']} redact, {counts['ENCRYPT']} encrypt, {counts['RETAIN']} retain.",
                      "Recommendations come from the objective and the hard policy table; the policy engine, not the assistant, decides what is allowed.",
                      "Open a specific rule and ask again for its exact reasoning."],
                     ["policy_rules", "objective"])
    allowed = allowed_actions(rule, ctx)
    bullets = [f"Evidence: {rule['evidence']}.",
               f"Recommended: {rule['recommended_action']} · current decision: {rule['action']}"
               + (" (overridden by the analyst)." if rule["action"] != rule["recommended_action"] else ".")]
    for a in allowed:
        bullets.append(f"{a['action']}: {'allowed' if a['allowed'] else 'not allowed'} — {a['reason']}"
                       + (" Requires a written rationale." if a["requires_rationale"] else ""))
    if rule["needs_review"]:
        bullets.append(f"This rule is flagged for analyst review (status: {rule['review_status']}).")
    return _resp(f"{rule['table']}.{rule['column']} · {rule['info_type']}: {rule['explanation']}", bullets,
                 [f"policy_rules.{rule['id']}", "hard_policy"])


def _explain(conn, run: dict, summary: dict, finding_id: str | None, info_type: str | None) -> dict:
    if finding_id:
        f = views.get_finding(conn, run["id"], finding_id)
        if f:
            spec = next((s for s in SPECS if s.id == f["detector"]["id"]), None)
            bullets = [
                f"Where: {f['table']}.{f['column']} · {f['record_locator']} · characters {f['span_start']}–{f['span_end']}"
                + (" (the whole value)." if f["scope"] == "COLUMN" else " (a span inside longer text)."),
                f"Detector: {f['detector']['label']} ({f['detector']['kind']}, v{f['detector']['version']}) → certainty: {f['certainty']}.",
                f"Masked evidence: {f['masked_excerpt']}",
            ]
            if spec:
                bullets.append(f"How it works: {spec.description}")
            if f["note"]:
                bullets.append(f"Note: {f['note']}")
            if f["needs_review"]:
                bullets.append("Flagged for analyst review because the match is heuristic or context-dependent.")
            return _resp(f"This {f['info_type']} finding was produced by a deterministic detector reading the value itself, "
                         "not by the column name. Only a masked excerpt is stored.", bullets,
                         [f"findings.{f['id']}", "detector.catalog"])
    if info_type:
        stat = next((t for t in summary["by_info_type"] if t["info_type"] == info_type), None)
        specs = [s for s in SPECS if s.info_type == info_type]
        if not stat:
            return _resp(f"No {info_type} findings exist in this run.",
                         [f"Detector available: {s.label} — {s.description}" for s in specs] or
                         ["No detector is configured for this infoType."], ["findings.summary", "detector.catalog"])
        fields = [f for f in summary["by_field"] if f["info_type"] == info_type]
        bullets = [f"{stat['findings']:,} match(es) in {stat['records']:,} record(s) across {stat['fields']} field(s); severity {stat['severity']}"
                   + (" · custom demo infoType." if stat["custom"] else ".")]
        bullets += [f"{f['table']}.{f['column']}: {f['findings']:,} "
                    + ("whole-value matches" if f["scope"] == "COLUMN" else "spans inside free text") for f in fields[:5]]
        bullets += [f"Detector: {s.label} — {s.description}" for s in specs]
        return _resp(f"{INFO_LABELS.get(info_type, info_type)} was detected by inspecting actual values.", bullets,
                     ["findings.summary", "detector.catalog"])
    highlights = summary["free_text_highlights"]
    if highlights:
        h = highlights[0]
        return _resp("Detection reads the values themselves. Example from an innocuously named field:",
                     [f"{h['info_type']} in {h['table']}.{h['column']} ({h['record_locator']}): {h['masked_excerpt']}",
                      f"Detector: {h['detector']['label']} · certainty: {h['certainty']}.",
                      "Pick a finding or an infoType to get its specific explanation."],
                     [f"findings.{h['id']}"])
    return _resp("There are no findings to explain yet.", ["Run the scan first."], ["run.state"])


def _route_free_text(question: str) -> tuple[str, str | None]:
    text = question.lower()
    info = None
    for name in _INFO_NAMES:
        if name.lower() in text:
            info = name
            break
    if not info:
        for alias, target in _ALIASES.items():
            if re.search(r"\b" + re.escape(alias) + r"\b", text):
                info = target
                break
    if re.search(r"block|publish|why can.?t|stuck", text):
        return "what_blocks_publish", info
    if re.search(r"next|what now|what should", text):
        return "next_step", info
    if re.search(r"detect|found|find|explain|evidence|how did", text) or (info and "why" not in text):
        return "explain_detection", info
    if re.search(r"why|recommend|hash|redact|encrypt|retain|policy", text):
        return "why_recommendation", info
    if re.search(r"summary|summar|status|overview|how many", text):
        return "summary", info
    return "unknown", info


def answer(run_id: str | None, req: dict) -> dict:
    intent = req.get("intent") or "summary"
    if not run_id:
        return answer_without_run(req)
    with meta() as conn:
        run_row = load_run(conn, run_id)
        run = serialize_run(conn, run_row)
    summary = views.findings_summary(run_id)
    question = " ".join(str(req.get("question") or "").split())[:500]
    info_type = req.get("info_type")
    if intent == "free_text":
        intent, routed_info = _route_free_text(question)
        info_type = info_type or routed_info
        if intent == "unknown":
            out = _resp("In local rules mode I answer from pipeline facts rather than open-ended chat. I can help with:",
                        ["Summarise this run.", "Explain a detection or an infoType (e.g. “explain EMAIL_ADDRESS”).",
                         "Why a rule was recommended and which actions hard policy allows.",
                         "What is blocking publish, and what to do next."],
                        ["assistant.capabilities"])
            return _maybe_model(out, question, run, summary)
    with meta() as conn:
        if intent == "summary":
            out = _summary(conn, run, summary)
        elif intent == "why_recommendation":
            out = _why(conn, run_row, run, req.get("rule_id"))
        elif intent == "explain_detection":
            out = _explain(conn, run, summary, req.get("finding_id"), info_type)
        elif intent == "what_blocks_publish":
            text, bullets, grounded = _blockers(conn, run_row, run)
            out = _resp(text, bullets, grounded)
        elif intent == "next_step":
            w = run["waiting_on"]
            who = {"analyst": "Waiting on you", "system": "The system is working", "none": "Nothing is pending"}[w["actor"]]
            bullets = [w["message"]]
            if w["cta"]:
                bullets.append(f"Next action: {w['cta']['label']}.")
            bullets.append("I can explain, but I cannot approve, transform or publish — those are explicit human or policy-engine steps.")
            out = _resp(f"{who}.", bullets, ["run.state", "run.waiting_on"])
        else:
            out = _summary(conn, run, summary)
    if req.get("intent") == "free_text":
        return _maybe_model(out, question, run, summary)
    return out


def _maybe_model(out: dict, question: str, run: dict, summary: dict) -> dict:
    """Optionally let an explicitly enabled model phrase the answer from sanitised facts."""
    provider = recommendations.model_provider()
    if provider is None or not hasattr(provider, "answer") or not question:
        return out
    facts = {
        "state": run["state"], "waiting_on": run["waiting_on"]["message"], "stats": run["stats"],
        "objective": run["objective"]["label"], "destination": destination_string_from(run),
        "info_types": [{"info_type": t["info_type"], "findings": t["findings"], "fields": t["fields"]}
                       for t in summary["by_info_type"]],
        "rules_answer": {"answer": out["answer"], "bullets": out["bullets"]},
    }
    try:
        text = provider.answer(question, json.loads(json.dumps(facts)))
        recommendations.mark_ai(True, "")
        return {**out, "answer": recommendations.base.clean_text(text) or out["answer"], "provider": "gemini"}
    except Exception as exc:  # noqa: BLE001
        recommendations.mark_ai(False, f"Model provider unavailable ({type(exc).__name__}); rules answers are used.")
        return out


def destination_string_from(run: dict) -> str:
    return f"{run['destination']['label']} · {run['destination']['dataset']}"
