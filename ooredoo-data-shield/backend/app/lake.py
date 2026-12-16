"""The protected copy as the analytics side reads it.

Everything the analyst persona sees (Insights, Ask, the models) goes through this module, and this
module opens one thing only: the written, protected tables of the current publication. It never
opens a source, never holds a key, and never sees a name, a number or an address, because those are
not in the copy. The tables are joined on the hashed subscriber key (``psn:v1:sub:…``), which is the
same token in every table and so still links a subscriber's rows without saying who they are.

Defined for the built-in customer database, like the graph.
"""
from __future__ import annotations

import re
import sqlite3
import threading
from dataclasses import dataclass

import pandas as pd

from .config import get_config
from .db import meta
from .destinations import WRITTEN_COPY_SQL, _manifest, dest_table, has_written_copy
from .graph import PSN, Ctx, _methods
from .sources.adapter import open_readonly
from .state import run_tables

SUBJECT = "customer_profiles"


@dataclass(frozen=True)
class Feature:
    key: str
    label: str
    unit: str
    kind: str            # "num" | "cat"
    source: str          # table.column it is derived from
    how: str             # one line: how it is computed
    digits: int = 1


# One row per subscriber. Every feature names the protected column it comes from, so the screen can
# show that no model input is an identifier.
FEATURES: tuple[Feature, ...] = (
    Feature("tenure", "Tenure", "months", "num", "customer_profiles.tenure_months", "as stored", 0),
    Feature("spend", "Monthly spend", "QAR", "num", "customer_profiles.monthly_spend_qar", "as stored", 0),
    Feature("plan", "Plan", "", "cat", "customer_profiles.subscription_plan", "as stored"),
    Feature("region", "Region", "", "cat", "customer_profiles.region", "as stored"),
    Feature("age", "Age", "years", "num", "customer_profiles.date_of_birth",
            "from the year only; day and month are masked in the copy", 0),
    Feature("dropped_calls", "Dropped calls", "per session", "num", "network_usage.dropped_calls",
            "average over the subscriber's usage records"),
    Feature("data_gb", "Data used", "GB per session", "num", "network_usage.data_gb",
            "average over the subscriber's usage records"),
    Feature("voice_minutes", "Voice", "min per session", "num", "network_usage.voice_minutes",
            "average over the subscriber's usage records", 0),
    Feature("share_5g", "Time on 5G", "%", "num", "network_usage.network_type",
            "share of usage records on 5G or 5G SA", 0),
    Feature("tickets", "Support tickets", "", "num", "support_tickets.ticket_id", "count per subscriber", 0),
    Feature("satisfaction", "Ticket satisfaction", "of 5", "num", "support_tickets.satisfaction_score",
            "average over rated tickets; empty when there are none"),
    Feature("resolution_hours", "Time to resolve", "hours", "num", "support_tickets.resolution_hours",
            "average over the subscriber's tickets; empty when there are none"),
    Feature("late_payments", "Late or failed payments", "", "num", "billing_transactions.payment_status",
            "count of bills not marked Paid", 0),
    Feature("avg_bill", "Average bill", "QAR", "num", "billing_transactions.amount_qar",
            "average over the subscriber's bills", 0),
    Feature("device_age", "Device age", "months", "num", "device_inventory.activation_date",
            "months since the newest device was activated", 0),
)
FEATURE = {f.key: f for f in FEATURES}
LABEL = "churned"


def unavailable(reason: str, run_id: str | None = None, dataset: str | None = None) -> dict:
    return {"available": False, "reason": reason, "run_id": run_id, "dataset": dataset}


def open_copy(run_id: str | None = None) -> tuple[Ctx | None, dict | None]:
    """The current protected copy to read, or why there is none. The caller closes ``ctx.conn``."""
    with meta() as conn:
        if run_id:
            run = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            if not run:
                return None, unavailable("Run was not found.", run_id)
        else:
            run = conn.execute(
                f"SELECT * FROM runs WHERE {WRITTEN_COPY_SQL} AND source_kind = 'sqlite_seeded' "
                "ORDER BY finished_at DESC, created_at DESC LIMIT 1").fetchone()
            if not run:
                return None, unavailable("There is no protected copy of the customer database yet. "
                                         "It appears here once the Privacy Office has approved and written one.")
    rid, dataset = run["id"], run["dest_dataset"]
    if not has_written_copy(run):       # a reopened run's earlier copy is still in place and still read
        return None, unavailable("This run has not been written. Analytics reads only approved, written tables.", rid, dataset)
    if run["source_kind"] != "sqlite_seeded":
        return None, unavailable("Analytics is defined for the built-in customer database only.", rid, dataset)
    tables = run_tables(run)
    manifest = _manifest(dataset)
    if SUBJECT not in tables or any(manifest.get(t, {}).get("run_id") != rid for t in tables):
        return None, unavailable("The protected tables of this run are no longer the current copy of the dataset.", rid, dataset)
    conn = open_readonly(get_config().protected_db)
    conn.row_factory = sqlite3.Row
    ctx = Ctx(conn, rid, dataset, tables, _methods(conn, dataset, rid))
    key = conn.execute(f"SELECT subscriber_id FROM {ctx.t(SUBJECT)} WHERE subscriber_id IS NOT NULL LIMIT 1").fetchone()
    if not key or not str(key[0]).startswith(PSN):
        conn.close()
        return None, unavailable("The subscriber key is not hashed in this copy, so its tables no longer share a key "
                                 "and cannot be joined. Hash the key (not mask it) to keep the data useful.", rid, dataset)
    return ctx, None


