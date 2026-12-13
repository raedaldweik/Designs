"""Tenders: the filtered list with its totals and price-cap what-if, and everything the pop-up shows for one tender."""
from __future__ import annotations

import datetime as dt
from contextlib import closing

from . import risk
from .store import TODAY, connect, one, q

METHOD_AR = {"Open tender": "مناقصة عامة", "Limited invitation": "مناقصة محدودة", "Direct invitation": "دعوة مباشرة", "Single source": "العطاء الواحد", "Direct purchase orders": "أوامر شراء مباشرة"}
MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTHS_AR = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"]
PERIOD = {"2026": "2026-01-01", "q4": "2026-10-01", "30d": "2026-11-09"}
SORT = {"score": "t.score", "value": "t.value_bn", "price": "t.price_index", "bids": "t.bids", "published": "t.published"}
ALLOW_STEPS = list(range(0, 45, 5))


def L(lang: str, en: str, ar: str) -> str:
    return ar if lang == "ar" else en


def iqd(lang: str, bn: float) -> str:
    """IQD 3.92 tn · IQD 64.2 bn · IQD 480 m, as the screens write money."""
    if bn >= 1000:
        v, unit = f"{bn / 1000:.2f}", L(lang, "tn", "ترليون")
    elif bn >= 100:
        v, unit = f"{bn:.0f}", L(lang, "bn", "مليار")
    elif bn >= 1:
        v, unit = f"{bn:.1f}", L(lang, "bn", "مليار")
    else:
        v, unit = f"{bn * 1000:.0f}", L(lang, "m", "مليون")
    return f"{v} {unit} د.ع" if lang == "ar" else f"IQD {v} {unit}"


def day_month(lang: str, iso: str) -> str:
    d = dt.date.fromisoformat(iso)
    m = (MONTHS_AR if lang == "ar" else MONTHS_EN)[d.month - 1]
    return f"{d.day} {m}" + ("" if d.year == 2026 else f" {d.year}")


def workday(d: dt.date) -> dt.date:
    return d + dt.timedelta(days=2) if d.weekday() == 4 else d + dt.timedelta(days=1) if d.weekday() == 5 else d


def where(f: dict) -> tuple[str, list]:
    """The SQL condition for the filter bar's choices."""
    cond, args = ["t.flagged = 1"], []
    if f.get("period") in PERIOD:
        cond.append("t.published >= ?")
        args.append(PERIOD[f["period"]])
    if f.get("ministry") and f["ministry"] != "all":
        cond.append("t.ministry = ?")
        args.append(f["ministry"])
    if f.get("reason") and f["reason"] != "all":
        cond.append("EXISTS (SELECT 1 FROM tender_flags x WHERE x.tender_id = t.id AND x.flag = ?)")
        args.append(f["reason"])
    risk_band = {"high": "t.score >= 80", "mid": "t.score >= 60 AND t.score < 80", "low": "t.score < 60"}.get(f.get("risk") or "")
    if risk_band:
        cond.append(risk_band)
    if f.get("status") in ("open", "award", "signed"):
        cond.append("t.stage = ?")
        args.append(f["status"])
    size = {"big": "t.value_bn >= 50", "mid": "t.value_bn >= 10 AND t.value_bn < 50", "small": "t.value_bn < 10"}.get(f.get("size") or "")
    if size:
        cond.append(size)
    if f.get("governorate"):
        cond.append("t.governorate = ?")
        args.append(f["governorate"])
    needle = (f.get("q") or "").strip()
    if needle:
        cond.append("(t.title_en LIKE ? OR t.title_ar LIKE ? OR t.id LIKE ? OR t.place_en LIKE ? OR t.place_ar LIKE ? OR m.name_en LIKE ? OR m.name_ar LIKE ?)")
        args += [f"%{needle}%"] * 7
    return " AND ".join(cond), args


def row_of(t: dict, flags: list[str], lang: str) -> dict:
    return {
        "id": t["id"], "title": t[f"title_{lang}"], "ministry": t["ministry"], "place": t[f"place_{lang}"], "value": round(t["value_bn"], 2), "score": t["score"],
        "flags": flags, "price": t["price_index"], "bids": t["bids"], "group": t["stage"], "published": t["published"], "curated": bool(t["curated"]),
    }


