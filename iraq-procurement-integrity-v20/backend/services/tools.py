"""
What the assistant can do. Each tool reads the same database the pages read, through the same services, so an answer
and a page never disagree. Nothing here writes: an officer's decision is recorded from the page, by the officer.
"""
from __future__ import annotations

import re
import sqlite3
import time
from contextlib import closing
from dataclasses import dataclass, field

from . import insights, tenders, whatif
from .store import connect

MINISTRY_IDS = ["moe", "moh", "mot", "moch", "motr", "moo", "mowr", "moc", "moed", "moim", "moa", "mohe"]
FLAG_IDS = [
    "split", "spec", "rush", "window", "single", "direct", "cover", "rotation", "late", "lowball", "withdraw", "price", "linked", "coi", "debar", "newco",
    "concentration", "sanction", "amend", "extend", "prepay", "dupinv", "acct", "staff",
]

SCHEMA = """
tenders(id, title_en, title_ar, ministry, governorate, place_en, place_ar, method, stage, published, closed, awarded, signed, days_open, value_bn, award_bn,
        estimate_bn, similar_bn, similar_n, price_index, bids, market_suppliers, lead_supplier, amendments_pct, extension_days, advance_pct, flagged, score, base_points, curated)
  18,420 rows, one per tender or contract of 2025-2026. value_bn = IQD billion. stage: open | award (recommended, not signed) | signed.
  method: Open tender | Limited invitation | Direct invitation | Single source | Direct purchase orders. price_index: 100 = the median of similar contracts.
  flagged = 1 for the 1,204 with at least one risk indicator; score 0-100 (>= 80 high, 60-79 medium).
tender_flags(tender_id, flag, points, note_en, note_ar)   one row per indicator found on a tender, with the evidence in words
indicators(id, name_en, name_ar, phase, what_en, what_ar, plain_en, plain_ar, found_by)   the 24 risk indicators
signals(tender_id, kind, source, detail_en, detail_ar)   findings from documents and registers that feed some indicators
bids(tender_id, supplier_id, amount_bn, rank, status, received_late)   status: bid | lowest | recommended | won | withdrawn; rank 1 = lowest
suppliers(id, name_en, name_ar, sector, governorate, city_en, city_ar, registered, ring)   63,000 registered companies
supplier_keys(supplier_id, kind, key, label_en, label_ar)   registry details: director | owner | address | phone | account; two companies with the same key share it
award_history(id, title_en, title_ar, ministry, governorate, published, value_bn, winner_id, bidders)   older awards of the linked groups
projects(id, title_en, title_ar, ministry, governorate, place_en, place_ar, kind, contractor_en, contractor_ar, contract_id, value_bn, elapsed, paid_pct,
         certified_pct, built_pct, status, paid_ahead, months_idle, imaged, due_year, forecast_late, lon, lat, curated)
  4,180 investment projects. paid_pct, certified_pct, built_pct are shares 0-1; built_pct is measured from satellite images. status: onTrack | delayed | stalled.
  paid_ahead = 1 where payment runs more than 20 points ahead of the works; the amount to verify is (paid_pct - built_pct) * value_bn.
ministries(id, name_en, name_ar, short_en, short_ar, allocated_bn, committed_bn, paid_bn, forecast_low, forecast_likely, forecast_high)   2026 investment budget; forecasts are the share paid by 31 Dec
payments(ministry, month, planned_bn, paid_bn)   month 1-12 of 2026
cash_2027(idx, month, scheduled_bn, likely_bn, low_bn, high_bn)   cash the first half of 2027 needs
governorates(id, name_en, name_ar, capital, lon, lat)   ids such as IQ.BG (Baghdad), IQ.BA (Basra), IQ.NI (Nineveh)
documents(id, tender_id, kind, title_en, title_ar, lang, pages)   96,400 tender papers
passages(doc_id, tender_id, page, lang, text)   what the papers say (use search_documents to search them)
savings(kind, ref, ministry, amount_bn, decided)   money already protected: repriced | payment_held | duplicate_blocked
Ministry ids: moe Electricity, moh Health, mot Transport, moch Construction & Housing, motr Trade, moo Oil, mowr Water Resources, moc Communications,
moed Education, moim Industry & Minerals, moa Agriculture, mohe Higher Education.
""".strip()


