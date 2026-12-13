"""The assistant's API: one question in, a stream of NDJSON events out (steps as they happen, the answer as it is written)."""
from __future__ import annotations

import json

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from services import agent
from services import llm_client as LC

router = APIRouter(prefix="/api")


class ChatRequest(BaseModel):
    message: str = Field(max_length=4000)
    session_id: str = Field(default="default", max_length=80)
    lang: str = "en"


@router.post("/chat")
async def chat(req: ChatRequest):
    async def events():
        if not LC.enabled():
            # no model key on this deployment: the interface answers from its own analysis instead
            yield json.dumps({"type": "error", "message": "no model credentials", "offline": True}) + "\n"
            return
        async for ev in agent.stream_chat(req.message.strip(), req.session_id, "ar" if req.lang == "ar" else "en"):
            yield json.dumps(ev, ensure_ascii=False, default=str) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.delete("/chat/{session_id}")
def forget(session_id: str):
    agent.SESSIONS.pop(session_id, None)
    return {"ok": True}