def stamp(ctx: Ctx) -> str:
    """Identifies this exact publication, so anything computed from it can be cached until it is rewritten."""
    m = _manifest(ctx.dataset).get(SUBJECT, {})
    return f"{ctx.run_id}:{m.get('published_at')}:{m.get('rows')}"


def readable(ctx: Ctx, table: str, column: str) -> bool:
    """A column an analysis may use as it is stored: present in the copy and kept readable."""
    return ctx.col(table, column) and ctx.methods.get((table, column), "RETAIN") == "RETAIN"


def _frame(ctx: Ctx, sql: str) -> pd.DataFrame:
    cur = ctx.conn.execute(sql)
    cols = [c[0] for c in cur.description]
    return pd.DataFrame.from_records(cur.fetchall(), columns=cols)


_YEAR = re.compile(r"^(\d{4})\b")


def customers(ctx: Ctx) -> tuple[pd.DataFrame, dict]:
    """One row per subscriber token with every feature the copy still supports, and what was left out.

    A feature is dropped (and reported) when the column behind it was protected in a way that removes
    its value for analysis, so the models adapt to the plan the Privacy Office approved.
    """
    prof = ctx.t(SUBJECT)
    used: list[str] = []
    missing: list[dict] = []

    def want(key: str, table: str, column: str) -> bool:
        if readable(ctx, table, column):
            used.append(key)
            return True
        method = ctx.methods.get((table, column), "RETAIN") if ctx.col(table, column) else None
        missing.append({"feature": key, "label": FEATURE[key].label, "column": f"{table}.{column}",
                        "reason": "not in this copy" if method is None else f"stored as {method.lower()}, not readable"})
        return False

    select = ["subscriber_id AS token"]
    if readable(ctx, SUBJECT, LABEL):
        select.append("churned")
    for key, column in (("tenure", "tenure_months"), ("spend", "monthly_spend_qar"),
                        ("plan", "subscription_plan"), ("region", "region")):
        if want(key, SUBJECT, column):
            select.append(f"{column} AS {key}")
    has_dob = ctx.col(SUBJECT, "date_of_birth")
    if has_dob:
        select.append("date_of_birth AS _dob")
    df = _frame(ctx, f"SELECT {', '.join(select)} FROM {prof} WHERE subscriber_id LIKE '{PSN}%'")

    # the reference day for ages and device ages: the newest date anywhere in the copy
    ref = None
    for table, column in (("network_usage", "usage_date"), ("billing_transactions", "billing_date")):
        if readable(ctx, table, column):
            row = ctx.conn.execute(f"SELECT MAX({column}) FROM {ctx.t(table)}").fetchone()
            if row and row[0] and (ref is None or str(row[0]) > ref):
                ref = str(row[0])[:10]
    ref_ts = pd.Timestamp(ref) if ref else pd.Timestamp.utcnow().tz_localize(None).normalize()

    if has_dob:
        years = df.pop("_dob").astype("string").str.extract(_YEAR.pattern, expand=False)
        age = ref_ts.year - pd.to_numeric(years, errors="coerce")
        if age.notna().mean() > 0.5:
            df["age"] = age.where((age >= 10) & (age <= 110))
            used.append("age")
        else:
            missing.append({"feature": "age", "label": "Age", "column": f"{SUBJECT}.date_of_birth",
                            "reason": "the year of birth is not readable in this copy"})

    def joinable(table: str) -> bool:
        """A table links to the subscriber only while its key is the same hashed token."""
        if not ctx.col(table, "subscriber_id"):
            return False
        row = ctx.conn.execute(f"SELECT subscriber_id FROM {ctx.t(table)} WHERE subscriber_id IS NOT NULL LIMIT 1").fetchone()
        return bool(row and str(row[0]).startswith(PSN))

    def join(table: str, sql: str) -> None:
        nonlocal df
        if joinable(table):
            df = df.merge(_frame(ctx, sql), on="token", how="left")
        else:
            missing.append({"feature": table, "label": table, "column": f"{table}.subscriber_id",
                            "reason": "its subscriber key is not hashed, so it cannot be joined"})

    if ctx.has("network_usage"):
        parts = []
        if want("dropped_calls", "network_usage", "dropped_calls"):
            parts.append("AVG(dropped_calls) AS dropped_calls")
        if want("data_gb", "network_usage", "data_gb"):
            parts.append("AVG(data_gb) AS data_gb")
        if want("voice_minutes", "network_usage", "voice_minutes"):
            parts.append("AVG(voice_minutes) AS voice_minutes")
        if want("share_5g", "network_usage", "network_type"):
            parts.append("100.0 * AVG(CASE WHEN network_type LIKE '5G%' THEN 1.0 ELSE 0.0 END) AS share_5g")
        if parts:
            join("network_usage", f"SELECT subscriber_id AS token, {', '.join(parts)} FROM {ctx.t('network_usage')} GROUP BY 1")
    if ctx.has("support_tickets"):
        parts = []
        if want("tickets", "support_tickets", "ticket_id"):
            parts.append("COUNT(*) AS tickets")
        if want("satisfaction", "support_tickets", "satisfaction_score"):
            parts.append("AVG(satisfaction_score) AS satisfaction")
        if want("resolution_hours", "support_tickets", "resolution_hours"):
            parts.append("AVG(resolution_hours) AS resolution_hours")
        if parts:
            join("support_tickets", f"SELECT subscriber_id AS token, {', '.join(parts)} FROM {ctx.t('support_tickets')} GROUP BY 1")
            if "tickets" in df:
                df["tickets"] = df["tickets"].fillna(0)
    if ctx.has("billing_transactions"):
        parts = []
        if want("late_payments", "billing_transactions", "payment_status"):
            parts.append("SUM(CASE WHEN payment_status != 'Paid' THEN 1 ELSE 0 END) AS late_payments")
        if want("avg_bill", "billing_transactions", "amount_qar"):
            parts.append("AVG(amount_qar) AS avg_bill")
        if parts:
            join("billing_transactions", f"SELECT subscriber_id AS token, {', '.join(parts)} FROM {ctx.t('billing_transactions')} GROUP BY 1")
            if "late_payments" in df:
                df["late_payments"] = df["late_payments"].fillna(0)
    if ctx.has("device_inventory") and want("device_age", "device_inventory", "activation_date"):
        join("device_inventory", f"SELECT subscriber_id AS token, MAX(activation_date) AS _newest FROM {ctx.t('device_inventory')} GROUP BY 1")
        if "_newest" in df:
            newest = pd.to_datetime(df.pop("_newest"), errors="coerce")
            df["device_age"] = ((ref_ts - newest).dt.days / 30.44).clip(lower=0)

    used = [k for k in used if k in df.columns]
    for key in used:
        if FEATURE[key].kind == "num":
            df[key] = pd.to_numeric(df[key], errors="coerce")
        else:
            df[key] = df[key].astype("string").fillna("Unknown")
    if LABEL in df:
        df[LABEL] = pd.to_numeric(df[LABEL], errors="coerce")
    info = {"features": used, "missing": missing, "reference_date": ref_ts.strftime("%Y-%m-%d"),
            "has_label": LABEL in df and df[LABEL].notna().all() and df[LABEL].nunique() == 2}
    return df, info


# ───────────────────────── per-publication cache ─────────────────────────

_lock = threading.Lock()
_cache: dict[str, dict] = {}
_building: dict[tuple[str, str], threading.Lock] = {}


def cached(ctx: Ctx, name: str, build):
    """Compute once per publication. A rewrite of the copy changes the stamp and drops everything.

    Two callers asking for the same thing at once (a screen loading while the models warm up) share
    one computation: the second waits for the first instead of training again beside it."""
    key = stamp(ctx)
    with _lock:
        slot = _cache.get(key)
        if slot is None:
            _cache.clear()
            _building.clear()
            slot = _cache[key] = {}
        if name in slot:
            return slot[name]
        gate = _building.setdefault((key, name), threading.Lock())
    with gate:
        with _lock:
            slot = _cache.get(key)
            if slot is not None and name in slot:
                return slot[name]
        value = build()
        with _lock:
            _cache.setdefault(key, {})[name] = value
    return value


def reset_cache() -> None:
    with _lock:
        _cache.clear()
        _building.clear()
