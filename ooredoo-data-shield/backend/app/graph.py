"""The protected copy read as a property graph.

Nodes and relationships come only from the published protected tables. Every relationship hangs off the
keyed-hash subscriber pseudonym, which is why the tables still join after protection.

Questions are routed by rules to fixed SQL over the local protected copy. Each answer also carries the GQL
that expresses the same question on BigQuery Graph. That GQL is text for the reader: it is never executed here.
"""
from __future__ import annotations

import json
import re
import sqlite3
from dataclasses import dataclass, field

from .config import get_config
from .db import meta
from .destinations import WRITTEN_COPY_SQL, _manifest, dest_table, has_written_copy
from .sources.adapter import open_readonly, q
from .state import run_tables

GRAPH_NAME = "CustomerGraph"
PSN = "psn:v1:sub:"
PROVIDER = "rules"

GQL_NOTE = ("The same question as GQL for BigQuery Graph. Here the answer was computed with SQL on the local "
            "protected copy; this GQL has not been run on BigQuery.")
DDL_NOTE = ("How the protected tables become a graph on BigQuery. Nothing is copied: the graph is a definition "
            "over the tables. Not run on BigQuery from here.")

# node type -> (source table, key column, properties shown on the node)
NODE_TABLES: dict[str, tuple[str, str, list[str]]] = {
    "Subscriber": ("customer_profiles", "subscriber_id",
                   ["subscriber_id", "full_name", "mobile_number", "email", "national_id", "date_of_birth",
                    "tenure_months", "monthly_spend_qar", "churned"]),
    "Device": ("device_inventory", "device_id", ["device_id", "device_model", "os", "imei", "imsi", "activation_date"]),
    "Ticket": ("support_tickets", "ticket_id",
               ["ticket_id", "category", "created_at", "resolution_hours", "satisfaction_score", "notes"]),
    "Payment": ("billing_transactions", "transaction_id",
                ["transaction_id", "billing_date", "amount_qar", "payment_method", "payment_status", "payment_reference"]),
}
# relationship -> (from, to, table that holds it, column on that table pointing at the target)
EDGE_TABLES: dict[str, tuple[str, str, str, str]] = {
    "HasDevice": ("Subscriber", "Device", "device_inventory", "device_id"),
    "Raised": ("Subscriber", "Ticket", "support_tickets", "ticket_id"),
    "Paid": ("Subscriber", "Payment", "billing_transactions", "transaction_id"),
    "OnPlan": ("Subscriber", "Plan", "customer_profiles", "subscription_plan"),
    "LivesIn": ("Subscriber", "Region", "customer_profiles", "region"),
}
HUBS = {"Plan": "subscription_plan", "Region": "region"}

SUGGESTIONS = [
    {"intent": "top_tickets", "label": "Who raised the most tickets?"},
    {"intent": "failed_billing", "label": "Who had a failed payment and a billing ticket?"},
    {"intent": "device_tickets", "label": "Which devices sit behind the most tickets?"},
    {"intent": "churn_tickets", "label": "Do repeat tickets go with churn?"},
    {"intent": "identity", "label": "Can you tell me who these subscribers are?"},
    {"intent": "overview", "label": "What is in this graph?"},
]


# ───────────────────────── context ─────────────────────────

@dataclass
class Ctx:
    conn: sqlite3.Connection
    run_id: str
    dataset: str
    tables: list[str]
    methods: dict[tuple[str, str], str]
    _cols: dict[str, set[str]] = field(default_factory=dict)

    def t(self, table: str) -> str:
        return q(dest_table(self.dataset, table))

    def has(self, *tables: str) -> bool:
        return all(t in self.tables for t in tables)

    def cols(self, table: str) -> set[str]:
        if table not in self._cols:
            self._cols[table] = {r[1] for r in self.conn.execute(f"PRAGMA table_info({self.t(table)})")}
        return self._cols[table]

    def col(self, table: str, column: str) -> bool:
        return self.has(table) and column in self.cols(table)

    @property
    def graph(self) -> str:
        return f"{self.dataset}.{GRAPH_NAME}"


def _unavailable(reason: str, run_id: str | None = None, dataset: str | None = None) -> dict:
    return {"available": False, "reason": reason, "run_id": run_id, "dataset": dataset, "graph_name": GRAPH_NAME,
            "schema": {"nodes": [], "edges": []}, "sample": {"nodes": [], "edges": []}, "caption": None,
            "ddl": None, "ddl_note": DDL_NOTE, "suggestions": [], "provider": PROVIDER}


def _methods(conn: sqlite3.Connection, dataset: str, run_id: str) -> dict[tuple[str, str], str]:
    """Per-column protection method, read from the passport that was published with the tables."""
    try:
        row = conn.execute("SELECT passport_json FROM _ds_passport WHERE dataset = ? AND run_id = ?",
                           (dataset, run_id)).fetchone()
        doc = json.loads(row[0]) if row else {}
    except (sqlite3.Error, ValueError):
        return {}
    return {(t.get("name"), c.get("name")): str(c.get("method") or "RETAIN")
            for t in doc.get("tables", []) for c in t.get("columns", [])}


