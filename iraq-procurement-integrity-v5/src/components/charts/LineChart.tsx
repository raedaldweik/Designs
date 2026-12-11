import { useState } from 'react';
import { useSize, useTip } from '../ui';
import { tr } from '../../lib/i18n';

export type Line = { key: string; label: string; color: string; values: number[]; dashed?: boolean; /** hold each value until the next point */ step?: boolean };

/**
 * A small line chart on one axis, with a crosshair tooltip. Optional: a marker at one x with its values,
 * a "current" position, a horizontal reference line, values at the line ends, and points called out by name.
 */
export function LineChart({
  xs, lines, yMin = 0, yMax, yFmt, xFmt, xTicks, xTickFmt, xTitle, height = 240, mark, base, baseLabel, hline, endLabels, notes, label,
}: {
  xs: number[]; lines: Line[]; /** where the axis starts; 0 unless the chart says otherwise on its axis */ yMin?: number; yMax: number; yFmt: (v: number) => string; xFmt: (v: number) => string; xTicks: number[]; xTickFmt?: (v: number) => string; xTitle?: string; height?: number;
  mark?: number; base?: number; /** what the dashed baseline is called; "Current" unless given */ baseLabel?: string; hline?: { y: number; label: string; /** label at the start of the line instead of its end */ start?: boolean }; endLabels?: boolean; notes?: { x: number; y: number; label: string }[]; label: string;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 40, r: endLabels ? 48 : 14, t: 18, b: xTitle ? 44 : 28 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const x0 = xs[0];
  const x1 = xs[xs.length - 1];
  const x = (v: number) => pad.l + ((v - x0) / (x1 - x0)) * iw;
  const y = (v: number) => pad.t + ih - ((Math.min(Math.max(v, yMin), yMax) - yMin) / (yMax - yMin)) * ih;
  const at = (l: Line, xv: number) => l.values[Math.max(0, Math.min(xs.length - 1, xs.indexOf(xv)))];
  const d = (l: Line) =>
    l.values
      .map((v, i) => {
        const px = x(xs[i]).toFixed(1);
        const py = y(v).toFixed(1);
        if (!i) return `M${px} ${py}`;
        return l.step ? `H${px}V${py}` : `L${px} ${py}`;
      })
      .join('');
  const ticks = [yMin, (yMin + yMax) / 2, yMax];
  // values at the line ends, moved apart where two lines end close together
  const ends = lines.map((l) => ({ key: l.key, dot: y(l.values[l.values.length - 1]), at: y(l.values[l.values.length - 1]) })).sort((a, b) => a.at - b.at);
  for (let i = 1; i < ends.length; i++) if (ends[i].at - ends[i - 1].at < 15) ends[i].at = ends[i - 1].at + 15;
  const over = ends.length ? ends[ends.length - 1].at - (pad.t + ih) : 0;
  if (over > 0) for (let i = ends.length - 1; i >= 0; i--) ends[i].at = Math.min(ends[i].at, pad.t + ih - (ends.length - 1 - i) * 15);
  const endAt = (key: string) => ends.find((e) => e.key === key)!.at;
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
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className={t === yMin ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" className="tick" textAnchor="end">
                {yFmt(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={pad.t + ih + 17} className="tick" textAnchor="middle">
              {xTickFmt ? xTickFmt(t) : t}
            </text>
          ))}
          {xTitle && (
            <text x={pad.l + iw / 2} y={height - 4} className="an-axis-title" textAnchor="middle">
              {xTitle}
            </text>
          )}
          {hline && (
            <g>
              <line x1={pad.l} x2={w - pad.r} y1={y(hline.y)} y2={y(hline.y)} className="an-ref" />
              <text x={hline.start ? pad.l + 4 : w - pad.r} y={y(hline.y) - 6} className="an-ref-label" textAnchor={hline.start ? 'start' : 'end'}>
                {hline.label} · {yFmt(hline.y)}
              </text>
            </g>
          )}
          {base !== undefined && base !== mark && (
            <g>
              <line x1={x(base)} x2={x(base)} y1={pad.t} y2={pad.t + ih} className="an-base" />
              <text x={x(base)} y={pad.t - 4} className="an-base-label" textAnchor="middle">
                {baseLabel ?? tr('Current')}
              </text>
            </g>
          )}
          {lines.map((l) => (
            <path key={l.key} d={d(l)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={l.dashed ? '5 5' : undefined} />
          ))}
          {notes?.map((n) => (
            <g key={n.label}>
              <circle cx={x(n.x)} cy={y(n.y)} r={4} className="an-note-dot" />
              <text x={x(n.x) + (n.x === xs[xs.length - 1] ? -8 : 7)} y={y(n.y) + 17} className="an-note" textAnchor={n.x === xs[xs.length - 1] ? 'end' : 'start'}>
                {n.label}
              </text>
            </g>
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
                  <text x={x(x1) + 9} y={endAt(l.key)} dy="0.32em" className="val">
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

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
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
