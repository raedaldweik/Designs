"""What the analyst assistant can do.

Every tool here reads one of two things: the protected copy (through ``lake``, ``ml`` and ``graph``) or
the record of how that copy was made (the data passport). There is no tool that opens a source, holds a
key or returns an identifier, so no planner, rules or model, can be talked into producing one.

Each call is timed and recorded; the screen shows that record as the assistant's working.
"""
from __future__ import annotations

import math
import time
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from .. import graph as graph_mod
from .. import lake, ml, passport
from ..graph import Ctx, short

# ───────────────────────── vocabulary ─────────────────────────

DIMENSIONS = {
    "plan": "Plan", "plan_family": "Plan family", "region": "Region", "segment": "Segment", "tenure_band": "Tenure",
    "age_band": "Age",
    "risk_band": "Risk band", "status": "Status", "tickets_band": "Support tickets",
    "late_band": "Late or failed payments",
}
ORDERED = {  # dimensions whose groups have a natural order (drawn left to right, never re-sorted)
    "tenure_band": ["0–6 months", "7–12 months", "13–24 months", "25–48 months", "49+ months"],
    "age_band": ["Under 25", "25–34", "35–44", "45–54", "55+"],
    "risk_band": ["High", "Medium", "Low"],
    "tickets_band": ["0", "1", "2", "3+"],
    "late_band": ["0", "1", "2+"],
    "status": ["Active", "Churned"],
}
BASE_METRICS = {
    "subscribers": ("Subscribers", "int"),
    "share": ("Share of subscribers", "pct"),
    "churn_rate": ("Churn rate", "pct"),
    "churned": ("Churned", "int"),
    "active": ("Active", "int"),
    "avg_risk": ("Average risk", "pct"),
    "high_risk": ("High risk", "int"),
    "monthly_spend": ("Monthly spend", "qar"),
    "expected_loss": ("Expected monthly loss", "qar"),
}
EVENTS = {
    # table → (label, date column, {measure: (label, format, sql, columns it needs)}, {group: column})
    "tickets": ("support_tickets", "created_at", {
        "tickets": ("Tickets", "int", "COUNT(*)", ()),
        "avg_resolution_hours": ("Average hours to resolve", "num1", "AVG(resolution_hours)", ("resolution_hours",)),
        "avg_satisfaction": ("Average satisfaction", "num2", "AVG(satisfaction_score)", ("satisfaction_score",)),
    }, {"category": "category"}),
    "usage": ("network_usage", "usage_date", {
        "sessions": ("Usage records", "int", "COUNT(*)", ()),
        "avg_dropped_calls": ("Average dropped calls", "num2", "AVG(dropped_calls)", ("dropped_calls",)),
        "avg_data_gb": ("Average data, GB", "num2", "AVG(data_gb)", ("data_gb",)),
        "avg_voice_minutes": ("Average voice minutes", "num1", "AVG(voice_minutes)", ("voice_minutes",)),
    }, {"network_type": "network_type", "region": "region"}),
    "billing": ("billing_transactions", "billing_date", {
        "bills": ("Bills", "int", "COUNT(*)", ()),
        "late_share": ("Late or failed share", "pct",
                       "AVG(CASE WHEN payment_status != 'Paid' THEN 1.0 ELSE 0.0 END)", ("payment_status",)),
        "amount": ("Billed, QAR", "qar", "SUM(amount_qar)", ("amount_qar",)),
        "avg_amount": ("Average bill, QAR", "qar", "AVG(amount_qar)", ("amount_qar",)),
    }, {"payment_status": "payment_status", "payment_method": "payment_method"}),
    "devices": ("device_inventory", "activation_date", {
        "devices": ("Devices", "int", "COUNT(*)", ()),
    }, {"device_model": "device_model", "os": "os"}),
}


class ToolError(Exception):
    """A tool was asked for something it cannot do. The message is safe to show and to hand to a model."""


