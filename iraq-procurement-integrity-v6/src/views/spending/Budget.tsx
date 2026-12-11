import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ChartKey } from '../../components/charts/LineChart';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { MinistryLogo } from '../../components/ministry';
import { Panel, Seg } from '../../components/ui';
import { ministryById } from '../../data/ministries';
import { MONTHLY } from '../../data/spend';
import { MONTH_END, NATIONAL, PLAN, PLAN_TODAY, reasonsOf, SCOPES, TODAY, valueAt, type Reason, type Scope } from '../../data/spending';
import { fmtInt, fmtPct, iqd, iqdBare } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { C, TimeChart } from './charts';
import { DAY_LABEL, ptsBare } from './fmt';

type Sort = 'gap' | 'paid' | 'allocated';
const SORTS: Record<Sort, (s: Scope) => number> = { gap: (s) => -s.gapIqd, paid: (s) => s.paidShare, allocated: (s) => -s.allocated };

/** a ministry's reason for being behind, in a line */
export function reasonText(s: Scope, r: Reason) {
  if (r.key === 'sites') return tr('{a} of {b} projects delayed or stalled', { a: fmtInt(s.delayed + s.stalled), b: fmtInt(s.projects) });
  if (r.key === 'contract') return tr('{p} of the allocation not yet under contract', { p: fmtPct(1 - s.committedShare) });
  return tr('{v} under contract and not yet paid', { v: iqd(s.committed - s.paid) });
}