@dataclass
class Turn:
    """What one answer gathered on the way: the queries it ran, the sources it read, and what it chose to show."""

    lang: str = "en"
    sql: list[dict] = field(default_factory=list)
    tables: list[str] = field(default_factory=list)
    sources: list[dict] = field(default_factory=list)
    show: dict = field(default_factory=dict)
    steps: list[dict] = field(default_factory=list)

    def source(self, name: str, note: str, kind: str = "table") -> int:
        for s in self.sources:
            if s["name"] == name:
                return s["n"]
        n = len(self.sources) + 1
        self.sources.append({"n": n, "name": name, "note": note, "kind": kind})
        return n

    def table(self, *names: str) -> None:
        for name in names:
            if name not in self.tables:
                self.tables.append(name)


# ───────────────────────── read-only SQL ─────────────────────────

_TABLES = ["tenders", "tender_flags", "indicators", "signals", "bids", "suppliers", "supplier_keys", "award_history", "projects", "ministries", "payments", "cash_2027", "governorates", "documents", "passages", "savings"]
_FORBID = re.compile(r"\b(insert|update|delete|drop|alter|create|replace|attach|detach|pragma|vacuum|reindex)\b", re.I)


def run_sql(sql: str, limit: int = 60) -> tuple[list[str], list[list], int, float]:
    """One SELECT, on a read-only connection, stopped if it runs long. Returns columns, rows, the full row count and seconds."""
    stmt = sql.strip().rstrip(";").strip()
    if ";" in stmt:
        raise ValueError("one statement only")
    if not re.match(r"^(select|with)\b", stmt, re.I) or _FORBID.search(stmt):
        raise ValueError("only SELECT statements are allowed")
    t0 = time.time()
    with closing(connect()) as con:
        con.set_progress_handler(lambda: 1 if time.time() - t0 > 6 else 0, 20000)
        try:
            cur = con.execute(stmt)
            cols = [d[0] for d in cur.description]
            rows, total = [], 0
            for r in cur:
                total += 1
                if total <= limit:
                    rows.append([round(v, 4) if isinstance(v, float) else v for v in r])
                if total > 5000:
                    break
        except sqlite3.OperationalError as e:
            raise ValueError("the query ran too long; narrow it" if "interrupt" in str(e) else str(e)) from None
    return cols, rows, total, time.time() - t0


def _query_database(a: dict, turn: Turn) -> tuple[dict, str]:
    cols, rows, total, secs = run_sql(a["sql"])
    used = [t for t in _TABLES if re.search(rf"\b{t}\b", a["sql"], re.I)]
    turn.table(*used)
    n = turn.source(", ".join(used) or "database", a.get("title") or "query", "table")
    turn.sql.append({"title": a.get("title") or f"Query {len(turn.sql) + 1}", "sql": a["sql"].strip(), "rows": total, "mb": 0, "s": round(secs, 3)})
    out = {"source": n, "columns": cols, "rows": rows, "row_count": total}
    if total > len(rows):
        out["note"] = f"first {len(rows)} of {total}{'+' if total > 5000 else ''} rows shown; aggregate or add LIMIT for the rest"
    return out, f"الصفوف: {total:,} · {secs * 1000:.0f} مللي ثانية" if turn.lang == "ar" else f"{total:,} row{'s' if total != 1 else ''} · {secs * 1000:.0f} ms"


# ───────────────────────── the other tools ─────────────────────────

def _find_tenders(a: dict, turn: Turn) -> tuple[dict, str]:
    f = {"q": a.get("text"), "ministry": a.get("ministry"), "governorate": a.get("governorate"), "reason": a.get("indicator"), "risk": a.get("risk"), "status": a.get("stage"), "size": a.get("size"), "period": a.get("period")}
    res = tenders.search(f, turn.lang, a.get("sort") or "score", "desc", 0, min(int(a.get("limit") or 10), 25))
    turn.table("tenders", "tender_flags")
    n = turn.source("tenders, tender_flags", "flagged tenders matching the filters", "table")
    rows = [{k: r[k] for k in ("id", "title", "ministry", "place", "value", "score", "flags", "price", "bids", "group", "published")} for r in res["rows"]]
    for r in rows:
        r["value_bn"], r["stage"], r["price_index"] = r.pop("value"), r.pop("group"), r.pop("price")
    return {"source": n, "matching": res["total"], "matching_value_bn": res["value"], "shown": rows}, (f"{res['total']:,} مناقصة · {res['value']:,.0f} مليار دينار" if turn.lang == "ar" else f"{res['total']:,} tenders · IQD {res['value']:,.0f} bn")


