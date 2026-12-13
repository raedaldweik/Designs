"""The national figures every page opens with, and the projects and company register behind them. All computed from rows."""
from __future__ import annotations

import json
from collections import Counter, defaultdict
from contextlib import closing
from functools import lru_cache

from . import risk
from .store import CLOCK, connect, one, q


def L(lang: str, en: str, ar: str) -> str:
    return ar if lang == "ar" else en


@lru_cache(maxsize=4)
def bootstrap(lang: str = "en") -> dict:
    """What the front end overlays on its own figures at start, so every number on screen is one the database gave."""
    tot = one("SELECT COUNT(*) tenders, SUM(flagged) flagged, SUM(value_bn) value, SUM(CASE WHEN flagged THEN value_bn END) flaggedValue, 1.0 * SUM(bids) / COUNT(*) avgBidders, 100.0 * SUM(bids = 1) / COUNT(*) singleBid FROM tenders")
    ministries = q(
        """SELECT ministry id, COUNT(*) tenders, SUM(flagged) flagged, ROUND(SUM(value_bn)) value, ROUND(SUM(CASE WHEN flagged THEN value_bn END)) flaggedValue,
                  ROUND(1.0 * SUM(bids) / COUNT(*), 1) avgBidders, ROUND(100.0 * SUM(bids = 1) / COUNT(*)) singleBid FROM tenders GROUP BY ministry"""
    )
    stage = {r["stage"]: {"n": r["n"], "value": round(r["v"])} for r in q("SELECT stage, COUNT(*) n, SUM(value_bn) v FROM tenders WHERE flagged GROUP BY stage")}
    high = {r["stage"]: {"n": r["n"], "value": round(r["v"])} for r in q("SELECT stage, COUNT(*) n, SUM(value_bn) v FROM tenders WHERE flagged AND score >= 70 GROUP BY stage")}
    indicators = {r["flag"]: r["n"] for r in q("SELECT flag, COUNT(*) n FROM tender_flags GROUP BY flag")}
    reasons = {r["id"]: r[f"plain_{lang}"] for r in q("SELECT id, plain_en, plain_ar FROM indicators")}
    govs = q("SELECT governorate id, ROUND(SUM(value_bn)) value, SUM(flagged) flagged, ROUND(SUM(CASE WHEN flagged THEN value_bn END)) flaggedValue FROM tenders GROUP BY governorate")
    pr = one(
        """SELECT COUNT(*) active, SUM(status = 'delayed') delayed, SUM(status = 'stalled') stalled, SUM(status = 'onTrack') onTrack, SUM(paid_ahead) paidAhead,
                  ROUND(SUM(CASE WHEN paid_ahead THEN (paid_pct - built_pct) * value_bn END)) paidAheadValue, SUM(imaged) imaged, SUM(due_year = 2027) due2027, SUM(forecast_late) late2027 FROM projects"""
    )
    budget = q(
        """SELECT m.id, m.allocated_bn allocated, m.committed_bn committed, m.paid_bn paid, COUNT(p.id) projects, SUM(p.status = 'delayed') delayed, SUM(p.status = 'stalled') stalled, SUM(p.paid_ahead) paidAhead
           FROM ministries m LEFT JOIN projects p ON p.ministry = m.id GROUP BY m.id"""
    )
    spend = one("SELECT SUM(allocated_bn) allocated, SUM(committed_bn) committed, SUM(paid_bn) paid FROM ministries")
    sav = {r["kind"]: round(r["v"]) for r in q("SELECT kind, SUM(amount_bn) v FROM savings GROUP BY kind")}
    docs = one("SELECT COUNT(*) n, SUM(pages) pages FROM documents")
    return {
        "clock": CLOCK,
        "totals": {**{k: tot[k] for k in ("tenders", "flagged")}, "value": round(tot["value"]), "flaggedValue": round(tot["flaggedValue"]), "avgBidders": tot["avgBidders"], "singleBid": tot["singleBid"], "protectedValue": sum(sav.values())},
        "ministries": ministries, "stageSplit": stage, "stageSplitHigh": high, "indicators": indicators, "reasons": reasons, "governorates": govs,
        "projects": pr, "budget": budget, "spend": spend,
        "savings": {"total": sum(sav.values()), "prices": sav.get("repriced", 0), "payments": sav.get("payment_held", 0), "duplicates": sav.get("duplicate_blocked", 0)},
        "documents": {"count": docs["n"], "pages": docs["pages"]},
        "suppliers": {"companies": one("SELECT COUNT(*) n FROM suppliers")["n"], "groups": len(groups())},
        "thresholds": {"priceAbove": risk.PRICE_ABOVE, "shortWindow": risk.SHORT_WINDOW, "directMin": risk.DIRECT_MIN},
    }


