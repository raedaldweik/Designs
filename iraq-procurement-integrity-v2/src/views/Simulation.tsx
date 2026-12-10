import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Info, Minus, RotateCcw } from 'lucide-react';
import { Money, Panel, SimTag, useSize, useTip } from '../components/ui';
import { ASSUMPTIONS, BASELINE, capacityOf, captureAt, casesAt, CURRENT, precisionAt, PRESETS, SIM, simulate, THRESHOLDS, type Outcome, type Scenario } from '../data/analytics';
import { OPEN_CASES, MEDIAN_DAYS_TO_RESOLVE } from '../data/cases';
import { daysShort, fmtPct, iqd } from '../lib/format';
import { tr } from '../lib/i18n';

const same = (a: Scenario, b: Scenario) => a.threshold === b.threshold && a.reviewers === b.reviewers && a.autoHold === b.autoHold;
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`;

/** Two colours for two measures, in the fixed series order; the scenario itself is always gold and the current policy grey. */
const C = { a: 'var(--s1)', b: 'var(--s2)', scenario: 'var(--gold-hi)', current: 'var(--n-2)' };

type Line = { key: string; label: string; color: string; values: number[]; dashed?: boolean };
/** A small line chart on one axis, with a marker for the scenario, an optional reference line, and a crosshair tooltip. */
function LineChart({
  xs, lines, yMax, yFmt, xFmt, xTicks, xTitle, height = 240, mark, base, hline, endLabels, label,
}: {
  xs: number[]; lines: Line[]; yMax: number; yFmt: (v: number) => string; xFmt: (v: number) => string; xTicks: number[]; xTitle: string; height?: number;
  mark?: number; base?: number; hline?: { y: number; label: string }; endLabels?: boolean; label: string;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 40, r: endLabels ? 44 : 14, t: 18, b: 44 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const x0 = xs[0];
  const x1 = xs[xs.length - 1];
  const x = (v: number) => pad.l + ((v - x0) / (x1 - x0)) * iw;
  const y = (v: number) => pad.t + ih - (Math.min(v, yMax) / yMax) * ih;
  const at = (l: Line, xv: number) => l.values[Math.max(0, Math.min(xs.length - 1, xs.indexOf(xv)))];
  const d = (l: Line) => l.values.map((v, i) => `${i ? 'L' : 'M'}${x(xs[i]).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const ticks = [0, yMax / 2, yMax];
  return (
    <div ref={ref} className="chart an-chart" style={{ height }}>
      {w > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={label}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.max(0, Math.min(xs.length - 1, Math.round(((e.clientX - r.left - pad.l) / iw) * (xs.length - 1))));
            setHover(i);
            tip.show(
              e,
              <>
                <b>{xFmt(xs[i])}</b>
                {lines.map((l) => (
                  <div className="tip-row" key={l.key}>
                    <span>
                      <i className="tip-dot" style={{ background: l.color }} />
                      {l.label}
                    </span>
                    <span>{yFmt(l.values[i])}</span>
                  </div>
                ))}
                {hline && (
                  <div className="tip-row">
                    <span>{hline.label}</span>
                    <span>{yFmt(hline.y)}</span>
                  </div>
                )}
              </>,
            );
          }}
          onMouseLeave={() => {
            setHover(null);
            tip.hide();
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" className="tick" textAnchor="end">
                {yFmt(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={pad.t + ih + 17} className="tick" textAnchor="middle">
              {t}
            </text>
          ))}
          <text x={pad.l + iw / 2} y={height - 4} className="an-axis-title" textAnchor="middle">
            {xTitle}
          </text>
          {hline && (
            <g>
              <line x1={pad.l} x2={w - pad.r} y1={y(hline.y)} y2={y(hline.y)} className="an-ref" />
              <text x={w - pad.r} y={y(hline.y) - 6} className="an-ref-label" textAnchor="end">
                {hline.label} · {yFmt(hline.y)}
              </text>
            </g>
          )}
          {base !== undefined && base !== mark && (
            <g>
              <line x1={x(base)} x2={x(base)} y1={pad.t} y2={pad.t + ih} className="an-base" />
              <text x={x(base)} y={pad.t - 4} className="an-base-label" textAnchor="middle">
                {tr('Current')}
              </text>
            </g>
          )}
          {lines.map((l) => (
            <path key={l.key} d={d(l)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={l.dashed ? '5 5' : undefined} />
          ))}
          {mark !== undefined && (
            <g>
              <line x1={x(mark)} x2={x(mark)} y1={pad.t} y2={pad.t + ih} className="an-mark" />
              {lines.map((l) => {
                const v = at(l, mark);
                const right = x(mark) > pad.l + iw * 0.78;
                return (
                  <g key={l.key}>
                    <circle cx={x(mark)} cy={y(v)} r={4.5} fill={l.color} className="an-dot" />
                    <text x={x(mark) + (right ? -9 : 9)} y={y(v) - 8} className="val" textAnchor={right ? 'end' : 'start'}>
                      {yFmt(v)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
          {endLabels &&
            lines.map((l) => {
              const v = l.values[l.values.length - 1];
              return (
                <g key={l.key}>
                  <circle cx={x(x1)} cy={y(v)} r={4} fill={l.color} className="an-dot" />
                  <text x={x(x1) + 9} y={y(v)} dy="0.32em" className="val">
                    {yFmt(v)}
                  </text>
                </g>
              );
            })}
          {hover !== null && <line x1={x(xs[hover])} x2={x(xs[hover])} y1={pad.t} y2={pad.t + ih} className="an-cross" />}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <span className="an-legend">
      {items.map((i) => (
        <span key={i.label}>
          <i className={i.dashed ? 'dashed' : ''} style={{ color: i.color }} />
          {i.label}
        </span>
      ))}
    </span>
  );
}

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
      <input type="range" dir="ltr" min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} />
      <span className="sm-range-ends num" dir="ltr">
        <span>{min}</span>
        <em style={{ left: `${((current - min) / (max - min)) * 100}%` }}>{tr('Current {n}', { n: current })}</em>
        <span>{max}</span>
      </span>
    </label>
  );
}

type Kpi = { key: string; label: string; value: ReactNode; note: string; diff: number; unit: string; better: 'up' | 'down' | 'none'; digits?: number };

export function Simulation() {
  const [s, setS] = useState<Scenario>(PRESETS[1].s);
  const o = useMemo(() => simulate(s), [s]);
  const isCurrent = same(s, CURRENT);
  const preset = PRESETS.find((p) => same(p.s, s));
  const capacity = capacityOf(s.reviewers);

  const kpis: Kpi[] = [
    { key: 'cases', label: tr('Cases opened per month'), value: Math.round(o.cases), note: tr('Review capacity {n}', { n: Math.round(capacity) }), diff: Math.round(o.cases) - Math.round(BASELINE.cases), unit: '', better: 'none' },
    { key: 'precision', label: tr('Upheld rate'), value: fmtPct(o.precision), note: tr('Cases confirmed on review'), diff: Math.round(o.precision * 100) - Math.round(BASELINE.precision * 100), unit: ` ${tr('pts')}`, better: 'up' },
    { key: 'capture', label: tr('Upheld cases captured'), value: fmtPct(o.capture), note: tr('Of all cases that would be upheld'), diff: Math.round(o.capture * 100) - Math.round(BASELINE.capture * 100), unit: ` ${tr('pts')}`, better: 'up' },
    { key: 'days', label: tr('Median days to decision'), value: Math.round(o.days), note: tr('At week 12 · {n} today', { n: MEDIAN_DAYS_TO_RESOLVE }), diff: Math.round(o.days) - Math.round(BASELINE.days), unit: '', better: 'down' },
    { key: 'signed', label: tr('High-risk awards signed before review'), value: Math.round(o.signed), note: tr('Next 12 weeks'), diff: Math.round(o.signed) - Math.round(BASELINE.signed), unit: '', better: 'down' },
    { key: 'value', label: tr('Value protected'), value: <Money bn={Math.round(o.value)} />, note: tr('Next 12 weeks'), diff: Math.round(o.value) - Math.round(BASELINE.value), unit: ` ${tr('bn')}`, better: 'up' },
  ];

  const weeks = Array.from({ length: SIM.weeks + 1 }, (_, i) => i);
  const backlogMax = Math.ceil(Math.max(...o.backlog, ...BASELINE.backlog, OPEN_CASES) / 50) * 50;
  const rows: { id: string; label: string; s: Scenario; o: Outcome }[] = [
    ...PRESETS.map((p) => ({ id: p.id, label: p.label, s: p.s, o: simulate(p.s) })),
    ...(preset ? [] : [{ id: 'custom', label: tr('Custom scenario'), s, o }]),
  ];

  return (
    <>
      <div className="sm-grid">
        {/* ── the levers ── */}
        <Panel className="sm-params" title={tr('Scenario parameters')} right={<SimTag label={tr('Illustrative model')} />}>
          <div className="sm-presets" role="group" aria-label={tr('Preset scenarios')}>
            {PRESETS.map((p) => (
              <button key={p.id} aria-pressed={same(p.s, s)} onClick={() => setS(p.s)}>
                {p.label}
              </button>
            ))}
          </div>
          <Range label={tr('Case threshold (risk score)')} value={s.threshold} min={SIM.minT} max={SIM.maxT} current={CURRENT.threshold} onChange={(v) => setS({ ...s, threshold: v })} />
          <Range label={tr('Reviewers')} value={s.reviewers} min={SIM.minR} max={SIM.maxR} current={CURRENT.reviewers} onChange={(v) => setS({ ...s, reviewers: v })} />
          <label className="sm-toggle">
            <input type="checkbox" checked={s.autoHold} onChange={(e) => setS({ ...s, autoHold: e.target.checked })} />
            <span className="sm-switch" aria-hidden />
            <span>
              <b>{tr('Automatic hold at score {n} or above', { n: SIM.holdAt })}</b>
              <small>{tr('Signature is held when the case opens. An officer confirms or releases the hold.')}</small>
            </span>
          </label>
          <button className="btn sm ghost sm-reset" onClick={() => setS(CURRENT)} disabled={isCurrent}>
            <RotateCcw size={13} /> {tr('Reset to current policy')}
          </button>
          <div className="sm-assume">
            <span className="label">{tr('Model assumptions')}</span>
            <ul>
              {ASSUMPTIONS.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        </Panel>

        <div className="sm-out">
          {/* ── what the scenario produces, against today's policy ── */}
          <section className="sm-kpis">
            {kpis.map((k) => {
              const good = k.better !== 'none' && k.diff !== 0 && (k.better === 'up' ? k.diff > 0 : k.diff < 0);
              const bad = k.better !== 'none' && k.diff !== 0 && !good;
              const I = k.diff > 0 ? ArrowUp : k.diff < 0 ? ArrowDown : Minus;
              return (
                <div key={k.key} className="panel an-tile">
                  <span className="an-tile-label">{k.label}</span>
                  <b className="num">{k.value}</b>
                  <span className={`sm-delta ${good ? 'good' : bad ? 'bad' : ''}`}>
                    <I size={12} strokeWidth={2.4} />
                    {k.diff === 0 ? tr('Same as current policy') : <><span className="en num">{signed(k.diff)}</span>{k.unit} {tr('against current policy')}</>}
                  </span>
                  <span className="an-tile-note">{k.note}</span>
                </div>
              );
            })}
          </section>

          <section className="sm-charts">
            <Panel
              title={tr('Upheld rate and capture')}
              sub={tr('by case threshold')}
              right={<Legend items={[{ label: tr('Upheld rate'), color: C.a }, { label: tr('Upheld cases captured'), color: C.b }]} />}
            >
              <div className="pb">
                <LineChart
                  label={tr('Upheld rate and capture by case threshold')}
                  xs={THRESHOLDS}
                  xTicks={[50, 60, 70, 80, 90]}
                  xTitle={tr('Case threshold (risk score)')}
                  xFmt={(v) => tr('Threshold {n}', { n: v })}
                  yMax={1}
                  yFmt={(v) => fmtPct(v)}
                  lines={[
                    { key: 'p', label: tr('Upheld rate'), color: C.a, values: THRESHOLDS.map(precisionAt) },
                    { key: 'c', label: tr('Upheld cases captured'), color: C.b, values: THRESHOLDS.map(captureAt) },
                  ]}
                  mark={s.threshold}
                  base={CURRENT.threshold}
                />
              </div>
            </Panel>
            <Panel title={tr('Cases opened per month')} sub={tr('by case threshold, against review capacity')}>
              <div className="pb">
                <LineChart
                  label={tr('Cases opened per month by case threshold')}
                  xs={THRESHOLDS}
                  xTicks={[50, 60, 70, 80, 90]}
                  xTitle={tr('Case threshold (risk score)')}
                  xFmt={(v) => tr('Threshold {n}', { n: v })}
                  yMax={200}
                  yFmt={(v) => String(Math.round(v))}
                  lines={[{ key: 'n', label: tr('Cases opened per month'), color: C.scenario, values: THRESHOLDS.map(casesAt) }]}
                  mark={s.threshold}
                  base={CURRENT.threshold}
                  hline={{ y: capacity, label: tr('Review capacity') }}
                />
              </div>
            </Panel>
          </section>

          <Panel
            title={tr('Open cases, 12-week projection')}
            sub={tr('{n} open today', { n: OPEN_CASES })}
            right={<Legend items={isCurrent ? [{ label: tr('Current policy'), color: C.current, dashed: true }] : [{ label: preset?.label ?? tr('Custom scenario'), color: C.scenario }, { label: tr('Current policy'), color: C.current, dashed: true }]} />}
          >
            <div className="pb">
              <LineChart
                label={tr('Open cases, 12-week projection')}
                xs={weeks}
                xTicks={[0, 2, 4, 6, 8, 10, 12]}
                xTitle={tr('Weeks from today')}
                xFmt={(v) => tr('Week {n}', { n: v })}
                yMax={backlogMax}
                yFmt={(v) => String(Math.round(v))}
                height={210}
                endLabels
                lines={isCurrent ? [{ key: 'b', label: tr('Current policy'), color: C.current, values: BASELINE.backlog, dashed: true }] : [
                  { key: 'b', label: tr('Current policy'), color: C.current, values: BASELINE.backlog, dashed: true },
                  { key: 's', label: preset?.label ?? tr('Custom scenario'), color: C.scenario, values: o.backlog },
                ]}
              />
            </div>
          </Panel>
        </div>
      </div>

      {/* ── side by side ── */}
      <Panel className="sm-compare" title={tr('Scenario comparison')} sub={tr('Projected over 12 weeks')}>
        <table className="sm-table">
          <thead>
            <tr>
              <th>{tr('Scenario')}</th>
              <th className="r">{tr('Threshold')}</th>
              <th className="r">{tr('Reviewers')}</th>
              <th>{tr('Automatic hold')}</th>
              <th className="r">{tr('Cases per month')}</th>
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
        <p className="an-fine">
          <Info size={13} />
          {tr('Projections are produced by an illustrative model with the assumptions listed. They support policy discussion and are not forecasts of individual cases.')}
        </p>
      </Panel>
    </>
  );
}
