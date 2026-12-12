import { useMemo } from 'react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { useSize } from '../../components/ui';
import { ministryById } from '../../data/ministries';
import { PRICE_BAND_LABEL, PRICE_RANGE, priceBand, type PriceBand, type Tender } from '../../data/tenders';
import { iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { SHORT_NAME, signedIdx } from './data';

/** the index scale of the strip: the median of comparable contracts is 100 */
const LO = 62;
const HI = 150;
const TICKS = [70, 80, 90, 100, 110, 120, 130, 140, 150];
export const BAND_TONE: Record<PriceBand, string> = { far: 'far', above: 'out', below: 'out', within: 'in' };

type Dot = { t: Tender; x: number; y: number; r: number; band: PriceBand };

/**
 * Every tender in the worklist on one number line: its price against the median of comparable contracts, the usual
 * range shaded, the dot sized by value. Dots stack where they would overlap. Drawn left to right in both languages.
 */
export function PriceField({ tenders, active, onPick }: { tenders: Tender[]; active: string | null; onPick: (id: string) => void }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const W = Math.max(320, size.w);
  const H = Math.max(110, size.h);
  const pad = { l: 18, r: 18, t: 12, b: 30 };
  const x = (v: number) => pad.l + ((Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)) * (W - pad.l - pad.r);
  const cy = pad.t + (H - pad.t - pad.b) / 2;
  const k = Math.min(1.25, Math.max(0.72, (H - pad.t - pad.b) / 150));

  const dots = useMemo(() => {
    const placed: Dot[] = [];
    // the largest first, so the small ones settle around them
    for (const t of [...tenders].sort((a, b) => b.value - a.value)) {
      const r = (4.5 + Math.sqrt(t.value) * 0.95) * k;
      const px = x(t.price);
      let y = cy;
      for (let i = 0; i < 40; i++) {
        const off = Math.ceil(i / 2) * 5 * (i % 2 ? -1 : 1);
        y = cy + off;
        if (placed.every((d) => Math.hypot(d.x - px, d.y - y) >= d.r + r + 2.5)) break;
      }
      placed.push({ t, x: px, y, r, band: priceBand(t.price) });
    }
    return placed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenders, W, H]);

  /* The tenders outside the usual range carry their name. Below the median the name sits beside the dot, towards the
     edge; above it, names alternate above and below the dots from the right, so neighbours do not collide. */
  const labelled = dots.filter((d) => d.band !== 'within' && SHORT_NAME[d.t.id]).sort((a, b) => b.x - a.x);
  const top = pad.t;
  const bottom = H - pad.b;
  /* the shaded range is named inside the chart only when there is height for it; the key names it too */
  const roomy = bottom - top >= 110;
  return (
    <div className="tn9-field" ref={ref}>
      {size.w > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={tr('Price against comparable contracts, one dot for each tender in the worklist')}>
          {/* the usual range, and the median */}
          <rect x={x(PRICE_RANGE.lo)} y={top} width={x(PRICE_RANGE.hi) - x(PRICE_RANGE.lo)} height={bottom - top} rx={8} className="tn9-f-band" />
          {roomy && (
            <text x={(x(PRICE_RANGE.lo) + x(PRICE_RANGE.hi)) / 2} y={top + 18} className="tn9-f-bandlabel" textAnchor="middle">
              {tr('Usual range')}
            </text>
          )}
          <line x1={x(100)} x2={x(100)} y1={roomy ? top + 26 : top} y2={bottom} className="tn9-f-mid" />
          {/* the axis */}
          <line x1={pad.l} x2={W - pad.r} y1={bottom} y2={bottom} className="tn9-f-axis" />
          {TICKS.map((v) => (
            <g key={v} transform={`translate(${x(v)} ${bottom})`}>
              <line y2={5} className="tn9-f-axis" />
              <text y={20} textAnchor="middle" className={`tn9-f-tick ${v === 100 ? 'mid' : ''}`}>
                {v === 100 ? tr('Median') : signedIdx(v)}
              </text>
            </g>
          ))}
          {/* the tenders */}
          {[...dots].reverse().map((d) => {
            const node = () => (
              <>
                <b>{d.t.title}</b>
                <TipRow label={tr('Price against comparable contracts')} value={<bdi className="num">{signedIdx(d.t.price)}</bdi>} />
                <TipRow label={tr('Result')} value={PRICE_BAND_LABEL[d.band]} />
                <TipRow label={tr('Value')} value={iqd(d.t.value)} />
                <TipRow label={tr('Ministry')} value={ministryById(d.t.ministry).short} />
                <div className="tip-act">{tr('Select to preview the tender')}</div>
              </>
            );
            return (
              <g
                key={d.t.id}
                className={`tn9-f-dot ${BAND_TONE[d.band]} ${active === d.t.id ? 'on' : ''}`}
                transform={`translate(${d.x} ${d.y})`}
                {...markProps<SVGGElement>(tip, node, { role: 'button', label: `${d.t.title}: ${signedIdx(d.t.price)}, ${PRICE_BAND_LABEL[d.band]}`, onSelect: () => onPick(d.t.id) })}
              >
                <circle r={d.r + 5} className="tn9-f-hit" />
                <circle r={d.r} />
              </g>
            );
          })}
          {labelled.map((d) => {
            const right = labelled.filter((o) => o.t.price >= 100);
            const lower = d.t.price < 100;
            const above = !lower && right.indexOf(d) % 2 === 0;
            const edge = lower ? 'end' : d.x > W - 150 ? 'end' : d.x < 150 ? 'start' : 'middle';
            const tx = lower ? d.x - d.r - 7 : edge === 'end' ? d.x + d.r : edge === 'start' ? d.x - d.r : d.x;
            const y = lower ? d.y + 4.5 : above ? d.y - d.r - 8 : d.y + d.r + 18;
            return (
              <text key={d.t.id} x={tx} y={y} textAnchor={edge} className={`tn9-f-label ${BAND_TONE[d.band]}`} aria-hidden="true">
                <tspan className="pct">{signedIdx(d.t.price)}</tspan>
                <tspan dx={6}>{AR ? `\u2067${SHORT_NAME[d.t.id]}\u2069` : SHORT_NAME[d.t.id]}</tspan>
              </text>
            );
          })}
        </svg>
      )}
      {tip.el}
    </div>
  );
}
