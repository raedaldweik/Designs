"""
Builds the demonstration database: data/procurement.sqlite.

Everything in it is synthetic. The curated cases the screens tell their story with (data/seed.json, exported from
the front end by `npm run seed`) are placed first; the rest of the country is generated around them so the national
figures add up: 18,420 tenders, 1,204 of them flagged, 63,000 companies, 4,180 projects.

The flags are not written by hand. Raw rows are generated (bids, dates, prices, registry keys), then the rules in
services/risk.py are run over them, and the build fails if the rules do not find exactly what was planted.

    python scripts/generate_data.py
"""
from __future__ import annotations

import datetime as dt
import json
import math
import random
import sqlite3
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

import vocab  # noqa: E402
from services import risk  # noqa: E402

DB = ROOT / "data" / "procurement.sqlite"
SEED = json.loads((ROOT / "data" / "seed.json").read_text(encoding="utf8"))
EN, AR = SEED["en"], SEED["ar"]
R = random.Random(20261209)
TODAY = dt.date(2026, 12, 9)

PLACE_GOV = {
    "Amarah": "IQ.MA", "Baghdad": "IQ.BG", "Baiji": "IQ.SD", "Baqubah": "IQ.DI", "Basra": "IQ.BA", "Basra North": "IQ.BA",
    "Hillah": "IQ.BB", "Karbala": "IQ.KA", "Khor Al-Zubair": "IQ.BA", "Kirkuk": "IQ.TS", "Kut": "IQ.WA", "Mosul": "IQ.NI",
    "Najaf": "IQ.NA", "Nasiriyah": "IQ.DQ", "Ramadi": "IQ.AN", "Samawah": "IQ.MU", "Tikrit": "IQ.SD", "Umm Qasr": "IQ.BA", "Zubair": "IQ.BA",
}
SIGNED_ONLY = {"amend", "extend", "prepay", "dupinv", "acct", "staff"}
CLASH = {
    "single": {"cover", "rotation", "linked", "withdraw"},
    "price": {"lowball"},
    "direct": {"window", "cover", "rotation", "linked", "withdraw", "late", "split"},
    "split": {"window", "direct"},
    "linked": {"newco"},
}
for a, bs in list(CLASH.items()):
    for b in bs:
        CLASH.setdefault(b, set()).add(a)
WEIGHT = {
    "price": (10, 30), "single": (16, 25), "spec": (14, 22), "linked": (16, 26), "cover": (14, 28), "window": (8, 21),
    "newco": (7, 20), "amend": (12, 30), "lowball": (12, 28), "extend": (6, 14), "direct": (16, 30), "prepay": (8, 16),
    "split": (14, 30), "rotation": (18, 32), "coi": (20, 36), "late": (16, 30), "debar": (20, 34), "withdraw": (14, 28),
    "rush": (5, 10), "concentration": (6, 14), "sanction": (20, 34), "dupinv": (10, 20), "acct": (12, 22), "staff": (14, 26),
}
LETTER = {"Open tender": "T", "Limited invitation": "L", "Direct invitation": "D", "Single source": "S", "Direct purchase orders": "P"}


def hid(text: str) -> int:
    """A small number from an id, the same on every run."""
    return sum((i + 1) * ord(c) for i, c in enumerate(text))


def workday(d: dt.date) -> dt.date:
    """Friday and Saturday move to Sunday."""
    if d.weekday() == 4:
        return d + dt.timedelta(days=2)
    if d.weekday() == 5:
        return d + dt.timedelta(days=1)
    return d


def fit(vals: list[float], dims: list[list[str]], targets: list[dict[str, float]], rounds: int = 300) -> list[float]:
    """Scales values until their sums match every margin (iterative proportional fitting)."""
    v = list(vals)
    for _ in range(rounds):
        worst = 0.0
        for labels, target in zip(dims, targets):
            sums: dict[str, float] = defaultdict(float)
            for x, g in zip(v, labels):
                sums[g] += x
            f = {g: (target[g] / s if s > 0 else 1.0) for g, s in sums.items()}
            worst = max(worst, max(abs(x - 1) for x in f.values()))
            v = [x * f[g] for x, g in zip(v, labels)]
        if worst < 1e-10:
            break
    return v


def spread(total: int, weights: dict[str, float]) -> dict[str, int]:
    """Whole numbers in proportion to the weights, adding up to total."""
    s = sum(weights.values())
    raw = {k: total * w / s for k, w in weights.items()}
    out = {k: int(math.floor(x)) for k, x in raw.items()}
    for k in sorted(raw, key=lambda k: raw[k] - out[k], reverse=True)[: total - sum(out.values())]:
        out[k] += 1
    return out


def labels_of(counts: dict[str, int]) -> list[str]:
    out = [k for k, n in counts.items() for _ in range(n)]
    R.shuffle(out)
    return out


# ───────────────────────── reference data ─────────────────────────

MIN = {m["id"]: m for m in EN["ministries"]["MINISTRIES"]}
MIN_AR = {m["id"]: m for m in AR["ministries"]["MINISTRIES"]}
BUD = {b["id"]: b for b in EN["spend"]["BUDGET"]}
GOVS = EN["governorates"]["GOVERNORATES"]
GOV = {g["id"]: g for g in GOVS}
GOV_AR = {g["id"]: g for g in AR["governorates"]["GOVERNORATES"]}
IND = EN["indicators"]["INDICATORS"]
IND_AR = {i["id"]: i for i in AR["indicators"]["INDICATORS"]}
WHY_EN, WHY_AR = EN["plain"]["WHY"], AR["plain"]["WHY"]
ROWS = EN["tenderList"]["ROWS"]
ROWS_AR = {r["id"]: r for r in AR["tenderList"]["ROWS"]}
SAMPLE = {t["id"]: t for t in EN["tenders"]["TENDERS"]}
REC, REC_AR = EN["tenderRecords"]["RECORDS"], AR["tenderRecords"]["RECORDS"]
HERO, HERO_AR, HERO_ID = EN["tenders"]["HERO"], AR["tenders"]["HERO"], EN["tenders"]["HERO_ID"]
NODES = {n["id"]: n for n in EN["network"]["NODES"]}
NODES_AR = {n["id"]: n for n in AR["network"]["NODES"]}
LINKS = EN["network"]["LINKS"]
PRICE_HI = EN["tenders"]["PRICE_RANGE"]["hi"]  # 113


def place_of(gov: str) -> tuple[str, str]:
    return GOV[gov]["capital"], GOV_AR[gov]["name"]


# ───────────────────────── suppliers ─────────────────────────

suppliers: list[dict] = []
keys: list[tuple] = []  # supplier_id, kind, key, label_en, label_ar
by_sector_old: dict[str, list[str]] = defaultdict(list)
by_sector_young: dict[str, list[str]] = defaultdict(list)
sup_by_id: dict[str, dict] = {}
LET_EN, LET_AR = "ABDFGHJKLMNQRSTWYZ", "أبدفغحجكلمنقرستويز"


