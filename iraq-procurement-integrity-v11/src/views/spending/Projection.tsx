import { useId, useState, type KeyboardEvent } from 'react';
import { TipRow, useChartTip } from '../../components/charts/tip';
import { useSize } from '../../components/ui';
import { MONTHLY } from '../../data/spend';
import { fanPath, MONTH_END, PLAN, PLAN_TODAY, TODAY, valueAt, YEAR_END, type Outcome, type Pt, type Scope } from '../../data/spending';
import { fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { DAY_LABEL, iso, ptsBare } from './fmt';
import { useGlide } from './motion';

/** the end of November: December is drawn by day after it */
const NOV = MONTH_END[10];
/** the share of the width December takes, so the forecast to 31 December can be read */
const DEC_W = 0.28;
const fx = (d: number) => (d <= NOV ? (d / NOV) * (1 - DEC_W) : 1 - DEC_W + ((d - NOV) / (YEAR_END - NOV)) * DEC_W);
/** where the crosshair stops: each month end, then days of December */
const STOPS = [...MONTH_END.slice(0, 11), TODAY, 346, 350, 353, 357, 360, YEAR_END];
const DEC_TICKS = [NOV, TODAY, 350, 357, YEAR_END];

/** Colours: what is paid is gold, the forecast a lighter gold, the plan and the base forecast greys. */
export const C = { paid: 'var(--gold)', fc: 'var(--gold-hi)', plan: 'var(--n-3)', base: 'var(--n-1)', last: 'var(--n-2)' };

const pct1 = (v: number) => fmtPct(v, 1);
const dayName = (d: number) => DAY_LABEL[d] ?? tr('End of {m}', { m: MONTHLY.months[MONTH_END.indexOf(d)] });

/** The key under the panel title. */
export function ProjectionKey({ changed }: { changed: boolean }) {
  return (
    <div className="sp-key" aria-hidden="true">
      <span>
        <i className="k-paid" />
        {tr('Paid')}
      </span>
      <span>
        <i className="k-plan" />
        {tr('Spending plan')}
      </span>
      <span>
        <i className="k-fc" />
        {tr('Forecast, likely')}
      </span>
      <span>
        <i className="k-band" />
        {tr('Range')}
      </span>
      <span className={`sp-key-base ${changed ? 'on' : ''}`}>
        <i className="k-base" />
        {tr('Base forecast')}
      </span>
    </div>
  );
}

/**
 * The projection: the cumulative share of the year's allocation paid, January to 9 December, the plan, and the
 * forecast to 31 December as a fan from low to high. When a lever moves, the scenario's fan glides to its new
 * place and the base forecast stays behind it in grey. December is drawn by day, wider than the other months.
 * The pointer or the arrow keys move a crosshair across the months and the days of December.
 */
export function Projection({ s, base, out, changed, name }: { s: Scope; base: Outcome; out: Outcome; changed: boolean; name: string }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const uid = useId().replace(/:/g, '');
  const [at, setAt] = useState<number | null>(null);

  // everything that moves: the months paid (a new ministry), the base and the scenario at 31 December
  const g = useGlide([...s.months, ...base.yearEnd, ...out.yearEnd, changed ? 1 : 0]);
  const months = g.slice(0, 12);
  const paid = months[11];
  const by = g.slice(12, 15);
  const sy = g.slice(15, 18);
  const ghost = g[18];
  const paidPts: Pt[] = [[0, 0], ...MONTH_END.slice(0, 11).map((d, i): Pt => [d, months[i]]), [TODAY, paid]];
  const fan = { lo: fanPath(paid, sy[0]), mid: fanPath(paid, sy[1]), hi: fanPath(paid, sy[2]) };
  const core = { lo: fanPath(paid, (sy[0] + sy[1]) / 2), hi: fanPath(paid, (sy[1] + sy[2]) / 2) };
  const bfan = { lo: fanPath(paid, by[0]), mid: fanPath(paid, by[1]), hi: fanPath(paid, by[2]) };

  const pad = { l: 42, r: AR ? 96 : 72, t: 26, b: 28 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, h - pad.t - pad.b);
  const X = (d: number) => pad.l + fx(d) * iw;
  const Y = (v: number) => pad.t + ih - Math.min(Math.max(v, 0), 1) * ih;
  const line = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const area = (lo: Pt[], hi: Pt[]) => `${line(hi)}${[...lo].reverse().map(([x, y]) => `L${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('')}Z`;
  const paidArea = `${line(paidPts)}L${X(TODAY).toFixed(1)} ${Y(0).toFixed(1)}L${X(0).toFixed(1)} ${Y(0).toFixed(1)}Z`;

  // month names: every month where there is room, every other month where there is not
  const monthGap = ((1 - DEC_W) * iw) / 11;
  const every = monthGap < (AR ? 38 : 26) ? 2 : 1;
  // November gives way to the December label where December is too narrow for both
  const decLeft = (X(NOV) + X(YEAR_END)) / 2 - (AR ? 52 : 49);
  const novOff = X(NOV - 15) + 18 > decLeft;

  // the labels at 31 December: the scenario's likely share, its range under it, the base beside them
  const yS = Y(sy[1]);
  const yR = yS + 15;
  const yB = sy[1] >= by[1] ? Math.max(Y(by[1]), yR + 15) : Math.min(Y(by[1]), yS - 15);
  const unspent = (1 - out.yearEnd[1]) * s.allocated;
  // the label sits just above the fan, under the plan line
  const unspentY = Math.max(Y(1) + 26, Y(sy[2]) - 20);

  /* ── the readout ── */
  const readout = (x: number) => {
    const p = x <= TODAY ? valueAt(paidPts, x) : null;
    const plan = valueAt(PLAN, x)!;
    const last = valueAt(s.last, x);
    const f = x >= TODAY ? [valueAt(fan.lo, x)!, valueAt(fan.mid, x)!, valueAt(fan.hi, x)!] : null;
    const b = x >= TODAY ? valueAt(bfan.mid, x)! : null;
    return (
      <>
        <b>{x === TODAY ? tr('{d}, today', { d: DAY_LABEL[TODAY] }) : dayName(x)}</b>
        {p !== null && <TipRow color={C.paid} label={tr('Paid')} value={`${pct1(p)} · ${iqd(Math.round(p * s.allocated))}`} />}
        {f && x > TODAY && <TipRow color={C.fc} dashed label={changed ? tr('Scenario, likely') : tr('Forecast, likely')} value={`${pct1(f[1])} · ${iqd(Math.round(f[1] * s.allocated))}`} />}
        {f && x > TODAY && <TipRow label={tr('Range')} value={`${fmtPct(f[0])}–${fmtPct(f[2])}`} />}
        {b !== null && changed && x > TODAY && <TipRow color={C.base} dashed label={tr('Base forecast')} value={pct1(b)} />}
        <TipRow color={C.plan} dashed label={tr('Spending plan')} value={pct1(plan)} />
        {p !== null && <TipRow label={tr('Behind plan')} value={`${ptsBare(plan - p)} · ${iqd(Math.round((plan - p) * s.allocated))}`} />}
        {last !== null && <TipRow color={C.last} label={tr('2025, same date')} value={pct1(last)} />}
      </>
    );
  };
  const show = (i: number, svg: SVGSVGElement) => {
    setAt(i);
    const x = STOPS[i];
    const r = svg.getBoundingClientRect();
    const ys = [valueAt(PLAN, x), x <= TODAY ? valueAt(paidPts, x) : valueAt(fan.hi, x)].filter((v): v is number => v !== null);
    tip.at({ clientX: r.left + X(x), clientY: r.top + Math.min(...ys.map(Y)) - 10 }, readout(x));
  };
  const leave = () => {
    setAt(null);
    tip.hide();
  };
  const nearest = (px: number) => STOPS.reduce((best, s, i) => (Math.abs(X(s) - px) < Math.abs(X(STOPS[best]) - px) ? i : best), 0);
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const cur = at ?? STOPS.indexOf(TODAY);
    const to = e.key === 'ArrowRight' ? cur + 1 : e.key === 'ArrowLeft' ? cur - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? STOPS.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    show(Math.max(0, Math.min(STOPS.length - 1, to)), e.currentTarget);
  };

  const label = tr('Cumulative share of the 2026 allocation paid, {m}: {p} paid to 9 December against a plan of {q}; forecast at 31 December {f}, range {a} to {b}.', {
    m: name,
    p: pct1(s.paidShare),
    q: pct1(PLAN_TODAY),
    f: pct1(out.yearEnd[1]),
    a: fmtPct(out.yearEnd[0]),
    b: fmtPct(out.yearEnd[2]),
  });

  return (
    <div ref={ref} className="chart sp-chart sp-proj-chart">
      {w > 0 && h > 0 && (
        <svg
          width={w}
          height={h}
          role="img"
          aria-label={label}
          tabIndex={0}
          onMouseMove={(e) => show(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left), e.currentTarget)}
          onMouseLeave={leave}
          onFocus={(e) => show(STOPS.indexOf(TODAY), e.currentTarget)}
          onBlur={leave}
          onKeyDown={keys}
        >
          <defs>
            <linearGradient id={`${uid}-paid`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--gold)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--gold)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${uid}-fan`} gradientUnits="userSpaceOnUse" x1={X(TODAY)} y1="0" x2={X(YEAR_END)} y2="0">
              <stop offset="0" stopColor="var(--gold-hi)" stopOpacity="0.04" />
              <stop offset="1" stopColor="var(--gold-hi)" stopOpacity="0.26" />
            </linearGradient>
            <linearGradient id={`${uid}-core`} gradientUnits="userSpaceOnUse" x1={X(TODAY)} y1="0" x2={X(YEAR_END)} y2="0">
              <stop offset="0" stopColor="var(--gold)" stopOpacity="0.1" />
              <stop offset="1" stopColor="var(--gold)" stopOpacity="0.42" />
            </linearGradient>
          </defs>

          {/* December, by day */}
          <rect x={X(NOV)} y={pad.t} width={X(YEAR_END) - X(NOV)} height={ih} className="sp-dec" />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={Y(t)} dy="0.32em" className="tick" textAnchor="end">
                {fmtPct(t)}
              </text>
            </g>
          ))}
          {MONTH_END.slice(0, 11).map((d, i) =>
            i % every || (i === 10 && novOff) ? null : (
              <text key={d} x={X(d - 15)} y={pad.t + ih + 18} className="tick" textAnchor="middle">
                {MONTHLY.months[i]}
              </text>
            ),
          )}
          {DEC_TICKS.map((d) => (
            <line key={d} x1={X(d)} x2={X(d)} y1={pad.t + ih} y2={pad.t + ih + 4} className="axis" />
          ))}
          <text x={(X(NOV) + X(YEAR_END)) / 2} y={pad.t + ih + 18} className="tick sp-dec-label" textAnchor="middle">
            {tr('December, by day')}
          </text>

          {/* paid to date */}
          <path d={paidArea} fill={`url(#${uid}-paid)`} />
          <path d={line(PLAN)} className="sp-plan" />

          {/* the base forecast, left behind in grey when a lever moves the scenario */}
          <g className="sp-ghost" style={{ opacity: ghost }} aria-hidden="true">
            <path d={area(bfan.lo, bfan.hi)} className="sp-ghost-band" />
            <path d={line(bfan.mid)} className="sp-ghost-line" />
          </g>

          {/* the forecast: the range, its middle half, and the likely line */}
          <path d={area(fan.lo, fan.hi)} fill={`url(#${uid}-fan)`} />
          <path d={area(core.lo, core.hi)} fill={`url(#${uid}-core)`} />
          <path d={line(fan.hi)} className="sp-fan-edge" />
          <path d={line(fan.lo)} className="sp-fan-edge" />
          <path d={line(fan.mid)} className="sp-fc" />
          <path d={line(paidPts)} className="sp-paid" />

          {/* today */}
          <line x1={X(TODAY)} x2={X(TODAY)} y1={pad.t - 4} y2={pad.t + ih} className="sp-today" />
          <text x={X(TODAY)} y={pad.t - 10} className="sp-today-label" textAnchor="middle">
            {tr('Today')}
          </text>
          <circle cx={X(TODAY)} cy={Y(PLAN_TODAY)} r={3} className="sp-dot plan" />
          <text x={X(TODAY) - 9} y={Y(PLAN_TODAY) - 11} className="sp-label" textAnchor={AR ? 'start' : 'end'} direction={AR ? 'rtl' : undefined}>
            {tr('Plan {p}', { p: iso(pct1(PLAN_TODAY)) })}
          </text>
          <circle cx={X(TODAY)} cy={Y(paid)} r={4} className="sp-dot" />
          <text x={X(TODAY) - 9} y={Y(paid) - 13} className="sp-label strong" textAnchor={AR ? 'start' : 'end'} direction={AR ? 'rtl' : undefined}>
            {tr('{p} paid', { p: iso(pct1(paid)) })}
          </text>

          {/* what is likely to stay unspent at 31 December */}
          <g className="sp-unspent">
            <line x1={X(YEAR_END)} x2={X(YEAR_END)} y1={Y(1) + 3} y2={Y(sy[2]) - 3} />
            <line x1={X(YEAR_END) - 4} x2={X(YEAR_END)} y1={Y(1) + 3} y2={Y(1) + 3} />
            <line x1={X(YEAR_END) - 4} x2={X(YEAR_END)} y1={Y(sy[2]) - 3} y2={Y(sy[2]) - 3} />
            <text x={X(YEAR_END) - 9} y={unspentY - 7} className="sp-label" textAnchor={AR ? 'start' : 'end'} direction={AR ? 'rtl' : undefined}>
              {tr('Unspent, likely')}
            </text>
            <text x={X(YEAR_END) - 9} y={unspentY + 9} className="sp-label strong" textAnchor={AR ? 'start' : 'end'} direction={AR ? 'rtl' : undefined}>
              {iqd(unspent)}
            </text>
          </g>

          {/* 31 December */}
          <circle cx={X(YEAR_END)} cy={yS} r={3.5} className="sp-dot gold" />
          <text x={X(YEAR_END) + 9} y={yS} dy="0.32em" className="sp-label strong gold">
            {pct1(sy[1])}
          </text>
          <text x={X(YEAR_END) + 9} y={yR} dy="0.32em" className="sp-label">
            {`${fmtPct(sy[0])}–${fmtPct(sy[2])}`}
          </text>
          <text x={X(YEAR_END) + 9} y={yB} dy="0.32em" className="sp-label sp-ghost-label" style={{ opacity: ghost }} direction={AR ? 'rtl' : undefined} textAnchor={AR ? 'end' : 'start'}>
            {tr('Base {v}', { v: iso(pct1(by[1])) })}
          </text>

          {at !== null && (
            <g className="sp-hover" aria-hidden="true">
              <line x1={X(STOPS[at])} x2={X(STOPS[at])} y1={pad.t} y2={pad.t + ih} className="an-cross" />
              {[
                { v: valueAt(PLAN, STOPS[at]), c: C.plan },
                { v: STOPS[at] <= TODAY ? valueAt(paidPts, STOPS[at]) : null, c: C.paid },
                { v: STOPS[at] > TODAY ? valueAt(fan.mid, STOPS[at]) : null, c: C.fc },
              ].map((p, i) => (p.v === null ? null : <circle key={i} cx={X(STOPS[at])} cy={Y(p.v)} r={3.5} fill={p.c} className="an-dot" />))}
            </g>
          )}
        </svg>
      )}
      {tip.el}
    </div>
  );
}
