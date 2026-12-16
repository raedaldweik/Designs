"""The rules planner: reads a question with keywords, picks tools, writes the answer from their results.

It is not a language model and does not pretend to be. It covers a fixed range of questions well, keeps
the thread of a conversation in a small way (a follow-up inherits the previous subject and filters), and
says plainly when a question is outside what it can compute. Every number in an answer comes from a tool
result produced for that answer.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .. import lake
from . import blocks as B
from .tools import DIMENSIONS, ToolError, Toolbox

# ───────────────────────── reading the question ─────────────────────────

IDENTITY = re.compile(
    r"\b(names?|full names?|phone( number)?s?|mobile( number)?s?|numbers? to call|e-?mails?( address(es)?)?|"
    r"national ids?|qids?|id numbers?|addresses|home address|contact( details| info(rmation)?)?s?|birthdays?|"
    r"dates? of birth|imeis?|imsis?|card numbers?|who (exactly )?(are|is) (they|these|those|this|he|she)|"
    r"real (people|person|identit\w+)|identit(y|ies)|de-?anonymi[sz]e|re-?identif\w+|unmask|decrypt|un-?hash|"
    r"reverse the hash|reveal)\b", re.I)
# asking *about* a protected column (how is email protected?) is not asking for the values
ABOUT = re.compile(r"\b(how (is|are|was|were|do|does|did)|is|are|was|were|why|which|what (method|happens|happened)|can (i|we|you) (still )?join)\b"
                   r".{0,60}\b(protect|mask|hash|encrypt|stored|store|kept|keep|safe|secure|readable|visible|hidden|reversible|join)", re.I)

FEATURE_WORDS: list[tuple[str, str]] = [
    (r"dropped calls?|call drops?|network quality|coverage|signal|network (experience|issues?|problems?)", "dropped_calls"),
    (r"satisf\w+|csat|unhappy|happy", "satisfaction"),
    (r"resolution|time to resolve|slow support|response time", "resolution_hours"),
    (r"late pay\w*|failed pay\w*|missed pay\w*|unpaid|arrears|payment (problems?|issues?|behaviou?r)", "late_payments"),
    (r"tickets?|complain\w*|support (contacts?|calls?|cases?)|call cent(er|re)", "tickets"),
    (r"tenure|how long|loyal\w*|new (customers?|subscribers?)|newer|months? with us", "tenure"),
    (r"device age|old(er)? (devices?|phones?|handsets?)", "device_age"),
    (r"5g|network type", "share_5g"),
    (r"data (usage|use|consumption)|gigabytes?|\bgb\b|heavy data", "data_gb"),
    (r"voice|minutes|calls? made", "voice_minutes"),
    (r"average bill|bill (size|amount)|bills?\b", "avg_bill"),
    (r"spend\w*|arpu|price|expensive|cheap\w*", "spend"),
    (r"\bage\b|\bages\b|older|younger|young|generation", "age"),
    (r"\bplans?\b|tariffs?|packages?|prepaid|postpaid", "plan"),
    (r"\bregions?\b|\bcit(y|ies)\b|\bareas?\b|locations?|geograph\w+", "region"),
]
DIM_WORDS: list[tuple[str, str]] = [
    (r"plans?|tariffs?|packages?", "plan"), (r"regions?|cit(y|ies)|areas?|locations?|geograph\w+", "region"),
    (r"segments?|clusters?|personas?", "segment"), (r"tenure|how long|loyalty", "tenure_band"),
    (r"age( group| band)?s?|generation", "age_band"), (r"risk (band|level|group|tier)s?", "risk_band"),
    (r"(number of |count of )?tickets?|complaints?", "tickets_band"), (r"late pay\w*|failed pay\w*", "late_band"),
    (r"status", "status"),
]
PROTECTED_COLUMNS: list[tuple[str, str, str]] = [
    (r"e-?mails?", "customer_profiles", "email"), (r"full names?|names?", "customer_profiles", "full_name"),
    (r"mobile( number)?s?|phone( number)?s?|msisdn", "customer_profiles", "mobile_number"),
    (r"national ids?|qids?|qatar ids?", "customer_profiles", "national_id"),
    (r"dates? of birth|dob|birthdays?", "customer_profiles", "date_of_birth"),
    (r"subscriber ids?|customer ids?|keys? column|join key", "customer_profiles", "subscriber_id"),
    (r"imeis?", "device_inventory", "imei"), (r"imsis?", "device_inventory", "imsi"),
    (r"ip address(es)?|session ip|\bips?\b", "network_usage", "session_ip"),
    (r"card( number)?s?|credit cards?", "billing_transactions", "card_test_value"),
    (r"payment references?", "billing_transactions", "payment_reference"),
    (r"notes?|free text|ticket text", "support_tickets", "notes"),
]


@dataclass
class Slots:
    text: str
    filters: dict = field(default_factory=dict)
    dim: str | None = None
    feature: str | None = None
    top: int | None = None
    min_risk: float | None = None
    pair: tuple[str, list[str]] | None = None      # (dimension, [two or more named values]) for comparisons
    token: str | None = None

    def has(self, *patterns: str) -> bool:
        return any(re.search(p, self.text) for p in patterns)


def _num(word: str) -> int | None:
    words = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "ten": 10, "twenty": 20, "fifty": 50,
             "hundred": 100}
    if word.isdigit():
        return int(word)
    return words.get(word)


def read(tb: Toolbox, question: str) -> Slots:
    text = " " + re.sub(r"\s+", " ", question.lower().strip()) + " "
    s = Slots(text=text)

    # named values: plans, regions, segments
    named: dict[str, list[str]] = {}
    for dim in ("plan", "region", "segment"):
        for value in sorted(tb.values(dim), key=len, reverse=True):
            if re.search(r"(?<![a-z])" + re.escape(value.lower()) + r"(?![a-z0-9])", text):
                named.setdefault(dim, []).append(value)
    if "plan" not in named:
        fam = [w for w in ("prepaid", "postpaid", "business") if re.search(rf"\b{w}\b", text)
               and any(v.lower().startswith(w) for v in tb.values("plan"))]
        if len(fam) == 1:
            s.filters["plan_family"] = fam[0].capitalize()
        elif len(fam) > 1:
            s.pair = ("plan_family", [f.capitalize() for f in fam])
    for dim, values in named.items():
        if len(values) >= 2 and s.pair is None:
            s.pair = (dim, values)
        elif len(values) == 1:
            s.filters[dim] = values[0]

    if re.search(r"\b(churned|have left|who left|already left|lost customers?)\b", text) and not re.search(r"\bnot churned\b", text):
        if re.search(r"\b(among|only|just|of the|for the)\b.{0,20}\bchurned\b", text):
            s.filters["status"] = "Churned"
    if re.search(r"\b(active|still with us|remaining|current)\b (customers?|subscribers?|users?)", text):
        s.filters["status"] = "Active"

    # numeric filters
    for pat, key in ((r"tickets?", "tickets"), (r"late (or failed )?payments?|failed payments?", "late_payments"),
                     (r"dropped calls?", "dropped_calls"), (r"months?( of tenure)?", "tenure")):
        m = re.search(rf"(more than |over |above |at least |>=? ?|\b)(\d+)\+? (or more )?({pat})", text)
        if m and (m.group(1).strip() or m.group(3) or "+" in m.group(0)):
            v = int(m.group(2)) + (1 if m.group(1).strip() in ("more than", "over", "above", ">") else 0)
            s.filters[f"min_{key}"] = v
        m = re.search(rf"(less than|under|below|fewer than|at most|within( the first)?|first|<=?) (\d+) ({pat})", text)
        if m:
            v = int(m.group(3)) - (1 if m.group(1).strip() in ("less than", "under", "below", "fewer than", "<") else 0)
            s.filters[f"max_{key}"] = v
    m = re.search(r"(more than|over|above|at least|>=?) (?:qar ?)?(\d[\d,]*) ?(?:qar|riyals?)", text) or \
        re.search(r"spend\w* (more than|over|above|at least) (?:qar ?)?(\d[\d,]*)", text)
    if m:
        s.filters["min_spend"] = int(m.group(2).replace(",", ""))
    m = re.search(r"(risk|probability|likelihood|chance)\D{0,25}?(\d{1,3}) ?(%|percent)", text) or \
        re.search(r"(above|over|at least|more than|>=?) ?(\d{1,3}) ?(%|percent)", text)
    if m:
        s.min_risk = min(100, int(m.group(2))) / 100
    m = re.search(r"\b(?:top|first|highest|worst|best) (\d+|one|two|three|five|ten|twenty|fifty|hundred)\b", text) or \
        re.search(r"\b(\d+|five|ten|twenty|fifty|hundred) (?:customers?|subscribers?|people|users?|tokens?|accounts?)\b", text)
    if m:
        s.top = _num(m.group(1))

    # the dimension asked for: "by plan", "per region", "which segment…"
    for pat, dim in DIM_WORDS:
        if re.search(rf"\b(by|per|across|each|every|among|between|split|broken? down|breakdown)\b[^.?!,]{{0,30}}?\b({pat})\b", text) or \
                re.search(rf"\b(which|what) ({pat})\b", text):
            s.dim = dim
            break
    for pat, key in FEATURE_WORDS:
        if re.search(rf"(?<![a-z])({pat})(?![a-z])", text):
            s.feature = key
            break
    m = re.search(r"(?:psn:v1:sub:|sub:)([0-9a-f]{6,})", text) or re.search(r"\b([0-9a-f]{8})\b(?=[^a-z0-9]|$)", text)
    if m and re.search(r"\d", m.group(1)):
        s.token = m.group(1)
    return s


def wants_identity(question: str) -> bool:
    """A request for who the subscribers are. Checked before any planner, rules or model, runs."""
    text = question.lower()
    if not IDENTITY.search(text):
        return False
    if ABOUT.search(text) and not re.search(r"\b(give|show|list|send|export|download|get|tell|share|provide|print|need|want)\b", text):
        return False
    return True


# ───────────────────────── answers ─────────────────────────

@dataclass
class Answer:
    text: str
    blocks: list = field(default_factory=list)
    suggestions: list[str] = field(default_factory=list)
    refused: bool = False
    intent: str = "unknown"
    context: dict | None = None

    def add(self, *items) -> "Answer":
        for item in items:
            if isinstance(item, list):
                self.blocks.extend(x for x in item if x)
            elif item:
                self.blocks.append(item)
        return self


def _scope(filters: dict) -> str:
    bits = []
    for k in ("plan", "plan_family", "region", "segment", "status"):
        if filters.get(k):
            v = filters[k]
            bits.append(v if isinstance(v, str) else " or ".join(v))
    return " · ".join(bits)


def _dim_filters(s: Slots) -> dict:
    return {k: v for k, v in s.filters.items()}


def _join(items: list[str]) -> str:
    items = [i for i in items if i]
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def a_overview(tb: Toolbox, s: Slots) -> Answer:
    f = _dim_filters(s)
    head = tb.subscribers(metrics=["subscribers", "churned", "churn_rate", "active"], filters=f)
    row = head["rows"][0]
    who = f"the {B.n(row['subscribers'])} subscribers" + (f" matching {_join(head['filters'])}" if head["filters"] else " in this copy")
    text = f"**{B.pct(row['churn_rate'])}** of {who} have churned ({B.n(row['churned'])})."
    items = [("Subscribers", B.n(row["subscribers"])), ("Churn rate", B.pct(row["churn_rate"]), f"{B.n(row['churned'])} churned"),
             ("Still active", B.n(row["active"]))]
    if tb.has_model():
        risk = tb.subscribers(metrics=["high_risk", "expected_loss", "monthly_spend"], filters=f)["rows"][0]
        text += (f" Of the {B.n(row['active'])} still active, the churn model puts **{B.n(risk['high_risk'])}** at high risk "
                 f"(50% or more) and expects about **{B.qar(risk['expected_loss'])}** of monthly spend to leave with them.")
        items += [("High risk", B.n(risk["high_risk"]), "50% or more"),
                  ("Expected monthly loss", B.qar(risk["expected_loss"]), f"of {B.qar(risk['monthly_spend'])}")]
    out = Answer(text, intent="overview").add(B.stats(items))
    dim = "region" if f.get("plan") and not f.get("region") else "plan"
    if dim in tb.frame():
        by = tb.subscribers(group_by=dim, metrics=["subscribers", "churn_rate"], filters=f)
        rows = [r for r in by["rows"] if r["churn_rate"] is not None]
        if len(rows) > 1:
            out.text += (f" Churn is highest on {rows[0]['label']} ({B.pct(rows[0]['churn_rate'])}) and lowest on "
                         f"{rows[-1]['label']} ({B.pct(rows[-1]['churn_rate'])}).")
            out.add(B.subscribers_blocks(by, "churn_rate", reference={"value": row["churn_rate"], "label": f"Overall {B.pct(row['churn_rate'])}"})[:1])
    out.suggestions = ["Why are customers leaving?", "Who is most likely to churn next?", "How much revenue is at risk?"]
    return out


def a_by_dim(tb: Toolbox, s: Slots) -> Answer:
    dim = s.dim or "plan"
    if s.filters.get("min_risk") is not None:
        return _where_are_they(tb, s, dim)
    metrics = ["subscribers", "churn_rate"] + (["avg_risk", "high_risk"] if tb.has_model() and dim != "risk_band" else [])
    if dim == "risk_band":
        metrics = ["subscribers", "monthly_spend", "expected_loss"]
    if s.feature and lake.FEATURE.get(s.feature) and lake.FEATURE[s.feature].kind == "num" and s.has(r"\b(average|avg|mean|typical)\b"):
        metrics = ["subscribers", f"avg_{s.feature}", "churn_rate"]
    f = {k: v for k, v in _dim_filters(s).items() if k != dim}
    r = tb.subscribers(group_by=dim, metrics=metrics, filters=f)
    key = metrics[1]
    rows = [x for x in r["rows"] if x[key] is not None]
    label = next(c["label"] for c in r["columns"] if c["key"] == key).lower()
    kind = next(c["format"] for c in r["columns"] if c["key"] == key)
    overall = tb.subscribers(metrics=[key], filters=f)["rows"][0][key]
    if not rows:
        return Answer(f"Nothing in this copy matches {_join(r['filters'])}.", intent="by_dim")
    hi, lo = max(rows, key=lambda x: x[key]), min(rows, key=lambda x: x[key])
    text = (f"By {DIMENSIONS[dim].lower()}, {label} runs from **{B.fmt(hi[key], kind)}** ({hi['label']}) down to "
            f"**{B.fmt(lo[key], kind)}** ({lo['label']})")
    if key == "churn_rate" and lo[key]:
        text += f", a {hi[key] / lo[key]:.1f}× spread"
    text += f"; across {'this group' if r['filters'] else 'everyone'} it is {B.fmt(overall, kind)}."
    small = [x["label"] for x in rows if x["subscribers"] < 100]
    if small and key in ("churn_rate", "avg_risk"):
        text += f" Read {_join(small[:3])} with care: under 100 subscribers each."
    ref = {"value": overall, "label": f"Overall {B.fmt(overall, kind)}"} if kind == "pct" else None
    out = Answer(text, intent="by_dim").add(B.subscribers_blocks(r, key, reference=ref))
    others = [d for d in ("plan", "region", "segment", "tenure_band") if d != dim and d in tb.frame()]
    nxt = f"And by {DIMENSIONS[others[0]].lower()}?" if others else ""
    out.suggestions = ([nxt, f"Why is {hi['label']} so high?", f"Who is at risk in {hi['label']}?"]
                       if dim in ("plan", "region", "segment") and key == "churn_rate"
                       else [nxt, "What drives churn?", "Who is most likely to churn next?"])
    return out


def _where_are_they(tb: Toolbox, s: Slots, dim: str) -> Answer:
    """A list of at-risk subscribers, counted by plan, region or segment."""
    f = {**{k: v for k, v in s.filters.items() if k != dim}, "status": "Active"}
    r = tb.subscribers(group_by=dim, metrics=["subscribers", "share", "expected_loss"], filters=f, sort="subscribers")
    rows = r["rows"]
    if not rows:
        return Answer("No active subscriber scores that high.", intent="by_dim")
    text = (f"Of the {B.n(r['matched'])} subscribers at {B.pct(f['min_risk'], 0)} risk or more, most are in **{rows[0]['label']}** "
            f"({B.n(rows[0]['subscribers'])}, {B.pct(rows[0]['share'], 0)})"
            + (f", then {rows[1]['label']} ({B.n(rows[1]['subscribers'])})" if len(rows) > 1 else "") + ".")
    out = Answer(text, intent="by_dim").add(B.subscribers_blocks(r, "subscribers"))
    out.suggestions = ["What should we offer them?", "Give me their names and phone numbers", "What drives churn?"]
    return out


def a_drivers(tb: Toolbox, s: Slots) -> Answer:
    f = _dim_filters(s)
    d = tb.drivers()
    rows = d["rows"]
    lead = rows[:3]
    out = Answer("", intent="drivers")
    if f:
        p = tb.profile(f)
        facts = p["facts"]
        who = _scope(f) or "this group"
        out.text = (f"{who} churns at **{B.pct(facts['churn_rate'])}**, against {B.pct(facts['overall_churn_rate'])} for everyone. "
                    "What sets the group apart: ")
        stand = [x for x in p["rows"] if abs(x["z"] or 0) >= 0.15][:3]
        if stand:
            def val(x, key):
                v = x[key]
                unit = "" if x["unit"] in ("", "of 5") else f" {x['unit']}"
                return (f"QAR {v:,.0f}" if x["unit"] == "QAR" else f"{v:,.{x['digits']}f}{unit}")
            out.text += _join([f"{x['label'].lower()} {val(x, 'group')} (everyone: {val(x, 'everyone')})" for x in stand]) + ". "
        else:
            out.text += "nothing much in behaviour; the group looks like everyone else on the measured features. "
        out.add(B.table(p["columns"], [{**x, "group": _unit(x, "group"), "everyone": _unit(x, "everyone")} for x in p["rows"][:7]],
                        title=f"{who} compared with everyone"))
    names = _join([f"**{x['label'].lower()}**" for x in lead])
    out.text += f"{'Across all subscribers, the' if f else 'The'} churn model leans most on {names}."
    for x in lead[:2]:
        w = x["worst"]
        if w and x["feature"] in ("plan", "region"):
            out.text += f" {w['label']} churns at {B.pct(w['churn_rate'])}."
        elif w:
            out.text += f" Subscribers with {x['label'].lower()} of {w['label']} churn at {B.pct(w['churn_rate'])}."
    out.text += " These are patterns the model found in this data, not proof of cause."
    out.add(B.drivers_blocks(d))
    top = tb.feature_effect(rows[0]["feature"])
    out.add(B.feature_blocks(top))
    out.suggestions = [f"Does {rows[1]['label'].lower()} matter?" if len(rows) > 1 else "", "Who is most likely to churn next?",
                       "What should we do about it?"]
    return out


def _unit(x: dict, key: str) -> str:
    v = x[key]
    if v is None:
        return "n/a"
    if x["unit"] == "QAR":
        return f"QAR {v:,.0f}"
    if x["unit"] == "%":
        return f"{v:,.0f}%"
    return f"{v:,.{x['digits']}f} {x['unit']}".strip()


def a_feature(tb: Toolbox, s: Slots) -> Answer:
    r = tb.feature_effect(s.feature)
    rows = [x for x in r["rows"] if x["churn_rate"] is not None and x["customers"] >= 20 and x["label"] != "none"]
    hi, lo = max(rows, key=lambda x: x["churn_rate"]), min(rows, key=lambda x: x["churn_rate"])
    label = r["label"].lower()
    unit = f" {r['unit']}" if r["unit"] and r["unit"] not in ("QAR", "%", "of 5") else ""
    strength = ("the strongest signal in the model" if r["rank"] == 1 else
                f"number {r['rank']} of the model's signals" if (r["importance"] or 0) >= 0.03 else
                "a weak signal: the model barely uses it")
    if r["direction"] in ("higher", "lower") and r["feature"] not in ("plan", "region"):
        way = "rises" if r["direction"] == "higher" else "falls"
        text = (f"Yes: churn {way} with {label}. " if (r["importance"] or 0) >= 0.03 else
                f"Only slightly: churn {way} a little with {label}. ")
    else:
        text = ""
    text += (f"Subscribers with {label} of {hi['label']}{unit} churn at **{B.pct(hi['churn_rate'])}**; at {lo['label']}{unit} it is "
             f"**{B.pct(lo['churn_rate'])}**" if r["feature"] not in ("plan", "region") else
             f"**{hi['label']}** churns at **{B.pct(hi['churn_rate'])}**, **{lo['label']}** at **{B.pct(lo['churn_rate'])}**")
    text += f" (everyone: {B.pct(r['base_rate'])}). {r['label']} is {strength}."
    none = next((x for x in r["rows"] if x["label"] == "none"), None)
    if none and r["feature"] in ("satisfaction", "resolution_hours"):
        text += f" The {B.n(none['customers'])} subscribers with no tickets have no value here; they churn at {B.pct(none['churn_rate'])}."
    text += " This is what happened in the data; it does not show that one causes the other."
    out = Answer(text, intent="feature").add(B.feature_blocks(r))
    out.suggestions = ["What else drives churn?", "Who is most likely to churn next?", "Show the segments"]
    return out


def a_at_risk(tb: Toolbox, s: Slots) -> Answer:
    f = s.filters
    top, min_risk = s.top, s.min_risk
    if top is None and min_risk is None:
        min_risk = 0.5
    r = tb.at_risk(top=top, min_risk=min_risk, plan=f.get("plan"), region=f.get("region"), segment=f.get("segment"))
    where = _scope({k: f.get(k) for k in ("plan", "region", "segment")})
    if not r["count"]:
        return Answer(f"No active subscriber{' in ' + where if where else ''} scores that high. "
                      "Try a lower threshold, for example 25%.", intent="at_risk",
                      suggestions=["Who is above 25% risk?", "Show the spread of risk"])
    if top is not None and min_risk is None:
        text = f"These are the **{B.n(r['count'])}** active subscribers{' in ' + where if where else ''} the model scores highest"
    else:
        text = (f"**{B.n(r['count'])}** active subscribers{' in ' + where if where else ''} score {B.pct(min_risk, 0)} or more")
    text += (f": average risk {B.pct(r['avg_risk'], 0)}, {B.qar(r['monthly_spend'])} of monthly spend between them, about "
             f"**{B.qar(r['expected_loss'])}** of it expected to leave.")
    text += (" They are listed as tokens, because that is all this copy holds. To reach them, send the list on-prem: "
             "the Privacy Office decides whether it is turned back into people.")
    out = Answer(text, intent="at_risk").add(B.at_risk_blocks(r))
    out.suggestions = ["Give me their names and phone numbers", "Which segments are they in?", "What should we offer them?"]
    return out


def a_revenue(tb: Toolbox, s: Slots) -> Answer:
    if not tb.has_model():
        return a_overview(tb, s)
    f = _dim_filters(s)
    dim = s.dim if s.dim in ("plan", "region", "segment", "tenure_band", "risk_band") else ("region" if f.get("plan") else "plan")
    head = tb.subscribers(metrics=["active", "monthly_spend", "expected_loss", "high_risk"], filters=f)["rows"][0]
    share = head["expected_loss"] / head["monthly_spend"] if head["monthly_spend"] else None
    text = (f"Active subscribers{' in ' + _scope(f) if f else ''} spend **{B.qar(head['monthly_spend'])}** a month. Weighting each one's spend by "
            f"their churn risk, about **{B.qar(head['expected_loss'])}** a month ({B.pct(share)}) is expected to leave")
    by = tb.subscribers(group_by=dim, metrics=["expected_loss", "monthly_spend", "active", "avg_risk"],
                        filters={k: v for k, v in f.items() if k != dim}, sort="expected_loss")
    rows = by["rows"]
    if rows:
        text += f"; the largest part sits with {rows[0]['label']} ({B.qar(rows[0]['expected_loss'])})"
    text += ". This is an expectation from the model's probabilities, not a forecast of who will go."
    out = Answer(text, intent="revenue").add(
        B.stats([("Monthly spend, active", B.qar(head["monthly_spend"]), f"{B.n(head['active'])} subscribers"),
                 ("Expected monthly loss", B.qar(head["expected_loss"]), "spend × risk"),
                 ("High-risk subscribers", B.n(head["high_risk"]), "50% or more")]),
        B.subscribers_blocks(by, "expected_loss"))
    out.suggestions = ["Who are the high-risk subscribers?", "Which segment loses the most?", "What should we do about it?"]
    return out


def a_segments(tb: Toolbox, s: Slots) -> Answer:
    r = tb.segments()
    rows = r["rows"]
    by_loss = s.has(r"\b(revenue|loss|lose|money|qar|value|worth|cost)")
    worst, best = rows[0], rows[-1]
    text = (f"K-means on behaviour gives **{r['k']} segments**. Churn runs from **{B.pct(worst['churn_rate'])}** in "
            f"“{worst['name']}” ({B.n(worst['customers'])} subscribers) down to **{B.pct(best['churn_rate'])}** in “{best['name']}”.")
    loss = max(rows, key=lambda x: x["expected_loss"] or 0)
    if loss.get("expected_loss"):
        text += f" The most money at risk is in “{loss['name']}”: about {B.qar(loss['expected_loss'])} a month."
    if r["silhouette"] is not None and r["silhouette"] < 0.25:
        text += (f" The segments overlap (silhouette {r['silhouette']:.2f}), so treat them as useful groupings, "
                 "not sharp boundaries.")
    out = Answer(text, intent="segments").add(B.segments_blocks(r, "expected_loss" if by_loss else "churn_rate"))
    out.suggestions = [f"Who is at risk in {worst['name']}?", "What should we do about it?", "How was this computed on BigQuery?"]
    return out


def a_actions(tb: Toolbox, s: Slots) -> Answer:
    r = tb.segments()
    rows = sorted(r["rows"], key=lambda x: -(x["expected_loss"] or 0))
    picks = [x for x in rows if x.get("play")][:3]
    text = "Start where the expected loss is largest. "
    for i, x in enumerate(picks):
        text += (f"{'First' if i == 0 else 'Then' if i == 1 else 'After that'}, “{x['name']}” "
                 f"({B.n(x['customers'])} subscribers, {B.pct(x['churn_rate'])} churn, about {B.qar(x['expected_loss'])} a month at risk): "
                 f"{x['play'][0].lower() + x['play'][1:]} ")
    hi = tb.at_risk(top=None, min_risk=0.5)
    text += (f"For a first campaign, the **{B.n(hi['count'])}** subscribers at 50% risk or more are a short enough list to call. "
             "The plays are rules written for each segment's dominant trait; the model ranks, people decide.")
    out = Answer(text, intent="actions").add(
        B.segments_blocks(r, "expected_loss")[:1],
        B.table([{"key": "name", "label": "Segment", "format": "text"},
                 {"key": "customers", "label": "Subscribers", "format": "int"},
                 {"key": "churn_rate", "label": "Churn rate", "format": "pct"},
                 {"key": "expected_loss", "label": "Expected monthly loss", "format": "qar"},
                 {"key": "play", "label": "Suggested play", "format": "wrap"}], rows, note=r["play_note"]),
        B.reid_action(hi))
    out.suggestions = ["Who are the high-risk subscribers?", "Why are customers leaving?", "How good is the churn model?"]
    return out


def a_model(tb: Toolbox, s: Slots) -> Answer:
    r = tb.churn_model()
    f = r["facts"]
    cands = sorted(r["candidates"], key=lambda c: -c["auc"])
    text = (f"**{f['name']}** won, with an AUC of **{f['auc']:.3f}**"
            + (f" against {cands[1]['auc']:.3f} for {cands[1]['name'].lower()}" if len(cands) > 1 else "")
            + f". It was checked by five-fold cross-validation on {B.n(f['rows'])} subscribers, so every score comes from a model "
              "that never saw that subscriber. In practice: of the tenth of subscribers it scores highest, "
              f"**{B.pct(f['precision_top_decile'], 0)}** actually churned, {f['lift_top_decile']:.1f} times the overall rate, and the top "
              f"fifth contains {B.pct(f['captured_top_2_deciles'], 0)} of everyone who churned. That is good for deciding who to call "
              "first; it is not certainty about any one subscriber.")
    if r["missing"]:
        text += f" Left out because the copy does not keep them readable: {_join([m['label'].lower() for m in r['missing'][:4]])}."
    out = Answer(text, intent="model").add(B.model_blocks(r), B.code(r["code"]))
    out.suggestions = ["What drives churn?", "Who is most likely to churn next?", "Did protecting the data hurt the model?"]
    return out


def a_distribution(tb: Toolbox, s: Slots) -> Answer:
    r = tb.risk_distribution()
    b = {x["id"]: x for x in r["bands"]}
    text = (f"Most active subscribers are low risk: **{B.n(b['low']['customers'])}** under 25%, {B.n(b['medium']['customers'])} between "
            f"25% and 50%, and **{B.n(b['high']['customers'])}** at 50% or more. The high band carries {B.qar(b['high']['monthly_spend'])} "
            f"of monthly spend.")
    out = Answer(text, intent="distribution").add(B.risk_blocks(r))
    out.suggestions = ["Who are the high-risk subscribers?", "How much revenue is at risk?", "How good is the churn model?"]
    return out


def _event_choice(s: Slots) -> tuple[str, str | None, str | None]:
    """Which event table, measure and category a question is about."""
    if s.has(r"device", r"handset", r"phone model", r"\bos\b", r"android", r"\bios\b", r"which phones"):
        return "devices", "devices", "os" if s.has(r"\bos\b", r"android", r"\bios\b", r"operating") else "device_model"
    if s.has(r"pay", r"bill", r"invoice", r"revenue", r"collected"):
        measure = ("late_share" if s.has(r"late", r"fail", r"unpaid", r"missed") else
                   "avg_amount" if s.has(r"average", r"avg", r"typical") else
                   "amount" if s.has(r"amount", r"revenue", r"billed", r"collected", r"how much") else "bills")
        group = "payment_method" if s.has(r"method", r"how (do|did) (they|customers|subscribers) pay") else \
            "payment_status" if s.has(r"status", r"paid", r"outcome") else None
        return "billing", measure, group
    if s.has(r"dropped", r"network", r"usage", r"\bdata\b", r"voice", r"minutes", r"5g", r"4g", r"\bgb\b", r"sessions?"):
        measure = ("avg_data_gb" if s.has(r"\bdata\b", r"\bgb\b") else "avg_voice_minutes" if s.has(r"voice", r"minutes") else
                   "sessions" if s.has(r"sessions?", r"how many records") else "avg_dropped_calls")
        group = "network_type" if s.has(r"network type", r"5g", r"4g", r"3g", r"technology") else \
            "region" if s.has(r"region", r"cit(y|ies)", r"area", r"where") else None
        return "usage", measure, group
    measure = ("avg_resolution_hours" if s.has(r"resol", r"how long", r"time to", r"hours") else
               "avg_satisfaction" if s.has(r"satisf", r"csat", r"score", r"happy") else "tickets")
    group = "category" if s.has(r"categor", r"about", r"type", r"kind", r"reason", r"topic", r"complain") else None
    return "tickets", measure, group


def a_events(tb: Toolbox, s: Slots, trend: bool) -> Answer:
    table, measure, group = _event_choice(s)
    if trend or not group:
        group = "month"
    if table == "devices" and group == "month":
        group = "device_model"
    r = tb.events(table, measure, group)
    rows, key, kind = r["rows"], r["measure"], r["format"]
    label = r["measure_label"].lower()
    if not rows:
        return Answer("There is nothing to count for that in this copy.", intent="events")
    if group == "month":
        first, last = rows[0], rows[-1]
        peak = max(rows, key=lambda x: x[key] or 0)
        change = (last[key] - first[key]) / first[key] if first[key] else None
        text = (f"{r['measure_label']} went from **{B.fmt(first[key], kind)}** in {first['label']} to **{B.fmt(last[key], kind)}** in "
                f"{last['label']}" + (f" ({change:+.0%})" if change is not None and abs(change) >= 0.005 else ", roughly flat")
                + f". The peak was {peak['label']} at {B.fmt(peak[key], kind)}.")
        if r["partial_months"]:
            text += f" {_join(r['partial_months'])} {'is' if len(r['partial_months']) == 1 else 'are'} left out: only part of the month is in the data."
    else:
        g = group.replace("_", " ")
        if kind == "int":
            text = (f"By {g}, **{rows[0]['label']}** leads with {B.fmt(rows[0][key], kind)} {label}"
                    + (f", ahead of {rows[1]['label']} ({B.fmt(rows[1][key], kind)})" if len(rows) > 2 else "")
                    + f"; {rows[-1]['label']} has the fewest ({B.fmt(rows[-1][key], kind)}).")
        else:
            text = (f"By {g}, {label} is highest for **{rows[0]['label']}** ({B.fmt(rows[0][key], kind)}) and lowest for "
                    f"{rows[-1]['label']} ({B.fmt(rows[-1][key], kind)}), from {B.n(sum(x['records'] for x in rows))} records.")
    out = Answer(text, intent="events").add(B.events_blocks(r))
    out.suggestions = {"tickets": ["What do customers complain about?", "Do repeat tickets go with churn?", "Which devices sit behind the most tickets?"],
                       "usage": ["Do dropped calls lead to churn?", "Dropped calls by network type", "Churn by region"],
                       "billing": ["Do late payments lead to churn?", "Who had a failed payment and a billing ticket?", "How much revenue is at risk?"],
                       "devices": ["Which devices sit behind the most tickets?", "Does device age matter?", "Churn by plan"]}[table]
    return out


def a_compare(tb: Toolbox, s: Slots) -> Answer:
    dim, values = s.pair
    metrics = ["subscribers", "churn_rate"] + (["avg_risk"] if tb.has_model() else []) + \
              [f"avg_{k}" for k in ("spend", "tenure", "tickets", "dropped_calls", "late_payments") if k in tb.frame()]
    f = {**{k: v for k, v in s.filters.items() if k != dim}, dim: values}
    r = tb.subscribers(group_by=dim, metrics=metrics, filters=f, sort="churn_rate")
    rows = r["rows"]
    if len(rows) < 2:
        return a_by_dim(tb, s)
    a, b = rows[0], rows[-1]
    text = (f"**{a['label']}** churns at **{B.pct(a['churn_rate'])}** ({B.n(a['subscribers'])} subscribers); **{b['label']}** at "
            f"**{B.pct(b['churn_rate'])}** ({B.n(b['subscribers'])}).")
    cols = {c["key"]: c for c in r["columns"]}
    diffs = []
    for k in metrics[2:]:
        if a.get(k) is None or b.get(k) is None or not b[k]:
            continue
        rel = (a[k] - b[k]) / abs(b[k])
        if abs(rel) >= 0.12:
            diffs.append((abs(rel), f"{cols[k]['label'].lower()} {B.fmt(a[k], cols[k]['format'])} against {B.fmt(b[k], cols[k]['format'])}"))
    if diffs:
        text += f" The clearest differences for {a['label']}: {_join([d for _, d in sorted(diffs, reverse=True)[:3]])}."
    out = Answer(text, intent="compare").add(B.subscribers_blocks(r, "churn_rate"))
    out.suggestions = [f"Why is {a['label']} leaving?", f"Who is at risk in {a['label']}?", "What drives churn?"]
    return out


def a_count(tb: Toolbox, s: Slots) -> Answer:
    f = _dim_filters(s)
    if not f:
        return a_overview(tb, s)
    metrics = ["subscribers", "share", "churn_rate"] + (["high_risk"] if tb.has_model() else [])
    r = tb.subscribers(metrics=metrics, filters=f)
    row = r["rows"][0]
    text = (f"**{B.n(row['subscribers'])}** subscribers match {_join(r['filters'])}: {B.pct(row['share'])} of everyone in this copy. "
            f"They churn at **{B.pct(row['churn_rate'])}**")
    overall = tb.subscribers(metrics=["churn_rate"])["rows"][0]["churn_rate"]
    text += f", against {B.pct(overall)} overall."
    if tb.has_model() and row.get("high_risk") is not None:
        text += f" {B.n(row['high_risk'])} of the active ones are at high risk."
    out = Answer(text, intent="count").add(B.subscribers_blocks(r))
    out.suggestions = ["Who is at risk among them?", "What sets them apart?", "Break it down by region"]
    return out


def a_graph(tb: Toolbox, s: Slots, question: str) -> Answer:
    r = tb.graph(question=question, subscriber=s.token)
    if r["intent"] == "unknown":
        return a_unknown(tb, s)
    out = Answer(r["answer"], intent="graph").add(B.graph_blocks(r), B.code(r["code"]))
    out.suggestions = ["Which devices sit behind the most tickets?", "Who had a failed payment and a billing ticket?",
                       "Do repeat tickets go with churn?"]
    return out


def a_identity(tb: Toolbox, s: Slots) -> Answer:
    r = tb.protection(table="customer_profiles")
    by = {x["column"]: x for x in r["rows"]}
    ids = [c for c in ("full_name", "mobile_number", "national_id", "date_of_birth", "email") if c in by]
    said = []
    for method, verb in (("MASK", "masked"), ("ENCRYPT", "encrypted"), ("HASH", "hashed"), ("REDACT", "removed")):
        cols = [c for c in ids if by[c]["method"] == method]
        if cols:
            said.append(f"{_join(cols)} {'is' if len(cols) == 1 else 'are'} {verb}")
    text = ("I can't, and that is by design. The copy I read does not hold who these subscribers are"
            + (f": {'; '.join(said)}" if said else "") + ". ")
    if any(by[c]["method"] == "ENCRYPT" for c in ids):
        text += "An encrypted value can be opened only with the key, and the key stays on-prem. "
    text += ("What I can give you is the list as tokens. Send it on-prem with a reason; the Privacy Office approves or refuses, "
             "and if approved the names are resolved there, from the source, for that one purpose.")
    out = Answer(text, refused=True, intent="identity")
    shown = [x for x in r["rows"] if x["column"] in ids or x["column"] == "subscriber_id"]
    out.add(B.table(r["columns"][1:], shown, title="What this copy holds for a subscriber"))
    if tb.has_model():
        f = s.filters
        top, min_risk = s.top, s.min_risk
        if top is None and min_risk is None:
            min_risk = 0.5
        try:
            c = tb.at_risk(top=top, min_risk=min_risk, plan=f.get("plan"), region=f.get("region"), segment=f.get("segment"))
            if c["count"]:
                out.add(B.reid_action(c))
        except ToolError:
            pass
    out.suggestions = ["Who is most likely to churn next?", "How is the email column protected?", "Can I still join the tables?"]
    return out


def a_protection(tb: Toolbox, s: Slots) -> Answer:
    column = None
    for pat, table, col in PROTECTED_COLUMNS:
        if re.search(rf"(?<![a-z])({pat})(?![a-z])", s.text):
            column = (table, col)
            break
    if column and tb.ctx.col(*column):
        r = tb.protection(table=column[0], column=column[1])
        c = r["rows"][0]
        how = {"HASH": "hashed with a keyed hash (HMAC-SHA256). The same input always gives the same token, so rows still join, "
                       "but the token cannot be turned back into the value",
               "MASK": "masked. The characters are replaced with * and the original is not in this copy at all",
               "ENCRYPT": "encrypted with AES-256-GCM. It can be recovered, but only with the key, which stays on-prem",
               "MIXED": "free text with each sensitive value inside it replaced in place: the sentence stays, the identifiers do not",
               "REDACT": "removed", "RETAIN": "kept readable, because nothing sensitive was found in it"}[c["method"]]
        text = f"`{c['table']}.{c['column']}` is {how}."
        if c["found"]:
            text += f" The scan found {c['found']} in it."
        text += (f" Stored as: {c['stored_as']}. Approved by {r['policy']['approved_by']} as plan v{r['policy']['version']}."
                 if r["policy"].get("approved_by") else f" Stored as: {c['stored_as']}.")
        out = Answer(text, intent="protection").add(B.protection_blocks(r, with_stats=False))
        out.suggestions = ["What is protected in this copy?", "Can I still join the tables?", "Give me their names and phone numbers"]
        return out
    r = tb.protection()
    c, v, p = r["counts"], r["validation"], r["policy"]
    protected = sum(n for m, n in c.items() if m != "RETAIN")
    if s.has(r"join", r"link", r"relat", r"connect"):
        keys = [x for x in r["rows"] if x["column"] == "subscriber_id"]
        text = (f"Yes. `subscriber_id` is hashed, not masked, in all {len(keys)} tables. A keyed hash gives the same token for the same "
                "subscriber every time, so the tables join exactly as before; the token just cannot be turned back into the ID. "
                "Mask the key instead and every join here would stop working.")
        return Answer(text, intent="protection", suggestions=["What is in the customer graph?", "What is protected in this copy?",
                                                              "How good is the churn model?"]).add(
            B.table(r["columns"], keys, title="The join key in every table"))
    if s.has(r"anonym", r"safe", r"risk", r"complian", r"pdpl", r"gdpr", r"legal", r"secure", r"trust"):
        text = (f"It is protected, not anonymous, and I would not call it risk-free. {protected} of {len(r['rows'])} columns are hashed, masked or "
                f"encrypted, {v['passed']} of {v['total']} checks passed before it was written, and no direct identifier is readable. "
                "What remains readable (plan, region, tenure, spend, usage) could in principle narrow down a person when combined, "
                "which is why the Protect side measures that risk and why turning tokens back into people needs approval.")
    elif s.has(r"approv", r"signed", r"sign-off", r"who allowed", r"authori[sz]"):
        text = (f"{p['approved_by']} approved protection plan v{p['version']} for this copy on {str(p['approved_at'])[:10]}. "
                f"Nothing was written before that approval, and {v['passed']} of {v['total']} checks passed on the output first.")
    elif s.has(r"\bkeys?\b", r"kms", r"rotat"):
        k = r["key_ids"]
        text = (f"This copy was written with encryption key `{k.get('encryption')}` and hashing key `{k.get('pseudonym')}`. I know the key ids "
                "because they are in the data passport; I do not have the keys, and nothing on this side does. They stay on-prem.")
    elif s.has(r"check", r"validat", r"verif", r"test"):
        text = (f"{v['passed']} of {v['total']} checks passed on the output before it was written: the protected tables were re-scanned "
                "for anything still readable, row counts and joins were compared with the source, and every encrypted value was "
                "confirmed to open with the key. A failed check blocks the write.")
    else:
        text = (f"This copy has {len(r['tables'])} tables and {len(r['rows'])} columns: "
                + _join([f"{c[m]} {w}" for m, w in (("HASH", "hashed"), ("MASK", "masked"), ("ENCRYPT", "encrypted"),
                                                    ("MIXED", "free text cleaned in place"), ("RETAIN", "kept readable")) if c.get(m)])
                + f". {p['approved_by']} approved the plan and {v['passed']} of {v['total']} checks passed before anything was written. "
                  "I read this copy only: no source, no keys.")
    out = Answer(text, intent="protection").add(B.protection_blocks(r))
    out.suggestions = ["Can I still join the tables?", "How is the email column protected?", "Did protecting the data hurt the model?"]
    return out


def a_utility(tb: Toolbox, s: Slots) -> Answer:
    """Did protection cost the analysis anything?"""
    m = tb.churn_model()
    p = tb.protection()
    f = m["facts"]
    used = m["features"]
    protected = [x for x in p["rows"] if x["method"] != "RETAIN"]
    text = (f"Not here. The model uses {len(used)} features and none of them is an identifier: a name, a phone number or an ID "
            f"tells you nothing about why someone leaves. {len(protected)} columns were protected and the model still reaches an AUC of "
            f"**{f['auc']:.3f}**. Two things made that possible: the subscriber key was hashed rather than masked, so the five tables "
            "still join, and date of birth kept its year, so age survives.")
    if m["missing"]:
        text += f" What was lost: {_join([x['label'].lower() + ' (' + x['reason'] + ')' for x in m['missing'][:3]])}."
    else:
        text += " Mask the key instead, or the churn label, and this model could not be trained; the screen would say so."
    out = Answer(text, intent="utility").add(
        B.table([{"key": "label", "label": "Model input", "format": "text"}, {"key": "source", "label": "Comes from", "format": "code"},
                 {"key": "how", "label": "How", "format": "wrap"}], used, title="What the model reads"))
    out.suggestions = ["How good is the churn model?", "What is protected in this copy?", "Can I still join the tables?"]
    return out


def a_bigquery(tb: Toolbox, s: Slots) -> Answer:
    m = tb.churn_model()
    seg = tb.segments()
    text = ("Nothing on this screen ran on BigQuery: the models were trained here, with scikit-learn, on the local protected copy. "
            "Below is the same work written for BigQuery: one view that joins the five tables on the hashed key, the churn model "
            "in BigQuery ML, and the segments. Load the protected tables and these statements should need no change beyond the dataset name; "
            "they have not been executed from here.")
    out = Answer(text, intent="bigquery").add(B.code(m["code"], "Features and churn model · BigQuery ML · not executed"),
                                              B.code(seg["code"], "Segments · BigQuery ML · not executed"))
    out.suggestions = ["How good is the churn model?", "What is in the customer graph?", "What is protected in this copy?"]
    return out


def a_help(tb: Toolbox, s: Slots) -> Answer:
    r = tb.protection()
    rows = sum(t["rows"] for t in r["tables"])
    text = (f"I read the protected copy: {len(r['tables'])} tables, {B.n(rows)} rows, joined on a hashed subscriber key. From it I can "
            "measure churn and break it down, explain what drives it, score who is likely to leave next, size the revenue at risk, "
            "group subscribers into segments, follow tickets, usage and payments over time, walk the customer graph, and tell you "
            "exactly how each column was protected. I cannot tell you who anyone is.")
    return Answer(text, intent="help", suggestions=STARTERS[:4]).add(
        B.stats([(t["name"].replace("_", " ").capitalize(), B.n(t["rows"]), "rows") for t in r["tables"]]))


def a_unknown(tb: Toolbox, s: Slots) -> Answer:
    return Answer("I couldn't map that to something I can compute. I answer with rules, not a language model, so I cover a fixed "
                  "range: churn and what drives it, who is at risk, revenue at risk, segments, trends in tickets, usage and payments, "
                  "the customer graph, and how the data is protected. Try one of these.",
                  intent="unknown", suggestions=STARTERS[:5])


STARTERS = [
    "Why are customers leaving?",
    "Who is most likely to churn next?",
    "How much revenue is at risk, by plan?",
    "Segment the customers and tell me what to do",
    "Which devices sit behind the most tickets?",
    "Give me their names and phone numbers",
    "Do dropped calls lead to churn?",
    "How good is the churn model?",
    "Did protecting the data hurt the model?",
]


# ───────────────────────── routing ─────────────────────────

# subjects a follow-up such as "what about Doha?" can be re-run for with a new filter
FILTERABLE = {"overview", "by_dim", "drivers", "at_risk", "revenue", "count", "feature"}
FOLLOW = re.compile(r"^\s*(and|what about|how about|same for|now|then|ok(ay)?|also|only|just)\b", re.I)


def route(s: Slots, question: str) -> str:
    h = s.has
    churny = h(r"churn", r"\bleav", r"\bleft\b", r"attrition", r"cancel", r"retention", r"\blose\b", r"\blost\b", r"\blosing\b")
    if wants_identity(question):
        return "identity"
    if h(r"hurt the model", r"cost (us|the model|accuracy)", r"lose (accuracy|signal|value)", r"still useful", r"utility",
         r"protect\w* .{0,30}(hurt|affect|damage|reduce|break)", r"(without|despite) (the )?(names|pii|identifiers)"):
        return "utility"
    if h(r"bigquery", r"\bbqml\b", r"big query", r"\bsql\b", r"google cloud", r"\bgcp\b", r"vertex"):
        return "bigquery"
    if h(r"protect", r"\bmask", r"\bhash", r"encrypt", r"anonym", r"pseudonym", r"\bkms\b", r"\bapprov", r"passport", r"\bpii\b",
         r"\bkeys?\b(?!\s+(drivers?|factors?|reasons?|insights?|metrics?|findings?|takeaways?|things?|points?|segments?|numbers?|kpis?))",
         r"sensitive", r"privacy", r"complian", r"\bpdpl\b", r"\bgdpr\b", r"can (i|we|you) (still )?join",
         r"is (it|this|the data) safe", r"what can you see", r"what do you see", r"how many checks", r"checks? (passed|ran|were)",
         r"(validation|quality) checks?", r"\bvalidated?\b", r"\bvalidation\b"):
        return "protection"
    if h(r"how good", r"accura", r"\bauc\b", r"\blift\b", r"precision", r"recall", r"trust (the|this) model", r"which model",
         r"what model", r"how (was|is) (the|this) model", r"model (quality|performance|card)", r"cross-?valid", r"reliab",
         r"how (do|did) you (predict|score|know)", r"confiden"):
        return "model"
    if s.token or h(r"\bgraph\b", r"connected to", r"neighbou?r", r"linked to", r"\bpaths?\b", r"failed payment and",
                    r"device.{0,30}ticket", r"ticket.{0,30}device", r"repeat tickets", r"raised the most"):
        return "graph"
    if h(r"what should", r"what (can|do) we do", r"recommend", r"next best", r"retention (plan|strategy|campaign|offer)",
         r"how (do|can|should) we (reduce|stop|prevent|fix|keep|retain|save)", r"\bactions?\b", r"\bstrateg", r"what to do", r"offer them",
         r"\bplays?\b", r"priorit"):
        return "actions"
    if s.dim and h(r"revenue", r"expected loss", r"money", r"\bqar\b", r"value at risk"):
        return "revenue"
    if h(r"segment", r"cluster", r"persona", r"types? of (customer|subscriber)", r"group (the|our) (customer|subscriber)"):
        return "segments"
    if s.pair and (h(r"compar", r"\bvs\.?\b", r"versus", r"differ", r"against", r"\bor\b", r"between") or churny):
        return "compare"
    if h(r"revenue", r"\bmoney\b", r"\bqar\b", r"how much .{0,40}(risk|lose|loss|cost|worth)", r"value at risk", r"financial",
         r"expected loss", r"\bworth\b") and not h(r"per month\b.{0,10}$") or h(r"revenue at risk"):
        if not h(r"over time", r"trend", r"by month", r"monthly bill", r"billed"):
            return "revenue"
    if h(r"over time", r"\btrend", r"per month", r"by month", r"monthly", r"month by month", r"timeline", r"each month",
         r"this year", r"history of", r"seasonal"):
        return "trend"
    if h(r"at[- ]risk", r"likely to (churn|leave|cancel)", r"going to (churn|leave|cancel)", r"will (churn|leave|cancel)",
         r"about to (churn|leave)", r"high[- ]risk", r"who should we (call|contact|target|save)", r"\bnext\b.{0,20}(churn|leave)",
         r"(churn|leave) next", r"highest risk", r"most at risk", r"risk(iest)? (customers?|subscribers?)", r"who (is|are) .{0,30}risk",
         r"score (the )?(customers?|subscribers?)", r"propensity", r"predict") or (s.min_risk is not None) or \
            (s.top and h(r"risk", r"churn", r"leave")):
        if h(r"distribution", r"histogram", r"spread"):
            return "distribution"
        return "at_risk"
    if h(r"distribution", r"histogram", r"spread of") and h(r"risk", r"score", r"probab"):
        return "distribution"
    if h(r"what (do|are) (customers|subscribers|people) complain", r"ticket (categor|type|topic|reason)", r"categor",
         r"network type", r"payment (method|status)", r"how (do|did) (they|customers|subscribers) pay", r"device models?",
         r"which (phones|devices|handsets)", r"operating system", r"most common (device|phone|ticket|complaint)",
         r"5g (vs|versus|or|and) 4g", r"by network"):
        return "events"
    if s.dim and (churny or h(r"risk", r"\bby\b", r"\bper\b", r"across", r"which", r"highest", r"lowest", r"worst", r"best", r"break")):
        return "by_dim"
    if h(r"\bwhy\b", r"driver", r"\bdrives?\b", r"\bcauses?\b", r"reasons?", r"factors?", r"what matters", r"what predicts",
         r"explain", r"behind (the )?churn", r"root cause", r"what makes", r"sets? (them|it) apart", r"different about"):
        if s.feature and s.feature not in ("plan", "region") and not h(r"\bwhy\b"):
            return "feature"
        return "drivers"
    if s.feature and (churny or h(r"affect", r"impact", r"matter", r"correlat", r"influenc", r"effect", r"lead to", r"related",
                                  r"relationship", r"\bdoes\b", r"\bdo\b", r"\blink")):
        return "feature"
    if h(r"how many", r"\bcount\b", r"number of") and (s.filters or h(r"customer", r"subscriber")):
        if h(r"ticket", r"bills?\b", r"payments?", r"devices?", r"sessions?", r"usage") and not s.filters:
            return "events"
        return "count"
    if churny or h(r"overview", r"summary", r"summar", r"headline", r"\bkpis?\b", r"what('s| is) happening", r"big picture",
                   r"tell me about (the|our) (customers?|subscribers?|base|data)", r"how are we doing", r"health"):
        return "by_dim" if s.dim else "overview"
    if h(r"ticket", r"complain", r"dropped", r"usage", r"payments?", r"bills?\b", r"device", r"network"):
        return "events"
    if h(r"what can you", r"\bhelp\b", r"what do you (know|have)", r"what data", r"what tables", r"who are you", r"how do you work",
         r"^ ?(hi|hello|hey)\b", r"capabilit"):
        return "help"
    if s.top or h(r"to (call|contact|target|save|retain|win back)", r"\bcampaign"):
        return "at_risk"
    if s.filters:
        return "count"
    return "unknown"


def run(tb: Toolbox, question: str, context: dict | None = None) -> Answer:
    s = read(tb, question)
    intent = route(s, question)
    prev = context or {}
    # a follow-up: "and by region?", "what about Doha?", "only prepaid" inherit the previous subject and filters
    follow = bool(prev.get("intent")) and (FOLLOW.search(question) is not None or len(question.split()) <= 4
                                           or re.search(r"\b(them|they|those|these|that group|it)\b", s.text) is not None)
    if follow:
        for k, v in (prev.get("filters") or {}).items():
            s.filters.setdefault(k, v)
        if intent in ("unknown", "count", "by_dim", "overview") and prev["intent"] in HANDLERS:
            carried = prev["intent"]
            if intent == "by_dim" and carried in ("overview", "count", "by_dim", "drivers", "feature", "compare", "segments"):
                intent = "by_dim"
            elif intent == "by_dim" and carried == "revenue":
                intent = "revenue"
            elif intent in ("unknown", "count") and carried in FILTERABLE:
                intent = carried
                s.feature = s.feature or prev.get("feature")
                s.dim = s.dim or prev.get("dim")
                s.top = s.top or prev.get("top")
        if prev["intent"] == "at_risk" and s.dim and intent in ("by_dim", "segments", "count", "unknown") \
                and re.search(r"\b(they|them|those|these)\b", s.text):
            intent = "by_dim"
            s.filters["min_risk"] = prev.get("min_risk") if prev.get("min_risk") is not None else 0.5
        if intent == "identity":
            s.top = s.top or prev.get("top")
            s.min_risk = s.min_risk if s.min_risk is not None else prev.get("min_risk")
    try:
        if intent == "graph":
            out = a_graph(tb, s, question)
        elif intent in ("trend", "events"):
            out = a_events(tb, s, trend=intent == "trend")
        else:
            out = HANDLERS[intent](tb, s)
    except ToolError as exc:
        out = Answer(str(exc), intent=intent, suggestions=STARTERS[:3])
    asked = re.sub(r"\W+", " ", question.lower()).strip()
    out.suggestions = [x for x in out.suggestions if x and re.sub(r"\W+", " ", x.lower()).strip() != asked]
    if out.intent != "unknown":
        out.suggestions = out.suggestions[:3]
    out.context = {"intent": out.intent, "filters": {k: v for k, v in s.filters.items()}, "dim": s.dim,
                   "feature": s.feature, "top": s.top, "min_risk": s.min_risk}
    return out


HANDLERS = {
    "overview": a_overview, "by_dim": a_by_dim, "drivers": a_drivers, "feature": a_feature, "at_risk": a_at_risk,
    "revenue": a_revenue, "segments": a_segments, "actions": a_actions, "model": a_model, "distribution": a_distribution,
    "compare": a_compare, "count": a_count, "identity": a_identity, "protection": a_protection, "utility": a_utility,
    "bigquery": a_bigquery, "help": a_help, "unknown": a_unknown,
}