def initials(n: int) -> tuple[str, str]:
    i = [(n // 7) % 18, (n // 131) % 18, (n // 2731) % 18]
    return " ".join(f"{LET_EN[x]}." for x in i), " ".join(f"{LET_AR[x]}." for x in i)


def add_supplier(name_en: str, name_ar: str, sector: str, gov: str, registered: dt.date, ring: str | None = None, own_keys: bool = True, pool: bool = True) -> str:
    n = len(suppliers) + 1
    sid = f"SUP-{n:06d}"
    city_en, city_ar = place_of(gov)
    s = {"id": sid, "name_en": name_en, "name_ar": name_ar, "sector": sector, "governorate": gov, "city_en": city_en, "city_ar": city_ar, "registered": registered.isoformat(), "ring": ring}
    suppliers.append(s)
    sup_by_id[sid] = s
    if own_keys:
        ie, ia = initials(n * 37 + 11)
        d_en, d_ar = vocab.DISTRICTS[n % len(vocab.DISTRICTS)]
        keys.append((sid, "director", f"P-{n:06d}", ie, ia))
        keys.append((sid, "phone", f"PH-{n:06d}", f"+964 7•• ••• {n * 7919 % 10000:04d}", f"+964 7•• ••• {n * 7919 % 10000:04d}"))
        keys.append((sid, "address", f"AD-{n:06d}", f"{d_en}, {city_en} · Bldg {n % 97 + 1}", f"{d_ar}، {city_ar} · بناية {n % 97 + 1}"))
        keys.append((sid, "account", f"AC-{n:06d}", f"Account •••• {n * 104729 % 10000:04d}", f"حساب •••• {n * 104729 % 10000:04d}"))
    if pool:
        (by_sector_young if registered >= dt.date(2025, 7, 1) else by_sector_old if registered <= dt.date(2023, 12, 31) else defaultdict(list))[sector].append(sid)
    return sid


RING_SECTOR = {"south": "moe", "pump": "mowr", "imaging": "moh", "milling": "motr"}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
SUP_SEED = {s["id"]: s for s in EN["suppliers"]["SUPPLIERS"]}
CITY_GOV = {g["capital"]: g["id"] for g in GOVS} | {g["name"]: g["id"] for g in GOVS} | PLACE_GOV | {"Diwaniyah": "IQ.QA"}


def reg_date(text: str | None) -> dt.date:
    if not text:
        return dt.date(2015, 3, 2)
    parts = text.replace("Registered ", "").split()
    if len(parts) == 2 and parts[0] in MONTHS:
        return dt.date(int(parts[1]), MONTHS.index(parts[0]) + 1, 8)
    return dt.date(int(parts[-1]), 5, 12) if parts[-1].isdigit() else dt.date(2015, 3, 2)


ring_sup: dict[str, str] = {}  # node id -> supplier id
for nid, n in NODES.items():
    if n["kind"] != "company":
        continue
    seed = SUP_SEED.get(nid, {})
    ring = n.get("ring") if n.get("key") or seed.get("ring") else seed.get("ring")
    sector = RING_SECTOR.get(n.get("ring") or "", "moh")
    gov = CITY_GOV.get(seed.get("city", ""), {"south": "IQ.BA", "pump": "IQ.DQ", "imaging": "IQ.BG", "milling": "IQ.BB"}.get(n.get("ring") or "", "IQ.BG"))
    ring_sup[nid] = add_supplier(n["label"], NODES_AR[nid]["label"], sector, gov, reg_date(seed.get("reg") or n.get("sub")), ring=seed.get("ring"), own_keys=False, pool=False)
# the registry keys the curated groups share, as the graph on the Suppliers page draws them
KIND_OF = {"director": "director", "owner": "owner", "address": "address", "phone": "phone", "account": "account"}
for l in LINKS:
    if l["kind"] not in KIND_OF:
        continue
    firm, what = (l["t"], l["s"]) if l["t"] in ring_sup else (l["s"], l["t"])
    if firm in ring_sup and what not in ring_sup:
        keys.append((ring_sup[firm], KIND_OF[l["kind"]], f"RING-{what}", NODES[what]["label"], NODES_AR[what]["label"]))
for nid, sid in ring_sup.items():  # every company still has its own phone, address and account
    have = {k[1] for k in keys if k[0] == sid}
    n = int(sid[4:])
    for kind, lab in (("director", initials(n * 53 + 5)), ("phone", (f"+964 7•• ••• {n * 7919 % 10000:04d}",) * 2), ("address", (f"{sup_by_id[sid]['city_en']} · Bldg {n + 20}", f"{sup_by_id[sid]['city_ar']} · بناية {n + 20}")), ("account", (f"Account •••• {n * 104729 % 10000:04d}", f"حساب •••• {n * 104729 % 10000:04d}"))):
        if kind not in have and not (kind == "director" and "owner" in have):
            keys.append((sid, kind, f"{kind[:2].upper()}-{n:06d}", lab[0], lab[1]))

# named contractors on the curated contracts and projects
named: dict[str, str] = {}
for tid, rec in REC.items():
    if rec.get("contractor"):
        m = next(r for r in ROWS if r["id"] == tid)
        named[rec["contractor"]] = add_supplier(rec["contractor"], REC_AR[tid]["contractor"], m["ministry"], PLACE_GOV.get(m["place"], "IQ.BG"), dt.date(2012 + len(named) % 7, 4, 14), pool=False)
for p, p_ar in zip(EN["spend"]["PROJECTS"], AR["spend"]["PROJECTS"]):
    if p["contractor"] not in named and not any(s["name_en"] == p["contractor"] for s in suppliers):
        named[p["contractor"]] = add_supplier(p["contractor"], p_ar["contractor"], p["ministry"], p["gov"], dt.date(2011 + len(named) % 8, 9, 21), pool=False)

TOTAL_SUPPLIERS = 63_000
sector_n = spread(TOTAL_SUPPLIERS - len(suppliers), {m: MIN[m]["tenders"] for m in MIN})
gov_w = [g["value"] for g in GOVS]
used_names: set[str] = {s["name_en"] for s in suppliers}
YEARS = list(range(2004, 2027))
YEAR_W = [1 + (y - 2004) * 0.35 for y in YEARS]
for sector, n in sector_n.items():
    for _ in range(n):
        a, b, t = R.choice(vocab.NAME_A), R.choice(vocab.NAME_B), R.choice(vocab.TRADE[sector])
        gov = R.choices(GOVS, gov_w)[0]["id"]
        en, ar = f"{a[0]} {b[0]} {t[0]}", f"{a[1]} {b[1]} {t[1]}"
        if en in used_names:
            en, ar = f"{en}, {GOV[gov]['capital']}", f"{ar}، {GOV_AR[gov]['name']}"
        k = 2
        base_en, base_ar = en, ar
        while en in used_names:
            en, ar = f"{base_en} {k}", f"{base_ar} {k}"
            k += 1
        used_names.add(en)
        y = R.choices(YEARS, YEAR_W)[0]
        d = dt.date(y, R.randint(1, 12), R.randint(1, 28))
        if d > dt.date(2026, 10, 31):
            d = dt.date(2026, R.randint(1, 10), R.randint(1, 28))
        add_supplier(en, ar, sector, gov, d)

# planted connections: pairs that share a phone or an address, and five groups of three or four companies
planted: set[str] = set()
pairs: dict[str, list[tuple[str, str]]] = defaultdict(list)
groups: list[dict] = []


def share(a: str, b: str, kind: str) -> None:
    """b takes a's key of that kind."""
    ka = next(k for k in keys if k[0] == a and k[1] == kind)
    i = next(i for i, k in enumerate(keys) if k[0] == b and k[1] == kind)
    keys[i] = (b, kind, ka[2], ka[3], ka[4])


key_index = {(k[0], k[1]): i for i, k in enumerate(keys)}


def share_fast(a: str, b: str, kind: str) -> None:
    ka = keys[key_index[(a, kind)]]
    keys[key_index[(b, kind)]] = (b, kind, ka[2], ka[3], ka[4])


for sector in MIN:
    pool = by_sector_old[sector]
    for _ in range(max(4, round(60 * MIN[sector]["flagged"] / 1204))):
        a, b = R.sample(pool, 2)
        if a in planted or b in planted:
            continue
        share_fast(a, b, R.choice(["phone", "address", "account"]))
        planted.update((a, b))
        pairs[sector].append((a, b))
for gi, (sector, size) in enumerate([("moch", 4), ("moe", 3), ("moh", 3), ("moo", 4), ("moed", 3), ("motr", 3)]):
    pool = [s for s in by_sector_old[sector] if s not in planted]
    firms = R.sample(pool, size)
    for f in firms[1:]:
        share_fast(firms[0], f, "address")
    share_fast(firms[0], firms[1], "director")
    if size > 3:
        share_fast(firms[2], firms[3], "phone")
    planted.update(firms)
    groups.append({"sector": sector, "firms": firms})
for sector in MIN:
    by_sector_old[sector] = [s for s in by_sector_old[sector] if s not in planted]

# ───────────────────────── flagged tenders: who, where, how much ─────────────────────────

tenders: list[dict] = []
T: dict[str, dict] = {}


def gov_of_row(r: dict) -> str:
    return SAMPLE[r["id"]]["gov"] if r["id"] in SAMPLE else PLACE_GOV[r["place"]]


curated = []
for r in ROWS:
    ar = ROWS_AR[r["id"]]
    curated.append({
        "id": r["id"], "title_en": r["title"], "title_ar": ar["title"], "ministry": r["ministry"], "governorate": gov_of_row(r),
        "place_en": r["place"], "place_ar": ar["place"], "stage": r["group"], "published": r["published"], "value_bn": float(r["value"]),
        "price_index": r["price"], "bids": r["bids"], "flags": list(r["flags"]), "score": r["score"], "curated": 1, "flagged": 1,
    })

# the national figures to meet; a ministry's flagged value is raised where its curated cases alone exceed it
min_n = {m: MIN[m]["flagged"] for m in MIN}
min_v = {m: float(MIN[m]["flaggedValue"]) for m in MIN}
cur_n, cur_v = Counter(c["ministry"] for c in curated), defaultdict(float)
for c in curated:
    cur_v[c["ministry"]] += c["value_bn"]
short = {m: math.ceil(cur_v[m] + 0.35 * (min_n[m] - cur_n[m])) - min_v[m] for m in MIN}
need = sum(x for x in short.values() if x > 0)
if need:
    donors = {m: -short[m] for m in ("moed", "motr", "moa", "mohe") if short[m] < 0}
    give = spread(int(need), donors)
    for m in MIN:
        if short[m] > 0:
            min_v[m] += short[m]
    for m, x in give.items():
        min_v[m] -= x
assert abs(sum(min_v.values()) - 3920) < 1e-6
STAGE = {s["id"]: s for s in EN["tenders"]["STAGE_SPLIT"]}
stage_n = {k: s["n"] for k, s in STAGE.items()}
stage_v = {k: float(s["value"]) for k, s in STAGE.items()}
gov_n = spread(1204, {g["id"]: g["flagged"] for g in GOVS})
gov_v = {g["id"]: float(g["flaggedValue"]) for g in GOVS}
gcur_n, gcur_v = Counter(c["governorate"] for c in curated), defaultdict(float)
for c in curated:
    gcur_v[c["governorate"]] += c["value_bn"]
for g in gov_n:  # room for the curated cases in every governorate
    gov_n[g] = max(gov_n[g], gcur_n[g] + 2)
over = sum(gov_n.values()) - 1204
for g in sorted(gov_n, key=lambda g: -gov_n[g])[:over]:
    gov_n[g] -= 1
for g in gov_v:
    gov_v[g] = max(gov_v[g], gcur_v[g] + 0.6 * (gov_n[g] - gcur_n[g]))
scale = (3920 - sum(gcur_v.values())) / sum(gov_v[g] - gcur_v[g] for g in gov_v)
gov_v = {g: gcur_v[g] + (gov_v[g] - gcur_v[g]) * scale for g in gov_v}

scur_n = Counter(c["stage"] for c in curated)
free_min = labels_of({m: min_n[m] - cur_n[m] for m in MIN})
free_stage = labels_of({s: stage_n[s] - scur_n[s] for s in stage_n})
free_gov = labels_of({g: gov_n[g] - gcur_n[g] for g in gov_n})
raw = [min(60.0, max(0.05, R.lognormvariate(0.4, 1.05))) for _ in free_min]
scur_v = defaultdict(float)
for c in curated:
    scur_v[c["stage"]] += c["value_bn"]
fitted = fit(
    raw, [free_min, free_stage, free_gov],
    [{m: min_v[m] - cur_v[m] for m in MIN}, {s: stage_v[s] - scur_v[s] for s in stage_v}, {g: gov_v[g] - gcur_v[g] for g in gov_v}],
)
generated = [{"ministry": m, "stage": s, "governorate": g, "value_bn": round(v, 4), "curated": 0, "flagged": 1, "flags": []} for m, s, g, v in zip(free_min, free_stage, free_gov, fitted)]

# ───────────────────────── flags: every indicator's national count, exactly ─────────────────────────

left = {i["id"]: i["count"] for i in IND}
for c in curated:
    for f in c["flags"]:
        left[f] -= 1
assert all(v >= 0 for v in left.values())


def can_take(t: dict, f: str) -> bool:
    if f in t["flags"] or len(t["flags"]) >= 5:
        return False
    if f in SIGNED_ONLY and t["stage"] != "signed":
        return False
    if f == "direct" and t["value_bn"] < 1.0:
        return False
    if f == "rush" and t["stage"] == "open":
        return False
    return not (CLASH.get(f, set()) & set(t["flags"]))


order = list(range(len(generated)))
R.shuffle(order)
for i in order:  # one reason each, first
    t = generated[i]
    choice = [f for f, n in left.items() if n > 0 and can_take(t, f) and (t["stage"] != "signed" or f in SIGNED_ONLY)] or [f for f, n in left.items() if n > 0 and can_take(t, f)]
    f = R.choices(choice, [left[x] for x in choice])[0]
    t["flags"].append(f)
    left[f] -= 1
for f in sorted(left, key=lambda f: (f not in SIGNED_ONLY, -left[f])):  # then the rest
    tries = 0
    while left[f] > 0:
        t = generated[R.randrange(len(generated))]
        tries += 1
        assert tries < 400_000, f"cannot place {f}"
        if can_take(t, f):
            t["flags"].append(f)
            left[f] -= 1
assert not any(left.values())

# ───────────────────────── unflagged tenders ─────────────────────────

HISTORY = {  # the earlier contracts the curated groups took turns on: graph node -> (ministry, year, month)
    "t0655": ("moe", 2025, 3), "t0874": ("moe", 2025, 7), "t0981": ("moe", 2025, 10), "t0203": ("moe", 2026, 2), "t0296": ("moe", 2026, 5),
    "w0291": ("mowr", 2024, 11), "w0177": ("mowr", 2025, 4), "w0940": ("mowr", 2025, 9), "w0512": ("mowr", 2026, 3),
    "h0871": ("moh", 2025, 6), "h0644": ("moh", 2025, 11),
}
history = []
for nid, (m, y, mo) in HISTORY.items():
    n, n_ar = NODES[nid], NODES_AR[nid]
    what, val = n["sub"].rsplit(" · ", 1)
    what_ar = n_ar["sub"].rsplit(" · ", 1)[0]
    gov = {"moe": "IQ.BA", "mowr": "IQ.DQ", "moh": "IQ.BG"}[m]
    if "Maysan" in what:
        gov = "IQ.MA"
    if "Dhi Qar" in what:
        gov = "IQ.DQ"
    if "Samawah" in what:
        gov = "IQ.MU"
    history.append({
        "id": f"{m.upper()}-{y}-T-{n['label'][2:]}", "node": nid, "title_en": what, "title_ar": what_ar, "ministry": m, "governorate": gov,
        "place_en": place_of(gov)[0], "place_ar": place_of(gov)[1], "stage": "signed", "published": workday(dt.date(y, mo, 9)).isoformat(),
        "value_bn": float(val.split()[0]), "curated": 1, "flagged": 0, "flags": [], "price_index": 104 + len(history) % 7, "bids": 3,
    })
plain_min = labels_of({m: MIN[m]["tenders"] - min_n[m] for m in MIN})
plain_gov = [R.choices(GOVS, gov_w)[0]["id"] for _ in plain_min]
raw = [min(400.0, max(0.02, R.lognormvariate(0.1, 1.25))) for _ in plain_min]
gov_total = {g["id"]: float(g["value"]) for g in GOVS}
fitted = fit(raw, [plain_min, plain_gov], [{m: MIN[m]["value"] - min_v[m] for m in MIN}, {g: gov_total[g] - gov_v[g] for g in gov_total}])
plain = [{"ministry": m, "governorate": g, "value_bn": round(v, 4), "curated": 0, "flagged": 0, "flags": [], "stage": R.choices(["signed", "award", "open"], [0.62, 0.05, 0.33])[0]} for m, g, v in zip(plain_min, plain_gov, fitted)]

# ───────────────────────── raw fields for every tender ─────────────────────────

used_no: dict[str, set[int]] = defaultdict(set)
for c in curated + history:
    used_no[c["ministry"]].add(int(c["id"].rsplit("-", 1)[1]))
PUB = {"open": (dt.date(2026, 10, 1), dt.date(2026, 12, 3)), "award": (dt.date(2026, 8, 16), dt.date(2026, 11, 10)), "signed": (dt.date(2026, 1, 4), dt.date(2026, 9, 30))}
DAY = dt.timedelta(days=1)


def pick_bidders(t: dict, n: int, lead_young: bool) -> list[str]:
    sector, gov = t["ministry"], t["governorate"]
    pool = by_sector_old[sector]
    out: list[str] = []
    if lead_young:
        pub = dt.date.fromisoformat(t["published"])
        for _ in range(4000):
            s = R.choice(by_sector_young[sector])
            age = (pub - dt.date.fromisoformat(sup_by_id[s]["registered"])).days
            if 25 <= age <= 340:
                out.append(s)
                break
        else:  # nobody young enough in this sector for an early notice: register one
            a, b, tr = R.choice(vocab.NAME_A), R.choice(vocab.NAME_B), R.choice(vocab.TRADE[sector])
            out.append(add_supplier(f"{a[0]} {b[0]} {tr[0]} ({len(suppliers)})", f"{a[1]} {b[1]} {tr[1]} ({len(suppliers)})", sector, gov, pub - 150 * DAY, pool=False))
    while len(out) < n:
        s = R.choice(pool)
        if s not in out:
            out.append(s)
    return out


def enrich(t: dict) -> None:
    """Every raw column of a tender, consistent with the reasons planted on it and with none it does not carry."""
    f = set(t["flags"])
    m = t["ministry"]
    h = R.randrange(1 << 30)
    cur = bool(t["curated"])
    rec = REC.get(t.get("id", ""))
    # how it was bought
    if cur and t["id"] == HERO_ID:
        method = "Open tender"
    elif cur and rec:
        method = rec["method"]
    elif "direct" in f:
        method = "Direct invitation" if cur or R.random() < 0.7 else "Single source"
    elif "split" in f:
        method = "Direct purchase orders"
    elif t["flagged"] or cur:
        method = "Open tender" if R.random() < 0.78 else "Limited invitation"
    else:
        method = R.choices(["Open tender", "Limited invitation", "Direct invitation", "Single source"], MIN[m]["mix"])[0]
        if method in ("Direct invitation", "Single source") and t["value_bn"] >= 1.0:
            method = "Open tender" if R.random() < 0.7 else "Limited invitation"
    t["method"] = method
    direct = method in ("Direct invitation", "Single source")
    # bids
    if "bids" not in t:
        if "single" in f or direct:
            t["bids"] = 1
        elif method == "Direct purchase orders":
            t["bids"] = max(3 if f & {"cover", "rotation", "withdraw"} else 2, 2 + h % 2)
        elif t["flagged"]:
            t["bids"] = max(3 if f & {"cover", "rotation", "withdraw"} else 2, R.choice([2, 3, 3, 4, 4, 5, 6]))
        else:
            p1 = MIN[m]["singleBid"] / 100
            mean = (MIN[m]["avgBidders"] - p1) / (1 - p1)
            t["bids"] = 1 if R.random() < p1 * 0.82 else min(12, 2 + int(R.expovariate(1 / max(0.3, mean - 2))))
    t["market_suppliers"] = R.randint(5, 12) if "single" in f else R.randint(1, 4) if t["bids"] == 1 else max(t["bids"], R.randint(4, 15))
    # price against similar contracts
    if "price_index" not in t:
        t["price_index"] = R.randint(PRICE_HI + 1, 138) if "price" in f and R.random() < 0.8 else R.randint(139, 162) if "price" in f else int(min(PRICE_HI, max(88, R.gauss(101, 5))))
    over = t["price_index"] > PRICE_HI
    t["similar_n"] = R.randint(5, 14) if over == ("price" in f) else R.randint(2, 4)
    t["similar_bn"] = round(t["value_bn"] * 100 / t["price_index"], 4)
    # dates
    pub = dt.date.fromisoformat(t["published"]) if "published" in t else workday(PUB[t["stage"]][0] + DAY * R.randrange((PUB[t["stage"]][1] - PUB[t["stage"]][0]).days))
    t["published"] = pub.isoformat()
    competitive = method in ("Open tender", "Limited invitation")
    t["days_open"] = (9 if t.get("id") == HERO_ID else 7 + h % 6) if "window" in f else (21 + h % 20 if competitive else 10 + h % 9)
    closed = workday(pub + DAY * t["days_open"])
    t["closed"] = closed.isoformat()
    t["awarded"] = t["signed"] = None
    if t["stage"] != "open":
        awarded = min(workday(closed + DAY * (6 + h % 15)), TODAY - 2 * DAY)
        t["awarded"] = max(awarded, closed).isoformat()
        if t["stage"] == "signed":
            t["signed"] = min(workday(dt.date.fromisoformat(t["awarded"]) + DAY * (14 + h % 17)), TODAY - DAY).isoformat()
    # contract fields
    signed = t["stage"] == "signed"
    t["amendments_pct"] = float(R.randint(16, 44)) if "amend" in f else float(R.choice([0, 0, 0, 3, 5, 8, 11])) if signed else 0.0
    if t.get("id") == "MOCH-2025-C-0731":
        t["amendments_pct"] = 35.0
    t["extension_days"] = R.randint(95, 300) if "extend" in f else R.choice([0, 0, 0, 20, 30, 45, 60]) if signed else 0
    t["advance_pct"] = float(R.choice([25, 30, 35, 40, 50])) if "prepay" in f else float(R.choice([0, 10, 10, 10, 15, 20]))
    t["award_bn"] = round(t["value_bn"] / (1 + t["amendments_pct"] / 100), 4)
    # the ministry's own estimate; an unusually low bid is one far below it
    known = HERO["estimate"] if t.get("id") == HERO_ID else rec.get("estimate") if rec else None
    if known:
        est = float(known)
    elif "lowball" in f:
        est = t["award_bn"] / R.uniform(0.62, 0.78)
    else:
        est = max(t["similar_bn"] * R.uniform(1.0, 1.1), 0.0)
        est = min(est, t["award_bn"] / 0.84)
    t["estimate_bn"] = round(est, 4)
    assert (t["award_bn"] / t["estimate_bn"] < risk.LOWBALL) == ("lowball" in f), t
    # an id for a generated tender
    if "id" not in t:
        while True:
            no = R.randrange(1, MIN[m]["tenders"] * 3)
            if no not in used_no[m]:
                used_no[m].add(no)
                break
        t["id"] = f"{m.upper()}-{pub.year}-{LETTER[method]}-{no:04d}"
        en, ar = R.choice(vocab.ITEMS[m])
        t["place_en"], t["place_ar"] = place_of(t["governorate"])
        t["title_en"], t["title_ar"] = en.format(p=t["place_en"]), ar.format(p=t["place_ar"])


for t in curated + generated + plain:
    enrich(t)
    tenders.append(t)
    T[t["id"]] = t
assert len(tenders) == 18_420 and len(T) == 18_420
for m in MIN:  # bids on the unflagged tenders, so each ministry's single-bid share and average number of bidders hold
    mine = [t for t in tenders if t["ministry"] == m]
    free_t = [t for t in mine if not t["flagged"]]
    competitive = [t for t in free_t if t["method"] in ("Open tender", "Limited invitation")]
    R.shuffle(competitive)
    singles = round(MIN[m]["singleBid"] / 100 * len(mine)) - sum(1 for t in mine if t["bids"] == 1 and t not in competitive)
    singles = max(0, min(singles, len(competitive) - 1))
    for t in competitive[:singles]:
        t["bids"] = 1
    multi = competitive[singles:]
    for t in multi:
        t["bids"] = 2
    spare = round(MIN[m]["avgBidders"] * len(mine)) - sum(t["bids"] for t in mine)
    while spare > 0:
        t = R.choice(multi)
        if t["bids"] < 12:
            t["bids"] += 1
            spare -= 1
    for t in competitive:
        t["market_suppliers"] = R.randint(1, 4) if t["bids"] == 1 else max(t["bids"], R.randint(4, 15))

# ───────────────────────── bids ─────────────────────────

bids: list[tuple] = []  # tender, supplier, amount, rank, status, late
RING_TENDER = {"t0417": "MOE-2026-T-0417", "w0388": "MOWR-2026-T-0388", "h1162": "MOH-2026-T-1162", "r0096": "MOTR-2026-T-0096"} | {h["node"]: h["id"] for h in history}
LEAD_FIRST = {"MOWR-2026-T-0388": ["hor", "tall", "ghar", "sumer"]}  # the two lowest bids there are not from connected firms
ring_bids: dict[str, list[tuple[str, str]]] = defaultdict(list)
for l in LINKS:
    if l["kind"] in ("won", "rec", "bid") and l["t"] in RING_TENDER and l["s"] in ring_sup:
        ring_bids[RING_TENDER[l["t"]]].append((ring_sup[l["s"]], l["kind"]))
group_use = Counter()
linked_generated = [t for t in generated if "linked" in t["flags"]]
group_for: dict[str, dict] = {}
for g in groups:  # each planted group bids together on three tenders of its sector
    mine = [t for t in linked_generated if t["ministry"] == g["sector"] and t["id"] not in group_for][:3]
    for t in mine:
        group_for[t["id"]] = g

for t in tenders:
    f = set(t["flags"])
    n = t["bids"]
    rec = REC.get(t["id"])
    if not t["curated"]:
        if "cover" in f and "withdraw" in f:
            n = max(n, 4)
        if t["id"] in group_for:
            n = max(n, len(group_for[t["id"]]["firms"]))
    if t["id"] in ring_bids:
        rb = sorted(ring_bids[t["id"]], key=lambda x: x[1] == "bid")
        who = [s for s, _ in rb]
        if t["id"] in LEAD_FIRST:
            who = [ring_sup[x] for x in LEAD_FIRST[t["id"]]]
        who = who[:n] + pick_bidders(t, max(0, n - len(who)), False)
    elif rec and rec.get("contractor"):
        who = [named[rec["contractor"]]] + pick_bidders(t, n - 1, False)
    elif t["id"] in group_for:
        firms = group_for[t["id"]]["firms"]
        who = firms + pick_bidders(t, n - len(firms), False)
    elif "linked" in f:
        who = list(R.choice(pairs[t["ministry"]])) + pick_bidders(t, max(0, n - 2), False)
    else:
        who = pick_bidders(t, n, "newco" in f)
    t["bids"] = n = len(who)
    if n > 1:
        t["market_suppliers"] = max(t["market_suppliers"], n)
    t["lead_supplier"] = who[0]
    low = t["award_bn"]
    if "cover" in f and n >= 3:
        steps = sorted(R.uniform(0.044, 0.056) for _ in range(n - 1))
    else:
        steps, s = [], 0.0
        for _ in range(n - 1):
            s += R.uniform(0.015, 0.11)
            steps.append(s)
        for k in ([-1, -2] if "withdraw" in f and n >= 4 else [-1]):  # a spread wider than a cover pattern's
            if n >= 3 and steps[k] <= risk.COVER_BAND + 0.015:
                steps[k] = risk.COVER_BAND + R.uniform(0.02, 0.09) + (0.02 if k == -1 else 0)
        steps.sort()
    bids.append((t["id"], who[0], round(low, 4), 1, "recommended" if t["stage"] == "award" else "won" if t["stage"] == "signed" else "lowest", 1 if "late" in f else 0))
    for k, s in enumerate(who[1:]):
        bids.append((t["id"], s, round(low * (1 + steps[k]), 4), k + 2, "bid", 0))
    if "withdraw" in f:
        last = bids.pop()
        bids.append((t["id"], last[1], round(low * R.uniform(0.9, 0.97), 4), 0, "withdrawn", 0))

history_rows = []
for h in history:
    rb = sorted(ring_bids[h["id"]], key=lambda x: x[1] == "bid")
    history_rows.append((h["id"], h["title_en"], h["title_ar"], h["ministry"], h["governorate"], h["published"], h["value_bn"], rb[0][0], json.dumps([s for s, _ in rb])))

# ───────────────────────── signals from the document reader and the registry matcher ─────────────────────────

SIG = {
    "split": ("Purchasing records", lambda h: (f"{11 + h % 14} orders placed just under the approval limit", f"{11 + h % 14} أمر شراء بقيمة تقل قليلاً عن سقف الصلاحية")),
    "spec": ("Document reader", lambda h: ("The specification matches one product on the market", "المواصفة تطابق منتجاً واحداً في السوق")),
    "rush": ("Award calendar", lambda h: ("Award recommended in the last weeks of the fiscal year", "أُوصي بالإحالة في الأسابيع الأخيرة من السنة المالية")),
    "rotation": ("Bid history", lambda h: ("The same firms have taken turns winning this purchase", "الشركات نفسها تناوبت على الفوز بهذا الشراء")),
    "coi": ("Registry matcher", lambda h: ("A committee member shares an address with a bidder", "أحد أعضاء اللجنة يشترك في العنوان مع أحد مقدّمي العطاءات")),
    "debar": ("Registry matcher", lambda h: ("The company’s name is close to one on the debarment list; to be verified", "اسم الشركة قريب من اسم شركة مدرجة في قائمة الحرمان، ويحتاج إلى تحقق")),
    "concentration": ("Award history", lambda h: (f"The supplier holds {31 + h % 30}% of this buyer’s awards in 2026", f"المجهّز يستحوذ على {31 + h % 30}% من إحالات هذه الجهة في 2026")),
    "sanction": ("Registry matcher", lambda h: ("A director’s name is close to an entry on a screening list; to be verified", "اسم أحد المديرين قريب من اسم في قائمة تدقيق، ويحتاج إلى تحقق")),
    "dupinv": ("Payment claims", lambda h: ("The same invoice number appears in two payment claims", "رقم الفاتورة نفسه ورد في مطالبتي صرف")),
    "acct": ("Payment claims", lambda h: (f"The payee account changed {2 + h % 9} days before a payment", f"تغيّر حساب المستفيد قبل الدفعة بـ{2 + h % 9} أيام")),
    "staff": ("Registry matcher", lambda h: ("The supplier’s phone matches a staff record", "هاتف المجهّز يطابق سجل أحد الموظفين")),
}
signals: list[tuple] = []
for t in tenders:
    for f in t["flags"]:
        if f in SIG:
            en, ar = SIG[f][1](hid(t["id"]) % 9973)
            signals.append((t["id"], f, SIG[f][0], en, ar))


# ───────────────────────── points and scores ─────────────────────────

def note_of(t: dict, f: str) -> tuple[str, str]:
    h = sum(map(ord, t["id"]))
    up = t["price_index"] - 100
    if f in SIG:
        return SIG[f][1](hid(t["id"]) % 9973)
    if f == "price":
        return f"Price {up}% above {t['similar_n']} similar contracts", f"السعر أعلى بنسبة {up}% من {t['similar_n']} عقود مماثلة"
    if f == "single":
        return f"1 bid received; {t['market_suppliers']} suppliers are registered for this kind of purchase", f"عطاء واحد مستلم، و{t['market_suppliers']} مجهّزين مسجّلين لهذا النوع من المشتريات"
    if f == "linked":
        return "Two bidders share a registry record", "مقدّما عطاءين يشتركان في قيد بالسجل"
    if f == "cover":
        return "The losing bids all sit within 6% of the lowest", "العطاءات الخاسرة كلها ضمن 6% من أوطأ عطاء"
    if f == "window":
        return f"{t['days_open']} days to bid; the usual is 21 or more", f"{t['days_open']} أيام للتقديم، والمعتاد 21 يوماً فأكثر"
    if f == "newco":
        months = max(1, (dt.date.fromisoformat(t["published"]) - dt.date.fromisoformat(sup_by_id[t["lead_supplier"]]["registered"])).days // 30)
        return f"The leading company was registered {months} months before the notice", f"سُجّلت الشركة المتقدّمة قبل الإعلان بـ{months} أشهر"
    if f == "amend":
        return f"Value up {t['amendments_pct']:.0f}% through variation orders", f"ارتفعت القيمة {t['amendments_pct']:.0f}% عبر أوامر تغيير"
    if f == "lowball":
        pct = round((1 - t["award_bn"] / t["estimate_bn"]) * 100)
        return f"Winning bid {pct}% below the ministry’s estimate", f"العطاء الفائز أقل من الكلفة التخمينية بنسبة {pct}%"
    if f == "extend":
        return f"Completion extended by {t['extension_days']} days", f"مُدّدت مدة الإنجاز {t['extension_days']} يوماً"
    if f == "direct":
        return "Awarded by direct invitation, without competition", "أُحيلت بدعوة مباشرة بلا منافسة"
    if f == "prepay":
        return f"Advance payment of {t['advance_pct']:.0f}%", f"سلفة مقدّمة بنسبة {t['advance_pct']:.0f}%"
    if f == "late":
        return "The winning bid was logged after the closing time", "سُجّل العطاء الفائز بعد وقت الغلق"
    if f == "withdraw":
        return "The lowest bidder withdrew; the next bid leads", "انسحب صاحب أوطأ عطاء فتقدّم العطاء التالي"
    return IND_AR[f]["name"], IND_AR[f]["name"]


flag_rows: dict[tuple[str, str], tuple] = {}
for t in tenders:
    if not t["flags"]:
        t["score"], t["base_points"] = 0, 0
        continue
    tid = t["id"]
    drivers = HERO["drivers"] if tid == HERO_ID else REC[tid]["drivers"] if tid in REC else None
    drivers_ar = HERO_AR["drivers"] if tid == HERO_ID else REC_AR[tid]["drivers"] if tid in REC else None
    if drivers:
        t["base_points"] = HERO["base"] if tid == HERO_ID else REC[tid]["base"]
        for d, d_ar in zip(drivers, drivers_ar):
            flag_rows[(tid, d["id"])] = (d["pts"], d["note"], d_ar["note"])
        assert t["base_points"] + sum(d["pts"] for d in drivers) == t["score"], tid
        continue
    base = 12 + sum(map(ord, tid)) % 4
    mids = [sum(WEIGHT[f]) / 2 for f in t["flags"]]
    if t["curated"]:  # a listed case: its published score, shared across its reasons
        room = t["score"] - base
        pts = [int(room * m / sum(mids)) for m in mids]
        pts[0] += room - sum(pts)
    else:
        pts = [R.randint(*WEIGHT[f]) for f in t["flags"]]
        t["_raw"] = pts
    t["base_points"] = base
    for f, p in zip(t["flags"], pts):
        flag_rows[(tid, f)] = (p, *note_of(t, f))


def scores(k: float) -> None:
    for t in generated:
        raw_score = t["base_points"] + sum(max(3, round(p * k)) for p in t["_raw"])
        # the top of the scale is compressed, so few generated tenders sit close to the curated cases
        score = raw_score if raw_score <= 70 else min(84, round(70 + (raw_score - 70) ** 0.75))
        room = score - t["base_points"]
        pts = [max(1, int(room * p / sum(t["_raw"]))) for p in t["_raw"]]
        pts[0] += room - sum(pts)
        t["score"], t["_pts"] = score, pts


HIGH = sum(v["n"] for v in EN["tenders"]["STAGE_SPLIT_HIGH"].values())  # 305 with a score of 70 or more
lo, hi = 0.3, 1.6
for _ in range(40):
    mid = (lo + hi) / 2
    scores(mid)
    if sum(t["score"] >= 70 for t in curated + generated) > HIGH:
        hi = mid
    else:
        lo = mid
scores(lo)
gap = HIGH - sum(t["score"] >= 70 for t in curated + generated)
for t in sorted((t for t in generated if t["score"] < 70), key=lambda t: -t["score"])[: max(0, gap)]:  # the last few, a point or two
    t["_pts"][0] += 70 - t["score"]
    t["score"] = 70
for t in generated:
    for f, p in zip(t["flags"], t["_pts"]):
        flag_rows[(t["id"], f)] = (p, *note_of(t, f))

# ───────────────────────── projects ─────────────────────────

PT = EN["spend"]["PROJECT_TOTALS"]
GP = EN["spend"]["GOV_PROJECTS"]
cur_projects = []
for p, p_ar in zip(EN["spend"]["PROJECTS"], AR["spend"]["PROJECTS"]):
    status = p["status"]
    cur_projects.append({
        "id": p["id"], "title_en": p["title"], "title_ar": p_ar["title"], "ministry": p["ministry"], "governorate": p["gov"], "place_en": p["place"], "place_ar": p_ar["place"],
        "kind": p["kind"], "contractor_en": p["contractor"], "contractor_ar": p_ar["contractor"], "contract_id": p.get("contractId"), "value_bn": float(p["value"]),
        "elapsed": p["elapsed"], "paid_pct": p["paid"], "certified_pct": p["certified"], "built_pct": p["built"],
        "status": "delayed" if status == "paidAhead" else status, "curated": 1, "lon": p["lon"], "lat": p["lat"],
    })
projects: list[dict] = list(cur_projects)
for status, key in (("delayed", "delayed"), ("stalled", "stalled"), ("onTrack", None)):
    def left_of(src: dict, ident: str, group: str) -> int:
        total = src[key] if key else src["projects"] - src["delayed"] - src["stalled"]
        return total - sum(1 for c in cur_projects if c[group] == ident and c["status"] == status)
    ms = labels_of({m: left_of(BUD[m], m, "ministry") for m in MIN})
    gs = labels_of({g: left_of(GP[g], g, "governorate") for g in GP})
    assert len(ms) == len(gs), (status, len(ms), len(gs))
    for m, g in zip(ms, gs):
        projects.append({"ministry": m, "governorate": g, "status": status, "curated": 0})
assert len(projects) == PT["active"]
free = [p for p in projects if not p["curated"]]
raw = [min(900.0, max(0.3, R.lognormvariate(1.0, 1.1))) for _ in free]
cur_pv = defaultdict(float)
for c in cur_projects:
    cur_pv[c["ministry"]] += c["value_bn"]
fitted = fit(raw, [[p["ministry"] for p in free]], [{m: BUD[m]["committed"] - cur_pv[m] for m in MIN}])
for p, v in zip(free, fitted):
    p["value_bn"] = round(v, 4)
# paid ahead of the work: the gap between what was paid and what the images show is more than a fifth of the contract
AHEAD = 0.20
for c in cur_projects:
    c["paid_ahead"] = 1 if c["paid_pct"] - c["built_pct"] > AHEAD else 0
for attempt in range(500):
    ms = labels_of({m: BUD[m]["paidAhead"] - sum(c["paid_ahead"] for c in cur_projects if c["ministry"] == m) for m in MIN})
    gs = labels_of({g: GP[g]["paidAhead"] - sum(c["paid_ahead"] for c in cur_projects if c["governorate"] == g) for g in GP})
    cells: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for p in free:
        cells[(p["ministry"], p["governorate"])].append(p)
    need = Counter(zip(ms, gs))
    if all(len(cells[c]) >= n for c, n in need.items()):
        for c, n in need.items():
            for p in R.sample(cells[c], n):
                p["paid_ahead"] = 1
        break
else:
    raise SystemExit("could not place the paid-ahead projects")
ahead = [p for p in free if p.get("paid_ahead")]
gaps = [R.uniform(0.22, 0.45) for _ in ahead]
target = PT["paidAheadValue"] - sum((c["paid_pct"] - c["built_pct"]) * c["value_bn"] for c in cur_projects if c["paid_ahead"])
# their contract values are scaled so the gaps add up to the national figure; the ministry totals are refitted after
k = target / sum(g * p["value_bn"] for g, p in zip(gaps, ahead))
for g, p in zip(gaps, ahead):
    p["value_bn"] = round(p["value_bn"] * k, 4)
    p["_gap"] = g
rest = [p for p in free if not p.get("paid_ahead")]
ahead_v = defaultdict(float)
for p in ahead:
    ahead_v[p["ministry"]] += p["value_bn"]
fitted = fit([p["value_bn"] for p in rest], [[p["ministry"] for p in rest]], [{m: BUD[m]["committed"] - cur_pv[m] - ahead_v[m] for m in MIN}])
for p, v in zip(rest, fitted):
    p["value_bn"] = round(v, 4)
for p in free:
    p.setdefault("paid_ahead", 0)
    p["paid_pct"] = R.uniform(0.5, 0.92) if p["paid_ahead"] else min(0.97, max(0.05, R.gauss(0.72, 0.16)))
for m in MIN:  # what has been paid on each ministry's projects adds up to what the ministry has paid
    mine = [p for p in free if p["ministry"] == m]
    target = BUD[m]["paid"] - sum(c["paid_pct"] * c["value_bn"] for c in cur_projects if c["ministry"] == m)
    for _ in range(60):
        got = sum(p["paid_pct"] * p["value_bn"] for p in mine)
        if abs(got - target) < 1e-7:
            break
        f = target / got
        for p in mine:
            p["paid_pct"] = min(0.985, max(0.02, p["paid_pct"] * f))
    assert abs(sum(p["paid_pct"] * p["value_bn"] for p in mine) - target) < 0.01, m
gov_code = lambda g: g.split(".")[1]
used_p = {c["id"] for c in cur_projects}
for p in free:
    gap = p.pop("_gap", None)
    if gap is None:
        gap = R.uniform(-0.05, 0.14) if p["status"] == "onTrack" else R.uniform(-0.02, 0.19)
    p["built_pct"] = round(max(0.01, p["paid_pct"] - gap), 4)
    p["paid_pct"] = round(p["paid_pct"], 6)
    if p["paid_ahead"] and p["paid_pct"] - p["built_pct"] <= AHEAD:
        p["built_pct"] = round(p["paid_pct"] - AHEAD - 0.01, 4)
    if not p["paid_ahead"] and p["paid_pct"] - p["built_pct"] > AHEAD:
        p["built_pct"] = round(p["paid_pct"] - AHEAD + 0.01, 4)
    p["certified_pct"] = round(min(1.0, max(0.0, p["paid_pct"] + R.uniform(-0.05, 0.04))), 4)
    p["elapsed"] = round(min(1.0, p["built_pct"] + (R.uniform(-0.04, 0.08) if p["status"] == "onTrack" else R.uniform(0.12, 0.4))), 3)
    kind, en, ar = R.choice(vocab.PROJECTS[p["ministry"]])
    p["kind"] = kind
    p["place_en"], p["place_ar"] = place_of(p["governorate"])
    p["title_en"], p["title_ar"] = en.format(p=p["place_en"]), ar.format(p=p["place_ar"])
    s = sup_by_id[R.choice(by_sector_old[p["ministry"]])]
    p["contractor_en"], p["contractor_ar"], p["contract_id"] = s["name_en"], s["name_ar"], None
    while True:
        pid = f"PRJ-{gov_code(p['governorate'])}-{R.randrange(1, 9999):04d}"
        if pid not in used_p:
            used_p.add(pid)
            break
    p["id"] = pid
    g = GOV[p["governorate"]]
    p["lon"], p["lat"] = round(g["lon"] + R.uniform(-0.5, 0.5), 3), round(g["lat"] + R.uniform(-0.4, 0.4), 3)
for p in projects:
    p["months_idle"] = (3 + hid(p["id"]) % 6) if p["status"] == "stalled" else 0
    p["imaged"] = 1
    p["due_year"], p["forecast_late"] = 2026, 0
for p in R.sample(free, PT["active"] - PT["imaged"]):
    p["imaged"] = 0
due = R.sample(free, PT["due2027"])
for p in due:
    p["due_year"] = 2027
late_first = sorted(due, key=lambda p: (p["status"] == "onTrack", R.random()))
for p in late_first[: PT["late2027"]]:
    p["forecast_late"] = 1

# ───────────────────────── documents and what they say ─────────────────────────

docs: list[tuple] = []  # id, tender, kind, title_en, title_ar, lang, pages
passages: list[tuple] = []  # doc id, tender, page, lang, text
TARGET_DOCS = 96_400
DOC_T = {
    "notice": ("Tender notice and conditions", "إعلان المناقصة وشروطها"), "invite": ("Invitation letter", "كتاب الدعوة"), "spec": ("Technical specification", "دفتر المواصفات الفنية"),
    "bids": ("Bids and price schedules", "العطاءات وجداول الأسعار"), "open": ("Bid opening minutes", "محضر فتح العطاءات"), "clar": ("Clarification minutes", "محضر الاستيضاحات"),
    "eval": ("Evaluation committee report", "تقرير لجنة تحليل وتقييم العطاءات"), "contract": ("Contract and its changes", "العقد وملاحقه"),
}


def plan_docs(t: dict) -> list[tuple[str, int]]:
    h = sum(map(ord, t["id"]))
    direct = t["method"] in ("Direct invitation", "Single source")
    out = [("invite", 2) if direct else ("notice", 6 + h % 6), ("spec", 15 + h % 37), ("bids", t["bids"] * (7 + h % 9))]
    if not direct:  # a direct invitation has no public bid opening
        out.append(("open", 2))
    if t["stage"] != "open":
        out.append(("eval", 7 + h % 6))
    if t["stage"] == "signed":
        out.append(("contract", 14 + h % 21))
    return out


plans = {t["id"]: plan_docs(t) for t in tenders}
T1162 = EN["imaging"]["T1162"]["id"]
img_docs, img_docs_ar = EN["imaging"]["DOCS"], AR["imaging"]["DOCS"]
plans[T1162] = [(d["id"], d["pages"]) for d in img_docs]
extra = TARGET_DOCS - sum(len(p) for p in plans.values())
assert 0 <= extra <= len(tenders), extra
for t in R.sample([t for t in tenders if t["id"] != T1162 and t["method"] in ("Open tender", "Limited invitation")], extra):
    plans[t["id"]].insert(2, ("clar", 2 + sum(map(ord, t["id"])) % 5))
doc_id = 0
doc_of: dict[tuple[str, str], int] = {}
for t in tenders:
    for kind, pages in plans[t["id"]]:
        doc_id += 1
        if t["id"] == T1162:
            d = next(x for x in img_docs if x["id"] == kind)
            d_ar = next(x for x in img_docs_ar if x["id"] == kind)
            title, lang = (d["title"], d_ar["title"]), d["lang"]
        else:
            title, lang = DOC_T[kind], "ar+en" if kind == "bids" else "ar"
        docs.append((doc_id, t["id"], kind, title[0], title[1], lang, pages))
        doc_of[(t["id"], kind)] = doc_id
assert len(docs) == TARGET_DOCS


def say(t: dict, kind: str, page: int, en: str, ar: str) -> None:
    d = doc_of.get((t["id"], kind))
    if d:
        passages.append((d, t["id"], page, "en", en))
        passages.append((d, t["id"], page, "ar", ar))


for t in tenders:
    if not t["flagged"] or t["id"] == T1162:
        continue
    f, lead = set(t["flags"]), sup_by_id[t["lead_supplier"]]
    first = "invite" if (t["id"], "invite") in doc_of else "notice"
    say(t, first, 1, f"{t['id']}. {t['title_en']}. Bids are to be delivered within {t['days_open']} days of this notice. Method: {t['method']}.", f"{t['id']}. {t['title_ar']}. تُسلَّم العطاءات خلال {t['days_open']} يوماً من تاريخ هذا الإعلان. الأسلوب: {vocab.METHOD_AR[t['method']]}.")
    if "spec" in f:
        say(t, "spec", 9 + sum(map(ord, t["id"])) % 20, "The item offered shall be of the model named in schedule B. Equivalent models are not accepted, and the dimensions in the schedule are to be met exactly.", "تكون المادة المعروضة من الموديل المذكور في الجدول (ب)، ولا تُقبل الموديلات المكافئة، ويُلتزم بالأبعاد الواردة في الجدول دون زيادة أو نقصان.")
    else:
        say(t, "spec", 3, f"Scope: {t['title_en']}. Equivalent products that meet the performance requirements are accepted.", f"نطاق العمل: {t['title_ar']}. تُقبل المنتجات المكافئة التي تستوفي متطلبات الأداء.")
    say(t, "open", 1, f"{t['bids']} bid(s) were received and opened. The lowest bid is from {lead['name_en']} at IQD {t['award_bn']:.2f} bn.", f"استُلم وفُتح {t['bids']} عطاء. أوطأ عطاء مقدَّم من {lead['name_ar']} بمبلغ {t['award_bn']:.2f} مليار دينار.")
    if t["stage"] != "open":
        say(t, "eval", 4, f"The committee recommends award to {lead['name_en']} at IQD {t['award_bn']:.2f} bn. The ministry’s estimate was IQD {t['estimate_bn']:.2f} bn.", f"توصي اللجنة بالإحالة إلى {lead['name_ar']} بمبلغ {t['award_bn']:.2f} مليار دينار. وكانت الكلفة التخمينية للوزارة {t['estimate_bn']:.2f} مليار دينار.")
    if "amend" in f:
        say(t, "contract", 12, f"Variation orders raise the contract value by {t['amendments_pct']:.0f}% to IQD {t['value_bn']:.2f} bn.", f"ترفع أوامر التغيير قيمة العقد بنسبة {t['amendments_pct']:.0f}% إلى {t['value_bn']:.2f} مليار دينار.")
    if "extend" in f:
        say(t, "contract", 15, f"The completion period is extended by {t['extension_days']} days. No delay penalty is applied.", f"تُمدَّد مدة الإنجاز {t['extension_days']} يوماً، ولا تُفرض غرامات تأخيرية.")
    if "prepay" in f:
        say(t, "contract", 6, f"An advance payment of {t['advance_pct']:.0f}% of the contract value is paid on signature.", f"تُدفع سلفة مقدّمة بنسبة {t['advance_pct']:.0f}% من قيمة العقد عند التوقيع.")
# the MRI and CT tender: what its papers say, as the Documents tab shows them
IMG, IMG_AR = EN["imaging"], AR["imaging"]
t1162 = T[T1162]
c = IMG["CLAUSE"]
passages.append((doc_of[(T1162, "spec")], T1162, c["page"], "ar", c["ar"]))
passages.append((doc_of[(T1162, "spec")], T1162, c["page"], "en", c["en"]))
for key, kind in (("CLARIFICATION", "clar"), ("SPEC_FINDING", "spec"), ("ASSESSMENT", "eval")):
    for lang, src in (("en", IMG), ("ar", IMG_AR)):
        text = json.dumps(src[key], ensure_ascii=False) if not isinstance(src[key], str) else src[key]
        if (T1162, kind) in doc_of:
            passages.append((doc_of[(T1162, kind)], T1162, 1, lang, text[:1800]))

# ───────────────────────── what review has saved this year ─────────────────────────

SAV = EN["spend"]["SAVINGS"]
savings: list[tuple] = []


def split_amount(total: float, n: int) -> list[float]:
    w = [R.uniform(0.4, 2.2) for _ in range(n)]
    out = [round(total * x / sum(w), 1) for x in w]
    out[0] = round(out[0] + total - sum(out), 1)
    return out


pool_t = [t for t in generated if t["stage"] != "open" and t["value_bn"] > 1]
for kind, total, n in (("repriced", SAV["prices"], 38), ("payment_held", SAV["payments"], 24), ("duplicate_blocked", SAV["duplicates"], 14)):
    for amount in split_amount(total, n):
        ref = R.choice(pool_t)["id"] if kind == "repriced" else R.choice(free)["id"]
        mo = R.randint(1, 11)
        savings.append((kind, ref, (T.get(ref) or next(p for p in projects if p["id"] == ref))["ministry"], amount, workday(dt.date(2026, mo, R.randint(1, 28))).isoformat()))

# ───────────────────────── write ─────────────────────────

DB.parent.mkdir(exist_ok=True)
if DB.exists():
    DB.unlink()
con = sqlite3.connect(DB)
con.executescript(
    """
    CREATE TABLE ministries(id TEXT PRIMARY KEY, name_en TEXT, name_ar TEXT, short_en TEXT, short_ar TEXT, allocated_bn REAL, committed_bn REAL, paid_bn REAL,
      forecast_low REAL, forecast_likely REAL, forecast_high REAL);
    CREATE TABLE governorates(id TEXT PRIMARY KEY, name_en TEXT, name_ar TEXT, capital TEXT, lon REAL, lat REAL);
    CREATE TABLE indicators(id TEXT PRIMARY KEY, name_en TEXT, name_ar TEXT, phase TEXT, what_en TEXT, what_ar TEXT, plain_en TEXT, plain_ar TEXT, found_by TEXT);
    CREATE TABLE tenders(id TEXT PRIMARY KEY, title_en TEXT, title_ar TEXT, ministry TEXT, governorate TEXT, place_en TEXT, place_ar TEXT, method TEXT, stage TEXT,
      published TEXT, closed TEXT, awarded TEXT, signed TEXT, days_open INTEGER, value_bn REAL, award_bn REAL, estimate_bn REAL, similar_bn REAL, similar_n INTEGER,
      price_index INTEGER, bids INTEGER, market_suppliers INTEGER, lead_supplier TEXT, amendments_pct REAL, extension_days INTEGER, advance_pct REAL,
      flagged INTEGER, score INTEGER, base_points INTEGER, curated INTEGER);
    CREATE TABLE tender_flags(tender_id TEXT, flag TEXT, points INTEGER, note_en TEXT, note_ar TEXT, PRIMARY KEY(tender_id, flag));
    CREATE TABLE signals(tender_id TEXT, kind TEXT, source TEXT, detail_en TEXT, detail_ar TEXT);
    CREATE TABLE bids(tender_id TEXT, supplier_id TEXT, amount_bn REAL, rank INTEGER, status TEXT, received_late INTEGER);
    CREATE TABLE suppliers(id TEXT PRIMARY KEY, name_en TEXT, name_ar TEXT, sector TEXT, governorate TEXT, city_en TEXT, city_ar TEXT, registered TEXT, ring TEXT);
    CREATE TABLE supplier_keys(supplier_id TEXT, kind TEXT, key TEXT, label_en TEXT, label_ar TEXT);
    CREATE TABLE projects(id TEXT PRIMARY KEY, title_en TEXT, title_ar TEXT, ministry TEXT, governorate TEXT, place_en TEXT, place_ar TEXT, kind TEXT,
      contractor_en TEXT, contractor_ar TEXT, contract_id TEXT, value_bn REAL, elapsed REAL, paid_pct REAL, certified_pct REAL, built_pct REAL, status TEXT,
      paid_ahead INTEGER, months_idle INTEGER, imaged INTEGER, due_year INTEGER, forecast_late INTEGER, lon REAL, lat REAL, curated INTEGER);
    CREATE TABLE payments(ministry TEXT, month INTEGER, planned_bn REAL, paid_bn REAL);
    CREATE TABLE documents(id INTEGER PRIMARY KEY, tender_id TEXT, kind TEXT, title_en TEXT, title_ar TEXT, lang TEXT, pages INTEGER);
    CREATE TABLE passages(doc_id INTEGER, tender_id TEXT, page INTEGER, lang TEXT, text TEXT);
    CREATE TABLE award_history(id TEXT PRIMARY KEY, title_en TEXT, title_ar TEXT, ministry TEXT, governorate TEXT, published TEXT, value_bn REAL, winner_id TEXT, bidders TEXT);
    CREATE TABLE savings(kind TEXT, ref TEXT, ministry TEXT, amount_bn REAL, decided TEXT);
    CREATE TABLE cash_2027(idx INTEGER PRIMARY KEY, month TEXT, scheduled_bn REAL, likely_bn REAL, low_bn REAL, high_bn REAL);
    CREATE VIRTUAL TABLE passages_fts USING fts5(text, tender_id UNINDEXED, doc_id UNINDEXED, page UNINDEXED, lang UNINDEXED, tokenize = 'unicode61 remove_diacritics 2');
    CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
    """
)
con.executemany("INSERT INTO ministries VALUES(?,?,?,?,?,?,?,?,?,?,?)", [(m, MIN[m]["name"], MIN_AR[m]["name"], MIN[m]["short"], MIN_AR[m]["short"], BUD[m]["allocated"], BUD[m]["committed"], BUD[m]["paid"], *BUD[m]["yearEnd"]) for m in MIN])
con.executemany("INSERT INTO governorates VALUES(?,?,?,?,?,?)", [(g["id"], g["name"], GOV_AR[g["id"]]["name"], g["capital"], g["lon"], g["lat"]) for g in GOVS])
con.executemany("INSERT INTO indicators VALUES(?,?,?,?,?,?,?,?,?)", [(i["id"], i["name"], IND_AR[i["id"]]["name"], i["phase"], i["what"], IND_AR[i["id"]]["what"], WHY_EN.get(i["id"]) or i["name"], WHY_AR.get(i["id"]) or IND_AR[i["id"]]["name"], "signal" if i["id"] in SIG else "rule") for i in IND])
TC = ["id", "title_en", "title_ar", "ministry", "governorate", "place_en", "place_ar", "method", "stage", "published", "closed", "awarded", "signed", "days_open", "value_bn", "award_bn", "estimate_bn", "similar_bn", "similar_n", "price_index", "bids", "market_suppliers", "lead_supplier", "amendments_pct", "extension_days", "advance_pct", "flagged", "score", "base_points", "curated"]
con.executemany(f"INSERT INTO tenders VALUES({','.join('?' * len(TC))})", [tuple(t[c] for c in TC) for t in tenders])
con.executemany("INSERT INTO signals VALUES(?,?,?,?,?)", signals)
con.executemany("INSERT INTO bids VALUES(?,?,?,?,?,?)", bids)
con.executemany("INSERT INTO suppliers VALUES(?,?,?,?,?,?,?,?,?)", [(s["id"], s["name_en"], s["name_ar"], s["sector"], s["governorate"], s["city_en"], s["city_ar"], s["registered"], s["ring"]) for s in suppliers])
con.executemany("INSERT INTO supplier_keys VALUES(?,?,?,?,?)", keys)
PC = ["id", "title_en", "title_ar", "ministry", "governorate", "place_en", "place_ar", "kind", "contractor_en", "contractor_ar", "contract_id", "value_bn", "elapsed", "paid_pct", "certified_pct", "built_pct", "status", "paid_ahead", "months_idle", "imaged", "due_year", "forecast_late", "lon", "lat", "curated"]
con.executemany(f"INSERT INTO projects VALUES({','.join('?' * len(PC))})", [tuple(p[c] for c in PC) for p in projects])
MONTHLY = EN["spend"]["MONTHLY"]
pay = []
for m in MIN:
    for k in range(12):
        share = (MONTHLY["paid"][k] - (MONTHLY["paid"][k - 1] if k else 0)) / MONTHLY["paid"][11]
        plan = MONTHLY["plan"][k] - (MONTHLY["plan"][k - 1] if k else 0)
        pay.append((m, k + 1, round(BUD[m]["allocated"] * plan, 3), round(BUD[m]["paid"] * share, 3)))
con.executemany("INSERT INTO payments VALUES(?,?,?,?)", pay)
con.executemany("INSERT INTO documents VALUES(?,?,?,?,?,?,?)", docs)
con.executemany("INSERT INTO passages VALUES(?,?,?,?,?)", passages)
con.executemany("INSERT INTO savings VALUES(?,?,?,?,?)", savings)
con.execute("INSERT INTO passages_fts(text, tender_id, doc_id, page, lang) SELECT text, tender_id, doc_id, page, lang FROM passages")
F27 = EN["spend"]["FORECAST_2027"]
con.executemany("INSERT INTO cash_2027 VALUES(?,?,?,?,?,?)", [(i, F27["months"][i], F27["scheduled"][i], F27["likely"][i], F27["low"][i], F27["high"][i]) for i in range(6)])
con.executemany("INSERT INTO award_history VALUES(?,?,?,?,?,?,?,?,?)", history_rows)
con.executescript(
    """
    CREATE INDEX t_min ON tenders(ministry); CREATE INDEX t_flag ON tenders(flagged, score); CREATE INDEX t_gov ON tenders(governorate);
    CREATE INDEX b_t ON bids(tender_id); CREATE INDEX b_s ON bids(supplier_id); CREATE INDEX k_key ON supplier_keys(key); CREATE INDEX k_s ON supplier_keys(supplier_id, key); CREATE INDEX b_r ON bids(rank, tender_id);
    CREATE INDEX d_t ON documents(tender_id); CREATE INDEX p_t ON passages(tender_id); CREATE INDEX s_t ON signals(tender_id); CREATE INDEX pr_m ON projects(ministry);
    """
)

# the rules, run over the raw rows: they must find exactly what was planted
found = risk.evaluate(con)
want = {(t["id"], f) for t in tenders for f in t["flags"]}
missing, extra_found = want - found, found - want
assert not missing and not extra_found, f"rules disagree with the plan: missing {sorted(missing)[:6]} extra {sorted(extra_found)[:6]}"
con.executemany("INSERT INTO tender_flags VALUES(?,?,?,?,?)", [(tid, f, *flag_rows[(tid, f)]) for tid, f in sorted(found)])
con.executemany("INSERT INTO meta VALUES(?,?)", [("today", TODAY.isoformat()), ("clock", "2026-12-09T10:48:00+03:00"), ("generated_with_seed", "20261209"), ("synthetic", "true")])
con.commit()
con.execute("VACUUM")
con.close()
print(f"{DB.name}: {len(tenders):,} tenders · {len(found):,} flags on {sum(1 for t in tenders if t['flags']):,} · {len(bids):,} bids · {len(suppliers):,} companies · {len(projects):,} projects · {len(docs):,} documents ({sum(d[6] for d in docs):,} pages) · {len(passages):,} passages")
