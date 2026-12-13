import { useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRight, ArrowUp, Banknote, BookOpen, Building2, ChevronDown, CircleCheck, Coins, Droplet, Factory, GraduationCap, HeartPulse, Landmark, Layers, Package, PenLine, RadioTower, ReceiptText,
  Satellite, ScanSearch, ShieldAlert, Sparkles, TrainFront, TrendingDown, TriangleAlert, Users, Waves, Wheat, Workflow, Zap,
} from 'lucide-react';
import { IraqMap, MAP_STEPS } from '../components/IraqMap';
import { Money, useSize, useTip } from '../components/ui';
import { BuiltWithButton } from '../components/BuiltWith';
import { BarHead } from '../components/BarHead';
import { hint } from '../components/HoverTip';
import { TipRow, useChartTip } from '../components/charts/tip';
import { BRIEF_ITEMS } from '../data/briefing';
import { govById } from '../data/governorates';
import { ministryById, TOTALS } from '../data/ministries';
import { BUDGET, GOV_PROJECTS, MONTHLY, PROJECT_TOTALS, PROJECTS, SPEND, STATUS_LABEL, type Project, type ProjectStatus } from '../data/spend';
import { fitView, projectionAt } from '../lib/geo';
import { baghdadTime, fmtInt, fmtPct, iqd, iqdParts, usd, type Severity } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { useDesk } from '../lib/desk';
import { useNav, type Query } from '../lib/route';
import { STAGE_SPLIT, TENDERS } from '../data/tenders';

const AWARD = STAGE_SPLIT.find((x) => x.id === 'award')!;
import { T1162 } from '../data/imaging';
import { BriefDrawer, CountryGlyph, Crane, ExecChart, Flag, Portfolio, PriceCard, Ring, SectorDonut } from './overview/parts';

const SEV: Record<ProjectStatus, Severity> = { stalled: 'critical', paidAhead: 'high', delayed: 'medium', onTrack: 'low' };
type Layer = 'status' | 'late' | 'count';
type Measure = 'paid' | 'forecast';

/** one line icon per ministry, in the colour of the accents */
const MIN_ICON: Record<string, typeof Zap> = {
  moo: Droplet, motr: Package, moe: Zap, moch: Building2, mowr: Waves, moh: HeartPulse, moed: BookOpen, mot: TrainFront, mohe: GraduationCap, moa: Wheat, moc: RadioTower, moim: Factory,
};
/** the seven largest budgets, which hold most of the money */
const TOP7 = [...BUDGET].sort((a, b) => b.allocated - a.allocated).slice(0, 7);
const BRIEF_ICON: Record<string, typeof Zap> = { imaging: Workflow, clause: ScanSearch, forecast: TrendingDown, stalled: TriangleAlert, prices: ReceiptText, matching: Users };

/** The national picture: where the 2026 investment budget stands, what imagery shows of the projects it pays
 *  for, and the briefing the agents prepared overnight for a person to approve. */
