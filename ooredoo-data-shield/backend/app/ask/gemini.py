"""Gemini as the planner, when a key is configured. Off otherwise: nothing here runs without one.

What Gemini is given: the analyst's question, the tool descriptions, and the results of the tools it
calls. Those results come from the protected copy (aggregates, model output, pseudonymous tokens) and
from the data passport (column names and methods). It is never given a source value, an encrypted
value or a key, because no tool can return one.

What Gemini decides: which tools to call and how to word the answer. What it does not decide: whether an
identity may be returned (that request is refused by a rule before any model is called), or any number
(the charts and tables are drawn from the tool results, not from its text).

Plain REST with httpx, no SDK. Written against the generateContent format of the Gemini API (v1beta) and
exercised in the tests with a mocked transport; it has not been run against the live service from this
build, so treat the first real call as the test of the wire format.
"""
from __future__ import annotations

import os

import httpx

from . import blocks as B
from .rules import Answer
from .tools import DIMENSIONS, EVENTS, ToolError, Toolbox

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_MODEL = "gemini-flash-latest"
MAX_ROUNDS = 6
TIMEOUT = 45.0


transport_override: httpx.BaseTransport | None = None      # tests replace the network with a recorded exchange


class GeminiError(Exception):
    """The model could not be used for this question. Safe to show; never contains the key."""


def config() -> dict:
    key = (os.environ.get("DATASHIELD_GEMINI_API_KEY") or os.environ.get("GEMINI_API_KEY")
           or os.environ.get("GOOGLE_API_KEY") or "").strip()
    model = (os.environ.get("DATASHIELD_GEMINI_MODEL") or DEFAULT_MODEL).strip()
    return {"configured": bool(key), "model": model, "_key": key}


def public_config() -> dict:
    c = config()
    return {"configured": c["configured"], "model": c["model"] if c["configured"] else None}


SYSTEM = """You are the analyst assistant inside Ooredoo Data Protection. You answer questions about a telecom \
customer base by calling the tools provided, and only from what they return.

The tools read a protected copy of the data. Direct identifiers were masked, hashed or encrypted on-premises \
before the copy was written; a subscriber appears only as a token. You have no tool that can identify anyone.

Rules:
1. Every number you state must come from a tool result in this conversation. Never estimate or invent one.
2. You cannot say who a subscriber is. If asked, say the copy does not hold identities, and that a list of tokens \
can be sent on-premises for re-identification, which the Privacy Office approves or refuses.
3. Call the data "protected". Never call it anonymous, de-identified beyond doubt, or risk-free.
4. Describe what the churn model found as patterns in this data, not as causes.
5. Answer in at most 120 words of plain prose. The interface draws the charts and tables from the tool results, \
so do not write tables or list every row. Put the two or three figures that matter in **bold**.
6. If the tools cannot answer the question, say so plainly and suggest what you can answer instead.
7. Prefer one or two well-chosen tool calls to many."""

_FILTERS = {
    "type": "OBJECT", "description": "Optional filters. Omit the ones you do not need.",
    "properties": {
        "plan": {"type": "STRING", "description": "A plan name, or a family such as Prepaid or Postpaid."},
        "region": {"type": "STRING"}, "segment": {"type": "STRING", "description": "A segment name from the segments tool."},
        "status": {"type": "STRING", "enum": ["Active", "Churned"]},
        "min_risk": {"type": "NUMBER", "description": "Minimum churn probability, 0 to 1."},
        "max_risk": {"type": "NUMBER"},
        "min_tenure": {"type": "NUMBER", "description": "Months."}, "max_tenure": {"type": "NUMBER"},
        "min_tickets": {"type": "NUMBER"}, "min_late_payments": {"type": "NUMBER"},
        "min_dropped_calls": {"type": "NUMBER", "description": "Average dropped calls per usage record."},
        "min_spend": {"type": "NUMBER", "description": "Monthly spend in QAR."}, "max_spend": {"type": "NUMBER"},
    },
}

