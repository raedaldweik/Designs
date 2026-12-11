import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { useSize } from '../../components/ui';
import { valueAt, type Pt } from '../../data/spending';
import { AR } from '../../lib/i18n';

/** Series colours: what is paid is gold everywhere on the page; plans and references are greys. */
export const C = {
  paid: 'var(--gold)',
  fc: 'var(--gold-hi)',
  plan: 'var(--n-3)',
  ref: 'var(--n-1)',
  last: 'var(--n-2)',
  committed: 'var(--n-1)',
  text: 'var(--text)',
};

export type TSeries = { key: string; label: string; color: string; pts: Pt[]; dashed?: boolean; thin?: boolean };
export type TLabel = { x: number; y: number; text: string; anchor?: 'start' | 'end' | 'middle'; dx?: number; dy?: number; strong?: boolean; noDot?: boolean };

/** round steps for an axis that starts at zero: about three ticks, and the top just above the data */
export function niceAxis(max: number, count = 3) {
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw)!;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  return { yMax: Math.max(top, max * 1.04), ticks };
}

/**
 * A line chart along the days of 2026, on one axis. Lines, a shaded band, a shaded gap between two lines, a mark
 * for today and labels by the points. The pointer or the arrow keys move a crosshair between set days, and the
 * readout for that day is shown above the highest line.
 */