def _get_tender(a: dict, turn: Turn) -> tuple[dict, str]:
    tid = tenders.find_id(a["id"])
    d = tenders.detail(tid, turn.lang) if tid else None
    if not d:
        raise ValueError(f"no tender with id {a['id']}")
    turn.table("tenders", "tender_flags", "bids")
    n = turn.source(tid, d["row"]["title"], "tender")
    return {
        "source": n, "id": tid, "title": d["row"]["title"], "ministry": d["row"]["ministry"], "governorate": d["governorate"], "place": d["row"]["place"], "stage": d["row"]["group"],
        "method": d["detail"]["method"], "score": d["row"]["score"], "numbers": d["numbers"], "dates": d["dates"],
        "indicators": [{"id": x["id"], "points": x["points"], "evidence": x["note"]} for x in d["detail"]["drivers"]],
        "rules_that_fire_when_rerun_now": d["checksNow"], "bidders": d["bidders"], "documents": d["detail"]["docs"], "next_step": d["detail"]["next"], "contractor": d["detail"]["contractor"],
    }, f"{tid} · score {d['row']['score']}"


def _search_documents(a: dict, turn: Turn) -> tuple[dict, str]:
    tid = tenders.find_id(a["tender_id"]) if a.get("tender_id") else None
    hits = insights.search_documents(a["text"], tid, min(int(a.get("limit") or 6), 10))
    turn.table("documents", "passages")
    out = []
    for h in hits:
        page = f"p. {h['page']}" if turn.lang == "en" else f"ص {h['page']}"
        n = turn.source(f"{h['document']} · {page}", h["tender"], "document")
        out.append({"source": n, **h})
    return {"passages": out}, (f"المقاطع: {len(out)}" if turn.lang == "ar" else f"{len(out)} passage{'s' if len(out) != 1 else ''}")


def _company(a: dict, turn: Turn) -> tuple[dict, str]:
    turn.table("suppliers", "supplier_keys", "bids")
    text = a["name_or_id"].strip()
    one = insights.supplier(text, turn.lang) if re.match(r"^SUP-\d+$", text, re.I) else None
    if not one:
        found = insights.supplier_search(text, turn.lang, 8)
        if len(found) == 1 or (found and found[0]["name"].lower() == text.lower()):
            one = insights.supplier(found[0]["id"], turn.lang)
        else:
            n = turn.source("suppliers", "company register", "table")
            return {"source": n, "matches": found}, (f"الشركات: {len(found)}" if turn.lang == "ar" else f"{len(found)} companies")
    n = turn.source("suppliers, supplier_keys", "company register", "table")
    return {"source": n, **one}, one["name"]


def _linked_groups(a: dict, turn: Turn) -> tuple[dict, str]:
    turn.table("suppliers", "supplier_keys", "bids", "award_history")
    n = turn.source("supplier_keys, bids", "companies that share a registry detail or bid together repeatedly", "table")
    g = insights.groups_view(turn.lang)
    return {"source": n, "groups": g, "note": "A shared detail is a reason to look, not proof of wrongdoing."}, (f"المجموعات: {len(g)}" if turn.lang == "ar" else f"{len(g)} groups")


def _find_projects(a: dict, turn: Turn) -> tuple[dict, str]:
    res = insights.projects(turn.lang, a.get("status"), a.get("ministry"), a.get("governorate"), a.get("text"), a.get("sort") or "gap", 0, min(int(a.get("limit") or 10), 25))
    turn.table("projects")
    n = turn.source("projects", "projects matching the filters", "table")
    keep = ("id", "title", "ministry", "governorate", "place", "contractor", "value", "paid", "certified", "built", "status", "paidAhead", "gap", "monthsIdle")
    return {"source": n, "matching": res["total"], "matching_value_bn": res["value"], "paid_ahead_of_works_bn": res["gap"], "shown": [{k: r[k] for k in keep} for r in res["rows"]]}, (f"المشاريع: {res['total']:,}" if turn.lang == "ar" else f"{res['total']:,} projects")


def _spending_scenario(a: dict, turn: Turn) -> tuple[dict, str]:
    res = whatif.spending(float(a.get("pay_waiting_certificates_pct") or 0), bool(a.get("hold_payments_ahead_of_works")), float(a.get("close_stalled_projects_pct") or 0), float(a.get("move_allocation_pct") or 0), a.get("ministry"))
    turn.table("ministries", "projects", "cash_2027")
    n = turn.source("ministries, projects, cash_2027", "spending what-if", "table")
    return {"source": n, **res}, (f"{res['year_end_share_low_likely_high'][1] * 100:.1f}% مصروفة حتى 31 كانون الأول" if turn.lang == "ar" else f"{res['year_end_share_low_likely_high'][1] * 100:.1f}% paid by 31 Dec")


