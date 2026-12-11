import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowRight, ArrowUpRight, Banknote, Bot, CalendarClock, CircleCheck, Gauge, Hourglass, Satellite, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { IraqMap, MAP_STEPS, type MapBox } from '../components/IraqMap';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Seg, Stat, useTip } from '../components/ui';
import { BuiltWithButton } from '../components/BuiltWith';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { AGENTS, BRIEF_ITEMS, type AgentId } from '../data/briefing';
import { govById } from '../data/governorates';
import { ministryById } from '../data/ministries';
import { BUDGET, GOV_PROJECTS, MONTHLY, PROJECT_TOTALS, PROJECTS, SAVINGS, SOURCES, SPEND, STATUS_LABEL, type Project, type ProjectStatus } from '../data/spend';
import { arCount, baghdadTime, fmtInt, fmtPct, iqd, iqdParts, usd, type Severity } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { desk, useDesk } from '../lib/desk';
import { demoNow } from '../lib/now';
import { useNav, type Query } from '../lib/route';
import { OFFICER } from '../lib/session';

const SEV: Record<ProjectStatus, Severity> = { stalled: 'critical', paidAhead: 'high', delayed: 'medium', onTrack: 'low' };
const ORDER: ProjectStatus[] = ['stalled', 'paidAhead', 'delayed', 'onTrack'];
/** the projects to watch, most urgent first; the number is the pin's */
const WATCH = [...PROJECTS].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.value - a.value).map((p, i) => ({ ...p, n: i + 1 }));
type Layer = 'late' | 'count';
type Filter = 'all' | 'attention';

const AGENT_ICON: Record<AgentId, typeof Bot> = { spending: Banknote, imagery: Satellite, tenders: Gauge, registry: Bot };
const sourceName = (id: string) => SOURCES.find((s) => s.id === id)?.name ?? id;

/** A headline sum with its unit in words: IQD 28.6 trillion. */
function Sum({ bn }: { bn: number }) {
  if (AR) return <Money bn={bn} />;
  const p = iqdParts(bn);
  return (
    <>
      <small>IQD</small>
      {p.v}
      <small className="unit">{p.unit === 'tn' ? 'trillion' : 'billion'}</small>
    </>
  );
}

/** Paid against built on one track: built in ivory, paid ahead of it in gold. */
function PaidBuilt({ p }: { p: Project }) {
  return (
    <span className="pb-track" aria-hidden="true">
      <i className="pb-paid" style={{ width: `${p.paid * 100}%` }} />
      <i className="pb-built" style={{ width: `${p.built * 100}%` }} />
    </span>
  );
}

/** The national picture: where the 2026 investment budget stands, what imagery shows of the projects it pays
 *  for, and the briefing the agents prepared overnight for a person to approve. */
