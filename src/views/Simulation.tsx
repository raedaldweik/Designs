import { useMemo, useState, type ReactNode } from 'react';
import { ChartKey, LineChart } from '../components/charts/LineChart';
import { ArrowDown, ArrowUp, ArrowUpRight, Minus, RotateCcw } from 'lucide-react';
import { Money, Panel, SimTag } from '../components/ui';
import { ASSUMPTIONS, BASELINE, capacityOf, captureAt, casesAt, CURRENT, precisionAt, PRESETS, SIM, simulate, THRESHOLDS, type Outcome, type Scenario } from '../data/analytics';
import { OPEN_CASES, MEDIAN_DAYS_TO_RESOLVE } from '../data/cases';
import { daysShort, fmtPct, iqd } from '../lib/format';
import { tr } from '../lib/i18n';
import type { Head } from './Analytics';

const same = (a: Scenario, b: Scenario) => a.threshold === b.threshold && a.reviewers === b.reviewers && a.autoHold === b.autoHold;
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`;

/** Two measures in ivory and grey, so neither borrows a severity colour; the scenario itself is always gold and the current policy grey. */
const C = { a: 'var(--text)', b: 'var(--n-1)', scenario: 'var(--gold-hi)', current: 'var(--n-2)' };

/** A slider with its value, range ends and the current-policy position. */
function Range({ label, value, min, max, onChange, current, unit }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; current: number; unit?: string }) {
  return (
    <label className="sm-range">
      <span className="sm-range-top">
        <span>{label}</span>
        <b className="num">
          {value}
          {unit && <small>{unit}</small>}
        </b>
      </span>
      {/* a number line, so it runs left to right in both languages, as the charts beside it do */}
      <input type="range" dir="ltr" min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} />
      <span className="sm-range-ends num" dir="ltr">
        <span>{min}</span>
        <em style={{ insetInlineStart: `${((current - min) / (max - min)) * 100}%` }}>{tr('Current {n}', { n: current })}</em>
        <span>{max}</span>
      </span>
    </label>
  );
}

type Kpi = { key: string; label: string; value: ReactNode; note: string; diff: number; unit: string; better: 'up' | 'down' | 'none'; digits?: number };

export function Simulation({ head, onOpenMethod }: { head: Head; onOpenMethod: () => void }) {
  // the page opens on the policy in force; a setting of the officer's own is kept as a row of the comparison
  const [s, setS] = useState<Scenario>(CURRENT);
  const [own, setOwn] = useState<Scenario | null>(null);
  const change = (next: Scenario) => {
    setS(next);
    if (!PRESETS.some((p) => same(p.s, next))) setOwn(next);
  };
  const o = useMemo(() => simulate(s), [s]);
  const isCurrent = same(s, CURRENT);
  const preset = PRESETS.find((p) => same(p.s, s));
  const capacity = capacityOf(s.reviewers);

  const kpis: Kpi[] = [
    { key: 'cases', label: tr('Flagged tenders to triage a month'), value: Math.round(o.cases), note: tr('Triage capacity {n} flagged tenders. About 1 in 4 triaged becomes a case: {c} cases a month', { n: Math.round(capacity), c: Math.round(o.opened) }), diff: Math.round(o.cases) - Math.round(BASELINE.cases), unit: '', better: 'none' },
    { key: 'precision', label: tr('Upheld rate'), value: fmtPct(o.precision), note: tr('Cases confirmed on review'), diff: Math.round(o.precision * 100) - Math.round(BASELINE.precision * 100), unit: ` ${tr('pts')}`, better: 'up' },
    { key: 'capture', label: tr('Upheld cases captured'), value: fmtPct(o.capture), note: tr('Of all cases that would be upheld'), diff: Math.round(o.capture * 100) - Math.round(BASELINE.capture * 100), unit: ` ${tr('pts')}`, better: 'up' },
    { key: 'days', label: tr('Median days to decision'), value: Math.round(o.days), note: tr('At week 12 · {n} today', { n: MEDIAN_DAYS_TO_RESOLVE }), diff: Math.round(o.days) - Math.round(BASELINE.days), unit: '', better: 'down' },
    { key: 'signed', label: tr('Awards signed before review'), value: Math.round(o.signed), note: tr('Next 12 weeks'), diff: Math.round(o.signed) - Math.round(BASELINE.signed), unit: '', better: 'down' },
    { key: 'value', label: tr('Value protected in 12 weeks'), value: <Money bn={Math.round(o.value)} />, note: tr('Next 12 weeks'), diff: Math.round(o.value) - Math.round(BASELINE.value), unit: ` ${tr('bn')}`, better: 'up' },
  ];

  const weeks = Array.from({ length: SIM.weeks + 1 }, (_, i) => i);
  const backlogMax = Math.ceil(Math.max(...o.backlog, ...BASELINE.backlog, OPEN_CASES) / 50) * 50;
  const rows: { id: string; label: string; s: Scenario; o: Outcome }[] = [
    ...PRESETS.map((p) => ({ id: p.id, label: p.label, s: p.s, o: simulate(p.s) })),
    ...(own ? [{ id: 'custom', label: tr('Custom scenario'), s: own, o: simulate(own) }] : []),
  ];

  // where the two curves run close at the chosen threshold, the lower figure is written under its point, not over the other
  const [pAt, cAt] = [precisionAt(s.threshold), captureAt(s.threshold)];
  const dodge = Math.abs(pAt - cAt) < 0.09 ? (pAt >= cAt ? 'sm-dodge-2' : 'sm-dodge-1') : '';
  const pick = (t: number) => change({ ...s, threshold: t });
  return (
    <>
      {head(
        kpis.map((k) => {
          const good = k.better !== 'none' && k.diff !== 0 && (k.better === 'up' ? k.diff > 0 : k.diff < 0);
          const bad = k.better !== 'none' && k.diff !== 0 && !good;
          const I = k.diff > 0 ? ArrowUp : k.diff < 0 ? ArrowDown : Minus;
          return {
            label: k.label,
            value: k.value,
            title: k.note,
            note: (
              <span className={`sm-delta ${good ? 'good' : bad ? 'bad' : ''}`}>
                <I size={12} strokeWidth={2.4} />
                {k.diff === 0 ? (
                  tr('Same as current')
                ) : (
                  <>
                    <span className="en num">{signed(k.diff)}</span>
                    {k.unit} {tr('against current')}
                  </>
                )}
              </span>
            ),
          };
        }),
      )}

      <section className="an-body sm-grid fit-grow">
        {/* ── the levers ── */}
        <Panel className="sm-params" title={tr('Scenario parameters')} right={<SimTag label={tr('Illustrative model')} />}>
          <div className="sm-params-body fit-scroll scroll-cue">
            <div className="sm-presets" role="group" aria-label={tr('Preset scenarios')}>
              {PRESETS.map((p) => (
                <button key={p.id} aria-pressed={same(p.s, s)} onClick={() => setS(p.s)}>
                  {p.label}
                </button>
              ))}
            </div>
            <Range label={tr('Case threshold (risk score)')} value={s.threshold} min={SIM.minT} max={SIM.maxT} current={CURRENT.threshold} onChange={(v) => change({ ...s, threshold: v })} />
            <Range label={tr('Reviewers')} value={s.reviewers} min={SIM.minR} max={SIM.maxR} current={CURRENT.reviewers} onChange={(v) => change({ ...s, reviewers: v })} />
            <label className="sm-toggle">
              <input type="checkbox" checked={s.autoHold} onChange={(e) => change({ ...s, autoHold: e.target.checked })} />
              <span className="sm-switch" aria-hidden />
              <span>
                <b>{tr('Automatic hold at score {n} or above', { n: SIM.holdAt })}</b>
                <small>{tr('Signature is held when the case opens. An officer confirms or releases the hold.')}</small>
              </span>
            </label>
            <button className="btn sm ghost sm-reset" onClick={() => setS(CURRENT)} disabled={isCurrent}>
              <RotateCcw size={13} /> {tr('Reset to current policy')}
            </button>
            <p className="sm-method">
              {tr('The model changes nothing. The case threshold of {a} and the hold score of {b} in force are set in Method, where a change is proposed and approved.', { a: CURRENT.threshold, b: SIM.holdAt })}{' '}
              <button className="sm-link" onClick={onOpenMethod}>
                {tr('Open Method')} <ArrowUpRight size={12} className="flip" />
              </button>
            </p>
            <div className="sm-assume">
              <span className="label">{tr('Model assumptions')}</span>
              <ul>
                {ASSUMPTIONS.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
            <p className="sm-method">{tr('Projections are produced by an illustrative model with the assumptions listed. They support policy discussion and are not forecasts of individual cases.')}</p>
          </div>
        </Panel>

        <div className="sm-out">
          {/* ── what the scenario produces, against today's policy ── */}
          <section className="sm-charts fit-grow" aria-describedby="sm-axis">
            <Panel
              className="sm-chart"
              title={tr('Upheld rate and capture')}
            >
              <ChartKey items={[{ label: tr('Upheld rate'), color: C.a }, { label: tr('Captured'), color: C.b }]} />
              <div className={`pb ${dodge}`}>
                <LineChart
                  fill
                  label={tr('Upheld rate and capture by case threshold')}
                  xs={THRESHOLDS}
                  xTicks={[50, 60, 70, 80, 90]}
                  xFmt={(v) => tr('Threshold {n}', { n: v })}
                  yMax={1}
                  yFmt={(v) => fmtPct(v)}
                  lines={[
                    { key: 'p', label: tr('Upheld rate'), color: C.a, values: THRESHOLDS.map(precisionAt) },
                    { key: 'c', label: tr('Upheld cases captured'), color: C.b, values: THRESHOLDS.map(captureAt) },
                  ]}
                  mark={s.threshold}
                  base={CURRENT.threshold}
                  onSelect={pick}
                  selectHint={tr('Click to set the threshold here')}
                />
              </div>
            </Panel>
            <Panel className="sm-chart" title={tr('Flagged tenders to triage a month')}>
              <ChartKey items={[{ label: tr('Flagged tenders'), color: C.scenario }, { label: tr('Triage capacity'), color: 'var(--text-2)', dashed: true }]} />
              <div className="pb">
                <LineChart
                  fill
                  label={tr('Flagged tenders sent to triage per month by case threshold')}
                  xs={THRESHOLDS}
                  xTicks={[50, 60, 70, 80, 90]}
                  xFmt={(v) => tr('Threshold {n}', { n: v })}
                  yMax={200}
                  yFmt={(v) => String(Math.round(v))}
                  lines={[{ key: 'n', label: tr('Flagged tenders to triage'), color: C.scenario, values: THRESHOLDS.map(casesAt) }]}
                  mark={s.threshold}
                  base={CURRENT.threshold}
                  hline={{ y: capacity, label: tr('Triage capacity'), short: tr('Capacity'), start: true }}
                  onSelect={pick}
                  selectHint={tr('Click to set the threshold here')}
                />
              </div>
            </Panel>
            <Panel
              className="sm-chart"
              title={tr('Open cases, next 12 weeks')}
            >
              <ChartKey items={isCurrent ? [{ label: tr('Current policy'), color: C.current, dashed: true }] : [{ label: preset?.label ?? tr('Custom scenario'), color: C.scenario }, { label: tr('Current policy'), color: C.current, dashed: true }]} />
              <div className="pb">
                <LineChart
                  fill
                  label={tr('Open cases, 12-week projection')}
                  xs={weeks}
                  xTicks={[0, 4, 8, 12]}
                  xTickFmt={(v) => (v ? tr('Week {n}', { n: v }) : tr('Today'))}
                  xFmt={(v) => tr('Week {n}', { n: v })}
                  yMax={backlogMax}
                  yFmt={(v) => String(Math.round(v))}
                  endLabels
                  lines={isCurrent ? [{ key: 'b', label: tr('Current policy'), color: C.current, values: BASELINE.backlog, dashed: true }] : [
                    { key: 'b', label: tr('Current policy'), color: C.current, values: BASELINE.backlog, dashed: true },
                    { key: 's', label: preset?.label ?? tr('Custom scenario'), color: C.scenario, values: o.backlog },
                  ]}
                />
              </div>
            </Panel>
          </section>

          <p className="sm-axis" id="sm-axis">
            {tr('The first two charts run along the case threshold (risk score); click either to set it. {n} cases are open today.', { n: OPEN_CASES })}
          </p>

          {/* ── side by side ── */}
          <Panel className="sm-compare" title={tr('Scenario comparison')} sub={own ? tr('Projected over 12 weeks') : `${tr('Projected over 12 weeks')} · ${tr('a setting of your own is added as a row')}`}>
            <div className="sm-compare-body fit-scroll scroll-cue">
              <table className="sm-table">
                <thead>
                  <tr>
                    <th>{tr('Scenario')}</th>
                    <th className="r">{tr('Threshold')}</th>
                    <th className="r">{tr('Reviewers')}</th>
                    <th>{tr('Automatic hold')}</th>
                    <th className="r c-tri">{tr('Flagged to triage a month')}</th>
                    <th className="r">{tr('Upheld rate')}</th>
                    <th className="r">{tr('Captured')}</th>
                    <th className="r">{tr('Open cases, week 12')}</th>
                    <th className="r">{tr('Median days')}</th>
                    <th className="r">{tr('Signed before review')}</th>
                    <th className="r">{tr('Value protected')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const on = same(r.s, s);
                    return (
                      <tr key={r.id} className={on ? 'on' : ''} onClick={() => setS(r.s)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setS(r.s)} aria-selected={on}>
                        <td>
                          <b>{r.label}</b>
                          {r.id === 'current' && <span className="sm-row-tag">{tr('In force')}</span>}
                          {r.id === 'custom' && <span className="sm-row-tag own">{tr('Your setting')}</span>}
                        </td>
                        <td className="r num">{r.s.threshold}</td>
                        <td className="r num">{r.s.reviewers}</td>
                        <td>{r.s.autoHold ? tr('Score {n} or above', { n: SIM.holdAt }) : tr('Off')}</td>
                        <td className="r num">{Math.round(r.o.cases)}</td>
                        <td className="r num">{fmtPct(r.o.precision)}</td>
                        <td className="r num">{fmtPct(r.o.capture)}</td>
                        <td className="r num">{Math.round(r.o.backlog[SIM.weeks])}</td>
                        <td className="r num">{daysShort(Math.round(r.o.days))}</td>
                        <td className="r num">{Math.round(r.o.signed)}</td>
                        <td className="r num">{iqd(Math.round(r.o.value))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </section>
    </>
  );
}