def _price_cap(a: dict, turn: Turn) -> tuple[dict, str]:
    f = {"ministry": a.get("ministry"), "governorate": a.get("governorate"), "reason": a.get("indicator"), "risk": a.get("risk"), "status": a.get("stage")}
    res = whatif.price_cap(float(a.get("allow_above_similar_pct") or 0), f)
    turn.table("tenders")
    n = turn.source("tenders", "price what-if on tenders not yet signed", "table")
    return {"source": n, **res}, (f"توفير {res['saved_bn']:,.1f} مليار دينار" if turn.lang == "ar" else f"IQD {res['saved_bn']:,.1f} bn saved")


def _national_figures(a: dict, turn: Turn) -> tuple[dict, str]:
    b = insights.bootstrap("en")
    turn.table("tenders", "projects", "ministries", "savings")
    n = turn.source("tenders, projects, ministries", "national figures", "table")
    keep = ("totals", "stageSplit", "indicators", "projects", "spend", "savings", "documents", "suppliers", "ministries")
    return {"source": n, "as_of": b["clock"], **{k: b[k] for k in keep}}, ""


def _present(a: dict, turn: Turn) -> tuple[dict, str]:
    for k in ("figures", "chart", "table", "links", "follow_ups"):
        if a.get(k):
            turn.show[k] = a[k]
    parts = [k for k in ("figures", "chart", "table") if a.get(k)]
    return {"ok": True}, " + ".join(parts) or "links"


_ministry = {"type": "string", "enum": MINISTRY_IDS, "description": "ministry id"}
_gov = {"type": "string", "description": "governorate id, such as IQ.BG or IQ.BA"}
_flag = {"type": "string", "enum": FLAG_IDS, "description": "risk indicator id"}
_risk = {"type": "string", "enum": ["high", "mid", "low"], "description": "score band: high >= 80, mid 60-79, low < 60"}
_stage = {"type": "string", "enum": ["open", "award", "signed"]}
_unit = {"type": "string", "enum": ["iqd_bn", "percent", "count", "index", "days", "number"], "description": "iqd_bn = IQD billion; percent values are 0-100"}

