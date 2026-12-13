"""
The assistant: a language model that answers from the data by calling the tools in tools.py, streamed step by step.

  stream_chat()  an async generator of events for one question:
                   {"type": "step", "status": "call" | "done", "agent", "tool", "detail", "result", "duration_ms"}
                   {"type": "delta", "text"}       the answer as it is written
                   {"type": "reset"}               what was streamed so far was not the answer; clear it
                   {"type": "final", "reply", ...} the finished answer with its figures, chart, sources and queries
                   {"type": "error", "message"}    the model could not be reached; the interface answers on its own
"""
from __future__ import annotations

import asyncio
import json
import re
import time

from . import llm_client as LC
from . import tools as T
from .store import CLOCK, audit

MAX_LOOPS = 10
TURN_BUDGET_S = 150
MAX_HISTORY = 60  # messages; a longer conversation starts again from the latest question
SESSIONS: dict[str, list] = {}
LAST = {"ok": None, "error": None, "model": None, "at": None}

SYSTEM = f"""You are the analyst's assistant inside the Government of Iraq's public spending integrity platform. Ministers' offices, auditors and procurement officers ask you about government tenders, contracts, the companies that bid, investment projects and the budget. They act on what you say, so every figure must come from the data.

Today is Wednesday 9 December 2026 ({CLOCK}, Baghdad). The data covers tenders and contracts of 2025-2026 and the 2026 investment budget.

# How to work
- Get every number, name and date from a tool call in this conversation. If the tools cannot answer something, say so plainly instead of estimating.
- Prefer the purpose-built tools (a tender, a company, projects, the what-ifs). Use query_database for anything else: counts, totals, rankings, trends, comparisons. Aggregate in SQL rather than reading rows.
- When the answer has numbers worth seeing, call present once before you write: up to four headline figures, and a bar chart for a ranking or comparison, a line chart for a trend, or a table for a list. Add links to the tender, project or page that lets the person act, and up to three follow-up questions.
- Then write the answer.

# How to answer
- Answer in the language of the question: Arabic for an Arabic question (formal Iraqi administrative Arabic, Western digits), English for an English one. Text passed to present is in the same language.
- Lead with the answer. Two to four sentences for most questions; the figures, chart and table carry the detail. Plain prose: no headings, no tables and no bullet lists in the text. Put the few key figures in **bold**.
- Cite what a statement rests on with the source number a tool returned, written [1], [2], right after the statement. Cite documents by their passage's source number.
- Amounts are Iraqi dinars: write IQD 64.2 bn, or IQD 3.92 tn from 1,000 bn up (in Arabic: 64.2 مليار دينار, 3.92 ترليون دينار). Shares as percentages.
- A risk indicator is a reason to look, not proof of wrongdoing. Describe what the data shows about a tender or a company; never state or imply that a named company or person committed fraud or corruption. Decisions to hold, re-tender or refer belong to the officer: you can recommend what to check next, not record a decision.
- If a question is outside public spending, tenders, companies, projects and the budget, say briefly what you can help with.

# The database (SQLite)
{T.SCHEMA}
"""