# ───────────────────────── projects ─────────────────────────

P_SORT = {"gap": "(p.paid_pct - p.built_pct) * p.value_bn", "value": "p.value_bn", "built": "p.built_pct", "paid": "p.paid_pct"}


def project_row(p: dict, lang: str) -> dict:
    return {
        "id": p["id"], "title": p[f"title_{lang}"], "ministry": p["ministry"], "governorate": p["governorate"], "place": p[f"place_{lang}"], "kind": p["kind"],
        "contractor": p[f"contractor_{lang}"], "contractId": p["contract_id"], "value": round(p["value_bn"], 2), "elapsed": p["elapsed"], "paid": round(p["paid_pct"], 3),
        "certified": p["certified_pct"], "built": p["built_pct"], "status": p["status"], "paidAhead": bool(p["paid_ahead"]), "gap": round((p["paid_pct"] - p["built_pct"]) * p["value_bn"], 2),
        "monthsIdle": p["months_idle"], "imaged": bool(p["imaged"]), "dueYear": p["due_year"], "forecastLate": bool(p["forecast_late"]), "curated": bool(p["curated"]),
    }


def projects(lang: str = "en", status: str | None = None, ministry: str | None = None, governorate: str | None = None, text: str | None = None, sort: str = "gap", offset: int = 0, limit: int = 50) -> dict:
    cond, args = ["1 = 1"], []
    if status == "paidAhead":
        cond.append("p.paid_ahead = 1")
    elif status in ("onTrack", "delayed", "stalled"):
        cond.append("p.status = ?")
        args.append(status)
    if ministry:
        cond.append("p.ministry = ?")
        args.append(ministry)
    if governorate:
        cond.append("p.governorate = ?")
        args.append(governorate)
    if text and text.strip():
        cond.append("(p.title_en LIKE ? OR p.title_ar LIKE ? OR p.id LIKE ? OR p.contractor_en LIKE ? OR p.contractor_ar LIKE ?)")
        args += [f"%{text.strip()}%"] * 5
    base = f"FROM projects p WHERE {' AND '.join(cond)}"
    tot = one(f"SELECT COUNT(*) n, COALESCE(SUM(p.value_bn), 0) v, COALESCE(SUM((p.paid_pct - p.built_pct) * p.value_bn), 0) gap {base}", args)
    rows = q(f"SELECT p.* {base} ORDER BY {P_SORT.get(sort, P_SORT['gap'])} DESC, p.id LIMIT ? OFFSET ?", [*args, limit, offset])
    return {"total": tot["n"], "value": round(tot["v"], 1), "gap": round(tot["gap"], 1), "rows": [project_row(p, lang) for p in rows]}


def project(project_id: str, lang: str = "en") -> dict | None:
    p = one("SELECT * FROM projects WHERE id = ?", (project_id.upper(),))
    return project_row(p, lang) if p else None


# ───────────────────────── companies and the groups among them ─────────────────────────

