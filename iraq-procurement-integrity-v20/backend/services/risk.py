"""
The checks that decide whether a tender deserves a second look.

Thirteen of the 24 indicators are rules over the raw procurement rows (bids, dates, prices, the company register).
The other eleven arrive as signals from upstream readers and matchers (the document reader, the registry matcher,
payment claims) and are taken as they come. A flag is a reason to look, never a finding.
"""
from __future__ import annotations

import sqlite3

# thresholds, in one place so the API can show them
PRICE_ABOVE = 113  # price index against similar contracts (100 = their median)
MIN_SIMILAR = 5  # fewer similar contracts than this is too few to judge a price
LOWBALL = 0.80  # winning bid below this share of the ministry's estimate
SHORT_WINDOW = 14  # days to bid
MARKET = 5  # registered suppliers that make a single bid unusual
DIRECT_MIN = 1.0  # IQD bn: direct awards above this need a recorded justification
AMEND_PCT = 15
EXTEND_DAYS = 90
ADVANCE_PCT = 20
NEW_COMPANY_DAYS = 365
COVER_BAND = 0.06  # losing bids all within this of the lowest

COMPETITIVE = "('Open tender','Limited invitation')"
DIRECT = "('Direct invitation','Single source')"

RULES: dict[str, str] = {
    "single": f"SELECT id FROM tenders WHERE bids = 1 AND market_suppliers >= {MARKET}",
    "price": f"SELECT id FROM tenders WHERE price_index > {PRICE_ABOVE} AND similar_n >= {MIN_SIMILAR}",
    "lowball": f"SELECT id FROM tenders WHERE award_bn < estimate_bn * {LOWBALL}",
    "window": f"SELECT id FROM tenders WHERE method IN {COMPETITIVE} AND days_open < {SHORT_WINDOW}",
    "direct": f"SELECT id FROM tenders WHERE method IN {DIRECT} AND value_bn >= {DIRECT_MIN}",
    "amend": f"SELECT id FROM tenders WHERE amendments_pct > {AMEND_PCT}",
    "extend": f"SELECT id FROM tenders WHERE extension_days > {EXTEND_DAYS}",
    "prepay": f"SELECT id FROM tenders WHERE advance_pct > {ADVANCE_PCT}",
    "newco": f"""SELECT t.id AS id FROM tenders t JOIN suppliers s ON s.id = t.lead_supplier
                 WHERE julianday(t.published) - julianday(s.registered) BETWEEN 0 AND {NEW_COMPANY_DAYS}""",
    # the two lowest bidders share a director, owner, phone, address or bank account
    "linked": """SELECT a.tender_id AS id FROM bids a JOIN bids b ON b.tender_id = a.tender_id AND b.rank = 2
                 WHERE a.rank = 1 AND EXISTS (SELECT 1 FROM supplier_keys ka JOIN supplier_keys kb ON kb.supplier_id = b.supplier_id AND kb.key = ka.key
                                              WHERE ka.supplier_id = a.supplier_id)""",
    "cover": f"""SELECT w.tender_id AS id FROM bids w JOIN bids l ON l.tender_id = w.tender_id AND l.status = 'bid'
                 WHERE w.rank = 1 GROUP BY w.tender_id HAVING COUNT(*) >= 2 AND MAX(l.amount_bn) <= MAX(w.amount_bn) * {1 + COVER_BAND}""",
    "late": "SELECT tender_id AS id FROM bids WHERE rank = 1 AND received_late = 1",
    "withdraw": "SELECT DISTINCT tender_id AS id FROM bids WHERE status = 'withdrawn'",
}

# what each rule means, for the API and the assistant
RULE_TEXT: dict[str, tuple[str, str]] = {
    "single": (f"one bid, where {MARKET} or more suppliers are registered for the purchase", f"عطاء واحد مع وجود {MARKET} مجهّزين مسجّلين أو أكثر لهذا الشراء"),
    "price": (f"price more than {PRICE_ABOVE - 100}% above the median of at least {MIN_SIMILAR} similar contracts", f"السعر أعلى بأكثر من {PRICE_ABOVE - 100}% من وسيط {MIN_SIMILAR} عقود مماثلة على الأقل"),
    "lowball": (f"winning bid below {int(LOWBALL * 100)}% of the ministry’s estimate", f"العطاء الفائز أقل من {int(LOWBALL * 100)}% من الكلفة التخمينية"),
    "window": (f"fewer than {SHORT_WINDOW} days to bid on a competitive tender", f"أقل من {SHORT_WINDOW} يوماً للتقديم في مناقصة تنافسية"),
    "direct": (f"direct award of IQD {DIRECT_MIN:g} bn or more", f"إحالة مباشرة بقيمة {DIRECT_MIN:g} مليار دينار فأكثر"),
    "amend": (f"contract value up more than {AMEND_PCT}% after signing", f"ارتفاع قيمة العقد بأكثر من {AMEND_PCT}% بعد التوقيع"),
    "extend": (f"completion extended by more than {EXTEND_DAYS} days", f"تمديد مدة الإنجاز بأكثر من {EXTEND_DAYS} يوماً"),
    "prepay": (f"advance payment above {ADVANCE_PCT}%", f"سلفة مقدّمة تتجاوز {ADVANCE_PCT}%"),
    "newco": ("leading company registered less than a year before the notice", "الشركة المتقدّمة مسجّلة قبل الإعلان بأقل من سنة"),
    "linked": ("the two lowest bidders share a director, owner, phone, address or account", "صاحبا أوطأ عطاءين يشتركان في مدير أو مالك أو هاتف أو عنوان أو حساب"),
    "cover": (f"every losing bid within {int(COVER_BAND * 100)}% of the lowest", f"كل العطاءات الخاسرة ضمن {int(COVER_BAND * 100)}% من أوطأ عطاء"),
    "late": ("the winning bid was logged after the closing time", "سُجّل العطاء الفائز بعد وقت الغلق"),
    "withdraw": ("a lower bidder withdrew", "انسحب صاحب عطاء أوطأ"),
}


def evaluate(con: sqlite3.Connection) -> set[tuple[str, str]]:
    """Runs every check over the database and returns (tender id, indicator id) for each one that fires."""
    found: set[tuple[str, str]] = set()
    for flag, sql in RULES.items():
        found.update((row[0], flag) for row in con.execute(sql))
    found.update((tid, kind) for tid, kind in con.execute("SELECT DISTINCT tender_id, kind FROM signals"))
    return found


def check_one(con: sqlite3.Connection, tender_id: str) -> list[str]:
    """The indicators that fire on one tender, re-computed from its raw rows now."""
    out = []
    for flag, sql in RULES.items():
        if con.execute(f"SELECT 1 FROM ({sql}) WHERE id = ?", (tender_id,)).fetchone():
            out.append(flag)
    out += [r[0] for r in con.execute("SELECT DISTINCT kind FROM signals WHERE tender_id = ?", (tender_id,))]
    return out
