import { useMemo, useState, type CSSProperties } from 'react';
import { ArrowRight, Banknote, Bot, CircleCheck, Gauge, Satellite, ShieldCheck, X } from 'lucide-react';
import { Drawer } from '../../components/Drawer';
import { markProps, TipRow, type ChartTip } from '../../components/charts/tip';
import { hint } from '../../components/HoverTip';
import { useSize } from '../../components/ui';
import { AGENTS, BRIEF_ITEMS, type AgentId } from '../../data/briefing';
import { BUDGET, MONTHLY, PROJECT_TOTALS, SOURCES, SPEND, STATUS_LABEL } from '../../data/spend';
import { ministryById } from '../../data/ministries';
import { COMPARABLES, T1162 } from '../../data/imaging';
import { COUNTRY, makeProjection, pathFor } from '../../lib/geo';
import { arCount, baghdadTime, fmtInt, fmtPct, iqd, iqdParts } from '../../lib/format';
import { AR, L, tr } from '../../lib/i18n';
import { desk, useDesk } from '../../lib/desk';
import { demoNow } from '../../lib/now';
import { useNav } from '../../lib/route';
import { OFFICER } from '../../lib/session';

/* ───────────── small marks ───────────── */

/** The flag of Iraq, small, beside the page's name. */
export function Flag() {
  return (
    <svg className="ovx-flag" viewBox="0 0 30 20" aria-hidden="true">
      <rect width="30" height="6.7" fill="#ce1126" />
      <rect y="6.65" width="30" height="6.7" fill="#fff" />
      <rect y="13.3" width="30" height="6.7" fill="#000" />
      <text x="15" y="11.9" fontSize="4.6" textAnchor="middle" fill="#007a3d" fontFamily="Amiri, serif" direction="rtl">
        الله أكبر
      </text>
    </svg>
  );
}

/** A tower crane, for the projects being built. */
export function Crane() {
  return (
    <svg className="ovx-ic-svg" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 44V13M21.5 44V13M15.5 44l6-5.5-6-5.5 6-5.5-6-5.5 6-5.5" />
      <path d="M11 44h15" />
      <path d="M5 13h38M9 17h31l3-4" />
      <path d="M18.5 13V6M18.5 6 7 13M18.5 6 38 13" />
      <path d="M37 17v9" />
      <path d="M35 26h4v2.4a2 2 0 0 1-4 0" />
    </svg>
  );
}

/** A ring that fills with the share paid. */
export function Ring({ v }: { v: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ovx-ic-svg ovx-ring" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r={r} className="track" />
      <circle cx="24" cy="24" r={r} className="fill" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 24 24)" />
    </svg>
  );
}

