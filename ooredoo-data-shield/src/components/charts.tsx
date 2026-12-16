'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChartNoAxesColumn, Table2 } from 'lucide-react';
import { cx, num, pct } from '@/lib/format';
import type { ChartSpec, ValueFormat } from '@/lib/types';

/* Charts drawn here, without a library: horizontal bars, columns and lines.
   One hue for one series. Values and labels are always in text ink; colour is only ever the mark.
   Every chart has a hover read-out and can be turned into its table. */

export const SERIES = ['#257de0', '#f47230', '#00b894'];

type Datum = Record<string, string | number | null>;

export function fmtValue(v: unknown, f: ValueFormat = 'auto'): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v !== 'number') return String(v);
  switch (f) {
    case 'pct':
      return pct(v);
    case 'risk':
      return `${Math.round(v * 100)}%`;
    case 'qar':
      return `QAR ${num(Math.round(v))}`;
    case 'int':
      return num(Math.round(v));
    case 'num1':
      return v.toFixed(1);
    case 'num2':
      return v.toFixed(2);
    case 'num3':
      return v.toFixed(3);
    case 'months':
      return `${num(Math.round(v))} mo`;
    default:
      return Number.isInteger(v) ? num(v) : Math.abs(v) >= 100 ? num(Math.round(v)) : v.toFixed(1);
  }
}

const trim = (n: number) => String(Math.round(n * 10) / 10);

function tick(v: number, f: ValueFormat): string {
  if (f === 'pct' || f === 'risk') return `${trim(v * 100)}%`;
  if (Math.abs(v) >= 1_000_000) return `${trim(v / 1_000_000)}M`;
  if (Math.abs(v) >= 1_000) return `${trim(v / 1_000)}K`;
  return trim(v);
}