export function TimeChart({
  x0, x1, yMin = 0, yMax = 1, yTicks, yFmt, xTicks, series, bands = [], gap, today, labels = [], stops, readout, label, endPad = 14, minH = 140,
}: {
  x0: number; x1: number; yMin?: number; yMax?: number; yTicks: number[]; yFmt: (v: number) => string;
  xTicks: { x: number; label: string }[];
  series: TSeries[];
  bands?: { key: string; lo: Pt[]; hi: Pt[]; className?: string }[];
  /** the area between two lines, up to where the lower one ends */
  gap?: { upper: Pt[]; lower: Pt[] };
  today?: { x: number; label: string };
  labels?: TLabel[];
  stops: number[];
  readout: (x: number) => ReactNode;
  label: string;
  endPad?: number;
  minH?: number;
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const [at, setAt] = useState<number | null>(null);
  const H = Math.max(minH, h);
  const pad = { l: 40, r: endPad, t: 22, b: 24 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, H - pad.t - pad.b);
  const X = (v: number) => pad.l + ((v - x0) / (x1 - x0)) * iw;
  const Y = (v: number) => pad.t + ih - ((Math.min(Math.max(v, yMin), yMax) - yMin) / (yMax - yMin)) * ih;
  const clip = (pts: Pt[]) => pts.filter(([x]) => x >= x0 - 1e-9 && x <= x1 + 1e-9);
  // a line that starts before the chart's first day starts at its value on that day
  const within = (pts: Pt[]): Pt[] => {
    const v = valueAt(pts, x0);
    const inside = clip(pts);
    return v !== null && (!inside.length || inside[0][0] > x0) ? [[x0, v], ...inside] : inside;
  };
  const d = (pts: Pt[]) => within(pts).map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const area = (lo: Pt[], hi: Pt[]) => {
    const a = within(hi);
    const b = within(lo).reverse();
    return a.length && b.length ? `${d(a)}${b.map(([x, y]) => `L${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('')}Z` : '';
  };
  const gapArea = gap
    ? (() => {
        const lower = within(gap.lower);
        const end = lower[lower.length - 1]?.[0] ?? x0;
        const upper = within(gap.upper).filter(([x]) => x <= end);
        const ue = valueAt(gap.upper, end);
        if (ue !== null && (!upper.length || upper[upper.length - 1][0] < end)) upper.push([end, ue]);
        return area(lower, upper);
      })()
    : '';

  const show = (i: number, svg: SVGSVGElement) => {
    setAt(i);
    const x = stops[i];
    const r = svg.getBoundingClientRect();
    const ys = series.map((s) => valueAt(s.pts, x)).filter((v): v is number => v !== null);
    const top = ys.length ? Math.min(...ys.map(Y)) : pad.t;
    tip.at({ clientX: r.left + X(x), clientY: r.top + Math.max(pad.t, top) - 8 }, readout(x));
  };
  const leave = () => {
    setAt(null);
    tip.hide();
  };
  const nearest = (px: number) => {
    let best = 0;
    stops.forEach((s, i) => {
      if (Math.abs(X(s) - px) < Math.abs(X(stops[best]) - px)) best = i;
    });
    return best;
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const cur = at ?? stops.length - 1;
    const to = e.key === 'ArrowRight' ? cur + 1 : e.key === 'ArrowLeft' ? cur - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? stops.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    show(Math.max(0, Math.min(stops.length - 1, to)), e.currentTarget);
  };
  const todayStop = today ? Math.max(0, stops.indexOf(today.x)) : stops.length - 1;

  return (
    <div ref={ref} className="chart sp-chart">
      {w > 0 && h > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={label}
          tabIndex={0}
          onMouseMove={(e) => show(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left), e.currentTarget)}
          onMouseLeave={leave}
          onFocus={(e) => show(todayStop, e.currentTarget)}
          onBlur={leave}
          onKeyDown={keys}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} className={t === yMin ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={Y(t)} dy="0.32em" className="tick" textAnchor="end">
                {yFmt(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t.x} x={X(t.x)} y={pad.t + ih + 17} className="tick" textAnchor="middle">
              {t.label}
            </text>
          ))}
          {gapArea && <path d={gapArea} className="sp-gap" />}
          {bands.map((b) => (
            <path key={b.key} d={area(b.lo, b.hi)} className={b.className ?? 'sp-band'} />
          ))}
          {today && (
            <g>
              <line x1={X(today.x)} x2={X(today.x)} y1={pad.t - 6} y2={pad.t + ih} className="sp-today" />
              <text x={X(today.x)} y={pad.t - 10} className="sp-today-label" textAnchor="middle">
                {today.label}
              </text>
            </g>
          )}
          {series.map((s) => (
            <path
              key={s.key}
              d={d(s.pts)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.thin ? 1.5 : 2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={s.dashed ? '5 5' : undefined}
            />
          ))}
          {labels.map((l, i) => (
            <g key={i}>
              {!l.noDot && <circle cx={X(l.x)} cy={Y(l.y)} r={3.5} className="sp-dot" />}
              {/* Arabic words with a figure read right to left; the anchor is mirrored with them, so the label keeps its side of the point */}
              <text
                x={X(l.x) + (l.dx ?? 0)}
                y={Y(l.y) + (l.dy ?? 0)}
                dy="0.32em"
                className={`sp-label ${l.strong ? 'strong' : ''}`}
                direction={AR ? 'rtl' : undefined}
                textAnchor={AR ? ({ start: 'end', end: 'start', middle: 'middle' } as const)[l.anchor ?? 'start'] : (l.anchor ?? 'start')}
              >
                {l.text}
              </text>
            </g>
          ))}
          {at !== null && (
            <g className="sp-hover">
              <line x1={X(stops[at])} x2={X(stops[at])} y1={pad.t} y2={pad.t + ih} className="an-cross" />
              {series.map((s) => {
                const v = valueAt(s.pts, stops[at]);
                return v === null ? null : <circle key={s.key} cx={X(stops[at])} cy={Y(v)} r={3.5} fill={s.color} className="an-dot" />;
              })}
            </g>
          )}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

export type Bar = {
  key: string;
  label: string;
  /** bars drawn side by side in the group: solid, outlined or forecast; an optional range on top */
  parts: { v: number; kind: 'solid' | 'ref' | 'fc'; base?: number; range?: [number, number] }[];
  /** a short tick across the group for a reference value */
  mark?: number;
  /** a figure over the group */
  note?: string;
  tip: () => ReactNode;
  aria: string;
  onSelect?: () => void;
};

/** Columns on one axis, grouped by period. A part can stand on another (base), carry a range, or be a forecast. */
export function Columns({ bars, yMax, yTicks, yFmt, label, minH = 120 }: { bars: Bar[]; yMax: number; yTicks: number[]; yFmt: (v: number) => string; label: string; minH?: number }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const H = Math.max(minH, h);
  // the axis takes the room its longest figure needs
  const pad = { l: Math.max(30, 12 + 6.4 * Math.max(...yTicks.map((t) => yFmt(t).length))), r: 6, t: 16, b: 22 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, H - pad.t - pad.b);
  const Y = (v: number) => pad.t + ih - (Math.min(v, yMax) / yMax) * ih;
  const slot = iw / bars.length;
  const n = Math.max(...bars.map((b) => b.parts.filter((p) => p.base === undefined).length));
  const bw = Math.min(26, (slot * 0.64) / n);
  return (
    <div ref={ref} className="chart sp-chart sp-cols">
      {w > 0 && h > 0 && (
        <svg width={w} height={H} role="group" aria-label={label}>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={Y(t)} dy="0.32em" className="tick" textAnchor="end">
                {yFmt(t)}
              </text>
            </g>
          ))}
          {bars.map((b, i) => {
            const cx = pad.l + slot * i + slot / 2;
            let k = -1;
            const cols = b.parts.map((p) => {
              if (p.base === undefined) k++;
              return { ...p, at: k };
            });
            const left = cx - (n * bw + (n - 1) * 3) / 2;
            return (
              <g key={b.key} className={`sp-col ${b.onSelect ? 'is-act' : ''}`} {...markProps<SVGGElement>(tip, b.tip, { label: b.aria, role: b.onSelect ? 'button' : 'img', onSelect: b.onSelect })}>
                <rect x={pad.l + slot * i} y={pad.t} width={slot} height={ih} className="sp-col-hit" />
                {cols.map((p, j) => {
                  const x = left + p.at * (bw + 3);
                  const y0 = Y((p.base ?? 0) + p.v);
                  const y1 = Y(p.base ?? 0);
                  return (
                    <g key={j}>
                      <rect x={x} y={y0} width={bw} height={Math.max(0.5, y1 - y0 - (p.base !== undefined ? 1.5 : 0))} rx={2} className={`sp-bar ${p.kind}`} />
                      {p.range && (
                        <g className="sp-whisker">
                          <line x1={x + bw / 2} x2={x + bw / 2} y1={Y(p.range[1])} y2={Y(p.range[0])} />
                          <line x1={x + bw / 2 - 4} x2={x + bw / 2 + 4} y1={Y(p.range[1])} y2={Y(p.range[1])} />
                          <line x1={x + bw / 2 - 4} x2={x + bw / 2 + 4} y1={Y(p.range[0])} y2={Y(p.range[0])} />
                        </g>
                      )}
                    </g>
                  );
                })}
                {b.mark !== undefined && <line x1={cx - slot * 0.36} x2={cx + slot * 0.36} y1={Y(b.mark)} y2={Y(b.mark)} className="sp-mark" />}
                {b.note && (
                  <text x={cx} y={Y(Math.max(...b.parts.map((p) => (p.base ?? 0) + (p.range ? p.range[1] : p.v)), b.mark ?? 0)) - 7} className="sp-label strong" textAnchor="middle">
                    {b.note}
                  </text>
                )}
                <text x={cx} y={pad.t + ih + 16} className="tick" textAnchor="middle">
                  {b.label}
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

export { TipRow };