DECLARATIONS = [
    {"name": "subscribers",
     "description": "Count and measure subscribers in the protected copy, optionally grouped by one dimension. "
                    "Use for churn rate, counts, averages and revenue at risk, overall or by plan, region, segment, tenure and so on.",
     "parameters": {"type": "OBJECT", "properties": {
         "group_by": {"type": "STRING", "enum": list(DIMENSIONS), "description": "Dimension to group by. Omit for one overall row."},
         "metrics": {"type": "ARRAY", "items": {"type": "STRING"},
                     "description": "Any of: subscribers, share, churn_rate, churned, active, avg_risk, high_risk, monthly_spend, "
                                    "expected_loss, or avg_ followed by a feature (avg_spend, avg_tenure, avg_tickets, "
                                    "avg_dropped_calls, avg_late_payments, avg_data_gb, avg_satisfaction, avg_age)."},
         "filters": _FILTERS,
         "sort": {"type": "STRING", "description": "Metric to rank the groups by."},
         "limit": {"type": "INTEGER"}}}},
    {"name": "profile",
     "description": "Compare one group of subscribers with everyone, feature by feature. Use to explain what is different about a group.",
     "parameters": {"type": "OBJECT", "properties": {"filters": _FILTERS}, "required": ["filters"]}},
    {"name": "churn_model",
     "description": "The churn model trained on this copy: algorithm, AUC, lift, how it was validated, which features it uses.",
     "parameters": {"type": "OBJECT", "properties": {}}},
    {"name": "drivers",
     "description": "What the churn model leans on, ranked by importance. Use for 'why are customers leaving'.",
     "parameters": {"type": "OBJECT", "properties": {"top": {"type": "INTEGER"}}}},
    {"name": "feature_effect",
     "description": "Observed churn rate along one feature, in bands.",
     "parameters": {"type": "OBJECT", "properties": {"feature": {"type": "STRING", "enum": [
         "plan", "region", "tenure", "spend", "age", "dropped_calls", "data_gb", "voice_minutes", "share_5g", "tickets",
         "satisfaction", "resolution_hours", "late_payments", "avg_bill", "device_age"]}}, "required": ["feature"]}},
    {"name": "risk_distribution",
     "description": "How predicted churn risk is spread across active subscribers, with the high, medium and low bands.",
     "parameters": {"type": "OBJECT", "properties": {}}},
    {"name": "segments",
     "description": "Behavioural segments from k-means, each with size, churn rate, expected loss and a suggested play.",
     "parameters": {"type": "OBJECT", "properties": {}}},
    {"name": "at_risk",
     "description": "The active subscribers most likely to churn, as tokens, with what stands out about each. "
                    "Give top for a fixed-size list or min_risk for everyone above a probability.",
     "parameters": {"type": "OBJECT", "properties": {
         "top": {"type": "INTEGER"}, "min_risk": {"type": "NUMBER", "description": "0 to 1."},
         "plan": {"type": "STRING"}, "region": {"type": "STRING"}, "segment": {"type": "STRING"}}}},
    {"name": "events",
     "description": "Counts and averages over the event tables, by month or by a category. tickets: tickets, avg_resolution_hours, "
                    "avg_satisfaction (group: month, category). usage: sessions, avg_dropped_calls, avg_data_gb, avg_voice_minutes "
                    "(group: month, network_type, region). billing: bills, late_share, amount, avg_amount (group: month, "
                    "payment_status, payment_method). devices: devices (group: device_model, os).",
     "parameters": {"type": "OBJECT", "properties": {
         "table": {"type": "STRING", "enum": list(EVENTS)}, "measure": {"type": "STRING"},
         "group_by": {"type": "STRING"}}, "required": ["table"]}},
    {"name": "graph",
     "description": "Ask the customer graph how subscribers connect to devices, tickets and payments. Pass the question in plain words; "
                    "pass subscriber (a token or its first 8 characters) to look around one subscriber.",
     "parameters": {"type": "OBJECT", "properties": {"question": {"type": "STRING"}, "subscriber": {"type": "STRING"}}}},
    {"name": "protection",
     "description": "How the copy was protected: the method for each column, who approved the plan, the checks, the key ids. "
                    "Optionally one table or one column.",
     "parameters": {"type": "OBJECT", "properties": {"table": {"type": "STRING"}, "column": {"type": "STRING"}}}},
]


def _slim(result: dict) -> dict:
    """What goes back to the model: the facts, without the drawing data or the equivalent SQL."""
    keep = {k: v for k, v in result.items() if k not in ("code", "graph", "focus", "columns", "tokens", "cohort", "features", "gains")}
    rows = keep.get("rows")
    if isinstance(rows, list) and len(rows) > 40:
        keep["rows"] = rows[:40]
        keep["rows_truncated"] = len(rows)
    if result.get("kind") == "at_risk":
        keep["rows"] = [{k: r.get(k) for k in ("short", "risk", "plan", "region", "tenure", "spend", "reasons")} for r in rows[:15]]
    if result.get("kind") == "drivers":
        keep["rows"] = [{k: r.get(k) for k in ("label", "importance", "direction", "worst")} for r in rows]
    return keep


