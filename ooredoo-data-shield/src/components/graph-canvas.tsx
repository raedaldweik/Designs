'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CardSim, Check, Copy, MapPin, MessageSquareText, Smartphone, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '@/lib/format';
import { hubWidth, isHub, layout, NODE_R, type Pt } from '@/lib/graph-layout';
import { ACTION_LABEL } from '@/lib/meta';
import type { Action, GraphData, GraphNode, GraphNodeType, GraphProp } from '@/lib/types';

/* The protected copy drawn as a graph, and the small pieces that go with it.
   Used by the Graph screen and by answers in Ask. */

export const GLYPH: Record<GraphNodeType, LucideIcon | null> = {
  Subscriber: UserRound,
  Device: Smartphone,
  Ticket: MessageSquareText,
  Payment: null,
  Plan: CardSim,
  Region: MapPin,
};

/* ───────────────────────────── small pieces ───────────────────────────── */

export const methodLabel = (m: GraphProp['m']) => (m === 'MIXED' ? 'Per type' : m ? ACTION_LABEL[m as Action] ?? m : null);

export function Method({ m }: { m: GraphProp['m'] }) {
  const label = methodLabel(m);
  return label ? <span className={cx('mpill sm', m)}>{label}</span> : null;
}

/** GQL and DDL with the keywords, labels and strings picked out. Text nodes only. */
const TOKENS =
  /\b(CREATE OR REPLACE PROPERTY GRAPH|CREATE OR REPLACE VIEW|NODE TABLES|EDGE TABLES|SOURCE KEY|DESTINATION KEY|SELECT DISTINCT|GROUP BY|ORDER BY|GRAPH|MATCH|RETURN|NEXT|FILTER|LIMIT|DESC|AS|KEY|REFERENCES|LABEL|FROM|COUNT|DISTINCT|SUM|LABELS|TO_JSON)\b|('[^']*')|(:[A-Z][A-Za-z]+)/g;

export function Code({ text }: { text: string }) {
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

export function CopyButton({ text }: { text: string }) {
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
export function TypeMark({ type }: { type: GraphNodeType }) {
  const Icon = GLYPH[type];
  return <i className={cx('gx-mark', type)}>{Icon && <Icon size={type === 'Subscriber' ? 11 : 10} strokeWidth={2.2} />}</i>;
}

/* ───────────────────────────── the canvas ───────────────────────────── */

export function GraphCanvas({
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
