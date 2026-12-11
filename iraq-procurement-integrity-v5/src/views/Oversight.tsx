import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarClock, Check, Flag, Gavel, Hand, Hourglass, Info, MapPinned, Minimize2, Sparkles, TrendingUp, X } from 'lucide-react';
import type { Query, Section } from '../App';
import { ScoreRing } from '../components/charts/Charts';
import { IraqMap, type MapPin } from '../components/IraqMap';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Photo, Score, Seg, SevChip, Stat, useNow, useTip } from '../components/ui';
import { APPROVALS, heroStanding, OPEN_CASES, outcomeOf, WEEK_MOVES } from '../data/cases';
import { DUE_IN, PAY_ROWS } from '../data/contracts';
import { GOVERNORATES, govById, type Governorate, MAX_SHARE } from '../data/governorates';
import { indicatorById, INDICATORS, METHOD_LABEL, TOTAL_FLAGS } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { HERO, HERO_ID, SEV_COUNTS, SIGNALS, STAGE_SPLIT, tenderById, TENDERS, type SignalTarget, type Tender } from '../data/tenders';
import { ago, arCount, countdown, daysLong, fmtInt, fmtPct, iqd, iqdBare, SEV_LABEL, usd } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';
import { photoForMinistry } from '../data/photos';

type Filter = 'all' | 'open' | 'delivery';
type Layer = 'share' | 'value';

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;

/** The paragraph an analyst would want first. Authored for the hero; composed from the indicators for the rest. */
function whyText(t: Tender): string {
  if (t.id === HERO_ID)
    return L(
      'Six indicators from four detection methods. The specification admits a single model, the two losing bids follow the winning bid line by line, and two of the three bidders share a director. The contract has not been signed.',
      'ستة مؤشرات من أربع طرائق كشف. المواصفة الفنية لا تقبل إلا طرازاً واحداً، والعطاءان الخاسران يتبعان العطاء الفائز فقرةً فقرة، واثنان من مقدّمي العطاءات الثلاثة يشتركان في مدير مفوّض واحد. العقد لم يُوقَّع بعد.',
    );
  const names = t.flags.map((f) => indicatorById(f).name);
  if (AR) return `${t.lead}. في الملف ${arCount(names.length, 'مؤشر واحد', 'مؤشران', 'مؤشرات', 'مؤشراً')}: ${names.join('، ')}.`;
  return `${t.lead}. The file carries ${names.length === 1 ? 'one indicator' : `${names.length} indicators`}: ${names.map((n) => n.toLowerCase()).join(', ')}.`;
}

