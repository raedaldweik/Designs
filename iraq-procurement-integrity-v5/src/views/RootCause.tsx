import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Info } from 'lucide-react';
import { ChartKey } from '../components/charts/LineChart';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Seg, useSize } from '../components/ui';
import { CONTRIBUTORS, EFFECTS, LEVELS, NET_CHANGE, PERIOD, RC_DEFAULT_PATH, rcChildren, TOP_CONTRIBUTOR, type RcNode } from '../data/analytics';
import { ministryById } from '../data/ministries';
import { tenderById } from '../data/tenders';
import { fmtPct, iqd, iqdBare } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import type { Head } from './Analytics';

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
/** +186.4 · −14, always read left to right */
const delta = (v: number) => `${sign(v)}${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 1 })}`;
const bnUnit = tr('bn');
/** A contribution as a share of the net change: 73% · −5% */
const share = (v: number) => `${v < 0 ? '−' : ''}${Math.round((Math.abs(v) / NET_CHANGE) * 100)}%`;

/** A bar that grows right for an increase and left for a decrease, from a zero line placed for the column. */
function DeltaBar({ v, lo, hi }: { v: number; lo: number; hi: number }) {
  const span = hi - lo || 1;
  const zero = (-lo / span) * 100;
  const w = (Math.abs(v) / span) * 100;
  return (
    <span className="rc-bar" aria-hidden>
      <i className={v >= 0 ? 'up' : 'down'} style={{ left: `${v >= 0 ? zero : zero - w}%`, width: `${Math.max(w, 0.8)}%` }} />
      <em style={{ left: `${zero}%` }} />
    </span>
  );
}
const range = (vals: number[]) => ({ lo: Math.min(0, ...vals), hi: Math.max(0, ...vals) });
const UP = 'var(--worse, var(--s2))';
const DOWN = 'var(--better, var(--s3))';

/** Flagged tenders behind a branch: one where a single tender explains it, otherwise a count drawn from its size. Synthetic. */
function records(key: string, n: RcNode): number {
  if (n.tender) return 1;
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 997;
  return Math.max(2, Math.round(Math.abs(n.v) / 4.5) + (h % 6));
}

