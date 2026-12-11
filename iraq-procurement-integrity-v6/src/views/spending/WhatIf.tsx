import type { CSSProperties, Dispatch, ReactNode, SetStateAction } from 'react';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { ChartKey } from '../../components/charts/LineChart';
import { TipRow } from '../../components/charts/tip';
import { Panel, SimTag } from '../../components/ui';
import { ministryById } from '../../data/ministries';
import { FORECAST_2027, MONTHLY, PROJECT_TOTALS, SPEND } from '../../data/spend';
import {
  BASE, BASE_OUT, BASE_RESULT, CERTS_WAITING, COEF, FAST, FORECAST_DAYS, MONTH_END, MOVE_MAX, NATIONAL, SLOW, SLOW_ALLOCATED, sumOf, TODAY, valueAt, type Lever, type Outcome, type Scenario,
} from '../../data/spending';
import { fmtInt, fmtPct, iqd, iqdBare } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { C, Columns, TimeChart, type Bar } from './charts';
import { DAY_LABEL, pts, signed, signedIqd } from './fmt';

const same = (a: Scenario, b: Scenario) => a.certs === b.certs && a.hold === b.hold && a.stalled === b.stalled && a.move === b.move;
const names = (ids: string[]) => ids.map((id) => ministryById(id).short).join(tr(', '));

/** A slider with its value and unit. It is a number line, so it runs left to right in both languages. */
function Range({ label, value, shown, min, max, step, onChange, children }: { label: string; value: number; shown: ReactNode; min: number; max: number; step: number; onChange: (v: number) => void; children?: ReactNode }) {
  return (
    <div className="sp-lever">
      <label className="sp-range">
        <span className="sp-range-top">
          <span>{label}</span>
          <b className="num">{shown}</b>
        </span>
        <input type="range" dir="ltr" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} />
      </label>
      {children}
    </div>
  );
}

