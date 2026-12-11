import { useState, type KeyboardEvent } from 'react';
import { useSize } from '../ui';
import { tr } from '../../lib/i18n';
import { TipRow, useChartTip } from './tip';

export type Line = { key: string; label: string; color: string; values: number[]; dashed?: boolean; /** hold each value until the next point */ step?: boolean };

/**
 * A small line chart on one axis, with a crosshair tooltip that the arrow keys can move as well as the pointer.
 * Optional: a marker at one x with its values, a "current" position, a horizontal reference line, values at the
 * line ends, points called out by name, and an action for the x that is chosen.
 */
export function LineChart({
  xs, lines, yMin = 0, yMax, yFmt, xFmt, xTicks, xTickFmt, xTitle, height = 240, mark, base, baseLabel, hline, endLabels, notes, label, fill, onSelect, selectHint,
}: {
  xs: number[]; lines: Line[]; /** where the axis starts; 0 unless the chart says otherwise on its axis */ yMin?: number; yMax: number; yFmt: (v: number) => string; xFmt: (v: number) => string; xTicks: number[]; xTickFmt?: (v: number) => string; xTitle?: string; height?: number;
  mark?: number; base?: number; /** what the dashed baseline is called; "Current" unless given */ baseLabel?: string; hline?: { y: number; label: string; /** label at the start of the line instead of its end */ start?: boolean; /** shorter name written on the chart; the readout keeps the full label */ short?: string }; endLabels?: boolean; notes?: { x: number; y: number; label: string }[]; label: string;
  /** take the height of the box it sits in */
  fill?: boolean;
  /** what choosing an x does, by click, Enter or Space */
  onSelect?: (x: number) => void;
  /** a line at the foot of the tooltip saying what a click does */
  selectHint?: string;
}) {
  const [ref, { w, h: boxH }] = useSize<HTMLDivElement>();
  height = fill ? Math.max(120, boxH) : height;
  const tip = useChartTip();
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

  // the readout sits above the highest line at the chosen x, so it never covers the point it describes
  const show = (i: number, svg: SVGSVGElement) => {
    setHover(i);
    const r = svg.getBoundingClientRect();
    const top = Math.min(...lines.map((l) => y(l.values[i])), hline ? y(hline.y) : Infinity);
    tip.at(
      { clientX: r.left + x(xs[i]), clientY: r.top + Math.max(pad.t, top) - 6 },
      <>
        <b>{xFmt(xs[i])}</b>
        {lines.map((l) => (
          <TipRow key={l.key} color={l.color} dashed={l.dashed} label={l.label} value={yFmt(l.values[i])} />
        ))}
        {hline && <TipRow label={hline.label} value={yFmt(hline.y)} />}
        {onSelect && selectHint && xs[i] !== mark && <span className="tip-act">{selectHint}</span>}
      </>,
    );
  };
  const leave = () => {
    setHover(null);
    tip.hide();
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const cur = hover ?? (mark !== undefined ? Math.max(0, xs.indexOf(mark)) : xs.length - 1);
    if ((e.key === 'Enter' || e.key === ' ') && onSelect) {
      e.preventDefault();
      onSelect(xs[cur]);
      return;
    }
    const big = e.shiftKey ? 5 : 1;
    const to = e.key === 'ArrowRight' ? cur + big : e.key === 'ArrowLeft' ? cur - big : e.key === 'Home' ? 0 : e.key === 'End' ? xs.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    show(Math.max(0, Math.min(xs.length - 1, to)), e.currentTarget);
  };
  return (
    <div ref={ref} className={`chart an-chart ${fill ? 'is-fill' : ''}`} style={fill ? undefined : { height }}>
      {w > 0 && height > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={label}
          tabIndex={0}
          className={onSelect ? 'is-act' : undefined}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            show(Math.max(0, Math.min(xs.length - 1, Math.round(((e.clientX - r.left - pad.l) / iw) * (xs.length - 1)))), e.currentTarget);
          }}
          onMouseLeave={leave}
          onFocus={(e) => show(mark !== undefined ? Math.max(0, xs.indexOf(mark)) : xs.length - 1, e.currentTarget)}
          onBlur={leave}
          onKeyDown={keys}
          onClick={onSelect && hover !== null ? () => onSelect(xs[hover]) : undefined}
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
                {hline.short ?? hline.label} · {yFmt(hline.y)}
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
          {hover !== null && (
            <g className="an-hover">
              <line x1={x(xs[hover])} x2={x(xs[hover])} y1={pad.t} y2={pad.t + ih} className="an-cross" />
              {lines.map((l) => (
                <circle key={l.key} cx={x(xs[hover])} cy={y(l.values[hover])} r={3.5} fill={l.color} className="an-dot" />
              ))}
            </g>
          )}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

/** A chart's key, kept in its panel's head. Lines by default; boxes for bars and areas. */
export function Legend({ items, box }: { items: { label: string; color: string; dashed?: boolean }[]; box?: boolean }) {
  return (
    <span className={`an-legend ${box ? 'box' : ''}`}>
      {items.map((i) => (
        <span key={i.label}>
          <i className={i.dashed ? 'dashed' : ''} style={{ color: i.color }} />
          {i.label}
        </span>
      ))}
    </span>
  );
}

/**
 * A chart's key as its own row straight under the panel title, the one place every Analytics panel keeps it:
 * an optional lead word, the swatches, and an optional note at the far end. The panel's top corner is left
 * to its controls and method tag.
 */
export function ChartKey({ items, box, lead, note }: { items: { label: string; color: string; dashed?: boolean }[]; box?: boolean; lead?: string; note?: string }) {
  return (
    <div className="an-key">
      {lead && <span className="an-key-k">{lead}</span>}
      <Legend items={items} box={box} />
      {note && <span className="an-key-note">{note}</span>}
    </div>
  );
}