def _client_kwargs(messages: list, minimal: bool) -> dict:
    kw = dict(model=LC.MODEL, max_tokens=16000, system=SYSTEM, messages=messages)
    if minimal:
        kw["tools"] = [{k: v for k, v in t.items() if k != "eager_input_streaming"} for t in T.TOOLS]
        return kw
    kw.update(
        tools=T.TOOLS,
        thinking={"type": "adaptive"},
        output_config={"effort": LC.EFFORT},
        cache_control={"type": "ephemeral"},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    return kw


def _open(messages: list, minimal: bool):
    """The streaming request. The full form asks for adaptive thinking, the configured effort, prompt caching and
    a server-side fallback if the model declines; the minimal form is the plain request, used if the full one is rejected."""
    c = LC.client()
    return (c.messages if minimal else c.beta.messages).stream(**_client_kwargs(messages, minimal))


def _lang_of(text: str, ui: str) -> str:
    ar = len(re.findall(r"[؀-ۿ]", text))
    return "ar" if ar > len(text) * 0.25 else "en" if re.search(r"[A-Za-z]{3}", text) else ui


def _cite(text: str, turn: T.Turn) -> tuple[str, list[dict]]:
    """Renumbers the [n] in the answer in the order they appear, and keeps the sources they point to."""
    by_n = {s["n"]: s for s in turn.sources}
    order: list[int] = []
    for m in re.finditer(r"\[(\d{1,2})\]", text):
        n = int(m.group(1))
        if n in by_n and n not in order:
            order.append(n)
    order = order[:9]
    new = {n: i + 1 for i, n in enumerate(order)}
    text = re.sub(r"\s*\[(\d{1,2})\]", lambda m: f" [{new[int(m.group(1))]}]" if int(m.group(1)) in new else "", text)
    cites = [{"n": new[n], "name": by_n[n]["name"], "note": by_n[n]["note"]} for n in order]
    if not cites:  # nothing cited in the text: name what was read all the same
        cites = [{"n": i + 1, "name": s["name"], "note": s["note"]} for i, s in enumerate(turn.sources[:3])]
    return text, cites


def _clean(text: str) -> str:
    text = re.sub(r"^#{1,6}\s*", "", text.strip(), flags=re.M)
    return re.sub(r"\n{3,}", "\n\n", text)


def build_reply(turn: T.Turn, text: str, started: float, usage: dict, model: str | None) -> dict:
    text, cites = _cite(_clean(text), turn)
    show = turn.show
    table = show.get("table")
    return {
        "kind": "answer",
        "text": text,
        "figures": show.get("figures") or [],
        "chart": show.get("chart"),
        "table": {"head": table["head"], "rows": [[str(c) for c in r] for r in table["rows"]]} if table else None,
        "tableTitle": (table or {}).get("title"),
        "sql": turn.sql,
        "tables": turn.tables,
        "steps": [s["text"] for s in turn.steps],
        "agents": [s["agent"] for s in turn.steps],
        "cites": cites,
        "links": show.get("links") or [],
        "follow": show.get("follow_ups") or [],
        "live": {
            "label": LC.label(), "seconds": round(time.time() - started, 1), "tools": sum(1 for s in turn.steps if s.get("tool")),
            "rows": sum(q["rows"] for q in turn.sql), "tokens": usage.get("input", 0) + usage.get("output", 0), "fallback": bool(model and model != LC.MODEL),
        },
    }


async def stream_chat(message: str, session_id: str = "default", ui_lang: str = "en"):
    import anthropic

    lang = _lang_of(message, ui_lang)
    turn = T.Turn(lang=lang)
    history = SESSIONS.setdefault(session_id, [])
    if len(history) > MAX_HISTORY:
        history.clear()
    rollback = len(history)
    history.append({"role": "user", "content": message})
    started = time.time()
    usage = {"input": 0, "output": 0, "cache_read": 0}
    model = None

    first = "قراءة السؤال واختيار الأدوات" if lang == "ar" else "Read the question and chose the tools"
    turn.steps.append({"agent": "coord", "text": first})
    yield {"type": "step", "status": "done", "agent": "coord", "tool": None, "detail": first}

    text, minimal, answer = "", False, None
    try:
        for _ in range(MAX_LOOPS):
            if time.time() - started > TURN_BUDGET_S:
                break
            response = None
            for attempt in range(3):
                try:
                    async with _open(history, minimal) as stream:
                        async for event in stream:
                            if event.type == "text":
                                text += event.text
                                yield {"type": "delta", "text": event.text}
                        response = await stream.get_final_message()
                    break
                except ValueError:  # a tool input that did not parse: ask again
                    if text:
                        text = ""
                        yield {"type": "reset"}
                except anthropic.BadRequestError:
                    if minimal:
                        raise
                    minimal = True  # the plain request, without the optional features
                    if text:
                        text = ""
                        yield {"type": "reset"}
            if response is None:
                raise RuntimeError("the model's reply could not be read")

            model = getattr(response, "model", None) or model
            u = response.usage
            usage["input"] += (u.input_tokens or 0) + (getattr(u, "cache_read_input_tokens", 0) or 0) + (getattr(u, "cache_creation_input_tokens", 0) or 0)
            usage["output"] += u.output_tokens or 0
            usage["cache_read"] += getattr(u, "cache_read_input_tokens", 0) or 0

            if response.stop_reason == "refusal":
                history[rollback:] = []
                answer = "لا أستطيع المساعدة في هذا الطلب. يمكنني الإجابة عن المناقصات والعقود والشركات والمشاريع والموازنة." if lang == "ar" else "I can’t help with that request. I can answer questions about tenders, contracts, companies, projects and the budget."
                yield {"type": "reset"}
                break
            calls = [b for b in response.content if b.type == "tool_use"]
            if response.stop_reason == "pause_turn":
                history.append({"role": "assistant", "content": response.content})
                continue
            if not calls or response.stop_reason == "max_tokens":
                history.append({"role": "assistant", "content": [b for b in response.content if b.type != "tool_use"] or "…"})
                answer = "".join(b.text for b in response.content if b.type == "text")
                break

            # the model asked for data: what it wrote so far was a note on the way, not the answer
            if text:
                text = ""
                yield {"type": "reset"}
            history.append({"role": "assistant", "content": response.content})
            results = []
            for call in calls:
                args = call.input if isinstance(call.input, dict) else {}
                agent = T.ROLE.get(call.name, "analyst")
                detail = T.describe_call(call.name, args, lang)
                yield {"type": "step", "status": "call", "agent": agent, "tool": call.name, "detail": detail}
                t0 = time.time()
                out, note, failed = await asyncio.to_thread(T.execute, call.name, args, turn)
                ms = round((time.time() - t0) * 1000)
                line = detail if failed or not note or call.name == "present" else f"{detail} · {note}"
                if not failed:  # a call that failed is retried another way; the record keeps what worked
                    turn.steps.append({"agent": agent, "text": line, "tool": call.name})
                yield {"type": "step", "status": "done", "agent": agent, "tool": call.name, "detail": line, "duration_ms": ms, "failed": failed}
                results.append({"type": "tool_result", "tool_use_id": call.id, "content": json.dumps(out, ensure_ascii=False, default=str), **({"is_error": True} if failed else {})})
            history.append({"role": "user", "content": results})

        if answer is None:  # ran out of steps or time: answer from what is in hand
            answer = text or ("تعذّر إكمال الإجابة في الوقت المتاح. حاول بسؤال أضيق." if lang == "ar" else "I could not finish in the time allowed. Try a narrower question.")
        reply = build_reply(turn, answer, started, usage, model)
        LAST.update(ok=True, error=None, model=model, at=time.time())
        audit("assistant", "chat", {"question": message[:300], "tools": [s.get("tool") for s in turn.steps if s.get("tool")], "seconds": reply["live"]["seconds"]})
        yield {"type": "final", "reply": reply, "answer": reply["text"], "usage": usage, "model": model, "lang": lang}
    except Exception as e:
        history[rollback:] = []  # leave the conversation as it was before this question
        LAST.update(ok=False, error=f"{type(e).__name__}: {str(e)[:200]}", at=time.time())
        print(f"✗ assistant: {LAST['error']}", flush=True)
        yield {"type": "error", "message": LAST["error"]}