def _open(run_id: str | None) -> tuple[Ctx | None, dict | None]:
    """The published run to read, or the reason there is no graph yet. The caller closes ctx.conn."""
    with meta() as conn:
        if run_id:
            run = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            if not run:
                return None, _unavailable("Run was not found.", run_id)
        else:
            run = conn.execute(
                f"SELECT * FROM runs WHERE {WRITTEN_COPY_SQL} AND source_kind = 'sqlite_seeded' "
                "ORDER BY finished_at DESC, created_at DESC LIMIT 1").fetchone()
            if not run:
                return None, _unavailable("There is no protected copy of the customer database yet.")
    rid, dataset = run["id"], run["dest_dataset"]
    if not has_written_copy(run):       # a reopened run's earlier copy is still in place and still read
        return None, _unavailable("This run has not been written. The graph reads only approved, written tables.", rid, dataset)
    if run["source_kind"] != "sqlite_seeded":
        return None, _unavailable("The graph is defined for the built-in customer database only.", rid, dataset)
    tables = run_tables(run)
    manifest = _manifest(dataset)
    if "customer_profiles" not in tables or any(manifest.get(t, {}).get("run_id") != rid for t in tables):
        return None, _unavailable("The protected tables of this run are no longer the current copy of the dataset.", rid, dataset)

    conn = open_readonly(get_config().protected_db)
    conn.row_factory = sqlite3.Row
    ctx = Ctx(conn, rid, dataset, tables, _methods(conn, dataset, rid))
    key = conn.execute(f"SELECT subscriber_id FROM {ctx.t('customer_profiles')} "
                       "WHERE subscriber_id IS NOT NULL LIMIT 1").fetchone()
    if not key or not str(key[0]).startswith(PSN):
        conn.close()
        return None, _unavailable("The subscriber key is not hashed in this copy, so the tables no longer share a key "
                                  "and cannot be linked. Hash the key (not mask it) to keep relationships.", rid, dataset)
    return ctx, None


# ───────────────────────── nodes and edges ─────────────────────────

def short(subscriber_id: str) -> str:
    """Eight characters of the pseudonym: enough to tell subscribers apart on screen."""
    s = str(subscriber_id)
    return s[len(PSN):len(PSN) + 8] if s.startswith(PSN) else s[:8]


def _sid(subscriber_id: str) -> str:
    s = str(subscriber_id)
    return "sub:" + (s[len(PSN):] if s.startswith(PSN) else s)


def _clip(value, n: int = 96):
    if value is None:
        return None
    s = str(value)
    return s if len(s) <= n else s[: n - 1] + "…"


def _guess(value) -> str:
    s = "" if value is None else str(value)
    if s.startswith("psn:"):
        return "HASH"
    if s.startswith("enc:"):
        return "ENCRYPT"
    if s == "[REDACTED]":
        return "REDACT"
    return "MASK" if "*" in s else "RETAIN"


def _props(ctx: Ctx, kind: str, row: sqlite3.Row) -> list[dict]:
    table, _, names = NODE_TABLES[kind]
    keys = set(row.keys())
    out = []
    for n in names:
        if n in keys:
            out.append({"k": n, "v": _clip(row[n]), "m": ctx.methods.get((table, n)) or _guess(row[n])})
    return out


def _get(row: sqlite3.Row, name: str, default=None):
    return row[name] if name in row.keys() and row[name] is not None else default


def _hub_stats(ctx: Ctx) -> dict[tuple[str, str], dict]:
    prof = ctx.t("customer_profiles")
    churn = "AVG(churned)" if ctx.col("customer_profiles", "churned") else "NULL"
    out: dict[tuple[str, str], dict] = {}
    for kind, column in HUBS.items():
        if not ctx.col("customer_profiles", column):
            continue
        for r in ctx.conn.execute(f"SELECT {q(column)}, COUNT(*), {churn} FROM {prof} "
                                  f"WHERE {q(column)} IS NOT NULL AND {q(column)} != '[REDACTED]' GROUP BY 1"):
            out[(kind, str(r[0]))] = {"n": r[1], "churn": r[2]}
    return out


def _marks(n: int) -> str:
    return ",".join("?" * n)


