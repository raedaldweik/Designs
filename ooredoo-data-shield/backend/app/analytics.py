"""Protected analytics payoff: descriptive churn insights computed ONLY from the
published protected tables, joined on the keyed-hash subscriber pseudonym."""
from __future__ import annotations

import sqlite3

from .config import get_config
from .db import meta
from .destinations import WRITTEN_COPY_SQL, _manifest, dest_table, has_written_copy
from .sources.adapter import open_readonly, q
from .state import run_tables

METHOD_NOTE = ("Descriptive statistics read from the protected destination tables only. "
               "Driver comparisons are group churn-rate differences (correlation), not model feature importance; "
               "no predictive model is trained.")


def _unavailable(reason: str, run_id: str | None = None, dataset: str | None = None) -> dict:
    return {"available": False, "reason": reason, "run_id": run_id, "dataset": dataset, "source_tables": [],
            "method_note": METHOD_NOTE, "kpis": None, "by_plan": [], "by_tenure": [], "by_region": [],
            "drivers": [], "pseudonym_example": []}


def _cols(conn: sqlite3.Connection, table: str) -> set[str]:
    return {r[1] for r in conn.execute(f"PRAGMA table_info({q(table)})")}


def _retained(conn: sqlite3.Connection, table: str, column: str) -> bool:
    """A column is usable when it exists and is not wholly redacted."""
    if column not in _cols(conn, table):
        return False
    row = conn.execute(
        f"SELECT COUNT(*) FROM {q(table)} WHERE {q(column)} IS NOT NULL AND {q(column)} != '[REDACTED]'").fetchone()
    return row[0] > 0


def _groups(conn, sql: str) -> list[dict]:
    return [{"label": str(r[0]), "customers": r[1], "churn_rate": round(r[2] or 0.0, 4)} for r in conn.execute(sql)]


def _driver(conn, label: str, description: str, sql_high: str, sql_low: str) -> dict | None:
    high = conn.execute(sql_high).fetchone()
    low = conn.execute(sql_low).fetchone()
    if not high or not low or not high[1] or not low[1] or high[0] is None or low[0] is None:
        return None
    lift = round(high[0] / low[0], 2) if low[0] else 0.0
    return {"label": label, "description": description, "churn_rate_high": round(high[0], 4),
            "churn_rate_low": round(low[0], 4), "lift": lift}


