"""
The spending what-if: how four decisions move the share of the 2026 investment budget paid by 31 December, and the
cash the first half of 2027 then needs. The same arithmetic the Spending page runs as its sliders move.
"""
from __future__ import annotations

from .store import one, q

CERTS_WAITING = 940.0  # IQD bn of certificates signed and waiting more than 30 days for payment
MOVE_MAX = 20
COEF = {"certsCash": 0.9, "holdDec": 290.0, "holdH1": 380.0, "stalledCash": 0.3, "stalledProtect": 0.35, "moveAbsorb": 0.4, "moveCash": 0.7}
SPREAD = {"certs": [0.45, 0.3, 0.15, 0.1, 0, 0], "hold": [1 / 6] * 6, "stalled": [1 / 6] * 6, "move": [0.4, 0.3, 0.2, 0.1, 0, 0]}
PRESETS = {
    "pay": {"certs": 100, "hold": False, "stalled": 0, "move": 10},
    "verify": {"certs": 0, "hold": True, "stalled": 100, "move": 0},
    "all": {"certs": 100, "hold": True, "stalled": 100, "move": 20},
}


def _budget() -> list[dict]:
    return q(
        """SELECT m.id, m.name_en, m.name_ar, m.allocated_bn allocated, m.committed_bn committed, m.paid_bn paid, m.forecast_low lo, m.forecast_likely likely, m.forecast_high hi,
                  COUNT(p.id) projects, SUM(p.status = 'delayed') delayed, SUM(p.status = 'stalled') stalled, SUM(p.paid_ahead) paidAhead
           FROM ministries m LEFT JOIN projects p ON p.ministry = m.id GROUP BY m.id"""
    )


def baseline(ministry: str | None = None) -> dict:
    """Where the year stands, and the forecast to 31 December with its range, for the country or one ministry."""
    budget = _budget()
    cash = q("SELECT * FROM cash_2027 ORDER BY idx")
    total = {k: sum(b[k] for b in budget) for k in ("allocated", "committed", "paid", "projects", "delayed", "stalled", "paidAhead")}
    if ministry:
        b = next((x for x in budget if x["id"] == ministry), None)
        if not b:
            raise ValueError(f"unknown ministry {ministry}")
        committed_all = total["committed"]
        on_track = lambda x: 1 - (x["delayed"] + x["stalled"]) / x["projects"]
        norm = sum(x["committed"] / committed_all * on_track(x) for x in budget)
        share, adj = b["committed"] / committed_all, on_track(b) / norm
        return {
            "id": b["id"], **{k: b[k] for k in ("allocated", "committed", "paid", "projects", "delayed", "stalled", "paidAhead")}, "paidShare": b["paid"] / b["allocated"],
            "yearEnd": [b["lo"], b["likely"], b["hi"]], "cashLikely": [round(c["likely_bn"] * share * adj) for c in cash],
            "k": (b["committed"] - b["paid"]) / sum(x["committed"] - x["paid"] for x in budget), "h": b["paidAhead"] / total["paidAhead"], "moveBase": 0.0,
        }
    lo = sum(b["lo"] * b["allocated"] for b in budget) / total["allocated"]
    likely = sum(b["likely"] * b["allocated"] for b in budget) / total["allocated"]
    hi = sum(b["hi"] * b["allocated"] for b in budget) / total["allocated"]
    slow = sorted(budget, key=lambda b: b["likely"])[:4]
    return {
        "id": None, **total, "paidShare": total["paid"] / total["allocated"], "yearEnd": [lo, likely, hi], "cashLikely": [round(c["likely_bn"]) for c in cash],
        "k": 1.0, "h": 1.0, "moveBase": sum(b["allocated"] for b in slow), "slow": [b["id"] for b in slow], "fast": [b["id"] for b in sorted(budget, key=lambda b: -b["likely"])[:4]],
    }


