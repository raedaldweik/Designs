import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Banknote, CalendarClock, Check, Flag, Gavel, Globe, Hand, Hourglass, Info, MapPinned, Minimize2, ShieldCheck, Sparkles, TrendingUp, Undo2 } from 'lucide-react';
import type { Query, Section } from '../App';
import { ScoreRing } from '../components/charts/Charts';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { IraqMap, MAP_STEPS, type MapBox, type MapPin, type MapPoint } from '../components/IraqMap';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Photo, Score, Seg, SevChip, Stat, tabKeys, useNow, useTip } from '../components/ui';
import { APPROVALS, decidedTitle, heroStanding, OPEN_CASES, outcomeOf, WEEK_MOVES } from '../data/cases';
import { DUE_IN, duePayments, PAY_ROWS } from '../data/contracts';
import { CONTRACT_GOV, GOVERNORATES, govById, type Governorate, MAX_SHARE } from '../data/governorates';
import { FAMILY_LABEL, familyOf, indicatorById, INDICATORS, METHOD_LABEL, TOTAL_FLAGS, type Indicator } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS, type Ministry } from '../data/ministries';
import { HERO, HERO_ID, SIGNALS, STAGE_SPLIT, tenderById, TENDERS, type SignalTarget, type Tender } from '../data/tenders';
import { ago, arCount, countdown, daysLong, fmtInt, fmtPct, iqd, iqdBare, iqdParts, SEV_LABEL, usd, type Severity } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';
import { photoForMinistry } from '../data/photos';

