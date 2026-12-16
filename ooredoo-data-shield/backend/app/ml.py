"""Models trained on the protected copy.

Two models, both fitted here, on the written tables only, every time the copy is rewritten:

* **Churn propensity.** Two candidates (logistic regression, gradient-boosted trees) are scored by
  five-fold cross-validation; the better one wins. Every subscriber's risk is the prediction of a
  model that never saw that subscriber (out-of-fold), so the scores and the quality figures are honest.
* **Segments.** K-means on standardised behaviour; the number of segments is chosen by silhouette.

Nothing here is a fixture: change the plan (say, mask a column the model used) and the features, the
metrics and the answers change with it. The BigQuery ML statements returned alongside are the same
models written for BigQuery; they are text, not something this build executed.
"""
from __future__ import annotations

import hashlib
import math
import threading
import time
import warnings

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score, silhouette_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from threadpoolctl import threadpool_limits

from . import lake
from .db import now_iso
from .graph import Ctx, short

SEED = 20260528
HIGH, MEDIUM = 0.50, 0.25          # risk bands, as probabilities
BQML_NOTE = ("The same model written for BigQuery ML. Here it was trained with scikit-learn on the local "
             "protected copy; this statement was not executed.")
ALGOS = {"boosted_trees": "Gradient-boosted trees", "logistic": "Logistic regression"}
SEGMENT_FEATURES = ("spend", "tenure", "data_gb", "voice_minutes", "dropped_calls", "tickets", "late_payments")


# ───────────────────────── helpers ─────────────────────────

def _num(x, digits: int = 4):
    if x is None:
        return None
    x = float(x)
    return None if math.isnan(x) or math.isinf(x) else round(x, digits)


def _feature_lists(df: pd.DataFrame, features: list[str]) -> tuple[list[str], list[str]]:
    nums = [f for f in features if lake.FEATURE[f].kind == "num" and df[f].notna().any()]
    cats = [f for f in features if lake.FEATURE[f].kind == "cat"]
    return nums, cats


def _design(df: pd.DataFrame, nums: list[str], cats: list[str]) -> pd.DataFrame:
    X = df[nums + cats].copy()
    for c in cats:
        X[c] = X[c].astype("category")
    return X


def _boosted() -> HistGradientBoostingClassifier:
    return HistGradientBoostingClassifier(max_iter=160, learning_rate=0.06, max_leaf_nodes=15, min_samples_leaf=25,
                                          l2_regularization=1.0, categorical_features="from_dtype",
                                          random_state=SEED)


def _logistic(nums: list[str], cats: list[str]):
    pre = ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), nums),
        ("cat", OneHotEncoder(handle_unknown="ignore"), cats),
    ])
    return make_pipeline(pre, LogisticRegression(max_iter=600, C=1.0))


def _fmt(key: str, value) -> str:
    f = lake.FEATURE[key]
    if value is None or (isinstance(value, float) and math.isnan(value)):
        return "none"
    if f.kind == "cat":
        return str(value)
    text = f"{value:,.{f.digits}f}"
    if f.unit == "%":
        return f"{text}%"
    if f.unit == "QAR":
        return f"QAR {text}"
    return f"{text} {f.unit}".strip()


