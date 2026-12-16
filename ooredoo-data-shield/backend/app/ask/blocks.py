"""Turning a tool result into what the screen draws: figures, a chart, a table, a graph, an action.

Both planners use this, so an answer looks the same whether rules or a model chose the tools. The chart
form follows the job of the data: ordered bands and months read left to right (columns, a line), named
groups are ranked (horizontal bars), and a single number is a figure, not a chart.
"""
from __future__ import annotations

from .tools import DIMENSIONS, ORDERED


def pct(x, digits: int = 1) -> str:
    return "n/a" if x is None else f"{x * 100:.{digits}f}%"


def qar(x) -> str:
    return "n/a" if x is None else f"QAR {x:,.0f}"


def n(x) -> str:
    return "n/a" if x is None else f"{x:,.0f}"


def fmt(value, kind: str) -> str:
    if value is None:
        return "n/a"
    if kind == "pct":
        return pct(value)
    if kind == "qar":
        return qar(value)
    if kind == "int":
        return n(value)
    if kind == "num2":
        return f"{value:,.2f}"
    if kind in ("num1", "auto"):
        return f"{value:,.1f}"
    return str(value)


def stats(items: list[tuple]) -> dict:
    return {"type": "stats", "items": [{"label": i[0], "value": i[1], "sub": i[2] if len(i) > 2 else None}
                                       for i in items if i[1] not in (None, "n/a")]}


def chart(form: str, title: str, data: list[dict], y: list[dict], *, subtitle: str | None = None,
          reference: dict | None = None, note: str | None = None, x: str = "label") -> dict:
    return {"type": "chart", "form": form, "title": title, "subtitle": subtitle, "x": x, "y": y, "data": data,
            "reference": reference, "note": note}


def table(columns: list[dict], rows: list[dict], *, title: str | None = None, note: str | None = None) -> dict:
    return {"type": "table", "title": title, "columns": columns, "rows": rows, "note": note}


def note(text: str, tone: str = "info") -> dict:
    return {"type": "note", "tone": tone, "text": text}


def code(step_code: dict | None, title: str | None = None) -> dict | None:
    if not step_code:
        return None
    return {"type": "code", "title": title or step_code["label"], "lang": step_code["lang"], "text": step_code["text"]}


def reid_action(result: dict) -> dict:
    count = result["count"]
    return {"type": "action", "kind": "reid", "count": count, "cohort": result["cohort"],
            "title": f"Send {count:,} token{'s' if count != 1 else ''} on-prem for re-identification",
            "text": "The list leaves here as tokens. The Privacy Office approves or refuses it on the Protect side; "
                    "names and numbers are resolved there, from the source, and never come back to this copy."}


def _small_groups(rows: list[dict], key: str = "subscribers", floor: int = 100) -> str | None:
    small = [r["label"] for r in rows if r.get(key) is not None and r[key] < floor]
    if not small:
        return None
    return f"Small group{'s' if len(small) > 1 else ''} ({', '.join(small[:3])}{'…' if len(small) > 3 else ''}): " \
           f"under {floor} subscribers, so the rate moves a lot by chance."


def subscribers_blocks(r: dict, metric: str | None = None, reference: dict | None = None) -> list[dict]:
    cols = {c["key"]: c for c in r["columns"]}
    if not r["group_by"]:
        row = r["rows"][0]
        scope = "; ".join(r["filters"]) if r["filters"] else None
        return [stats([(cols[k]["label"], fmt(row[k], cols[k]["format"]), scope if i == 0 else None)
                       for i, k in enumerate(r["metrics"])])]
    key = metric or next((k for k in r["metrics"] if k not in ("subscribers", "share")), r["metrics"][0])
    dim = r["group_by"]
    form = "bar" if dim in ORDERED else "hbar"
    title = f"{cols[key]['label']} by {DIMENSIONS[dim].lower()}"
    out = [chart(form, title, r["rows"], [{"key": key, "label": cols[key]["label"], "format": cols[key]["format"]}],
                 subtitle="; ".join(r["filters"]).capitalize() if r["filters"] else f"{r['total']:,} subscribers",
                 reference=reference, note=_small_groups(r["rows"]) if key in ("churn_rate", "avg_risk") else None)]
    if len(r["metrics"]) > 1:
        out.append(table(r["columns"], r["rows"]))
    return out


