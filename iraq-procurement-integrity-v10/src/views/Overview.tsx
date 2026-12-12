import { useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRight, ArrowUp, BookOpen, Building2, ChevronDown, CircleCheck, Coins, Droplet, Factory, GraduationCap, HeartPulse, Layers, Package, RadioTower, ReceiptText,
  ScanSearch, Sparkles, TrainFront, TrendingDown, TriangleAlert, Users, Waves, Wheat, Workflow, Zap,
} from 'lucide-react';
import { IraqMap, MAP_STEPS } from '../components/IraqMap';
import { Money, useSize, useTip } from '../components/ui';
import { BuiltWithButton } from '../components/BuiltWith';
import { TipRow, useChartTip } from '../components/charts/tip';
import { BRIEF_ITEMS } from '../data/briefing';
import { govById } from '../data/governorates';
import { ministryById } from '../data/ministries';
import { BUDGET, GOV_PROJECTS, MONTHLY, PROJECT_TOTALS, PROJECTS, SPEND, STATUS_LABEL, type Project, type ProjectStatus } from '../data/spend';
import { fitView, projectionAt } from '../lib/geo';
import { baghdadTime, fmtInt, fmtPct, iqd, iqdParts, usd, type Severity } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { useDesk } from '../lib/desk';
import { useNav, type Query } from '../lib/route';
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
  const decPts = (MONTHLY.paid[11] - MONTHLY.paid[10]) * 100;
  const budget = iqdParts(SPEND.allocated);
  const kpis = [
    {
      k: 'budget',
      icon: <Coins className="ovx-ic-svg" strokeWidth={1.4} />,
      value: AR ? <Money bn={SPEND.allocated} /> : <><span className="cur">IQD</span> {budget.v} {budget.unit}</>,
      label: tr('Investment budget'),
      tip: <><b>{tr('2026 investment budget')}</b><TipRow label={tr('Allocated')} value={iqd(SPEND.allocated)} /><TipRow label={tr('In US dollars')} value={usd(SPEND.allocated)} /><TipRow label={tr('Ministries')} value={BUDGET.length} /></>,
      go: () => go('spending'),
    },
    {
      k: 'paid',
      icon: <Ring v={paidShare} />,
      value: <span className="gold">{fmtPct(paidShare, 1)}</span>,
      chip: <span className="ovx-chip up"><ArrowUp size={13} strokeWidth={2.4} /> {tr('+{n} pts', { n: decPts.toFixed(1) })}</span>,
      label: tr('Paid to date'),
      tip: <><b>{tr('Paid to date')}</b><TipRow label={tr('Paid')} value={tr('{v} of {t}', { v: iqd(SPEND.paid), t: iqd(SPEND.allocated) })} /><TipRow label={tr('Change')} value={tr('+{n} points in December', { n: decPts.toFixed(1) })} /></>,
      go: () => go('spending'),
    },
    {
      k: 'active',
      icon: <Crane />,
      value: fmtInt(T.active),
      label: tr('Active projects'),
      tip: <><b>{tr('Active projects')}</b><TipRow label={tr('Checked from imagery this month')} value={fmtInt(T.imaged)} /><TipRow label={tr('Paid ahead of progress seen')} value={fmtInt(T.paidAhead)} /></>,
      go: () => go('projects'),
    },
    {
      k: 'stalled',
      icon: <span className="ovx-warn-ic"><TriangleAlert strokeWidth={1.7} /></span>,
      value: <span className="bad">{fmtInt(T.stalled)}</span>,
      label: tr('Stalled projects'),
      tip: <><b>{tr('Stalled projects')}</b><TipRow label={tr('This week')} value={tr('+{n} this week', { n: 3 })} /><TipRow label={tr('No change on site')} value={tr('90 days or more')} /></>,
      go: () => go('projects', null, null, { status: 'stalled' }),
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
      <header className="ovx-head">
        <div className="ovx-title">
          <p className="ovx-eyebrow">
            <Flag />
            {tr('National overview')}
          </p>
          <h1>{tr('Public investment across Iraq')}</h1>
          <p className="ovx-lede">{tr('The 2026 investment budget, the projects it pays for and what needs review, across ministries and governorates.')}</p>
        </div>
        <section className="ovx-kpis" aria-label={tr('National figures')} data-tour="overview-figures">
          {kpis.map((k) => (
            <button
              key={k.k}
              className={`ovx-glass ovx-kpi k-${k.k}`}
              onClick={k.go}
              onMouseEnter={(e) => ctip.over(e.currentTarget, k.tip)}
              onMouseLeave={ctip.hide}
              onFocus={(e) => ctip.over(e.currentTarget, k.tip)}
              onBlur={ctip.hide}
            >
              <span className="ovx-kpi-ic">{k.icon}</span>
              <span className="ovx-kpi-t">
                <span className="ovx-kpi-v num">
                  {k.value}
                  {k.chip}
                </span>
                <span className="ovx-kpi-l">{k.label}</span>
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
                <li className="total">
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

        <section className={`ovx-glass ovx-panel ovx-brief ${approved ? 'is-sent' : ''}`} aria-labelledby="ovx-brief-h" data-tour="overview-brief">
          <header className="ovx-ph">
            <Sparkles className="ovx-spark" size={26} strokeWidth={1.5} />
            <h2 id="ovx-brief-h">{tr('Morning briefing')}</h2>
            <span className={`ovx-time ${approved ? 'sent' : ''}`}>
              {approved ? (
                <>
                  <CircleCheck size={14} /> {tr('Sent at {t}', { t: baghdadTime(new Date(briefApprovedAt!)).time })}
                </>
              ) : (
                tr('Today, {t}', { t: '06:40' })
              )}
            </span>
          </header>
          <p className="ovx-brief-by">
            {approved ? tr('Approved and sent to {n} ministries.', { n: BUDGET.length }) : <>{tr('Drafted overnight by 4 agents.')} <b>{tr('Waiting for your approval.')}</b></>}
          </p>
          <ul className="ovx-ins">
            {items.slice(0, 3).map((i) => {
              const I = BRIEF_ICON[i.id] ?? Sparkles;
              return (
                <li key={i.id}>
                  <button onClick={() => go(i.to.tab, i.to.id ?? null, i.to.sub ?? null, i.to.q)}>
                    <span className="ovx-ins-ic">
                      <I size={22} strokeWidth={1.6} />
                    </span>
                    <span className="ovx-ins-t">
                      <b>{i.head}</b>
                      <span>{i.short}</span>
                    </span>
                    <ArrowRight size={18} className="flip ovx-ins-go" />
                  </button>
                </li>
              );
            })}
          </ul>
          <button className="ovx-cta" onClick={() => setBriefOpen(true)}>
            <Sparkles size={20} strokeWidth={1.6} />
            <span>{approved ? tr('Open the sent briefing') : tr('Review full briefing')}</span>
            <ArrowRight size={19} className="flip" />
          </button>
        </section>
      </div>

      {/* ── four ways into the year: through time, by sector, by status, and the price check before a signature ── */}
      <div className="ovx-low">
        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-exec-h">
          <header className="ovx-ph">
            <h2 id="ovx-exec-h">{tr('Budget execution')}</h2>
            <button className="ovx-link" onClick={() => go('spending')}>
              {tr('Spending')} <ArrowRight size={14} className="flip" />
            </button>
          </header>
          <ExecChart tip={ctip} />
          <p className="ovx-ckey" aria-hidden="true">
            <span>
              <i className="paid" />
              {tr('Paid')}
            </span>
            <span>
              <i className="plan" />
              {tr('Plan')}
            </span>
            <span>
              <i className="range" />
              {tr('Forecast {a}–{b}', { a: fmtPct(SPEND.yearEnd[0]), b: fmtPct(SPEND.yearEnd[2]) })}
            </span>
          </p>
        </section>

        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-sec-h">
          <header className="ovx-ph">
            <h2 id="ovx-sec-h">{tr('Allocation by sector')}</h2>
            <span className="ovx-unit">{tr('Share of budget')}</span>
          </header>
          <SectorDonut tip={ctip} />
        </section>

        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-port-h">
          <header className="ovx-ph">
            <h2 id="ovx-port-h">{tr('Project portfolio')}</h2>
            <span className="ovx-unit num">{tr('{n} projects', { n: fmtInt(T.active) })}</span>
          </header>
          <Portfolio tip={ctip} />
        </section>

        <section className="ovx-glass ovx-panel" aria-labelledby="ovx-gap-h" data-tour="overview-price">
          <header className="ovx-ph">
            <h2 id="ovx-gap-h">{tr('Price check before signature')}</h2>
          </header>
          <PriceCard />
        </section>
      </div>

      <footer className="ovx-foot">
        <CountryGlyph />
        <span>{tr('{n} ministries', { n: BUDGET.length })}</span>
        <i />
        <span>{tr('{n} governorates', { n: 18 })}</span>
        <i />
        <span>{tr('All data is synthetic and for demonstration purposes only.')}</span>
        <span className="sp" />
        <BuiltWithButton />
      </footer>

      {ctip.el}
      {briefOpen && <BriefDrawer onClose={() => setBriefOpen(false)} />}
    </div>
  );
}