/** The outline of the country, drawn from the same boundary as the map. */
export function CountryGlyph() {
  const d = useMemo(() => pathFor(makeProjection(24, 24, 1))(COUNTRY) ?? '', []);
  return (
    <svg className="ovx-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ───────────── budget execution ───────────── */

/** Day of the year at each point: the end of July to November, today (9 December) and 31 December. */
const DAY = { jul: 212, aug: 243, sep: 273, oct: 304, nov: 334, today: 343, end: 365 };

/** Paid against plan from July, to today, and where the forecast puts 31 December with its range. */
export function ExecChart({ tip }: { tip: ChartTip }) {
  const { go } = useNav();
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const days = [DAY.jul, DAY.aug, DAY.sep, DAY.oct, DAY.nov, DAY.today];
  const paid = [...MONTHLY.paid.slice(6, 11), MONTHLY.paid[11]];
  const planAt = (d: number) => (d <= DAY.nov ? MONTHLY.plan[6 + days.indexOf(d)] : MONTHLY.plan[10] + ((MONTHLY.plan[11] - MONTHLY.plan[10]) * (d - DAY.nov)) / (DAY.end - DAY.nov));
  const plan = [...days, DAY.end].map(planAt);
  const [lo, likely, hi] = SPEND.yearEnd;

  // the axis side: X() mirrors the plot in Arabic, so the same margins put the labels on the right there
  const L0 = 40;
  const R0 = 16;
  const T0 = 22;
  const B0 = 24;
  const x0 = DAY.jul - 5;
  const x1 = DAY.end + 4;
  const X = (d: number) => {
    const t = (d - x0) / (x1 - x0);
    const px = L0 + t * Math.max(1, w - L0 - R0);
    return AR ? w - px : px;
  };
  const Y = (v: number) => T0 + (1 - (v - 0.3) / 0.7) * Math.max(1, h - T0 - B0);
  const line = (ds: number[], vs: number[]) => ds.map((d, i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(vs[i]).toFixed(1)}`).join('');
  const months = MONTHLY.months;
  const ticks = h - T0 - B0 < 96 ? [0.4, 0.7, 1] : [0.4, 0.6, 0.8, 1];
  const xl = [
    { d: DAY.jul, t: months[6] },
    { d: DAY.aug, t: months[7] },
    { d: DAY.sep, t: months[8] },
    { d: DAY.oct, t: months[9] },
    { d: DAY.nov, t: months[10] },
    { d: DAY.end, t: months[11] },
  ];
  const ptTip = (i: number) => (
    <>
      <b>{i === 5 ? tr('9 Dec 2026 · to date') : `${months[6 + i]} 2026`}</b>
      <TipRow color="var(--ovx-paid)" label={tr('Paid')} value={fmtPct(paid[i], 1)} />
      <TipRow color="var(--text-3)" dashed label={tr('Plan')} value={fmtPct(plan[i], 0)} />
    </>
  );
  return (
    <div className="ovx-exec" ref={ref}>
      {w > 40 && h > 40 && (
        <svg width={w} height={h} role="group" aria-label={tr('Share of the 2026 budget paid by month, against plan')}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={AR ? R0 - 6 : L0 - 6} x2={AR ? w - L0 + 6 : w - R0 + 6} y1={Y(t)} y2={Y(t)} className="grid" />
              <text x={AR ? w - 2 : 2} y={Y(t)} dy="0.35em" className="ylab" textAnchor={AR ? 'end' : 'start'} direction="ltr">
                {fmtPct(t)}
              </text>
            </g>
          ))}
          <line x1={X(DAY.today)} x2={X(DAY.today)} y1={Y(paid[5]) + 6} y2={h - B0 + 2} className="today" />
          {/* the forecast range to 31 December, then the likely line */}
          <path d={`M${X(DAY.today)} ${Y(paid[5])}L${X(DAY.end)} ${Y(hi)}L${X(DAY.end)} ${Y(lo)}Z`} className="band" />
          <path d={line([DAY.today, DAY.end], [paid[5], likely])} className="fc" />
          <path d={line([...days, DAY.end], plan)} className="plan" />
          <path d={line(days, paid)} className="paid" />
          {days.map((d, i) => (
            <circle
              key={d}
              cx={X(d)}
              cy={Y(paid[i])}
              r={i === 5 ? 5 : 3.6}
              className={`pt ${i === 5 ? 'now' : ''}`}
              {...markProps<SVGCircleElement>(tip, () => ptTip(i), { label: `${i === 5 ? tr('To date') : months[6 + i]}: ${fmtPct(paid[i], 1)}`, role: 'img', onSelect: () => go('spending') })}
            />
          ))}
          <g
            className="end"
            {...markProps<SVGGElement>(
              tip,
              () => (
                <>
                  <b>{tr('Forecast paid by 31 December')}</b>
                  <TipRow color="var(--cta)" label={tr('Likely')} value={fmtPct(likely, 0)} />
                  <TipRow label={tr('Range')} value={`${fmtPct(lo, 0)}–${fmtPct(hi, 0)}`} />
                </>
              ),
              { label: `${tr('Forecast paid by 31 December')}: ${fmtPct(likely, 0)}`, role: 'img', onSelect: () => go('spending') },
            )}
          >
            <circle cx={X(DAY.end)} cy={Y(likely)} r={7.5} className="ring" />
            <circle cx={X(DAY.end)} cy={Y(likely)} r={3.6} className="dot" />
          </g>
          <text x={X(DAY.today) + (AR ? 10 : -10)} y={Y(paid[5]) - 10} className="vlab" textAnchor="end">
            {fmtPct(paid[5], 1)}
          </text>
          <text x={X(DAY.end) + (AR ? -6 : 6)} y={Y(hi) - 12} className="vlab fc-lab" textAnchor="end">
            {fmtPct(likely, 0)}
          </text>
          {xl.map((m) => (
            <text key={m.d} x={X(m.d)} y={h - 4} className="xlab" textAnchor="middle">
              {m.t}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}

/* ───────────── allocation by sector ───────────── */

/** The 12 ministries grouped by what their investment builds. */
const SECTORS = [
  { id: 'energy', name: L('Energy', 'الطاقة'), ids: ['moe', 'moo'], c: 'var(--ovx-s1)' },
  { id: 'infra', name: L('Infrastructure', 'البنى التحتية'), ids: ['moch', 'mot', 'moc'], c: 'var(--ovx-s2)' },
  { id: 'social', name: L('Social services', 'الخدمات الاجتماعية'), ids: ['moh', 'moed', 'mohe'], c: 'var(--ovx-s3)' },
  { id: 'agri', name: L('Agriculture & water', 'الزراعة والمياه'), ids: ['mowr', 'moa'], c: 'var(--ovx-s4)' },
  { id: 'other', name: L('Other', 'أخرى'), ids: ['motr', 'moim'], c: 'var(--ovx-s5)' },
];

/** whole percentages that add up to 100 */
function shares(vs: number[]): number[] {
  const t = vs.reduce((a, b) => a + b, 0);
  const raw = vs.map((v) => (v / t) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f);
  for (let k = 0; k < 100 - out.reduce((a, b) => a + b, 0); k++) out[order[k].i]++;
  return out;
}

export function SectorDonut({ tip }: { tip: ChartTip }) {
  const { go } = useNav();
  const [on, setOn] = useState<string | null>(null);
  const rows = SECTORS.map((s) => ({ ...s, v: s.ids.reduce((a, id) => a + (BUDGET.find((b) => b.id === id)?.allocated ?? 0), 0) }));
  const pct = shares(rows.map((r) => r.v));
  const total = rows.reduce((a, r) => a + r.v, 0);
  const R = 50;
  const r0 = 33;
  let a0 = -Math.PI / 2;
  const segs = rows.map((r, i) => {
    const a1 = a0 + (r.v / total) * Math.PI * 2;
    const gap = 0.022;
    const s = a0 + gap / 2;
    const e = a1 - gap / 2;
    const big = e - s > Math.PI ? 1 : 0;
    const p = (rr: number, a: number) => `${(60 + rr * Math.cos(a)).toFixed(2)} ${(60 + rr * Math.sin(a)).toFixed(2)}`;
    const d = `M${p(R, s)}A${R} ${R} 0 ${big} 1 ${p(R, e)}L${p(r0, e)}A${r0} ${r0} 0 ${big} 0 ${p(r0, s)}Z`;
    a0 = a1;
    return { ...r, d, pct: pct[i] };
  });
  const segTip = (s: (typeof segs)[number]) => (
    <>
      <b>{s.name}</b>
      <TipRow label={tr('Allocated')} value={`${iqd(s.v)} · ${s.pct}%`} />
      <p className="tip-p">{s.ids.map((id) => ministryById(id).short).join(AR ? '، ' : ', ')}</p>
    </>
  );
  const tot = iqdParts(total);
  return (
    <div className="ovx-donut">
      <svg viewBox="0 0 120 120" className="ovx-donut-svg" role="group" aria-label={tr('Allocation by sector')}>
        {segs.map((s) => (
          <path
            key={s.id}
            d={s.d}
            style={{ fill: s.c } as CSSProperties}
            className={on && on !== s.id ? 'dim' : ''}
            onMouseOver={() => setOn(s.id)}
            onMouseOut={() => setOn(null)}
            {...markProps<SVGPathElement>(tip, () => segTip(s), { label: `${s.name}: ${s.pct}%`, role: 'img', onSelect: () => go('spending') })}
          />
        ))}
        {/* in Arabic the unit is a word too long for the hole, so it takes the second line */}
        <text x="60" y="58" textAnchor="middle" className="tot" direction="ltr">
          {AR ? tot.v : `${tot.v} ${tot.unit}`}
        </text>
        <text x="60" y="73" textAnchor="middle" className="tot-k">
          {AR ? `${tot.unit} د.ع` : tr('Total')}
        </text>
      </svg>
      <ul className="ovx-key">
        {segs.map((s) => (
          <li key={s.id} className={on === s.id ? 'on' : ''} onMouseEnter={() => setOn(s.id)} onMouseLeave={() => setOn(null)}>
            <i style={{ background: s.c }} />
            <span>{s.name}</span>
            <b className="num">{s.pct}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────────── project portfolio ───────────── */

export function Portfolio({ tip }: { tip: ChartTip }) {
  const { go } = useNav();
  const T = PROJECT_TOTALS;
  const parts = [
    { s: 'onTrack', n: T.onTrack, c: 'var(--ovx-ok)' },
    { s: 'delayed', n: T.delayed, c: 'var(--ovx-warn)' },
    { s: 'stalled', n: T.stalled, c: 'var(--ovx-bad)' },
  ] as const;
  const pct = shares(parts.map((p) => p.n));
  const colTip = (label: string, n: number, extra?: string) => (
    <>
      <b>{label}</b>
      <TipRow label={tr('Projects')} value={`${fmtInt(n)} · ${fmtPct(n / T.active, 1)}`} />
      {extra && <p className="tip-p">{extra}</p>}
    </>
  );
  const R = 44;
  let run = 0;
  const arcs = parts.map((p) => {
    const len = (p.n / T.active) * 100;
    const from = run;
    run += len;
    return { ...p, from, len };
  });
  return (
    <div className="ovx-port ovx-ring">
      <div className="ovx-ring-fig">
        <svg viewBox="0 0 120 120" role="img" aria-label={parts.map((p, i) => `${STATUS_LABEL[p.s]} ${pct[i]}%`).join(', ')}>
          <circle cx="60" cy="60" r={R} className="rg-track" />
          {arcs.map((a, i) => (
            <circle
              key={a.s}
              cx="60"
              cy="60"
              r={R}
              pathLength={100}
              className="rg-arc"
              stroke={a.c}
              strokeDasharray={`${Math.max(a.len - 1.2, 0.5)} 100`}
              strokeDashoffset={-a.from - 0.6}
              transform="rotate(-90 60 60)"
              style={{ '--i': i, color: a.c } as CSSProperties}
              onClick={() => go('projects', null, null, { status: a.s })}
              {...hint(STATUS_LABEL[a.s], [[tr('Projects'), fmtInt(a.n)], [L('Share', 'النسبة'), fmtPct(a.n / T.active, 1)]], L('Click to open these projects', 'انقر لفتح هذه المشاريع'))}
            />
          ))}
        </svg>
        <p className="ovx-ring-mid">
          <b className="num">{fmtInt(T.active)}</b>
          <span>{tr('Projects')}</span>
        </p>
      </div>
      <ul className="ovx-ring-key">
        {parts.map((p, i) => (
          <li key={p.s}>
            <button
              style={{ '--c': p.c } as CSSProperties}
              {...markProps<HTMLButtonElement>(tip, () => colTip(STATUS_LABEL[p.s], p.n), { onSelect: () => go('projects', null, null, { status: p.s }) })}
            >
              <i />
              <span>{STATUS_LABEL[p.s]}</span>
              <small className="num">{fmtInt(p.n)}</small>
              <b className="num">{pct[i]}%</b>
            </button>
          </li>
        ))}
        <li className="also">
          <button
            style={{ '--c': 'var(--ovx-ahead)' } as CSSProperties}
            {...markProps<HTMLButtonElement>(tip, () => colTip(STATUS_LABEL.paidAhead, T.paidAhead, tr('Counted within the three statuses: payments run ahead of the progress seen in imagery.')), {
              onSelect: () => go('projects', null, null, { status: 'paidAhead' }),
            })}
          >
            <i />
            <span>{tr('Paid ahead')}</span>
            <small className="num">{fmtInt(T.paidAhead)}</small>
            <b className="num">{fmtPct(T.paidAhead / T.active, 0)}</b>
          </button>
        </li>
      </ul>
    </div>
  );
}

/* ───────────── the largest gap ───────────── */


/** The price check on the storyline's tender: the recommended bid against the same systems at the median
 *  prices of comparable contracts. A difference to explain before signature, not a loss. */
export function PriceCard() {
  const { go } = useNav();
  const open = () => go('tender', T1162.id, 'bids');
  const max = T1162.bid;
  const rows = [
    { k: 'bid', label: tr('Recommended bid'), v: T1162.bid },
    { k: 'cmp', label: tr('{n} comparable contracts', { n: COMPARABLES.length }), v: T1162.comparable },
  ];
  return (
    <div className="ovx-price">
      <p className="ovx-gap-v num">
        {AR ? (
          <>
            {T1162.above.toFixed(1)} <small>مليار د.ع</small>
          </>
        ) : (
          <>
            <small>IQD</small> {T1162.above.toFixed(1)} <small className="u">bn</small>
          </>
        )}
      </p>
      <p className="ovx-gap-d">{tr('MRI and CT for six hospitals · one bid')}</p>
      <div className="ovx-price-bars" role="img" aria-label={rows.map((r) => `${r.label} ${iqd(r.v)}`).join(', ')}>
        {rows.map((r) => (
          <div key={r.k} className={`ovx-price-row ${r.k}`}>
            <span>{r.label}</span>
            <i style={{ width: `${(r.v / max) * 100}%` }} />
            <b className="num">{r.v.toFixed(1)}</b>
          </div>
        ))}
      </div>
      <button className="ovx-link" onClick={open}>
        {tr('Open the price lines')} <ArrowRight size={15} className="flip" />
      </button>
    </div>
  );
}

/* ───────────── the briefing in full ───────────── */

const AGENT_ICON: Record<AgentId, typeof Bot> = { spending: Banknote, imagery: Satellite, tenders: Gauge, registry: Bot };
const sourceName = (id: string) => SOURCES.find((s) => s.id === id)?.name ?? id;

/** Every item the agents drafted, with its sources; a person leaves out what should not go and approves the rest. */
export function BriefDrawer({ onClose }: { onClose: () => void }) {
  const { go } = useNav();
  const { briefApprovedAt, briefDropped } = useDesk();
  const approved = briefApprovedAt !== null;
  const items = BRIEF_ITEMS.filter((i) => !briefDropped.includes(i.id));
  const drop = (id: string) => desk.set({ briefDropped: [...briefDropped, id] });
  const restore = () => desk.set({ briefDropped: [] });
  const approve = () => desk.set({ briefApprovedAt: demoNow() });
  const n = BUDGET.length;
  return (
    <Drawer
      className="preview bd"
      label={tr('Morning briefing')}
      title={tr('Morning briefing')}
      head={approved ? <span className="ob-state sent"><CircleCheck size={13} /> {tr('Sent')}</span> : <span className="ob-state">{tr('Awaiting approval')}</span>}
      onClose={onClose}
      foot={
        approved ? (
          <p className="bd-done">
            <CircleCheck size={15} />
            <span>{tr('Approved by {who} at {t} and sent to {n} ministries.', { who: OFFICER.name, t: baghdadTime(new Date(briefApprovedAt!)).time, n })}</span>
          </p>
        ) : (
          <div className="bd-act">
            <button className="btn primary" onClick={approve} disabled={!items.length}>
              <ShieldCheck size={15} /> {tr('Approve and send')}
            </button>
            <span className="bd-to">
              {AR ? `إلى ${n} وزارة` : `To ${n} ministries`}
              {briefDropped.length > 0 && (
                <>
                  {' · '}
                  <button className="ob-restore" onClick={restore}>
                    {AR ? `إعادة ${arCount(briefDropped.length, 'بند واحد', 'بندين', 'بنود', 'بنداً')}` : `Restore ${briefDropped.length} ${briefDropped.length === 1 ? 'item' : 'items'}`}
                  </button>
                </>
              )}
            </span>
          </div>
        )
      }
    >
      <p className="bd-by">{tr('Prepared by {n} agents at {t}', { n: AGENTS.length, t: '06:40' })}</p>
      <ul className="bd-agents">
        {AGENTS.map((a) => {
          const I = AGENT_ICON[a.id];
          return (
            <li key={a.id}>
              <I size={15} />
              <span>
                <b>{a.name}</b>
                <small>{a.did}</small>
              </span>
              <bdi className="num">{a.ran}</bdi>
            </li>
          );
        })}
      </ul>
      <ol className="bd-items">
        {items.map((i) => (
          <li key={i.id}>
            <div className="bd-item">
              <b>{i.head}</b>
              <p>{i.text}</p>
              <span className="bd-src">
                <span>{i.sources.map(sourceName).join(' · ')}</span>
                <button
                  className="ovx-link"
                  onClick={() => {
                    onClose();
                    go(i.to.tab, i.to.id ?? null, i.to.sub ?? null, i.to.q);
                  }}
                >
                  {i.open} <ArrowRight size={13} className="flip" />
                </button>
              </span>
            </div>
            {!approved && (
              <button className="bd-drop" onClick={() => drop(i.id)} aria-label={tr('Leave out: {t}', { t: i.head })} title={tr('Leave out of the briefing')}>
                <X size={14} />
              </button>
            )}
          </li>
        ))}
      </ol>
    </Drawer>
  );
}