/** The four policy choices, what each one does to the forecast, and the arithmetic. */
export function WhatIfView({ scn, setScn, out }: { scn: Scenario; setScn: Dispatch<SetStateAction<Scenario>>; out: Outcome }) {
  const { go } = useNav();
  const set = <K extends Lever>(k: K, v: Scenario[K]) => setScn((s) => ({ ...s, [k]: v }));
  const e = out.effects;
  const isBase = same(scn, BASE);
  const paidNow = (CERTS_WAITING * scn.certs) / 100;
  const moved = (SLOW_ALLOCATED * scn.move) / 100;

  /* ── execution to 31 December ── */
  const base = NATIONAL.fc.mid;
  const readout = (x: number) => {
    const p = x <= TODAY ? valueAt(NATIONAL.paidPts, x) : null;
    return (
      <>
        <b>{DAY_LABEL[x] ?? tr('End of {m}', { m: MONTHLY.months[MONTH_END.indexOf(x)] })}</b>
        {p !== null && <TipRow color={C.paid} label={tr('Paid')} value={fmtPct(p, 1)} />}
        {x > TODAY && <TipRow color={C.ref} dashed label={tr('Base forecast')} value={fmtPct(valueAt(base, x)!, 1)} />}
        {x > TODAY && <TipRow color={C.fc} dashed label={tr('Scenario')} value={fmtPct(valueAt(out.fc, x)!, 1)} />}
      </>
    );
  };
  const up = out.exec >= BASE_RESULT.exec;

  /* ── cash by month, 2027 ── */
  const cashMax = Math.ceil(Math.max(...BASE_OUT.cash) / 500) * 500;
  const cashBars: Bar[] = FORECAST_2027.months.map((m, i) => ({
    key: m,
    label: m,
    parts: [
      { v: BASE_OUT.cash[i], kind: 'ref' as const },
      { v: out.cash[i], kind: 'fc' as const },
    ],
    aria: tr('{m} 2027: base {a}, scenario {b}', { m, a: iqd(BASE_OUT.cash[i]), b: iqd(out.cash[i]) }),
    tip: () => (
      <>
        <b>{tr('{m} 2027', { m })}</b>
        <TipRow color={C.ref} label={tr('Base')} value={iqd(BASE_OUT.cash[i])} />
        <TipRow color={C.fc} label={tr('Scenario')} value={iqd(out.cash[i])} />
        <TipRow label={tr('Change')} value={signedIqd(out.cash[i] - BASE_OUT.cash[i])} />
      </>
    ),
  }));

  /* ── the arithmetic ── */
  const rows: { k: Lever; label: string; setting: string }[] = [
    { k: 'certs', label: tr('Pay waiting certificates'), setting: fmtPct(scn.certs / 100) },
    { k: 'hold', label: tr('Hold payments ahead of works'), setting: scn.hold ? tr('On') : tr('Off') },
    { k: 'stalled', label: tr('Re-tender or close stalled projects'), setting: fmtInt(scn.stalled) },
    { k: 'move', label: tr('Move allocation to the fastest'), setting: fmtPct(scn.move / 100) },
  ];
  const cell = (v: number, f: (v: number) => string) => (Math.abs(v) < 0.05 ? <span className="sp-zero">—</span> : f(v));

  return (
    <section className="sp-body sp-wi-grid fit-grow">
      <Panel className="sp-panel sp-levers" title={tr('Policy choices')} right={<SimTag label={tr('Simulation on synthetic data')} />}>
        <div className="sp-levers-body fit-scroll">
          <Range label={tr('Pay certificates waiting more than 30 days')} value={scn.certs} shown={fmtPct(scn.certs / 100)} min={0} max={100} step={10} onChange={(v) => set('certs', v)}>
            <p className="sp-how">
              {tr('{v} of {w} waiting paid by 31 December. {p} of it would otherwise fall due January to June 2027.', { v: iqd(paidNow), w: iqd(CERTS_WAITING), p: fmtPct(COEF.certsCash) })}
            </p>
          </Range>

          <div className="sp-lever">
            <label className="sp-toggle">
              <input type="checkbox" checked={scn.hold} onChange={(ev) => set('hold', ev.target.checked)} />
              <span className="sp-switch" aria-hidden="true" />
              <span>
                <b>{tr('Hold payments running ahead of works until verified')}</b>
                <small>
                  {tr('{n} projects paid {v} beyond what imagery and certificates show built.', { n: fmtInt(PROJECT_TOTALS.paidAhead), v: iqd(PROJECT_TOTALS.paidAheadValue) })}
                </small>
              </span>
            </label>
            <p className="sp-how">
              {tr('Holds {a} due in December and {b} due by June that are not expected to be verified in time.', { a: iqd(COEF.holdDec), b: iqd(COEF.holdH1) })}{' '}
              <button className="sp-link" onClick={() => go('projects', null, null, { status: 'paidAhead' })}>
                {tr('The projects')}
                <ArrowUpRight size={12} className="flip" />
              </button>
            </p>
          </div>

          <Range label={tr('Re-tender or close stalled projects')} value={scn.stalled} shown={tr('{a} of {b}', { a: fmtInt(scn.stalled), b: fmtInt(PROJECT_TOTALS.stalled) })} min={0} max={PROJECT_TOTALS.stalled} step={20} onChange={(v) => set('stalled', v)}>
            <p className="sp-how">
              {tr('Each one: {a} less paid to the old contractor, net of a new advance, and {b} recovered. 3 in 10 of those due in 2027 then finish on time.', { a: iqd(COEF.stalledCash), b: iqd(COEF.stalledProtect) })}
            </p>
          </Range>

          <Range label={tr('Move allocation from the slowest ministries to the fastest')} value={scn.move} shown={fmtPct(scn.move / 100)} min={0} max={MOVE_MAX} step={1} onChange={(v) => set('move', v)}>
            <p className="sp-how">
              {tr('{v} moved from {a} to {b}, who pay {p} of it by 31 December against certificates already waiting.', { v: iqd(moved), a: names(SLOW), b: names(FAST), p: fmtPct(COEF.moveAbsorb) })}
            </p>
          </Range>

          <button className="btn sm ghost sp-reset" onClick={() => setScn(BASE)} disabled={isBase}>
            <RotateCcw size={13} /> {tr('Reset to the base forecast')}
          </button>
        </div>
      </Panel>

      <div className="sp-wi-out">
        <div className="sp-wi-charts">
          <Panel className="sp-panel sp-wi-curve" title={tr('Year-end execution')} sub={tr('base and scenario')}>
            <ChartKey
              items={[
                { label: tr('Paid'), color: C.paid },
                { label: tr('Base forecast'), color: C.ref, dashed: true },
                { label: tr('Scenario'), color: C.fc, dashed: true },
              ]}
            />
            <div className="sp-plot">
              <TimeChart
                x0={MONTH_END[8]}
                x1={365}
                yMin={0.4}
                yMax={0.8}
                yTicks={[0.4, 0.5, 0.6, 0.7, 0.8]}
                yFmt={(v) => fmtPct(v)}
                xTicks={MONTH_END.slice(9).map((d, i) => ({ x: d - 15, label: MONTHLY.months[i + 9] }))}
                series={[
                  { key: 'paid', label: tr('Paid'), color: C.paid, pts: NATIONAL.paidPts },
                  { key: 'base', label: tr('Base forecast'), color: C.ref, pts: base, dashed: true },
                  ...(isBase ? [] : [{ key: 'scn', label: tr('Scenario'), color: C.fc, pts: out.fc, dashed: true }]),
                ]}
                today={{ x: TODAY, label: tr('Today') }}
                labels={[
                  { x: 365, y: BASE_RESULT.exec, text: fmtPct(BASE_RESULT.exec, 1), anchor: 'start', dx: 9, dy: isBase ? 0 : up ? 9 : -9 },
                  ...(isBase ? [] : [{ x: 365, y: out.exec, text: fmtPct(out.exec, 1), anchor: 'start' as const, dx: 9, dy: up ? -9 : 9, strong: true }]),
                ]}
                endPad={58}
                stops={[MONTH_END[8], MONTH_END[9], MONTH_END[10], ...FORECAST_DAYS]}
                readout={readout}
                label={tr('Share of the 2026 budget paid from October to 31 December, base forecast against the scenario')}
              />
            </div>
          </Panel>
          <Panel className="sp-panel sp-wi-cash" title={tr('Cash needed by month, 2027')} sub={tr('base and scenario')}>
            <ChartKey
              box
              items={[
                { label: tr('Base'), color: C.ref },
                { label: tr('Scenario'), color: 'rgb(var(--gold-hi-c) / 0.5)' },
              ]}
            />
            <div className="sp-plot">
              <Columns bars={cashBars} yMax={cashMax} yTicks={[0, cashMax / 2, cashMax]} yFmt={(v) => (v ? iqdBare(v) : '0')} label={tr('Cash needed each month, January to June 2027, base against scenario')} minH={100} />
            </div>
          </Panel>
        </div>

        <Panel className="sp-panel sp-calc" title={tr('How this is computed')} sub={tr('Scenario = base + the effect of each choice')}>
          <div className="sp-calc-body fit-scroll" tabIndex={0} role="region" aria-label={tr('How this is computed')}>
            <table className="sp-table">
              <thead>
                <tr>
                  <th>{tr('Choice')}</th>
                  <th className="r">{tr('Setting')}</th>
                  <th className="r">{tr('Year-end execution')}</th>
                  <th className="r">{tr('Cash Jan–Jun 2027')}</th>
                  <th className="r">{tr('On time in 2027')}</th>
                  <th className="r">{tr('Money protected')}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="is-base">
                  <td>{tr('Base: the forecast today')}</td>
                  <td className="r">—</td>
                  <td className="r num">{fmtPct(BASE_RESULT.exec, 1)}</td>
                  <td className="r num">{iqd(sumOf(BASE_OUT.cash))}</td>
                  <td className="r num">{tr('{a} of {b}', { a: fmtInt(BASE_OUT.onTime), b: fmtInt(PROJECT_TOTALS.due2027) })}</td>
                  <td className="r num">{iqd(0)}</td>
                </tr>
                {rows.map((r) => {
                  const x = e[r.k];
                  const off = Math.abs(x.exec) + Math.abs(x.cash) + Math.abs(x.onTime) + Math.abs(x.protect) < 0.05;
                  return (
                    <tr key={r.k} className={off ? 'is-off' : ''}>
                      <td>{r.label}</td>
                      <td className="r num">{r.setting}</td>
                      <td className="r num">{cell(x.exec, (v) => pts(v / SPEND.allocated))}</td>
                      <td className="r num">{cell(x.cash, signedIqd)}</td>
                      <td className="r num">{cell(x.onTime, signed)}</td>
                      <td className="r num">{cell(x.protect, signedIqd)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>{tr('Scenario')}</td>
                  <td className="r" />
                  <td className="r num">{fmtPct(out.exec, 1)}</td>
                  <td className="r num">{iqd(sumOf(out.cash))}</td>
                  <td className="r num">{tr('{a} of {b}', { a: fmtInt(out.onTime), b: fmtInt(PROJECT_TOTALS.due2027) })}</td>
                  <td className="r num">{iqd(out.protect)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      </div>
    </section>
  );
}