def metric_info(key: str) -> tuple[str, str]:
    if key in BASE_METRICS:
        return BASE_METRICS[key]
    if key.startswith("avg_") and key[4:] in lake.FEATURE and lake.FEATURE[key[4:]].kind == "num":
        f = lake.FEATURE[key[4:]]
        unit = f" ({f.unit})" if f.unit and f.unit not in ("QAR", "%") else ""
        fmt = "qar" if f.unit == "QAR" else "num1"
        return f"Average {f.label.lower()}{unit}", fmt
    raise ToolError(f"Unknown metric “{key}”.")


def _clean(x):
    if x is None:
        return None
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (float, np.floating)):
        x = float(x)
        return None if math.isnan(x) or math.isinf(x) else round(x, 4)
    return x


@dataclass
class Step:
    tool: str
    title: str
    args: dict
    summary: str = ""
    ms: int = 0
    ok: bool = True
    code: dict | None = None      # {"lang", "label", "text"}: the same step as BigQuery SQL / GQL, not executed

    def as_dict(self) -> dict:
        return {"tool": self.tool, "title": self.title, "args": self.args, "summary": self.summary, "ms": self.ms,
                "ok": self.ok, "code": self.code}


@dataclass
class Toolbox:
    ctx: Ctx
    steps: list[Step] = field(default_factory=list)
    results: dict[str, dict] = field(default_factory=dict)

    # ── plumbing ──

    def _record(self, tool: str, title: str, args: dict, fn):
        t0 = time.perf_counter()
        step = Step(tool, title, {k: v for k, v in args.items() if v not in (None, [], {}, "")})
        self.steps.append(step)
        try:
            out = fn()
        except ToolError as exc:
            step.ok, step.summary = False, str(exc)
            step.ms = int((time.perf_counter() - t0) * 1000)
            raise
        step.ms = int((time.perf_counter() - t0) * 1000)
        step.summary = out.get("summary", "")
        step.code = out.get("code")
        out["result_id"] = f"r{len(self.results) + 1}"
        self.results[out["result_id"]] = out
        return out

    # ── the subscriber table: one row per token, with the model's outputs alongside ──

    def frame(self) -> pd.DataFrame:
        def build() -> pd.DataFrame:
            state = ml.churn_state(self.ctx)
            df = state["frame"].copy() if "frame" in state else lake.customers(self.ctx)[0]
            seg = ml.segment_state(self.ctx)
            if seg.get("segment_of") is not None:
                names = {s["id"]: s["name"] for s in seg["summary"]["segments"]}
                df["segment"] = seg["segment_of"].reindex(df.index).map(names)
            if lake.LABEL in df:
                df["status"] = np.where(df[lake.LABEL] == 1, "Churned", "Active")
            if "plan" in df:
                df["plan_family"] = df["plan"].str.split().str[0]
            if "tenure" in df:
                df["tenure_band"] = pd.cut(df["tenure"], [-1, 6, 12, 24, 48, 10_000], labels=ORDERED["tenure_band"]).astype("string")
            if "age" in df:
                df["age_band"] = pd.cut(df["age"], [0, 24, 34, 44, 54, 200], labels=ORDERED["age_band"]).astype("string")
            if "risk" in df and "status" in df:
                band = np.where(df["risk"] >= ml.HIGH, "High", np.where(df["risk"] >= ml.MEDIUM, "Medium", "Low"))
                df["risk_band"] = pd.Series(band, index=df.index).where(df["status"] == "Active")
            if "tickets" in df:
                df["tickets_band"] = df["tickets"].clip(upper=3).astype(int).astype(str).replace({"3": "3+"})
            if "late_payments" in df:
                df["late_band"] = df["late_payments"].clip(upper=2).astype(int).astype(str).replace({"2": "2+"})
            return df
        return lake.cached(self.ctx, "ask_frame", build)

    def values(self, dim: str) -> list[str]:
        df = self.frame()
        if dim not in df:
            return []
        return sorted({str(v) for v in df[dim].dropna().unique()})

    def has_model(self) -> bool:
        return "risk" in self.frame()

    def churn(self) -> dict:
        return ml.churn_state(self.ctx)["summary"]

    # ── filters ──

    def _apply(self, df: pd.DataFrame, filters: dict | None) -> tuple[pd.DataFrame, list[str], list[str]]:
        """Returns the filtered frame, a readable description of each filter and its SQL form."""
        said, sql = [], []
        for key, value in (filters or {}).items():
            if value in (None, "", []):
                continue
            if key in ("plan", "plan_family", "region", "segment", "status", "tenure_band", "age_band", "risk_band"):
                if key not in df:
                    raise ToolError(f"{DIMENSIONS.get(key, key)} is not readable in this copy.")
                wanted = [str(v) for v in (value if isinstance(value, list) else [value])]
                known = {str(v).lower(): str(v) for v in df[key].dropna().unique()}
                picked: list[str] = []
                for w in wanted:
                    lw = w.lower().strip()
                    if lw in known:
                        picked.append(known[lw])
                    else:
                        near = [v for k, v in known.items() if k.startswith(lw) or lw in k]
                        if not near:
                            raise ToolError(f"No {DIMENSIONS.get(key, key).lower()} called “{w}”. "
                                            f"Known: {', '.join(sorted(known.values()))}.")
                        picked.extend(near)
                picked = sorted(set(picked))
                df = df[df[key].isin(picked)]
                said.append(f"{DIMENSIONS.get(key, key).lower()} {' or '.join(picked)}")
                sql.append(f"{key} IN ({', '.join(repr(p) for p in picked)})")
            elif key[:4] in ("min_", "max_") and (key[4:] == "risk" or key[4:] in lake.FEATURE):
                col = key[4:]
                if col not in df:
                    raise ToolError(f"{col} is not available in this copy.")
                try:
                    v = float(value)
                except (TypeError, ValueError):
                    raise ToolError(f"{key} must be a number.") from None
                if col == "risk" and v > 1:
                    v = v / 100.0
                label = "risk" if col == "risk" else lake.FEATURE[col].label.lower()
                shown = f"{v:.0%}" if col == "risk" else f"{v:g}"
                if key.startswith("min_"):
                    df = df[df[col] >= v]
                    said.append(f"{label} at least {shown}")
                    sql.append(f"{col} >= {v:g}")
                else:
                    df = df[df[col] <= v]
                    said.append(f"{label} at most {shown}")
                    sql.append(f"{col} <= {v:g}")
            else:
                raise ToolError(f"Unknown filter “{key}”. Filters: plan, region, segment, status, "
                                "min_/max_ followed by risk or a feature name.")
        return df, said, sql

    @staticmethod
    def _measure(g: pd.DataFrame, key: str, total: int):
        active = g[g["status"] == "Active"] if "status" in g else g
        if key == "subscribers":
            return len(g)
        if key == "share":
            return len(g) / total if total else None
        if key == "churn_rate":
            return g[lake.LABEL].mean() if lake.LABEL in g and len(g) else None
        if key == "churned":
            return int((g[lake.LABEL] == 1).sum()) if lake.LABEL in g else None
        if key == "active":
            return len(active)
        if key == "avg_risk":
            return active["risk"].mean() if "risk" in g and len(active) else None
        if key == "high_risk":
            return int((active["risk"] >= ml.HIGH).sum()) if "risk" in g else None
        if key == "monthly_spend":
            return active["spend"].sum() if "spend" in g else None
        if key == "expected_loss":
            return (active["spend"] * active["risk"]).sum() if "spend" in g and "risk" in g else None
        col = key[4:]
        return g[col].mean() if col in g and len(g) else None

    # ── tools ──

    def subscribers(self, group_by: str | None = None, metrics: list[str] | None = None,
                    filters: dict | None = None, sort: str | None = None, limit: int | None = None) -> dict:
        """Count and measure subscribers, optionally in groups. Works on tokens; nobody is named."""
        args = {"group_by": group_by, "metrics": metrics, "filters": filters, "sort": sort, "limit": limit}

        def run() -> dict:
            df = self.frame()
            total = len(df)
            keys = list(dict.fromkeys(metrics or ["subscribers", "churn_rate"]))
            infos = [metric_info(k) for k in keys]
            if group_by and group_by not in DIMENSIONS:
                raise ToolError(f"Cannot group by “{group_by}”. Dimensions: {', '.join(DIMENSIONS)}.")
            if group_by and group_by not in df:
                raise ToolError(f"{DIMENSIONS[group_by]} is not readable in this copy.")
            sub, said, where = self._apply(df, filters)
            columns = ([{"key": "label", "label": DIMENSIONS[group_by], "format": "text"}] if group_by else []) + \
                      [{"key": k, "label": lab, "format": fmt} for k, (lab, fmt) in zip(keys, infos)]
            rows = []
            if group_by:
                for label, g in sub.groupby(group_by, observed=True):
                    rows.append({"label": str(label), **{k: _clean(self._measure(g, k, len(sub))) for k in keys}})
                if group_by in ORDERED:
                    order = {v: i for i, v in enumerate(ORDERED[group_by])}
                    rows.sort(key=lambda r: order.get(r["label"], 99))
                else:
                    by = sort if sort in keys else next((k for k in keys if k != "subscribers"), keys[0])
                    rows.sort(key=lambda r: -(r[by] if r[by] is not None else -1e18))
                if limit:
                    rows = rows[:max(1, int(limit))]
            else:
                rows.append({k: _clean(self._measure(sub, k, total)) for k in keys})
            sql_metric = {"subscribers": "COUNT(*)", "churn_rate": "AVG(churned)", "churned": "SUM(churned)",
                          "active": "COUNTIF(churned = 0)", "avg_risk": "AVG(IF(churned = 0, risk, NULL))",
                          "high_risk": f"COUNTIF(churned = 0 AND risk >= {ml.HIGH})",
                          "monthly_spend": "SUM(IF(churned = 0, spend, 0))",
                          "expected_loss": "SUM(IF(churned = 0, spend * risk, 0))",
                          "share": "COUNT(*) / SUM(COUNT(*)) OVER ()"}
            select = ([group_by] if group_by else []) + [
                f"{sql_metric.get(k, f'AVG({k[4:]})')} AS {k}" for k in keys]
            needs_model = any(k in ("avg_risk", "high_risk", "expected_loss") for k in keys) or any("risk" in w for w in where) \
                or group_by in ("segment", "risk_band") or any(w.startswith("segment") for w in where)
            table = f"{self.ctx.dataset}.subscriber_scores" if needs_model else f"{self.ctx.dataset}.subscriber_features"
            text = "SELECT " + ",\n       ".join(select) + f"\nFROM {table}"
            if where:
                text += "\nWHERE " + "\n  AND ".join(where)
            if group_by:
                text += "\nGROUP BY 1\nORDER BY 2 DESC"
            scope = f"{len(sub):,} of {total:,} subscribers" if said else f"{total:,} subscribers"
            return {"kind": "subscribers", "group_by": group_by, "metrics": keys, "columns": columns, "rows": rows,
                    "matched": len(sub), "total": total, "filters": said,
                    "summary": (f"{len(rows)} groups by {DIMENSIONS[group_by].lower()}, " if group_by else "") + scope,
                    "code": {"lang": "sql", "label": "As BigQuery SQL · not executed", "text": text}}

        title = f"Group subscribers by {DIMENSIONS.get(group_by or '', group_by)}".lower().capitalize() if group_by \
            else "Count subscribers"
        return self._record("subscribers", title, args, run)

    def profile(self, filters: dict) -> dict:
        """What is different about a group of subscribers, compared with everyone."""
        def run() -> dict:
            df = self.frame()
            sub, said, _ = self._apply(df, filters)
            if len(sub) < 20:
                raise ToolError(f"Only {len(sub)} subscribers match, too few to compare.")
            rows = []
            for f in lake.FEATURES:
                if f.kind != "num" or f.key not in df or df[f.key].notna().sum() < 20:
                    continue
                a, b, sd = sub[f.key].mean(), df[f.key].mean(), df[f.key].std()
                if pd.isna(a) or pd.isna(b) or not sd:
                    continue
                rows.append({"feature": f.key, "label": f.label, "group": _clean(a), "everyone": _clean(b),
                             "z": _clean((a - b) / sd), "unit": f.unit, "digits": f.digits})
            rows.sort(key=lambda r: -abs(r["z"] or 0))
            facts = {"subscribers": len(sub), "total": len(df),
                     "churn_rate": _clean(sub[lake.LABEL].mean()) if lake.LABEL in sub else None,
                     "overall_churn_rate": _clean(df[lake.LABEL].mean()) if lake.LABEL in df else None,
                     "avg_risk": _clean(sub.loc[sub["status"] == "Active", "risk"].mean()) if "risk" in sub else None}
            return {"kind": "profile", "filters": said, "facts": facts, "rows": rows,
                    "columns": [{"key": "label", "label": "Measure", "format": "text"},
                                {"key": "group", "label": "This group", "format": "auto"},
                                {"key": "everyone", "label": "Everyone", "format": "auto"}],
                    "summary": f"{len(sub):,} subscribers compared with all {len(df):,} on {len(rows)} measures"}
        return self._record("profile", "Compare a group with everyone", {"filters": filters}, run)

    def churn_model(self) -> dict:
        """The churn model: which algorithm won, how good it is, how it was checked."""
        def run() -> dict:
            s = self.churn()
            if not s["available"]:
                raise ToolError(s["reason"])
            m = s["model"]
            return {"kind": "model", "facts": {k: m[k] for k in (
                "name", "validation", "auc", "average_precision", "brier", "holdout_auc", "lift_top_decile",
                "precision_top_decile", "captured_top_2_deciles", "base_rate", "rows", "positives", "seconds")},
                "candidates": m["candidates"], "features": m["features"], "missing": s["features_missing"],
                "gains": s["gains"], "kpis": s["kpis"], "bands": s["bands"], "trained_at": s["trained_at"],
                "summary": f"{m['name']}, AUC {m['auc']:.3f} by 5-fold cross-validation on {m['rows']:,} subscribers",
                "code": {"lang": "sql", "label": "As BigQuery ML · not executed", "text": s["bqml"]["sql"]}}
        return self._record("churn_model", "Read the churn model", {}, run)

    def drivers(self, top: int = 8) -> dict:
        """What the churn model leans on, most important first."""
        def run() -> dict:
            s = self.churn()
            if not s["available"]:
                raise ToolError(s["reason"])
            rows = [{"feature": d["feature"], "label": d["label"], "importance": d["importance"],
                     "direction": d["direction"], "spread": d["spread"], "source": d["source"],
                     "worst": max((b for b in d["bins"] if b["customers"] >= 20 and b["churn_rate"] is not None),
                                  key=lambda b: b["churn_rate"], default=None)}
                    for d in s["drivers"][:max(1, int(top))] if (d["importance"] or 0) > 0]
            return {"kind": "drivers", "rows": rows, "base_rate": s["model"]["base_rate"],
                    "columns": [{"key": "label", "label": "Driver", "format": "text"},
                                {"key": "importance", "label": "Share of the model's signal", "format": "pct"}],
                    "summary": f"{len(rows)} drivers ranked by permutation importance on a held-out 30%"}
        return self._record("drivers", "Rank what drives churn", {"top": top}, run)

    def feature_effect(self, feature: str) -> dict:
        """Observed churn rate along one feature (plan, tenure, dropped calls, …)."""
        def run() -> dict:
            s = self.churn()
            if not s["available"]:
                raise ToolError(s["reason"])
            d = next((d for d in s["drivers"] if d["feature"] == feature), None)
            if not d:
                gone = next((m for m in s["features_missing"] if m["feature"] == feature), None)
                if gone:
                    raise ToolError(f"{gone['label']} is not usable in this copy: {gone['column']} is {gone['reason']}.")
                raise ToolError(f"Unknown feature “{feature}”. Features: {', '.join(x['feature'] for x in s['drivers'])}.")
            rank = [x["feature"] for x in s["drivers"]].index(feature) + 1
            return {"kind": "feature", "feature": feature, "label": d["label"], "unit": d["unit"], "source": d["source"],
                    "how": d["how"], "importance": d["importance"], "rank": rank, "direction": d["direction"],
                    "spread": d["spread"], "rows": d["bins"], "base_rate": s["model"]["base_rate"],
                    "columns": [{"key": "label", "label": d["label"] + (f" ({d['unit']})" if d["unit"] else ""), "format": "text"},
                                {"key": "customers", "label": "Subscribers", "format": "int"},
                                {"key": "churn_rate", "label": "Churn rate", "format": "pct"}],
                    "summary": f"Churn rate across {len(d['bins'])} bands of {d['label'].lower()}"}
        return self._record("feature_effect", "Measure churn along one feature", {"feature": feature}, run)

    def risk_distribution(self) -> dict:
        def run() -> dict:
            s = self.churn()
            if not s["available"]:
                raise ToolError(s["reason"])
            return {"kind": "risk_distribution", "rows": s["risk_histogram"], "bands": s["bands"], "kpis": s["kpis"],
                    "columns": [{"key": "label", "label": "Predicted risk", "format": "text"},
                                {"key": "customers", "label": "Active subscribers", "format": "int"}],
                    "summary": f"{s['kpis']['active']:,} active subscribers in ten risk bands"}
        return self._record("risk_distribution", "Spread of predicted risk", {}, run)

    def segments(self) -> dict:
        """Behavioural segments (k-means) with their churn and a suggested play for each."""
        def run() -> dict:
            s = ml.segment_state(self.ctx)["summary"]
            if not s["available"]:
                raise ToolError(s["reason"])
            return {"kind": "segments", "k": s["k"], "silhouette": s["silhouette"], "tried": s["tried"],
                    "rows": s["segments"], "play_note": s["play_note"],
                    "columns": [{"key": "name", "label": "Segment", "format": "text"},
                                {"key": "customers", "label": "Subscribers", "format": "int"},
                                {"key": "churn_rate", "label": "Churn rate", "format": "pct"},
                                {"key": "avg_spend", "label": "Average spend", "format": "qar"},
                                {"key": "expected_loss", "label": "Expected monthly loss", "format": "qar"}],
                    "summary": f"{s['k']} segments by k-means (silhouette {s['silhouette']})",
                    "code": {"lang": "sql", "label": "As BigQuery ML · not executed", "text": s["bqml"]["sql"]}}
        return self._record("segments", "Group subscribers by behaviour", {}, run)

    def at_risk(self, top: int | None = 20, min_risk: float | None = None, plan: str | None = None,
                region: str | None = None, segment: str | None = None) -> dict:
        """The active subscribers most likely to churn, as tokens, with what stands out about each."""
        args = {"top": top, "min_risk": min_risk, "plan": plan, "region": region, "segment": segment}

        def run() -> dict:
            if min_risk is not None and float(min_risk) > 1:
                mr = float(min_risk) / 100
            else:
                mr = float(min_risk) if min_risk is not None else None
            seg_id = None
            if segment:
                seg = ml.segment_state(self.ctx)["summary"]
                if not seg["available"]:
                    raise ToolError(seg["reason"])
                match = [s for s in seg["segments"] if s["id"] == segment or segment.lower() in s["name"].lower()]
                if not match:
                    raise ToolError(f"No segment called “{segment}”. Segments: {', '.join(s['name'] for s in seg['segments'])}.")
                seg_id = match[0]["id"]
            c = ml.cohort(self.ctx, top=top, min_risk=mr, plan=plan, region=region, segment=seg_id)
            if not c["available"]:
                raise ToolError(c["reason"])
            cohort = {k: v for k, v in {"top": top, "min_risk": mr, "plan": plan, "region": region,
                                        "segment": seg_id}.items() if v is not None}
            return {"kind": "at_risk", "count": c["count"], "avg_risk": c["avg_risk"], "monthly_spend": c["monthly_spend"],
                    "expected_loss": c["expected_loss"], "rows": c["rows"], "cohort": cohort,
                    "columns": [{"key": "short", "label": "Subscriber token", "format": "token"},
                                {"key": "risk", "label": "Risk", "format": "risk"},
                                {"key": "plan", "label": "Plan", "format": "text"},
                                {"key": "region", "label": "Region", "format": "text"},
                                {"key": "tenure", "label": "Tenure", "format": "months"},
                                {"key": "spend", "label": "Spend", "format": "qar"},
                                {"key": "reasons", "label": "What stands out", "format": "list"}],
                    "summary": f"{c['count']:,} active subscribers, by risk; tokens only",
                    "code": {"lang": "sql", "label": "As BigQuery ML · not executed", "text":
                             f"SELECT subscriber_id, risk\nFROM {self.ctx.dataset}.subscriber_scores\nWHERE churned = 0"
                             + (f"\n  AND risk >= {mr:g}" if mr is not None else "")
                             + (f"\n  AND plan = {plan!r}" if plan else "") + (f"\n  AND region = {region!r}" if region else "")
                             + "\nORDER BY risk DESC" + (f"\nLIMIT {int(top)}" if top else "")}}
        return self._record("at_risk", "Score active subscribers", args, run)

    def events(self, table: str, measure: str | None = None, group_by: str = "month") -> dict:
        """Counts and averages over the event tables (tickets, usage, billing, devices), by month or category."""
        args = {"table": table, "measure": measure, "group_by": group_by}

        def run() -> dict:
            if table not in EVENTS:
                raise ToolError(f"Unknown table “{table}”. Tables: {', '.join(EVENTS)}.")
            source, date_col, measures, groups = EVENTS[table]
            if not self.ctx.has(source):
                raise ToolError(f"{source} is not part of this copy.")
            key = measure or next(iter(measures))
            if key not in measures:
                raise ToolError(f"Unknown measure “{key}” for {table}. Measures: {', '.join(measures)}.")
            label, fmt, expr, needs = measures[key]
            for col in needs:
                if not lake.readable(self.ctx, source, col):
                    raise ToolError(f"{source}.{col} is not readable in this copy, so {label.lower()} cannot be computed.")
            if group_by == "month":
                if not lake.readable(self.ctx, source, date_col):
                    raise ToolError(f"{source}.{date_col} is not readable in this copy.")
                gexpr, glabel = f"SUBSTR({date_col}, 1, 7)", "Month"
            elif group_by in groups:
                if not lake.readable(self.ctx, source, groups[group_by]):
                    raise ToolError(f"{source}.{groups[group_by]} is not readable in this copy.")
                gexpr, glabel = groups[group_by], group_by.replace("_", " ").capitalize()
            else:
                raise ToolError(f"Cannot group {table} by “{group_by}”. Options: month, {', '.join(groups)}.")
            sql = (f"SELECT {gexpr} AS label, {expr} AS value, COUNT(*) AS records FROM {self.ctx.t(source)} "
                   f"WHERE {gexpr} IS NOT NULL GROUP BY 1")
            rows = [{"label": str(r[0]), key: _clean(r[1]), "records": int(r[2])} for r in self.ctx.conn.execute(sql)]
            if group_by == "month":
                rows.sort(key=lambda r: r["label"])
                months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
                for r in rows:
                    y, _, m = r["label"].partition("-")
                    if m.isdigit() and 1 <= int(m) <= 12:
                        r["label"] = f"{months[int(m) - 1]} {y}"
                # a first or last month with a sliver of records would read as a cliff: say so, don't draw it
                typical = float(np.median([r["records"] for r in rows])) if rows else 0
                partial = [r["label"] for r in (rows[:1] + rows[-1:]) if typical and r["records"] < 0.4 * typical]
                rows = [r for r in rows if r["label"] not in partial]
            else:
                partial = []
                rows.sort(key=lambda r: -(r[key] if r[key] is not None else -1e18))
                rows = rows[:12]
            bq = (f"SELECT {'FORMAT_DATE(%s, DATE(%s))' % (repr('%Y-%m'), date_col) if group_by == 'month' else gexpr} AS {group_by},\n"
                  f"       {expr.replace('CASE WHEN', 'IF(').replace(' THEN 1.0 ELSE 0.0 END', ', 1, 0)') if 'CASE' in expr else expr} AS {key}\n"
                  f"FROM {self.ctx.dataset}.{source}\nGROUP BY 1\nORDER BY 1")
            return {"kind": "events", "table": table, "source": source, "measure": key, "measure_label": label,
                    "format": fmt, "group_by": group_by, "rows": rows, "partial_months": partial,
                    "columns": [{"key": "label", "label": glabel, "format": "text"},
                                {"key": key, "label": label, "format": fmt},
                                {"key": "records", "label": "Records", "format": "int"}],
                    "summary": f"{label} by {glabel.lower()} over {sum(r['records'] for r in rows):,} rows of {source}",
                    "code": {"lang": "sql", "label": "As BigQuery SQL · not executed", "text": bq}}
        return self._record("events", f"Aggregate {table}", args, run)

    def graph(self, question: str | None = None, intent: str | None = None, subscriber: str | None = None) -> dict:
        """Ask the customer graph: who connects to what. Returns a small graph to draw."""
        args = {"question": question, "intent": intent, "subscriber": subscriber}

        def run() -> dict:
            out = graph_mod.ask({"question": question, "intent": intent, "subscriber": subscriber,
                                 "run_id": self.ctx.run_id})
            if out["intent"] in ("unavailable",):
                raise ToolError(out["answer"])
            g = out.get("graph") or {"nodes": [], "edges": []}
            return {"kind": "graph", "intent": out["intent"], "answer": out["answer"], "table": out.get("table"),
                    "graph": out.get("graph"), "focus": out.get("focus") or [], "caption": out.get("caption"),
                    "summary": f"{len(g['nodes'])} nodes and {len(g['edges'])} relationships from the protected tables",
                    "code": ({"lang": "gql", "label": "As GQL for BigQuery Graph · not executed",
                              "text": out["code"]["text"]} if out.get("code") else None)}
        return self._record("graph", "Query the customer graph", args, run)

    def protection(self, table: str | None = None, column: str | None = None) -> dict:
        """How this copy was protected: method per column, who approved, the checks, the key ids."""
        args = {"table": table, "column": column}

        def run() -> dict:
            p = passport.data_passport(self.ctx.run_id)
            rows = []
            for t in p["tables"]:
                if table and t["name"] != table:
                    continue
                for c in t["columns"]:
                    if column and c["name"] != column:
                        continue
                    rows.append({"table": t["name"], "column": c["name"], "method": c["method"],
                                 "stored_as": c["output_format"].split(" · ", 1)[-1],
                                 "found": ", ".join(i.replace("CUSTOM_", "").replace("_", " ").lower() for i in c["info_types"][:3])
                                          + ("…" if len(c["info_types"]) > 3 else ""),
                                 "joinable": c["joinable"], "reversible": c["reversible"]})
            if not rows:
                raise ToolError("No such table or column in this copy.")
            counts: dict[str, int] = {}
            for r in rows:
                counts[r["method"]] = counts.get(r["method"], 0) + 1
            return {"kind": "protection", "rows": rows, "counts": counts,
                    "tables": [{"name": t["name"], "rows": t["rows"]} for t in p["tables"]],
                    "policy": p["policy"], "validation": p["validation"], "key_ids": p["engine"]["key_ids"],
                    "engine": {k: p["engine"][k] for k in ("encryption", "pseudonym", "masking")},
                    "source": {"name": p["source"]["name"], "classification": p["source"]["classification"]},
                    "columns": [{"key": "table", "label": "Table", "format": "text"},
                                {"key": "column", "label": "Column", "format": "code"},
                                {"key": "method", "label": "Method", "format": "method"},
                                {"key": "stored_as", "label": "Stored as", "format": "text"}],
                    "summary": f"{len(rows)} columns from the data passport of {self.ctx.run_id}"}
        return self._record("protection", "Read the data passport", args, run)


def short_token(token: str) -> str:
    return short(token)
