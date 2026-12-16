"""Ask: the analyst's assistant over the protected copy.

One entry point, ``answer``. It opens the current protected copy, lets a planner choose tools, and
returns prose, things to draw, and a record of every tool call. Two planners:

* **Rules** (always available): keyword routing to a fixed range of questions. Labelled as such.
* **Gemini** (only when a key is configured on the server): chooses the tools and words the answer.

Whichever planner runs, a request for who the subscribers are is refused first, by a rule; the tools
cannot return an identity in any case, because the copy does not contain one.
"""
from __future__ import annotations

import time
import uuid

from .. import audit, lake
from . import gemini, rules
from .tools import ToolError, Toolbox

RULES = {"id": "rules", "label": "Rules engine", "model": None,
         "note": "Answers a fixed range of questions by keyword. Not a language model."}


def provider() -> dict:
    g = gemini.public_config()
    if g["configured"]:
        return {"id": "gemini", "label": "Gemini", "model": g["model"],
                "note": "Gemini chooses the tools and words the answer. It is sent the question and results from the "
                        "protected copy; no source value, encrypted value or key."}
    return dict(RULES)


def status(run_id: str | None = None) -> dict:
    ctx, gone = lake.open_copy(run_id)
    base = {"provider": provider(), "gemini": gemini.public_config(), "starters": rules.STARTERS}
    if gone:
        return {**base, "available": False, "reason": gone["reason"], "run_id": gone.get("run_id"),
                "dataset": gone.get("dataset"), "copy": None}
    try:
        methods: dict[str, int] = {}
        for method in ctx.methods.values():
            methods[method.lower()] = methods.get(method.lower(), 0) + 1
        rows = sum(ctx.conn.execute(f"SELECT COUNT(*) FROM {ctx.t(t)}").fetchone()[0] for t in ctx.tables)
        return {**base, "available": True, "reason": None, "run_id": ctx.run_id, "dataset": ctx.dataset,
                "copy": {"tables": len(ctx.tables), "rows": rows, "columns": len(ctx.methods), "methods": methods,
                         "protected": sum(n for m, n in methods.items() if m != "retain")}}
    finally:
        ctx.conn.close()


def answer(body: dict) -> dict:
    t0 = time.perf_counter()
    question = " ".join(str(body.get("question") or "").split())[:500]
    base = {"id": "ask_" + uuid.uuid4().hex[:10], "question": question}
    if not question:
        return {**base, "available": True, "provider": dict(RULES), "answer": "Ask a question about the protected copy.",
                "blocks": [], "trace": [], "suggestions": rules.STARTERS[:4], "refused": False, "context": None,
                "run_id": None, "dataset": None, "ms": 0}
    ctx, gone = lake.open_copy(body.get("run_id") or None)
    if gone:
        return {**base, "available": False, "provider": provider(), "answer": gone["reason"], "blocks": [], "trace": [],
                "suggestions": [], "refused": False, "context": None, "run_id": gone.get("run_id"),
                "dataset": gone.get("dataset"), "ms": 0}
    tb = Toolbox(ctx)
    used = dict(RULES)
    try:
        want_gemini = gemini.config()["configured"] and body.get("provider") != "rules"
        if rules.wants_identity(question):
            # decided by a rule, before and regardless of any model
            out = rules.run(tb, question, body.get("context"))
            used["gate"] = "A request for identities is answered by a fixed rule, never by a model."
        elif want_gemini:
            try:
                out = gemini.run(tb, question, body.get("history"))
                used = provider()
            except gemini.GeminiError as exc:
                tb.steps.clear()
                tb.results.clear()
                out = rules.run(tb, question, body.get("context"))
                used["fallback"] = f"{exc} Answered by the rules engine instead."
        else:
            out = rules.run(tb, question, body.get("context"))
        trace = [s.as_dict() for s in tb.steps]
        result = {**base, "available": True, "provider": used, "answer": out.text, "blocks": out.blocks, "trace": trace,
                  "suggestions": out.suggestions, "refused": out.refused, "context": getattr(out, "context", None),
                  "run_id": ctx.run_id, "dataset": ctx.dataset, "ms": int((time.perf_counter() - t0) * 1000)}
    finally:
        ctx.conn.close()
    # the question itself is not logged: it is free text and could contain anything
    audit.log_now("ask.refused" if out.refused else "ask.answered", result["run_id"], "blocked" if out.refused else "info",
                  ("A request for subscriber identities was refused: the protected copy does not hold them."
                   if out.refused else f"Analyst question answered from the protected copy by {used['label'].lower()}."),
                  {"tools": len(trace), "blocks": len(out.blocks)})
    return result


__all__ = ["answer", "status", "provider", "ToolError"]
