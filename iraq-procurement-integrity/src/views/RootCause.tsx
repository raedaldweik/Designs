import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronRight, Info } from 'lucide-react';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, useTip } from '../components/ui';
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

export function RootCause({ onOpenFile, onOpenNetwork, onOpenTenders }: { onOpenFile: (tid: string) => void; onOpenNetwork: () => void; onOpenTenders: () => void }) {
  const [path, setPath] = useState<string[]>(RC_DEFAULT_PATH);
  const tip = useTip();

  // one column per level, each the children of the row selected in the column before it
  const cols = useMemo(() => {
    const out: { nodes: RcNode[]; sel?: RcNode }[] = [];
    let parent: number | null = NET_CHANGE;
    for (let d = 0; d < LEVELS.length; d++) {
      if (parent === null) {
        out.push({ nodes: [] });
        continue;
      }
      const nodes = rcChildren(path.slice(0, d), parent);
      const sel = nodes.find((n) => n.id === path[d]);
      out.push({ nodes, sel });
      parent = sel ? sel.v : null;
    }
    return out;
  }, [path]);
  const trail = cols.map((c) => c.sel).filter((n): n is RcNode => !!n);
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
        <div className="rc-tree">
          {cols.map((c, d) => {
            const { lo, hi } = range(c.nodes.map((n) => n.v));
            return (
              <div key={d} className="rc-col">
                <header>
                  <span className="rc-n num">{d + 1}</span>
                  <b>{LEVELS[d]}</b>
                  {d > 0 && trail[d - 1] && (
                    <span className="num en">
                      {delta(trail[d - 1].v)}
                    </span>
                  )}
                </header>
                {c.nodes.length ? (
                  <ul>
                    {c.nodes.map((n) => {
                      const on = c.sel?.id === n.id;
                      return (
                        <li key={n.id}>
                          <button
                            className={on ? 'on' : ''}
                            aria-pressed={on}
                            onClick={() => setPath([...path.slice(0, d), n.id])}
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
                              {d < LEVELS.length - 1 && <ChevronRight size={13} className="flip rc-go" />}
                            </span>
                            <DeltaBar v={n.v} lo={lo} hi={hi} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rc-empty">{tr('Select a row in the previous column to continue the breakdown.')}</p>
                )}
              </div>
            );
          })}
        {leaf && (
          <footer className="rc-path">
            <div className="rc-path-main">
              <span className="label">{tr('Selected path')}</span>
              <ol>
                {trail.map((n) => (
                  <li key={n.id}>{n.label}</li>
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
                <button className="btn sm" onClick={onOpenTenders}>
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
        </div>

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
                  <button className="btn sm" onClick={() => onOpenFile(c.tender!)} aria-label={`${tr('Open tender file')}: ${c.title}`} title={`${iqd(c.v)} · ${c.tender}`}>
                    {tr('Open file')} <ArrowUpRight size={12} className="flip" />
                  </button>
                ) : (
                  <span className="rc-item-none" />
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