def _build(ctx: Ctx, subs: list[str], *, devices=True, tickets=True, payments=True, hubs: bool = True,
           bare: list[str] | None = None) -> dict:
    """The subgraph around the given subscribers.

    A leaf option is True (all of them), False (none) or a predicate on the row (only matching rows).
    ``bare`` subscribers are drawn with their plan and region only."""
    nodes: list[dict] = []
    edges: list[dict] = []
    if not subs:
        return {"nodes": nodes, "edges": edges}
    conn = ctx.conn
    everyone = subs + [b for b in (bare or []) if b not in subs]
    order = {s: i for i, s in enumerate(everyone)}
    rows = sorted(conn.execute(f"SELECT * FROM {ctx.t('customer_profiles')} WHERE subscriber_id IN ({_marks(len(everyone))})",
                               everyone).fetchall(), key=lambda r: order.get(r["subscriber_id"], 0))
    stats = _hub_stats(ctx) if hubs else {}
    seen_hubs: set[tuple[str, str]] = set()

    for r in rows:
        sid = _sid(r["subscriber_id"])
        plan, region = _get(r, "subscription_plan"), _get(r, "region")
        churned = _get(r, "churned")
        nodes.append({"id": sid, "type": "Subscriber", "label": short(r["subscriber_id"]),
                      "sub": " · ".join(str(x) for x in (plan, region) if x and x != "[REDACTED]") or None,
                      "churned": None if churned is None else bool(churned), "props": _props(ctx, "Subscriber", r)})
        for kind, value, rel in (("Plan", plan, "OnPlan"), ("Region", region, "LivesIn")):
            if not hubs or (kind, str(value)) not in stats:
                continue
            hid = f"{kind.lower()}:{value}"
            if (kind, str(value)) not in seen_hubs:
                seen_hubs.add((kind, str(value)))
                st = stats[(kind, str(value))]
                props = [{"k": HUBS[kind], "v": str(value), "m": ctx.methods.get(("customer_profiles", HUBS[kind]), "RETAIN")},
                         {"k": "subscribers", "v": f"{st['n']:,}", "m": None}]
                if st["churn"] is not None:
                    props.append({"k": "churn rate", "v": f"{st['churn']:.1%}", "m": None})
                nodes.append({"id": hid, "type": kind, "label": str(value), "props": props})
            edges.append({"s": sid, "t": hid, "type": rel})

    def leaves(kind: str, rel: str, keep, label, extra=None, order_by: str = "1"):
        table, key, _ = NODE_TABLES[kind]
        if keep is False or not ctx.has(table):
            return
        for r in conn.execute(f"SELECT * FROM {ctx.t(table)} WHERE subscriber_id IN ({_marks(len(subs))}) "
                              f"ORDER BY {order_by}", subs):
            if callable(keep) and not keep(r):
                continue
            nid = f"{kind.lower()}:{r[key]}"
            node = {"id": nid, "type": kind, "label": str(label(r)), "props": _props(ctx, kind, r)}
            if extra:
                node.update(extra(r))
            nodes.append(node)
            edges.append({"s": _sid(r["subscriber_id"]), "t": nid, "type": rel})

    leaves("Device", "HasDevice", devices, lambda r: _get(r, "device_model", r["device_id"]), order_by="device_id")
    leaves("Ticket", "Raised", tickets, lambda r: _get(r, "category", r["ticket_id"]), order_by="ticket_id")
    leaves("Payment", "Paid", payments, lambda r: _get(r, "payment_status", r["transaction_id"]),
           extra=lambda r: {"tone": {"Failed": "bad", "Late": "warn"}.get(str(_get(r, "payment_status", "")))},
           order_by="transaction_id")
    return {"nodes": nodes, "edges": edges}


def _sample_subs(ctx: Ctx, with_tickets: int = 9, without: int = 4) -> list[str]:
    """A small, fixed neighbourhood for the first view: pseudonym order is as good as random."""
    prof = ctx.t("customer_profiles")
    if not ctx.has("support_tickets"):
        return [r[0] for r in ctx.conn.execute(f"SELECT subscriber_id FROM {prof} ORDER BY 1 LIMIT ?", (with_tickets + without,))]
    tick = ctx.t("support_tickets")
    a = [r[0] for r in ctx.conn.execute(
        f"SELECT p.subscriber_id FROM {prof} p JOIN (SELECT subscriber_id, COUNT(*) AS n FROM {tick} GROUP BY 1) t "
        f"ON t.subscriber_id = p.subscriber_id WHERE t.n BETWEEN 1 AND 3 ORDER BY 1 LIMIT ?", (with_tickets,))]
    b = [r[0] for r in ctx.conn.execute(
        f"SELECT p.subscriber_id FROM {prof} p WHERE NOT EXISTS (SELECT 1 FROM {tick} t WHERE t.subscriber_id = p.subscriber_id) "
        f"ORDER BY 1 LIMIT ?", (without,))]
    return sorted(a + b)


def _schema(ctx: Ctx) -> dict:
    conn, prof = ctx.conn, ctx.t("customer_profiles")
    nodes, edges = [], []
    for kind, (table, key, _) in NODE_TABLES.items():
        if ctx.has(table):
            nodes.append({"type": kind, "table": table, "key": key,
                          "count": conn.execute(f"SELECT COUNT(*) FROM {ctx.t(table)}").fetchone()[0]})
    for kind, column in HUBS.items():
        if ctx.col("customer_profiles", column):
            n = conn.execute(f"SELECT COUNT(DISTINCT {q(column)}) FROM {prof} "
                             f"WHERE {q(column)} IS NOT NULL AND {q(column)} != '[REDACTED]'").fetchone()[0]
            if n:
                nodes.append({"type": kind, "table": "customer_profiles", "key": column, "count": n})
    kinds = {n["type"] for n in nodes}
    for rel, (src, dst, table, column) in EDGE_TABLES.items():
        if src not in kinds or dst not in kinds:
            continue
        if table == "customer_profiles":
            n = conn.execute(f"SELECT COUNT(*) FROM {prof} WHERE {q(column)} IS NOT NULL AND {q(column)} != '[REDACTED]'").fetchone()[0]
        else:
            n = conn.execute(f"SELECT COUNT(*) FROM {ctx.t(table)} c JOIN {prof} p ON p.subscriber_id = c.subscriber_id").fetchone()[0]
        edges.append({"type": rel, "from": src, "to": dst, "table": table, "count": n})
    return {"nodes": nodes, "edges": edges}