def _bins(df: pd.DataFrame, key: str, y: pd.Series) -> list[dict]:
    """Observed churn rate along one feature: categories as they are, numbers in up to five bands."""
    f = lake.FEATURE[key]
    col = df[key]
    out = []
    if f.kind == "cat":
        g = pd.DataFrame({"k": col, "y": y}).groupby("k", observed=True)["y"].agg(["mean", "size"])
        for label, row in g.sort_values("mean", ascending=False).iterrows():
            out.append({"label": str(label), "customers": int(row["size"]), "churn_rate": _num(row["mean"])})
        return out
    known = col.dropna()
    if known.nunique() <= 9:
        # a small count (tickets, late payments): one bar per value, the thin tail folded into "n+"
        counts = known.value_counts().sort_index()
        tail = None
        for v in counts.index[::-1]:
            if counts[counts.index >= v].sum() >= 25:
                tail = v
                break
        for v in counts.index:
            if tail is not None and v > tail:
                break
            m = (col >= v) if (tail is not None and v == tail and v != counts.index[-1]) else (col == v)
            label = _fmt(key, float(v))
            if tail is not None and v == tail and v != counts.index[-1]:
                label = f"{float(v):,.{f.digits}f}+"
            out.append({"label": label, "customers": int(m.sum()), "churn_rate": _num(y[m].mean())})
    else:
        edges = sorted(set(np.round(np.quantile(known, [0, 0.2, 0.4, 0.6, 0.8, 1.0]), 6)))
        if len(edges) < 3:
            return out
        groups = pd.cut(col, bins=edges, include_lowest=True, duplicates="drop")
        g = pd.DataFrame({"k": groups, "y": y}).groupby("k", observed=True)["y"].agg(["mean", "size"])
        step = 1 if f.digits == 0 else 0
        for i, (label, row) in enumerate(g.iterrows()):
            lo, hi = float(label.left), float(label.right)
            lo = float(known.min()) if i == 0 else lo + step
            out.append({"label": f"{lo:,.{f.digits}f}–{hi:,.{f.digits}f}", "customers": int(row["size"]),
                        "churn_rate": _num(row["mean"])})
    if col.isna().any():
        miss = y[col.isna()]
        out.append({"label": "none", "customers": int(miss.size), "churn_rate": _num(miss.mean())})
    return out


# ───────────────────────── churn propensity ─────────────────────────

