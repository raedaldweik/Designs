import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { UserCheck } from 'lucide-react';
import { IraqMap } from '../../components/IraqMap';
import { useSize } from '../../components/ui';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { STATUS_LABEL } from '../../data/spend';
import type { Answer, BarsSpec, CashSpec, GapSpec, GraphSpec, MapSpec, MiniGroup, MiniNode, TrendSpec } from '../../data/answers';
import { LINK_LABEL } from '../../data/network';
import type { Place } from '../../data/tour';
import { fmtInt, fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { useNav, type Go } from '../../lib/route';

export const goTo = (go: Go, p: Place) => go(p.tab, p.id ?? null, p.sub ?? null, p.q);
const pct = (v: number) => fmtPct(v, 0);

/* ───────────────────────── ranked bars ───────────────────────── */

/** Ranked horizontal bars with direct labels; a second measure, if any, sits in its own column on its own scale. */
export function Bars({ spec }: { spec: BarsSpec }) {
  const tip = useChartTip();
  const { go } = useNav();
  const maxA = spec.max ?? Math.max(...spec.rows.map((r) => r.value));
  const maxB = spec.b ? Math.max(...spec.rows.map((r) => r.value2 ?? 0)) : 1;
  return (
    <div className={`ak-bars ${spec.b ? 'is-two' : ''} ${spec.rows.length <= 4 ? 'is-few' : ''}`}>
      <div className="ak-bars-k" aria-hidden="true">
        <span />
        <span>{spec.a}</span>
        {spec.b && <span>{spec.b.label}</span>}
      </div>
      <ul className="ak-bars-list">
        {spec.rows.map((r) => {
          const name = `${r.label}: ${spec.a} ${spec.fmt(r.value)}${spec.b ? `, ${spec.b.label} ${spec.b.fmt(r.value2 ?? 0)}` : ''}${r.to && spec.hint ? `. ${spec.hint}` : ''}`;
          return (
            <li
              key={r.key}
              {...markProps<HTMLLIElement>(
                tip,
                () => (
                  <>
                    <b>{r.label}</b>
                    <TipRow color="var(--gold)" label={spec.a} value={spec.fmt(r.value)} />
                    {spec.b && <TipRow color="var(--n-2)" label={spec.b.label} value={(spec.b.tip ?? spec.b.fmt)(r.value2 ?? 0)} />}
                    {spec.ref && <TipRow label={spec.ref.label} value={spec.fmt(spec.ref.v)} />}
                    {r.tip?.map(([k, v]) => <TipRow key={k} label={k} value={v} />)}
                    {r.to && spec.hint && <span className="tip-act">{spec.hint}</span>}
                  </>
                ),
                { label: name, onSelect: r.to && (() => goTo(go, r.to!)), place: 'beside' },
              )}
            >
              <span className="ak-bl">{r.label}</span>
              <span className="ak-bt">
                <i style={{ width: `${(r.value / maxA) * 100}%` }} />
                {spec.ref && <s style={{ insetInlineStart: `${(spec.ref.v / maxA) * 100}%` }} />}
              </span>
              <b className="num">{spec.fmt(r.value)}</b>
              {spec.b && (
                <>
                  <span className="ak-bt b">
                    <i style={{ width: `${((r.value2 ?? 0) / maxB) * 100}%` }} />
                  </span>
                  <b className="num">{spec.b.fmt(r.value2 ?? 0)}</b>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {spec.ref && (
        <p className="ak-bars-ref">
          <s aria-hidden="true" />
          {spec.ref.label}: <b className="num">{spec.fmt(spec.ref.v)}</b>
        </p>
      )}
      {spec.status?.map((s) => (
        <p key={s} className="ak-bars-status">
          <UserCheck size={13} />
          {s}
        </p>
      ))}
      {tip.el}
    </div>
  );
}

/* ───────────────────────── paid against plan, with the forecast ───────────────────────── */

/**
 * Cumulative share paid by month against the plan, with the forecast from today to 31 December as a range.
 * The time axis reads left to right in both languages, as every chart in the product does.
 */
export function Trend({ spec, label }: { spec: TrendSpec; label: string }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const [at, setAt] = useState<number | null>(null);
  const pad = { l: 40, r: 70, t: 16, b: 24 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, h - pad.t - pad.b);
  const X = (i: number) => pad.l + (i / 11) * iw;
  const Y = (v: number) => pad.t + ih - v * ih;
  // the December value is today's, nine days into the month
  const px = (i: number) => (i < 11 ? i : 10 + spec.today);
  const path = (vs: number[], xf: (i: number) => number) => vs.map((v, i) => `${i ? 'L' : 'M'}${X(xf(i)).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const tx = X(px(11));
  const ty = Y(spec.paid[11]);
  const [lo, mid, hi] = spec.band;
  const fx = X(11);
  const n = spec.months.length;

  const show = (i: number, svg: SVGSVGElement) => {
    setAt(i);
    const r = svg.getBoundingClientRect();
    const last = i === n - 1;
    tip.at(
      { clientX: r.left + X(px(i)), clientY: r.top + Math.min(Y(spec.plan[i]), Y(spec.paid[i]), last ? Y(hi) : Infinity) - 6 },
      <>
        <b>{last ? tr('December, to 9 Dec') : spec.months[i]}</b>
        <TipRow color="var(--n-2)" dashed label={tr('Spending plan')} value={pct(spec.plan[i])} />
        <TipRow color="var(--gold)" label={spec.paidLabel} value={fmtPct(spec.paid[i], 1)} on />
        {spec.compare && <TipRow color="var(--n-2)" label={spec.compare.label} value={fmtPct(spec.compare.values[i], 1)} />}
        {last && <TipRow color="var(--gold-hi)" dashed label={tr('Forecast for 31 Dec')} value={`${pct(mid)} (${pct(lo)}–${pct(hi)})`} />}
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
  const name = `${label}. ${tr('Paid to date')} ${fmtPct(spec.paid[11], 1)}; ${tr('forecast for 31 Dec')} ${pct(mid)} (${pct(lo)}–${pct(hi)}). ${tr('Arrow keys move between months.')}`;

  return (
    <div ref={ref} className="chart ak-svg">
      {w > 0 && h > 0 && (
        <svg
          width={w}
          height={h}
          role="img"
          aria-label={name}
          tabIndex={0}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left - pad.l) / iw) * 11);
            show(Math.max(0, Math.min(n - 1, i)), e.currentTarget);
          }}
          onMouseLeave={leave}
          onFocus={(e) => show(n - 1, e.currentTarget)}
          onBlur={leave}
          onKeyDown={keys}
        >
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={Y(t)} dy="0.32em" className="tick" textAnchor="end">
                {pct(t)}
              </text>
            </g>
          ))}
          {spec.months.map((m, i) => (
            <text key={i} x={X(i)} y={pad.t + ih + 17} className="tick" textAnchor="middle">
              {m}
            </text>
          ))}
          {/* today */}
          <line x1={tx} x2={tx} y1={pad.t} y2={pad.t + ih} className="ak-today" />
          <text x={tx - 4} y={pad.t - 4} className="ak-today-l" textAnchor="end">
            {tr('Today')}
          </text>
          {/* the forecast range to 31 December */}
          <path d={`M${tx} ${ty}L${fx} ${Y(hi)}L${fx} ${Y(lo)}Z`} className="ak-band" />
          <path d={`M${tx} ${ty}L${fx} ${Y(mid)}`} className="ak-likely" />
          <path d={path(spec.plan, (i) => i)} className="ak-plan" />
          {spec.compare && <path d={path(spec.compare.values, px)} className="ak-compare" />}
          <path d={path(spec.paid, px)} className="ak-paid" />
          <circle cx={tx} cy={ty} r={4} className="ak-dot" />
          {/* values at the end */}
          <text x={fx + 8} y={Y(1)} dy="0.32em" className="val">
            {pct(1)}
          </text>
          <text x={fx + 8} y={Y(mid)} dy="0.32em" className="val ak-gold">
            {pct(mid)}
          </text>
          <text x={fx + 8} y={Y(mid) + 15} dy="0.32em" className="tick">
            {pct(lo)}–{pct(hi)}
          </text>
          <text x={tx - 6} y={ty + 24} className="val ak-halo" textAnchor="end">
            {fmtPct(spec.paid[11], 1)}
          </text>
          {at !== null && (
            <g pointerEvents="none">
              <line x1={X(px(at))} x2={X(px(at))} y1={pad.t} y2={pad.t + ih} className="ak-cross" />
              <circle cx={X(at)} cy={Y(spec.plan[at])} r={3.5} className="ak-hdot plan" />
              <circle cx={X(px(at))} cy={Y(spec.paid[at])} r={3.5} className="ak-hdot" />
              {spec.compare && <circle cx={X(px(at))} cy={Y(spec.compare.values[at])} r={3.5} className="ak-hdot cmp" />}
            </g>
          )}
        </svg>
      )}
      {tip.el}
    </div>
  );
}

/* ───────────────────────── cash by month ───────────────────────── */

/** Monthly payments due: as scheduled in the contracts behind, the likely amount in front with its range. */
export function Cash({ spec, label }: { spec: CashSpec; label: string }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const [on, setOn] = useState<number | null>(null);
  const pad = { l: 44, r: 10, t: 18, b: 24 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, h - pad.t - pad.b);
  const yMax = 3200;
  const Y = (v: number) => pad.t + ih - (v / yMax) * ih;
  const slot = iw / spec.months.length;
  const cx = (i: number) => pad.l + slot * (i + 0.5);
  const wide = Math.min(56, slot * 0.62);
  const thin = Math.min(22, slot * 0.26);
  const peak = spec.likely.indexOf(Math.max(...spec.likely));
  return (
    <div ref={ref} className="chart ak-svg">
      {w > 0 && h > 0 && (
        <svg width={w} height={h} role="group" aria-label={label}>
          {[0, 1000, 2000, 3000].map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(t)} y2={Y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={Y(t)} dy="0.32em" className="tick" textAnchor="end">
                {fmtInt(t)}
              </text>
            </g>
          ))}
          {spec.months.map((m, i) => {
            const node = () => (
              <>
                <b>
                  {m} 2027
                </b>
                <TipRow color="var(--n-1)" label={tr('Scheduled in the contracts')} value={iqd(spec.scheduled[i])} />
                <TipRow color="var(--gold)" label={tr('Likely')} value={iqd(spec.likely[i])} on />
                <TipRow label={tr('Range')} value={`${fmtInt(spec.low[i])}–${fmtInt(spec.high[i])}`} />
                <TipRow label={tr('Below schedule')} value={iqd(spec.scheduled[i] - spec.likely[i])} />
              </>
            );
            const aria = `${m} 2027: ${tr('Scheduled in the contracts')} ${iqd(spec.scheduled[i])}, ${tr('Likely')} ${iqd(spec.likely[i])}, ${tr('Range')} ${fmtInt(spec.low[i])}–${fmtInt(spec.high[i])}`;
            return (
              <g
                key={i}
                className={`ak-col ${on === i ? 'on' : ''}`}
                {...markProps<SVGGElement>(tip, node, { label: aria, role: 'img' })}
                onMouseEnter={(e) => {
                  setOn(i);
                  tip.over(e.currentTarget.querySelector('.ak-col-hit')!, node());
                }}
                onMouseLeave={() => {
                  setOn(null);
                  tip.hide();
                }}
                onFocus={(e) => {
                  setOn(i);
                  tip.over(e.currentTarget.querySelector('.ak-col-hit')!, node());
                }}
                onBlur={() => {
                  setOn(null);
                  tip.hide();
                }}
              >
                <rect className="ak-col-hit" x={cx(i) - slot / 2} y={Y(spec.high[i]) - 6} width={slot} height={Y(0) - Y(spec.high[i]) + 6} />
                <rect className="ak-sched" x={cx(i) - wide / 2} y={Y(spec.scheduled[i])} width={wide} height={Y(0) - Y(spec.scheduled[i])} rx={3} />
                <rect className="ak-like" x={cx(i) - thin / 2} y={Y(spec.likely[i])} width={thin} height={Y(0) - Y(spec.likely[i])} rx={3} />
                <path className="ak-whisker" d={`M${cx(i)} ${Y(spec.high[i])}V${Y(spec.low[i])}M${cx(i) - 5} ${Y(spec.high[i])}h10M${cx(i) - 5} ${Y(spec.low[i])}h10`} />
                {i === peak && (
                  <text x={cx(i)} y={Y(spec.high[i]) - 8} className="val" textAnchor="middle">
                    {fmtInt(spec.likely[i])}
                  </text>
                )}
                <text x={cx(i)} y={pad.t + ih + 17} className="tick" textAnchor="middle">
                  {m}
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

/* ───────────────────────── paid against built ───────────────────────── */

/** For each project: the share paid and the share seen built, joined, on one 0–100% scale. */
export function Gap({ spec }: { spec: GapSpec }) {
  const tip = useChartTip();
  const { go } = useNav();
  return (
    <div className="ak-gap">
      <div className="ak-gap-k" aria-hidden="true">
        <span />
        <span className="ak-gap-scale">
          {[0, 0.5, 1].map((t) => (
            <i key={t} style={{ insetInlineStart: `${t * 100}%` }}>
              {pct(t)}
            </i>
          ))}
        </span>
        <span>{tr('Gap')}</span>
        <span />
      </div>
      <ul>
        {spec.rows.map((r) => {
          const gap = Math.round((r.paid - r.built) * 100);
          const lo = Math.min(r.paid, r.built);
          const name = `${r.label}: ${tr('Paid')} ${pct(r.paid)}, ${tr('Seen built')} ${pct(r.built)}, ${STATUS_LABEL[r.status]}. ${tr('Select to open the project')}`;
          return (
            <li
              key={r.key}
              className={r.status === 'paidAhead' ? 'is-key' : ''}
              {...markProps<HTMLLIElement>(
                tip,
                () => (
                  <>
                    <b>{r.label}</b>
                    <TipRow label={r.sub} value="" />
                    <TipRow color="var(--gold)" label={tr('Paid')} value={pct(r.paid)} on />
                    <TipRow label={tr('Certified')} value={pct(r.certified)} />
                    <TipRow color="var(--text)" label={tr('Seen built')} value={pct(r.built)} />
                    <TipRow label={tr('Status')} value={STATUS_LABEL[r.status]} />
                    <span className="tip-act">{tr('Select to open the project')}</span>
                  </>
                ),
                { label: name, onSelect: () => goTo(go, r.to), place: 'beside' },
              )}
            >
              <span className="ak-gap-l">{r.label}</span>
              <span className="ak-gap-t">
                <i className="seg" style={{ insetInlineStart: `${lo * 100}%`, width: `${Math.abs(r.paid - r.built) * 100}%` }} />
                <i className="dot built" style={{ insetInlineStart: `${r.built * 100}%` }} />
                <i className="dot paid" style={{ insetInlineStart: `${r.paid * 100}%` }} />
              </span>
              <b className="num" dir="ltr">{gap > 0 ? `+${gap}` : gap < 0 ? `\u2212${-gap}` : '0'}</b>
              <span className="ak-gap-s">{STATUS_LABEL[r.status]}</span>
            </li>
          );
        })}
      </ul>
      {tip.el}
    </div>
  );
}

/* ───────────────────────── schools on the map ───────────────────────── */

/** The governorates shaded by how many school projects are behind, with the counts ranked beside. */
export function SchoolMap({ spec }: { spec: MapSpec }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const [hover, setHover] = useState<string | null>(null);
  const total = (gov: string) => {
    const r = spec.rows.find((x) => x.gov === gov);
    return r ? r.delayed + r.stalled : 0;
  };
  const max = Math.max(...spec.rows.map((r) => r.delayed + r.stalled));
  const values = Object.fromEntries(spec.rows.map((r) => [r.gov, (r.delayed + r.stalled) / max]));
  const node = (gov: string) => {
    const r = spec.rows.find((x) => x.gov === gov);
    if (!r) return null;
    return (
      <>
        <b>{r.label}</b>
        <TipRow color="var(--n-2)" label={tr('Delayed')} value={fmtInt(r.delayed)} />
        <TipRow color="var(--gold)" label={tr('Stalled')} value={fmtInt(r.stalled)} />
        <TipRow label={tr('Behind in all')} value={fmtInt(total(gov))} on />
        {r.note && <span className="tip-act">{r.note}</span>}
      </>
    );
  };
  const shown = spec.rows.slice(0, 9);
  const rest = spec.rows.slice(9);
  const restSum = (k: 'delayed' | 'stalled') => rest.reduce((a, r) => a + r[k], 0);
  const listMax = Math.max(...shown.map((r) => r.delayed + r.stalled), rest.reduce((a, r) => a + r.delayed + r.stalled, 0));
  return (
    <div className="ak-map">
      <div ref={ref} className="ak-map-geo">
        {w > 40 && h > 40 && (
          <IraqMap
            w={w}
            h={h}
            pad={6}
            values={values}
            hoverGov={hover}
            onHoverGov={(id, p) => {
              setHover(id);
              const n = id && node(id);
              if (n && p) tip.at(p, n);
              else tip.hide();
            }}
            onPickGov={(id) => setHover(id)}
          />
        )}
      </div>
      <ul className="ak-map-list">
        {shown.map((r) => (
          <li
            key={r.gov}
            className={hover === r.gov ? 'on' : ''}
            {...markProps<HTMLLIElement>(tip, () => node(r.gov), { label: `${r.label}: ${tr('Delayed')} ${r.delayed}, ${tr('Stalled')} ${r.stalled}${r.note ? `. ${r.note}` : ''}`, place: 'beside' })}
            onMouseEnter={(e) => {
              setHover(r.gov);
              tip.beside(e.currentTarget, node(r.gov));
            }}
            onMouseLeave={() => {
              setHover(null);
              tip.hide();
            }}
            onFocus={(e) => {
              setHover(r.gov);
              tip.beside(e.currentTarget, node(r.gov));
            }}
            onBlur={() => {
              setHover(null);
              tip.hide();
            }}
          >
            <span className="ak-bl">
              {r.label}
              {r.note && <i className="ak-star" aria-hidden="true" />}
            </span>
            <span className="ak-stack">
              <i className="d" style={{ width: `${(r.delayed / listMax) * 100}%` }} />
              <i className="s" style={{ width: `${(r.stalled / listMax) * 100}%` }} />
            </span>
            <b className="num">{r.delayed + r.stalled}</b>
          </li>
        ))}
        {rest.length > 0 && (
          <li className="ak-rest">
            <span className="ak-bl">{AR ? `${rest.length} محافظات أخرى` : `${rest.length} others`}</span>
            <span className="ak-stack">
              <i className="d" style={{ width: `${(restSum('delayed') / listMax) * 100}%` }} />
              <i className="s" style={{ width: `${(restSum('stalled') / listMax) * 100}%` }} />
            </span>
            <b className="num">{restSum('delayed') + restSum('stalled')}</b>
          </li>
        )}
        {spec.rows
          .filter((r) => r.note)
          .map((r) => (
            <li key={`n${r.gov}`} className="ak-map-note">
              <i className="ak-star" aria-hidden="true" />
              {r.note}
            </li>
          ))}
      </ul>
      {tip.el}
    </div>
  );
}

/* ───────────────────────── groups of linked bidders ───────────────────────── */

const KIND_NAME: Record<MiniNode['kind'], string> = {
  company: tr('Company'),
  person: tr('Person'),
  address: tr('Address'),
  phone: tr('Phone'),
  account: tr('Account'),
};

/** One group: its companies on a ring, and the people, addresses, phones and accounts they share between them. */
function MiniGraph({ g, w, h }: { g: MiniGroup; w: number; h: number }) {
  const tip = useChartTip();
  const { go } = useNav();
  const [hot, setHot] = useState<string | null>(null);
  const firms = g.nodes.filter((x) => x.kind === 'company');
  const shared = g.nodes.filter((x) => x.kind !== 'company');
  const cx = w / 2;
  const cy = h / 2 - 2;
  const rx = Math.min(w * 0.27, 84);
  const ry = Math.min(h * 0.3, 70);
  const pos: Record<string, [number, number]> = {};
  firms.forEach((f, i) => {
    const a = -Math.PI / 2 + (i / firms.length) * Math.PI * 2;
    pos[f.id] = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
  const linked = (id: string) => g.links.filter((l) => l.s === id || l.t === id).map((l) => (l.s === id ? l.t : l.s));
  shared.forEach((s) => {
    const ends = linked(s.id).filter((x) => pos[x]);
    const mx = ends.reduce((a, e) => a + pos[e][0], 0) / Math.max(1, ends.length);
    const my = ends.reduce((a, e) => a + pos[e][1], 0) / Math.max(1, ends.length);
    pos[s.id] = ends.length > 2 ? [cx + (mx - cx) * 0.9, cy + (my - cy) * 0.9] : [mx, my];
  });
  const nameOf = (id: string) => g.nodes.find((x) => x.id === id)?.label ?? id;
  const nodeTip = (x: MiniNode) => {
    const others = linked(x.id).map(nameOf);
    return (
      <>
        <b>{x.kind === 'company' ? (x.sub ?? x.label) : x.label}</b>
        <TipRow label={KIND_NAME[x.kind]} value={x.kind === 'company' ? '' : (x.sub ?? '')} />
        {x.kind === 'company' ? (
          g.links
            .filter((l) => l.s === x.id || l.t === x.id)
            .map((l, i) => {
              const other = l.s === x.id ? l.t : l.s;
              return <TipRow key={i} color="var(--gold)" label={LINK_LABEL[l.kind]} value={nameOf(other)} />;
            })
        ) : (
          <TipRow color="var(--n-2)" label={tr('Shared by')} value={others.join(AR ? '، ' : ', ')} />
        )}
        {x.kind === 'company' && <span className="tip-act">{tr('Select to open its record')}</span>}
      </>
    );
  };
  return (
    <svg width={w} height={h} role="group" aria-label={`${g.name} · ${g.where}`} className="ak-mini">
      {g.links.map((l, i) => {
        const [x1, y1] = pos[l.s];
        const [x2, y2] = pos[l.t];
        const on = hot && (l.s === hot || l.t === hot);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={`ak-edge ${on ? 'on' : ''}`} />;
      })}
      {g.nodes.map((x) => {
        const [px, py] = pos[x.id];
        const company = x.kind === 'company';
        const below = py >= cy - 1;
        const label = company ? x.label : '';
        const aria = company
          ? `${x.sub ?? x.label}, ${tr('Company')}. ${tr('Select to open its record')}`
          : `${KIND_NAME[x.kind]}: ${x.label}. ${tr('Shared by')} ${linked(x.id).map(nameOf).join(AR ? '، ' : ', ')}`;
        const props = markProps<SVGGElement>(tip, () => nodeTip(x), {
          label: aria,
          role: company ? 'button' : 'img',
          onSelect: company ? () => go('networks', 'register', null, { s: x.id }) : undefined,
        });
        return (
          <g
            key={x.id}
            transform={`translate(${px} ${py})`}
            className={`ak-node ${x.kind} ${hot === x.id ? 'on' : ''}`}
            {...props}
            onMouseEnter={(e) => {
              setHot(x.id);
              props.onMouseEnter(e);
            }}
            onMouseLeave={() => {
              setHot(null);
              tip.hide();
            }}
            onFocus={(e) => {
              setHot(x.id);
              props.onFocus(e);
            }}
            onBlur={() => {
              setHot(null);
              tip.hide();
            }}
          >
            <circle r={13} className="hit" />
            {company && <circle r={8} className="shape" />}
            {x.kind === 'person' && <circle r={5.5} className="shape" />}
            {x.kind === 'address' && <rect x={-5} y={-5} width={10} height={10} rx={2} className="shape" />}
            {x.kind === 'phone' && <rect x={-4.5} y={-4.5} width={9} height={9} rx={1.5} className="shape" transform="rotate(45)" />}
            {x.kind === 'account' && <rect x={-6.5} y={-4} width={13} height={8} rx={2} className="shape" />}
            {label && (
              <text y={below ? 22 : -14} textAnchor="middle" className="ak-node-l">
                {label}
              </text>
            )}
          </g>
        );
      })}
      {tip.el}
    </svg>
  );
}

export function Graphs({ spec }: { spec: GraphSpec }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const { go } = useNav();
  const cols = spec.groups.length;
  const gw = cols ? (w - (cols - 1) * 10) / cols : 0;
  const gh = Math.max(60, h - 46);
  return (
    <div ref={ref} className="ak-graphs">
      {w > 0 &&
        spec.groups.map((g) => (
          <figure key={g.id} className="ak-graph" style={{ width: gw }}>
            <figcaption>
              <button className="ak-graph-t" onClick={() => go('networks')}>
                {g.name}
              </button>
              <span>{g.where}</span>
            </figcaption>
            <MiniGraph g={g} w={gw} h={gh} />
          </figure>
        ))}
    </div>
  );
}

/* ───────────────────────── the figures as a table ───────────────────────── */

export function DataTable({ table, label }: { table: Answer['table']; label: string }) {
  return (
    <div className="ak-table" tabIndex={0} role="region" aria-label={`${label} · ${tr('Table')}`}>
      <table>
        <thead>
          <tr>
            {table.head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
            </tr>
          ))}
        </tbody>
        {table.foot && (
          <tfoot>
            <tr>
              {table.foot.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** The least height a chart needs to show every row, so a card grows with its chart and never clips it. */
export function chartMin(a: Answer): number {
  const s = a.chart.spec;
  if (s.kind === 'bars') return 22 + s.rows.length * (s.rows.length <= 4 ? 40 : 17) + (s.ref ? 26 : 0) + (s.status?.length ?? 0) * 26;
  if (s.kind === 'gap') return 22 + s.rows.length * 17;
  if (s.kind === 'map') return 200;
  if (s.kind === 'graph') return 210;
  return 160;
}

/** The chart that suits the answer. */
export function AnswerChart({ a }: { a: Answer }): ReactNode {
  const s = a.chart.spec;
  if (s.kind === 'bars') return <Bars spec={s} />;
  if (s.kind === 'trend') return <Trend spec={s} label={a.chart.title} />;
  if (s.kind === 'cash') return <Cash spec={s} label={a.chart.title} />;
  if (s.kind === 'gap') return <Gap spec={s} />;
  if (s.kind === 'map') return <SchoolMap spec={s} />;
  return <Graphs spec={s} />;
}