/** The default view: how far each ministry has got with its 2026 allocation, against the plan. */
export function BudgetView({ s, onMinistry }: { s: Scope; onMinistry: (id: string | null) => void }) {
  const [sort, setSort] = useState<Sort>('gap');
  const rows = useMemo(() => [...SCOPES].sort((a, b) => SORTS[sort](a) - SORTS[sort](b)), [sort]);
  const worst = useMemo(() => [...SCOPES].sort((a, b) => b.gapIqd - a.gapIqd).slice(0, 3), []);
  const worstShare = worst.reduce((a, w) => a + w.gapIqd, 0) / NATIONAL.gapIqd;
  const name = s.id ? ministryById(s.id).short : tr('All ministries');
  const tip = useChartTip();
  const { go } = useNav();

  const monthLabel = (x: number) => {
    const i = MONTH_END.indexOf(x);
    return x === TODAY ? DAY_LABEL[TODAY] : x === 365 ? DAY_LABEL[365] : tr('End of {m}', { m: MONTHLY.months[i] });
  };
  const readout = (x: number) => {
    const p = valueAt(s.paidPts, x);
    const plan = valueAt(PLAN, x)!;
    const nat = s.id ? valueAt(NATIONAL.paidPts, x) : null;
    return (
      <>
        <b>{monthLabel(x)}</b>
        {p !== null && <TipRow color={C.paid} label={tr('Paid')} value={`${fmtPct(p, 1)} · ${iqd(p * s.allocated)}`} />}
        <TipRow color={C.plan} dashed label={tr('Plan')} value={fmtPct(plan, 1)} />
        {p !== null && <TipRow label={tr('Behind plan')} value={`${ptsBare(plan - p)} · ${iqd((plan - p) * s.allocated)}`} />}
        {nat !== null && <TipRow color={C.ref} label={tr('All ministries')} value={fmtPct(nat, 1)} />}
      </>
    );
  };

  return (
    <section className="sp-body sp-budget-grid fit-grow">
      <div className="sp-col-main">
        <Panel
          className="sp-panel sp-curve"
          title={tr('Cumulative share paid against plan, 2026')}
          sub={name}
          right={
            <span className="sp-head-fig">
              {tr('Behind plan today')} <b className="num">{ptsBare(s.gapPts)}</b> · <b className="num">{iqd(s.gapIqd)}</b>
            </span>
          }
        >
          <ChartKey
            items={[
              { label: s.id ? tr('Paid, {m}', { m: name }) : tr('Paid'), color: C.paid },
              { label: tr('Plan agreed with the Ministry of Finance'), color: C.plan, dashed: true },
              ...(s.id ? [{ label: tr('All ministries'), color: C.ref }] : []),
            ]}
            note={tr('Shaded: behind plan')}
          />
          <div className="sp-plot">
            <TimeChart
              x0={0}
              x1={365}
              yTicks={[0, 0.25, 0.5, 0.75, 1]}
              yFmt={(v) => fmtPct(v)}
              xTicks={MONTH_END.map((d, i) => ({ x: d - 15, label: MONTHLY.months[i] }))}
              series={[
                { key: 'plan', label: tr('Plan'), color: C.plan, pts: PLAN, dashed: true },
                ...(s.id ? [{ key: 'nat', label: tr('All ministries'), color: C.ref, pts: NATIONAL.paidPts, thin: true }] : []),
                { key: 'paid', label: tr('Paid'), color: C.paid, pts: s.paidPts },
              ]}
              gap={{ upper: PLAN, lower: s.paidPts }}
              today={{ x: TODAY, label: tr('Today') }}
              labels={[
                { x: TODAY, y: s.paidShare, text: `${tr('Paid')} ${fmtPct(s.paidShare, 1)}`, anchor: 'end', dx: -9, dy: 11, strong: true },
                { x: TODAY, y: PLAN_TODAY, text: `${tr('Plan')} ${fmtPct(PLAN_TODAY, 1)}`, anchor: 'end', dx: -9, dy: -11 },
              ]}
              stops={[...MONTH_END.slice(0, 11), TODAY, 365]}
              readout={readout}
              label={tr('Cumulative share of the 2026 allocation paid by month against the plan, {m}', { m: name })}
            />
          </div>
        </Panel>

        <Panel className="sp-panel sp-where" title={tr('Where the gap is')} sub={tr('{p} of the gap to plan is in 3 ministries', { p: fmtPct(worstShare) })}>
          <ol className="sp-where-list">
            {worst.map((w, i) => {
              const on = s.id === w.id;
              const r = reasonsOf(w);
              const nm = ministryById(w.id).short;
              return (
                <li key={w.id}>
                  <button className={`sp-where-item ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onMinistry(on ? null : w.id)}>
                    <span className="sp-where-top">
                      <span className="sp-rank num">{i + 1}</span>
                      <MinistryLogo id={w.id} size={20} />
                      <span className="sp-where-name">{nm}</span>
                    </span>
                    <span className="sp-where-fig">
                      <b className="num">{iqd(w.gapIqd)}</b>
                      <span>{tr('{p} behind plan', { p: ptsBare(w.gapPts, 0) })}</span>
                    </span>
                    <span className="sp-where-why">{reasonText(w, r[0])}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </Panel>
      </div>

      <Panel
        className="sp-panel sp-mins"
        title={tr('Ministries')}
        sub={tr('Select one to filter the page')}
        right={<Seg label={tr('Sort ministries')} value={sort} onChange={setSort} options={[{ v: 'gap', label: tr('Behind plan') }, { v: 'paid', label: tr('Paid share') }, { v: 'allocated', label: tr('Allocation') }]} />}
      >
        <ChartKey
          box
          items={[
            { label: tr('Paid'), color: C.paid },
            { label: tr('Committed'), color: C.committed },
            { label: tr('Allocation'), color: 'rgb(var(--tint) / 0.16)' },
          ]}
          note={tr('Tick: forecast at 31 Dec · dashed: plan to date')}
        />
        <div className="sp-mins-head" aria-hidden="true">
          <span>{tr('Ministry')}</span>
          <span className="r">{tr('Allocation')}</span>
          <span>{tr('Share of allocation')}</span>
          <span className="r">{tr('Paid')}</span>
          <span className="r">{tr('Behind plan')}</span>
        </div>
        <ul className="sp-mins-list fit-scroll" tabIndex={0} aria-label={tr('Ministries, by {s}', { s: sort === 'gap' ? tr('Behind plan') : sort === 'paid' ? tr('Paid share') : tr('Allocation') })}>
          {rows.map((r) => {
            const on = s.id === r.id;
            const nm = ministryById(r.id!).short;
            const node = () => (
              <>
                <b>{ministryById(r.id!).brief}</b>
                <TipRow label={tr('Allocation')} value={iqd(r.allocated)} />
                <TipRow color={C.committed} label={tr('Committed')} value={`${fmtPct(r.committedShare, 1)} · ${iqd(r.committed)}`} />
                <TipRow color={C.paid} label={tr('Paid')} value={`${fmtPct(r.paidShare, 1)} · ${iqd(r.paid)}`} />
                <TipRow label={tr('Forecast at 31 Dec')} value={`${fmtPct(r.yearEnd[1])} (${fmtPct(r.yearEnd[0])}–${fmtPct(r.yearEnd[2])})`} />
                <TipRow label={tr('Behind plan')} value={`${ptsBare(r.gapPts)} · ${iqd(r.gapIqd)}`} />
                <TipRow label={tr('Projects')} value={tr('{n} · {d} delayed · {s} stalled', { n: fmtInt(r.projects), d: fmtInt(r.delayed), s: fmtInt(r.stalled) })} />
                <div className="tip-act">{on ? tr('Select again to show all ministries') : tr('Select to show this ministry')}</div>
              </>
            );
            return (
              <li key={r.id}>
                <button
                  className={`sp-min ${on ? 'on' : ''}`}
                  aria-pressed={on}
                  {...markProps<HTMLButtonElement>(tip, node, { place: 'beside', label: `${nm}, ${tr('paid')} ${fmtPct(r.paidShare, 1)}`, onSelect: () => onMinistry(on ? null : r.id) })}
                >
                  <span className="sp-min-name">
                    <MinistryLogo id={r.id!} size={20} />
                    <span>{nm}</span>
                  </span>
                  <span className="r num sp-min-alloc">{iqdBare(r.allocated)}</span>
                  <span className="sp-stack">
                    <i className="c" style={{ width: `${r.committedShare * 100}%` }} />
                    <i className="p" style={{ width: `${r.paidShare * 100}%` }} />
                    <i className="plan" style={{ insetInlineStart: `${PLAN_TODAY * 100}%` }} />
                    <i className="ye" style={{ insetInlineStart: `${r.yearEnd[1] * 100}%` }} />
                  </span>
                  <span className="r num sp-min-paid">{fmtPct(r.paidShare, 1)}</span>
                  <span className="r sp-min-gap">
                    <b className="num">{iqdBare(r.gapIqd)}</b>
                    <small className="num">{ptsBare(r.gapPts, 0)}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="sp-mins-foot">
          <span>
            {tr('Plan to date {p} for every ministry. Behind plan: what the plan expected paid by today, less what was paid.', { p: fmtPct(PLAN_TODAY, 1) })}
          </span>
          {s.id && (
            <button className="sp-link" onClick={() => go('projects', null, null, { status: 'delayed', m: s.id! })}>
              {tr('Delayed projects: {n}', { n: fmtInt(s.delayed) })}
              <ArrowUpRight size={12} className="flip" />
            </button>
          )}
        </div>
        {tip.el}
      </Panel>
    </section>
  );
}