def _train_churn(ctx: Ctx) -> dict:
    t0 = time.time()
    df, info = lake.customers(ctx)
    base = {"run_id": ctx.run_id, "dataset": ctx.dataset, "trained_at": now_iso(), "customers": int(len(df)),
            "features_missing": info["missing"], "reference_date": info["reference_date"]}
    if not info["has_label"]:
        return {"summary": {**base, "available": False,
                            "reason": "The churn label is not readable in this copy, so there is nothing to learn "
                                      "from. Keep the churned column readable to train a churn model."}}
    nums, cats = _feature_lists(df, info["features"])
    if len(nums) + len(cats) < 3 or len(df) < 200:
        return {"summary": {**base, "available": False,
                            "reason": "Too little is left readable in this copy to train a model: "
                                      f"{len(nums) + len(cats)} usable features, {len(df):,} subscribers."}}
    y = df[lake.LABEL].astype(int)
    X = _design(df, nums, cats)
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)

    candidates, oof = [], {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for name, model in (("boosted_trees", _boosted()), ("logistic", _logistic(nums, cats))):
            p = cross_val_predict(model, X, y, cv=folds, method="predict_proba")[:, 1]
            oof[name] = p
            candidates.append({"id": name, "name": ALGOS[name], "auc": _num(roc_auc_score(y, p)),
                               "average_precision": _num(average_precision_score(y, p)),
                               "brier": _num(brier_score_loss(y, p))})
    best = max(candidates, key=lambda c: c["auc"])
    for c in candidates:
        c["chosen"] = c["id"] == best["id"]
    risk = oof[best["id"]]
    df = df.assign(risk=risk)
    rate = float(y.mean())

    # gains by decile of the out-of-fold score
    order = np.argsort(-risk)
    ys = y.to_numpy()[order]
    n, total_pos = len(ys), int(ys.sum())
    gains, captured = [], 0
    for d in range(10):
        lo, hi = round(n * d / 10), round(n * (d + 1) / 10)
        part = ys[lo:hi]
        captured += int(part.sum())
        gains.append({"decile": d + 1, "customers": int(len(part)), "churn_rate": _num(part.mean()),
                      "lift": _num(part.mean() / rate, 2) if rate else None,
                      "captured": _num(captured / total_pos) if total_pos else None})

    # what the model leans on: permutation importance on a held-out 30 %, in AUC lost
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=SEED)
        final = (_boosted() if best["id"] == "boosted_trees" else _logistic(nums, cats)).fit(X_tr, y_tr)
        holdout_auc = roc_auc_score(y_te, final.predict_proba(X_te)[:, 1])
        perm = permutation_importance(final, X_te, y_te, scoring="roc_auc", n_repeats=5, random_state=SEED)
    imp = {k: max(0.0, float(v)) for k, v in zip(X.columns, perm.importances_mean)}
    total_imp = sum(imp.values()) or 1.0
    drivers = []
    for key in sorted(imp, key=lambda k: -imp[k]):
        f = lake.FEATURE[key]
        bins = _bins(df, key, y)
        if f.kind == "num":
            rho = df[[key]].assign(r=risk).corr(method="spearman").iloc[0, 1]
            direction = "higher" if rho > 0.03 else "lower" if rho < -0.03 else "mixed"
        else:
            direction = "varies"
        rates = [b["churn_rate"] for b in bins if b["churn_rate"] is not None and b["customers"] >= 20]
        drivers.append({"feature": key, "label": f.label, "unit": f.unit, "kind": f.kind, "source": f.source,
                        "how": f.how, "importance": _num(imp[key] / total_imp), "auc_drop": _num(imp[key]),
                        "direction": direction, "bins": bins,
                        "spread": _num(max(rates) / min(rates), 2) if rates and min(rates) > 0 else None})

    # per-subscriber standouts: where this subscriber sits in the risky tail of an important feature
    med = {k: float(df[k].median()) for k in nums}
    iqr = {k: float((df[k].quantile(0.75) - df[k].quantile(0.25)) or df[k].std() or 1.0) for k in nums}
    sign = {d["feature"]: (1 if d["direction"] == "higher" else -1 if d["direction"] == "lower" else 0) for d in drivers}
    weight = {d["feature"]: d["importance"] or 0.0 for d in drivers}
    cat_rate = {c: df.groupby(c, observed=True)[lake.LABEL].mean().to_dict() for c in cats}

    def standouts(row) -> list[str]:
        scored = []
        for k in nums:
            v = row[k]
            if sign.get(k, 0) == 0 or weight.get(k, 0) < 0.02:
                continue
            if v is None or (isinstance(v, float) and math.isnan(v)):
                continue
            z = sign[k] * (float(v) - med[k]) / iqr[k]
            if z >= 0.75:
                scored.append((z * (0.5 + weight[k]), f"{lake.FEATURE[k].label} {_fmt(k, float(v))} (typical {_fmt(k, med[k])})"))
        for c in cats:
            r = cat_rate[c].get(row[c])
            if r and rate and r / rate >= 1.3 and weight.get(c, 0) >= 0.02:
                scored.append((r / rate * (0.5 + weight[c]), f"{row[c]} churns at {r:.0%}"))
        return [text for _, text in sorted(scored, reverse=True)[:3]]

    active = df[df[lake.LABEL] == 0]
    spend = active["spend"] if "spend" in active else pd.Series(0.0, index=active.index)
    band = np.where(active["risk"] >= HIGH, "high", np.where(active["risk"] >= MEDIUM, "medium", "low"))
    bands = []
    for name, label in (("high", f"High, {HIGH:.0%} or more"), ("medium", f"Medium, {MEDIUM:.0%} to {HIGH:.0%}"),
                        ("low", f"Low, under {MEDIUM:.0%}")):
        m = band == name
        bands.append({"id": name, "label": label, "customers": int(m.sum()),
                      "share": _num(m.mean()) if len(active) else None,
                      "monthly_spend": _num(spend[m].sum(), 2),
                      "expected_loss": _num((spend[m] * active["risk"][m]).sum(), 2)})
    hist = []
    for lo in range(0, 100, 10):
        m = (active["risk"] >= lo / 100) & (active["risk"] < (lo + 10) / 100 if lo < 90 else active["risk"] <= 1.0)
        hist.append({"label": f"{lo}–{lo + 10}%", "from": lo / 100, "customers": int(m.sum())})

    scores = active.sort_values("risk", ascending=False)
    scores = scores.assign(reasons=[standouts(r) for _, r in scores.head(600).iterrows()] + [[]] * max(0, len(scores) - 600))

    def by(key: str) -> list[dict]:
        if key not in df:
            return []
        rows = []
        for label, g in df.groupby(key, observed=True):
            a = g[g[lake.LABEL] == 0]
            rows.append({"label": str(label), "customers": int(len(g)), "churn_rate": _num(g[lake.LABEL].mean()),
                         "active": int(len(a)), "avg_risk": _num(a["risk"].mean()) if len(a) else None,
                         "high_risk": int((a["risk"] >= HIGH).sum()),
                         "expected_loss": _num((a["spend"] * a["risk"]).sum(), 2) if "spend" in a else None})
        return sorted(rows, key=lambda r: -(r["churn_rate"] or 0))

    tenure_band = None
    if "tenure" in df:
        tenure_band = pd.cut(df["tenure"], bins=[0, 6, 12, 24, 48, 10_000],
                             labels=["0–6 months", "7–12 months", "13–24 months", "25–48 months", "49+ months"])
    by_tenure = []
    if tenure_band is not None:
        tmp = df.assign(_band=tenure_band)
        for label, g in tmp.groupby("_band", observed=True):
            a = g[g[lake.LABEL] == 0]
            by_tenure.append({"label": str(label), "customers": int(len(g)), "churn_rate": _num(g[lake.LABEL].mean()),
                              "active": int(len(a)), "avg_risk": _num(a["risk"].mean()) if len(a) else None,
                              "high_risk": int((a["risk"] >= HIGH).sum()),
                              "expected_loss": _num((a["spend"] * a["risk"]).sum(), 2) if "spend" in a else None})

    summary = {
        **base, "available": True, "reason": None,
        "model": {
            "id": best["id"], "name": best["name"], "candidates": candidates,
            "validation": "5-fold cross-validation; every score is from a model that did not see that subscriber",
            "auc": best["auc"], "average_precision": best["average_precision"], "brier": best["brier"],
            "holdout_auc": _num(holdout_auc), "lift_top_decile": gains[0]["lift"],
            "precision_top_decile": gains[0]["churn_rate"], "captured_top_2_deciles": gains[1]["captured"],
            "base_rate": _num(rate), "rows": int(len(df)), "positives": int(y.sum()),
            "features": [{"feature": k, "label": lake.FEATURE[k].label, "source": lake.FEATURE[k].source,
                          "how": lake.FEATURE[k].how} for k in nums + cats],
            "seconds": None,
        },
        "kpis": {
            "customers": int(len(df)), "churned": int(y.sum()), "churn_rate": _num(rate),
            "active": int(len(active)), "high_risk": bands[0]["customers"], "medium_risk": bands[1]["customers"],
            "avg_risk": _num(active["risk"].mean()) if len(active) else None,
            "monthly_revenue": _num(spend.sum(), 2) if "spend" in active else None,
            "monthly_revenue_at_risk": _num((spend * active["risk"]).sum(), 2) if "spend" in active else None,
            "high_risk_monthly_spend": bands[0]["monthly_spend"] if "spend" in active else None,
        },
        "bands": bands, "risk_histogram": hist, "gains": gains, "drivers": drivers,
        "by_plan": by("plan"), "by_region": by("region"), "by_tenure": by_tenure,
        "thresholds": {"high": HIGH, "medium": MEDIUM},
        "bqml": {"note": BQML_NOTE, "sql": _bqml_churn(ctx, nums + cats, best["id"])},
    }
    summary["model"]["seconds"] = round(time.time() - t0, 2)
    return {"summary": summary, "scores": scores, "frame": df}