def spending(certs: float = 0, hold: bool = False, stalled: float = 0, move: float = 0, ministry: str | None = None) -> dict:
    """
    certs: share of the waiting certificates paid now, 0-100. hold: hold payments that run ahead of the works until
    they are verified. stalled: share of stalled projects re-tendered or closed, 0-100. move: share of the four
    slowest ministries' allocation moved to the four fastest, 0-20 (national only).
    """
    s = baseline(ministry)
    certs, stalled, move = max(0, min(100, certs)), max(0, min(100, stalled)), max(0, min(MOVE_MAX, move))
    paid_certs = CERTS_WAITING * s["k"] * certs / 100
    closed = round(s["stalled"] * stalled / 100)
    moved = s["moveBase"] * move / 100
    eff = {
        "certs": {"exec": paid_certs, "cash": -paid_certs * COEF["certsCash"], "protect": 0.0},
        "hold": {"exec": -COEF["holdDec"] * s["h"], "cash": -COEF["holdH1"] * s["h"], "protect": (COEF["holdDec"] + COEF["holdH1"]) * s["h"]} if hold else {"exec": 0.0, "cash": 0.0, "protect": 0.0},
        "stalled": {"exec": 0.0, "cash": -closed * COEF["stalledCash"], "protect": closed * COEF["stalledProtect"]},
        "move": {"exec": moved * COEF["moveAbsorb"], "cash": -moved * COEF["moveAbsorb"] * COEF["moveCash"], "protect": 0.0},
    }
    execd = sum(e["exec"] for e in eff.values())
    shift = execd / s["allocated"]
    cap = lambda v: min(1.0, max(s["paidShare"], v))
    delta = [sum(eff[l]["cash"] * SPREAD[l][i] for l in eff) for i in range(6)]
    cash = [max(0, round(v + delta[i])) for i, v in enumerate(s["cashLikely"])]
    year_end = [cap(v + shift) for v in s["yearEnd"]]
    return {
        "scope": ministry or "all ministries",
        "levers": {"certs": certs, "hold": hold, "stalled": stalled, "move": move},
        "baseline": {"paid_share_today": round(s["paidShare"], 4), "year_end_share_low_likely_high": [round(v, 4) for v in s["yearEnd"]], "cash_h1_2027_bn": sum(s["cashLikely"]), "allocated_bn": s["allocated"]},
        "year_end_share_low_likely_high": [round(v, 4) for v in year_end],
        "year_end_change_points": round((year_end[1] - s["yearEnd"][1]) * 100, 2),
        "paid_by_31_dec_bn": round(s["yearEnd"][1] * s["allocated"] + execd, 1),
        "paid_change_bn": round(execd, 1),
        "unspent_at_year_end_bn": round((1 - year_end[1]) * s["allocated"], 1),
        "cash_h1_2027_bn": sum(cash), "cash_change_bn": sum(cash) - sum(s["cashLikely"]), "cash_by_month_bn": cash,
        "protected_bn": round(sum(e["protect"] for e in eff.values()), 1),
        "effects_bn": {k: {a: round(b, 1) for a, b in e.items()} for k, e in eff.items()},
    }


def price_cap(allow_pct: float, filters: dict | None = None) -> dict:
    """What would be saved if unsigned flagged tenders were held to similar contracts plus an allowance."""
    from . import tenders

    cond, args = tenders.where(filters or {})
    rows = q(f"SELECT t.value_bn v, t.similar_bn s FROM tenders t JOIN ministries m ON m.id = t.ministry WHERE {cond} AND t.stage <> 'signed' AND t.price_index > 100", args)
    now = sum(r["v"] for r in rows)
    capped = sum(min(r["v"], r["s"] * (1 + allow_pct / 100)) for r in rows)
    return {"tenders_not_yet_signed": len(rows), "allow_above_similar_pct": allow_pct, "at_bid_prices_bn": round(now, 1), "capped_bn": round(capped, 1), "saved_bn": round(now - capped, 1)}