type Filter = 'all' | 'open' | 'delivery';
type Layer = 'share' | 'value';
type Breakdown = 'ind' | 'stage' | 'min';
/** opens the tooltip of a mark: under the pointer, or above the mark when it has the keyboard focus */
type TipOn = (node: () => ReactNode) => {
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
  onFocus: (e: React.FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
};

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
const SEVS: Severity[] = ['critical', 'high', 'medium', 'low'];

/** A middle dot never starts a line. */
const nb = (s: string) => s.replace(/ · /g, ' · ');
/** References and Latin initials keep their own order inside Arabic text. */
const isolate = (s: string): ReactNode => (AR ? s.split(/([A-Z]{2,}(?:-[A-Z0-9]+)+)/).map((p, i) => (i % 2 ? <bdi key={i}>{p}</bdi> : p)) : s);
const signed = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');
/** A number of days after "in" (خلال): Arabic puts the dual in the genitive there. */
const within = (n: number) => (AR && n === 2 ? 'يومين' : daysLong(n));

/** A headline sum with its unit in words: IQD 48.6 trillion. */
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

/** A sum in a narrow tile: the figure, and its unit under it. */
function Fig({ bn }: { bn: number }) {
  const p = iqdParts(bn);
  return (
    <>
      <b className="num">{p.v}</b>
      <small>{AR ? `${p.unit} د.ع` : `IQD ${p.unit === 'tn' ? 'trillion' : 'billion'}`}</small>
    </>
  );
}

/** True on a short laptop window, where the page is one screen and the brief draws its ring smaller. */
function useShort(px = 860) {
  const q = `(min-width: 1181px) and (min-height: 600px) and (max-height: ${px}px)`;
  const [short, setShort] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(q).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia(q);
    const on = () => setShort(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return short;
}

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
  const [brk, setBrk] = useState<Breakdown>('ind');
  const [hover, setHover] = useState<string | null>(null);
  // a severity pointed at in the map legend: its pins and queue rows stay lit
  const [hiSev, setHiSev] = useState<Severity | null>(null);
  const ctip = useChartTip();
  // the governorate the map is zoomed to, and whether its summary or a tender's brief is in the side pane
  const focus = gov && govById(gov) ? gov : null;
  const [govCard, setGovCard] = useState(!!focus && !selectedId);
  const short = useShort();
  const shorter = useShort(800);

  // The map is drawn across the whole page and fitted to the gap between the panes. The governorate picker, the layer
  // switch and the legend sit in corners the country leaves empty, so the country takes the full height; zoomed in, it
  // keeps clear of them instead. Labels keep clear of all three.
  const bgRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ key: string; w: number; h: number; gap: [number, number, number, number]; legend: number; top: number; avoid: MapBox[] }>({
    key: '', w: 0, h: 0, gap: [0, 0, 0, 0], legend: 0, top: 0, avoid: [],
  });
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
      const legend = Math.round(lg?.height ?? 0);
      // how far down the controls reach: one row sits in the empty corners, a second row would sit on the country
      const top = Math.round(Math.max(0, ...tops.map((r) => r.bottom - g.top)));
      const key = [Math.round(b.width), Math.round(b.height), gap.join(), legend, top, avoid.flat().join()].join('|');
      setBox((p) => (p.key === key ? p : { key, w: Math.round(b.width), h: Math.round(b.height), gap, legend, top, avoid }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const r of [bgRef, gapRef, topRef, legendRef]) if (r.current) ro.observe(r.current);
    return () => ro.disconnect();
  }, [focus, layer, filter]);
  const pad: [number, number, number, number] = [
    box.gap[0] + (focus || box.top > 44 ? Math.max(box.top, 36) + 14 : 10),
    box.gap[1] + 4,
    box.gap[2] + (focus ? box.legend + 14 : 10),
    box.gap[3] + 4,
  ];

  const tip = useTip();
  const tipOn: TipOn = (node) => ({
    onMouseMove: (e) => tip.show(e, node()),
    onMouseLeave: tip.hide,
    onFocus: (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      tip.show({ clientX: r.left + r.width / 2, clientY: r.top }, node());
    },
    onBlur: tip.hide,
  });
  const now = useNow();

  const fg = focus ? (govById(focus) ?? null) : null;
  // the queue and its counts follow the governorate in focus
  const inScope = TENDERS.filter((t) => !focus || t.gov === focus);
  const nOpen = inScope.filter((t) => t.preSignature).length;
  const list = inScope.filter((t) => (filter === 'all' ? true : filter === 'open' ? t.preSignature : !t.preSignature));
  // a tender from outside the governorate in focus is not shown as if it belonged to it
  const asked = selectedId ? (tenderById(selectedId) ?? null) : null;
  const scoped = asked && (!focus || asked.gov === focus) ? asked : null;
  const sel: Tender | null = scoped ?? (focus ? (list[0] ?? inScope[0] ?? null) : tenderById(HERO_ID)!);
  const showGov = !!fg && (govCard || !scoped);
  const pinned = scoped?.id ?? (focus ? null : sel?.id ?? null);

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

  /* what the officer has done today changes the figures on this page too */
  const standing = heroStanding(rulings);
  const waiting = APPROVALS.filter((a) => !rulings[a.id]);
  const ruled = APPROVALS.filter((a) => rulings[a.id]);
  const nHolds = Object.keys(holds).length;
  const stageOf = (t: Tender) => (t.id === HERO_ID && standing.stage) || t.stage;
  /* the two payment requests due soonest that nobody has held yet */
  const duePay = duePayments(holds);
  const nDec = waiting.length;
  const nPay = duePay.length;
  const week: { k: string; v: readonly [number, number]; go: () => void; to: string }[] = [
    { k: tr('New flagged tenders'), v: WEEK_MOVES.flagged, go: () => onOpenTenders(), to: tr('Open the worklist') },
    { k: tr('Cases opened'), v: WEEK_MOVES.cases, go: () => onOpen('cases'), to: tr('Open the cases') },
    { k: tr('Awards held'), v: [WEEK_MOVES.awardsHeld[0] + (standing.held ? 1 : 0), WEEK_MOVES.awardsHeld[1]], go: () => onOpenTenders({ stage: 'award' }), to: tr('Open the worklist at this stage') },
    { k: tr('Payments held'), v: [WEEK_MOVES.paymentsHeld[0] + nHolds, WEEK_MOVES.paymentsHeld[1]], go: () => onOpen('contracts'), to: tr('Open payment monitoring') },
    // an approved referral waits for the head of oversight's signature, so it is not counted until signed
    { k: tr('Files referred'), v: WEEK_MOVES.referred, go: () => onOpen('cases'), to: tr('Open the cases') },
  ];
  const openSignal = (to: SignalTarget) =>
    to.kind === 'tender' ? onOpenFile(to.id!) : to.kind === 'contract' ? onOpenContract(to.id!) : to.kind === 'request' ? onOpenRequest(to.id!) : onOpen('networks');

  /* ── a governorate scope: what the sample data can tell for one governorate follows it; the rest says it is national ── */
  const govOfId = (id?: string | null) => (id ? (tenderById(id)?.gov ?? CONTRACT_GOV[id] ?? null) : null);
  const ours = (gid: string | null) => !focus || gid === focus;
  // every decision waiting is on the case of one tender, so the decisions are in a governorate's scope only when that tender is
  const decGov = govOfId(HERO_ID);
  const decOurs = ours(decGov);
  const signalGov = (to: SignalTarget) =>
    to.kind === 'tender' || to.kind === 'contract' ? govOfId(to.id) : to.kind === 'request' ? govOfId(PAY_ROWS.find((r) => r.id === to.id)?.contractId) : null;
  /** the label on the edge of a pane while a governorate is in focus: its name in gold, or "All of Iraq" in grey */
  const scopeTag = (own: boolean) =>
    fg ? (
      <span className={`scope-tag ${own ? 'own' : ''}`}>
        {own ? <MapPinned size={11} strokeWidth={2.2} /> : <Globe size={11} strokeWidth={2.2} />}
        {own ? fg.name : tr('All of Iraq')}
      </span>
    ) : null;
  const national = fg ? 'is-national' : '';
  /* decisions still waiting come first and are counted; those taken today follow, muted, under their own line */
  const caseLine = AR ? arCount(nDec, 'قرار واحد', 'قراران', 'قرارات', 'قراراً') : `${nDec} ${nDec === 1 ? 'decision' : 'decisions'}`;
  const payLine = AR ? arCount(nPay, 'معاملة صرف واحدة', 'معاملتا صرف', 'معاملات صرف', 'معاملة صرف') : `${nPay} ${nPay === 1 ? 'payment request' : 'payment requests'}`;

  // four classes across the full range: equal steps of share, or of value on a compressed scale
  const maxV = Math.max(...GOVERNORATES.map((g) => g.value));
  const minV = Math.min(...GOVERNORATES.map((g) => g.value));
  const minS = Math.min(...GOVERNORATES.map((g) => g.share));
  const values = useMemo(() => {
    const classed = (v: number) => (Math.min(3, Math.floor(v * 4)) + 0.5) / 4;
    return Object.fromEntries(
      GOVERNORATES.map((g) => [g.id, classed(layer === 'share' ? (g.share - minS) / (MAX_SHARE - minS) : Math.pow(g.value / maxV, 0.55))]),
    );
  }, [layer]);
  const pins: MapPin[] = useMemo(
    () => list.map((t) => ({ id: t.id, n: t.n, lon: t.lon, lat: t.lat, sev: t.sev, title: t.title, sub: `${ministryById(t.ministry).short} · ${iqd(t.value)} · ${tr('score {n}', { n: t.score })}` })),
    [list.map((t) => t.id).join()],
  );
  const sevCounts = SEVS.map((s) => ({ sev: s, n: list.filter((t) => t.sev === s).length })).filter((x) => x.n > 0);
  const topIndicators = useMemo(() => [...INDICATORS].sort((a, b) => b.count - a.count).slice(0, 6), []);
  const topMinistries = useMemo(() => [...MINISTRIES].sort((a, b) => b.flaggedValue - a.flaggedValue).slice(0, 6), []);
  const flaggedTotal = STAGE_SPLIT.reduce((s, g) => s + g.value, 0);

  /* ── what each mark says when it is pointed at or reached with the keyboard ── */
  const govTip = (g: Governorate) => (
    <>
      <b>{g.name}</b> <span className="muted">{g.alt}</span>
      <div className="tip-row"><span>{tr('Contract value')}</span><span>{iqd(g.value)}</span></div>
      <div className="tip-row"><span>{tr('Flagged value')}</span><span>{iqd(g.flaggedValue)}</span></div>
      <div className="tip-row"><span>{tr('Share of value flagged')}</span><span><bdi>{fmtPct(g.share, 1)}</bdi></span></div>
      <div className="tip-row"><span>{tr('Tenders flagged')}</span><span>{fmtInt(g.flagged)}</span></div>
      <div className="tip-row"><span>{tr('Tenders in the queue')}</span><span>{TENDERS.filter((t) => t.gov === g.id).length}</span></div>
      <div className="tip-row"><span>{tr('Most frequent')}</span><span>{g.top}</span></div>
      {focus !== g.id && <div className="tip-hint">{tr('Select to zoom in')}</div>}
    </>
  );
  const pinTip = (t: Tender) => (
    <>
      <b>{nb(t.title)}</b>
      <div className="tip-row"><span>{tr('Ministry')}</span><span>{ministryById(t.ministry).short}</span></div>
      <div className="tip-row"><span>{tr('Risk score')}</span><span>{t.score}</span></div>
      <div className="tip-row"><span>{tr('Value')}</span><span>{iqd(t.value)}</span></div>
      <div className="tip-row"><span>{tr('Stage')}</span><span>{stageOf(t)}</span></div>
      <div className="tip-row"><span>{tr('Lead indicator')}</span><span>{indicatorById(t.flags[0]).name}</span></div>
      {t.id !== pinned && <div className="tip-hint">{tr('Select for the risk brief')}</div>}
    </>
  );
  const classTip = (i: number) => {
    const inClass = GOVERNORATES.filter((g) => Math.min(3, Math.floor(values[g.id] * 4)) === i);
    const range =
      layer === 'share'
        ? [minS + ((MAX_SHARE - minS) * i) / 4, minS + ((MAX_SHARE - minS) * (i + 1)) / 4].map((v) => fmtPct(v, 1))
        : [maxV * Math.pow(i / 4, 1 / 0.55), maxV * Math.pow((i + 1) / 4, 1 / 0.55)].map((v, k) => iqd(k === 0 ? Math.max(v, minV) : v));
    return (
      <>
        <b>
          <bdi>{range[0]}</bdi> – <bdi>{range[1]}</bdi>
        </b>
        <div>{inClass.length ? inClass.map((g) => g.name).join(AR ? '، ' : ', ') : tr('No governorate in this class')}</div>
      </>
    );
  };
  const weekTip = (w: (typeof week)[number]) => (
    <>
      <b>{w.k}</b>
      <div className="tip-row"><span>{tr('This week')}</span><span>{w.v[0]}</span></div>
      <div className="tip-row"><span>{tr('Last week')}</span><span>{w.v[1]}</span></div>
      <div className="tip-row"><span>{tr('Change')}</span><span><bdi>{signed(w.v[0] - w.v[1])}</bdi></span></div>
      <div className="tip-hint">{w.to}</div>
    </>
  );
  const indTip = (i: Indicator) => (
    <>
      <b>{i.name}</b>
      <div className="tip-row"><span>{tr('Flags')}</span><span>{fmtInt(i.count)}</span></div>
      <div className="tip-row"><span>{tr('Share of all flags')}</span><span><bdi>{fmtPct(i.count / TOTAL_FLAGS, 1)}</bdi></span></div>
      <div className="tip-row"><span>{tr('Method')}</span><span>{METHOD_LABEL[i.method]}</span></div>
      <div className="tip-hint">{tr('Open the worklist filtered to {f}', { f: FAMILY_LABEL[familyOf(i.id)] })}</div>
    </>
  );
  const minTip = (m: Ministry) => (
    <>
      <b>{m.name}</b>
      <div className="tip-row"><span>{tr('Flagged value')}</span><span>{iqd(m.flaggedValue)}</span></div>
      <div className="tip-row"><span>{tr('Share of flagged value')}</span><span><bdi>{fmtPct(m.flaggedValue / TOTALS.flaggedValue, 1)}</bdi></span></div>
      <div className="tip-row"><span>{tr('Tenders flagged')}</span><span>{fmtInt(m.flagged)}</span></div>
      <div className="tip-hint">{tr('Open the worklist for this ministry')}</div>
    </>
  );
  const stageTip = (g: (typeof STAGE_SPLIT)[number]) => (
    <>
      <b>{g.label}</b>
      <div className="tip-row"><span>{tr('Flagged tenders')}</span><span>{fmtInt(g.n)}</span></div>
      <div className="tip-row"><span>{tr('Value')}</span><span>{iqd(g.value)}</span></div>
      <div className="tip-row"><span>{tr('Share of flagged value')}</span><span><bdi>{fmtPct(g.value / flaggedTotal, 0)}</bdi></span></div>
      <div>{g.can}</div>
      <div className="tip-hint">{tr('Open the worklist at this stage')}</div>
    </>
  );
  const SEV_RANGE: Record<Severity, string> = { critical: tr('Score 85 or above'), high: tr('Score 70 to 84'), medium: tr('Score 50 to 69'), low: tr('Score below 50') };
  const sevTip = (s: Severity) => {
    const ts = list.filter((t) => t.sev === s);
    return (
      <>
        <b>
          {SEV_LABEL[s]} · {tr('{n} in the queue', { n: ts.length })}
        </b>
        <div className="muted">{SEV_RANGE[s]}</div>
        {ts.map((t) => (
          <TipRow
            key={t.id}
            label={
              <>
                <span className="num">{String(t.n).padStart(2, '0')}</span> {ministryById(t.ministry).short} · {t.place}
              </>
            }
            value={t.score}
          />
        ))}
        <div className="tip-note">{tr('Lit on the map and in the queue')}</div>
      </>
    );
  };
  /** a legend entry lights its own pins and queue rows while it is pointed at or has the focus */
  const sevMark = (s: Severity, n: number) => {
    const m = markProps<HTMLSpanElement>(ctip, () => sevTip(s), { label: `${SEV_LABEL[s]} ${n}`, role: 'group' });
    return {
      ...m,
      onMouseEnter: (e: React.MouseEvent<HTMLSpanElement>) => {
        setHiSev(s);
        m.onMouseEnter(e);
      },
      onMouseLeave: () => {
        setHiSev(null);
        m.onMouseLeave();
      },
      onFocus: (e: React.FocusEvent<HTMLSpanElement>) => {
        setHiSev(s);
        m.onFocus(e);
      },
      onBlur: () => {
        setHiSev(null);
        m.onBlur();
      },
    };
  };
  const ringInfo = sel ? (
    <>
      <TipRow label={tr('Indicators')} value={sel.flags.length} />
      <TipRow label={tr('Stage')} value={stageOf(sel)} />
    </>
  ) : null;

  return (
    <div className="view oversight">
      <h1 className="vh">{tr('National overview')}</h1>
      <div className="ov-stage fit-grow">
        {/* ── Iraq at night, behind everything ── */}
        <div className="ov-bg" ref={bgRef}>
          <IraqMap
            w={box.w}
            h={box.h}
            pad={pad}
            avoid={box.avoid}
            values={values}
            tone={layer === 'share' ? 'gold' : 'grey'}
            hiSev={hiSev}
            pins={pins}
            selected={pinned}
            onSelect={pick}
            focus={focus}
            onPickGov={zoomTo}
            flows
            labels
            context
            hoverGov={hover}
            onHoverGov={(id, p) => {
              setHover(id);
              const g = id ? govById(id) : null;
              if (!g || !p) return tip.hide();
              tip.show(p, govTip(g));
            }}
            onHoverPin={(id, p: MapPoint | undefined) => {
              const t = id ? tenderById(id) : null;
              if (!t || !p) return tip.hide();
              setHover(null);
              tip.show(p, pinTip(t));
            }}
          />
        </div>

        {/* ── headline figures, one tile each; every one opens what it counts ── */}
        <section className={`ov-kpis ${fg ? 'is-scoped' : ''}`} aria-label={fg ? tr('Figures for {g} and for all of Iraq', { g: fg.name }) : tr('National figures')}>
          {/* a governorate in focus: the two figures the sample data holds per governorate follow it */}
          <button className="panel kpi" onClick={() => onOpen('analytics')} title={tr('Open the ministry scorecard')}>
            {scopeTag(true)}
            <Stat
              label={
                <>
                  <Banknote size={14} strokeWidth={2.1} />
                  <span>{tr('Contract value monitored in 2026')}</span>
                </>
              }
              value={<Sum bn={fg ? fg.value : TOTALS.value} />}
              note={fg ? `${usd(fg.value)} · ${tr('{p} of the national total', { p: fmtPct(fg.value / TOTALS.value, 0) })}` : `${usd(TOTALS.value)} · ${tr('{n} tenders', { n: fmtInt(TOTALS.tenders) })}`}
            />
          </button>
          <button className="panel kpi" onClick={() => (fg ? onOpenTenders({ gov: fg.id }) : onOpenTenders())} title={tr('Open the worklist')}>
            {scopeTag(true)}
            <Stat
              label={
                <>
                  <Flag size={14} strokeWidth={2.1} />
                  <span>{tr('Flagged tenders')}</span>
                </>
              }
              value={fmtInt(fg ? fg.flagged : TOTALS.flagged)}
              aside={
                fg ? undefined : (
                  <span className="delta bad">
                    <TrendingUp size={12} strokeWidth={2.4} />
                    {tr('+{n} this week', { n: TOTALS.flaggedThisWeek })}
                  </span>
                )
              }
              note={
                <>
                  {iqd(fg ? fg.flaggedValue : TOTALS.flaggedValue)} · {tr('{p} of value', { p: fmtPct(fg ? fg.share : TOTALS.flaggedValue / TOTALS.value, 1) })}
                </>
              }
            />
          </button>
          <button className={`panel kpi is-key ${national}`} onClick={() => onOpenTenders({ stage: 'award', score: '70' })} title={tr('Open the worklist: awards pending signature, score 70 or above')}>
            {scopeTag(false)}
            <Stat
              label={
                <>
                  <Hourglass size={14} strokeWidth={2.1} />
                  <span>{tr('High-risk awards pending signature')}</span>
                </>
              }
              value={TOTALS.pausable - (standing.held ? 1 : 0)}
              aside={<span className="delta gold">{standing.held ? tr('1 held today') : tr('score 70 or above')}</span>}
              note={tr('{v} not yet committed', { v: iqd(TOTALS.pausableValue - (standing.held ? HERO.bids[0].price : 0)) })}
            />
          </button>
          <button className={`panel kpi ${waiting.length ? 'is-due' : ''} ${decOurs ? '' : national}`} onClick={() => onOpenCase(HERO.caseId, 'decisions')} title={tr('Open the decisions')}>
            {scopeTag(decOurs)}
            <Stat
              label={
                <>
                  <Gavel size={14} strokeWidth={2.1} />
                  <span>{tr('Decisions waiting for you')}</span>
                </>
              }
              value={waiting.length}
              aside={waiting.length ? <span className="delta bad">{tr('due in {d}', { d: within(left.d) })}</span> : <span className="delta ok">{tr('{n} taken today', { n: ruled.length })}</span>}
              /* the decisions are all on one case, and the tile says so */
              note={
                waiting.length ? (
                  <>
                    {waiting.length === 1 ? tr('On case') : tr('All on case')} <bdi className="mono">{HERO.caseId}</bdi>
                  </>
                ) : (
                  tr('{n} open cases', { n: OPEN_CASES })
                )
              }
            />
          </button>
          <button className={`panel kpi ${national}`} onClick={() => onOpen('cases')} title={tr('Counted from cases resolved in 2026: awards held, re-tendered or repriced')}>
            {scopeTag(false)}
            <Stat
              label={
                <>
                  <ShieldCheck size={14} strokeWidth={2.1} />
                  <span>{tr('Value protected in 2026')}</span>
                </>
              }
              value={<Sum bn={TOTALS.protectedValue} />}
              note={tr('Held, re-tendered or repriced')}
            />
          </button>
        </section>

        <div className="ov-mid">
          {/* ── priority queue ── */}
          <Panel
            className="ov-queue"
            title={tr('Priority queue')}
            right={
              fg ? (
                <span className="q-in">
                  <MapPinned size={12} /> {fg.name}
                </span>
              ) : (
                <AiTag kind="ml" label={tr('Ranked by score')} />
              )
            }
          >
            <div className="ov-filter">
              <Seg
                label={tr('Filter the queue')}
                value={filter}
                onChange={setFilter}
                options={[
                  { v: 'all', label: <>{tr('All')}<b className="seg-n num">{inScope.length}</b></> },
                  { v: 'open', label: <>{tr('Before signature')}<b className="seg-n num">{nOpen}</b></> },
                  { v: 'delivery', label: <>{tr('Signed')}<b className="seg-n num">{inScope.length - nOpen}</b></> },
                ]}
              />
            </div>
            {fg && list.length === 0 && <p className="q-none">{tr('No tender from this governorate is in the priority queue with this filter.')}</p>}
            <ol className={`q-list scroll-cue ${hiSev ? 'is-hi' : ''}`}>
              {list.map((t) => (
                <li key={t.id}>
                  <button className={`q-row ${t.sev} ${t.id === pinned ? 'on' : ''} ${hiSev === t.sev ? 'hi' : ''}`} onClick={() => pick(t.id)} onDoubleClick={() => onOpenFile(t.id)}>
                    <span className="q-n num">{String(t.n).padStart(2, '0')}</span>
                    <MinistryLogo id={t.ministry} size={30} />
                    <span className="q-main">
                      <span className="q-title">{nb(t.title)}</span>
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
            <div className="map-top" ref={topRef}>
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
                  { v: 'share', label: tr('Share flagged') },
                  { v: 'value', label: tr('Contract value') },
                ]}
              />
            </div>
            <div className={`map-legend tone-${layer === 'share' ? 'gold' : 'grey'}`} ref={legendRef}>
              <div className="ml-ramp">
                <span className="ml-k">{layer === 'share' ? tr('Share flagged') : tr('Contract value')}</span>
                <span className="num">{layer === 'share' ? <bdi>{fmtPct(minS, 0)}</bdi> : iqd(minV)}</span>
                <span className="ml-steps">
                  {MAP_STEPS.map((o, i) => (
                    <i key={i} role="img" tabIndex={0} aria-label={tr('Class {n} of 4', { n: i + 1 })} style={{ '--o': o } as React.CSSProperties} {...tipOn(() => classTip(i))} />
                  ))}
                </span>
                <span className="num">{layer === 'share' ? <bdi>{fmtPct(MAX_SHARE, 0)}</bdi> : iqd(maxV)}</span>
              </div>
              <div className="ml-pins">
                <span className="ml-k">{tr('In the queue')}</span>
                {sevCounts.map((x) => (
                  <span key={x.sev} className={`ml-sev ${x.sev} ${hiSev === x.sev ? 'on' : ''}`} {...sevMark(x.sev, x.n)}>
                    <i />
                    {SEV_LABEL[x.sev]} <b className="num">{x.n}</b>
                  </span>
                ))}
              </div>
              <div className="ml-line" title={tr('A line joins each tender to the ministry in Baghdad that is paying for it')}>
                <i />
                {tr('Tender to its ministry in Baghdad')}
              </div>
            </div>
            {tip.el}
            {ctip.el}
          </div>

          {/* ── the side pane: a governorate's summary, or the risk brief for the selected tender ── */}
          {showGov && fg ? (
            <GovBrief g={fg} tenders={inScope} onPick={pick} onOpenTenders={() => onOpenTenders({ gov: fg.id })} tipOn={tipOn} />
          ) : sel ? (
            <section className="panel raised ov-brief" key={sel.id}>
              <Photo id={photoForMinistry(sel.ministry)} className="card-photo" />
              {fg && (
                <button className="br-back" onClick={() => setGovCard(true)}>
                  <ArrowLeft size={13} className="flip" /> {tr('{g} governorate', { g: fg.name })}
                </button>
              )}
              <div className="br-head">
                <MinistryLogo id={sel.ministry} size={shorter ? 24 : 30} />
                <span className="br-who">
                  <b>{shorter ? ministryById(sel.ministry).short : ministryById(sel.ministry).brief}</b>
                  <span>
                    <span className="br-place">{sel.place} · </span>
                    <bdi className="mono">{sel.id}</bdi>
                  </span>
                </span>
                <span className="br-n num">{String(sel.n).padStart(2, '0')}</span>
              </div>
              <h2 className="display">{nb(sel.title)}</h2>

              <div className="br-score">
                <ScoreRing score={sel.score} size={shorter ? 56 : short ? 62 : 78} info={ringInfo} infoText={AR ? arCount(sel.flags.length, 'مؤشر واحد', 'مؤشران', 'مؤشرات', 'مؤشراً') : `${sel.flags.length} ${sel.flags.length === 1 ? 'indicator' : 'indicators'}`} />
                {/* the value, then the severity and the stage: they flow onto two lines at any width, and the severity always has its chip */}
                <div className="br-figs">
                  <div className="br-value">
                    <span className="stat-val">
                      <Money bn={sel.value} />
                    </span>
                    <span className="muted small">{usd(sel.value)}</span>
                  </div>
                  <SevChip sev={sel.sev} />
                  <span className="chip br-stage">{stageOf(sel)}</span>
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
                      {AR ? within(left.d) : `${left.d}d`} <span className="en">{left.clock}</span>
                    </b>
                  </div>
                ) : (
                  <div className="br-clock quiet">
                    {tr('Latest alert')} {ago(sel.mins)}
                  </div>
                )}
              </div>

              <div className="br-scroll scroll-cue" tabIndex={0} role="region" aria-label={tr('Risk summary')}>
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
          ) : null}
        </div>
      </div>

      {/* ── what is waiting, what moved, what came in, and the national breakdowns: one row, each list scrolling in its own panel ── */}
      <section className={`ov-low ${fg ? 'is-scoped' : ''}`}>
        {/* everything waiting on the officer, wherever it is: the decisions on their case first, then the payment requests;
            what was decided today follows, muted, and is not counted */}
        <div className={`panel low-cell low-wait ${national}`}>
          {scopeTag(false)}
          <header>
            <h2>{tr('Waiting for a decision')}</h2>
            {nDec + nPay === 0 && <span className="muted small">{tr('Nothing waiting')}</span>}
          </header>
          <ul className="low-rows scroll-cue">
            {nDec > 0 && (
              <li className={`lr-group ${decOurs ? 'ours' : ''}`}>
                <span className="lr-gt" title={`${caseLine} ${tr('on case')} ${HERO.caseId} · ${tr('Basra North substations')}`}>
                  <b>{caseLine}</b>
                  <span className="lr-on"> {tr('on case')} </span>
                  <span className="lr-dot"> · </span>
                  <bdi className="mono">{HERO.caseId}</bdi>
                </span>
                <span className="lr-when bad">{tr('by {d}', { d: HERO.timeline[5].at })}</span>
              </li>
            )}
            {waiting.map((a) => (
              <li key={a.id} className={decOurs ? 'ours' : ''}>
                <button className="lr-one" onClick={() => onOpenCase(HERO.caseId, 'decisions')} title={`${a.title} · ${tr('Basra North substations')} · ${HERO.caseId}`}>
                  <span className="lr-ic">
                    <Gavel size={13} />
                  </span>
                  <span className="lr-t">{a.title}</span>
                </button>
              </li>
            ))}
            {nPay > 0 && (
              <li className="lr-group">
                <span className="lr-gt">
                  <b>{payLine}</b>
                </span>
              </li>
            )}
            {duePay.map((p) => (
              <li key={p.id} className={ours(govOfId(p.contractId)) ? 'ours' : ''}>
                <button onClick={() => onOpenRequest(p.id)}>
                  <span className="lr-ic">
                    <Hand size={13} />
                  </span>
                  {/* the group line names them payment requests: each row leads with its reference, which stays whole */}
                  <span className="lr-main">
                    <b>
                      <bdi className="mono">{p.id}</bdi>
                    </b>
                    <span>
                      {iqd(p.amount)} · {p.title}
                    </span>
                  </span>
                  <span className="lr-when">{tr('release in {d}', { d: within(DUE_IN[p.id]) })}</span>
                </button>
              </li>
            ))}
            {ruled.length > 0 && (
              <li className={`lr-group lr-taken ${decOurs ? 'ours' : ''}`}>
                <span className="lr-gt">{tr('Taken today')}</span>
              </li>
            )}
            {ruled.map((a) => {
              const r = rulings[a.id]!;
              const back = r.verdict !== 'approved';
              return (
                <li key={a.id} className={decOurs ? 'ours' : ''}>
                  <button className={`lr-one taken ${back ? 'back' : 'done'}`} onClick={() => onOpenCase(HERO.caseId, 'decisions')}>
                    <span className="lr-ic">{back ? <Undo2 size={13} /> : <Check size={13} strokeWidth={2.6} />}</span>
                    <span className="lr-t">{back ? a.title : decidedTitle(a, r)}</span>
                    <span className="lr-when">{back ? tr('Sent back') : a.id === 'refer' ? tr('Awaiting signature') : tr('Approved')}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className={`panel low-cell ${national}`}>
          {scopeTag(false)}
          <header>
            <h2>{tr('Changed this week')}</h2>
            <button className="low-link" onClick={onOpenBrief}>
              {tr('Weekly brief')} <ArrowRight size={12} className="flip" />
            </button>
          </header>
          <ul className="low-week scroll-cue">
            <li className="lw-head" aria-hidden="true">
              <span />
              <span>{tr('This week')}</span>
              <span>{tr('Last week')}</span>
            </li>
            {week.map((w) => (
              <li key={w.k}>
                <button onClick={w.go} {...tipOn(() => weekTip(w))}>
                  <span>{w.k}</span>
                  <b className="num">{w.v[0]}</b>
                  <span className="num">
                    <span className="vh">{tr('Last week')} </span>
                    {w.v[1]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className={`panel low-cell ${national}`}>
          {scopeTag(false)}
          <header>
            <h2>{tr('Recent alerts')}</h2>
            <span className="muted small">{tr('Today')}</span>
          </header>
          <ul className="low-signals scroll-cue">
            {SIGNALS.map((x) => (
              <li key={x.text} className={`${x.sev} ${ours(signalGov(x.to)) ? 'ours' : ''}`}>
                <button onClick={() => openSignal(x.to)}>
                  <i />
                  <span>{isolate(nb(x.text))}</span>
                  <time>{ago(x.mins)}</time>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* ── the national breakdowns; each bar opens the list behind it ── */}
        <div className={`panel low-cell low-brk ${national}`}>
          {scopeTag(false)}
          <header>
            <h2 id="brk-h">{tr('Breakdown')}</h2>
            <div className="brk-tabs" role="tablist" aria-labelledby="brk-h" onKeyDown={tabKeys}>
              {(
                [
                  ['ind', tr('Indicator')],
                  ['stage', tr('Stage')],
                  ['min', tr('Ministry')],
                ] as [Breakdown, string][]
              ).map(([k, label]) => (
                <button key={k} role="tab" id={`brk-${k}`} aria-selected={brk === k} aria-controls="brk-panel" tabIndex={brk === k ? 0 : -1} onClick={() => setBrk(k)}>
                  {label}
                </button>
              ))}
            </div>
          </header>
          <div className="brk-body scroll-cue" id="brk-panel" role="tabpanel" aria-labelledby={`brk-${brk}`}>
            {brk === 'ind' && (
              <ul className="low-bars">
                {topIndicators.map((i) => (
                  <li key={i.id}>
                    <button onClick={() => onOpenTenders({ fam: familyOf(i.id) })} {...tipOn(() => indTip(i))}>
                      <span>{i.name}</span>
                      <span className="lb-track">
                        <i style={{ width: `${(i.count / topIndicators[0].count) * 100}%` }} />
                      </span>
                      <b className="num">{fmtInt(i.count)}</b>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {brk === 'stage' && (
              <>
                <div className="low-stage">
                  {STAGE_SPLIT.map((g) => (
                    <button key={g.id} className={g.id} style={{ flexGrow: g.value }} aria-label={`${g.label}: ${iqd(g.value)}`} onClick={() => onOpenTenders({ stage: g.id })} {...tipOn(() => stageTip(g))} />
                  ))}
                </div>
                <ul className="low-stages">
                  {STAGE_SPLIT.map((g) => (
                    <li key={g.id}>
                      <button onClick={() => onOpenTenders({ stage: g.id })} {...tipOn(() => stageTip(g))}>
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
              </>
            )}
            {brk === 'min' && (
              <ul className="low-bars">
                {topMinistries.map((m) => (
                  <li key={m.id}>
                    <button onClick={() => onOpenTenders({ min: m.id })} {...tipOn(() => minTip(m))}>
                      <span>{m.short}</span>
                      <span className="lb-track">
                        <i style={{ width: `${(m.flaggedValue / topMinistries[0].flaggedValue) * 100}%` }} />
                      </span>
                      <b className="num">{iqdBare(m.flaggedValue)}</b>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** What a governorate looks like in the figures: shown when the map is zoomed to it. The way back to the whole country is on the map. */
function GovBrief({ g, tenders, onPick, onOpenTenders, tipOn }: { g: Governorate; tenders: Tender[]; onPick: (id: string) => void; onOpenTenders: () => void; tipOn: TipOn }) {
  const national = TOTALS.flaggedValue / TOTALS.value;
  const rank = [...GOVERNORATES].sort((a, b) => b.share - a.share).findIndex((x) => x.id === g.id) + 1;
  const max = Math.max(MAX_SHARE, national) * 1.06;
  const ind = indicatorById(g.topId);
  const diff = (g.share - national) * 100;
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
      </div>
      <h2 className="display">
        {g.name} <span className="gov-alt">{g.alt}</span>
      </h2>

      <div className="br-scroll scroll-cue" tabIndex={0} role="region" aria-label={tr('Governorate summary')}>
        <div className="gov-share">
          <div className="gs-top">
            <span className="label">{tr('Share of value flagged')}</span>
            <b className="num">
              <bdi>{fmtPct(g.share, 1)}</bdi>
            </b>
          </div>
          <div
            className="gs-bar"
            tabIndex={0}
            role="img"
            aria-label={`${fmtPct(g.share, 1)} · ${tr('National average {p}', { p: fmtPct(national, 1) })}`}
            {...tipOn(() => (
              <>
                <b>{g.name}</b>
                <div className="tip-row"><span>{tr('Share of value flagged')}</span><span><bdi>{fmtPct(g.share, 1)}</bdi></span></div>
                <div className="tip-row"><span>{tr('National average')}</span><span><bdi>{fmtPct(national, 1)}</bdi></span></div>
                <div className="tip-row"><span>{tr('Difference')}</span><span><bdi>{`${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(1)}`}</bdi> {tr('points')}</span></div>
                <div className="tip-row"><span>{tr('Rank')}</span><span>{tr('{a} of {b}', { a: rank, b: GOVERNORATES.length })}</span></div>
              </>
            ))}
          >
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
            <dd>
              <Fig bn={g.value} />
            </dd>
          </div>
          <div>
            <dt>{tr('Flagged value')}</dt>
            <dd>
              <Fig bn={g.flaggedValue} />
            </dd>
          </div>
          <div>
            <dt>{tr('Tenders flagged')}</dt>
            <dd>
              <b className="num">{fmtInt(g.flagged)}</b>
            </dd>
          </div>
        </dl>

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
                      <b>{nb(t.title)}</b>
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