def _bqml_churn(ctx: Ctx, features: list[str], algo: str) -> str:
    ds = ctx.dataset
    model_type = "BOOSTED_TREE_CLASSIFIER" if algo == "boosted_trees" else "LOGISTIC_REG"
    cols = ",\n    ".join(f"f.{k}" for k in features)
    return f"""-- one row per subscriber, joined on the hashed key (no identifier is read)
CREATE OR REPLACE VIEW {ds}.subscriber_features AS
SELECT
  p.subscriber_id, p.churned,
  p.tenure_months AS tenure, p.monthly_spend_qar AS spend,
  p.subscription_plan AS plan, p.region,
  u.dropped_calls, u.data_gb, u.voice_minutes, u.share_5g,
  IFNULL(t.tickets, 0) AS tickets, t.satisfaction, t.resolution_hours,
  IFNULL(b.late_payments, 0) AS late_payments, b.avg_bill
FROM {ds}.customer_profiles AS p
LEFT JOIN (SELECT subscriber_id, AVG(dropped_calls) AS dropped_calls, AVG(data_gb) AS data_gb,
                  AVG(voice_minutes) AS voice_minutes,
                  100 * AVG(IF(STARTS_WITH(network_type, '5G'), 1, 0)) AS share_5g
           FROM {ds}.network_usage GROUP BY 1) AS u USING (subscriber_id)
LEFT JOIN (SELECT subscriber_id, COUNT(*) AS tickets, AVG(satisfaction_score) AS satisfaction,
                  AVG(resolution_hours) AS resolution_hours
           FROM {ds}.support_tickets GROUP BY 1) AS t USING (subscriber_id)
LEFT JOIN (SELECT subscriber_id, COUNTIF(payment_status != 'Paid') AS late_payments,
                  AVG(amount_qar) AS avg_bill
           FROM {ds}.billing_transactions GROUP BY 1) AS b USING (subscriber_id);

CREATE OR REPLACE MODEL {ds}.churn_model
OPTIONS (model_type = '{model_type}', input_label_cols = ['churned'],
         data_split_method = 'RANDOM', data_split_eval_fraction = 0.2,
         enable_global_explain = TRUE) AS
SELECT
    f.churned,
    {cols}
FROM {ds}.subscriber_features AS f;

-- quality, what drives it, and a score per subscriber token
SELECT * FROM ML.EVALUATE(MODEL {ds}.churn_model);
SELECT * FROM ML.GLOBAL_EXPLAIN(MODEL {ds}.churn_model);
SELECT subscriber_id, (SELECT prob FROM UNNEST(predicted_churned_probs) WHERE label = 1) AS risk
FROM ML.PREDICT(MODEL {ds}.churn_model, TABLE {ds}.subscriber_features)
WHERE churned = 0
ORDER BY risk DESC;"""