def _ddl(ctx: Ctx, schema: dict) -> str:
    """CREATE PROPERTY GRAPH for BigQuery, over the protected tables as they would sit in one dataset."""
    ds = ctx.dataset
    kinds = {n["type"]: n for n in schema["nodes"]}
    lines: list[str] = []
    for kind, view in (("Plan", "plans"), ("Region", "regions")):
        if kind in kinds:
            col = HUBS[kind]
            lines += [f"CREATE OR REPLACE VIEW {ds}.{view} AS",
                      f"  SELECT DISTINCT {col} FROM {ds}.customer_profiles;", ""]
    lines += [f"CREATE OR REPLACE PROPERTY GRAPH {ds}.{GRAPH_NAME}", "  NODE TABLES ("]
    node_lines = []
    for kind, n in kinds.items():
        table = {"Plan": "plans", "Region": "regions"}.get(kind, n["table"])
        node_lines.append(f"    {ds}.{table} AS {kind} KEY ({n['key']})")
    lines.append(",\n".join(node_lines))
    lines += ["  )", "  EDGE TABLES ("]
    edge_lines = []
    for e in schema["edges"]:
        rel, table = e["type"], e["table"]
        _, dst, _, column = EDGE_TABLES[rel]
        own_key = "subscriber_id" if table == "customer_profiles" else column
        edge_lines.append(
            f"    {ds}.{table} AS {rel}Edge\n"
            f"      KEY ({own_key})\n"
            f"      SOURCE KEY (subscriber_id) REFERENCES Subscriber (subscriber_id)\n"
            f"      DESTINATION KEY ({column}) REFERENCES {dst} ({kinds[dst]['key']})\n"
            f"      LABEL {rel}")
    lines.append(",\n".join(edge_lines))
    lines += ["  );"]
    return "\n".join(lines)


def _caption(graph: dict, total: int) -> str:
    shown = sum(1 for n in graph["nodes"] if n["type"] == "Subscriber")
    return f"{shown} of {total:,} subscribers"


def overview(run_id: str | None) -> dict:
    ctx, problem = _open(run_id)
    if not ctx:
        return problem  # type: ignore[return-value]
    try:
        schema = _schema(ctx)
        sample = _build(ctx, _sample_subs(ctx))
        total = next((n["count"] for n in schema["nodes"] if n["type"] == "Subscriber"), 0)
        return {"available": True, "reason": None, "run_id": ctx.run_id, "dataset": ctx.dataset,
                "graph_name": GRAPH_NAME, "schema": schema, "sample": sample, "caption": _caption(sample, total),
                "ddl": _ddl(ctx, schema), "ddl_note": DDL_NOTE, "suggestions": _suggest(ctx), "provider": PROVIDER}
    finally:
        ctx.conn.close()


# ───────────────────────── questions ─────────────────────────

def _suggest(ctx: Ctx, skip: str | None = None) -> list[dict]:
    need = {"top_tickets": ("support_tickets",), "failed_billing": ("support_tickets", "billing_transactions"),
            "device_tickets": ("support_tickets", "device_inventory"), "churn_tickets": ("support_tickets",)}
    return [s for s in SUGGESTIONS if s["intent"] != skip and ctx.has(*need.get(s["intent"], ()))]


def _answer(ctx: Ctx, intent: str, question: str | None, answer: str, *, table: dict | None = None,
            code: dict | None = None, graph: dict | None = None, focus: list[str] | None = None,
            caption: str | None = None, subscriber: str | None = None) -> dict:
    label = next((s["label"] for s in SUGGESTIONS if s["intent"] == intent), None)
    return {"intent": intent, "question": question or label or "", "answer": answer, "table": table, "code": code,
            "graph": graph, "focus": focus or [], "caption": caption, "subscriber": subscriber,
            "suggestions": _suggest(ctx, intent)[:3], "provider": PROVIDER, "run_id": ctx.run_id, "dataset": ctx.dataset}


def _gql(text: str) -> dict:
    return {"title": "GQL for BigQuery", "text": text.strip("\n"), "note": GQL_NOTE}


def _missing(ctx: Ctx, intent: str, question: str | None, *tables: str) -> dict | None:
    gone = [t for t in tables if not ctx.has(t)]
    if not gone:
        return None
    return _answer(ctx, intent, question,
                   f"This protected copy does not include {' or '.join(gone)}, so the graph cannot answer that. "
                   "Protect those tables in the same run and ask again.")


def _pct(x) -> str:
    return "n/a" if x is None else f"{x:.1%}"


def _plural(n: int, word: str) -> str:
    return f"{n:,} {word}" + ("" if n == 1 else "s")


