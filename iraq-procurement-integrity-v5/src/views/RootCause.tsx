import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Info } from 'lucide-react';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, useSize, useTip } from '../components/ui';
import { CONTRIBUTORS, EFFECTS, LEVELS, NET_CHANGE, PERIOD, RC_DEFAULT_PATH, rcChildren, TOP_CONTRIBUTOR, type RcNode } from '../data/analytics';
import { ministryById } from '../data/ministries';
import { tenderById } from '../data/tenders';
import { fmtPct, iqd, iqdBare } from '../lib/format';
import { AR, tr } from '../lib/i18n';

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

export function RootCause({ onOpenFile, onOpenNetwork, onOpenTenders }: { onOpenFile: (tid: string) => void; onOpenNetwork: () => void; onOpenTenders: (scope?: Record<string, string>) => void }) {
  const [path, setPath] = useState<string[]>(RC_DEFAULT_PATH);
  const tip = useTip();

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
      const from = box(d === 0 ? 'root' : `${d - 1}:${cols[d - 1].sel.id}`);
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

  return (
    <>
      {/* ── what changed ── */}
      <section className="an-tiles">
        <div className="panel an-tile">
          <span className="an-tile-label">{tr('Previous period')}</span>
          <b className="num">
            <Money bn={PERIOD.prev.value} />
          </b>
          <span className="an-tile-note">{PERIOD.prev.label}</span>
        </div>
        <div className="panel an-tile">
          <span className="an-tile-label">{tr('Current period')}</span>
          <b className="num">
            <Money bn={PERIOD.cur.value} />
          </b>
          <span className="an-tile-note">{PERIOD.cur.label}</span>
        </div>
        <div className="panel an-tile is-key">
          <span className="an-tile-label">{tr('Net change in flagged value')}</span>
          <b className="num">
            {!AR && <small>IQD</small>}
            <span className="en">+{NET_CHANGE}</span>
            <small className="unit">{AR ? `${bnUnit} د.ع` : bnUnit}</small>
          </b>
          <span className="an-tile-note">
            <span className="en">+{fmtPct(pct, 1)}</span> {tr('on the previous period')}
          </span>
        </div>
        <div className="panel an-tile">
          <span className="an-tile-label">{tr('Largest single contributor')}</span>
          <b className="num">
            <Money bn={TOP_CONTRIBUTOR.v} />
          </b>
          <span className="an-tile-note">
            <span className="mono">{TOP_CONTRIBUTOR.tender}</span> · {tr('Without it')} <span className="en num">{delta(without)}</span> {bnUnit}
          </span>
        </div>
      </section>

      {/* ── where it came from ── */}
      <Panel
        className="rc-tree-panel"
        title={tr('Decomposition of the change')}
        sub={tr('Flagged value · {a} against {b} · IQD bn', { a: PERIOD.cur.label, b: PERIOD.prev.label })}
        right={
          <>
            <span className="rc-legend">
              <span>
                <i className="up" />
                {tr('Increase')}
              </span>
              <span>
                <i className="down" />
                {tr('Decrease')}
              </span>
            </span>
            <AiTag kind="sql" />
          </>
        }
      >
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

          <div className="rc-col rc-col-root">
            <header>
              <b>{tr('Net change')}</b>
            </header>
            <div className="rc-stack">
              <div
                className="rc-root"
                ref={(el) => {
                  rows.current.root = el;
                }}
              >
                <span>{tr('Flagged value')}</span>
                <b className="num en">
                  {delta(NET_CHANGE)} <small>{bnUnit}</small>
                </b>
                <span className="en num">+{fmtPct(pct, 1)}</span>
              </div>
            </div>
          </div>

          {cols.map((c, d) => {
            const { lo, hi } = range(c.nodes.map((n) => n.v));
            return (
              <div key={d} className="rc-col">
                <header>
                  <span className="rc-n num">{d + 1}</span>
                  <b>{LEVELS[d]}</b>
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
                          onClick={() => setPath([...trail.slice(0, d).map((t) => t.id), n.id])}
                          onMouseMove={(e) =>
                            tip.show(
                              e,
                              <>
                                <b>{n.label}</b>
                                <div className="tip-row">
                                  <span>{tr('Change in flagged value')}</span>
                                  <span>
                                    {delta(n.v)} {bnUnit}
                                  </span>
                                </div>
                                <div className="tip-row">
                                  <span>{tr('Share of net change')}</span>
                                  <span>{share(n.v)}</span>
                                </div>
                              </>,
                            )
                          }
                          onMouseLeave={tip.hide}
                        >
                          <span className="rc-row">
                            {n.ministry && <MinistryLogo id={n.ministry} size={22} />}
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
        {leaf && (
          <footer className="rc-path">
            <div className="rc-path-main">
              <span className="label">{tr('Selected path')}</span>
              <ol>
                {trail.map((n, d) => (
                  <li key={d}>{n.label}</li>
                ))}
              </ol>
              {leafTender && (
                <p>
                  <span className="mono">{leafTender.id}</span> · {leafTender.title} · {iqd(leafTender.value)}
                </p>
              )}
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

      <section className="rc-lower">
        {/* ── what kind of change it was ── */}
        <Panel title={tr('Change by effect')} sub={tr('IQD bn · adds up to the net change')}>
          <ul className="rc-effects">
            {EFFECTS.map((e) => (
              <li key={e.id}>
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
            {tr('Volume is the change in contract value at the previous flag rate. Flag rate is the change in the share flagged at current volume. Detection coverage is value flagged only by indicators activated during the period.')}
          </p>
        </Panel>

        {/* ── the items behind it ── */}
        <Panel title={tr('Largest contributors')} sub={tr('Tenders and programmes with the largest change, IQD bn')}>
          <ol className="rc-items">
            {CONTRIBUTORS.map((c) => (
              <li key={c.id}>
                <MinistryLogo id={c.ministry} size={34} />
                <div className="rc-item-main">
                  <b>{c.title}</b>
                  <span>
                    {ministryById(c.ministry).short} · {c.cause}
                  </span>
                </div>
                <div className="rc-item-bar">
                  <DeltaBar v={c.v} lo={conRange.lo} hi={conRange.hi} />
                </div>
                <b className="num en rc-item-v">{delta(c.v)}</b>
                {c.tender ? (
                  <button className="btn sm" onClick={() => onOpenFile(c.tender!)} aria-label={`${tr('Open file')}: ${c.title}`} title={`${iqd(c.v)} · ${c.tender}`}>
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
        </Panel>
      </section>
      {tip.el}
    </>
  );
}