def _single_threaded(train, ctx: Ctx) -> dict:
    """Train on one native thread. The data is small, so extra threads gain nothing here, and inside a
    server that is also serving requests they fight each other for cores and make training far slower."""
    with threadpool_limits(limits=1):
        return train(ctx)


def churn_state(ctx: Ctx) -> dict:
    return lake.cached(ctx, "churn", lambda: _single_threaded(_train_churn, ctx))


# ───────────────────────── segments ─────────────────────────

_TRAITS = {  # feature → (phrase when high, phrase when low)
    "spend": ("high spend", "low spend"), "tenure": ("long-standing", "new"),
    "data_gb": ("heavy data", "light data"), "voice_minutes": ("heavy voice", "light voice"),
    "dropped_calls": ("poor network", "good network"), "tickets": ("frequent support", "no support contact"),
    "late_payments": ("late payers", "pay on time"),
}
_PLAYS = {
    "dropped_calls": "Fix the network experience first: these subscribers drop calls. Prioritise their cells and offer a goodwill credit.",
    "tickets": "Close the loop on support: assign an owner to open issues and follow up after resolution.",
    "late_payments": "Offer a payment plan or a move to direct debit before the next bill.",
    "tenure-": "Onboard them properly: a 90-day check-in and a plan review before the first renewal.",
    "spend": "Protect the revenue: retention offer with a named account contact.",
    "spend-": "Move them up gently: a small bundle upgrade rather than a discount.",
    "data_gb": "Offer the unlimited-data bundle: usage already justifies it.",
}