KIND_LABEL = {
    "director": ("Same director or signatory", "المدير أو المخوَّل بالتوقيع نفسه"), "owner": ("Same owner", "المالك نفسه"), "address": ("Same address", "العنوان نفسه"),
    "phone": ("Same phone", "الهاتف نفسه"), "account": ("Same bank account", "الحساب المصرفي نفسه"),
}


def supplier_search(text: str, lang: str = "en", limit: int = 20) -> list[dict]:
    like = f"%{text.strip()}%"
    rows = q(
        """SELECT s.*, (SELECT COUNT(*) FROM bids b WHERE b.supplier_id = s.id) bids, (SELECT COUNT(*) FROM bids b WHERE b.supplier_id = s.id AND b.status = 'won') wins
           FROM suppliers s WHERE s.name_en LIKE ? OR s.name_ar LIKE ? OR s.id = ? ORDER BY s.ring IS NULL, bids DESC LIMIT ?""",
        (like, like, text.strip().upper(), limit),
    )
    return [{"id": s["id"], "name": s[f"name_{lang}"], "city": s[f"city_{lang}"], "sector": s["sector"], "registered": s["registered"], "bids": s["bids"], "wins": s["wins"], "group": s["ring"]} for s in rows]


def supplier(supplier_id: str, lang: str = "en") -> dict | None:
    """One company: its registry record, the companies that share a registry detail with it, and where it has bid."""
    s = one("SELECT * FROM suppliers WHERE id = ?", (supplier_id.upper(),))
    if not s:
        return None
    shared = q(
        """SELECT k.kind, k.label_en, k.label_ar, o.id, o.name_en, o.name_ar FROM supplier_keys k JOIN supplier_keys k2 ON k2.key = k.key AND k2.supplier_id <> k.supplier_id
           JOIN suppliers o ON o.id = k2.supplier_id WHERE k.supplier_id = ?""",
        (s["id"],),
    )
    bids = q(
        """SELECT t.id, t.title_en, t.title_ar, t.stage, t.score, t.value_bn, b.amount_bn, b.rank, b.status FROM bids b JOIN tenders t ON t.id = b.tender_id
           WHERE b.supplier_id = ? ORDER BY t.published DESC LIMIT 40""",
        (s["id"],),
    )
    return {
        "id": s["id"], "name": s[f"name_{lang}"], "city": s[f"city_{lang}"], "sector": s["sector"], "registered": s["registered"], "group": s["ring"],
        "shares": [{"what": KIND_LABEL[x["kind"]][lang == "ar"], "detail": x[f"label_{lang}"], "withId": x["id"], "with": x[f"name_{lang}"]} for x in shared],
        "bids": [{"tender": b["id"], "title": b[f"title_{lang}"], "stage": b["stage"], "score": b["score"], "amount": round(b["amount_bn"], 2), "rank": b["rank"], "status": b["status"]} for b in bids],
        "won": round(sum(b["amount_bn"] for b in bids if b["status"] == "won"), 1),
    }