def dispatch(tb: Toolbox, name: str, args: dict) -> dict:
    args = args or {}
    if name == "subscribers":
        return tb.subscribers(group_by=args.get("group_by") or None, metrics=args.get("metrics") or None,
                              filters=args.get("filters") or None, sort=args.get("sort") or None, limit=args.get("limit") or None)
    if name == "profile":
        return tb.profile(args.get("filters") or {})
    if name == "churn_model":
        return tb.churn_model()
    if name == "drivers":
        return tb.drivers(int(args.get("top") or 8))
    if name == "feature_effect":
        return tb.feature_effect(str(args.get("feature") or ""))
    if name == "risk_distribution":
        return tb.risk_distribution()
    if name == "segments":
        return tb.segments()
    if name == "at_risk":
        return tb.at_risk(top=args.get("top"), min_risk=args.get("min_risk"), plan=args.get("plan") or None,
                          region=args.get("region") or None, segment=args.get("segment") or None)
    if name == "events":
        return tb.events(str(args.get("table") or ""), args.get("measure") or None, args.get("group_by") or "month")
    if name == "graph":
        return tb.graph(question=args.get("question") or None, subscriber=args.get("subscriber") or None)
    if name == "protection":
        return tb.protection(table=args.get("table") or None, column=args.get("column") or None)
    raise ToolError(f"There is no tool called “{name}”.")


def _post(client: httpx.Client, cfg: dict, payload: dict) -> dict:
    try:
        resp = client.post(API.format(model=cfg["model"]), json=payload,
                           headers={"x-goog-api-key": cfg["_key"], "content-type": "application/json"})
    except httpx.HTTPError as exc:
        raise GeminiError(f"Gemini could not be reached ({type(exc).__name__}).") from None
    if resp.status_code != 200:
        status = ""
        try:
            status = (resp.json().get("error") or {}).get("status") or ""
        except Exception:  # noqa: BLE001
            pass
        raise GeminiError(f"Gemini returned HTTP {resp.status_code}{' ' + status if status else ''}.")
    try:
        return resp.json()
    except ValueError:
        raise GeminiError("Gemini returned something that is not JSON.") from None


def run(tb: Toolbox, question: str, history: list[dict] | None = None, *,
        transport: httpx.BaseTransport | None = None) -> Answer:
    cfg = config()
    if not cfg["configured"]:
        raise GeminiError("No Gemini key is configured.")
    contents: list[dict] = []
    for turn in (history or [])[-4:]:
        if turn.get("question") and turn.get("answer"):
            contents.append({"role": "user", "parts": [{"text": str(turn["question"])[:500]}]})
            contents.append({"role": "model", "parts": [{"text": str(turn["answer"])[:1500]}]})
    contents.append({"role": "user", "parts": [{"text": question}]})
    payload = {"systemInstruction": {"parts": [{"text": SYSTEM}]},
               "tools": [{"functionDeclarations": DECLARATIONS}],
               "generationConfig": {"maxOutputTokens": 1200}}
    text = ""
    with httpx.Client(timeout=TIMEOUT, transport=transport or transport_override) as client:
        for _ in range(MAX_ROUNDS):
            data = _post(client, cfg, {**payload, "contents": contents})
            cands = data.get("candidates") or []
            if not cands:
                reason = (data.get("promptFeedback") or {}).get("blockReason") or "no candidate"
                raise GeminiError(f"Gemini did not answer ({reason}).")
            content = cands[0].get("content") or {}
            parts = content.get("parts") or []
            calls = [p["functionCall"] for p in parts if isinstance(p, dict) and p.get("functionCall")]
            if not calls:
                text = "".join(p.get("text", "") for p in parts if isinstance(p, dict) and not p.get("thought")).strip()
                if not text:
                    raise GeminiError(f"Gemini returned no text ({cands[0].get('finishReason') or 'empty'}).")
                break
            contents.append(content)        # echoed back unchanged, thought signatures included
            replies = []
            for call in calls:
                try:
                    out = _slim(dispatch(tb, call.get("name") or "", call.get("args") or {}))
                except ToolError as exc:
                    out = {"error": str(exc)}
                except (TypeError, ValueError):
                    out = {"error": "The arguments were not valid for this tool."}
                reply = {"name": call.get("name"), "response": out}
                if call.get("id"):
                    reply["id"] = call["id"]
                replies.append({"functionResponse": reply})
            contents.append({"role": "user", "parts": replies})
        else:
            raise GeminiError("Gemini kept calling tools without answering.")
    answer = Answer(text, intent="gemini")
    seen: set[str] = set()
    for result in list(tb.results.values())[-4:]:
        sig = f"{result.get('kind')}:{result.get('group_by')}:{result.get('feature')}:{result.get('measure')}"
        if sig in seen:
            continue
        seen.add(sig)
        answer.add(B.for_result(result))
    answer.context = {"intent": "gemini", "filters": {}}
    return answer
