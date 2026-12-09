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
import { hubWidth, isHub, layout, NODE_R, type Pt } from '@/lib/graph-layout';
import { ACTION_LABEL } from '@/lib/meta';
import type { Action, GraphAnswer, GraphAskRequest, GraphData, GraphNode, GraphNodeType, GraphProp, GraphSuggestion } from '@/lib/types';

const GLYPH: Record<GraphNodeType, LucideIcon | null> = {
  Subscriber: UserRound,
  Device: Smartphone,
  Ticket: MessageSquareText,
  Payment: null,
  Plan: CardSim,
  Region: MapPin,
};
const PLURAL: Record<GraphNodeType, string> = {
  Subscriber: 'Subscribers',
  Device: 'Devices',
  Ticket: 'Tickets',
  Payment: 'Payments',
  Plan: 'Plans',
  Region: 'Regions',
};

/* ───────────────────────────── small pieces ───────────────────────────── */

const methodLabel = (m: GraphProp['m']) => (m === 'MIXED' ? 'Per type' : m ? ACTION_LABEL[m as Action] ?? m : null);

function Method({ m }: { m: GraphProp['m'] }) {
  const label = methodLabel(m);
  return label ? <span className={cx('mpill sm', m)}>{label}</span> : null;
}

/** GQL and DDL with the keywords, labels and strings picked out. Text nodes only. */
const TOKENS =
  /\b(CREATE OR REPLACE PROPERTY GRAPH|CREATE OR REPLACE VIEW|NODE TABLES|EDGE TABLES|SOURCE KEY|DESTINATION KEY|SELECT DISTINCT|GROUP BY|ORDER BY|GRAPH|MATCH|RETURN|NEXT|FILTER|LIMIT|DESC|AS|KEY|REFERENCES|LABEL|FROM|COUNT|DISTINCT|SUM|LABELS|TO_JSON)\b|('[^']*')|(:[A-Z][A-Za-z]+)/g;

