import type { ReactNode } from 'react';
import { fmtCompact, sevOf } from '../../lib/format';
import { useSize, useTip } from '../ui';
import { tr } from '../../lib/i18n';

/** The risk score as a dial. The numeral is the point; the ring is the band. */
export function ScoreRing({ score, size = 92, label = tr('Risk score') }: { score: number; size?: number; label?: string }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const span = 0.76; // leave a gap at the bottom
  return (
    <div className={`score-ring ${sevOf(score)}`} style={{ width: size, height: size }} role="img" aria-label={`${label}: ${score} ${tr('of 100')}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(${90 + (1 - span) * 180} ${size / 2} ${size / 2})`} fill="none" strokeLinecap="round" strokeWidth={5}>
          <circle cx={size / 2} cy={size / 2} r={r} className="track" strokeDasharray={`${c * span} ${c}`} />
          <circle cx={size / 2} cy={size / 2} r={r} className="arc" strokeDasharray={`${c * span * (score / 100)} ${c}`} />
        </g>
      </svg>
      <div className="score-ring-in">
        <b className="num" style={{ fontSize: size * 0.36 }}>
          {score}
        </b>
        <span style={{ fontSize: Math.max(8, size * 0.095) }}>{tr('of 100')}</span>
      </div>
    </div>
  );
}

/** Ranked horizontal bars with direct labels. */
export function BarList({
  rows, max, fmt = (v) => String(v), color = 'var(--text-2)',
}: {
  rows: { key: string; label: ReactNode; value: number; note?: ReactNode; color?: string }[];
  max?: number;
  fmt?: (v: number) => ReactNode;
  color?: string;
}) {
  const m = max ?? Math.max(...rows.map((r) => r.value));
  return (
    <ul className="barlist">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="bl-label">{r.label}</span>
          <span className="bl-track">
            <i style={{ width: `${(r.value / m) * 100}%`, background: r.color ?? color }} />
          </span>
          <b className="num">{fmt(r.value)}</b>
          {r.note !== undefined && <span className="bl-note">{r.note}</span>}
        </li>
      ))}
    </ul>
  );
}

/** A funnel as stepped columns: each stage's height is its share of the first, on a compressed scale. */
export function Funnel({ steps }: { steps: { n: number; label: string; note?: string }[] }) {
  const top = Math.log10(steps[0].n);
  return (
    <div className="funnel">
      {steps.map((s, i) => (
        <div key={s.label} className="fn-col" style={{ height: `${50 + 50 * (Math.log10(s.n) / top) ** 1.8}%` }}>
          <b className="num">{fmtCompact(s.n)}</b>
          <span>{s.label}</span>
          {i === steps.length - 1 && <i className="fn-end" />}
        </div>
      ))}
    </div>
  );
}

export function Spark({ values, w = 84, h = 24, color = 'var(--text-2)' }: { values: number[]; w?: number; h?: number; color?: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => 2 + (i / (values.length - 1)) * (w - 4);
  const y = (v: number) => h - 3 - ((v - min) / Math.max(1, max - min)) * (h - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={2.4} fill={color} />
    </svg>
  );
}

/** A 100% bar split into parts, with the legend carried by the caller. */
export function MixBar({ parts, colors }: { parts: number[]; colors: string[] }) {
  return (
    <span className="mixbar">
      {parts.map((p, i) => (
        <i key={i} style={{ flexGrow: p, background: colors[i] }} />
      ))}
    </span>
  );
}

/** Stacked monthly columns with a quiet grid, direct totals and a hover readout. */
export function StackedColumns({
  labels, series, data, colors, unit = '', height = 230,
}: { labels: string[]; series: readonly string[]; data: number[][]; colors: string[]; unit?: string; height?: number }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const pad = { l: 34, r: 6, t: 18, b: 24 };
  const totals = data.map((r) => r.reduce((a, b) => a + b, 0));
  const top = Math.ceil(Math.max(...totals) / 100) * 100;
  const ih = height - pad.t - pad.b;
  const iw = Math.max(10, w - pad.l - pad.r);
  const band = iw / labels.length;
  const bw = Math.min(20, band * 0.4);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const ticks = [0, top / 2, top];
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={tr('Stacked columns by month')}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" className="tick" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {data.map((row, i) => {
            let acc = 0;
            const x = pad.l + band * i + (band - bw) / 2;
            return (
              <g
                key={i}
                onMouseMove={(e) =>
                  tip.show(
                    e,
                    <>
                      <b>{labels[i]} 2026</b>
                      {series.map((s, j) => (
                        <div className="tip-row" key={s}>
                          <span>{s}</span>
                          <span>
                            {row[j]} {unit}
                          </span>
                        </div>
                      ))}
                    </>,
                  )
                }
                onMouseLeave={tip.hide}
              >
                <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill="transparent" />
                {row.map((v, j) => {
                  const y1 = y(acc + v);
                  const hh = y(acc) - y1;
                  acc += v;
                  return <rect key={j} x={x} y={y1 + 1} width={bw} height={Math.max(0, hh - 2)} rx={2} fill={colors[j]} />;
                })}
                <text x={x + bw / 2} y={y(totals[i]) - 6} className="val" textAnchor="middle">
                  {totals[i]}
                </text>
                <text x={x + bw / 2} y={height - 6} className="tick" textAnchor="middle">
                  {labels[i]}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {tip.el}
    </div>
  );
}