def _train_segments(ctx: Ctx) -> dict:
    state = churn_state(ctx)
    df = state.get("frame")
    if df is None:
        df, _ = lake.customers(ctx)
    keys = [k for k in SEGMENT_FEATURES if k in df and df[k].notna().any()]
    base = {"run_id": ctx.run_id, "dataset": ctx.dataset, "trained_at": now_iso()}
    if len(keys) < 3 or len(df) < 200:
        return {"summary": {**base, "available": False,
                            "reason": "Too little behaviour is left readable in this copy to group subscribers."}}
    Z = StandardScaler().fit_transform(SimpleImputer(strategy="median").fit_transform(df[keys]))
    rng = np.random.default_rng(SEED)
    sample = rng.choice(len(Z), size=min(1500, len(Z)), replace=False)
    tried, best_k, best_s, best_model = [], None, -1.0, None
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for k in (3, 4, 5, 6):
            km = KMeans(n_clusters=k, n_init=4, random_state=SEED).fit(Z)
            s = float(silhouette_score(Z[sample], km.labels_[sample]))
            tried.append({"k": k, "silhouette": _num(s, 3)})
            if s > best_s:
                best_k, best_s, best_model = k, s, km
    labels = best_model.labels_
    centres = best_model.cluster_centers_
    has_label = lake.LABEL in df and df[lake.LABEL].notna().all()
    has_risk = "risk" in df
    segments = []
    used_names: set[str] = set()
    for c in range(best_k):
        m = labels == c
        g = df[m]
        order = np.argsort(-np.abs(centres[c]))
        traits, name_parts, play = [], [], None
        for i in order[:3]:
            key, z = keys[i], float(centres[c][i])
            if abs(z) < 0.35:
                continue
            hi, lo = _TRAITS[key]
            traits.append({"feature": key, "label": lake.FEATURE[key].label, "z": _num(z, 2),
                           "value": _fmt(key, float(g[key].mean())), "typical": _fmt(key, float(df[key].mean())),
                           "text": hi if z > 0 else lo})
            if len(name_parts) < 2:
                name_parts.append(hi if z > 0 else lo)
            if play is None:
                play = _PLAYS.get(key if z > 0 else key + "-")
        name = ", ".join(name_parts).capitalize() if name_parts else "Typical subscribers"
        if name in used_names:
            name = f"{name} ({c + 1})"
        used_names.add(name)
        a = g[g[lake.LABEL] == 0] if has_label else g
        segments.append({
            "id": f"s{c + 1}", "name": name, "customers": int(m.sum()), "share": _num(m.mean()),
            "churn_rate": _num(g[lake.LABEL].mean()) if has_label else None,
            "avg_risk": _num(a["risk"].mean()) if has_risk and len(a) else None,
            "high_risk": int((a["risk"] >= HIGH).sum()) if has_risk else None,
            "avg_spend": _num(g["spend"].mean(), 2) if "spend" in g else None,
            "expected_loss": _num((a["spend"] * a["risk"]).sum(), 2) if has_risk and "spend" in a else None,
            "traits": traits, "play": play,
        })
    segments.sort(key=lambda s: -(s["churn_rate"] or 0))
    for i, s in enumerate(segments):
        s["rank"] = i + 1
    seg_of = pd.Series([f"s{c + 1}" for c in labels], index=df.index)
    ds = ctx.dataset
    sql = f"""CREATE OR REPLACE MODEL {ds}.subscriber_segments
OPTIONS (model_type = 'KMEANS', num_clusters = {best_k}, standardize_features = TRUE) AS
SELECT {', '.join(keys)}
FROM {ds}.subscriber_features;

SELECT centroid_id, COUNT(*) AS subscribers
FROM ML.PREDICT(MODEL {ds}.subscriber_segments, TABLE {ds}.subscriber_features)
GROUP BY 1;"""
    return {"summary": {**base, "available": True, "reason": None, "k": best_k, "silhouette": _num(best_s, 3),
                        "tried": tried, "features": [{"feature": k, "label": lake.FEATURE[k].label} for k in keys],
                        "segments": segments, "play_note": "Suggested plays are rules written for each dominant trait, not model output.",
                        "bqml": {"note": BQML_NOTE, "sql": sql}},
            "segment_of": seg_of}


def segment_state(ctx: Ctx) -> dict:
    return lake.cached(ctx, "segments", lambda: _single_threaded(_train_segments, ctx))