export function Overview({ q }: { q: Query }) {
  const { go } = useNav();
  const { briefApprovedAt, briefDropped } = useDesk();
  const [layer, setLayer] = useState<Layer>('late');
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(q.p && PROJECTS.some((p) => p.id === q.p) ? q.p : null);
  const [hover, setHover] = useState<string | null>(null);
  const [hiSev, setHiSev] = useState<Severity | null>(null);
  const [ask, setAsk] = useState('');
  const tip = useTip();
  const ctip = useChartTip();

  // The map runs under the whole stage and is fitted to the gap between the panes, as on every map page.
  const bgRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ key: string; w: number; h: number; gap: [number, number, number, number]; top: number; legend: number; avoid: MapBox[] }>({ key: '', w: 0, h: 0, gap: [0, 0, 0, 0], top: 0, legend: 0, avoid: [] });
  useLayoutEffect(() => {
    const measure = () => {
      const b = bgRef.current?.getBoundingClientRect();
      const g = gapRef.current?.getBoundingClientRect();
      if (!b || !g) return;
      const lg = legendRef.current?.getBoundingClientRect();
      const tops = [...(topRef.current?.children ?? [])].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
      const rel = (r: DOMRect): MapBox => [r.left - b.left - 6, r.top - b.top - 6, r.right - b.left + 6, r.bottom - b.top + 6].map(Math.round) as MapBox;
      const avoid = [...(lg ? [rel(lg)] : []), ...tops.map(rel)];
      const gap = [g.top - b.top, b.right - g.right, b.bottom - g.bottom, g.left - b.left].map(Math.round) as [number, number, number, number];
      const top = Math.round(Math.max(0, ...tops.map((r) => r.bottom - g.top)));
      // a legend that spans most of the gap would sit on the south of the country: the map keeps clear of it
      const legend = lg && lg.width > g.width * 0.55 ? Math.round(lg.height) : 0;
      const key = [Math.round(b.width), Math.round(b.height), gap.join(), top, legend, avoid.flat().join()].join('|');
      setBox((p) => (p.key === key ? p : { key, w: Math.round(b.width), h: Math.round(b.height), gap, top, legend, avoid }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const r of [bgRef, gapRef, topRef, legendRef]) if (r.current) ro.observe(r.current);
    return () => ro.disconnect();
  }, [layer]);
  const pad: [number, number, number, number] = [box.gap[0] + (box.top > 44 ? box.top + 14 : 10), box.gap[1] + 4, box.gap[2] + (box.legend ? box.legend + 14 : 10), box.gap[3] + 4];

  // the map's classes: the share of a governorate's projects that are late, or how many projects it has
  const measureOf = (id: string) => {
    const g = GOV_PROJECTS[id];
    if (!g) return 0;
    return layer === 'late' ? (g.delayed + g.stalled) / g.projects : g.projects;
  };
  const all = Object.keys(GOV_PROJECTS).map(measureOf);
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const values = Object.fromEntries(Object.keys(GOV_PROJECTS).map((id) => [id, ((measureOf(id) - lo) / (hi - lo || 1)) * 0.999]));
  const fmtMeasure = (v: number) => (layer === 'late' ? fmtPct(v, 0) : fmtInt(v));

  const list = WATCH.filter((p) => filter === 'all' || p.status !== 'onTrack');
  const pins = WATCH.map((p) => ({ id: p.id, n: p.n, lon: p.lon, lat: p.lat, sev: SEV[p.status], title: p.title, sub: `${ministryById(p.ministry).short} · ${STATUS_LABEL[p.status]}` }));
  const statusCounts = ORDER.map((s) => ({ s, n: WATCH.filter((p) => p.status === s).length }));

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

  // the national figures
  const paidShare = SPEND.paid / SPEND.allocated;
  const decPts = (MONTHLY.paid[11] - MONTHLY.paid[10]) * 100;
  const kpis = [
    {
      icon: Banknote,
      label: tr('2026 investment budget'),
      value: <Sum bn={SPEND.allocated} />,
      note: `${usd(SPEND.allocated)} · ${tr('{n} ministries', { n: BUDGET.length })}`,
      go: () => go('spending'),
      title: tr('Open budget and spending'),
    },
    {
      icon: Send,
      label: tr('Paid to date'),
      value: fmtPct(paidShare, 1),
      aside: <span className="delta ok">{tr('+{n} points in December', { n: decPts.toFixed(1) })}</span>,
      note: tr('{v} of {t}', { v: iqd(SPEND.paid), t: iqd(SPEND.allocated) }),
      go: () => go('spending'),
      title: tr('Open budget and spending'),
    },
    {
      icon: CalendarClock,
      label: tr('Forecast paid by 31 December'),
      value: fmtPct(SPEND.yearEnd[1], 0),
      aside: <span className="delta gold">{tr('range {a}–{b}', { a: fmtPct(SPEND.yearEnd[0], 0), b: fmtPct(SPEND.yearEnd[2], 0) })}</span>,
      note: AR ? `${arCount(SPEND.daysLeft, 'يوم واحد', 'يومان', 'أيام', 'يوماً')} متبقية من السنة` : `${SPEND.daysLeft} days left in the year`,
      go: () => go('spending', 'forecast'),
      title: tr('Open the forecast'),
      key: true,
    },
    {
      icon: Hourglass,
      label: tr('Stalled projects'),
      value: fmtInt(PROJECT_TOTALS.stalled),
      aside: <span className="delta bad">{tr('+{n} this week', { n: 3 })}</span>,
      note: tr('of {n} active · {m} checked from imagery this month', { n: fmtInt(PROJECT_TOTALS.active), m: fmtInt(PROJECT_TOTALS.imaged) }),
      go: () => go('projects', null, null, { status: 'stalled' }),
      title: tr('Open the stalled projects'),
    },
    {
      icon: Satellite,
      label: tr('Paid ahead of progress seen'),
      value: fmtInt(PROJECT_TOTALS.paidAhead),
      note: tr('{v} paid beyond progress seen, to verify', { v: iqd(PROJECT_TOTALS.paidAheadValue) }),
      go: () => go('projects', null, null, { status: 'paidAhead' }),
      title: tr('Open the projects paid ahead of works'),
    },
  ];

  // the briefing
  const items = BRIEF_ITEMS.filter((i) => !briefDropped.includes(i.id));
  const approved = briefApprovedAt !== null;
  const drop = (id: string) => desk.set({ briefDropped: [...briefDropped, id] });
  const restore = () => desk.set({ briefDropped: [] });
  const approve = () => desk.set({ briefApprovedAt: demoNow() });

  // the lower row: paid against plan, month by month
  const W = 300;
  const H = 96;
  const x = (i: number) => 8 + (i / 11) * (W - 16);
  const y = (v: number) => H - 8 - v * (H - 18);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const byPaid = [...BUDGET].sort((a, b) => b.paid / b.allocated - a.paid / a.allocated);

  const submitAsk = () => {
    const t = ask.trim();
    if (t) go('ask', null, null, { t });
  };
  const onAskKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitAsk();
    }
  };
  const SUGGEST = [
    { id: 'stalled', text: L('Which ministries have the most stalled projects?', 'ما الوزارات التي لديها أكثر المشاريع المتلكئة؟') },
    { id: 'yearend', text: L('How much of the budget will be spent by 31 December?', 'كم سيُصرف من الموازنة حتى 31 كانون الأول؟') },
  ];

  return (
    <div className="view oversight overview">
      <h1 className="vh">{tr('National overview')}</h1>
      <div className="ov-stage fit-grow">
        <div className="ov-bg" ref={bgRef}>
          <IraqMap
            w={box.w}
            h={box.h}
            pad={pad}
            avoid={box.avoid}
            values={values}
            tone={layer === 'late' ? 'gold' : 'grey'}
            hiSev={hiSev}
            pins={pins}
            selected={sel}
            onSelect={(id) => setSel((s) => (s === id ? null : id))}
            flows
            labels
            context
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
        </div>

        {/* ── the national figures; each opens what it counts ── */}
        <section className="ov-kpis" aria-label={tr('National figures')} data-tour="overview-figures">
          {kpis.map((k) => (
            <button key={k.label} className={`panel kpi ${k.key ? 'is-key' : ''}`} onClick={k.go} title={k.title}>
              <Stat
                label={
                  <>
                    <k.icon size={14} strokeWidth={2.1} />
                    <span>{k.label}</span>
                  </>
                }
                value={k.value}
                aside={k.aside}
                note={k.note}
              />
            </button>
          ))}
        </section>

        <div className="ov-mid">
          {/* ── projects to watch: the pins on the map, in the same order ── */}
          <section className="panel ov-queue ow-watch" aria-labelledby="ow-watch-h">
            <header className="ph">
              <h2 id="ow-watch-h">{tr('Projects to watch')}</h2>
              <span className="sp" />
              <AiTag kind="ml" label={tr('Measured from imagery')} />
            </header>
            <div className="ov-filter">
              <Seg
                label={tr('Filter the projects')}
                value={filter}
                onChange={setFilter}
                options={[
                  { v: 'all', label: <>{tr('All')}<b className="seg-n num">{WATCH.length}</b></> },
                  { v: 'attention', label: <>{tr('Need attention')}<b className="seg-n num">{WATCH.filter((p) => p.status !== 'onTrack').length}</b></> },
                ]}
              />
            </div>
            <ol className={`q-list ow-list scroll-cue ${hiSev ? 'is-hi' : ''}`} tabIndex={0} aria-label={tr('Projects to watch')}>
              {list.map((p) => (
                <li key={p.id}>
                  <div className={`q-row ow-row ${SEV[p.status]} ${p.id === sel ? 'on' : ''} ${hiSev === SEV[p.status] ? 'hi' : ''}`}>
                    <button className="ow-pick" onClick={() => setSel((s) => (s === p.id ? null : p.id))} aria-pressed={p.id === sel}>
                      <span className="q-n num">{String(p.n).padStart(2, '0')}</span>
                      <MinistryLogo id={p.ministry} size={28} />
                      <span className="q-main">
                        <span className="q-title">{p.title}</span>
                        <span className="ow-meta">
                          <span className={`ow-status ${SEV[p.status]}`}>
                            <i />
                            {STATUS_LABEL[p.status]}
                          </span>
                          <span className="ow-figs num">
                            {tr('{p} paid · {b} seen', { p: fmtPct(p.paid), b: fmtPct(p.built) })}
                          </span>
                        </span>
                        <PaidBuilt p={p} />
                      </span>
                    </button>
                    <button className="ow-open" onClick={() => go('projects', p.id)} aria-label={tr('Open {t}', { t: p.title })} title={tr('Open the project')}>
                      <ArrowUpRight size={15} className="flip" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <p className="ow-key" aria-hidden="true">
              <span>
                <i className="k-built" />
                {tr('Seen in imagery')}
              </span>
              <span>
                <i className="k-paid" />
                {tr('Paid')}
              </span>
            </p>
          </section>

          {/* ── the gap the map shows through ── */}
          <div className="ov-map" ref={gapRef}>
            <div className="map-top" ref={topRef}>
              <Seg
                label={tr('Map layer')}
                value={layer}
                onChange={setLayer}
                options={[
                  { v: 'late', label: tr('Delayed or stalled') },
                  { v: 'count', label: tr('Active projects') },
                ]}
              />
              <BuiltWithButton />
            </div>
            <div className={`map-legend tone-${layer === 'late' ? 'gold' : 'grey'}`} ref={legendRef}>
              <div className="ml-ramp">
                <span className="ml-k">{layer === 'late' ? tr('Share of projects delayed or stalled') : tr('Active projects')}</span>
                <span className="num">
                  <bdi>{fmtMeasure(lo)}</bdi>
                </span>
                <span className="ml-steps">
                  {MAP_STEPS.map((o, i) => (
                    <i
                      key={i}
                      role="img"
                      tabIndex={0}
                      aria-label={tr('Class {n} of 4', { n: i + 1 })}
                      style={{ '--o': o } as CSSProperties}
                      onMouseMove={(e) => tip.show(e, <b>{`${fmtMeasure(lo + ((hi - lo) * i) / 4)} – ${fmtMeasure(lo + ((hi - lo) * (i + 1)) / 4)}`}</b>)}
                      onMouseLeave={tip.hide}
                      onFocus={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        tip.show({ clientX: r.left + r.width / 2, clientY: r.top }, <b>{`${fmtMeasure(lo + ((hi - lo) * i) / 4)} – ${fmtMeasure(lo + ((hi - lo) * (i + 1)) / 4)}`}</b>);
                      }}
                      onBlur={tip.hide}
                    />
                  ))}
                </span>
                <span className="num">
                  <bdi>{fmtMeasure(hi)}</bdi>
                </span>
              </div>
              <div className="ml-pins">
                <span className="ml-k">{tr('Projects to watch')}</span>
                {statusCounts.map((x) => (
                  <span
                    key={x.s}
                    className={`ml-sev ${SEV[x.s]} ${hiSev === SEV[x.s] ? 'on' : ''}`}
                    tabIndex={0}
                    role="img"
                    aria-label={`${STATUS_LABEL[x.s]}: ${x.n}`}
                    onMouseEnter={() => setHiSev(SEV[x.s])}
                    onMouseLeave={() => setHiSev(null)}
                    onFocus={() => setHiSev(SEV[x.s])}
                    onBlur={() => setHiSev(null)}
                  >
                    <i />
                    {STATUS_LABEL[x.s]} <b className="num">{x.n}</b>
                  </span>
                ))}
              </div>
              <div className="ml-line" title={tr('A line joins each project to the ministry in Baghdad that pays for it')}>
                <i />
                {tr('Project to its ministry in Baghdad')}
              </div>
            </div>
            {tip.el}
            {ctip.el}
          </div>

          {/* ── the morning briefing: drafted by agents overnight, sent only once a person approves it ── */}
          <section className={`panel raised ov-brief ow-brief ${approved ? 'is-sent' : ''}`} aria-labelledby="ow-brief-h" data-tour="overview-brief">
            <header className="ob-head">
              <span className="ob-ic">
                <Sparkles size={15} />
              </span>
              <h2 id="ow-brief-h">{tr('Morning briefing')}</h2>
              {approved ? (
                <span className="ob-state sent">
                  <CircleCheck size={13} /> {tr('Sent')}
                </span>
              ) : (
                <span className="ob-state">{tr('Awaiting approval')}</span>
              )}
            </header>
            <div className="ob-by">
              <span>{tr('Prepared by {n} agents at {t}', { n: AGENTS.length, t: '06:40' })}</span>
              <ul className="ob-agents" aria-label={tr('Agents')}>
                {AGENTS.map((a) => {
                  const I = AGENT_ICON[a.id];
                  const node = (
                    <>
                      <b>{a.name}</b>
                      <p className="tip-p">{a.did}</p>
                      <TipRow label={tr('Ran')} value={<bdi className="num">{a.ran}</bdi>} />
                    </>
                  );
                  return (
                    <li key={a.id}>
                      <span
                        className="ob-agent"
                        tabIndex={0}
                        role="img"
                        aria-label={`${a.name}: ${a.did}`}
                        onMouseMove={(e) => tip.show(e, node)}
                        onMouseLeave={tip.hide}
                        onFocus={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          tip.show({ clientX: r.left + r.width / 2, clientY: r.top }, node);
                        }}
                        onBlur={tip.hide}
                      >
                        <I size={13} />
                        <CircleCheck size={10} className="ok" />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <ol className="ob-items scroll-cue" tabIndex={0} aria-label={tr('Briefing items')}>
              {items.map((i) => (
                <li key={i.id} className="ob-item">
                  <button className="ob-go" onClick={() => go(i.to.tab, i.to.id ?? null, i.to.sub ?? null, i.to.q)}>
                    <span className="ob-text">{i.text}</span>
                    <span className="ob-src">
                      <span className="ob-from">{i.sources.map(sourceName).join(' · ')}</span>
                      <span className="ob-open">
                        {i.open} <ArrowRight size={11} className="flip" />
                      </span>
                    </span>
                  </button>
                  {!approved && (
                    <button className="ob-drop" onClick={() => drop(i.id)} aria-label={tr('Leave out: {t}', { t: i.text.slice(0, 48) })} title={tr('Leave out of the briefing')}>
                      <X size={13} />
                    </button>
                  )}
                </li>
              ))}
            </ol>
            <footer className="ob-foot">
              {approved ? (
                <p className="ob-done">
                  <CircleCheck size={15} />
                  <span>
                    {tr('Approved by {who} at {t} and sent to {n} ministries.', { who: OFFICER.name, t: baghdadTime(new Date(briefApprovedAt!)).time, n: BUDGET.length })}
                  </span>
                </p>
              ) : (
                <>
                  <button className="btn primary" onClick={approve} disabled={!items.length}>
                    <ShieldCheck size={14} /> {tr('Approve and send')}
                  </button>
                  <span className="ob-to">
                    {AR ? `إلى ${BUDGET.length} وزارة` : `To ${BUDGET.length} ministries`}
                    {briefDropped.length > 0 && (
                      <>
                        {' · '}
                        <button className="ob-restore" onClick={restore}>
                          {AR ? `إعادة ${arCount(briefDropped.length, 'بند واحد', 'بندين', 'بنود', 'بنداً')}` : `Restore ${briefDropped.length} ${briefDropped.length === 1 ? 'item' : 'items'}`}
                        </button>
                      </>
                    )}
                  </span>
                </>
              )}
            </footer>
          </section>
        </div>
      </div>

      {/* ── one row: spending through the year, by ministry, value protected, and a question ── */}
      <section className="ov-low ow-low">
        <div className="panel low-cell">
          <header>
            <h2>{tr('Paid against plan')}</h2>
            <button className="low-link" onClick={() => go('spending')}>
              {tr('Spending')} <ArrowRight size={12} className="flip" />
            </button>
          </header>
          <div className="ow-chart">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="group" aria-label={tr('Share of the 2026 budget paid by month, against plan')}>
              {[0.25, 0.5, 0.75, 1].map((g) => (
                <line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} className="ow-grid" />
              ))}
              <path d={line(MONTHLY.plan)} className="ow-plan" />
              <path d={`${line(MONTHLY.paid)} L${x(11)} ${y(0)} L${x(0)} ${y(0)} Z`} className="ow-area" />
              <path d={line(MONTHLY.paid)} className="ow-paid" />
              {MONTHLY.paid.map((v, i) => (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(v)}
                  r={i === 11 ? 3.5 : 2.2}
                  className={`ow-pt ${i === 11 ? 'now' : ''}`}
                  {...markProps<SVGCircleElement>(
                    ctip,
                    () => (
                      <>
                        <b>{`${MONTHLY.months[i]} 2026${i === 11 ? ` · ${tr('to date')}` : ''}`}</b>
                        <TipRow color="var(--gold)" label={tr('Paid')} value={fmtPct(v, 1)} />
                        <TipRow color="var(--n-2)" dashed label={tr('Plan')} value={fmtPct(MONTHLY.plan[i], 0)} />
                      </>
                    ),
                    { label: `${MONTHLY.months[i]}: ${fmtPct(v, 1)}`, role: 'img', onSelect: () => go('spending') },
                  )}
                />
              ))}
            </svg>
            <div className="ow-chart-key" aria-hidden="true">
              <span>
                <i className="paid" />
                {tr('Paid')} <b className="num">{fmtPct(MONTHLY.paid[11], 1)}</b>
              </span>
              <span>
                <i className="plan" />
                {tr('Plan')}
              </span>
            </div>
          </div>
        </div>

        <div className="panel low-cell">
          <header>
            <h2>{tr('Paid by ministry')}</h2>
            <span className="muted small">{tr('share of allocation')}</span>
          </header>
          <ul className="low-bars scroll-cue" tabIndex={0} aria-label={tr('Paid by ministry')}>
            {byPaid.map((b) => {
              const m = ministryById(b.id);
              const s = b.paid / b.allocated;
              return (
                <li key={b.id}>
                  <button
                    onClick={() => go('spending', null, null, { m: b.id })}
                    onMouseEnter={(e) => ctip.beside(e.currentTarget, <><b>{m.name}</b><TipRow label={tr('Allocated')} value={iqd(b.allocated)} /><TipRow label={tr('Paid')} value={`${iqd(b.paid)} · ${fmtPct(s)}`} /><TipRow label={tr('Forecast by 31 December')} value={fmtPct(b.yearEnd[1])} /></>)}
                    onMouseLeave={ctip.hide}
                    onFocus={(e) => ctip.beside(e.currentTarget, <><b>{m.name}</b><TipRow label={tr('Allocated')} value={iqd(b.allocated)} /><TipRow label={tr('Paid')} value={`${iqd(b.paid)} · ${fmtPct(s)}`} /><TipRow label={tr('Forecast by 31 December')} value={fmtPct(b.yearEnd[1])} /></>)}
                    onBlur={ctip.hide}
                  >
                    <span>{m.short}</span>
                    <span className="lb-track">
                      <i style={{ width: `${s * 100}%` }} />
                    </span>
                    <b className="num">{fmtPct(s)}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="panel low-cell ow-saved">
          <header>
            <h2>{tr('Value protected in 2026')}</h2>
          </header>
          <div className="ow-saved-total num">
            <Sum bn={SAVINGS.total} />
          </div>
          <ul className="low-bars">
            {(
              [
                { k: 'prices', label: tr('Repriced or re-tendered'), v: SAVINGS.prices, to: () => go('tender') },
                { k: 'payments', label: tr('Payments held until works were seen'), v: SAVINGS.payments, to: () => go('projects', null, null, { status: 'paidAhead' }) },
                { k: 'duplicates', label: tr('Duplicate invoices stopped'), v: SAVINGS.duplicates, to: () => go('data', 'reading') },
              ] as const
            ).map((r) => (
              <li key={r.k}>
                <button
                  onClick={r.to}
                  onMouseEnter={(e) => ctip.beside(e.currentTarget, <><b>{r.label}</b><TipRow label={tr('Value')} value={iqd(r.v)} /><TipRow label={tr('Share')} value={fmtPct(r.v / SAVINGS.total)} /></>)}
                  onMouseLeave={ctip.hide}
                  onFocus={(e) => ctip.beside(e.currentTarget, <><b>{r.label}</b><TipRow label={tr('Value')} value={iqd(r.v)} /><TipRow label={tr('Share')} value={fmtPct(r.v / SAVINGS.total)} /></>)}
                  onBlur={ctip.hide}
                >
                  <span>{r.label}</span>
                  <span className="lb-track">
                    <i style={{ width: `${(r.v / SAVINGS.prices) * 100}%` }} />
                  </span>
                  <b className="num">{fmtInt(r.v)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel low-cell ow-ask">
          <header>
            <h2>{tr('Ask in Arabic or English')}</h2>
          </header>
          <div className="ow-ask-box">
            <Sparkles size={15} />
            <input value={ask} onChange={(e) => setAsk(e.target.value)} onKeyDown={onAskKey} placeholder={tr('Type a question about spending, projects or suppliers')} aria-label={tr('Ask a question')} dir="auto" />
            <button className="ow-ask-go" onClick={submitAsk} aria-label={tr('Ask')} disabled={!ask.trim()}>
              <ArrowRight size={15} className="flip" />
            </button>
          </div>
          <ul className="ow-ask-try">
            {SUGGEST.map((s) => (
              <li key={s.id}>
                <button onClick={() => go('ask', null, null, { q: s.id })}>{s.text}</button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