def _find_sub(ctx: Ctx, ref: str | None) -> str | None:
    """A subscriber by node id, pseudonym, or the first characters of one. Never by anything real."""
    prof = ctx.t("customer_profiles")
    if ref:
        tail = str(ref).strip().lower()
        for prefix in ("sub:", PSN):
            if tail.startswith(prefix):
                tail = tail[len(prefix):]
        tail = re.sub(r"[^0-9a-f]", "", tail)
        if len(tail) >= 4:
            row = ctx.conn.execute(f"SELECT subscriber_id FROM {prof} WHERE subscriber_id LIKE ? ORDER BY 1 LIMIT 1",
                                   (PSN + tail + "%",)).fetchone()
            if row:
                return row[0]
        return None
    subs = _sample_subs(ctx)
    return subs[0] if subs else None


def _q_overview(ctx: Ctx, question: str | None) -> dict:
    schema = _schema(ctx)
    n_nodes = sum(n["count"] for n in schema["nodes"])
    n_edges = sum(e["count"] for e in schema["edges"])
    sample = _build(ctx, _sample_subs(ctx))
    total = next((n["count"] for n in schema["nodes"] if n["type"] == "Subscriber"), 0)
    return _answer(
        ctx, "overview", question,
        f"{n_nodes:,} nodes and {n_edges:,} relationships, built from the {len(ctx.tables)} protected tables of "
        f"{ctx.dataset}. Every relationship hangs off the hashed subscriber key, so the tables still link up, "
        "and no name, number or ID is in the graph.",
        table={"columns": ["Relationship", "From", "To", "Count"],
               "rows": [[e["type"], e["from"], e["to"], e["count"]] for e in schema["edges"]]},
        code={"title": "Graph definition for BigQuery", "text": _ddl(ctx, schema), "note": DDL_NOTE},
        graph=sample, caption=_caption(sample, total))


def _q_top_tickets(ctx: Ctx, question: str | None) -> dict:
    if miss := _missing(ctx, "top_tickets", question, "support_tickets"):
        return miss
    prof, tick = ctx.t("customer_profiles"), ctx.t("support_tickets")
    top = ctx.conn.execute(
        f"SELECT p.*, t.n AS tickets FROM {prof} p JOIN (SELECT subscriber_id, COUNT(*) AS n FROM {tick} GROUP BY 1) t "
        f"ON t.subscriber_id = p.subscriber_id ORDER BY t.n DESC, p.subscriber_id LIMIT 5").fetchall()
    if not top:
        return _answer(ctx, "top_tickets", question, "No subscriber in this copy has raised a ticket.")
    first = top[0]
    where = " ".join(x for x in (f"on {_get(first, 'subscription_plan')}" if _get(first, "subscription_plan") else "",
                                 f"in {_get(first, 'region')}" if _get(first, "region") else "") if x)
    churn = {1: ", and has since churned", 0: ", and is still active"}.get(_get(first, "churned"), "")
    graph = _build(ctx, [r["subscriber_id"] for r in top], devices=False, payments=False)
    first_id = _sid(first["subscriber_id"])
    focus = [first_id] + [e["t"] for e in graph["edges"] if e["s"] == first_id and e["type"] == "Raised"]
    return _answer(
        ctx, "top_tickets", question,
        f"The top {len(top)} subscribers raised {_plural(sum(r['tickets'] for r in top), 'ticket')} between them. "
        f"The first, {short(first['subscriber_id'])}, raised {first['tickets']}"
        f"{', ' + where if where else ''}{churn}.",
        table={"columns": ["Subscriber", "Tickets", "Plan", "Churned"],
               "rows": [[short(r["subscriber_id"]), r["tickets"], _get(r, "subscription_plan", "—"),
                         {1: "Yes", 0: "No"}.get(_get(r, "churned"), "—")] for r in top]},
        code=_gql(f"""
GRAPH {ctx.graph}
MATCH (s:Subscriber)-[:Raised]->(t:Ticket)
RETURN s, COUNT(t) AS tickets
GROUP BY s
ORDER BY tickets DESC
LIMIT 5
NEXT
RETURN s.subscriber_id AS subscriber,
       s.subscription_plan AS plan,
       s.churned AS churned, tickets
ORDER BY tickets DESC"""),
        graph=graph, focus=focus, caption=f"Top {len(top)} subscribers by tickets")


