"""The pages' data: national figures, tenders, projects, companies, the what-ifs, and what officers record."""
from __future__ import annotations

import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from services import insights, store, tenders, whatif
from services import llm_client as LC

router = APIRouter(prefix="/api")
lang_of = lambda lang: "ar" if lang == "ar" else "en"


def assistant() -> dict:
    return {"live": LC.enabled(), "label": LC.label(), "prepared": os.getenv("FORCE_SCENARIOS", "").lower() in ("1", "true", "yes")}


@router.get("/bootstrap")
def bootstrap(lang: str = "en"):
    return {**insights.bootstrap(lang_of(lang)), "assistant": assistant()}


@router.get("/tenders")
def list_tenders(
    lang: str = "en", q: str = "", period: str = "all", ministry: str = "all", reason: str = "all", risk: str = "all", status: str = "all", size: str = "all",
    governorate: str = "", sort: str = "score", dir: str = "desc", offset: int = 0, limit: int = 60,
):
    f = {"q": q, "period": period, "ministry": ministry, "reason": reason, "risk": risk, "status": status, "size": size, "governorate": governorate}
    return tenders.search(f, lang_of(lang), sort, dir, max(0, offset), max(1, min(limit, 200)))


@router.get("/tenders/{tender_id}")
def one_tender(tender_id: str, lang: str = "en"):
    tid = tenders.find_id(tender_id)
    d = tenders.detail(tid, lang_of(lang)) if tid else None
    if not d:
        raise HTTPException(404, "no such tender")
    return {**d, "actions": store.actions(tid)}


@router.get("/projects")
def list_projects(lang: str = "en", status: str = "", ministry: str = "", governorate: str = "", q: str = "", sort: str = "gap", offset: int = 0, limit: int = 50):
    return insights.projects(lang_of(lang), status or None, ministry or None, governorate or None, q or None, sort, max(0, offset), max(1, min(limit, 200)))


@router.get("/projects/{project_id}")
def one_project(project_id: str, lang: str = "en"):
    p = insights.project(project_id, lang_of(lang))
    if not p:
        raise HTTPException(404, "no such project")
    return {**p, "actions": store.actions(p["id"])}


@router.get("/suppliers/search")
def search_suppliers(q: str, lang: str = "en", limit: int = 20):
    return {"rows": insights.supplier_search(q, lang_of(lang), max(1, min(limit, 50))) if q.strip() else []}


@router.get("/suppliers/groups")
def supplier_groups(lang: str = "en"):
    return {"groups": insights.groups_view(lang_of(lang))}


@router.get("/suppliers/{supplier_id}")
def one_supplier(supplier_id: str, lang: str = "en"):
    s = insights.supplier(supplier_id, lang_of(lang))
    if not s:
        raise HTTPException(404, "no such company")
    return s


@router.get("/documents/search")
def search_documents(q: str, tender: str = "", limit: int = 8):
    return {"passages": insights.search_documents(q, tenders.find_id(tender) if tender else None, max(1, min(limit, 20)))}


class Scenario(BaseModel):
    certs: float = 0
    hold: bool = False
    stalled: float = 0
    move: float = 0
    ministry: str | None = None
    preset: str | None = None


@router.post("/spending/scenario")
def spending_scenario(s: Scenario):
    levers = whatif.PRESETS.get(s.preset or "") or {"certs": s.certs, "hold": s.hold, "stalled": s.stalled, "move": s.move}
    try:
        return whatif.spending(**levers, ministry=s.ministry)
    except ValueError as e:
        raise HTTPException(400, str(e)) from None


@router.get("/whatif/price-cap")
def price_cap(allow: float = 10, ministry: str = "all", reason: str = "all", risk: str = "all", status: str = "all", size: str = "all", period: str = "all", q: str = ""):
    return whatif.price_cap(max(0, min(allow, 100)), {"q": q, "period": period, "ministry": ministry, "reason": reason, "risk": risk, "status": status, "size": size})


class Action(BaseModel):
    kind: str = Field(max_length=40)
    target: str = Field(max_length=60)
    note: str = Field(default="", max_length=600)
    officer: str = Field(default="", max_length=80)


@router.post("/actions")
def record_action(a: Action):
    """An officer's decision on a tender or a project, kept with the time and who made it."""
    return store.record_action(a.kind, a.target, a.note, a.officer or "officer")


@router.get("/actions")
def list_actions(target: str = ""):
    return {"actions": store.actions(target or None)}


@router.delete("/actions/{action_id}")
def withdraw_action(action_id: int, officer: str = ""):
    out = store.withdraw_action(action_id, officer or "officer")
    if not out:
        raise HTTPException(404, "no such action")
    return out


@router.get("/audit")
def audit(limit: int = 100):
    return {"entries": store.audit_log(max(1, min(limit, 500)))}