def churn_analytics(run_id: str | None) -> dict:
    with meta() as conn:
        if run_id:
            run = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            if not run:
                return _unavailable("Run was not found.", run_id)
        else:
            run = conn.execute(
                f"SELECT * FROM runs WHERE {WRITTEN_COPY_SQL} AND source_kind = 'sqlite_seeded' "
                "ORDER BY finished_at DESC, created_at DESC LIMIT 1").fetchone()
            if not run:
                return _unavailable("No published run on the customer database yet. Publish a protected dataset first.")
    run_id, dataset = run["id"], run["dest_dataset"]
    if not has_written_copy(run):       # a reopened run's earlier copy is still in place and still read
        return _unavailable("This run is not published. Analytics read only from approved, published destination tables.", run_id, dataset)
    if run["source_kind"] != "sqlite_seeded":
        return _unavailable("Churn analytics is defined for the built-in customer database only.", run_id, dataset)
    tables = run_tables(run)
    manifest = _manifest(dataset)
    if "customer_profiles" not in tables or any(manifest.get(t, {}).get("run_id") != run_id for t in tables):
        return _unavailable("The protected tables of this run are no longer the current publication of the dataset.", run_id, dataset)

    conn = open_readonly(get_config().protected_db)
    try:
        prof = dest_table(dataset, "customer_profiles")
        if not _retained(conn, prof, "churned"):
            return _unavailable("The churn label was not retained in the protected dataset.", run_id, dataset)
        sample = conn.execute(f"SELECT subscriber_id FROM {q(prof)} WHERE subscriber_id IS NOT NULL LIMIT 1").fetchone()
        if not sample or not str(sample[0]).startswith("psn:v1:sub:"):
            return _unavailable("The subscriber key is not a keyed-hash pseudonym in this dataset, so protected tables cannot be joined.", run_id, dataset)

        customers, churn_rate = conn.execute(f"SELECT COUNT(*), AVG(churned) FROM {q(prof)}").fetchone()
        has_spend = _retained(conn, prof, "monthly_spend_qar")
        spend_churned = spend_retained = 0.0
        if has_spend:
            spend_churned = conn.execute(f"SELECT AVG(monthly_spend_qar) FROM {q(prof)} WHERE churned = 1").fetchone()[0] or 0.0
            spend_retained = conn.execute(f"SELECT AVG(monthly_spend_qar) FROM {q(prof)} WHERE churned = 0").fetchone()[0] or 0.0

        by_plan = _groups(conn, f"SELECT subscription_plan, COUNT(*), AVG(churned) FROM {q(prof)} GROUP BY 1 ORDER BY 3 DESC") \
            if _retained(conn, prof, "subscription_plan") else []
        by_region = _groups(conn, f"SELECT region, COUNT(*), AVG(churned) FROM {q(prof)} GROUP BY 1 ORDER BY 2 DESC") \
            if _retained(conn, prof, "region") else []
        by_tenure = []
        if _retained(conn, prof, "tenure_months"):
            by_tenure = _groups(conn, f"""
                SELECT CASE WHEN tenure_months <= 6 THEN '0–6 months' WHEN tenure_months <= 12 THEN '7–12 months'
                            WHEN tenure_months <= 24 THEN '13–24 months' WHEN tenure_months <= 48 THEN '25–48 months'
                            ELSE '49+ months' END AS band, COUNT(*), AVG(churned)
                FROM {q(prof)} GROUP BY band ORDER BY MIN(tenure_months)""")

        drivers: list[dict] = []
        joins, tables_joined = 0, 1
        related = {}
        for t in ("network_usage", "support_tickets", "billing_transactions", "device_inventory"):
            if t in tables:
                name = dest_table(dataset, t)
                n = conn.execute(
                    f"SELECT COUNT(*) FROM {q(name)} c JOIN {q(prof)} p ON c.subscriber_id = p.subscriber_id").fetchone()[0]
                related[t] = (name, n)
                joins += n
                if n:
                    tables_joined += 1

        if "network_usage" in related and related["network_usage"][1] and _retained(conn, related["network_usage"][0], "dropped_calls"):
            usage = related["network_usage"][0]
            base = (f"SELECT AVG(p.churned), COUNT(*) FROM {q(prof)} p JOIN (SELECT subscriber_id, AVG(dropped_calls) AS d "
                    f"FROM {q(usage)} GROUP BY 1) u ON u.subscriber_id = p.subscriber_id WHERE u.d ")
            d = _driver(conn, "Dropped calls", "Average dropped calls per usage record ≥ 3 vs < 3 (joined on the pseudonymous subscriber key).",
                        base + ">= 3", base + "< 3")
            if d:
                drivers.append(d)
        if "support_tickets" in related and related["support_tickets"][1]:
            tickets = related["support_tickets"][0]
            base = (f"SELECT AVG(p.churned), COUNT(*) FROM {q(prof)} p LEFT JOIN (SELECT subscriber_id, COUNT(*) AS n "
                    f"FROM {q(tickets)} GROUP BY 1) t ON t.subscriber_id = p.subscriber_id WHERE COALESCE(t.n, 0) ")
            d = _driver(conn, "Support tickets", "Two or more support tickets vs fewer (joined on the pseudonymous subscriber key).",
                        base + ">= 2", base + "< 2")
            if d:
                drivers.append(d)
            if _retained(conn, tickets, "satisfaction_score"):
                base = (f"SELECT AVG(p.churned), COUNT(*) FROM {q(prof)} p JOIN (SELECT subscriber_id, AVG(satisfaction_score) AS s "
                        f"FROM {q(tickets)} WHERE satisfaction_score IS NOT NULL GROUP BY 1) t ON t.subscriber_id = p.subscriber_id WHERE t.s ")
                d = _driver(conn, "Low satisfaction", "Average ticket satisfaction ≤ 2.5 vs higher, among subscribers with rated tickets.",
                            base + "<= 2.5", base + "> 2.5")
                if d:
                    drivers.append(d)
        if "billing_transactions" in related and related["billing_transactions"][1] and _retained(conn, related["billing_transactions"][0], "payment_status"):
            billing = related["billing_transactions"][0]
            base = (f"SELECT AVG(p.churned), COUNT(*) FROM {q(prof)} p JOIN (SELECT subscriber_id, "
                    f"SUM(CASE WHEN payment_status != 'Paid' THEN 1 ELSE 0 END) AS late FROM {q(billing)} GROUP BY 1) b "
                    f"ON b.subscriber_id = p.subscriber_id WHERE b.late ")
            d = _driver(conn, "Late or failed payments", "At least one late/failed payment vs none.", base + ">= 1", base + "= 0")
            if d:
                drivers.append(d)
        if by_tenure:
            base = f"SELECT AVG(churned), COUNT(*) FROM {q(prof)} WHERE tenure_months "
            d = _driver(conn, "Short tenure", "Tenure of 12 months or less vs longer.", base + "<= 12", base + "> 12")
            if d:
                drivers.append(d)
        if by_plan:
            base = f"SELECT AVG(churned), COUNT(*) FROM {q(prof)} WHERE subscription_plan "
            d = _driver(conn, "Prepaid plan", "Prepaid (month-to-month) plans vs postpaid/business plans.",
                        base + "LIKE 'Prepaid%'", base + "NOT LIKE 'Prepaid%'")
            if d:
                drivers.append(d)
        if has_spend:
            base = f"SELECT AVG(churned), COUNT(*) FROM {q(prof)} WHERE monthly_spend_qar "
            d = _driver(conn, "Low monthly spend", "Monthly spend below QAR 100 vs QAR 100 or more.", base + "< 100", base + ">= 100")
            if d:
                drivers.append(d)
        drivers.sort(key=lambda d: -d["lift"])

        example = []
        pick = None
        if "support_tickets" in related and related["support_tickets"][1]:
            pick = conn.execute(
                f"SELECT subscriber_id FROM {q(related['support_tickets'][0])} WHERE subscriber_id LIKE 'psn:v1:sub:%' "
                "GROUP BY 1 ORDER BY COUNT(*) DESC, 1 LIMIT 1").fetchone()
        if not pick:
            pick = conn.execute(f"SELECT subscriber_id FROM {q(prof)} ORDER BY rowid LIMIT 1").fetchone()
        if pick:
            psn = pick[0]
            short = psn[:21] + "…"
            example.append({"table": "customer_profiles", "pseudonym_short": short,
                            "rows": conn.execute(f"SELECT COUNT(*) FROM {q(prof)} WHERE subscriber_id = ?", (psn,)).fetchone()[0]})
            for t, (name, _) in related.items():
                example.append({"table": t, "pseudonym_short": short,
                                "rows": conn.execute(f"SELECT COUNT(*) FROM {q(name)} WHERE subscriber_id = ?", (psn,)).fetchone()[0]})
    finally:
        conn.close()

    return {
        "available": True, "reason": None, "run_id": run_id, "dataset": dataset,
        "source_tables": [dest_table(dataset, t) for t in tables], "method_note": METHOD_NOTE,
        "kpis": {"customers": customers, "churn_rate": round(churn_rate or 0.0, 4),
                 "avg_spend_churned": round(spend_churned, 2), "avg_spend_retained": round(spend_retained, 2),
                 "pseudonymous_join_matches": joins, "tables_joined": tables_joined},
        "by_plan": by_plan, "by_tenure": by_tenure, "by_region": by_region, "drivers": drivers,
        "pseudonym_example": example,
    }