def _q_failed_billing(ctx: Ctx, question: str | None) -> dict:
    if miss := _missing(ctx, "failed_billing", question, "support_tickets", "billing_transactions"):
        return miss
    if not ctx.col("billing_transactions", "payment_status") or not ctx.col("support_tickets", "category"):
        return _answer(ctx, "failed_billing", question,
                       "Payment status or ticket category was not kept in this copy, so this pattern cannot be matched.")
    prof, tick, bill = ctx.t("customer_profiles"), ctx.t("support_tickets"), ctx.t("billing_transactions")
    base = (f"FROM {prof} p "
            f"JOIN (SELECT subscriber_id, COUNT(*) AS n FROM {bill} WHERE payment_status = 'Failed' GROUP BY 1) f "
            f"ON f.subscriber_id = p.subscriber_id "
            f"JOIN (SELECT subscriber_id, COUNT(*) AS n FROM {tick} WHERE category = 'Billing' GROUP BY 1) b "
            f"ON b.subscriber_id = p.subscriber_id")
    churn_col = "AVG(p.churned)" if ctx.col("customer_profiles", "churned") else "NULL"
    n, churn = ctx.conn.execute(f"SELECT COUNT(*), {churn_col} {base}").fetchone()
    if not n:
        return _answer(ctx, "failed_billing", question,
                       "No subscriber in this copy has both a failed payment and a billing ticket.")
    overall = ctx.conn.execute(f"SELECT {churn_col.replace('p.', '')} FROM {prof}").fetchone()[0]
    top = ctx.conn.execute(f"SELECT p.*, f.n AS failed, b.n AS billing {base} "
                           f"ORDER BY f.n DESC, b.n DESC, p.subscriber_id LIMIT 6").fetchall()
    graph = _build(ctx, [r["subscriber_id"] for r in top], devices=False)
    focus = [_sid(r["subscriber_id"]) for r in top]
    focus += [x["id"] for x in graph["nodes"]
              if (x["type"] == "Payment" and x["label"] == "Failed") or (x["type"] == "Ticket" and x["label"] == "Billing")]
    tail = (f" {_pct(churn)} of them have churned, against {_pct(overall)} of all subscribers."
            if churn is not None and overall is not None else "")
    return _answer(
        ctx, "failed_billing", question,
        f"{_plural(n, 'subscriber')} {'has' if n == 1 else 'have'} both a failed payment and a billing ticket.{tail}",
        table={"columns": ["Subscriber", "Failed payments", "Billing tickets", "Churned"],
               "rows": [[short(r["subscriber_id"]), r["failed"], r["billing"],
                         {1: "Yes", 0: "No"}.get(_get(r, "churned"), "—")] for r in top]},
        code=_gql(f"""
GRAPH {ctx.graph}
MATCH (p:Payment {{payment_status: 'Failed'}})
        <-[:Paid]-(s:Subscriber)-[:Raised]->
      (t:Ticket {{category: 'Billing'}})
RETURN s.subscriber_id AS subscriber,
       s.churned AS churned,
       COUNT(DISTINCT p.transaction_id)
         AS failed_payments,
       COUNT(DISTINCT t.ticket_id)
         AS billing_tickets
ORDER BY failed_payments DESC,
         billing_tickets DESC
LIMIT 6"""),
        graph=graph, focus=focus, caption=f"{len(top)} of {n:,} subscribers matching the pattern")


def _q_device_tickets(ctx: Ctx, question: str | None) -> dict:
    if miss := _missing(ctx, "device_tickets", question, "support_tickets", "device_inventory"):
        return miss
    if not ctx.col("device_inventory", "device_model"):
        return _answer(ctx, "device_tickets", question, "The device model was not kept in this copy.")
    tick, dev = ctx.t("support_tickets"), ctx.t("device_inventory")
    rows = ctx.conn.execute(
        f"SELECT d.device_model AS model, COUNT(DISTINCT t.ticket_id) AS tickets, COUNT(DISTINCT d.subscriber_id) AS subs, "
        f"(SELECT COUNT(DISTINCT subscriber_id) FROM {dev} o WHERE o.device_model = d.device_model) AS owners "
        f"FROM {dev} d JOIN {tick} t ON t.subscriber_id = d.subscriber_id "
        f"WHERE d.device_model IS NOT NULL GROUP BY 1 ORDER BY tickets DESC, model LIMIT 5").fetchall()
    if not rows:
        return _answer(ctx, "device_tickets", question, "No ticket in this copy links to a subscriber with a device.")
    top = rows[0]
    owners = [r[0] for r in ctx.conn.execute(
        f"SELECT d.subscriber_id FROM {dev} d JOIN (SELECT subscriber_id, COUNT(*) AS n FROM {tick} GROUP BY 1) t "
        f"ON t.subscriber_id = d.subscriber_id WHERE d.device_model = ? GROUP BY 1 ORDER BY MAX(t.n) DESC, 1 LIMIT 6",
        (top["model"],))]
    graph = _build(ctx, owners, payments=False)
    ids = {x["id"] for x in graph["nodes"] if x["type"] == "Device" and x["label"] == top["model"]}
    focus = sorted(ids | {e["s"] for e in graph["edges"] if e["t"] in ids})
    return _answer(
        ctx, "device_tickets", question,
        f"Owners of the {top['model']} raised the most: {_plural(top['tickets'], 'ticket')} from "
        f"{_plural(top['subs'], 'subscriber')}, out of {top['owners']:,} who own one. "
        "This is two hops in the graph: device to subscriber to ticket.",
        table={"columns": ["Device model", "Tickets", "Subscribers", "Owners"],
               "rows": [[r["model"], r["tickets"], r["subs"], r["owners"]] for r in rows]},
        code=_gql(f"""
GRAPH {ctx.graph}
MATCH (d:Device)<-[:HasDevice]-(s:Subscriber)
        -[:Raised]->(t:Ticket)
RETURN d.device_model AS model,
       COUNT(DISTINCT t.ticket_id) AS tickets,
       COUNT(DISTINCT s.subscriber_id)
         AS subscribers
ORDER BY tickets DESC
LIMIT 5"""),
        graph=graph, focus=focus, caption=f"{len(owners)} {top['model']} owners with the most tickets")


