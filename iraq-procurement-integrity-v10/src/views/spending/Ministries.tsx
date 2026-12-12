import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { MinistryLogo } from '../../components/ministry';
import { ministryById } from '../../data/ministries';
import { NATIONAL, SCOPES, type Scope } from '../../data/spending';
import { fmtInt, fmtPct, iqd } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { ptsBare } from './fmt';

type Sort = 'allocated' | 'paid' | 'ye';
const VAL: Record<Sort, (s: Scope) => number> = { allocated: (s) => s.allocated, paid: (s) => s.paidShare, ye: (s) => s.yearEnd[1] };
const pct1 = (v: number) => fmtPct(v, 1);

/** A row's bar: paid to date, the forecast to 31 December beyond it, and the range around the likely end. */
function Bar({ s }: { s: Scope }) {
  return (
    <span className="sp-mbar" aria-hidden="true">
      <i className="fc" style={{ width: `${s.yearEnd[1] * 100}%` }} />
      <i className="paid" style={{ width: `${s.paidShare * 100}%` }} />
      <i className="rng" style={{ insetInlineStart: `${s.yearEnd[0] * 100}%`, width: `${(s.yearEnd[2] - s.yearEnd[0]) * 100}%` }} />
    </span>
  );
}

/**
 * The 12 ministries, sortable, each with its allocation, share paid and forecast at 31 December. Choosing one
 * scopes the projection to it; choosing it again, or All ministries, goes back to the whole budget.
 */
export function Ministries({ m, onMinistry }: { m: string | null; onMinistry: (id: string | null) => void }) {
  const { go } = useNav();
  const tip = useChartTip();
  const [sort, setSort] = useState<{ k: Sort; up: boolean }>({ k: 'allocated', up: false });
  const rows = useMemo(() => [...SCOPES].sort((a, b) => (VAL[sort.k](b) - VAL[sort.k](a)) * (sort.up ? -1 : 1)), [sort]);
  const by = (k: Sort) => setSort((x) => (x.k === k ? { k, up: !x.up } : { k, up: false }));
  const SORTS: { k: Sort; label: string }[] = [
    { k: 'allocated', label: tr('Allocated') },
    { k: 'paid', label: tr('Paid') },
    { k: 'ye', label: tr('31 Dec') },
  ];
  const sortName = SORTS.find((x) => x.k === sort.k)!.label;
  const sel = m ? rows.find((r) => r.id === m)! : null;

  const row = (r: Scope) => {
    const on = r.id === m || (r.id === null && m === null);
    const all = r.id === null;
    const name = all ? tr('All ministries') : ministryById(r.id!).short;
    const node = () => (
      <>
        <b>{all ? tr('All 12 ministries') : ministryById(r.id!).brief}</b>
        <TipRow label={tr('Allocation')} value={iqd(r.allocated)} />
        <TipRow label={tr('Committed')} value={`${pct1(r.committedShare)} · ${iqd(r.committed)}`} />
        <TipRow color="var(--gold)" label={tr('Paid to 9 Dec')} value={`${pct1(r.paidShare)} · ${iqd(r.paid)}`} />
        <TipRow color="var(--gold-hi)" label={tr('Forecast at 31 Dec')} value={`${fmtPct(r.yearEnd[1])} (${fmtPct(r.yearEnd[0])}–${fmtPct(r.yearEnd[2])})`} />
        <TipRow label={tr('Behind plan')} value={`${ptsBare(r.gapPts)} · ${iqd(Math.round(r.gapIqd))}`} />
        <TipRow label={tr('Projects')} value={tr('{n} · {d} delayed · {s} stalled', { n: fmtInt(r.projects), d: fmtInt(r.delayed), s: fmtInt(r.stalled) })} />
        <div className="tip-act">{all ? (on ? tr('Showing all ministries') : tr('Select to show all ministries')) : on ? tr('Select again to show all ministries') : tr('Select to show this ministry')}</div>
      </>
    );
    return (
      <li key={r.id ?? 'all'} className={all ? 'is-all' : undefined}>
        <button
          className={`sp-mrow ${on ? 'on' : ''}`}
          aria-pressed={on}
          {...markProps<HTMLButtonElement>(tip, node, { place: 'beside', onSelect: () => onMinistry(all || on ? null : r.id) })}
        >
          <span className="sp-mname">
            <MinistryLogo id={r.id ?? 'state'} size={20} />
            <span>{name}</span>
          </span>
          <span className="r num sp-malloc">{fmtInt(r.allocated)}</span>
          <Bar s={r} />
          <span className="r num sp-mpaid">{pct1(r.paidShare)}</span>
          <span className="r num sp-mye">{fmtPct(r.yearEnd[1])}</span>
        </button>
      </li>
    );
  };

  return (
    <section className="panel sp-panel sp-mins" aria-labelledby="sp-mins-h">
      <header className="ph">
        <h2 id="sp-mins-h">
          {tr('Ministries')}
          <span className="sub">{tr('IQD bn')}</span>
        </h2>
        {sel ? (
          <button className="sp-link" onClick={() => go('projects', null, null, { status: 'delayed', m: sel.id! })}>
            {tr('Delayed projects: {n}', { n: fmtInt(sel.delayed) })}
            <ArrowUpRight size={12} className="flip" />
          </button>
        ) : (
          <button className="sp-link" onClick={() => go('projects', null, null, { status: 'paidAhead' })}>
            {tr('Paid ahead of progress seen: {n}', { n: fmtInt(NATIONAL.paidAhead) })}
            <ArrowUpRight size={12} className="flip" />
          </button>
        )}
      </header>
      <div className="sp-mhead" role="group" aria-label={tr('Sort ministries')}>
        <span>{tr('Ministry')}</span>
        {SORTS.map((x) => {
          const on = sort.k === x.k;
          const I = on && sort.up ? ArrowUp : ArrowDown;
          return (
            <button key={x.k} className={`sp-msort sp-msort-${x.k} ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => by(x.k)} title={tr('Sort by {s}', { s: x.label })}>
              {x.label}
              <I size={11} strokeWidth={2.4} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <ul className="sp-mlist fit-scroll" tabIndex={0} aria-label={tr('Ministries, by {s}', { s: sortName })}>
        {row(NATIONAL)}
        {rows.map(row)}
      </ul>
      <footer className="sp-mfoot">
        <span className="sp-mkey" aria-hidden="true">
          <span>
            <i className="k-paid" />
            {tr('Paid')}
          </span>
          <span>
            <i className="k-fc" />
            {tr('Forecast to 31 Dec')}
          </span>
          <span>
            <i className="k-rng" />
            {tr('Range')}
          </span>
        </span>
      </footer>
      {tip.el}
    </section>
  );
}