def feature_blocks(r: dict) -> list[dict]:
    form = "hbar" if r["feature"] in ("plan", "region") else "bar"
    return [chart(form, f"Churn rate by {r['label'].lower()}", r["rows"],
                  [{"key": "churn_rate", "label": "Churn rate", "format": "pct"}],
                  subtitle=f"{r['source']} · {r['how']}",
                  reference={"value": r["base_rate"], "label": f"Everyone {pct(r['base_rate'])}"},
                  note=_small_groups(r["rows"], "customers"))]


def drivers_blocks(r: dict) -> list[dict]:
    return [chart("hbar", "What the churn model leans on", r["rows"],
                  [{"key": "importance", "label": "Share of the model's signal", "format": "pct"}],
                  subtitle="Permutation importance on a held-out 30% of subscribers",
                  note="Importance says what helps the model rank subscribers. It does not show cause.")]


def model_blocks(r: dict) -> list[dict]:
    f = r["facts"]
    out = [stats([("AUC", f"{f['auc']:.3f}", "5-fold cross-validation"),
                  ("Lift in the top tenth", f"{f['lift_top_decile']:.1f}×", f"{pct(f['precision_top_decile'], 0)} of them churned"),
                  ("Churners in the top fifth", pct(f["captured_top_2_deciles"], 0), "of all who churned"),
                  ("Trained on", f"{f['rows']:,}", f"{f['positives']:,} churned")]),
           chart("bar", "Churn rate by tenth of predicted risk",
                 [{"label": f"{g['decile']}", **g} for g in r["gains"]],
                 [{"key": "churn_rate", "label": "Churn rate", "format": "pct"}],
                 subtitle="1 is the tenth the model scored highest. Scores are out-of-fold.",
                 reference={"value": f["base_rate"], "label": f"Everyone {pct(f['base_rate'])}"}),
           table([{"key": "name", "label": "Candidate", "format": "text"},
                  {"key": "auc", "label": "AUC", "format": "num3"},
                  {"key": "average_precision", "label": "Average precision", "format": "num3"},
                  {"key": "brier", "label": "Brier score", "format": "num3"},
                  {"key": "chosen", "label": "", "format": "chosen"}], r["candidates"])]
    return out


def risk_blocks(r: dict) -> list[dict]:
    b = {x["id"]: x for x in r["bands"]}
    return [stats([("High risk", n(b["high"]["customers"]), "50% or more"),
                   ("Medium risk", n(b["medium"]["customers"]), "25% to 50%"),
                   ("Low risk", n(b["low"]["customers"]), "under 25%")]),
            chart("bar", "Active subscribers by predicted risk", r["rows"],
                  [{"key": "customers", "label": "Active subscribers", "format": "int"}],
                  subtitle="Probability of churn from the model, in bands of ten points")]


def segments_blocks(r: dict, metric: str = "churn_rate") -> list[dict]:
    label = {"churn_rate": "Churn rate", "expected_loss": "Expected monthly loss", "customers": "Subscribers"}[metric]
    kind = {"churn_rate": "pct", "expected_loss": "qar", "customers": "int"}[metric]
    rows = [{"label": s["name"], **{k: s[k] for k in ("customers", "churn_rate", "avg_spend", "expected_loss")}}
            for s in r["rows"]]
    if metric != "churn_rate":
        rows.sort(key=lambda x: -(x[metric] or 0))
    return [chart("hbar", f"{label} by segment", rows, [{"key": metric, "label": label, "format": kind}],
                  subtitle=f"{r['k']} segments from k-means on behaviour"),
            table([{"key": "name", "label": "Segment", "format": "text"},
                   {"key": "customers", "label": "Subscribers", "format": "int"},
                   {"key": "churn_rate", "label": "Churn rate", "format": "pct"},
                   {"key": "expected_loss", "label": "Expected monthly loss", "format": "qar"},
                   {"key": "play", "label": "Suggested play", "format": "wrap"}], r["rows"], note=r["play_note"])]