export function RootCause({ head, onOpenFile, onOpenNetwork, onOpenTenders }: { head: Head; onOpenFile: (tid: string) => void; onOpenNetwork: () => void; onOpenTenders: (scope?: Record<string, string>) => void }) {
  const [path, setPath] = useState<string[]>(RC_DEFAULT_PATH);
  const [side, setSide] = useState<'items' | 'effects'>('items');
  const tip = useChartTip();

  // One column per level, each the children of the row selected in the column before it.
  // A selection is carried down its largest contributor, so the tree is always drawn to its last level.
  const cols = useMemo(() => {
    const out: { nodes: RcNode[]; sel: RcNode }[] = [];
    let parent = NET_CHANGE;
    const ids: string[] = [];
    for (let d = 0; d < LEVELS.length; d++) {
      const nodes = rcChildren(ids, parent);
      const sel = nodes.find((n) => n.id === path[d]) ?? [...nodes].sort((p, q) => Math.abs(q.v) - Math.abs(p.v))[0];
      out.push({ nodes, sel });
      ids.push(sel.id);
      parent = sel.v;
    }
    return out;
  }, [path]);

  // the branches are drawn from the measured positions of the rows, so they follow any width and either direction
  const [wrap, size] = useSize<HTMLDivElement>();
  const rows = useRef<Record<string, HTMLElement | null>>({});
  const [wires, setWires] = useState<{ d: string; on: boolean; up: boolean; key: string }[]>([]);
  useLayoutEffect(() => {
    const host = wrap.current;
    if (!host || !size.w) return;
    const o = host.getBoundingClientRect();
    const box = (key: string) => {
      const r = rows.current[key]?.getBoundingClientRect();
      return r ? { l: r.left - o.left, r: r.right - o.left, cy: r.top - o.top + r.height / 2 } : null;
    };
    const next: typeof wires = [];
    cols.forEach((c, d) => {
      if (d === 0) return;
      const from = box(`${d - 1}:${cols[d - 1].sel.id}`);
      if (!from) return;
      c.nodes.forEach((n) => {
        const to = box(`${d}:${n.id}`);
        if (!to) return;
        const fwd = from.l < to.l;
        const sx = fwd ? from.r : from.l;
        const ex = fwd ? to.l : to.r;
        const mx = (sx + ex) / 2;
        next.push({ key: `${d}:${n.id}`, on: c.sel.id === n.id, up: n.v >= 0, d: `M${sx} ${from.cy} C${mx} ${from.cy} ${mx} ${to.cy} ${ex} ${to.cy}` });
      });
    });
    setWires(next);
  }, [cols, size.w, size.h, wrap]);

  const trail = cols.map((c) => c.sel);
  const leaf = trail[trail.length - 1];
  const leafTender = leaf?.tender ? tenderById(leaf.tender) : undefined;
  const pct = (PERIOD.cur.value - PERIOD.prev.value) / PERIOD.prev.value;
  const without = NET_CHANGE - TOP_CONTRIBUTOR.v;
  const effRange = range(EFFECTS.map((e) => e.v));
  const conRange = range(CONTRIBUTORS.map((c) => c.v));

  const keyOf = (d: number, id: string) => [...trail.slice(0, d).map((t) => t.id), id].join('/');
  const nodeTip = (d: number, n: RcNode): ReactNode => (
    <>
      <b>{n.label}</b>
      <TipRow color={n.v >= 0 ? UP : DOWN} label={tr('Change in flagged value')} value={`${delta(n.v)} ${bnUnit}`} on />
      <TipRow label={tr('Share of net change')} value={share(n.v)} />
      <TipRow label={tr('Flagged tenders behind it')} value={records(keyOf(d, n.id), n)} />
      {n.tender && <TipRow label={tr('Tender')} value={<bdi className="mono">{n.tender}</bdi>} />}
    </>
  );
  const leafRecords = leaf ? records(keyOf(trail.length - 1, leaf.id), leaf) : 0;

  return (
    <>
      {head([
        { label: tr('Previous period'), value: <Money bn={PERIOD.prev.value} />, note: PERIOD.prev.label },
        { label: tr('Current period'), value: <Money bn={PERIOD.cur.value} />, note: PERIOD.cur.label },
        {
          label: tr('Net change in flagged value'),
          key: true,
          value: (
            <>
              {!AR && <small>IQD</small>}
              <span className="en">+{NET_CHANGE}</span>
              <small className="unit">{AR ? `${bnUnit} د.ع` : bnUnit}</small>
            </>
          ),
          note: (
            <>
              <span className="en">+{fmtPct(pct, 1)}</span> {tr('on the previous period')}
            </>
          ),
        },
        {
          label: tr('Largest single contributor'),
          value: <Money bn={TOP_CONTRIBUTOR.v} />,
          note: (
            <>
              <bdi className="mono">{TOP_CONTRIBUTOR.tender}</bdi> · {tr('Without it')} <span className="en num">{delta(without)}</span> {bnUnit}
            </>
          ),
        },
      ])}

      <section className="an-body rc-body fit-grow">
      {/* ── where it came from ── */}
      <Panel
        className="rc-tree-panel"
        title={tr('Decomposition of the change')}
        sub={tr('Flagged value · {a} against {b} · IQD bn', { a: PERIOD.cur.label, b: PERIOD.prev.label })}
        right={<AiTag kind="sql" />}
      >
        <ChartKey
          box
          items={[
            { label: tr('Increase'), color: UP },
            { label: tr('Decrease'), color: DOWN },
          ]}
        />
        <div className="rc-scroll fit-scroll scroll-cue">
        <div className="rc-tree" ref={wrap}>
          <svg className="rc-wires" width={size.w} height={size.h} aria-hidden>
            {wires
              .filter((x) => !x.on)
              .map((x) => (
                <path key={x.key} d={x.d} className={x.up ? 'up' : 'down'} />
              ))}
            {wires
              .filter((x) => x.on)
              .map((x) => (
                <path key={x.key} d={x.d} className="on" />
              ))}
          </svg>

          {cols.map((c, d) => {
            const { lo, hi } = range(c.nodes.map((n) => n.v));
            // each column breaks down the row chosen in the column before it, and says so
            const within = d ? tr('within {p}', { p: cols[d - 1].sel.label }) : tr('within the net change, {v}', { v: `+${NET_CHANGE} ${bnUnit}` });
            return (
              <div key={d} className="rc-col">
                <header>
                  <span className="rc-n num">{d + 1}</span>
                  <span className="rc-head">
                    <b>{LEVELS[d]}</b>
                    <small title={within}>{within}</small>
                  </span>
                </header>
                <ul className="rc-stack">
                  {c.nodes.map((n) => {
                    const on = c.sel.id === n.id;
                    return (
                      <li key={n.id}>
                        <button
                          ref={(el) => {
                            rows.current[`${d}:${n.id}`] = el;
                          }}
                          className={on ? 'on' : ''}
                          aria-pressed={on}
                          onClick={() => {
                            // the drill redraws the columns under the pointer: the readout of the row clicked goes with it
                            tip.hide();
                            setPath([...trail.slice(0, d).map((t) => t.id), n.id]);
                          }}
                          onMouseEnter={(e) => tip.beside(e.currentTarget, nodeTip(d, n))}
                          onMouseLeave={tip.hide}
                          onFocus={(e) => tip.beside(e.currentTarget, nodeTip(d, n))}
                          onBlur={tip.hide}
                        >
                          <span className="rc-row">
                            {n.ministry && <MinistryLogo id={n.ministry} size={16} />}
                            <span className="rc-name">{n.label}</span>
                            <b className="num en">{delta(n.v)}</b>
                          </span>
                          <DeltaBar v={n.v} lo={lo} hi={hi} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
        </div>
        {leaf && (
          <footer className="rc-path">
            <div className="rc-path-main">
              <span className="vh">{tr('Selected path')}</span>
              <ol>
                {trail.map((n, d) => (
                  <li key={d}>{n.label}</li>
                ))}
              </ol>
              <p>
                {leafTender ? (
                  <>
                    <bdi className="mono">{leafTender.id}</bdi> · {leafTender.title} · {iqd(leafTender.value)}
                  </>
                ) : (
                  tr('{n} flagged tenders behind this branch', { n: leafRecords })
                )}
              </p>
            </div>
            <div className="rc-path-fig">
              <b className="num en">
                {delta(leaf.v)} {bnUnit}
              </b>
              <span>
                <span className="en num">{share(leaf.v)}</span> {tr('of the net change')}
              </span>
            </div>
            <div className="rc-path-acts">
              {leaf.tender ? (
                <button className="btn sm primary" onClick={() => onOpenFile(leaf.tender!)}>
                  {tr('Open tender file')} <ArrowUpRight size={12} className="flip" />
                </button>
              ) : (
                <button className="btn sm" onClick={() => onOpenTenders(trail[0]?.ministry ? { min: trail[0].ministry } : undefined)}>
                  {tr('Open worklist')} <ArrowUpRight size={12} className="flip" />
                </button>
              )}
              {leaf.ring && (
                <button className="btn sm" onClick={onOpenNetwork}>
                  {tr('Open supplier network')} <ArrowUpRight size={12} className="flip" />
                </button>
              )}
            </div>
          </footer>
        )}
      </Panel>

        <aside className="panel rc-side">
          <header className="ph rc-side-tabs">
            <Seg
              label={tr('Show')}
              value={side}
              onChange={setSide}
              options={[
                { v: 'items', label: tr('Largest contributors') },
                { v: 'effects', label: tr('Change by effect') },
              ]}
            />
          </header>
          <div className="rc-side-body fit-scroll scroll-cue">
            {side === 'items' ? (
              <>
                <p className="rc-side-sub">{tr('Change in flagged value, IQD bn')}</p>
                <ol className="rc-items">
                  {CONTRIBUTORS.map((c) => (
                    <li key={c.id}>
                      <MinistryLogo id={c.ministry} size={30} />
                      <div className="rc-item-main">
                        <b>{c.title}</b>
                        <span>
                          {ministryById(c.ministry).short} · {c.cause}
                        </span>
                      </div>
                      <div className="rc-item-fig">
                        <b className="num en rc-item-v">{delta(c.v)}</b>
                        <span
                          className="rc-item-bar"
                          {...markProps<HTMLSpanElement>(
                            tip,
                            () => (
                              <>
                                <b>{c.title}</b>
                                <TipRow color={c.v >= 0 ? UP : DOWN} label={tr('Change in flagged value')} value={`${delta(c.v)} ${bnUnit}`} on />
                                <TipRow label={tr('Share of net change')} value={share(c.v)} />
                                {c.tender && <TipRow label={tr('Tender')} value={<bdi className="mono">{c.tender}</bdi>} />}
                              </>
                            ),
                            { role: 'button', onSelect: c.tender ? () => onOpenFile(c.tender!) : () => onOpenTenders({ min: c.ministry }), label: `${c.title}: ${delta(c.v)} ${bnUnit}` },
                          )}
                        >
                          <DeltaBar v={c.v} lo={conRange.lo} hi={conRange.hi} />
                        </span>
                      </div>
                      {c.tender ? (
                        <button className="btn sm" onClick={() => onOpenFile(c.tender!)} aria-label={`${tr('Open file')}: ${c.title}`}>
                          {tr('Open file')} <ArrowUpRight size={12} className="flip" />
                        </button>
                      ) : (
                        <button className="btn sm ghost" onClick={() => onOpenTenders({ min: c.ministry })} aria-label={`${tr('Open worklist')}: ${ministryById(c.ministry).short}`}>
                          {tr('Worklist')} <ArrowUpRight size={12} className="flip" />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                <p className="an-fine">
                  <Info size={13} />
                  {tr('The analysis shows where the change occurred. It does not establish cause; each item links to the file for review. Excluding the largest contributor, flagged value rose by {v}.', { v: iqdBare(without) })}
                </p>
              </>
            ) : (
              <>
                <p className="rc-side-sub">{tr('IQD bn · adds up to the net change')}</p>
                <ul className="rc-effects">
                  {EFFECTS.map((e) => (
                    <li
                      key={e.id}
                      {...markProps<HTMLLIElement>(tip, () => (
                        <>
                          <b>{e.label}</b>
                          <TipRow color={e.v >= 0 ? UP : DOWN} label={tr('Change in flagged value')} value={`${delta(e.v)} ${bnUnit}`} on />
                          <TipRow label={tr('Share of net change')} value={share(e.v)} />
                        </>
                      ), { label: `${e.label}: ${delta(e.v)} ${bnUnit}` })}
                    >
                      <span className="rc-row">
                        <span className="rc-name">{e.label}</span>
                        <b className="num en">{delta(e.v)}</b>
                      </span>
                      <DeltaBar v={e.v} lo={effRange.lo} hi={effRange.hi} />
                      <p>{e.note}</p>
                    </li>
                  ))}
                </ul>
                <p className="an-fine">
                  <Info size={13} />
                  {tr('Volume is the change in contract value at the previous flag rate. Flag rate is the change in the share flagged at current volume. Detection coverage is value flagged only because records or indicators were added during the period.')}
                </p>
              </>
            )}
          </div>
        </aside>
      </section>
      {tip.el}
    </>
  );
}
