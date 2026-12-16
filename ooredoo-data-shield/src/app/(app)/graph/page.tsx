'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Braces,
  CardSim,
  Check,
  ChevronDown,
  Copy,
  Lock,
  MapPin,
  MessageSquareText,
  RotateCcw,
  Smartphone,
  UserRound,
  Waypoints,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Empty, Modal } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import { Code, CopyButton, GraphCanvas, Method, TypeMark } from '@/components/graph-canvas';
import type { Action, GraphAnswer, GraphAskRequest, GraphData, GraphNode, GraphNodeType, GraphProp, GraphSuggestion } from '@/lib/types';

const PLURAL: Record<GraphNodeType, string> = {
  Subscriber: 'Subscribers',
  Device: 'Devices',
  Ticket: 'Tickets',
  Payment: 'Payments',
  Plan: 'Plans',
  Region: 'Regions',
};


/* ───────────────────────────── an answer ───────────────────────────── */

function Answer({ a, shown, onShow }: { a: GraphAnswer; shown: boolean; onShow: () => void }) {
  const [open, setOpen] = useState(true);
  const methods = a.table?.methods;
  return (
    <div className="gx-a">
      <p>{a.answer}</p>

      {a.table && a.table.rows.length > 0 && (
        <div className="gx-tbl">
          <table>
            <thead>
              <tr>
                {a.table.columns.map((c, i) => (
                  <th key={c} className={cx(i > 0 && !methods && typeof a.table!.rows[0][i] === 'number' && 'num')}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => {
                    if (methods && i === 1) {
                      const m = row[2] as GraphProp['m'];
                      return (
                        <td key={i} className="val">
                          <span className={cx('pv', m !== 'RETAIN' && m !== 'MIXED' && m)}>{String(cell)}</span>
                        </td>
                      );
                    }
                    if (methods && i === 2) {
                      return (
                        <td key={i}>
                          <Method m={cell as GraphProp['m']} />
                        </td>
                      );
                    }
                    return (
                      <td key={i} className={cx(typeof cell === 'number' && 'num', i === 0 && 'k', /^[0-9a-f]{8}$/.test(String(cell)) && 'id')}>
                        {typeof cell === 'number' ? num(cell) : cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {a.code && (
        <div className={cx('gx-code', open && 'open')}>
          <div className="gx-code-h">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              <Braces size={13} />
              {a.code.title}
              <ChevronDown size={13} className="chev" />
            </button>
            <span className="gx-tag">not run here</span>
            {open && <CopyButton text={a.code.text} />}
          </div>
          {open && (
            <>
              <Code text={a.code.text} />
              <p className="gx-note">{a.code.note}</p>
            </>
          )}
        </div>
      )}

      {a.graph && !shown && (
        <button type="button" className="gx-show" onClick={onShow}>
          <Waypoints size={13} /> Show on the graph
        </button>
      )}
    </div>
  );
}

/* ───────────────────────────── the page ───────────────────────────── */

interface Turn {
  id: number;
  q: string;
  a: GraphAnswer | null;
}
interface View {
  key: number | 'overview';
  graph: GraphData;
  focus: string[];
  caption: string | null;
}

export default function GraphPage() {
  const { backend, run, fail } = useApp();
  const { data: overview } = useAsync(() => api.graph(), [run?.id, run?.state], backend === 'up');

  const [view, setView] = useState<View | null>(null);
  const [thread, setThread] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [definition, setDefinition] = useState(false);
  const seq = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const lastTurn = useRef<HTMLDivElement>(null);

  // a new protected copy is a new graph: start again from its overview
  const stamp = overview?.available ? overview.run_id : null;
  useEffect(() => {
    setThread([]);
    setView(overview?.available ? { key: 'overview', graph: overview.sample, focus: [], caption: overview.caption } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);

  const ask = useCallback(
    async (req: GraphAskRequest, label: string) => {
      if (busy || !overview?.available) return;
      const id = ++seq.current;
      setThread((t) => [...t, { id, q: label, a: null }]);
      setBusy(true);
      try {
        const [a] = await Promise.all([
          api.askGraph({ ...req, run_id: overview.run_id ?? undefined }),
          new Promise((r) => setTimeout(r, 520)),
        ]);
        setThread((t) => t.map((m) => (m.id === id ? { ...m, q: a.question || m.q, a } : m)));
        if (a.graph) setView({ key: id, graph: a.graph, focus: a.focus, caption: a.caption });
      } catch (e) {
        setThread((t) => t.filter((m) => m.id !== id));
        fail(e, 'The graph could not answer');
      } finally {
        setBusy(false);
      }
    },
    [busy, overview, fail],
  );

  // keep the newest question at the top of the thread, so its answer reads downwards
  useEffect(() => {
    const box = scroller.current;
    const el = lastTurn.current;
    if (box && el) box.scrollTo({ top: el.offsetTop - 4, behavior: 'smooth' });
  }, [thread]);

  const suggest = (s: GraphSuggestion) => void ask({ intent: s.intent }, s.label);
  const last = thread[thread.length - 1];
  const followUps = last?.a ? last.a.suggestions : [];

  if (!overview) {
    return (
      <div className="gx">
        <section className="card gx-map" aria-busy />
        <section className="card gx-chat" aria-busy />
      </div>
    );
  }

  if (!overview.available || !view) {
    return (
      <section className="card gx-none">
        <Empty
          icon={Waypoints}
          title="No graph yet"
          action={
            <Link className="btn btn-primary" href="/workspace">
              Protect the customer database <ArrowRight size={15} />
            </Link>
          }
        >
          {overview.reason ?? 'There is no protected copy yet.'} The graph is drawn from a protected copy, never from the source.
        </Empty>
      </section>
    );
  }

  return (
    <>
      <div className="gx">
        {/* ───── the graph ───── */}
        <section className="card gx-map" aria-label="Graph">
          <header className="gx-bar">
            <div className="gx-title">
              <h2>
                {view.caption ?? overview.caption}
                <span className="tnum">
                  {num(view.graph.nodes.length)} nodes · {num(view.graph.edges.length)} links
                </span>
              </h2>
              <p className="gx-safe">
                <Lock size={13} strokeWidth={2.2} /> Linked by the hashed subscriber key. No name, number or ID is in this graph.
              </p>
            </div>
            <div className="gx-tools">
              {view.key !== 'overview' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setView({ key: 'overview', graph: overview.sample, focus: [], caption: overview.caption })}
                >
                  <RotateCcw size={14} /> Overview
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDefinition(true)}>
                <Braces size={14} /> Definition
              </button>
            </div>
          </header>

          <GraphCanvas
            graph={view.graph}
            focus={view.focus}
            onPick={(n) => void ask({ intent: 'neighbourhood', subscriber: n.id }, `What is connected to ${n.label}?`)}
          />

          <footer className="gx-foot">
            <ul className="gx-legend" aria-label="What is in the graph">
              {overview.schema.nodes.map((n) => (
                <li key={n.type} title={`${num(n.count)} ${PLURAL[n.type].toLowerCase()} from ${n.table}`}>
                  <TypeMark type={n.type} />
                  <span>{PLURAL[n.type]}</span>
                  <b className="tnum">{num(n.count)}</b>
                </li>
              ))}
            </ul>
            <span className="gx-keys">
              <span>
                <i className="k-churn" /> churned
              </span>
              <span>
                <i className="k-due" /> not paid
              </span>
              {view.focus.length > 0 && (
                <span>
                  <i className="k-on" /> the answer
                </span>
              )}
            </span>
          </footer>
        </section>

        {/* ───── ask ───── */}
        <section className="card gx-chat" aria-label="Ask the graph">
          <header className="gx-chat-h">
            <div className={cx('orb', busy && 'busy')}>
              <div className="orb-art" aria-hidden />
            </div>
            <div>
              <h2>Ask the graph</h2>
              <p>Rules engine · reads the protected copy only</p>
            </div>
          </header>

          <div className="gx-thread" ref={scroller}>
            {thread.length === 0 ? (
              <div className="gx-intro">
                <p>
                  The protected tables still link up, because the same subscriber always hashes to the same key. Ask about the relationships.
                  Nobody&apos;s identity comes back.
                </p>
                <div className="gx-sugg">
                  {overview.suggestions.map((s) => (
                    <button key={s.intent} type="button" onClick={() => suggest(s)}>
                      <span>{s.label}</span>
                      <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
                <p className="gx-bq">
                  <Braces size={14} />
                  <span>
                    On BigQuery this is a property graph defined over the same protected tables. Every answer shows the GQL for it.
                  </span>
                </p>
              </div>
            ) : (
              thread.map((t, i) => (
                <div key={t.id} className="gx-turn" ref={i === thread.length - 1 ? lastTurn : undefined}>
                  <div className="gx-q">{t.q}</div>
                  {t.a ? (
                    <Answer
                      a={t.a}
                      shown={view.key === t.id}
                      onShow={() => t.a?.graph && setView({ key: t.id, graph: t.a.graph, focus: t.a.focus, caption: t.a.caption })}
                    />
                  ) : (
                    <div className="gx-wait" aria-label="Working">
                      <i />
                      <i />
                      <i />
                    </div>
                  )}
                </div>
              ))
            )}
            {followUps.length > 0 && (
              <div className="gx-next">
                {followUps.map((s) => (
                  <button key={s.intent} type="button" onClick={() => suggest(s)}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            className="gx-form"
            onSubmit={(e) => {
              e.preventDefault();
              const q = text.trim();
              if (!q || busy) return;
              setText('');
              void ask({ question: q }, q);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ask about the relationships"
              aria-label="Ask the graph"
              maxLength={280}
            />
            <button type="submit" disabled={!text.trim() || busy} aria-label="Ask">
              <ArrowUp size={17} strokeWidth={2.4} />
            </button>
          </form>
        </section>
      </div>

      {definition && overview.ddl && (
        <Modal
          wide
          title="How the tables become a graph"
          sub={overview.ddl_note}
          icon={
            <span className="pane-ico">
              <Braces size={18} />
            </span>
          }
          onClose={() => setDefinition(false)}
        >
          <div className="gx-ddl">
            <ul className="gx-rel">
              {overview.schema.edges.map((e) => (
                <li key={e.type}>
                  <TypeMark type={e.from} />
                  <span>{e.from}</span>
                  <em>{e.type}</em>
                  <TypeMark type={e.to} />
                  <span>{e.to}</span>
                  <b className="tnum">{num(e.count)}</b>
                </li>
              ))}
            </ul>
            <div className="gx-code open">
              <div className="gx-code-h">
                <span>
                  <Braces size={13} /> BigQuery
                </span>
                <CopyButton text={overview.ddl} />
              </div>
              <Code text={overview.ddl} />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
