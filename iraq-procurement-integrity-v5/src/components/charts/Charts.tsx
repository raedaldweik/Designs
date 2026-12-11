import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { sevOf } from '../../lib/format';
import { useSize } from '../ui';
import { tr } from '../../lib/i18n';
import { markProps, TipRow, useChartTip } from './tip';

/**
 * The risk score as a dial. The numeral is the point; the ring is the band. It reads out on hover and on focus:
 * the score, its band, and any lines the caller adds (for example the number of indicators).
 */
export function ScoreRing({ score, size = 92, label = tr('Risk score'), info, infoText }: {
  score: number;
  size?: number;
  label?: string;
  /** more rows for the readout */
  info?: ReactNode;
  /** the same in words, appended to the accessible name */
  infoText?: string;
}) {
  const tip = useChartTip();
  const sev = sevOf(score);
  const band = { critical: tr('Critical'), high: tr('High'), medium: tr('Medium'), low: tr('Low') }[sev];
  const colour = { critical: 'var(--sev-critical)', high: 'var(--sev-high)', medium: 'var(--sev-medium)', low: 'var(--n-3)' }[sev];
  // a small ring has a thinner stroke, and room inside for the numeral only: "of 100" is in the readout and the name
  const sw = size < 72 ? 4 : 5;
  const r = size / 2 - sw - 1;
  const c = 2 * Math.PI * r;
  const span = 0.76; // leave a gap at the bottom
  const roomy = size >= 72;
  const name = [`${label}: ${score} ${tr('of 100')}`, band, infoText].filter(Boolean).join(' · ');
  return (
    <div
      className={`score-ring ${sev}`}
      style={{ width: size, height: size }}
      {...markProps<HTMLDivElement>(
        tip,
        () => (
          <>
            <b>{label}</b>
            <TipRow label={tr('Score')} value={`${score} ${tr('of 100')}`} />
            <TipRow color={colour} label={tr('Band')} value={band} />
            {info}
          </>
        ),
        { label: name, role: 'img', place: 'beside' },
      )}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <g transform={`rotate(${90 + (1 - span) * 180} ${size / 2} ${size / 2})`} fill="none" strokeLinecap="round" strokeWidth={sw}>
          <circle cx={size / 2} cy={size / 2} r={r} className="track" strokeDasharray={`${c * span} ${c}`} />
          <circle cx={size / 2} cy={size / 2} r={r} className="arc" strokeDasharray={`${c * span * (score / 100)} ${c}`} />
        </g>
      </svg>
      <div className="score-ring-in" aria-hidden="true">
        <b className="num" style={{ fontSize: Math.round(size * (roomy ? 0.34 : 0.4)) }}>
          {score}
        </b>
        {roomy && <span style={{ fontSize: Math.max(12, Math.round(size * 0.1)), marginTop: Math.round(size * 0.03) }}>{tr('of 100')}</span>}
      </div>
      {tip.el}
    </div>
  );
}

/** Ranked horizontal bars with direct labels. Each row reads out on hover or focus, and can be chosen. */
export function BarList({
  rows, max, fmt = (v) => String(v), color = 'var(--text-2)', onSelect, tip: tipOf,
}: {
  rows: { key: string; label: ReactNode; value: number; note?: ReactNode; color?: string }[];
  max?: number;
  fmt?: (v: number) => ReactNode;
  color?: string;
  onSelect?: (key: string) => void;
  /** extra lines for a row's tooltip */
  tip?: (key: string) => ReactNode;
}) {
  const tip = useChartTip();
  const m = max ?? Math.max(...rows.map((r) => r.value));
  return (
    <ul className="barlist">
      {rows.map((r) => (
        <li
          key={r.key}
          {...markProps<HTMLLIElement>(
            tip,
            () => (
              <>
                <b>{r.label}</b>
                <TipRow color={r.color ?? color} label={tr('Value')} value={fmt(r.value)} />
                {tipOf?.(r.key)}
              </>
            ),
            { onSelect: onSelect && (() => onSelect(r.key)) },
          )}
        >
          <span className="bl-label">{r.label}</span>
          <span className="bl-track">
            <i style={{ width: `${(r.value / m) * 100}%`, background: r.color ?? color }} />
          </span>
          <b className="num">{fmt(r.value)}</b>
          {r.note !== undefined && <span className="bl-note">{r.note}</span>}
        </li>
      ))}
      {tip.el}
    </ul>
  );
}

/**
 * A small line of values. Given labels it becomes readable: the point under the pointer, or the one reached
 * with the arrow keys, is marked and read out with its period. Without labels it is a quiet picture.
 */