function Code({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(TOKENS)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    out.push(
      m[1] ? <b key={i++}>{m[1]}</b> : m[2] ? <span key={i++} className="s">{m[2]}</span> : <span key={i++} className="l">{m[3]}</span>,
    );
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <pre className="gx-pre">{out}</pre>;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="gx-copy"
      aria-label="Copy"
      title="Copy"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        });
      }}
    >
      {done ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

/** The small mark used for a node type in the legend and the inspector. */
function TypeMark({ type }: { type: GraphNodeType }) {
  const Icon = GLYPH[type];
  return <i className={cx('gx-mark', type)}>{Icon && <Icon size={type === 'Subscriber' ? 11 : 10} strokeWidth={2.2} />}</i>;
}

/* ───────────────────────────── the canvas ───────────────────────────── */

function GraphCanvas({
  graph,
  focus,
  onPick,
}: {
  graph: GraphData;
  focus: string[];
  onPick: (n: GraphNode) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [pos, setPos] = useState<Map<string, Pt>>(new Map());
  const posRef = useRef(pos);
  const [hot, setHot] = useState<string | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const read = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // settle the new graph, then move every node from where it is to where it belongs
  useEffect(() => {
    if (!size) return;
    const from = posRef.current;
    const to = layout(graph, size.w, size.h, from);
    const parent = new Map<string, string>();
    for (const e of graph.edges) if (!parent.has(e.t)) parent.set(e.t, e.s);
    const mid = { x: size.w / 2, y: size.h / 2 };
    const start = new Map<string, Pt>();
    for (const n of graph.nodes) {
      const end = to.get(n.id) ?? mid;
      const seen = from.get(n.id) ?? from.get(parent.get(n.id) ?? '');
      start.set(n.id, seen ?? { x: mid.x + (end.x - mid.x) * 0.3, y: mid.y + (end.y - mid.y) * 0.3 });
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    const ms = 760;
    let raf = 0;
    const step = (now: number) => {
      const k = still ? 1 : Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = new Map<string, Pt>();
      for (const n of graph.nodes) {
        const a = start.get(n.id) ?? mid;
        const b = to.get(n.id) ?? mid;
        cur.set(n.id, { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e });
      }
      posRef.current = cur;
      setPos(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [graph, size]);

  useEffect(() => setHot(null), [graph]);

  const near = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of graph.edges) {
      if (!m.has(e.s)) m.set(e.s, new Set());
      if (!m.has(e.t)) m.set(e.t, new Set());
      m.get(e.s)!.add(e.t);
      m.get(e.t)!.add(e.s);
    }
    return m;
  }, [graph]);
  const inFocus = useMemo(() => new Set(focus), [focus]);
  const hotNode = hot ? graph.nodes.find((n) => n.id === hot) ?? null : null;
  const lit = (id: string) => !hot || id === hot || near.get(hot)?.has(id);

  const tip = (() => {
    if (!hotNode || !size) return null;
    const p = pos.get(hotNode.id);
    if (!p) return null;
    const right = p.x > size.w * 0.6;
    const height = 62 + hotNode.props.length * 24;
    const reach = isHub(hotNode.type) ? hubWidth(hotNode.label) / 2 + 12 : NODE_R[hotNode.type] + 16;
    return {
      style: {
        top: Math.max(8, Math.min(size.h - height - 8, p.y - 34)),
        ...(right ? { right: size.w - p.x + reach } : { left: p.x + reach }),
      } as React.CSSProperties,
    };
  })();

  return (
    <div className="gx-stage" ref={wrap} data-testid="graph-canvas">
      {size && (
        <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label="The protected copy drawn as a graph">
          <g className="gx-edges">
            {graph.edges.map((e) => {
              const a = pos.get(e.s);
              const b = pos.get(e.t);
              if (!a || !b) return null;
              const hub = e.type === 'OnPlan' || e.type === 'LivesIn';
              const touched = hot !== null && (e.s === hot || e.t === hot);
              const long = touched && Math.hypot(b.x - a.x, b.y - a.y) > 78;
              return (
                <g key={`${e.s}>${e.t}`}>
                  <line
                    className={cx('ge', hub && 'hub', inFocus.has(e.s) && inFocus.has(e.t) && 'on', touched && 'hot', hot !== null && !touched && 'dim')}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                  />
                  {long && (
                    <text className="ge-t" x={a.x + (b.x - a.x) * 0.56} y={a.y + (b.y - a.y) * 0.56 - 5}>
                      {e.type}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
          <g className="gx-nodes">
            {graph.nodes.map((n) => {
              const p = pos.get(n.id);
              if (!p) return null;
              const r = NODE_R[n.type];
              const Icon = GLYPH[n.type];
              const pick = n.type === 'Subscriber';
              const common = {
                className: cx('gn', n.type, inFocus.has(n.id) && 'on', !lit(n.id) && 'dim', n.churned && 'churned', n.tone && 'due', pick && 'pick'),
                transform: `translate(${p.x} ${p.y})`,
                onPointerEnter: () => setHot(n.id),
                onPointerLeave: () => setHot((h) => (h === n.id ? null : h)),
                'data-type': n.type,
                ...(pick
                  ? {
                      role: 'button',
                      tabIndex: 0,
                      'aria-label': `Subscriber ${n.label}${n.churned ? ', churned' : ''}. Show what it connects to.`,
                      onClick: () => onPick(n),
                      onFocus: () => setHot(n.id),
                      onBlur: () => setHot((h) => (h === n.id ? null : h)),
                      onKeyDown: (ev: React.KeyboardEvent) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          onPick(n);
                        }
                      },
                    }
                  : {}),
              };
              if (isHub(n.type)) {
                const w = hubWidth(n.label);
                return (
                  <g key={n.id} {...common}>
                    {inFocus.has(n.id) && <rect className="gn-ring" x={-w / 2 - 4} y={-18} width={w + 8} height={36} rx={18} />}
                    <rect className="gn-pill" x={-w / 2} y={-14} width={w} height={28} rx={14} />
                    {Icon && <Icon className="gn-glyph" x={-w / 2 + 10} y={-6.5} width={13} height={13} strokeWidth={2} />}
                    <text className="gn-hub" x={-w / 2 + 28} y={4}>
                      {n.label}
                    </text>
                  </g>
                );
              }
              return (
                <g key={n.id} {...common}>
                  <circle className="gn-hit" r={Math.max(r + 6, 13)} />
                  {inFocus.has(n.id) && <circle className="gn-ring" r={r + 4.5} />}
                  <circle className="gn-disc" r={r} />
                  {Icon && <Icon className="gn-glyph" x={-r * 0.48} y={-r * 0.48} width={r * 0.96} height={r * 0.96} strokeWidth={2} />}
                  {n.type === 'Subscriber' && (
                    <text className="gn-id" y={r + 14}>
                      {n.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      )}

      {hotNode && tip && (
        <div className="gx-tip" style={tip.style} role="status">
          <div className="gx-tip-h">
            <TypeMark type={hotNode.type} />
            <div>
              <b>{hotNode.type === 'Subscriber' ? `Subscriber ${hotNode.label}` : hotNode.label}</b>
              <span>
                {hotNode.type === 'Subscriber'
                  ? [hotNode.sub, hotNode.churned ? 'churned' : null].filter(Boolean).join(' · ')
                  : hotNode.type}
              </span>
            </div>
          </div>
          <dl>
            {hotNode.props.map((p) => (
              <div key={p.k}>
                <dt>{p.k}</dt>
                <dd>
                  <span className={cx('pv', p.m && p.m !== 'RETAIN' && p.m !== 'MIXED' && p.m)}>{p.v ?? 'null'}</span>
                  {p.m && p.m !== 'RETAIN' && <Method m={p.m} />}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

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