TOOLS: list[dict] = [
    {
        "name": "query_database",
        "description": "Run one read-only SQL SELECT (SQLite syntax) on the procurement database and get the rows back. Use it for any count, total, ranking, trend or comparison the other tools do not give directly. Aggregate in SQL; at most 60 rows come back.",
        "input_schema": {"type": "object", "properties": {"sql": {"type": "string"}, "title": {"type": "string", "description": "a few words saying what the query finds, in the user's language"}}, "required": ["sql", "title"]},
    },
    {
        "name": "find_tenders",
        "description": "List flagged tenders (the 1,204 with at least one risk indicator), filtered and sorted, with how many match and their total value.",
        "input_schema": {"type": "object", "properties": {
            "text": {"type": "string", "description": "words in the title, place or id, Arabic or English"}, "ministry": _ministry, "governorate": _gov, "indicator": _flag, "risk": _risk, "stage": _stage,
            "size": {"type": "string", "enum": ["big", "mid", "small"], "description": "big >= IQD 50 bn, mid 10-50, small < 10"},
            "period": {"type": "string", "enum": ["2026", "q4", "30d"], "description": "published since 1 Jan 2026, since 1 Oct 2026, or in the last 30 days"},
            "sort": {"type": "string", "enum": ["score", "value", "price", "bids", "published"]}, "limit": {"type": "integer"}}},
    },
    {
        "name": "get_tender",
        "description": "Everything about one tender: its numbers, each risk indicator with its evidence and points, the bidders and their bids, its documents, its dates and what happens next. Accepts a full id or its short form such as T-1162.",
        "input_schema": {"type": "object", "properties": {"id": {"type": "string"}}, "required": ["id"]},
    },
    {
        "name": "search_documents",
        "description": "Full-text search over what the tender documents say (notices, specifications, evaluation reports, contracts), in Arabic or English. Returns passages with the document and page to cite.",
        "input_schema": {"type": "object", "properties": {"text": {"type": "string", "description": "the words to look for, in the language of the documents if known"}, "tender_id": {"type": "string"}, "limit": {"type": "integer"}}, "required": ["text"]},
    },
    {
        "name": "lookup_company",
        "description": "Find a company in the register by name (Arabic or English) or id. One match returns its record: the companies that share a director, owner, address, phone or bank account with it, and the tenders it has bid for.",
        "input_schema": {"type": "object", "properties": {"name_or_id": {"type": "string"}}, "required": ["name_or_id"]},
    },
    {
        "name": "linked_company_groups",
        "description": "The groups of companies that share registry details or keep bidding against each other, with what links them and what they have won.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "find_projects",
        "description": "List investment projects, filtered, with payment against the works measured from satellite images.",
        "input_schema": {"type": "object", "properties": {
            "status": {"type": "string", "enum": ["onTrack", "delayed", "stalled", "paidAhead"]}, "ministry": _ministry, "governorate": _gov, "text": {"type": "string"},
            "sort": {"type": "string", "enum": ["gap", "value", "built", "paid"], "description": "gap = the amount paid ahead of the works"}, "limit": {"type": "integer"}}},
    },
    {
        "name": "spending_scenario",
        "description": "What-if on the 2026 investment budget: how four decisions change the share paid by 31 December, the cash the first half of 2027 needs and the money protected. All zero or false returns the baseline forecast.",
        "input_schema": {"type": "object", "properties": {
            "pay_waiting_certificates_pct": {"type": "number", "description": "0-100: share of the certificates waiting over 30 days that are paid now"},
            "hold_payments_ahead_of_works": {"type": "boolean", "description": "hold payments that run ahead of the works until verified"},
            "close_stalled_projects_pct": {"type": "number", "description": "0-100: share of stalled projects re-tendered or closed"},
            "move_allocation_pct": {"type": "number", "description": "0-20: share of the four slowest ministries' allocation moved to the four fastest (national only)"},
            "ministry": _ministry}},
    },
    {
        "name": "price_cap_scenario",
        "description": "What-if on prices: what is saved if flagged tenders not yet signed are held to the price of similar contracts plus an allowance.",
        "input_schema": {"type": "object", "properties": {"allow_above_similar_pct": {"type": "number", "description": "0-40"}, "ministry": _ministry, "governorate": _gov, "indicator": _flag, "risk": _risk, "stage": {"type": "string", "enum": ["open", "award"]}}, "required": ["allow_above_similar_pct"]},
    },
    {
        "name": "national_figures",
        "description": "The headline figures: tenders, flagged tenders and their value by stage and ministry, indicator counts, projects, budget paid, money protected, documents read, companies registered.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "present",
        "description": "Attach what the answer should show beside its text: up to four headline figures, one chart (bars for a ranking or comparison, line for a trend over time), a table, links to open and questions to ask next. Call it once, after the data is in hand and before writing the answer. Use only numbers the other tools returned.",
        "input_schema": {"type": "object", "properties": {
            "figures": {"type": "array", "maxItems": 4, "items": {"type": "object", "properties": {"label": {"type": "string"}, "value": {"type": "string", "description": "as it should be read, such as IQD 64.2 bn, 402 or 31%"}, "note": {"type": "string"}}, "required": ["label", "value"]}},
            "chart": {"type": "object", "properties": {
                "title": {"type": "string"}, "type": {"type": "string", "enum": ["bars", "line"]}, "measure": {"type": "string", "description": "what the values are, a few words"}, "unit": _unit,
                "rows": {"type": "array", "maxItems": 12, "description": "for bars: one per bar, largest first", "items": {"type": "object", "properties": {"label": {"type": "string"}, "value": {"type": "number"}, "tender_id": {"type": "string"}}, "required": ["label", "value"]}},
                "x": {"type": "array", "items": {"type": "string"}, "description": "for line: the points in time, in order"},
                "series": {"type": "array", "maxItems": 4, "description": "for line", "items": {"type": "object", "properties": {"label": {"type": "string"}, "values": {"type": "array", "items": {"type": "number"}}}, "required": ["label", "values"]}}},
                "required": ["title", "type", "unit"]},
            "table": {"type": "object", "properties": {"title": {"type": "string"}, "head": {"type": "array", "items": {"type": "string"}}, "rows": {"type": "array", "maxItems": 15, "items": {"type": "array", "items": {"type": "string"}}}}, "required": ["head", "rows"]},
            "links": {"type": "array", "maxItems": 3, "items": {"type": "object", "properties": {
                "label": {"type": "string"}, "page": {"type": "string", "enum": ["tender", "tenders", "project", "projects", "suppliers", "spending", "overview"]},
                "id": {"type": "string", "description": "the tender or project id, for page tender or project"}}, "required": ["label", "page"]}},
            "follow_ups": {"type": "array", "maxItems": 3, "items": {"type": "string"}, "description": "short questions worth asking next, in the user's language"}}},
    },
]
for _t in TOOLS:
    _t["eager_input_streaming"] = True