export function Spark({
  values, w = 84, h = 24, color = 'var(--text-2)', labels, fmt = (v) => String(v), title, extra, onSelect,
}: {
  values: number[]; w?: number; h?: number; color?: string;
  /** the period of each value; makes the line readable point by point */
  labels?: string[];
  fmt?: (v: number) => string;
  /** what the line measures, at the head of its tooltip */
  title?: ReactNode;
  /** a closing line for the tooltip, such as the change over the period */
  extra?: ReactNode;
  onSelect?: () => void;
}) {
  const tip = useChartTip();
  const [at, setAt] = useState<number | null>(null);
  const n = values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => 2 + (i / (n - 1)) * (w - 4);
  const y = (v: number) => h - 3 - ((v - min) / Math.max(1, max - min)) * (h - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const line = (
    <>
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(n - 1)} cy={y(values[n - 1])} r={2.4} fill={color} />
    </>
  );
  if (!labels)
    return (
      <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
        {line}
      </svg>
    );
  const show = (i: number, svg: SVGSVGElement) => {
    setAt(i);
    const r = svg.getBoundingClientRect();
    tip.at(
      { clientX: r.left + (x(i) / w) * r.width, clientY: r.top + (y(values[i]) / h) * r.height - 4 },
      <>
        {title && <b>{title}</b>}
        <TipRow color={color} label={labels[i]} value={fmt(values[i])} on />
        {extra}
      </>,
    );
  };
  const step = (e: KeyboardEvent<SVGSVGElement>) => {
    const k = e.key;
    if ((k === 'Enter' || k === ' ') && onSelect) {
      e.preventDefault();
      e.stopPropagation();
      onSelect();
      return;
    }
    if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
    e.preventDefault();
    e.stopPropagation();
    const cur = at ?? n - 1;
    const next = k === 'Home' ? 0 : k === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, cur + (k === 'ArrowRight' ? 1 : -1)));
    show(next, e.currentTarget);
  };
  return (
    <svg
      className={`spark is-live ${onSelect ? 'is-act' : ''}`}
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      tabIndex={0}
      aria-label={`${typeof title === 'string' ? `${title}: ` : ''}${labels[0]} ${fmt(values[0])}, ${labels[n - 1]} ${fmt(values[n - 1])}`}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const i = Math.round(((((e.clientX - r.left) / r.width) * w - 2) / (w - 4)) * (n - 1));
        show(Math.max(0, Math.min(n - 1, i)), e.currentTarget);
      }}
      onMouseLeave={() => {
        setAt(null);
        tip.hide();
      }}
      onFocus={(e) => show(n - 1, e.currentTarget)}
      onBlur={() => {
        setAt(null);
        tip.hide();
      }}
      onKeyDown={step}
      onClick={onSelect}
    >
      <rect width={w} height={h} fill="transparent" />
      {line}
      {at !== null && (
        <>
          <line x1={x(at)} x2={x(at)} y1={1} y2={h - 1} className="spark-cross" />
          <circle cx={x(at)} cy={y(values[at])} r={3.2} fill={color} className="spark-on" />
        </>
      )}
      {tip.el}
    </svg>
  );
}

/**
 * A 100% bar split into parts, with the legend carried by the caller. Given labels, each part reads out on
 * hover, and the whole bar on focus, with every share listed.
 */
export function MixBar({
  parts, colors, labels, title, onSelect, className = '',
}: { parts: number[]; colors: string[]; labels?: string[]; title?: ReactNode; onSelect?: () => void; className?: string }) {
  const tip = useChartTip();
  const [on, setOn] = useState<number | null>(null);
  const bars = (
    <span className={`mixbar ${className}`}>
      {parts.map((p, i) => (
        <i key={i} data-i={i} className={on === i ? 'on' : ''} style={{ flexGrow: p, background: colors[i] }} />
      ))}
    </span>
  );
  if (!labels) return bars;
  const node = (hit: number | null) => (
    <>
      {title && <b>{title}</b>}
      {parts.map((p, i) => (
        <TipRow key={i} color={colors[i]} label={labels[i]} value={`${p}%`} on={i === hit} />
      ))}
    </>
  );
  return (
    <span
      className={`mix-hit ${onSelect ? 'is-act' : ''}`}
      tabIndex={0}
      role="img"
      aria-label={`${typeof title === 'string' ? `${title}: ` : ''}${parts.map((p, i) => `${labels[i]} ${p}%`).join(', ')}`}
      onMouseMove={(e) => {
        // the part under the pointer, from its position along the bar: the bar runs with the page direction
        const bar = e.currentTarget.firstElementChild as HTMLElement;
        const r = bar.getBoundingClientRect();
        const rtl = getComputedStyle(bar).direction === 'rtl';
        const f = Math.max(0, Math.min(0.999, (rtl ? r.right - e.clientX : e.clientX - r.left) / r.width));
        const total = parts.reduce((a, b) => a + b, 0);
        let acc = 0;
        const hit = parts.findIndex((p) => (acc += p) / total > f);
        setOn(hit);
        tip.over(bar, node(hit));
      }}
      onMouseLeave={() => {
        setOn(null);
        tip.hide();
      }}
      onFocus={(e) => tip.over(e.currentTarget.firstElementChild!, node(null))}
      onBlur={tip.hide}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (!onSelect || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect();
      }}
    >
      {bars}
      {tip.el}
    </span>
  );
}

