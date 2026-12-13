import { useState, type KeyboardEvent } from 'react';
import { useSize } from '../../components/ui';
import { TipRow, useChartTip } from '../../components/charts/tip';
import { tr } from '../../lib/i18n';
import type { LineSpec } from './engine';

/**
 * Lines over the months of 2026, one for each series, named at their ends where they sit apart. The time axis reads
 * left to right in both languages, as every chart in the product does. A crosshair follows the pointer or the arrow
 * keys and reads every series for that month.
 */
export function Lines({ spec, label }: { spec: LineSpec; label: string }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const [at, setAt] = useState<number | null>(null);
  const h = 260;
  const endLabels = spec.series.length <= 4;
  const pad = { l: 44, r: endLabels ? 132 : 16, t: 14, b: 26 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = h - pad.t - pad.b;
  const n = spec.months.length;
  const X = (i: number) => pad.l + (i / (n - 1)) * iw;
  const Y = (v: number) => pad.t + ih - ((v - spec.min) / (spec.max - spec.min || 1)) * ih;
  const ticks = niceTicks(spec.min, spec.max);
  const path = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');

  // end labels, nudged apart so they do not overlap
  const ends = spec.series.map((s) => ({ s, y: Y(s.values[n - 1]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;

  const show = (i: number, svg: SVGSVGElement) => {
    setAt(i);
    const r = svg.getBoundingClientRect();
    const top = Math.min(...spec.series.map((s) => Y(s.values[i])));
    tip.at(
      { clientX: r.left + X(i), clientY: r.top + top - 6 },
      <>
        <b>
          {spec.months[i]}
          {spec.partial && i === n - 1 ? ` · ${tr('to 9 Dec')}` : ''}
        </b>
        {spec.series.map((s) => (
          <TipRow key={s.key} color={s.color} dashed={s.dashed} label={s.label} value={spec.fmt(s.values[i])} />
        ))}
      </>,
    );
  };
  const leave = () => {
    setAt(null);
    tip.hide();
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const cur = at ?? n - 1;
    const to = e.key === 'ArrowRight' ? cur + 1 : e.key === 'ArrowLeft' ? cur - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (to === null) return;
    e.preventDefault();
    show(Math.max(0, Math.min(n - 1, to)), e.currentTarget);
  };
  const name = `${label}. ${spec.series.map((s) => `${s.label}: ${spec.fmt(s.values[0])} ${tr('in January')}, ${spec.fmt(s.values[n - 1])} ${tr('in December')}`).join('; ')}. ${tr('Arrow keys move between months.')}`;

  return (
    <div className="ch-lines" ref={ref} dir="ltr">
      {w > 0 && (
        <svg
          width={w}
          height={h}
          role="img"
          aria-label={name}
          tabIndex={0}
          onKeyDown={keys}
          onBlur={leave}
          onMouseLeave={leave}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left - pad.l) / iw) * (n - 1));
            if (i >= 0 && i < n) show(i, e.currentTarget);
          }}
        >
          {ticks.map((v) => (
            <g key={v} className="ch-grid">
              <line x1={pad.l} x2={pad.l + iw} y1={Y(v)} y2={Y(v)} />
              <text x={pad.l - 8} y={Y(v) + 4} textAnchor="end">
                {spec.axis(v)}
              </text>
            </g>
          ))}
          {spec.months.map((m, i) => (
            <text key={i} className="ch-x" x={X(i)} y={h - 6} textAnchor="middle">
              {m}
            </text>
          ))}
          {at !== null && <line className="ch-cross" x1={X(at)} x2={X(at)} y1={pad.t} y2={pad.t + ih} />}
          {spec.series.map((s) => (
            <path key={s.key} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {spec.series.map((s) =>
            at !== null ? <circle key={s.key} cx={X(at)} cy={Y(s.values[at])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} /> : <circle key={s.key} cx={X(n - 1)} cy={Y(s.values[n - 1])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />,
          )}
          {endLabels &&
            ends.map(({ s, y }) => (
              <text key={s.key} className="ch-end" x={X(n - 1) + 10} y={y + 4}>
                <tspan className="ch-end-v">{spec.fmt(s.values[n - 1])}</tspan> {s.label}
              </text>
            ))}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

/** Round tick values (steps of 1, 2, 2.5 or 5 × 10ⁿ), at most six, inside the axis range. */
function niceTicks(min: number, max: number) {
  const span = max - min || 1;
  const mag = 10 ** Math.floor(Math.log10(span / 5));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => span / st <= 5) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}