export function Overview({ q }: { q: Query }) {
  const { go } = useNav();
  const { briefApprovedAt, briefDropped } = useDesk();
  const [layer, setLayer] = useState<Layer>('status');
  const [measure, setMeasure] = useState<Measure>('paid');
  const [sel, setSel] = useState<string | null>(q.p && PROJECTS.some((p) => p.id === q.p) ? q.p : null);
  const [hover, setHover] = useState<string | null>(null);
  const [hiSev, setHiSev] = useState<Severity | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);
  const tip = useTip();
  const ctip = useChartTip();

  /* ── the map: fitted to the middle of the page, beside the column that carries its controls and legend ── */
  const [mapRef, box] = useSize<HTMLDivElement>();
  const [sideRef, side] = useSize<HTMLDivElement>();
  // the land does not reach the top of the legend's corner in the north-east, so in English the map may run under it; in Arabic the
  // legend sits on the west, where the border with Jordan and Syria does reach it, and with a shaded layer the legend is taller
  const gutter = side.w ? (AR || layer !== 'status' ? side.w + 16 : side.w * 0.66) : 0;
  const pad: [number, number, number, number] = AR ? [6, 8, 6, gutter + 8] : [6, gutter + 8, 6, 8];
  const kmBar = useMemo(() => {
    if (box.w < 60 || box.h < 60) return null;
    const P = projectionAt(fitView(box.w, box.h, pad));
    const perDeg = Math.abs((P([45, 33.3]) as [number, number])[0] - (P([44, 33.3]) as [number, number])[0]);
    const pxPerKm = perDeg / (111.32 * Math.cos((33.3 * Math.PI) / 180));
    const room = Math.max(60, side.w - 34);
    const max = [400, 300, 200, 100].find((k) => k * pxPerKm <= room) ?? 100;
    const ticks = [0, max / 2, max];
    return { w: max * pxPerKm, ticks, max };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.w, box.h, side.w, layer]);

  const measureOf = (id: string) => {
    const g = GOV_PROJECTS[id];
    if (!g) return 0;
    return layer === 'late' ? (g.delayed + g.stalled) / g.projects : g.projects;
  };
  const all = Object.keys(GOV_PROJECTS).map(measureOf);
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const values = layer === 'status' ? undefined : Object.fromEntries(Object.keys(GOV_PROJECTS).map((id) => [id, ((measureOf(id) - lo) / (hi - lo || 1)) * 0.999]));
  const fmtMeasure = (v: number) => (layer === 'late' ? fmtPct(v, 0) : fmtInt(v));

  const pins = PROJECTS.map((p) => ({ id: p.id, lon: p.lon, lat: p.lat, sev: SEV[p.status], title: p.title, sub: `${ministryById(p.ministry).short} · ${STATUS_LABEL[p.status]}` }));
  const projTip = (p: Project) => (
    <>
      <b>{p.title}</b>
      <TipRow label={tr('Status')} value={STATUS_LABEL[p.status]} />
      <TipRow label={tr('Paid')} value={fmtPct(p.paid)} />
      <TipRow label={tr('Seen in imagery')} value={fmtPct(p.built)} />
      <TipRow label={tr('Contract value')} value={iqd(p.value)} />
    </>
  );
  const govTip = (id: string) => {
    const g = govById(id);
    const d = GOV_PROJECTS[id];
    if (!g || !d) return null;
    return (
      <>
        <b>{g.name}</b>
        <TipRow label={tr('Active projects')} value={fmtInt(d.projects)} on={layer === 'count'} />
        <TipRow label={tr('Delayed or stalled')} value={`${fmtInt(d.delayed + d.stalled)} · ${fmtPct((d.delayed + d.stalled) / d.projects)}`} on={layer === 'late'} />
        <TipRow label={tr('Stalled')} value={fmtInt(d.stalled)} />
        <TipRow label={tr('Paid ahead of works')} value={fmtInt(d.paidAhead)} />
      </>
    );
  };
  const T = PROJECT_TOTALS;
  const statusRows = [
    { s: 'onTrack' as const, n: T.onTrack },
    { s: 'delayed' as const, n: T.delayed },
    { s: 'stalled' as const, n: T.stalled },
  ];

  /* ── the four headline figures; each opens what it counts ── */
  const paidShare = SPEND.paid / SPEND.allocated;
  const unspent = SPEND.allocated * (1 - SPEND.yearEnd[1]);
  const kpis = [
    {
      k: 'budget', icon: Landmark, c: 'var(--k-blue)',
      label: L('2026 investment budget', 'الموازنة الاستثمارية 2026'),
      value: <Money bn={SPEND.allocated} />,
      chip: L(`${BUDGET.length} ministries`, `${BUDGET.length} وزارة`),
      tip: <><b>{tr('2026 investment budget')}</b><TipRow label={tr('Allocated')} value={iqd(SPEND.allocated)} /><TipRow label={tr('In US dollars')} value={usd(SPEND.allocated)} /></>,
      go: () => go('spending'),
    },
    {
      k: 'paid', icon: Banknote, c: 'var(--k-teal)',
      label: L('Paid so far', 'المصروف حتى الآن'),
      value: fmtPct(paidShare, 1),
      chip: L(`plan ${fmtPct(PLAN_TODAY, 0)}`, `الخطة ${fmtPct(PLAN_TODAY, 0)}`),
      tip: <><b>{tr('Paid so far')}</b><TipRow label={tr('Paid')} value={tr('{v} of {t}', { v: iqd(SPEND.paid), t: iqd(SPEND.allocated) })} /><TipRow label={tr('Plan for today')} value={fmtPct(PLAN_TODAY, 1)} /></>,
      go: () => go('spending'),
    },
    {
      k: 'flagged', icon: ShieldAlert, c: 'var(--k-amber)',
      label: L('In contracts flagged by AI', 'في عقود عليها ملاحظات'),
      value: <Money bn={TOTALS.flaggedValue} />,
      chip: L(`${fmtInt(TOTALS.flagged)} tenders`, `${fmtInt(TOTALS.flagged)} مناقصة`),
      tip: <><b>{L('Flagged contracts', 'عقود عليها ملاحظات')}</b><TipRow label={L('Tenders checked', 'مناقصات دُقّقت')} value={fmtInt(TOTALS.tenders)} /><TipRow label={L('Flagged', 'عليها ملاحظات')} value={fmtInt(TOTALS.flagged)} /></>,
      go: () => go('tender'),
    },
    {
      k: 'stop', icon: PenLine, c: 'var(--k-red)',
      label: L('Can be stopped before signing', 'يمكن إيقافه قبل التوقيع'),
      value: <Money bn={AWARD.value} />,
      chip: L(`${AWARD.n} tenders`, `${AWARD.n} مناقصة`),
      tip: <><b>{L('Awaiting signature', 'بانتظار التوقيع')}</b><TipRow label={L('Flagged, not yet signed', 'عليها ملاحظات ولم توقَّع')} value={fmtInt(AWARD.n)} /><TipRow label={L('Value', 'القيمة')} value={iqd(AWARD.value)} /></>,
      go: () => go('tender', null, null, { status: 'award' }),
    },
    {
      k: 'ahead', icon: Satellite, c: 'var(--k-violet)',
      label: L('Paid for work not seen on site', 'مدفوع لعمل لم يُرَ في الموقع'),
      value: <Money bn={T.paidAheadValue} />,
      chip: L(`${fmtInt(T.paidAhead)} projects`, `${fmtInt(T.paidAhead)} مشروعاً`),
      tip: <><b>{L('Paid ahead of the work', 'صرف يسبق العمل')}</b><TipRow label={L('Projects', 'المشاريع')} value={fmtInt(T.paidAhead)} /><TipRow label={L('Checked from', 'مصدر التحقق')} value={L('satellite images', 'الصور الفضائية')} /></>,
      go: () => go('projects', null, null, { status: 'paidAhead' }),
    },
  ];

  /* ── what needs attention today: one item each for spending, a contract, and the projects ── */
  const slow = [...BUDGET].sort((a, b) => a.yearEnd[1] - b.yearEnd[1]).slice(0, 2).map((b) => ministryById(b.id).short);
  const attention = [
    {
      id: 'imaging', icon: ReceiptText, tone: 'bad',
      head: tr('MRI and CT contract priced 42% above similar contracts'),
      text: tr('IQD 64.2 bn, one bidder, six hospitals. Due to be signed on 15 December.'),
      go: () => go('tender', T1162.id),
    },
    {
      id: 'ahead', icon: TriangleAlert, tone: 'warn',
      head: tr('{n} projects paid ahead of the work on site', { n: fmtInt(T.paidAhead) }),
      text: tr('{v} paid for work not yet seen in satellite images.', { v: iqd(T.paidAheadValue) }),
      go: () => go('projects', null, null, { status: 'paidAhead' }),
    },
    {
      id: 'unspent', icon: TrendingDown, tone: 'warn',
      head: tr('{v} of the budget may go unspent', { v: iqd(unspent) }),
      text: tr('Forecast {f} paid by 31 December. {a} and {b} are furthest behind.', { f: fmtPct(SPEND.yearEnd[1], 0), a: slow[0], b: slow[1] }),
      go: () => go('spending'),
    },
  ];

  /* ── spending by ministry ── */
  const mv = (b: (typeof BUDGET)[number]) => (measure === 'paid' ? b.paid / b.allocated : b.yearEnd[1]);
  const rows = [...TOP7].sort((a, b) => mv(b) - mv(a));

  /* ── the briefing: three rows here, every item in the drawer ── */
  const approved = briefApprovedAt !== null;
  const items = BRIEF_ITEMS.filter((i) => !briefDropped.includes(i.id));

  return (
    <div className="view ovx">
      {/* ── the page's name and the four figures ── */}
      <header className="h14">
        <BarHead
          title={L('Where is public money at risk?', 'أين يتعرّض المال العام للخطر؟')}
          sub={L('2026 investment budget · checked every night · Wed 9 Dec 2026', 'الموازنة الاستثمارية 2026 · تدقيق كل ليلة · الأربعاء 9 كانون الأول 2026')}
        />
        <section className="ks14" aria-label={tr('National figures')}>
          {kpis.map((k) => (
            <button
              key={k.k}
              style={{ ['--kc' as string]: k.c }}
              onClick={k.go}
              onMouseEnter={(e) => ctip.over(e.currentTarget, k.tip)}
              onMouseLeave={ctip.hide}
              onFocus={(e) => ctip.over(e.currentTarget, k.tip)}
              onBlur={ctip.hide}
            >
              <span className="ks14-ic" aria-hidden="true">
                <k.icon size={21} strokeWidth={1.8} />
              </span>
              <span className="ks14-t">
                <span className="ks14-v num">
                  {k.value}
                  <span className="ks14-chip">{k.chip}</span>
                </span>
                <span className="ks14-l">{k.label}</span>
              </span>
            </button>
          ))}
        </section>
      </header>

      {/* ── by ministry · the country · the briefing ── */}
      <div className="ovx-mid">
        <section className="ovx-glass ovx-panel ovx-min" aria-labelledby="ovx-min-h">
          <header className="ovx-ph">
            <h2 id="ovx-min-h">{tr('Spending by ministry')}</h2>
            <label className="ovx-pick">
              <select value={measure} onChange={(e) => setMeasure(e.target.value as Measure)} aria-label={tr('Measure')}>
                <option value="paid">{tr('Paid to date')}</option>
                <option value="forecast">{tr('Forecast, 31 Dec')}</option>
              </select>
              <ChevronDown size={15} />
            </label>
          </header>
          <ul className="ovx-bars">
            {rows.map((b) => {
              const m = ministryById(b.id);
              const I = MIN_ICON[b.id] ?? Building2;
              const v = mv(b);
              const node = (
                <>
                  <b>{m.name}</b>
                  <TipRow label={tr('Allocated')} value={iqd(b.allocated)} />
                  <TipRow label={tr('Paid')} value={`${iqd(b.paid)} · ${fmtPct(b.paid / b.allocated)}`} on={measure === 'paid'} />
                  <TipRow label={tr('Forecast by 31 December')} value={`${fmtPct(b.yearEnd[1])} (${fmtPct(b.yearEnd[0])}–${fmtPct(b.yearEnd[2])})`} on={measure === 'forecast'} />
                </>
              );
              return (
                <li key={b.id}>
                  <button
                    onClick={() => go('spending', null, null, { m: b.id })}
                    onMouseEnter={(e) => ctip.beside(e.currentTarget, node)}
                    onMouseLeave={ctip.hide}
                    onFocus={(e) => ctip.beside(e.currentTarget, node)}
                    onBlur={ctip.hide}
                  >
                    <I className="ovx-min-ic" size={19} strokeWidth={1.6} />
                    <span className="ovx-min-n">{m.short}</span>
                    <span className="ovx-track">
                      <i style={{ width: `${v * 100}%` }} />
                    </span>
                    <b className="num">{fmtPct(v)}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="ovx-map">
          <div className="ovx-map-box" ref={mapRef}>
            {box.w > 60 && box.h > 60 && (
              <IraqMap
                w={box.w}
                h={box.h}
                pad={pad}
                values={values}
                tone={layer === 'late' ? 'gold' : 'grey'}
                hiSev={hiSev}
                pins={pins}
                dots
                capital
                selected={sel}
                onSelect={(id) => {
                  setSel(id);
                  go('projects', id);
                }}
                hoverGov={hover}
                onHoverGov={(id, p) => {
                  setHover(id);
                  const node = id ? govTip(id) : null;
                  if (!node || !p) return tip.hide();
                  tip.show(p, node);
                }}
                onHoverPin={(id, p) => {
                  const pr = id ? PROJECTS.find((x) => x.id === id) : null;
                  if (!pr || !p) return tip.hide();
                  setHover(null);
                  tip.show(p, projTip(pr));
                }}
              />
            )}
          </div>
          <div className="ovx-map-side" ref={sideRef}>
            <label className="ovx-glass ovx-layer">
              <Layers size={17} strokeWidth={1.7} />
              <select value={layer} onChange={(e) => setLayer(e.target.value as Layer)} aria-label={tr('Map layer')}>
                <option value="status">{tr('Projects by status')}</option>
                <option value="late">{tr('Delayed or stalled')}</option>
                <option value="count">{tr('Active projects')}</option>
              </select>
              <ChevronDown size={15} />
            </label>
            <div className={`ovx-glass ovx-legend ${hiSev ? 'is-hi' : ''}`}>
              {layer !== 'status' && (
                <div className={`ovx-ramp tone-${layer === 'late' ? 'gold' : 'grey'}`}>
                  <span className="k">{layer === 'late' ? tr('Share delayed or stalled, by governorate') : tr('Active projects, by governorate')}</span>
                  <span className="steps">
                    {MAP_STEPS.map((o, i) => (
                      <i key={i} style={{ '--o': o } as CSSProperties} title={`${fmtMeasure(lo + ((hi - lo) * i) / 4)} – ${fmtMeasure(lo + ((hi - lo) * (i + 1)) / 4)}`} />
                    ))}
                  </span>
                  <span className="ends num">
                    <bdi>{fmtMeasure(lo)}</bdi>
                    <bdi>{fmtMeasure(hi)}</bdi>
                  </span>
                </div>
              )}
              <ul className="ovx-status">
                {statusRows.map((r) => (
                  <li
                    key={r.s}
                    className={`${SEV[r.s]} ${hiSev === SEV[r.s] ? 'on' : ''}`}
                    tabIndex={0}
                    onMouseEnter={() => setHiSev(SEV[r.s])}
                    onMouseLeave={() => setHiSev(null)}
                    onFocus={() => setHiSev(SEV[r.s])}
                    onBlur={() => setHiSev(null)}
                  >
                    <i />
                    <span>{STATUS_LABEL[r.s]}</span>
                    <b className="num">{fmtInt(r.n)}</b>
                  </li>
                ))}
                <li className="total" onClick={() => go('projects')} {...hint(tr('Total'), [L('Active projects in the 2026 investment budget.', 'المشاريع القائمة في الموازنة الاستثمارية 2026.')], L('Click to open Projects', 'انقر لفتح المشاريع'))}>
                  <span>{tr('Total')}</span>
                  <b className="num">{fmtInt(T.active)}</b>
                </li>
                <li
                  className={`also high ${hiSev === 'high' ? 'on' : ''}`}
                  tabIndex={0}
                  onMouseEnter={() => setHiSev('high')}
                  onMouseLeave={() => setHiSev(null)}
                  onFocus={() => setHiSev('high')}
                  onBlur={() => setHiSev(null)}
                >
                  <i />
                  <span>{tr('Of which paid ahead')}</span>
                  <b className="num">{fmtInt(T.paidAhead)}</b>
                </li>
              </ul>
            </div>
          </div>
          <div className="ovx-corner">
            <p className="ovx-dots-note">{tr('Dots: {n} sample projects', { n: PROJECTS.length })}</p>
          {kmBar && (
            <div className="ovx-scale" aria-hidden="true">
              <div className="ovx-scale-l" style={{ width: kmBar.w }}>
                {kmBar.ticks.map((t) => (
                  <span key={t} style={{ left: `${(t / kmBar.max) * 100}%` } as CSSProperties}>
                    {t === kmBar.max ? `${t} ${tr('km')}` : t}
                  </span>
                ))}
              </div>
              <div className="ovx-scale-bar" style={{ width: kmBar.w }}>
                {kmBar.ticks.map((t) => (
                  <i key={t} style={{ left: `${(t / kmBar.max) * 100}%` } as CSSProperties} />
                ))}
              </div>
            </div>
          )}
          </div>
          {tip.el}
        </div>

        <section className="ovx-glass ovx-panel ovx-brief" aria-labelledby="ovx-brief-h" data-tour="overview-brief">
          <header className="ovx-ph">
            <Sparkles className="ovx-spark" size={26} strokeWidth={1.5} />
            <h2 id="ovx-brief-h">{tr('Needs attention today')}</h2>
          </header>
          <p className="ovx-brief-by">{L('Picked out by AI from last night’s data.', 'اختارها الذكاء الاصطناعي من بيانات الليلة الماضية.')}</p>
          <ul className="ovx-ins">
            {attention.map((i) => (
              <li key={i.id}>
                <button onClick={i.go}>
                  <span className={`ovx-ins-ic is-${i.tone}`}>
                    <i.icon size={20} strokeWidth={1.7} />
                  </span>
                  <span className="ovx-ins-t">
                    <b>{i.head}</b>
                    <span>{i.text}</span>
                  </span>
                  <ArrowRight size={18} className="flip ovx-ins-go" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* ── four ways into the year: through time, by sector, by status, and the price check before a signature ── */}
      <div className="ovx-low is-three">
        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-exec-h">
          <header className="ovx-ph">
            <h2 id="ovx-exec-h">{tr('Will the budget be spent?')}</h2>
            <button className="ovx-link" onClick={() => go('spending')}>
              {tr('Try a what-if')} <ArrowRight size={14} className="flip" />
            </button>
          </header>
          <BudgetBullet />
        </section>

        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-port-h">
          <header className="ovx-ph">
            <h2 id="ovx-port-h">{tr('Are projects on track?')}</h2>
            <button className="ovx-link" onClick={() => go('projects')}>
              {tr('Projects')} <ArrowRight size={14} className="flip" />
            </button>
          </header>
          <Portfolio tip={ctip} />
        </section>

        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-gap-h" data-tour="overview-price">
          <header className="ovx-ph">
            <h2 id="ovx-gap-h">{tr('Contracts to check before signing')}</h2>
            <button className="ovx-link" onClick={() => go('tender')}>
              {tr('Tenders')} <ArrowRight size={14} className="flip" />
            </button>
          </header>
          <ToCheck />
        </section>
      </div>

      {ctip.el}
      {briefOpen && <BriefDrawer onClose={() => setBriefOpen(false)} />}
    </div>
  );
}

/** the plan agreed with the Ministry of Finance, as it stands on 9 December */
const PLAN_TODAY = MONTHLY.plan[10] + ((MONTHLY.plan[11] - MONTHLY.plan[10]) * 9) / 31;

/** A half dial for the year: paid so far, where the forecast says it will end, and where the plan says it should be today. */
function BudgetBullet() {
  const { go } = useNav();
  const open = () => go('spending');
  const WHATIF = L('Click to try a what-if', 'انقر لتجربة سيناريو');
  const paid = SPEND.paid / SPEND.allocated;
  const [lo, mid, hi] = SPEND.yearEnd;
  const R = 82;
  const at = (v: number, r: number) => [100 + r * Math.cos(Math.PI * (1 - v)), 100 - r * Math.sin(Math.PI * (1 - v))];
  const [x1, y1] = at(PLAN_TODAY, R - 15);
  const [x2, y2] = at(PLAN_TODAY, R + 15);
  const arc = `M${100 - R} 100A${R} ${R} 0 0 1 ${100 + R} 100`;
  return (
    <div className="ovx-dial">
      <div
        className="ovx-dial-fig"
        role="button"
        tabIndex={0}
        aria-label={`${fmtPct(paid, 1)} ${tr('Paid so far')}. ${tr('Likely by 31 Dec')} ${fmtPct(mid, 0)}. ${tr('Plan for today')} ${fmtPct(PLAN_TODAY, 0)}`}
        onClick={open}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open())}
        {...hint(L('2026 investment budget', 'الموازنة الاستثمارية 2026'), [[tr('Paid so far'), fmtPct(paid, 1)], [tr('Likely by 31 Dec'), `${fmtPct(mid, 0)} (${fmtPct(lo, 0)} – ${fmtPct(hi, 0)})`], [tr('Plan for today'), fmtPct(PLAN_TODAY, 0)]], WHATIF)}
      >
        <svg viewBox="0 0 200 112" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <defs>
            <linearGradient id="ovx-dial-g" gradientUnits="userSpaceOnUse" x1={100 - R} y1="0" x2={100 + R} y2="0">
              <stop offset="0" stopColor="#9af3cb" />
              <stop offset="0.55" stopColor="#4fe0a0" />
              <stop offset="1" stopColor="#2aa97c" />
            </linearGradient>
          </defs>
          <path d={arc} pathLength={100} className="dl-track" />
          <path d={arc} pathLength={100} className="dl-range" strokeDasharray={`0 ${lo * 100} ${(hi - lo) * 100} 100`} />
          <path d={arc} pathLength={100} className="dl-fore" strokeDasharray={`${mid * 100} 100`} />
          <path d={arc} pathLength={100} className="dl-paid" stroke="url(#ovx-dial-g)" strokeDasharray={`${paid * 100} 100`} style={{ '--len': paid * 100 } as CSSProperties} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} className="dl-plan" />
        </svg>
        <p className="ovx-dial-mid">
          <b className="num">{fmtPct(paid, 1)}</b>
          <span>{tr('Paid so far')}</span>
        </p>
      </div>
      <dl className="ovx-dial-key">
        <div onClick={open} {...hint(tr('Paid so far'), [[L('Paid', 'المصروف'), iqd(SPEND.paid)], [L('Of', 'من أصل'), iqd(SPEND.allocated)], L('Payments recorded up to 9 December.', 'المدفوعات المسجّلة حتى 9 كانون الأول.')], WHATIF)}>
          <dt><i className="k-paid" />{tr('Paid so far')}</dt>
          <dd className="num">{fmtPct(paid, 1)}</dd>
        </div>
        <div onClick={open} {...hint(tr('Likely by 31 Dec'), [[L('Range', 'المدى'), `${fmtPct(lo, 0)} – ${fmtPct(hi, 0)}`], L('Projected from this year’s monthly payments.', 'توقّع مبني على مدفوعات هذه السنة شهراً بشهر.')], WHATIF)}>
          <dt><i className="k-fore" />{tr('Likely by 31 Dec')}</dt>
          <dd className="num">{fmtPct(mid, 0)}</dd>
        </div>
        <div onClick={open} {...hint(tr('Plan for today'), [L('Where the spending plan puts 9 December.', 'موضع 9 كانون الأول في خطة الصرف.')], WHATIF)}>
          <dt><i className="k-plan" />{tr('Plan for today')}</dt>
          <dd className="num">{fmtPct(PLAN_TODAY, 0)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** The tenders with the highest scores that are still waiting for a signature. */
function ToCheck() {
  const { go } = useNav();
  const rows = TENDERS.filter((t) => t.preSignature).sort((a, b) => b.score - a.score).slice(0, 3);
  return (
    <ul className="ovx-check">
      {rows.map((t) => (
        <li key={t.id}>
          <button onClick={() => go('tender', t.id)}>
            <b className="num ovx-check-s">{t.score}</b>
            <span className="ovx-check-t">
              <span>{t.title}</span>
              <small>{t.lead}</small>
            </span>
            <span className="num ovx-check-v">{iqd(t.value)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