RUN = {
    "query_database": _query_database, "find_tenders": _find_tenders, "get_tender": _get_tender, "search_documents": _search_documents, "lookup_company": _company,
    "linked_company_groups": _linked_groups, "find_projects": _find_projects, "spending_scenario": _spending_scenario, "price_cap_scenario": _price_cap,
    "national_figures": _national_figures, "present": _present,
}
# which of the assistant's roles a tool belongs to, for the steps the interface shows
ROLE = {
    "query_database": "data", "find_tenders": "data", "get_tender": "data", "national_figures": "data", "search_documents": "docs", "lookup_company": "registry",
    "linked_company_groups": "registry", "find_projects": "data", "spending_scenario": "analyst", "price_cap_scenario": "price", "present": "analyst",
}
_TYPES = {"string": str, "number": (int, float), "integer": int, "boolean": bool, "array": list, "object": dict}


def check(schema: dict, value, path: str = "input") -> str | None:
    """A small JSON-schema check: the types, the required keys and the enums. Returns what is wrong, or None."""
    kind = schema.get("type")
    if kind and (not isinstance(value, _TYPES[kind]) or (kind in ("number", "integer") and isinstance(value, bool))):
        return f"{path} should be {kind}"
    if "enum" in schema and value not in schema["enum"]:
        return f"{path} should be one of {', '.join(map(str, schema['enum']))}"
    if kind == "object":
        for k in schema.get("required", []):
            if k not in value:
                return f"{path}.{k} is required"
        for k, v in value.items():
            sub = schema.get("properties", {}).get(k)
            if sub and v is not None and (bad := check(sub, v, f"{path}.{k}")):
                return bad
    if kind == "array" and "items" in schema:
        for i, v in enumerate(value):
            if bad := check(schema["items"], v, f"{path}[{i}]"):
                return bad
    return None


def describe_call(name: str, a: dict, lang: str) -> str:
    """One line for the interface, saying what is being done."""
    ar = lang == "ar"
    if name == "query_database":
        return a.get("title") or ("استعلام من قاعدة البيانات" if ar else "Querying the database")
    if name == "find_tenders":
        return "البحث في المناقصات المؤشَّرة" if ar else "Searching the flagged tenders"
    if name == "get_tender":
        return f"قراءة ملف المناقصة {a.get('id', '')}" if ar else f"Reading tender {a.get('id', '')}"
    if name == "search_documents":
        return f"البحث في الوثائق: {a.get('text', '')}" if ar else f"Searching the documents for “{a.get('text', '')}”"
    if name == "lookup_company":
        return f"البحث في سجل الشركات: {a.get('name_or_id', '')}" if ar else f"Looking up {a.get('name_or_id', '')} in the company register"
    if name == "linked_company_groups":
        return "مطابقة الشركات التي تشترك في بيانات السجل" if ar else "Matching companies that share registry details"
    if name == "find_projects":
        return "قراءة المشاريع ونسب الإنجاز المقاسة" if ar else "Reading projects and measured progress"
    if name == "spending_scenario":
        return "تشغيل محاكاة الصرف" if ar else "Running the spending what-if"
    if name == "price_cap_scenario":
        return "تشغيل محاكاة الأسعار" if ar else "Running the price what-if"
    if name == "national_figures":
        return "قراءة الأرقام الوطنية" if ar else "Reading the national figures"
    return "إعداد الأرقام والرسم" if ar else "Preparing the figures and chart"


def execute(name: str, args: dict, turn: Turn) -> tuple[dict, str, bool]:
    """Runs one tool. Returns what the model reads, a short result for the interface, and whether it failed."""
    spec = next((t for t in TOOLS if t["name"] == name), None)
    if not spec:
        return {"error": f"unknown tool {name}"}, "unknown tool", True
    if not isinstance(args, dict) or (bad := check(spec["input_schema"], args)):
        return {"error": f"invalid input: {bad if isinstance(args, dict) else 'not an object'}"}, "invalid input", True
    try:
        out, note = RUN[name](args, turn)
        return out, note, False
    except Exception as e:  # the model reads the error and tries another way
        return {"error": f"{type(e).__name__}: {str(e)[:300]}"}, str(e)[:80], True