def _q_churn_tickets(ctx: Ctx, question: str | None) -> dict:
    if miss := _missing(ctx, "churn_tickets", question, "support_tickets"):
        return miss
    if not ctx.col("customer_profiles", "churned"):
        return _answer(ctx, "churn_tickets", question, "The churn label was not kept in this copy.")
    prof, tick = ctx.t("customer_profiles"), ctx.t("support_tickets")
    base = (f"FROM {prof} p LEFT JOIN (SELECT subscriber_id, COUNT(*) AS n FROM {tick} GROUP BY 1) t "
            f"ON t.subscriber_id = p.subscriber_id")
    hi_n, hi = ctx.conn.execute(f"SELECT COUNT(*), AVG(p.churned) {base} WHERE COALESCE(t.n, 0) >= 2").fetchone()
    lo_n, lo = ctx.conn.execute(f"SELECT COUNT(*), AVG(p.churned) {base} WHERE COALESCE(t.n, 0) < 2").fetchone()
    if not hi_n or hi is None or lo is None:
        return _answer(ctx, "churn_tickets", question, "No subscriber in this copy has two or more tickets.")
    lift = f", {hi / lo:.1f} times the rate" if lo else ""
    subs = [r[0] for r in ctx.conn.execute(
        f"SELECT p.subscriber_id {base} WHERE COALESCE(t.n, 0) >= 3 ORDER BY t.n DESC, p.subscriber_id LIMIT 8")]
    if not subs:
        subs = [r[0] for r in ctx.conn.execute(
            f"SELECT p.subscriber_id {base} WHERE COALESCE(t.n, 0) >= 2 ORDER BY t.n DESC, p.subscriber_id LIMIT 8")]
    graph = _build(ctx, subs, devices=False, payments=False)
    focus = [x["id"] for x in graph["nodes"] if x["type"] == "Subscriber" and x.get("churned")]
    return _answer(
        ctx, "churn_tickets", question,
        f"Yes. Subscribers with two or more tickets churn at {_pct(hi)}, against {_pct(lo)} for everyone else{lift}. "
        f"{_plural(hi_n, 'subscriber')} {'is' if hi_n == 1 else 'are'} in the first group. "
        "This compares two groups; it does not show that tickets cause churn.",
        table={"columns": ["Group", "Subscribers", "Churn rate"],
               "rows": [["2 or more tickets", hi_n, _pct(hi)], ["Fewer than 2", lo_n, _pct(lo)]]},
        code=_gql(f"""
GRAPH {ctx.graph}
MATCH (s:Subscriber)-[:Raised]->(t:Ticket)
RETURN s, COUNT(t) AS tickets
GROUP BY s
NEXT
FILTER tickets >= 2
RETURN COUNT(*) AS subscribers,
       SUM(s.churned) AS churned"""),
        graph=graph, focus=focus, caption=f"{len(subs)} subscribers with the most tickets · churned ones marked")


def _protection(props: list[dict]) -> str:
    by: dict[str, list[str]] = {}
    for p in props:
        by.setdefault(p["m"] or "RETAIN", []).append(p["k"])
    parts = []
    for method, verb in (("HASH", "hashed"), ("MASK", "masked"), ("ENCRYPT", "encrypted"), ("REDACT", "removed")):
        if by.get(method):
            names = by[method]
            parts.append(f"{', '.join(names)} {'is' if len(names) == 1 else 'are'} {verb}")
    return "; ".join(parts)