def flags_for(con, ids: list[str]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {i: [] for i in ids}
    if ids:
        marks = ",".join("?" * len(ids))
        for r in con.execute(f"SELECT tender_id, flag FROM tender_flags WHERE tender_id IN ({marks}) ORDER BY points DESC, rowid", ids):
            out[r["tender_id"]].append(r["flag"])
    return out


def search(f: dict, lang: str = "en", sort: str = "score", direction: str = "desc", offset: int = 0, limit: int = 60) -> dict:
    cond, args = where(f)
    base = f"FROM tenders t JOIN ministries m ON m.id = t.ministry WHERE {cond}"
    order = f"{SORT.get(sort, 't.score')} {'ASC' if direction == 'asc' else 'DESC'}, t.score DESC, t.value_bn DESC, t.id"
    with closing(connect()) as con:
        total = con.execute(f"SELECT COUNT(*) n, COALESCE(SUM(t.value_bn), 0) v {base}", args).fetchone()
        page = [dict(r) for r in con.execute(f"SELECT t.* {base} ORDER BY {order} LIMIT ? OFFSET ?", [*args, limit, offset])]
        fl = flags_for(con, [t["id"] for t in page])
        # what if prices were held to similar contracts: over every tender in view that is not yet signed
        cap = {}
        pick = con.execute(f"SELECT t.value_bn v, t.similar_bn s {base} AND t.stage <> 'signed' AND t.price_index > 100", args).fetchall()
        now = sum(r["v"] for r in pick)
        for allow in ALLOW_STEPS:
            capped = sum(min(r["v"], r["s"] * (1 + allow / 100)) for r in pick)
            cap[str(allow)] = {"n": len(pick), "now": round(now, 2), "capped": round(capped, 2), "saved": round(now - capped, 2)}
    return {"total": total["n"], "value": round(total["v"], 2), "offset": offset, "rows": [row_of(t, fl[t["id"]], lang) for t in page], "whatif": cap}


def find_id(text: str) -> str | None:
    """A tender id from what someone typed: the full id, or its short form such as T-1162."""
    text = text.strip().upper()
    hit = one("SELECT id FROM tenders WHERE id = ?", (text,))
    if hit:
        return hit["id"]
    if text.startswith(("T-", "C-", "D-", "P-", "L-", "S-")):
        hit = one("SELECT id FROM tenders WHERE id LIKE ? ORDER BY curated DESC, score DESC LIMIT 1", (f"%-{text}",))
        return hit["id"] if hit else None
    return None


def detail(tender_id: str, lang: str = "en") -> dict | None:
    """One tender, as its pop-up shows it: the reasons with their evidence, the timeline, the papers and the bidders."""
    with closing(connect()) as con:
        t = con.execute("SELECT * FROM tenders WHERE id = ?", (tender_id,)).fetchone()
        if not t:
            return None
        t = dict(t)
        flags = [dict(r) for r in con.execute("SELECT * FROM tender_flags WHERE tender_id = ? ORDER BY points DESC, rowid", (tender_id,))]
        bidders = [dict(r) for r in con.execute(
            "SELECT b.rank, b.status, b.amount_bn, b.received_late, s.id, s.name_en, s.name_ar, s.city_en, s.city_ar, s.registered, s.ring FROM bids b JOIN suppliers s ON s.id = b.supplier_id WHERE b.tender_id = ? ORDER BY b.rank",
            (tender_id,))]
        docs = [dict(r) for r in con.execute("SELECT * FROM documents WHERE tender_id = ? ORDER BY id", (tender_id,))]
        plain = {r["id"]: r for r in map(dict, con.execute("SELECT id, plain_en, plain_ar, name_en, name_ar FROM indicators"))}
        fired = risk.check_one(con, tender_id)
    ids = [f["flag"] for f in flags]
    has = set(ids)
    h = sum((i + 1) * ord(c) for i, c in enumerate(tender_id))
    note = {f["flag"]: f[f"note_{lang}"] for f in flags}
    lead = next((b for b in bidders if b["rank"] == 1), None)

    def flag_on(order: list[str]) -> dict:
        hit = next((i for i in order if i in has), None)
        return {"flag": hit, "flagText": note[hit]} if hit else {}

    direct = t["method"] in ("Direct invitation", "Single source")
    steps = [{"at": day_month(lang, t["published"]), "label": L(lang, "Invitation sent", "توجيه الدعوة") if direct else L(lang, "Notice published", "نشر الإعلان"), **flag_on(["direct", "split"])}]
    closed = dt.date.fromisoformat(t["closed"])
    steps.append({"at": day_month(lang, t["closed"]), "label": L(lang, "Bids closed and opened", "غلق المناقصة وفتح العطاءات"), **flag_on(["window", "late", "single"]), **({"future": True} if closed > TODAY else {})})
    nxt = None
    review = ["cover", "linked", "spec", "rotation", "newco", "withdraw", "coi", "debar", "sanction", "concentration"]
    if t["stage"] == "open":
        due = workday(max(TODAY, closed) + dt.timedelta(days=6 + h % 10))
        if closed <= TODAY:
            steps.append({"at": L(lang, "Today", "اليوم"), "label": L(lang, "Evaluation under way", "التحليل جارٍ"), "now": True, **flag_on(review + ["price"])})
        steps.append({"at": day_month(lang, due.isoformat()), "label": L(lang, "Evaluation report due", "موعد محضر التحليل"), "future": True})
        nxt = L(lang, f"Evaluation report due {day_month(lang, due.isoformat())}", f"محضر التحليل في {day_month(lang, due.isoformat())}")
    else:
        steps.append({"at": day_month(lang, t["awarded"]), "label": L(lang, "Award recommended", "التوصية بالإحالة"), **flag_on(["price", "lowball", "rush"] + review)})
        if t["stage"] == "award":
            due = workday(TODAY + dt.timedelta(days=5 + h % 14))
            steps.append({"at": day_month(lang, due.isoformat()), "label": L(lang, "Signature planned", "موعد التوقيع"), "future": True})
            nxt = L(lang, f"Signature planned {day_month(lang, due.isoformat())}", f"التوقيع في {day_month(lang, due.isoformat())}")
        else:
            steps.append({"at": day_month(lang, t["signed"]), "label": L(lang, "Contract signed", "توقيع العقد"), **flag_on(["prepay"])})
            if has & {"amend", "extend", "dupinv", "acct", "staff"}:
                changed = min(workday(dt.date.fromisoformat(t["signed"]) + dt.timedelta(days=40 + h % 60)), TODAY - dt.timedelta(days=3))
                steps.append({"at": day_month(lang, changed.isoformat()), "label": L(lang, "Contract changed", "تعديل العقد") if has & {"amend", "extend"} else L(lang, "Payment claim checked", "تدقيق مطالبة الصرف"), **flag_on(["amend", "extend", "dupinv", "acct", "staff"])})
    n = t["bids"]
    bids_label = L(lang, "1 bid", "عطاء واحد") if n == 1 else L(lang, f"{n} bids", "عطاءان" if n == 2 else f"{n} عطاءات")
    method = METHOD_AR[t["method"]] if lang == "ar" else t["method"]
    contractor = lead[f"name_{lang}"] if lead and t["stage"] == "signed" else None
    doc_rows = [{"id": d["kind"], "title": d[f"title_{lang}"], "lang": d["lang"], "pages": d["pages"]} for d in docs]
    title_of = {d["id"]: d["title"] for d in doc_rows}
    p = lambda page: L(lang, f"p. {page}", f"ص {page}")
    src = lambda kind, page: f"{title_of.get(kind) or doc_rows[0]['title']} · {p(page)}"
    last = "eval" if "eval" in title_of else "open" if "open" in title_of else doc_rows[0]["id"]
    facts = [
        {"k": L(lang, "What is being bought", "ما الذي يُشترى"), "text": f"{t[f'title_{lang}']} · {t[f'place_{lang}']}", "src": src("spec", 3)},
        {"k": L(lang, "Price", "السعر"), "text": L(lang, f"{iqd(lang, t['value_bn'])}. The ministry’s own estimate was {iqd(lang, t['estimate_bn'])}.", f"{iqd(lang, t['value_bn'])}. وكانت الكلفة التخمينية للوزارة {iqd(lang, t['estimate_bn'])}."), "src": src(last, 2 if t["stage"] == "open" else 4)},
        {"k": L(lang, "Who bid", "من تقدّم"), "text": L(lang, f"{bids_label}. The contract went to {contractor}.", f"{bids_label}. وأُحيل العقد إلى {contractor}.") if contractor else f"{bids_label}. {method}.", "src": src("open" if "open" in title_of else doc_rows[0]["id"], 1)},
    ]
    if flags:
        top = flags[0]
        kind = "spec" if top["flag"] == "spec" else "contract" if top["flag"] in ("amend", "extend", "prepay") and "contract" in title_of else last
        facts.append({"k": L(lang, "What stands out", "ما يلفت النظر"), "text": f"{plain[top['flag']][f'plain_{lang}']}. {top[f'note_{lang}']}.", "src": src(kind, 2 + h % 5)})
    value_label = L(lang, "Contract value", "قيمة العقد") if t["stage"] == "signed" else L(lang, "Recommended bid", "العطاء الموصى به") if t["stage"] == "award" else L(lang, "Lowest bid", "أوطأ عطاء")
    return {
        "row": row_of(t, ids, lang),
        "detail": {
            "method": method, "valueLabel": value_label, "estimate": round(t["estimate_bn"], 2), "bidsLabel": bids_label, "contractor": contractor,
            "drivers": [{"id": f["flag"], "note": f[f"note_{lang}"], "points": f["points"]} for f in flags], "timeline": steps, "next": nxt, "docs": doc_rows, "facts": facts,
        },
        "bidders": [
            {"id": b["id"], "name": b[f"name_{lang}"], "city": b[f"city_{lang}"], "registered": b["registered"], "amount": round(b["amount_bn"], 3), "rank": b["rank"], "status": b["status"], "late": bool(b["received_late"]), "group": b["ring"]}
            for b in bidders
        ],
        "numbers": {
            "value": t["value_bn"], "award": t["award_bn"], "estimate": t["estimate_bn"], "similar": t["similar_bn"], "similarContracts": t["similar_n"], "priceIndex": t["price_index"],
            "daysToBid": t["days_open"], "marketSuppliers": t["market_suppliers"], "amendmentsPct": t["amendments_pct"], "extensionDays": t["extension_days"], "advancePct": t["advance_pct"],
            "base": t["base_points"], "score": t["score"],
        },
        "dates": {"published": t["published"], "closed": t["closed"], "awarded": t["awarded"], "signed": t["signed"]},
        "governorate": t["governorate"],
        "checksNow": fired,
    }