@lru_cache(maxsize=1)
def groups() -> tuple[dict, ...]:
    """
    Groups of three or more companies tied together: by a shared director, owner, phone, address or bank account in
    the register, or by bidding against each other on three or more tenders. Found by walking the links.
    """
    parent: dict[str, str] = {}

    def find(x: str) -> str:
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    why: dict[tuple[str, str], set[str]] = defaultdict(set)
    with closing(connect()) as con:
        for r in con.execute("SELECT a.supplier_id x, b.supplier_id y, a.kind FROM supplier_keys a JOIN supplier_keys b ON b.key = a.key AND a.supplier_id < b.supplier_id"):
            parent[find(r["x"])] = find(r["y"])
            why[(r["x"], r["y"])].add(r["kind"])
        together: Counter = Counter()
        for r in con.execute("SELECT a.supplier_id x, b.supplier_id y, COUNT(*) n FROM bids a JOIN bids b ON b.tender_id = a.tender_id AND a.supplier_id < b.supplier_id GROUP BY 1, 2"):
            together[(r["x"], r["y"])] += r["n"]
        for r in con.execute("SELECT bidders FROM award_history"):
            firms = sorted(json.loads(r["bidders"]))
            for i, x in enumerate(firms):
                for y in firms[i + 1:]:
                    together[(x, y)] += 1
        for (x, y), n in together.items():
            if n >= 3:
                parent[find(x)] = find(y)
                why[(x, y)].add("bids")
        members: dict[str, list[str]] = defaultdict(list)
        for x in list(parent):
            members[find(x)].append(x)
        out = []
        for firms in members.values():
            if len(firms) < 3:
                continue
            marks = ",".join("?" * len(firms))
            names = {r["id"]: dict(r) for r in con.execute(f"SELECT id, name_en, name_ar, city_en, city_ar, ring, sector FROM suppliers WHERE id IN ({marks})", firms)}
            t = con.execute(
                f"""SELECT COUNT(DISTINCT t.id) tenders, COALESCE(SUM(CASE WHEN b.status = 'won' THEN b.amount_bn END), 0) won,
                           COALESCE(SUM(CASE WHEN b.status IN ('recommended', 'lowest') AND b.rank = 1 THEN b.amount_bn END), 0) pending
                    FROM bids b JOIN tenders t ON t.id = b.tender_id WHERE b.supplier_id IN ({marks})""",
                firms,
            ).fetchone()
            hist = con.execute(f"SELECT COUNT(*) n, COALESCE(SUM(value_bn), 0) v FROM award_history WHERE winner_id IN ({marks})", firms).fetchone()
            links = sorted({k for (x, y), kinds in why.items() if x in names and y in names for k in kinds})
            out.append({
                "ring": next((n["ring"] for n in names.values() if n["ring"]), None), "sector": next(iter(names.values()))["sector"], "firms": sorted(names.values(), key=lambda n: n["id"]),
                "links": links, "tenders": t["tenders"] + hist["n"], "awarded": round(t["won"] + hist["v"], 1), "pending": round(t["pending"], 1),
            })
    out.sort(key=lambda g: -(g["awarded"] + g["pending"]))
    return tuple(out)


def groups_view(lang: str = "en") -> list[dict]:
    label = {**{k: v[lang == "ar"] for k, v in KIND_LABEL.items()}, "bids": L(lang, "Bid against each other three times or more", "تنافسوا فيما بينهم ثلاث مرات أو أكثر")}
    return [
        {
            "id": g["ring"] or f"group-{i + 1}", "curated": bool(g["ring"]), "sector": g["sector"], "companies": [{"id": f["id"], "name": f[f"name_{lang}"], "city": f[f"city_{lang}"]} for f in g["firms"]],
            "links": [label[k] for k in g["links"]], "tenders": g["tenders"], "awarded": g["awarded"], "pending": g["pending"],
        }
        for i, g in enumerate(groups())
    ]


# ───────────────────────── documents ─────────────────────────

def search_documents(text: str, tender_id: str | None = None, limit: int = 8) -> list[dict]:
    """Full-text search over what the tender papers say, in Arabic or English."""
    words = [w for w in "".join(c if c.isalnum() else " " for c in text).split() if len(w) > 1][:8]
    if not words:
        return []
    match = " OR ".join(f'"{w}"' for w in words)
    cond, args = "passages_fts MATCH ?", [match]
    if tender_id:
        cond += " AND f.tender_id = ?"
        args.append(tender_id)
    rows = q(
        f"""SELECT f.text, f.tender_id, f.page, f.lang, d.title_en, d.title_ar, d.pages FROM passages_fts f JOIN documents d ON d.id = f.doc_id
            WHERE {cond} ORDER BY bm25(passages_fts) LIMIT ?""",
        [*args, limit],
    )
    return [{"tender": r["tender_id"], "document": r["title_ar"] if r["lang"] == "ar" else r["title_en"], "page": r["page"], "lang": r["lang"], "text": r["text"]} for r in rows]