def at_risk_blocks(r: dict, action: bool = True) -> list[dict]:
    shown = len(r["rows"])
    out = [stats([("Subscribers", n(r["count"]), "active, as tokens"),
                  ("Average risk", pct(r["avg_risk"], 0)),
                  ("Their monthly spend", qar(r["monthly_spend"])),
                  ("Expected monthly loss", qar(r["expected_loss"]), "spend × risk")]),
           table(r["columns"], r["rows"],
                 note=(f"Showing the {shown} highest of {r['count']:,}. " if r["count"] > shown else "")
                      + "Each row is a token, not a person. What stands out compares the subscriber with the typical one.")]
    if action and r["count"]:
        out.append(reid_action(r))
    return out


def events_blocks(r: dict) -> list[dict]:
    y = [{"key": r["measure"], "label": r["measure_label"], "format": r["format"]}]
    if r["group_by"] == "month":
        return [chart("line", f"{r['measure_label']} by month", r["rows"], y, subtitle=r["source"],
                      note=(f"{', '.join(r['partial_months'])} left out: only part of the month is in the data."
                            if r["partial_months"] else None))]
    return [chart("hbar", f"{r['measure_label']} by {r['group_by'].replace('_', ' ')}", r["rows"], y, subtitle=r["source"])]


def graph_blocks(r: dict) -> list[dict]:
    out = []
    if r.get("graph") and r["graph"].get("nodes"):
        out.append({"type": "graph", "graph": r["graph"], "focus": r["focus"], "caption": r["caption"]})
    t = r.get("table")
    if t and t.get("rows"):
        cols = [{"key": f"c{i}", "label": c, "format": "method" if t.get("methods") and i == len(t["columns"]) - 1 else "text"}
                for i, c in enumerate(t["columns"])]
        out.append(table(cols, [{f"c{i}": v for i, v in enumerate(row)} for row in t["rows"]]))
    return out


def protection_blocks(r: dict, with_stats: bool = True) -> list[dict]:
    order = ["HASH", "MASK", "ENCRYPT", "MIXED", "REDACT", "RETAIN"]
    words = {"HASH": "Hashed", "MASK": "Masked", "ENCRYPT": "Encrypted", "MIXED": "Mixed text", "REDACT": "Removed",
             "RETAIN": "Kept readable"}
    out = []
    if with_stats and len(r["rows"]) > 3:
        out.append(stats([(words[m], n(r["counts"][m]), "columns") for m in order if r["counts"].get(m)]))
    out.append(table(r["columns"], r["rows"]))
    return out


def for_result(r: dict) -> list[dict]:
    """The default way to show one tool result."""
    kind = r.get("kind")
    if kind == "subscribers":
        return subscribers_blocks(r)
    if kind == "profile":
        return [table(r["columns"], r["rows"][:8], title="Compared with everyone")]
    if kind == "model":
        return model_blocks(r)
    if kind == "drivers":
        return drivers_blocks(r)
    if kind == "feature":
        return feature_blocks(r)
    if kind == "risk_distribution":
        return risk_blocks(r)
    if kind == "segments":
        return segments_blocks(r)
    if kind == "at_risk":
        return at_risk_blocks(r)
    if kind == "events":
        return events_blocks(r)
    if kind == "graph":
        return graph_blocks(r)
    if kind == "protection":
        return protection_blocks(r)
    return []