def _q_neighbourhood(ctx: Ctx, question: str | None, ref: str | None, intent: str = "neighbourhood") -> dict:
    sub = _find_sub(ctx, ref)
    if not sub:
        return _answer(ctx, intent, question,
                       "I could not find that subscriber. Subscribers are known here only by their hashed key, "
                       "for example the eight characters shown under a node.")
    prof = ctx.t("customer_profiles")
    peers: list[str] = []
    alike = 0
    if ctx.col("customer_profiles", "subscription_plan") and ctx.col("customer_profiles", "region"):
        same = (f"FROM {prof} o JOIN {prof} me ON me.subscriber_id = ? AND o.subscriber_id != me.subscriber_id "
                "AND o.subscription_plan = me.subscription_plan AND o.region = me.region")
        alike = ctx.conn.execute(f"SELECT COUNT(*) {same}", (sub,)).fetchone()[0]
        peers = [r[0] for r in ctx.conn.execute(f"SELECT o.subscriber_id {same} ORDER BY 1 LIMIT 6", (sub,))]
    graph = _build(ctx, [sub], bare=peers)
    me = graph["nodes"][0]
    if not question:
        question = f"What is connected to {me['label']}?"
    mine = {e["t"] for e in graph["edges"] if e["s"] == me["id"]}
    count = lambda kind: sum(1 for x in graph["nodes"] if x["type"] == kind and x["id"] in mine)  # noqa: E731
    unpaid = sum(1 for x in graph["nodes"] if x["type"] == "Payment" and x.get("tone"))
    table = {"columns": ["Property", "Value in the graph", "Protection"],
             "rows": [[p["k"], p["v"] if p["v"] is not None else "null", p["m"] or "RETAIN"] for p in me["props"]],
             "methods": True}
    if intent == "identity":
        how = _protection(me["props"])
        text = ("No, and neither can anyone querying this graph. " + (f"For {me['label']}: {how}. " if how else "")
                + "The relationships still hold because the same subscriber always hashes to the same key. "
                "Recovering an encrypted value needs the key, which is not part of this copy.")
        code = _gql(f"""
GRAPH {ctx.graph}
MATCH (s:Subscriber {{subscriber_id:
        '{sub}'}})
RETURN s.subscriber_id, s.full_name,
       s.mobile_number, s.email,
       s.national_id, s.date_of_birth""")
        caption = f"Subscriber {me['label']} · everything the graph holds"
    else:
        bits = [x for x in (_plural(count("Device"), "device") if ctx.has("device_inventory") else "",
                            _plural(count("Ticket"), "ticket") if ctx.has("support_tickets") else "",
                            (_plural(count("Payment"), "payment") + (f" ({unpaid} late or failed)" if unpaid else ""))
                            if ctx.has("billing_transactions") else "") if x]
        state = {True: " They have churned.", False: " They are still active."}.get(me.get("churned"), "")
        others = (f" {_plural(alike, 'other subscriber')} share{'s' if alike == 1 else ''} the same plan and region"
                  f"{f'; {len(peers)} are shown' if alike > len(peers) else ''}." if alike else "")
        text = (f"Subscriber {me['label']}" + (f" is on {me['sub'].replace(' · ', ' in ')}" if me.get("sub") else "")
                + (", with " + ", ".join(bits) if bits else "") + f".{state}{others} "
                "Who they are is not in the graph: the values below are what a query returns.")
        code = _gql(f"""
GRAPH {ctx.graph}
MATCH (s:Subscriber {{subscriber_id:
        '{sub}'}})-[e]->(n)
RETURN LABELS(e) AS relationship,
       LABELS(n) AS neighbour,
       TO_JSON(n) AS properties""")
        caption = f"Subscriber {me['label']} and what it connects to"
    return _answer(ctx, intent, question, text, table=table, code=code, graph=graph, focus=[me["id"]],
                   caption=caption, subscriber=me["id"])


def _route(question: str) -> tuple[str, str | None]:
    """Keyword routing. Deliberately small: it answers what it knows and says so when it does not."""
    text = question.lower()
    ref = None
    m = re.search(r"(?:psn:v1:sub:|sub:)([0-9a-f]{4,})", text) or re.search(r"\b([0-9a-f]{8,})\b", text)
    if m:
        ref = m.group(1)
    has = lambda *words: any(w in text for w in words)  # noqa: E731
    if has("who is", "who are", "who these", "identity", "identif", "real name", "their name", "names", "phone",
           "email", "national id", "de-anonym", "deanonym", "reveal", "unmask"):
        return "identity", ref
    if ref or has("connected", "neighbour", "neighbor", "around", "linked to", "everything about"):
        return "neighbourhood", ref
    if has("failed", "late pay", "unpaid", "missed pay") or (has("billing") and has("payment")):
        return "failed_billing", None
    if has("device", "model", "handset", "phone model"):
        return "device_tickets", None
    if has("churn", "leave", "leaving", "left"):
        return "churn_tickets", None
    if has("ticket", "complain", "support") and has("most", "top", "highest", "raised", "many"):
        return "top_tickets", None
    if has("what is in", "what's in", "schema", "overview", "how many", "how big", "nodes", "relationships",
           "define", "definition", "ddl", "how is it built", "bigquery"):
        return "overview", None
    if has("ticket"):
        return "top_tickets", None
    return "unknown", None


def ask(body: dict) -> dict:
    ctx, problem = _open(body.get("run_id") or None)
    question = (body.get("question") or "").strip()[:280] or None
    if not ctx:
        return {"intent": "unavailable", "question": question or "", "answer": (problem or {}).get("reason") or "",
                "table": None, "code": None, "graph": None, "focus": [], "caption": None, "subscriber": None,
                "suggestions": [], "provider": PROVIDER, "run_id": (problem or {}).get("run_id"),
                "dataset": (problem or {}).get("dataset")}
    try:
        intent = (body.get("intent") or "").strip() or "free_text"
        ref = body.get("subscriber") or None
        if intent == "free_text":
            intent, found = _route(question or "")
            ref = ref or found
        if intent == "overview":
            return _q_overview(ctx, question)
        if intent == "top_tickets":
            return _q_top_tickets(ctx, question)
        if intent == "failed_billing":
            return _q_failed_billing(ctx, question)
        if intent == "device_tickets":
            return _q_device_tickets(ctx, question)
        if intent == "churn_tickets":
            return _q_churn_tickets(ctx, question)
        if intent in ("neighbourhood", "identity"):
            return _q_neighbourhood(ctx, question, ref, intent)
        out = _answer(ctx, "unknown", question,
                      "I can't answer that from this graph yet. I answer a fixed set of questions with rules, "
                      "not a language model. Try one of these.")
        out["suggestions"] = _suggest(ctx)
        return out
    finally:
        ctx.conn.close()
