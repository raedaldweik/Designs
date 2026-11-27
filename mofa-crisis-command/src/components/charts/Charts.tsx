/**
 * Small hand-rolled SVG chart kit. Rules it follows (dataviz skill): one axis per chart, thin marks,
 * 4px rounded data-ends, 2px surface gaps between touching fills, hairline solid grid, text in text
 * tokens (never the series colour), a legend for ≥2 series, and a hover tooltip on every plot.
 */
import { useId, useMemo, useState, type ReactNode } from 'react';
import { scaleLinear, scaleLog } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { useSize, useTip } from '../ui';
import { fmtCompact } from '../../lib/format';

const SURFACE = '#111317';

/* ───────────── Sparkline ───────────── */
export function Sparkline({ data, color = 'var(--s1)', height = 36, fill = true }: { data: number[]; color?: string; height?: number; fill?: boolean }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const id = useId();
  const min = Math.min(...data);
  const max = Math.max(...data);
  const x = scaleLinear().domain([0, data.length - 1]).range([3, Math.max(4, w - 5)]);
  const y = scaleLinear().domain([min, max === min ? min + 1 : max]).range([height - 4, 4]);
  const ln = line<number>().x((_, i) => x(i)).y((d) => y(d)).curve(curveMonotoneX);
  const ar = area<number>().x((_, i) => x(i)).y0(height).y1((d) => y(d)).curve(curveMonotoneX);
  return (
    <div ref={ref} style={{ height }} aria-hidden>
      {w > 0 && (
        <svg width={w} height={height}>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.28" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {fill && <path d={ar(data) ?? ''} fill={`url(#${id})`} />}
          <path d={ln(data) ?? ''} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={x(data.length - 1)} cy={y(data[data.length - 1])} r={4} fill={color} stroke={SURFACE} strokeWidth={2} />
        </svg>
      )}
    </div>
  );
}

