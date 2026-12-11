import { useMemo } from 'react';
import { BrainCircuit, History } from 'lucide-react';
import { ChartKey } from '../../components/charts/LineChart';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { MinistryLogo } from '../../components/ministry';
import { AiTag, Panel } from '../../components/ui';
import { ministryById } from '../../data/ministries';
import { FORECAST_2027, MONTHLY } from '../../data/spend';
import { DRIVERS, FORECAST_DAYS, monthlyPaid, MONTH_END, NATIONAL, PLAN, SCOPES, sumOf, TODAY, TRACK, valueAt, type Scope } from '../../data/spending';
import { fmtPct, iqd, iqdBare } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { C, Columns, TimeChart, type Bar } from './charts';
import { DAY_LABEL } from './fmt';

const pct1 = (v: number) => fmtPct(v, 1);

/** Where spending will land by 31 December, why, and what signed contracts will need in the first half of 2027. */
export function ForecastView({ s, onMinistry }: { s: Scope; onMinistry: (id: string | null) => void }) {
  const name = s.id ? ministryById(s.id).short : tr('All ministries');
  const tip = useChartTip();
  const ranked = useMemo(() => [...SCOPES].sort((a, b) => b.yearEnd[1] - a.yearEnd[1]), []);

  /* ── the year to 31 December ── */
  const x0 = MONTH_END[5];
  const dayLabel = (x: number) => DAY_LABEL[x] ?? tr('End of {m}', { m: MONTHLY.months[MONTH_END.indexOf(x)] });
  const readout = (x: number) => {
    const p = x <= TODAY ? valueAt(s.paidPts, x) : null;
    const f = x >= TODAY ? [valueAt(s.fc.lo, x)!, valueAt(s.fc.mid, x)!, valueAt(s.fc.hi, x)!] : null;
    const last = valueAt(s.last, x);
    return (
      <>
        <b>{dayLabel(x)}</b>
        {p !== null && <TipRow color={C.paid} label={tr('Paid')} value={pct1(p)} />}
        {f && x > TODAY && <TipRow color={C.fc} dashed label={tr('Forecast, likely')} value={pct1(f[1])} />}
        {f && x > TODAY && <TipRow label={tr('Range')} value={`${pct1(f[0])}–${pct1(f[2])}`} />}
        <TipRow color={C.plan} dashed label={tr('Plan')} value={pct1(valueAt(PLAN, x)!)} />
        {last !== null && <TipRow color={C.last} label={tr('2025, same day')} value={pct1(last)} />}
      </>
    );
  };

  /* ── paid in each month ── */
  const mp = monthlyPaid(s);
  const decPaid = mp.inc[11];
  const colMax = Math.ceil(Math.max(decPaid + mp.rest[2], ...mp.last, ...mp.inc) * 20) / 20;
  const monthBars: Bar[] = MONTHLY.months.map((m, i) => {
    const dec = i === 11;
    return {
      key: m,
      label: m,
      parts: dec
        ? [
            { v: decPaid, kind: 'solid' as const },
            { v: mp.rest[1], kind: 'fc' as const, base: decPaid, range: [decPaid + mp.rest[0], decPaid + mp.rest[2]] as [number, number] },
          ]
        : [{ v: mp.inc[i], kind: 'solid' as const }],
      mark: mp.last[i],
      note: dec ? `${pct1(decPaid + mp.rest[1])}` : undefined,
      aria: dec
        ? tr('{m}: paid {a} to date, {b} more forecast', { m, a: pct1(decPaid), b: pct1(mp.rest[1]) })
        : tr('{m}: paid {a}', { m, a: pct1(mp.inc[i]) }),
      tip: () =>
        dec ? (
          <>
            <b>{tr('December')}</b>
            <TipRow color={C.paid} label={tr('Paid 1–9 Dec')} value={`${pct1(decPaid)} · ${iqd(decPaid * s.allocated)}`} />
            <TipRow color={C.fc} dashed label={tr('Forecast 10–31 Dec')} value={`${pct1(mp.rest[1])} · ${iqd(mp.rest[1] * s.allocated)}`} />
            <TipRow label={tr('Range')} value={`${pct1(mp.rest[0])}–${pct1(mp.rest[2])}`} />
            <TipRow color={C.last} label={tr('December 2025')} value={pct1(mp.last[11])} />
          </>
        ) : (
          <>
            <b>{m}</b>
            <TipRow color={C.paid} label={tr('Paid in the month')} value={`${pct1(mp.inc[i])} · ${iqd(mp.inc[i] * s.allocated)}`} />
            <TipRow color={C.last} label={tr('Same month, 2025')} value={pct1(mp.last[i])} />
          </>
        ),
    };
  });
  const usual = sumOf(mp.inc.slice(6, 11)) / 5;

  /* ── cash for 2027 ── */
  const cash = s.cash;
  const cashMax = Math.ceil(Math.max(...cash.scheduled, ...cash.high) / (s.id ? 100 : 500)) * (s.id ? 100 : 500);
  const cashTicks = [0, cashMax / 2, cashMax];
  const cashBars: Bar[] = FORECAST_2027.months.map((m, i) => ({
    key: m,
    label: m,
    parts: [
      { v: cash.scheduled[i], kind: 'ref' as const },
      { v: cash.likely[i], kind: 'fc' as const, range: [cash.low[i], cash.high[i]] as [number, number] },
    ],
    aria: tr('{m} 2027: scheduled {a}, likely {b}', { m, a: iqd(cash.scheduled[i]), b: iqd(cash.likely[i]) }),
    tip: () => (
      <>
        <b>{tr('{m} 2027', { m })}</b>
        <TipRow color={C.ref} label={tr('Scheduled in contracts')} value={iqd(cash.scheduled[i])} />
        <TipRow color={C.fc} dashed label={tr('Likely')} value={iqd(cash.likely[i])} />
        <TipRow label={tr('Range')} value={`${iqdBare(cash.low[i])}–${iqdBare(cash.high[i])}`} />
        <TipRow label={tr('Later than scheduled')} value={iqd(cash.scheduled[i] - cash.likely[i])} />
      </>
    ),
  }));
  const sched = sumOf(cash.scheduled);
  const likely = sumOf(cash.likely);

  const natLikely = NATIONAL.yearEnd[1];
  return (
    <section className="sp-body sp-fc-grid fit-grow">
      <div className="sp-fc-main" data-tour="spending-forecast">
        <Panel className="sp-panel sp-fc-curve" title={tr('Share paid to 31 December')} sub={name} right={<AiTag kind="ml" label={tr('Forecast model')} />}>
          <ChartKey
            items={[
              { label: tr('Paid'), color: C.paid },
              { label: tr('Forecast, with its range'), color: C.fc, dashed: true },
              { label: tr('Plan'), color: C.plan, dashed: true },
              { label: '2025', color: C.last },
            ]}
          />
          <div className="sp-plot">
            <TimeChart
              x0={x0}
              x1={365}
              yMin={0.2}
              yTicks={[0.2, 0.4, 0.6, 0.8, 1]}
              yFmt={(v) => fmtPct(v)}
              xTicks={MONTH_END.slice(6).map((d, i) => ({ x: d - 15, label: MONTHLY.months[i + 6] }))}
              series={[
                { key: 'plan', label: tr('Plan'), color: C.plan, pts: PLAN, dashed: true },
                { key: 'last', label: '2025', color: C.last, pts: s.last, thin: true },
                { key: 'paid', label: tr('Paid'), color: C.paid, pts: s.paidPts },
                { key: 'fc', label: tr('Forecast'), color: C.fc, pts: s.fc.mid, dashed: true },
              ]}
              bands={[{ key: 'r', lo: s.fc.lo, hi: s.fc.hi }]}
              today={{ x: TODAY, label: tr('Today') }}
              labels={[
                { x: TODAY, y: s.paidShare, text: pct1(s.paidShare), anchor: 'end', dx: -9, dy: 12, strong: true },
                { x: 365, y: s.yearEnd[1], text: fmtPct(s.yearEnd[1]), anchor: 'start', dx: 9, dy: -7, strong: true },
              ]}
              endPad={64}
              stops={[...MONTH_END.slice(5, 11), ...FORECAST_DAYS]}
              readout={readout}
              label={tr('Share of the 2026 allocation paid from July, with the forecast to 31 December, {m}', { m: name })}
            />
            <span className="sp-range-note num">
              {fmtPct(s.yearEnd[0])}–{fmtPct(s.yearEnd[2])}
            </span>
          </div>
          <div className="sp-rush">
            <div className="sp-rush-head">
              <h3>{tr('Paid in each month')}</h3>
              <ChartKey
                box
                items={[
                  { label: tr('Paid'), color: C.paid },
                  { label: tr('Forecast'), color: 'rgb(var(--gold-hi-c) / 0.5)' },
                ]}
                note={tr('Line: same month in 2025')}
              />
            </div>
            <p className="sp-rush-note">
              {tr('The last weeks of the year bring a rush of payments: December is forecast at {d}, against about {u} in a usual month.', { d: pct1(decPaid + mp.rest[1]), u: pct1(usual) })}
            </p>
            <div className="sp-rush-plot">
              <Columns bars={monthBars} yMax={colMax} yTicks={[0, colMax / 2, colMax]} yFmt={(v) => fmtPct(v)} label={tr('Share of the allocation paid in each month of 2026, {m}', { m: name })} minH={90} />
            </div>
          </div>
        </Panel>
      </div>

      <Panel className="sp-panel sp-fc-mins" title={tr('Forecast at 31 December by ministry')} sub={tr('Share of each allocation')}>
        <div className="sp-dots-head" aria-hidden="true">
          <span />
          <span className="sp-dots-scale">
            <i style={{ insetInlineStart: '0%' }}>0%</i>
            <i style={{ insetInlineStart: '50%' }}>50%</i>
            <i style={{ insetInlineStart: '100%' }}>{tr('100% allocation')}</i>
          </span>
          <span className="r">{tr('Likely')}</span>
          <span className="r">{tr('Unspent')}</span>
        </div>
        <ul className="sp-dots fit-scroll" tabIndex={0} aria-label={tr('Ministries ranked by forecast at 31 December')}>
          {ranked.map((r) => {
            const on = s.id === r.id;
            const nm = ministryById(r.id!).short;
            const node = () => (
              <>
                <b>{ministryById(r.id!).brief}</b>
                <TipRow color={C.paid} label={tr('Paid to date')} value={pct1(r.paidShare)} />
                <TipRow color={C.fc} label={tr('Forecast, likely')} value={fmtPct(r.yearEnd[1])} />
                <TipRow label={tr('Range')} value={`${fmtPct(r.yearEnd[0])}–${fmtPct(r.yearEnd[2])}`} />
                <TipRow label={tr('Unspent at year end')} value={iqd((1 - r.yearEnd[1]) * r.allocated)} />
                <TipRow label={tr('Last year, forecast against outcome')} value={tr('{n} pts', { n: TRACK.byMinistry[r.id!].toFixed(1) })} />
                <div className="tip-act">{on ? tr('Select again to show all ministries') : tr('Select to show this ministry')}</div>
              </>
            );
            return (
              <li key={r.id}>
                <button
                  className={`sp-dot-row ${on ? 'on' : ''}`}
                  aria-pressed={on}
                  {...markProps<HTMLButtonElement>(tip, node, { place: 'beside', label: `${nm}, ${tr('likely')} ${fmtPct(r.yearEnd[1])}`, onSelect: () => onMinistry(on ? null : r.id) })}
                >
                  <span className="sp-min-name">
                    <MinistryLogo id={r.id!} size={20} />
                    <span>{nm}</span>
                  </span>
                  <span className="sp-dot-track">
                    <i className="nat" style={{ insetInlineStart: `${natLikely * 100}%` }} />
                    <i className="paid" style={{ width: `${r.paidShare * 100}%` }} />
                    <i className="range" style={{ insetInlineStart: `${r.yearEnd[0] * 100}%`, width: `${(r.yearEnd[2] - r.yearEnd[0]) * 100}%` }} />
                    <i className="dot" style={{ insetInlineStart: `${r.yearEnd[1] * 100}%` }} />
                  </span>
                  <span className="r num sp-dot-v">{fmtPct(r.yearEnd[1])}</span>
                  <span className="r num sp-dot-u">{iqdBare((1 - r.yearEnd[1]) * r.allocated)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="sp-mins-foot">
          <span className="sp-dots-key">
            <i className="k-paid" /> {tr('Paid to date')}
            <i className="k-range" /> {tr('Forecast range')}
            <i className="k-dot" /> {tr('Likely')}
            <i className="k-nat" /> {tr('All ministries {p}', { p: fmtPct(natLikely) })}
          </span>
        </div>
        {tip.el}
      </Panel>

      <div className="sp-fc-side">
        <Panel className="sp-panel sp-cash" title={tr('Cash needed, January to June 2027')} sub={name}>
          <ChartKey
            box
            items={[
              { label: tr('Scheduled in contracts'), color: C.ref },
              { label: tr('Likely, with range'), color: 'rgb(var(--gold-hi-c) / 0.5)' },
            ]}
          />
          <div className="sp-cash-plot">
            <Columns bars={cashBars} yMax={cashMax} yTicks={cashTicks} yFmt={(v) => (v ? iqdBare(v) : '0')} label={tr('Cash needed each month, January to June 2027, scheduled against likely, {m}', { m: name })} minH={100} />
          </div>
          <p className="sp-cash-note">
            {tr('Likely {a} against {b} scheduled. Works running late in imagery and certificates not yet issued move {c} past June.', { a: iqd(likely), b: iqd(sched), c: iqd(sched - likely) })}
          </p>
        </Panel>

        <Panel className="sp-panel sp-drivers" title={tr('What drives the forecast')}>
          <ul className="sp-drv fit-scroll">
            {DRIVERS.map((d) => (
              <li
                key={d.id}
                {...markProps<HTMLLIElement>(
                  tip,
                  () => (
                    <>
                      <b>{d.label}</b>
                      <div className="tip-note">{d.note}</div>
                      <TipRow label={tr('Share of the forecast it explains')} value={fmtPct(d.weight)} />
                    </>
                  ),
                  { place: 'beside', label: `${d.label}, ${fmtPct(d.weight)}` },
                )}
              >
                <span className="sp-drv-label">{d.label}</span>
                <span className="sp-drv-bar">
                  <i style={{ width: `${(d.weight / DRIVERS[0].weight) * 100}%` }} />
                </span>
                <span className="num sp-drv-v">{fmtPct(d.weight)}</span>
              </li>
            ))}
          </ul>
          <div className="sp-track">
            <History size={14} aria-hidden="true" />
            <span>
              {tr("Last year's forecast at this date was within {n} points of the outcome.", { n: ((TRACK.outcome - TRACK.forecast) * 100).toFixed(1) })}
              {s.id && <> {tr('For {m}: within {n} points.', { m: name, n: TRACK.byMinistry[s.id].toFixed(1) })}</>}
            </span>
          </div>
          <div className="sp-model">
            <BrainCircuit size={13} aria-hidden="true" />
            {tr('Run at 06:00 each morning on the payments to date')}
          </div>
        </Panel>
      </div>
    </section>
  );
}