export function Oversight({
  selectedId, gov, onSelect, onGov, onOpenFile, onOpenCase, onOpenTenders, onOpenContract, onOpenRequest, onOpenBrief, onOpen, onAsk,
}: {
  selectedId: string | null;
  /** the governorate the map is zoomed to; it is part of the address, so Back returns to it */
  gov: string | null;
  onSelect: (id: string | null) => void;
  onGov: (id: string | null) => void;
  onOpenFile: (id: string) => void;
  onOpenCase: (caseId?: string | null, view?: string | null) => void;
  onOpenTenders: (scope?: Query) => void;
  onOpenContract: (contractId: string) => void;
  onOpenRequest: (requestId: string) => void;
  onOpenBrief: () => void;
  onOpen: (s: Section) => void;
  onAsk: () => void;
}) {
  const { rulings, holds } = useSession();
  const [filter, setFilter] = useState<Filter>('all');
  const [layer, setLayer] = useState<Layer>('share');
  const [hover, setHover] = useState<string | null>(null);
  // the governorate the map is zoomed to, and whether its summary or a tender's brief is in the side pane
  const focus = gov && govById(gov) ? gov : null;
  const [govCard, setGovCard] = useState(!!focus && !selectedId);
  // the map is drawn across the whole page; it is fitted to the gap between the panes
  const bgRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number; pad: [number, number, number, number] }>({ w: 0, h: 0, pad: [0, 0, 0, 0] });
  useLayoutEffect(() => {
    const measure = () => {
      const b = bgRef.current?.getBoundingClientRect();
      const g = gapRef.current?.getBoundingClientRect();
      if (!b || !g) return;
      const next: [number, number, number, number] = [g.top - b.top + 34, b.right - g.right + 4, b.bottom - g.bottom + 44, g.left - b.left + 4].map(Math.round) as [number, number, number, number];
      setBox((p) => (p.w === Math.round(b.width) && p.h === Math.round(b.height) && p.pad.join() === next.join() ? p : { w: Math.round(b.width), h: Math.round(b.height), pad: next }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (bgRef.current) ro.observe(bgRef.current);
    if (gapRef.current) ro.observe(gapRef.current);
    return () => ro.disconnect();
  }, []);
  const tip = useTip();
  const now = useNow();

  const sel = tenderById(selectedId ?? HERO_ID)!;
  const fg = focus ? (govById(focus) ?? null) : null;
  const list = TENDERS.filter((t) => (filter === 'all' ? true : filter === 'open' ? t.preSignature : !t.preSignature) && (!focus || t.gov === focus));
  const zoomTo = (id: string) => {
    onGov(id);
    setGovCard(true);
    setHover(null);
    tip.hide();
  };
  const zoomOut = () => {
    onGov(null);
    setGovCard(false);
  };
  const pick = (id: string) => {
    onSelect(id);
    setGovCard(false);
  };
  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && zoomOut();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus]);
  const left = countdown((HERO.deadline - now) / 1000);

  /* what the officer has done in this sitting changes the figures on this page too */
  const standing = heroStanding(rulings);
  const waiting = APPROVALS.filter((a) => !rulings[a.id]);
  const ruled = APPROVALS.filter((a) => rulings[a.id]);
  const nHolds = Object.keys(holds).length;
  const stageOf = (t: Tender) => (t.id === HERO_ID && standing.stage) || t.stage;
  /* the two payment requests due soonest that nobody has held yet */
  const duePay = PAY_ROWS.filter((r) => DUE_IN[r.id] != null && !holds[r.id]).sort((a, b) => DUE_IN[a.id] - DUE_IN[b.id]).slice(0, 2);
  const week = [
    { k: tr('New flagged tenders'), v: WEEK_MOVES.flagged, go: () => onOpenTenders() },
    { k: tr('Cases opened'), v: WEEK_MOVES.cases, go: () => onOpen('cases') },
    { k: tr('Awards held'), v: [WEEK_MOVES.awardsHeld[0] + (standing.held ? 1 : 0), WEEK_MOVES.awardsHeld[1]], go: () => onOpenTenders({ stage: 'award' }) },
    { k: tr('Payments held'), v: [WEEK_MOVES.paymentsHeld[0] + nHolds, WEEK_MOVES.paymentsHeld[1]], go: () => onOpen('contracts') },
    { k: tr('Files referred'), v: [WEEK_MOVES.referred[0] + (rulings.refer?.verdict === 'approved' ? 1 : 0), WEEK_MOVES.referred[1]], go: () => onOpen('cases') },
  ];
  const openSignal = (to: SignalTarget) =>
    to.kind === 'tender' ? onOpenFile(to.id!) : to.kind === 'contract' ? onOpenContract(to.id!) : to.kind === 'request' ? onOpenRequest(to.id!) : onOpen('networks');

  const values = useMemo(() => {
    // four classes across the full range: equal steps of share, or of value on a compressed scale
    const maxV = Math.max(...GOVERNORATES.map((g) => g.value));
    const minS = Math.min(...GOVERNORATES.map((g) => g.share));
    const classed = (v: number) => (Math.min(3, Math.floor(v * 4)) + 0.5) / 4;
    return Object.fromEntries(
      GOVERNORATES.map((g) => [g.id, classed(layer === 'share' ? (g.share - minS) / (MAX_SHARE - minS) : Math.pow(g.value / maxV, 0.55))]),
    );
  }, [layer]);
  const pins: MapPin[] = useMemo(
    () => list.map((t) => ({ id: t.id, n: t.n, lon: t.lon, lat: t.lat, sev: t.sev, title: t.title, sub: `${ministryById(t.ministry).short} · ${iqd(t.value)} · ${tr('score {n}', { n: t.score })}` })),
    [list],
  );
  const topIndicators = useMemo(() => [...INDICATORS].sort((a, b) => b.count - a.count).slice(0, 4), []);
  const topMinistries = useMemo(() => [...MINISTRIES].sort((a, b) => b.flaggedValue - a.flaggedValue).slice(0, 4), []);
  const shares = GOVERNORATES.map((g) => g.share);

  return (
    <div className="view oversight">
      <h1 className="vh">{tr('National overview')}</h1>
      <div className="ov-stage">
      {/* ── Iraq at night, behind everything ── */}
      <div className="ov-bg" ref={bgRef}>
        <IraqMap
          w={box.w}
          h={box.h}
          pad={box.pad}
          values={values}
          pins={pins}
          selected={sel.id}
          onSelect={pick}
          focus={focus}
          onPickGov={zoomTo}
          flows
          labels
          context
          hoverGov={hover}
          onHoverGov={(id, e) => {
            setHover(id);
            const g = id ? govById(id) : null;
            if (!g || !e) return tip.hide();
            tip.show(
              e,
              <>
                <b>{g.name}</b> <span className="muted">{g.alt}</span>
                <div className="tip-row"><span>{tr('Contract value')}</span><span>{iqd(g.value)}</span></div>
                <div className="tip-row"><span>{tr('Flagged')}</span><span>{iqd(g.flaggedValue)} · {fmtPct(g.share, 1)}</span></div>
                <div className="tip-row"><span>{tr('Tenders flagged')}</span><span>{g.flagged}</span></div>
                <div className="tip-row"><span>{tr('Most frequent')}</span><span>{g.top}</span></div>
                {focus !== g.id && <div className="tip-hint">{tr('Select to zoom in')}</div>}
              </>,
            );
          }}
        />
      </div>

      {/* ── headline figures, one tile each; every one opens what it counts ── */}
      <section className="ov-kpis" aria-label={tr('National figures')}>
        <button className="panel kpi" onClick={() => onOpen('analytics')} title={tr('Open the ministry scorecard')}>
          <Stat
            label={tr('Contract value monitored in 2026')}
            value={<Money bn={TOTALS.value} />}
            note={`${usd(TOTALS.value)} · ${tr('{n} tenders', { n: fmtInt(TOTALS.tenders) })}`}
          />
        </button>
        <button className="panel kpi" onClick={() => onOpenTenders()} title={tr('Open the worklist')}>
          <Stat
            label={tr('Flagged tenders')}
            value={fmtInt(TOTALS.flagged)}
            aside={
              <span className="delta bad">
                <TrendingUp size={12} strokeWidth={2.4} />
                {tr('+{n} this week', { n: TOTALS.flaggedThisWeek })}
              </span>
            }
            note={`${iqd(TOTALS.flaggedValue)} · ${tr('{p} of value', { p: fmtPct(TOTALS.flaggedValue / TOTALS.value, 1) })}`}
          />
        </button>
        <button className="panel kpi is-key" onClick={() => onOpenTenders({ stage: 'award' })} title={tr('Open the worklist at this stage')}>
          <Stat
            label={
              <>
                <Hourglass size={13} strokeWidth={2.2} /> {tr('High-risk awards pending signature')}
              </>
            }
            value={TOTALS.pausable - (standing.held ? 1 : 0)}
            aside={<span className="delta gold">{standing.held ? tr('1 held today') : tr('score 70 or above')}</span>}
            note={tr('{v} not yet committed', { v: iqd(TOTALS.pausableValue - (standing.held ? HERO.bids[0].price : 0)) })}
          />
        </button>
        <button className={`panel kpi ${waiting.length ? 'is-due' : ''}`} onClick={() => onOpenCase()} title={tr('Open the decisions')}>
          <Stat
            label={
              <>
                <Gavel size={13} strokeWidth={2.2} /> {tr('Decisions waiting for you')}
              </>
            }
            value={waiting.length}
            aside={waiting.length ? <span className="delta bad">{tr('due in {d}', { d: daysLong(left.d) })}</span> : <span className="delta ok">{tr('{n} taken today', { n: ruled.length })}</span>}
            note={tr('{n} open cases', { n: OPEN_CASES })}
          />
        </button>
        <button className="panel kpi" onClick={() => onOpen('cases')} title={tr('Counted from cases resolved in 2026: awards held, re-tendered or repriced')}>
          <Stat label={tr('Value protected in 2026')} value={<Money bn={TOTALS.protectedValue} />} note={tr('Held, re-tendered or repriced')} />
        </button>
        {fg && <span className="kpi-scope">{tr('National figures')}</span>}
      </section>

      <div className="ov-mid">
        {/* ── priority queue ── */}
        <Panel className="ov-queue" title={tr('Priority queue')} right={<AiTag kind="ml" label={tr('Ranked by score')} />}>
          <div className="ov-filter">
            <Seg
              label={tr('Filter the queue')}
              value={filter}
              onChange={setFilter}
              options={[
                { v: 'all', label: tr('All {n}', { n: TENDERS.length }) },
                { v: 'open', label: tr('Before signature') },
                { v: 'delivery', label: tr('Signed') },
              ]}
            />
          </div>
          {fg && (
            <div className="q-scope">
              <MapPinned size={13} />
              <span>{tr('{n} in {g}', { n: list.length, g: fg.name })}</span>
              <button onClick={zoomOut}>
                {tr('Show all')} <X size={12} />
              </button>
            </div>
          )}
          {fg && list.length === 0 && <p className="q-none">{tr('No tender from this governorate is in the priority queue with this filter.')}</p>}
          <ol className="q-list">
            {list.map((t) => (
              <li key={t.id}>
                <button className={`q-row ${t.sev} ${t.id === sel.id ? 'on' : ''}`} onClick={() => pick(t.id)} onDoubleClick={() => onOpenFile(t.id)}>
                  <span className="q-n num">{String(t.n).padStart(2, '0')}</span>
                  <MinistryLogo id={t.ministry} size={34} />
                  <span className="q-main">
                    <span className="q-title">{t.title}</span>
                    <span className="q-sub">
                      {ministryById(t.ministry).short} · {iqd(t.value)}
                    </span>
                    <span className="q-meta">
                      <span>{indicatorById(t.flags[0]).name}</span>
                      {t.flags.length > 1 && <em className="num en">+{t.flags.length - 1}</em>}
                    </span>
                  </span>
                  <span className="q-score">
                    <Score value={t.score} size={24} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Panel>

        {/* ── the gap the map shows through, with its controls ── */}
        <div className="ov-map" ref={gapRef}>
          <div className="map-top">
            <label className="gov-pick">
              <MapPinned size={14} />
              <select aria-label={tr('Governorate')} value={focus ?? ''} onChange={(e) => (e.target.value ? zoomTo(e.target.value) : zoomOut())}>
                <option value="">{tr('All of Iraq')}</option>
                {[...GOVERNORATES]
                  .sort((a, b) => a.name.localeCompare(b.name, AR ? 'ar' : 'en'))
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </select>
            </label>
            {focus && (
              <button className="map-reset" onClick={zoomOut}>
                <Minimize2 size={13} /> {tr('Whole country')}
              </button>
            )}
            <Seg
              label={tr('Map layer')}
              value={layer}
              onChange={setLayer}
              options={[
                { v: 'share', label: tr('Share of value flagged') },
                { v: 'value', label: tr('Contract value') },
              ]}
            />
          </div>
          <div className="map-legend">
            <span className="ml-ramp" title={tr('Four classes of equal width')}>
              <span className="ml-k">{layer === 'share' ? tr('Share flagged') : tr('Contract value')}</span>
              <span className="num">{layer === 'share' ? fmtPct(Math.min(...shares), 0) : iqd(Math.min(...GOVERNORATES.map((g) => g.value)))}</span>
              <i />
              <span className="num">{layer === 'share' ? fmtPct(Math.max(...shares), 0) : iqd(Math.max(...GOVERNORATES.map((g) => g.value)))}</span>
            </span>
            <span className="ml-pins">
              <span className="ml-k">{tr('Tenders in the queue')}</span>
              {SEV_COUNTS.filter((x) => x.n > 0).map((x) => (
                <span key={x.sev} className={`ml-sev ${x.sev}`}>
                  <i />
                  {SEV_LABEL[x.sev]} <b className="num">{x.n}</b>
                </span>
              ))}
            </span>
            <span className="ml-line" title={tr('A line joins each tender to the ministry in Baghdad that is paying for it')}>
              <i />
              {tr('Tender to its ministry in Baghdad')}
            </span>
          </div>
          {tip.el}
        </div>

        {/* ── the side pane: a governorate's summary, or the risk brief for the selected tender ── */}
        {fg && govCard ? (
          <GovBrief g={fg} tenders={TENDERS.filter((t) => t.gov === fg.id)} onPick={pick} onClose={zoomOut} onOpenTenders={() => onOpenTenders({ gov: fg.id })} />
        ) : (
        <section className="panel raised ov-brief" key={sel.id}>
          <Photo id={photoForMinistry(sel.ministry)} className="card-photo" />
          {fg && (
            <button className="br-back" onClick={() => setGovCard(true)}>
              <ArrowLeft size={13} className="flip" /> {tr('{g} governorate', { g: fg.name })}
            </button>
          )}
          <div className="br-head">
            <MinistryLogo id={sel.ministry} size={30} />
            <span className="br-who">
              <b>{ministryById(sel.ministry).brief}</b>
              <span>
                {sel.place} · <span className="mono">{sel.id}</span>
              </span>
            </span>
            <span className="br-n num">{String(sel.n).padStart(2, '0')}</span>
          </div>
          <h2 className="display">{sel.title}</h2>

          <div className="br-score">
            <ScoreRing score={sel.score} size={78} />
            <div className="br-figs">
              <div className="br-value">
                <span className="stat-val" style={{ fontSize: 25 }}>
                  <Money bn={sel.value} />
                </span>
                <span className="muted small">{usd(sel.value)}</span>
              </div>
              <div className="br-stage">
                <SevChip sev={sel.sev} />
                <span className="chip">{stageOf(sel)}</span>
              </div>
              {sel.id === HERO_ID && standing.stage ? (
                <div className="br-clock quiet">
                  <CalendarClock size={12} />
                  {outcomeOf(APPROVALS[0], rulings.pause?.option).next.map((f) => `${f.label}: ${f.when}`)[0]}
                </div>
              ) : sel.id === HERO_ID ? (
                <div className="br-clock">
                  <Hourglass size={12} />
                  {tr('Objection closes in')}{' '}
                  <b className="num">
                    {AR ? daysLong(left.d) : `${left.d}d`} <span className="en">{left.clock}</span>
                  </b>
                </div>
              ) : (
                <div className="br-clock quiet">
                  {tr('Latest alert')} {ago(sel.mins)}
                </div>
              )}
            </div>
          </div>

          <div className="br-scroll" tabIndex={0} role="region" aria-label={tr('Risk summary')}>
            <div className="br-why">
              <div className="br-why-head">
                <span className="label">{tr('Risk summary')}</span>
                <AiTag kind="genai" />
              </div>
              <p>{whyText(sel)}</p>
            </div>

            <ul className="br-flags">
              {sel.flags.slice(0, 4).map((f) => {
                const ind = indicatorById(f);
                const drv = sel.id === HERO_ID ? HERO.drivers.find((d) => d.id === f) : undefined;
                return (
                  <li key={f}>
                    <Flag size={12} strokeWidth={2.2} />
                    <div>
                      <b>{ind.name}</b>
                      <span>{drv?.note ?? ind.what}</span>
                    </div>
                    <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                  </li>
                );
              })}
              {sel.flags.length > 4 && <li className="more">{tr('and {n} more in the tender file', { n: sel.flags.length - 4 })}</li>}
            </ul>
          </div>

          <div className="br-actions">
            <button className="btn primary" onClick={() => onOpenFile(sel.id)}>
              {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
            </button>
            <button className="btn" onClick={onAsk}>
              <Sparkles size={13} /> {tr('Ask')}
            </button>
          </div>
          <p className="lead-note">
            <Info size={13} />
            <span>
              <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
            </span>
          </p>
        </section>
        )}
      </div>
      </div>

      {/* ── what is waiting and what moved: the two questions the map does not answer ── */}
      <section className="ov-low ov-now">
        <div className="panel low-cell">
          <header>
            <h2>{tr('Waiting for a decision')}</h2>
            <span className="muted small">{waiting.length + duePay.length ? tr('{n} items', { n: waiting.length + duePay.length }) : tr('Nothing waiting')}</span>
          </header>
          <ul className="low-rows">
            {APPROVALS.map((a) => {
              const r = rulings[a.id];
              return (
                <li key={a.id}>
                  <button onClick={() => onOpenCase(HERO.caseId, 'decisions')} className={r ? 'done' : ''}>
                    <span className="lr-ic">{r ? <Check size={13} strokeWidth={2.6} /> : <Gavel size={13} />}</span>
                    <span className="lr-main">
                      <b>{a.title}</b>
                      <span>
                        {tr('Basra North substations')} · <span className="mono">{HERO.caseId}</span>
                      </span>
                    </span>
                    <span className={`lr-when ${r ? '' : 'bad'}`}>{r ? (r.verdict === 'approved' ? tr('Approved') : tr('Sent back')) : tr('by {d}', { d: HERO.timeline[5].at })}</span>
                  </button>
                </li>
              );
            })}
            {duePay.map((p) => (
              <li key={p.id}>
                <button onClick={() => onOpenRequest(p.id)}>
                  <span className="lr-ic">
                    <Hand size={13} />
                  </span>
                  <span className="lr-main">
                    <b>
                      {tr('Payment request')} <span className="mono">{p.id}</span>
                    </b>
                    <span>
                      {p.title} · {iqd(p.amount)}
                    </span>
                  </span>
                  <span className="lr-when">{tr('release in {d}', { d: daysLong(DUE_IN[p.id]) })}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Changed this week')}</h2>
            <button className="btn ghost sm" onClick={onOpenBrief}>
              {tr('Weekly brief')} <ArrowRight size={12} className="flip" />
            </button>
          </header>
          <ul className="low-week">
            <li className="lw-head">
              <span />
              <span>{tr('This week')}</span>
              <span>{tr('Last week')}</span>
            </li>
            {week.map((w) => (
              <li key={w.k}>
                <button onClick={w.go}>
                  <span>{w.k}</span>
                  <b className="num">{w.v[0]}</b>
                  <span className="num">{w.v[1]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Recent alerts')}</h2>
            <span className="muted small">{tr('Today')}</span>
          </header>
          <ul className="low-signals">
            {SIGNALS.map((x) => (
              <li key={x.text} className={x.sev}>
                <button onClick={() => openSignal(x.to)} title={x.text}>
                  <i />
                  <span>{x.text}</span>
                  <time>{ago(x.mins)}</time>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── the national breakdowns; each row opens the list behind it ── */}
      <section className="ov-low">
        <div className="panel low-cell">
          <header>
            <h2>{tr('Flags by indicator')}</h2>
            <span className="muted small num">{tr('{a} flags on {b} tenders', { a: fmtInt(TOTAL_FLAGS), b: fmtInt(TOTALS.flagged) })}</span>
          </header>
          <ul className="low-bars">
            {topIndicators.map((i) => (
              <li key={i.id}>
                <button onClick={() => onOpenTenders({ q: i.name })} title={tr('Open the worklist for this indicator')}>
                  <span>{i.name}</span>
                  <span className="lb-track">
                    <i style={{ width: `${(i.count / topIndicators[0].count) * 100}%` }} />
                  </span>
                  <b className="num">{fmtInt(i.count)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Flagged value by stage')}</h2>
            <span className="muted small">{tr('IQD')}</span>
          </header>
          <div className="low-stage" role="img" aria-label={STAGE_SPLIT.map((g) => `${g.label}: ${iqd(g.value)}`).join(' · ')}>
            {STAGE_SPLIT.map((g) => (
              <i
                key={g.id}
                className={g.id}
                style={{ flexGrow: g.value }}
                onMouseMove={(e) =>
                  tip.show(
                    e,
                    <>
                      <b>{g.label}</b>
                      <div className="tip-row"><span>{tr('Flagged tenders')}</span><span>{fmtInt(g.n)}</span></div>
                      <div className="tip-row"><span>{tr('Value')}</span><span>{iqd(g.value)}</span></div>
                      <div>{g.can}</div>
                    </>,
                  )
                }
                onMouseLeave={tip.hide}
              />
            ))}
          </div>
          <ul className="low-stages">
            {STAGE_SPLIT.map((g) => (
              <li key={g.id}>
                <button onClick={() => onOpenTenders({ stage: g.id })} title={tr('Open the worklist at this stage')}>
                  <i className={g.id} />
                  <span>
                    <b>{g.label}</b>
                    <span>{g.can}</span>
                  </span>
                  <b className="num">{iqdBare(g.value)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Flagged value by ministry')}</h2>
            <span className="muted small">{tr('IQD')}</span>
          </header>
          <ul className="low-bars gold">
            {topMinistries.map((m) => (
              <li key={m.id}>
                <button onClick={() => onOpenTenders({ min: m.id })} title={tr('Open the worklist for this ministry')}>
                  <span>{m.short}</span>
                  <span className="lb-track">
                    <i style={{ width: `${(m.flaggedValue / topMinistries[0].flaggedValue) * 100}%` }} />
                  </span>
                  <b className="num">{iqdBare(m.flaggedValue)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

/** What a governorate looks like in the figures: shown when the map is zoomed to it. */
function GovBrief({ g, tenders, onPick, onClose, onOpenTenders }: { g: Governorate; tenders: Tender[]; onPick: (id: string) => void; onClose: () => void; onOpenTenders: () => void }) {
  const national = TOTALS.flaggedValue / TOTALS.value;
  const rank = [...GOVERNORATES].sort((a, b) => b.share - a.share).findIndex((x) => x.id === g.id) + 1;
  const max = Math.max(MAX_SHARE, national) * 1.06;
  const ind = indicatorById(g.topId);
  return (
    <section className="panel raised ov-brief ov-gov" key={g.id}>
      <div className="br-head">
        <span className="gov-ico">
          <MapPinned size={16} />
        </span>
        <span className="br-who">
          <b>{tr('Governorate')}</b>
          <span>{tr('Rank {a} of {b} by share of value flagged', { a: rank, b: GOVERNORATES.length })}</span>
        </span>
        <button className="gov-x" aria-label={tr('Whole country')} onClick={onClose}>
          <X size={15} />
        </button>
      </div>
      <h2 className="display">
        {g.name} <span className="gov-alt">{g.alt}</span>
      </h2>

      <div className="gov-share">
        <div className="gs-top">
          <span className="label">{tr('Share of value flagged')}</span>
          <b className="num">{fmtPct(g.share, 1)}</b>
        </div>
        <div className="gs-bar" role="img" aria-label={`${fmtPct(g.share, 1)} · ${tr('National average {p}', { p: fmtPct(national, 1) })}`}>
          <i style={{ width: `${(g.share / max) * 100}%` }} />
          <em style={{ insetInlineStart: `${(national / max) * 100}%` }} />
        </div>
        <div className="gs-note">
          <em /> {tr('National average {p}', { p: fmtPct(national, 1) })}
        </div>
      </div>

      <dl className="gov-figs">
        <div>
          <dt>{tr('Contract value')}</dt>
          <dd className="num">{iqd(g.value)}</dd>
        </div>
        <div>
          <dt>{tr('Flagged value')}</dt>
          <dd className="num">{iqd(g.flaggedValue)}</dd>
        </div>
        <div>
          <dt>{tr('Tenders flagged')}</dt>
          <dd className="num">{fmtInt(g.flagged)}</dd>
        </div>
      </dl>

      <div className="br-scroll" tabIndex={0} role="region" aria-label={tr('Governorate summary')}>
        <div className="br-why">
          <div className="br-why-head">
            <span className="label">{tr('Most frequent indicator')}</span>
            <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
          </div>
          <p>
            <b>{ind.name}.</b> {ind.what}
          </p>
        </div>
        <div className="gov-q">
          <span className="label">{tr('In the priority queue')}</span>
          {tenders.length ? (
            <ul>
              {tenders.map((t) => (
                <li key={t.id}>
                  <button onClick={() => onPick(t.id)}>
                    <span className="q-n num">{String(t.n).padStart(2, '0')}</span>
                    <span className="gq-t">
                      <b>{t.title}</b>
                      <span>
                        {ministryById(t.ministry).short} · {iqd(t.value)}
                      </span>
                    </span>
                    <Score value={t.score} size={20} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="gq-none">{tr('None of its flagged tenders is in the national priority queue.')}</p>
          )}
        </div>
      </div>

      <div className="br-actions">
        <button className="btn primary" onClick={onOpenTenders}>
          {tr('Open the worklist')} <ArrowRight size={14} className="flip" />
        </button>
        <button className="btn" onClick={onClose}>
          <Minimize2 size={13} /> {tr('Whole country')}
        </button>
      </div>
      <p className="lead-note">
        <Info size={13} />
        <span>
          <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
        </span>
      </p>
    </section>
  );
}