# ───────────────────────── what the API returns ─────────────────────────

def _row(r, segment: str | None = None) -> dict:
    out = {"token": r["token"], "short": short(r["token"]), "risk": _num(r["risk"])}
    for key in ("plan", "region", "tenure", "spend", "tickets", "dropped_calls", "late_payments"):
        if key in r.index:
            v = r[key]
            out[key] = (None if isinstance(v, float) and math.isnan(v) else
                        v if isinstance(v, str) else round(float(v), lake.FEATURE[key].digits))
    out["reasons"] = list(r["reasons"]) if isinstance(r.get("reasons"), list) else []
    if segment:
        out["segment"] = segment
    return out


def cohort(ctx: Ctx, *, top: int | None = None, min_risk: float | None = None, plan: str | None = None,
           region: str | None = None, segment: str | None = None) -> dict:
    """Active subscribers by risk, filtered. Returns tokens only: there is nothing else to return."""
    state = churn_state(ctx)
    if not state["summary"]["available"]:
        return {"available": False, "reason": state["summary"]["reason"], "rows": [], "count": 0, "tokens": []}
    scores = state["scores"]
    seg_of = None
    if segment:
        seg = segment_state(ctx)
        seg_of = seg.get("segment_of")
        if seg_of is not None:
            scores = scores[seg_of.reindex(scores.index) == segment]
    if plan and "plan" in scores:
        scores = scores[scores["plan"].str.lower() == plan.lower()]
    if region and "region" in scores:
        scores = scores[scores["region"].str.lower() == region.lower()]
    if min_risk is not None:
        scores = scores[scores["risk"] >= float(min_risk)]
    if top is not None:
        scores = scores.head(max(1, min(int(top), 5000)))
    spend = float(scores["spend"].sum()) if "spend" in scores else None
    return {"available": True, "reason": None, "count": int(len(scores)),
            "avg_risk": _num(scores["risk"].mean()) if len(scores) else None,
            "monthly_spend": _num(spend, 2) if spend is not None else None,
            "expected_loss": _num((scores["spend"] * scores["risk"]).sum(), 2) if "spend" in scores else None,
            "rows": [_row(r) for _, r in scores.head(25).iterrows()],
            "tokens": scores["token"].tolist()}


_warming = threading.Lock()


def warm_async() -> None:
    """Train in the background if the current copy has no models yet, so the first screen does not wait."""
    def work() -> None:
        if not _warming.acquire(blocking=False):
            return
        try:
            ctx, gone = lake.open_copy(None)
            if gone:
                return
            try:
                churn_state(ctx)
                segment_state(ctx)
            finally:
                ctx.conn.close()
        except Exception:  # noqa: BLE001 - warming is a convenience; the real call reports any problem
            pass
        finally:
            _warming.release()
    threading.Thread(target=work, name="ml-warm", daemon=True).start()


def insights(run_id: str | None = None) -> dict:
    """Everything the Insights screen shows, computed from the protected copy."""
    ctx, gone = lake.open_copy(run_id)
    if gone:
        return gone
    try:
        churn = churn_state(ctx)
        summary = churn["summary"]
        seg = segment_state(ctx)["summary"] if summary["available"] else {"available": False, "reason": summary["reason"]}
        top = [_row(r) for _, r in churn["scores"].head(12).iterrows()] if summary["available"] else []
        methods = {}
        for (table, column), method in ctx.methods.items():
            methods.setdefault(method, 0)
            methods[method] += 1
        return {"available": summary["available"], "reason": summary["reason"], "run_id": ctx.run_id,
                "dataset": ctx.dataset, "churn": summary, "segments": seg, "top_at_risk": top,
                "copy": {"tables": ctx.tables, "columns": len(ctx.methods),
                         "methods": {k.lower(): v for k, v in sorted(methods.items())},
                         "joined_on": "subscriber_id (hashed)", "identifiers_readable": 0},
                "fingerprint": hashlib.sha256(lake.stamp(ctx).encode()).hexdigest()[:12]}
    finally:
        ctx.conn.close()