function niceStep(span: number, target: number): number {
  if (!(span > 0)) return 1;
  const raw = span / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

/** A scale that ends on a round number. Bars start at zero; a line may sit in its own band. */
function scale(lo: number, hi: number, target = 4): { min: number; max: number; ticks: number[] } {
  if (!(hi > lo)) hi = lo + 1;
  const step = niceStep(hi - lo, target);
  const min = Math.floor(lo / step + 1e-9) * step;
  const max = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { min, max, ticks };
}

const val = (d: Datum, key: string): number | null => {
  const v = d[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/* what else a row usually carries: shown in the read-out when it is there */
const EXTRA: Record<string, [string, ValueFormat]> = {
  customers: ['Subscribers', 'int'],
  subscribers: ['Subscribers', 'int'],
  active: ['Still active', 'int'],
  churn_rate: ['Churn rate', 'pct'],
  avg_risk: ['Average risk', 'pct'],
  high_risk: ['High risk', 'int'],
  expected_loss: ['Expected monthly loss', 'qar'],
  monthly_spend: ['Monthly spend', 'qar'],
  avg_spend: ['Average spend', 'qar'],
  lift: ['Lift', 'num2'],
  captured: ['Churners found so far', 'pct'],
};

function readout(spec: ChartSpec, d: Datum): [string, string][] {
  const rows: [string, string][] = spec.y.map((s) => [s.label, fmtValue(d[s.key], s.format)]);
  const used = new Set(spec.y.map((s) => s.key));
  for (const [key, [label, f]] of Object.entries(EXTRA)) {
    if (rows.length >= 4) break;
    if (used.has(key) || typeof d[key] !== 'number') continue;
    if (rows.some((r) => r[0] === label)) continue;
    rows.push([label, fmtValue(d[key], f)]);
  }
  return rows;
}

/* ───────────────────────────── the read-out ───────────────────────────── */

interface TipState {
  x: number;
  y: number;
  title: string;
  rows: [string, string][];
  swatch?: string[];
}

function Tip({ tip }: { tip: TipState | null }) {
  if (!tip || typeof document === 'undefined') return null;
  const x = Math.min(Math.max(tip.x, 120), window.innerWidth - 120);
  return createPortal(
    <div className="viz-tip" style={{ left: x, top: tip.y }} role="status">
      <b>{tip.title}</b>
      {tip.rows.map(([k, v], i) => (
        <div key={k} className="viz-tip-r">
          <span>
            {tip.swatch?.[i] && <i style={{ background: tip.swatch[i] }} />}
            {k}
          </span>
          <em>{v}</em>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/* ───────────────────────────── horizontal bars ───────────────────────────── */

function HBars({
  spec,
  setTip,
  onPick,
  picked,
}: {
  spec: ChartSpec;
  setTip: (t: TipState | null) => void;
  onPick?: (d: Datum) => void;
  picked?: string | null;
}) {
  const s = spec.y[0];
  const ref = spec.reference;
  const top = Math.max(...spec.data.map((d) => val(d, s.key) ?? 0), ref?.value ?? 0) || 1;
  const labels = spec.data.map((d) => String(d[spec.x] ?? ''));
  const lab = Math.min(Math.max(...labels.map((l) => l.length), 4), 30);
  const wide = Math.max(...spec.data.map((d) => fmtValue(d[s.key], s.format).length), 2);
  const at = ref ? (ref.value / top) * 100 : 0;

  return (
    <div className="viz-hb" style={{ ['--lab' as string]: `${lab}ch`, ['--val' as string]: `${wide}ch` }}>
      {ref && (
        <div className="viz-hb-row ref" aria-hidden>
          <span />
          <span className="t">
            <em style={{ left: `${at}%` }} className={cx(at > 72 && 'end')}>
              {ref.label}
            </em>
          </span>
          <span />
        </div>
      )}
      {spec.data.map((d, i) => {
        const v = val(d, s.key);
        const label = labels[i];
        const show = (e: React.MouseEvent) => setTip({ x: e.clientX, y: e.clientY, title: label, rows: readout(spec, d) });
        return (
          <div
            key={`${label}-${i}`}
            className={cx('viz-hb-row', onPick && 'pick', picked === label && 'on')}
            onMouseMove={show}
            onMouseLeave={() => setTip(null)}
            onClick={onPick ? () => onPick(d) : undefined}
            onKeyDown={onPick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(d)) : undefined}
            role={onPick ? 'button' : undefined}
            tabIndex={onPick ? 0 : undefined}
            aria-pressed={onPick ? picked === label : undefined}
          >
            <span className="l" title={label}>
              {label}
            </span>
            <span className="t">
              {ref && <i className="r" style={{ left: `${at}%` }} />}
              <i className="b" style={{ width: `${v === null ? 0 : Math.max((v / top) * 100, 0.6)}%` }} />
            </span>
            <span className="v tnum">{fmtValue(v, s.format)}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────────────────────── columns ───────────────────────────── */

function Columns({ spec, setTip, height }: { spec: ChartSpec; setTip: (t: TipState | null) => void; height: number }) {
  const s = spec.y[0];
  const ref = spec.reference;
  const values = spec.data.map((d) => val(d, s.key) ?? 0);
  const { max, ticks } = scale(0, Math.max(...values, ref?.value ?? 0), 4);
  const peak = values.indexOf(Math.max(...values));
  const n = spec.data.length;
  const every = n > 14 ? 2 : 1;

  return (
    <div className="viz-vb" style={{ height }}>
      <div className="viz-y" aria-hidden style={{ width: `calc(${Math.max(...ticks.map((t) => tick(t, s.format).length))}ch + 2px)` }}>
        {ticks.map((t) => (
          <span key={t} style={{ bottom: `${(t / max) * 100}%` }}>
            {tick(t, s.format)}
          </span>
        ))}
      </div>
      <div className="viz-plot">
        {ticks.map((t) => (
          <i key={t} className={cx('g', t === 0 && 'z')} style={{ bottom: `${(t / max) * 100}%` }} />
        ))}
        {ref && (
          <div className={cx('viz-ref', values[values.length - 1] > ref.value && 'left')} style={{ bottom: `${(ref.value / max) * 100}%` }}>
            <span>{ref.label}</span>
          </div>
        )}
        <div className="viz-cols">
          {spec.data.map((d, i) => {
            const label = String(d[spec.x] ?? '');
            return (
              <div
                key={`${label}-${i}`}
                className="c"
                onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, title: label, rows: readout(spec, d) })}
                onMouseLeave={() => setTip(null)}
              >
                <i style={{ height: `${Math.max((values[i] / max) * 100, 0.5)}%` }}>{i === peak && <b className="tnum">{fmtValue(values[i], s.format)}</b>}</i>
              </div>
            );
          })}
        </div>
      </div>
      <span />
      <div className="viz-x" aria-hidden>
        {spec.data.map((d, i) => (
          <span key={i}>{i % every === 0 ? String(d[spec.x] ?? '') : ''}</span>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────────── lines ───────────────────────────── */

function Lines({ spec, setTip, height }: { spec: ChartSpec; setTip: (t: TipState | null) => void; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hot, setHot] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setW(Math.round(el.clientWidth));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series = spec.y.slice(0, 3);
  const n = spec.data.length;
  const all = series.flatMap((s) => spec.data.map((d) => val(d, s.key))).filter((v): v is number => v !== null);
  const lo = all.length ? Math.min(...all) : 0;
  const hi = all.length ? Math.max(...all) : 1;
  // a line shows change: when the values live in a narrow band well above zero, the axis follows the band
  const fromZero = lo <= 0 || (hi - lo) / hi > 0.45;
  const { min, max, ticks } = scale(fromZero ? 0 : lo - (hi - lo) * 0.25, hi, 4);
  const single = series.length === 1;
  const m = { l: 44, r: single ? 60 : 14, t: 14, b: 26 };
  const pw = Math.max(w - m.l - m.r, 10);
  const ph = height - m.t - m.b;
  const X = (i: number) => m.l + (n <= 1 ? pw / 2 : (i * pw) / (n - 1));
  const Y = (v: number) => m.t + ph - ((v - min) / (max - min)) * ph;
  const step = Math.max(1, Math.ceil((n * 62) / pw));
  const dots = n <= 14;

  return (
    <div className="viz-ln" ref={box} style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={spec.title}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="g" x1={m.l} x2={m.l + pw} y1={Y(t)} y2={Y(t)} />
              <text className="ax" x={m.l - 10} y={Y(t)} dy="0.32em" textAnchor="end">
                {tick(t, series[0].format)}
              </text>
            </g>
          ))}
          {spec.data.map((d, i) =>
            i % step === 0 || i === n - 1 ? (
              <text key={i} className="ax" x={X(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 && n > 2 ? 'end' : 'middle'}>
                {i % step === 0 || n - 1 - i >= step ? String(d[spec.x] ?? '') : ''}
              </text>
            ) : null,
          )}
          {hot !== null && <line className="x" x1={X(hot)} x2={X(hot)} y1={m.t} y2={m.t + ph} />}
          {series.map((s, k) => {
            const pts = spec.data.map((d, i) => ({ i, v: val(d, s.key) })).filter((p): p is { i: number; v: number } => p.v !== null);
            const path = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
            const last = pts[pts.length - 1];
            return (
              <g key={s.key}>
                <path d={path} fill="none" stroke={SERIES[k]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {pts.map((p) =>
                  dots || hot === p.i ? (
                    <circle key={p.i} className="pt" cx={X(p.i)} cy={Y(p.v)} r={hot === p.i ? 5.5 : 4} fill={SERIES[k]} />
                  ) : null,
                )}
                {single && last && (
                  <text className="end tnum" x={X(last.i) + 11} y={Y(last.v)} dy="0.34em">
                    {fmtValue(last.v, s.format)}
                  </text>
                )}
              </g>
            );
          })}
          {spec.data.map((d, i) => {
            const half = n <= 1 ? pw / 2 : pw / (n - 1) / 2;
            return (
              <rect
                key={i}
                x={X(i) - half}
                y={0}
                width={half * 2}
                height={height}
                fill="transparent"
                onMouseMove={(e) => {
                  setHot(i);
                  const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  const firstV = val(d, series[0].key);
                  setTip({
                    x: r.left + X(i),
                    y: r.top + (firstV === null ? m.t : Y(firstV)) - 6,
                    title: String(d[spec.x] ?? ''),
                    rows: series.map((s) => [s.label, fmtValue(d[s.key], s.format)] as [string, string]),
                    swatch: single ? undefined : series.map((_, k) => SERIES[k]),
                  });
                }}
                onMouseLeave={() => {
                  setHot(null);
                  setTip(null);
                }}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}

/* ───────────────────────────── the same numbers as a table ───────────────────────────── */

function AsTable({ spec }: { spec: ChartSpec }) {
  const first = spec.data[0] ?? {};
  const extra = Object.entries(EXTRA).filter(([k, [label]]) => typeof first[k] === 'number' && !spec.y.some((s) => s.key === k || s.label === label));
  const seen = new Set<string>();
  const cols = [...spec.y.map((s) => [s.key, s.label, s.format] as const), ...extra.map(([k, [label, f]]) => [k, label, f] as const)].filter(
    ([, label]) => !seen.has(label) && seen.add(label),
  );
  return (
    <div className="viz-tbl">
      <table>
        <thead>
          <tr>
            <th />
            {cols.map(([k, label]) => (
              <th key={k} className="num">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spec.data.map((d, i) => (
            <tr key={i}>
              <td>{String(d[spec.x] ?? '')}</td>
              {cols.map(([k, , f]) => (
                <td key={k} className="num tnum">
                  {fmtValue(d[k], f)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ───────────────────────────── a chart ───────────────────────────── */

export function Chart({
  spec,
  height = 220,
  onPick,
  picked,
  flat,
}: {
  spec: ChartSpec;
  height?: number;
  /** horizontal bars only: rows can be chosen */
  onPick?: (d: Datum) => void;
  picked?: string | null;
  /** no panel of its own: the chart sits on the panel it is given */
  flat?: boolean;
}) {
  const [tip, setTip] = useState<TipState | null>(null);
  const [table, setTable] = useState(false);
  const multi = spec.form === 'line' && spec.y.length > 1;
  if (!spec.data.length || !spec.y.length) return null;

  return (
    <figure className={cx('viz', flat && 'flat')}>
      <figcaption>
        <div>
          <b>{spec.title}</b>
          {spec.subtitle && <span>{spec.subtitle}</span>}
        </div>
        <button
          type="button"
          className="viz-swap"
          onClick={() => setTable((t) => !t)}
          aria-pressed={table}
          aria-label={table ? 'Show the chart' : 'Show the numbers as a table'}
          title={table ? 'Chart' : 'Table'}
        >
          {table ? <ChartNoAxesColumn size={14} /> : <Table2 size={14} />}
        </button>
      </figcaption>
      {multi && !table && (
        <ul className="viz-legend">
          {spec.y.slice(0, 3).map((s, k) => (
            <li key={s.key}>
              <i style={{ background: SERIES[k] }} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      {table ? (
        <AsTable spec={spec} />
      ) : spec.form === 'hbar' ? (
        <HBars spec={spec} setTip={setTip} onPick={onPick} picked={picked} />
      ) : spec.form === 'line' ? (
        <Lines spec={spec} setTip={setTip} height={height} />
      ) : (
        <Columns spec={spec} setTip={setTip} height={height} />
      )}
      {spec.note && <p className="viz-note">{spec.note}</p>}
      <Tip tip={table ? null : tip} />
    </figure>
  );
}

/** Build a chart from rows already on the page. */
export function chartOf(
  form: ChartSpec['form'],
  title: string,
  data: Datum[],
  y: { key: string; label: string; format: ValueFormat },
  more: Partial<Pick<ChartSpec, 'subtitle' | 'reference' | 'note' | 'x'>> = {},
): ChartSpec {
  return { type: 'chart', form, title, subtitle: more.subtitle ?? null, x: more.x ?? 'label', y: [y], data, reference: more.reference ?? null, note: more.note ?? null };
}
