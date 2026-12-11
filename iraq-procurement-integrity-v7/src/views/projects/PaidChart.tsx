import { useId, type ReactNode } from 'react';
import { useSize } from '../../components/ui';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { SCENE_DATES, type Track } from '../../data/projects';
import type { Project } from '../../data/spend';
import { fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';

/** the four series, each with one colour that means nothing else on the page; status colours are never used here */
export const SERIES = [
  { key: 'paid', label: tr('Paid'), color: 'var(--gold)' },
  { key: 'certified', label: tr('Certified'), color: 'var(--n-3)' },
  { key: 'built', label: tr('Seen built'), color: 'var(--text)' },
  { key: 'elapsed', label: tr('Time elapsed'), color: 'var(--n-1)', dashed: true },
] as const;
export type SeriesKey = (typeof SERIES)[number]['key'];

/** a dated event between the scenes, such as a completion certificate: where it falls, and what it reads out */
export type ChartEvent = { at: number; label: string; name: string; node: () => ReactNode; onSelect: () => void; on: boolean };

/**
 * Paid, certified and seen built at each scene date, with the contract time elapsed: one axis, 0 to 100% of the
 * contract by value. The space between paid and built is shaded where payments run ahead. Each date is a mark: it
 * reads out on hover and focus, and choosing it shows that scene. When two scenes are compared, the span between them
 * is shaded; a certificate between scenes is marked where it falls.
 */
export function PaidChart({
  p,
  t,
  month,
  before,
  event,
  gapLabel,
  onMonth,
}: {
  p: Project;
  t: Track;
  month: number;
  before: number | null;
  event?: ChartEvent;
  /** the payment–progress gap, written inside the shaded space where it is wide enough */
  gapLabel?: string;
  onMonth: (i: number) => void;
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const uid = useId().replace(/:/g, '');
  const n = SCENE_DATES.length;
  const pad = { l: 44, r: 58, t: 12, b: 24 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, h - pad.t - pad.b);
  const x = (i: number) => pad.l + (i / (n - 1)) * iw;
  const y = (v: number) => pad.t + ih - v * ih;
  const vals: Record<SeriesKey, number[]> = { paid: t.paid, certified: t.certified, built: t.built, elapsed: t.elapsed };
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  // the gap: between paid and built where paid is the higher
  const gap = `${line(t.paid.map((v, i) => Math.max(v, t.built[i])))}${t.built
    .map((_, k) => n - 1 - k)
    .map((i) => `L${x(i).toFixed(1)} ${y(t.built[i]).toFixed(1)}`)
    .join('')}Z`;

  // values at the line ends, kept apart
  const ends = SERIES.map((s) => ({ key: s.key, v: vals[s.key][n - 1], at: y(vals[s.key][n - 1]) })).sort((a, b) => a.at - b.at);
  for (let i = 1; i < ends.length; i++) if (ends[i].at - ends[i - 1].at < 14) ends[i].at = ends[i - 1].at + 14;
  const over = ends[ends.length - 1].at - (pad.t + ih + 4);
  if (over > 0) ends.forEach((e) => (e.at -= over));

  const beyond = (t.paid[n - 1] - t.built[n - 1]) * p.value;
  const node = (i: number) => (
    <>
      <b>{tr('Scene of {d}', { d: SCENE_DATES[i].long })}</b>
      {SERIES.map((s) => (
        <TipRow key={s.key} color={s.color} dashed={'dashed' in s} label={s.label} value={fmtPct(vals[s.key][i])} />
      ))}
      {t.paid[i] > t.built[i] && <TipRow label={tr('Payment–progress gap to verify')} value={iqd((t.paid[i] - t.built[i]) * p.value)} />}
      {i !== month && <span className="tip-act">{tr('Select to show this scene')}</span>}
    </>
  );
  const ex = event ? pad.l + (event.at / (n - 1)) * iw : 0;
  // the gap's label sits in the middle of the chart, away from the certificate and the line ends
  const mid = (vs: number[], f: number) => vs[Math.floor(f)] + (vs[Math.ceil(f)] - vs[Math.floor(f)]) * (f - Math.floor(f));
  const gf = (n - 1) / 2;
  const gy0 = y(mid(t.paid, gf));
  const gy1 = y(mid(t.built, gf));
  const gx = pad.l + (gf / (n - 1)) * iw;
  const showGap = !!gapLabel && gy1 - gy0 >= 24;
  const name = (i: number) =>
    `${SCENE_DATES[i].long}: ${SERIES.map((s) => `${s.label} ${fmtPct(vals[s.key][i])}`).join(', ')}${i !== month ? `. ${tr('Select to show this scene')}` : ''}`;

  return (
    <div ref={ref} className="chart pj-chart">
      {w > 0 && h > 0 && (
        <svg width={w} height={h} role="group" aria-label={tr('Paid, certified and seen built at each scene date, as a share of the contract')}>
          <defs>
            <pattern id={`${uid}hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="rgb(var(--gold-c) / 0.08)" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgb(var(--gold-c) / 0.42)" strokeWidth="2" />
            </pattern>
          </defs>
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={pad.l + iw} y1={y(v)} y2={y(v)} className={v === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={y(v)} dy="0.32em" className="tick" textAnchor="end">
                {fmtPct(v)}
              </text>
            </g>
          ))}
          {SCENE_DATES.map((d, i) => (
            <text key={i} x={x(i)} y={pad.t + ih + 17} className={`tick ${i === month ? 'on' : ''}`} textAnchor="middle" direction={AR ? 'rtl' : undefined}>
              {d.short}
            </text>
          ))}
          {/* the two scenes compared, and the scene on screen */}
          {before !== null && <rect x={x(before)} y={pad.t - 4} width={x(month) - x(before)} height={ih + 4} className="pj-span" />}
          {before !== null && <line x1={x(before)} x2={x(before)} y1={pad.t - 4} y2={pad.t + ih} className="pj-now" />}
          <line x1={x(month)} x2={x(month)} y1={pad.t - 4} y2={pad.t + ih} className="pj-now" />
          {/* the certificate, where it falls between the scenes */}
          {event && (
            <g className={`pj-event ${event.on ? 'on' : ''}`} aria-hidden="true">
              <line x1={ex} x2={ex} y1={pad.t - 2} y2={pad.t + ih} />
              <path d={`M${ex} ${pad.t + ih - 5}l4 4l-4 4l-4-4z`} />
              <text x={ex - 5} y={pad.t + 6} dy="0.32em" textAnchor={AR ? 'start' : 'end'} direction={AR ? 'rtl' : undefined}>
                {event.label}
              </text>
            </g>
          )}
          {beyond > 0 && <path d={gap} fill={`url(#${uid}hatch)`} />}
          {showGap && (
            <g className="pj-gaplabel" aria-hidden="true">
              <text x={gx} y={(gy0 + gy1) / 2} dy="0.34em" textAnchor="middle" direction={AR ? 'rtl' : undefined}>
                {gapLabel}
              </text>
            </g>
          )}
          {SERIES.map((s) => (
            <path key={s.key} d={line(vals[s.key])} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={'dashed' in s ? '5 5' : undefined} />
          ))}
          {SERIES.filter((s) => s.key !== 'elapsed').map((s) =>
            vals[s.key].map((v, i) => <circle key={`${s.key}${i}`} cx={x(i)} cy={y(v)} r={i === month ? 4.5 : 2.6} fill={i === month ? s.color : 'rgb(var(--pane))'} stroke={s.color} strokeWidth={1.6} />),
          )}
          {ends.map((e) => {
            const s = SERIES.find((q) => q.key === e.key)!;
            return (
              <g key={e.key}>
                <line x1={x(n - 1) + 4} x2={x(n - 1) + 10} y1={y(e.v)} y2={e.at} stroke={s.color} strokeWidth={1} opacity={0.6} />
                <text x={x(n - 1) + 13} y={e.at} dy="0.32em" className="val">
                  {fmtPct(e.v)}
                </text>
              </g>
            );
          })}
          {/* one mark per date: hover, focus and choose */}
          {SCENE_DATES.map((_, i) => (
            <rect
              key={i}
              className={`pj-hit ${i === month ? 'on' : ''}`}
              x={x(i) - iw / (n - 1) / 2}
              y={pad.t - 6}
              width={iw / (n - 1)}
              height={ih + 30}
              {...markProps<SVGRectElement>(tip, () => node(i), { label: name(i), role: 'button', onSelect: () => onMonth(i) })}
            />
          ))}
          {event && (
            <rect
              className="pj-hit pj-event-hit"
              x={ex - 9}
              y={pad.t - 6}
              width={18}
              height={ih + 12}
              {...markProps<SVGRectElement>(tip, event.node, { label: event.name, role: 'button', onSelect: event.onSelect })}
            />
          )}
        </svg>
      )}
      {tip.el}
    </div>
  );
}