/* ───────────── Forecast: history + projection with interval ───────────── */
export function ForecastChart({
  history, mean, lo, hi, unit, stepLabel, height = 190, color = 'var(--s1)',
}: {
  history: number[]; mean: number[]; lo: number[]; hi: number[]; unit: string; stepLabel: string; height?: number; color?: string;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const [hover, setHover] = useState<number | null>(null);
  const H = history.length;
  const N = H + mean.length;
  const m = { l: 44, r: 58, t: 14, b: 24 };
  const all = [...history, ...hi, ...lo];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const pad = (max - min) * 0.12 || 1;
  const y = scaleLinear().domain([Math.max(0, min - pad), max + pad]).nice(4).range([height - m.b, m.t]);
  const x = scaleLinear().domain([0, N - 1]).range([m.l, Math.max(m.l + 10, w - m.r)]);
  const fmt = (v: number) => (unit === '%' ? `${Math.round(v)}%` : fmtCompact(v));
  const hLine = line<number>().x((_, i) => x(i)).y((d) => y(d)).curve(curveMonotoneX);
  const fPts = [history[H - 1], ...mean];
  const fLine = line<number>().x((_, i) => x(H - 1 + i)).y((d) => y(d)).curve(curveMonotoneX);
  const band = area<number>()
    .x((_, i) => x(H - 1 + i))
    .y0((_, i) => y(i === 0 ? history[H - 1] : lo[i - 1]))
    .y1((_, i) => y(i === 0 ? history[H - 1] : hi[i - 1]))
    .curve(curveMonotoneX);
  const ticks = y.ticks(4);
  const valueAt = (i: number) => (i < H ? history[i] : mean[i - H]);
  const offset = (i: number) => i - (H - 1);

  return (
    <div
      ref={ref}
      style={{ height, position: 'relative' }}
      onPointerMove={(e) => {
        const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        const i = Math.max(0, Math.min(N - 1, Math.round(x.invert(e.clientX - r.left))));
        setHover(i);
        const o = offset(i);
        tip.show(
          { clientX: r.left + x(i), clientY: r.top + y(valueAt(i)) },
          <>
            <div className="t-h">{o === 0 ? 'Now' : `${o > 0 ? '+' : '−'}${Math.abs(o)} ${stepLabel}${Math.abs(o) > 1 && stepLabel.length > 3 ? 's' : ''}`}{i >= H ? ' · forecast' : ''}</div>
            <div className="t-r"><i className="t-k" style={{ background: color }} /><b>{fmt(valueAt(i))}</b><span>{unit === '%' ? 'of schedule' : unit}</span></div>
            {i >= H && <div className="t-r"><i className="t-k" style={{ background: color, opacity: 0.35 }} /><b>{fmt(lo[i - H])}–{fmt(hi[i - H])}</b><span>80% interval</span></div>}
          </>,
        );
      }}
      onPointerLeave={() => { setHover(null); tip.hide(); }}
    >
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={`History and forecast, ${unit}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
              <text x={m.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--text-3)" className="num">{fmt(t)}</text>
            </g>
          ))}
          {/* forecast zone */}
          <rect x={x(H - 1)} y={m.t} width={Math.max(0, w - m.r - x(H - 1))} height={height - m.b - m.t} fill="rgba(255,255,255,.022)" />
          <line x1={x(H - 1)} x2={x(H - 1)} y1={m.t} y2={height - m.b} stroke="var(--axis)" />
          <text x={x(H - 1)} y={height - 7} textAnchor="middle" fontSize={10.5} fill="var(--text-2)">Now</text>
          <text x={m.l} y={height - 7} fontSize={10.5} fill="var(--text-3)">−{H - 1} {stepLabel}{stepLabel.length > 3 ? 's' : ''}</text>
          <text x={w - m.r} y={height - 7} textAnchor="end" fontSize={10.5} fill="var(--text-3)">+{mean.length} {stepLabel}{stepLabel.length > 3 ? 's' : ''}</text>
          <path d={band(fPts) ?? ''} fill={color} opacity={0.14} />
          <path d={hLine(history) ?? ''} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <path d={fLine(fPts) ?? ''} fill="none" stroke={color} strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />
          <circle cx={x(H - 1)} cy={y(history[H - 1])} r={4.5} fill={color} stroke={SURFACE} strokeWidth={2} />
          <circle cx={x(N - 1)} cy={y(mean[mean.length - 1])} r={4} fill={SURFACE} stroke={color} strokeWidth={2} />
          <text x={x(N - 1) + 9} y={y(mean[mean.length - 1]) + 4} fontSize={11.5} fontWeight={600} fill="var(--text)">{fmt(mean[mean.length - 1])}</text>
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={height - m.b} stroke="rgba(255,255,255,.4)" />}
          {hover !== null && <circle cx={x(hover)} cy={y(valueAt(hover))} r={4.5} fill={color} stroke="#fff" strokeWidth={1.5} />}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

/* ───────────── Stacked columns (+ optional overlay line on the same axis) ───────────── */
export interface Series { key: string; name: string; color: string; values: number[] }
export function StackedColumns({
  labels, series, overlay, height = 230, fmt,
}: {
  labels: string[]; series: Series[]; overlay?: { name: string; values: number[] }; height?: number; fmt: (v: number) => string;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const [hover, setHover] = useState<number | null>(null);
  const m = { l: 44, r: 12, t: 12, b: 24 };
  const totals = labels.map((_, i) => series.reduce((s, x) => s + x.values[i], 0));
  const y = scaleLinear().domain([0, Math.max(...totals) * 1.08]).nice(4).range([height - m.b, m.t]);
  const band = (w - m.l - m.r) / labels.length;
  const bw = Math.min(24, band * 0.5);
  const cx = (i: number) => m.l + band * (i + 0.5);
  const oLine = overlay ? line<number>().x((_, i) => cx(i)).y((d) => y(d)).curve(curveMonotoneX)(overlay.values) : null;
  return (
    <div ref={ref} style={{ height, position: 'relative' }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label="Stacked columns by month">
          {y.ticks(4).map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
              <text x={m.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--text-3)" className="num">{fmt(t)}</text>
            </g>
          ))}
          {labels.map((lab, i) => {
            let acc = 0;
            return (
              <g key={lab} opacity={hover === null || hover === i ? 1 : 0.45} style={{ transition: 'opacity .15s' }}>
                {series.map((s, si) => {
                  const v = s.values[i];
                  const y1 = y(acc + v);
                  const y0 = y(acc);
                  acc += v;
                  const h = Math.max(0, y0 - y1 - 2);
                  if (h <= 0.5) return null;
                  const top = si === series.length - 1;
                  return top ? (
                    <path key={s.key} fill={s.color} d={`M${cx(i) - bw / 2},${y1 + h} v${-(h - 4)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${h - 4} z`} />
                  ) : (
                    <rect key={s.key} x={cx(i) - bw / 2} y={y1} width={bw} height={h} fill={s.color} />
                  );
                })}
                <text x={cx(i)} y={height - 7} textAnchor="middle" fontSize={10.5} fill="var(--text-3)">{lab}</text>
                <rect
                  x={m.l + band * i} y={m.t} width={band} height={height - m.t - m.b} fill="transparent" tabIndex={0}
                  onPointerMove={(e) => {
                    setHover(i);
                    tip.show(e, (
                      <>
                        <div className="t-h">{lab} · total {fmt(totals[i])}</div>
                        {[...series].reverse().map((s) => (
                          <div className="t-r" key={s.key}><i className="t-k" style={{ background: s.color }} /><b>{fmt(s.values[i])}</b><span>{s.name}</span></div>
                        ))}
                        {overlay && <div className="t-r"><i className="t-k" style={{ background: '#fff' }} /><b>{fmt(overlay.values[i])}</b><span>{overlay.name}</span></div>}
                      </>
                    ));
                  }}
                  onPointerLeave={() => { setHover(null); tip.hide(); }}
                />
              </g>
            );
          })}
          {oLine && (
            <>
              <path d={oLine} fill="none" stroke={SURFACE} strokeWidth={5} strokeLinecap="round" />
              <path d={oLine} fill="none" stroke="#f3efe7" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              {overlay!.values.map((v, i) => (
                <circle key={i} cx={cx(i)} cy={y(v)} r={i === labels.length - 1 ? 4 : 0} fill="#f3efe7" stroke={SURFACE} strokeWidth={2} />
              ))}
            </>
          )}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

/* ───────────── Ranked horizontal bars (one hue; value at the tip) ───────────── */
export interface BarRow { key: string; label: ReactNode; value: number; sub?: ReactNode; tip?: ReactNode; mark?: number; markLabel?: string }
export function BarList({ rows, fmt, color = 'var(--s1)', max, dense }: { rows: BarRow[]; fmt: (v: number) => string; color?: string; max?: number; dense?: boolean }) {
  const tip = useTip();
  const top = max ?? Math.max(...rows.map((r) => r.value));
  return (
    <div className={`barlist ${dense ? 'dense' : ''}`}>
      {rows.map((r) => (
        <div
          className="bl-row" key={r.key} tabIndex={0}
          onPointerMove={(e) => tip.show(e, r.tip ?? <div className="t-r"><b>{fmt(r.value)}</b><span>{typeof r.label === 'string' ? r.label : r.key}</span></div>)}
          onPointerLeave={tip.hide}
        >
          <div className="bl-label">{r.label}</div>
          <div className="bl-track">
            <i style={{ width: `${Math.max(0.6, (r.value / top) * 100)}%`, background: color }} />
            {r.mark !== undefined && <em style={{ left: `${Math.min(100, (r.mark / top) * 100)}%` }} title={r.markLabel} />}
          </div>
          <div className="bl-val num">{fmt(r.value)}{r.sub && <small>{r.sub}</small>}</div>
        </div>
      ))}
      {tip.el}
    </div>
  );
}

/* ───────────── Segmented bar (one whole split into parts) ───────────── */
export interface Part { key: string; value: number; color: string }
export function SegBar({ parts, tall, fmt = fmtCompact, labelFor }: { parts: Part[]; tall?: boolean; fmt?: (v: number) => string; labelFor?: (p: Part, share: number) => string }) {
  const tip = useTip();
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div className={`segbar ${tall ? 'tall' : ''}`} role="img" aria-label={parts.map((p) => `${p.key} ${fmt(p.value)}`).join(', ')}>
      {parts.filter((p) => p.value > 0).map((p) => {
        const share = p.value / total;
        const text = labelFor ? labelFor(p, share) : `${Math.round(share * 100)}%`;
        return (
          <span
            key={p.key} style={{ flex: p.value, background: p.color }} tabIndex={0}
            onPointerMove={(e) => tip.show(e, <div className="t-r"><i className="t-k" style={{ background: p.color }} /><b>{fmt(p.value)}</b><span>{p.key} · {Math.round(share * 100)}%</span></div>)}
            onPointerLeave={tip.hide}
          >
            {tall && share > 0.085 && <b>{text}</b>}
          </span>
        );
      })}
      {tip.el}
    </div>
  );
}

/* ───────────── Donut (≤5 well-separated parts, centre figure) ───────────── */
export function Donut({ parts, size = 132, thickness = 16, children }: { parts: Part[]; size?: number; thickness?: number; children?: ReactNode }) {
  const tip = useTip();
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = (size - thickness) / 2;
  const C = 2 * Math.PI * r;
  const gap = 3;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} role="img" aria-label={parts.map((p) => `${p.key} ${Math.round((p.value / total) * 100)}%`).join(', ')}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={thickness} />
          {parts.map((p) => {
            const len = (p.value / total) * C;
            const el = (
              <circle
                key={p.key} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={thickness}
                strokeDasharray={`${Math.max(0, len - gap)} ${C - Math.max(0, len - gap)}`} strokeDashoffset={-acc}
                onPointerMove={(e) => tip.show(e, <div className="t-r"><i className="t-k" style={{ background: p.color }} /><b>{fmtCompact(p.value)}</b><span>{p.key} · {Math.round((p.value / total) * 100)}%</span></div>)}
                onPointerLeave={tip.hide}
              />
            );
            acc += len;
            return el;
          })}
        </g>
      </svg>
      <div className="donut-c">{children}</div>
      {tip.el}
    </div>
  );
}

/* ───────────── Dumbbell: before → after on a log time axis ───────────── */
export function Dumbbell({ rows, fmt }: { rows: { key: string; before: number; after: number }[]; fmt: (v: number) => string }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const rowH = 38;
  const m = { l: 168, r: 26, t: 8, b: 26 };
  const height = m.t + rows.length * rowH + m.b;
  const x = scaleLog().domain([2, 480]).range([m.l, Math.max(m.l + 20, w - m.r)]);
  const ticks = [5, 15, 60, 240];
  return (
    <div ref={ref} style={{ height, position: 'relative' }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label="Response time before and after, minutes (log scale)">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={m.t} y2={height - m.b} stroke="var(--grid)" />
              <text x={x(t)} y={height - 8} textAnchor="middle" fontSize={10.5} fill="var(--text-3)">{fmt(t)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const cy = m.t + i * rowH + rowH / 2;
            return (
              <g
                key={r.key} tabIndex={0}
                onPointerMove={(e) => tip.show(e, (
                  <>
                    <div className="t-h">{r.key}</div>
                    <div className="t-r"><i className="t-k" style={{ background: 'var(--s-muted)' }} /><b>{fmt(r.before)}</b><span>Manual baseline</span></div>
                    <div className="t-r"><i className="t-k" style={{ background: 'var(--s1)' }} /><b>{fmt(r.after)}</b><span>AI-assisted · {Math.round(r.before / r.after)}× faster</span></div>
                  </>
                ))}
                onPointerLeave={tip.hide}
              >
                <rect x={0} y={cy - rowH / 2} width={w} height={rowH} fill="transparent" />
                <text x={0} y={cy + 4} fontSize={12} fill="var(--text-2)">{r.key}</text>
                <line x1={x(r.after)} x2={x(r.before)} y1={cy} y2={cy} stroke="rgba(255,255,255,.2)" strokeWidth={2} />
                <circle cx={x(r.before)} cy={cy} r={5} fill="#7d7f85" stroke={SURFACE} strokeWidth={2} />
                <circle cx={x(r.after)} cy={cy} r={6} fill="var(--s1)" stroke={SURFACE} strokeWidth={2} />
                <text x={x(r.after)} y={cy - 11} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--text)">{fmt(r.after)}</text>
                <text x={x(r.before)} y={cy - 11} textAnchor="middle" fontSize={11} fill="var(--text-3)">{fmt(r.before)}</text>
              </g>
            );
          })}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

/* ───────────── Population pyramid (age × sex) ───────────── */
export function Pyramid({ rows, total }: { rows: { band: string; female: number; male: number }[]; total: number }) {
  const tip = useTip();
  const max = Math.max(...rows.flatMap((r) => [r.female, r.male]));
  const ordered = useMemo(() => [...rows].reverse(), [rows]);
  return (
    <div className="pyramid">
      <div className="py-head"><span>Female</span><span /><span>Male</span></div>
      {ordered.map((r) => (
        <div
          className="py-row" key={r.band} tabIndex={0}
          onPointerMove={(e) => tip.show(e, (
            <>
              <div className="t-h">Age {r.band}</div>
              <div className="t-r"><i className="t-k" style={{ background: 'var(--s1)' }} /><b>{fmtCompact(r.female * total)}</b><span>Female · {(r.female * 100).toFixed(1)}%</span></div>
              <div className="t-r"><i className="t-k" style={{ background: 'var(--s3)' }} /><b>{fmtCompact(r.male * total)}</b><span>Male · {(r.male * 100).toFixed(1)}%</span></div>
            </>
          ))}
          onPointerLeave={tip.hide}
        >
          <div className="py-side l"><small className="num">{(r.female * 100).toFixed(1)}%</small><i style={{ width: `${(r.female / max) * 100}%`, background: 'var(--s1)' }} /></div>
          <div className="py-band">{r.band}</div>
          <div className="py-side r"><i style={{ width: `${(r.male / max) * 100}%`, background: 'var(--s3)' }} /><small className="num">{(r.male * 100).toFixed(1)}%</small></div>
        </div>
      ))}
      {tip.el}
    </div>
  );
}

/* ───────────── Circular score ring ───────────── */
export function ScoreRing({ value, size = 54, color = 'var(--rose)', label }: { value: number; size?: number; color?: string; label?: string }) {
  const t = 5;
  const r = (size - t) / 2;
  const C = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Score'} ${value} of 100`}>
      <svg width={size} height={size}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.09)" strokeWidth={t} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={t} strokeLinecap="round" strokeDasharray={`${(value / 100) * C} ${C}`} style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        </g>
      </svg>
      <b>{value}</b>
    </div>
  );
}