/**
 * Stacked columns with a quiet grid and direct totals. Each column reads out beside itself, every series with
 * its swatch and the part under the pointer marked; the arrow keys move between columns. One column can be
 * drawn as partial, for a period still running.
 */
export function StackedColumns({
  labels, series, data, colors, unit = '', height = 230, fill, period = (i) => `${labels[i]} 2026`, partial, onSelect, label = tr('Stacked columns by month'),
}: {
  labels: string[]; series: readonly string[]; data: number[][]; colors: string[]; unit?: string; height?: number;
  /** take the height of the box it sits in */
  fill?: boolean;
  /** the period a column stands for, at the head of its tooltip */
  period?: (i: number) => string;
  /** a column still running, drawn lighter and labelled */
  partial?: { at: number; label: string };
  onSelect?: (i: number) => void;
  label?: string;
}) {
  const [ref, { w, h: hh }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const cols = useRef<(SVGGElement | null)[]>([]);
  const [on, setOn] = useState<{ i: number; j: number | null } | null>(null);
  const height_ = fill ? Math.max(140, hh) : height;
  const pad = { l: 34, r: 8, t: 20, b: partial ? 38 : 24 };
  const totals = data.map((r) => r.reduce((a, b) => a + b, 0));
  const top = Math.ceil(Math.max(...totals) / 100) * 100;
  const ih = height_ - pad.t - pad.b;
  const iw = Math.max(10, w - pad.l - pad.r);
  const band = iw / labels.length;
  const bw = Math.min(26, band * 0.44);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const ticks = [0, top / 2, top];
  const node = (i: number, j: number | null) => (
    <>
      <b>
        {period(i)}
        {partial?.at === i && ` · ${partial.label}`}
      </b>
      {series.map((s, k) => (
        <TipRow key={s} color={colors[k]} label={s} value={`${data[i][k]} ${unit}`} on={k === j} />
      ))}
      <TipRow label={tr('Total')} value={`${totals[i]} ${unit}`} />
    </>
  );
  const show = (i: number, j: number | null) => {
    setOn({ i, j });
    const bar = cols.current[i]?.querySelector('.col-bar');
    if (bar) tip.beside(bar, node(i, j));
  };
  const leave = () => {
    setOn(null);
    tip.hide();
  };
  return (
    <div ref={ref} className={`chart sc-chart ${fill ? 'is-fill' : ''}`} style={fill ? undefined : { height }}>
      {w > 0 && height_ > 0 && (
        <svg width={w} height={height_} role="group" aria-label={label}>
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
            const part = partial?.at === i;
            return (
              <g
                key={i}
                ref={(el) => {
                  cols.current[i] = el;
                }}
                className={`col ${on?.i === i ? 'on' : ''} ${part ? 'part' : ''} ${onSelect ? 'is-act' : ''}`}
                tabIndex={0}
                role={onSelect ? 'button' : 'img'}
                aria-label={`${period(i)}${part ? ` · ${partial!.label}` : ''}: ${series.map((s, k) => `${s} ${row[k]}`).join(', ')}; ${tr('Total')} ${totals[i]} ${unit}`}
                onMouseMove={(e) => {
                  const j = (e.target as Element).getAttribute('data-j');
                  if (on?.i !== i || on?.j !== (j === null ? null : Number(j))) show(i, j === null ? null : Number(j));
                }}
                onMouseLeave={leave}
                onFocus={() => show(i, null)}
                onBlur={leave}
                onClick={onSelect && (() => onSelect(i))}
                onKeyDown={(e) => {
                  if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelect(i);
                  }
                  const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : null;
                  if (to === null) return;
                  e.preventDefault();
                  cols.current[Math.max(0, Math.min(data.length - 1, to))]?.focus();
                }}
              >
                <rect className="col-hit" x={pad.l + band * i + 1} y={pad.t - 6} width={band - 2} height={ih + 6} rx={4} />
                <rect className="col-bar" x={x} y={y(totals[i])} width={bw} height={Math.max(1, y(0) - y(totals[i]))} fill="transparent" />
                {row.map((v, j) => {
                  const y1 = y(acc + v);
                  const h = y(acc) - y1;
                  acc += v;
                  return <rect key={j} data-j={j} className={on?.i === i && on.j === j ? 'seg on' : 'seg'} x={x} y={y1 + 1} width={bw} height={Math.max(0, h - 2)} rx={2} fill={colors[j]} />;
                })}
                {part && <rect className="col-part" x={x - 2.5} y={y(totals[i]) - 2.5} width={bw + 5} height={y(0) - y(totals[i]) + 2.5} rx={3} />}
                <text x={x + bw / 2} y={y(totals[i]) - 7} className="val" textAnchor="middle">
                  {totals[i]}
                </text>
                <text x={x + bw / 2} y={pad.t + ih + 16} className="tick" textAnchor="middle">
                  {labels[i]}
                </text>
                {part && (
                  <text x={x + bw / 2} y={pad.t + ih + 31} className="tick col-part-label" textAnchor="middle">
                    {partial!.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {tip.el}
    </div>
  );
}
