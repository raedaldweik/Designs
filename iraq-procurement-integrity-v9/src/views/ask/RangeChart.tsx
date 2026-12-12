import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import type { RangeRow, RangeSpec } from '../../data/answers';
import { arCount } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';

/** the scale: percent against the comparable median, from 10% below it to 80% above */
const MIN = -10;
const MAX = 80;
const TICKS = [0, 20, 40, 60, 80];
const at = (pct: number) => `${(((Math.max(MIN, Math.min(MAX, pct)) - MIN) / (MAX - MIN)) * 100).toFixed(2)}%`;
const rel = (v: number, median: number) => (v / median - 1) * 100;
const b2 = (v: number) => v.toFixed(2);
const b1 = (v: number) => v.toFixed(1);
/** "IQD 5.90 bn" · «5.90 مليار د.ع» */
const bn = (v: number, d = 2) => (AR ? `${v.toFixed(d)} مليار د.ع` : `IQD ${v.toFixed(d)} bn`);
const plus = (p: number) => `+${p}%`;
/** "6 units" · «6 وحدات» */
const units = (q: number) => (AR ? arCount(q, 'وحدة واحدة', 'وحدتان', 'وحدات', 'وحدة') : `${q} ${q === 1 ? 'unit' : 'units'}`);

/** The key to the marks, for the panel's header. */
export function RangeKey() {
  return (
    <div className="ak9-key" aria-hidden="true">
      <span>
        <i className="dot" />
        {tr('Bid, a unit')}
      </span>
      <span>
        <i className="band" />
        {tr('Comparable range')}
      </span>
      <span>
        <i className="med" />
        {tr('Comparable median')}
      </span>
    </div>
  );
}

/**
 * Each line of the price schedule as a dot against the comparable prices: the median as a tick, the range of the
 * comparable contracts as a band where they priced the same configuration, and the bid as a dot, all as a percentage
 * of the median so that a scanner and a training course share one scale. The total for all five lines closes it.
 */
export function RangeChart({ spec }: { spec: RangeSpec }) {
  const tip = useChartTip();
  const row = (r: RangeRow) => {
    const lo = r.lo !== undefined ? rel(r.lo, r.median) : null;
    const hi = r.hi !== undefined ? rel(r.hi, r.median) : null;
    const diff = Math.round((r.total - r.totalMedian) * 10) / 10;
    const name = AR
      ? `${r.label}: العطاء ${b2(r.unit)} مليار للوحدة مقابل وسيط ${b2(r.median)}، ${plus(r.pct)}`
      : `${r.label}: bid IQD ${b2(r.unit)} bn a unit against a median of ${b2(r.median)}, ${plus(r.pct)}`;
    return (
      <li
        key={r.key}
        className="ak9-rc-row"
        {...markProps<HTMLLIElement>(
          tip,
          () => (
            <>
              <b>{r.label}</b>
              <TipRow color="var(--cta)" label={tr('Bid, a unit')} value={bn(r.unit)} on />
              <TipRow color="var(--text)" label={tr('Median of {n} contracts', { n: r.n })} value={bn(r.median)} />
              {r.lo !== undefined && r.hi !== undefined && <TipRow color="var(--gold)" label={tr('Comparable range')} value={`${b2(r.lo)}–${b2(r.hi)}`} />}
              <TipRow label={tr('Difference, {q}', { q: units(r.qty) })} value={bn(diff, 1)} />
            </>
          ),
          { label: name, place: 'beside' },
        )}
      >
        <span className="ak9-rc-l">
          <b>{r.short ?? r.label}</b>
          <small className="num">
            {AR ? `${r.qty} × ${b2(r.unit)} مليار · الوسيط ${b2(r.median)}` : `${r.qty} × IQD ${b2(r.unit)} bn · median ${b2(r.median)}`}
          </small>
        </span>
        <span className="ak9-rc-plot" aria-hidden="true">
          {lo !== null && hi !== null && <span className="ak9-rc-band" style={{ insetInlineStart: at(lo), width: `calc(${at(hi)} - ${at(lo)})` }} />}
          <span className="ak9-rc-link" style={{ insetInlineStart: at(0), width: `calc(${at(r.pct)} - ${at(0)})` }} />
          <span className="ak9-rc-dot" style={{ insetInlineStart: at(r.pct) }} />
        </span>
        <b className="ak9-rc-v num">
          <bdi dir="ltr">{plus(r.pct)}</bdi>
        </b>
      </li>
    );
  };
  const all = spec.all;
  return (
    <div className="ak9-rc">
      <div className="ak9-rc-axis" aria-hidden="true">
        <span />
        <span className="ak9-rc-plot">
          {TICKS.map((t) => (
            <i key={t} style={{ insetInlineStart: at(t) }}>
              {t === 0 ? tr('Median') : <bdi dir="ltr">{plus(t)}</bdi>}
            </i>
          ))}
        </span>
        <span />
      </div>
      <ul className="ak9-rc-list">
        {spec.rows.map(row)}
        <li className="ak9-rc-row is-all" aria-label={AR ? `الفقرات الخمس: ${b1(all.total)} مليار مقابل ${b1(all.totalMedian)}، ${plus(all.pct)}` : `All five lines: IQD ${b1(all.total)} bn against ${b1(all.totalMedian)}, ${plus(all.pct)}`}>
          <span className="ak9-rc-l">
            <b>{tr('All five lines')}</b>
            <small className="num">{AR ? `${b1(all.total)} مليار مقابل ${b1(all.totalMedian)}` : `IQD ${b1(all.total)} bn against ${b1(all.totalMedian)}`}</small>
          </span>
          <span className="ak9-rc-plot" aria-hidden="true">
            <span className="ak9-rc-link" style={{ insetInlineStart: at(0), width: `calc(${at(all.pct)} - ${at(0)})` }} />
            <span className="ak9-rc-dot" style={{ insetInlineStart: at(all.pct) }} />
          </span>
          <b className="ak9-rc-v num">
            <bdi dir="ltr">{plus(all.pct)}</bdi>
          </b>
        </li>
      </ul>
      {/* grid lines run through every row */}
      <div className="ak9-rc-grid" aria-hidden="true">
        <span />
        <span className="ak9-rc-plot">
          {TICKS.map((t) => (
            <i key={t} className={t === 0 ? 'is-med' : ''} style={{ insetInlineStart: at(t) }} />
          ))}
        </span>
        <span />
      </div>
      {tip.el}
    </div>
  );
}
