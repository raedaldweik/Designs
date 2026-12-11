import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleDashed, FileSearch, Flag, Gauge, Hourglass, Image as ImageIcon, Info, ScanText, TriangleAlert, Undo2 } from 'lucide-react';
import { ScoreRing } from '../components/charts/Charts';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Photo, Rich, Score, SevChip, tabKeys, useNow, useSize } from '../components/ui';
import { APPROVALS, caseByTender, heroStanding, outcomeOf } from '../data/cases';
import { CONTRACTS } from '../data/contracts';
import { indicatorById, METHOD_LABEL, PHASE_LABEL } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { EVIDENCE, LINK_LABEL, RINGS } from '../data/network';
import { photoForMinistry } from '../data/photos';
import { tenderRecord, type RecordNorm, type RecordStep, type TenderRecord } from '../data/tenderRecords';
import { HERO, HERO_ID, independentPoints, lineItemPoints, nextStep, STAGE_SPLIT, stageGroup, tenderById, TENDERS, type Tender } from '../data/tenders';
import { countdown, daysLong, daysShort, fmtPct, iqd, usd } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
/** Bidders are lettered; Arabic uses its own first three letters. */
const letter = (k: string) => (AR ? ({ A: 'أ', B: 'ب', C: 'ج' } as Record<string, string>)[k] ?? k : k);

/** The evidence sections, in the order an officer reads them. Each indicator points at the one that supports it. */
const SECTIONS = ['process', 'bids', 'doc', 'parties'] as const;
type SectionId = (typeof SECTIONS)[number];
const EVIDENCE_FOR: Record<string, SectionId> = { spec: 'doc', linked: 'parties', cover: 'bids', price: 'bids', window: 'process', newco: 'bids' };
const SECTION_LABEL: Record<SectionId, string> = { process: tr('Procurement timeline'), bids: tr('Bid analysis'), doc: tr('Document analysis'), parties: tr('Bidder relationships') };
/** the evidence a risk driver opens, in one word */
const SECTION_SHORT: Record<SectionId, string> = { process: tr('Timeline'), bids: tr('Bids'), doc: tr('Document'), parties: tr('Bidders') };
type FileTab = 'overview' | SectionId;
/** A numbered section title. */
const Ev = ({ id, children }: { id: SectionId; children: React.ReactNode }) => (
  <>
    <span className="ev-n num">{SECTIONS.indexOf(id) + 1}</span>
    {children}
  </>
);

export function TenderFile({
  id, tab, onTab, onSelect, onBack, onOpenNetwork, onOpenCase, onOpenContract, onOpenMethod,
}: {
  id: string;
  /** the evidence section that is open; it is part of the address */
  tab: string | null;
  onTab: (tab: string | null) => void;
  onSelect: (id: string) => void;
  onBack: () => void;
  onOpenNetwork: () => void;
  onOpenCase: (caseId?: string | null, view?: string | null) => void;
  onOpenContract: (contractId: string) => void;
  onOpenMethod: () => void;
}) {
  const { rulings } = useSession();
  const t = tenderById(id) ?? tenderById(HERO_ID)!;
  const full = t.id === HERO_ID;
  const m = ministryById(t.ministry);
  const at = TENDERS.indexOf(t);
  const c = caseByTender(t.id);
  const rec = tenderRecord(t.id);
  const stage = (full && heroStanding(rulings).stage) || t.stage;
  /* who the award is going to, or went to */
  const party = full ? { label: tr('Recommended bidder'), name: HERO.bids[0].name } : rec?.contractor ? { label: stageGroup(t) === 'signed' ? tr('Contractor') : tr('Recommended bidder'), name: rec.contractor } : null;
  return (
    <div className="view tender">
      <article className="tf-file" key={t.id}>
        <div className="tf-top">
        <Photo id={photoForMinistry(t.ministry)} className="ph-photo tf-photo" />
        <nav className="tf-nav">
          <button className="crumb tf-back" onClick={onBack}>
            <ArrowLeft size={14} className="flip" />
            <span>{tr('Tenders')}</span>
            <i />
            <FileSearch size={14} />
            <span>{tr('Tender file')}</span>
            <i />
            <span className="mono">{t.id}</span>
          </button>
          <span className="sp" />
          <span className="tf-illus">
            <ImageIcon size={12} />
            {tr('Illustrative image')}
          </span>
          <span className="tf-pager">
            <span className="num">{tr('{n} of {m}', { n: at + 1, m: TENDERS.length })}</span>
            <button className="bar-btn icon" disabled={at === 0} onClick={() => onSelect(TENDERS[at - 1].id)} aria-label={tr('Previous tender')}>
              <ChevronLeft size={16} className="flip" />
            </button>
            <button className="bar-btn icon" disabled={at === TENDERS.length - 1} onClick={() => onSelect(TENDERS[at + 1].id)} aria-label={tr('Next tender')}>
              <ChevronRight size={16} className="flip" />
            </button>
          </span>
        </nav>
        <header className="tf-head">
          <div className="tf-title">
            <h1 className="display">{t.title}</h1>
            {full && (
              <div className="tf-alt" lang={L('ar', 'en')}>
                {HERO.alt}
              </div>
            )}
            <div className="tf-meta">
              <MinistryLogo id={t.ministry} size={30} />
              <span>
                {m.name} · {t.place}
              </span>
              <span className="chip">
                <span className="chip-k">{tr('Method')}</span>
                {full ? HERO.method : rec?.method}
              </span>
              <span className="chip">
                <span className="chip-k">{tr('Stage')}</span>
                {stage}
              </span>
              {c && (
                <button className="chip blue link" onClick={() => onOpenCase(c.id)} title={tr('Open the case')}>
                  {tr('Case')} <span className="en">{c.id}</span>
                  <ArrowUpRight size={11} className="flip" />
                </button>
              )}
            </div>
            {party && (
              <div className="tf-party">
                <span>{party.label}</span>
                <b>{party.name}</b>
              </div>
            )}
          </div>
          <ScoreBlock t={t} full={full} />
        </header>
        </div>

        {full || !rec ? (
          <FullFile tab={tab} onTab={onTab} onOpenNetwork={onOpenNetwork} onOpenCase={() => onOpenCase(HERO.caseId)} onOpenMethod={onOpenMethod} />
        ) : (
          <SummaryFile t={t} rec={rec} onOpenHero={() => onSelect(HERO_ID)} onOpenCase={onOpenCase} onOpenContract={onOpenContract} onOpenMethod={onOpenMethod} />
        )}
      </article>
    </div>
  );
}

function ScoreBlock({ t, full }: { t: Tender; full: boolean }) {
  const now = useNow();
  const left = countdown((HERO.deadline - now) / 1000);
  const rec = tenderRecord(t.id);
  const estimate = full ? HERO.estimate : rec?.estimate;
  return (
    <div className="tf-score">
      <ScoreRing score={t.score} size={112} />
      <div className="tf-score-figs">
        <div className="stat-label">{rec?.valueLabel ?? L('Contract value', 'قيمة العقد')}</div>
        <div className="stat-val">
          <Money bn={t.value} />
        </div>
        <div className="muted small">
          {usd(t.value)}
          {estimate != null && <> · {tr('estimate {v}', { v: iqd(estimate) })}</>}
        </div>
        {full ? (
          <div className="tf-clock">
            <Hourglass size={13} />
            <span>
              {tr('Objection period closes in')}
              <b className="num">
                {AR ? daysLong(left.d) : `${left.d}d`} <span className="en">{left.clock}</span>
              </b>
            </span>
          </div>
        ) : (
          <div className="tf-clock quiet">
            <SevChip sev={t.sev} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── the full file ───────────────────────── */

function FullFile({
  tab: address, onTab, onOpenNetwork, onOpenCase, onOpenMethod,
}: { tab: string | null; onTab: (tab: string | null) => void; onOpenNetwork: () => void; onOpenCase: () => void; onOpenMethod: () => void }) {
  const { rulings } = useSession();
  const tab: FileTab = SECTIONS.includes(address as SectionId) ? (address as SectionId) : 'overview';
  const [hit, setHit] = useState<{ id: string; n: number } | null>(null); // the driver whose evidence was asked for
  const [pinned, setPinned] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const now = useNow();
  const left = countdown((HERO.deadline - now) / 1000);
  const over = HERO.bids[0].price - HERO.benchmark;
  const pending = APPROVALS.filter((a) => !rulings[a.id]).length;

  // once the title has scrolled away, the score and the money stay in view beside the tabs
  useEffect(() => {
    const head = document.querySelector('.tf-head');
    if (!head) return;
    const io = new IntersectionObserver(([e]) => setPinned(!e.isIntersecting), { rootMargin: '-84px 0px 0px 0px' });
    io.observe(head);
    return () => io.disconnect();
  }, []);

  const show = (next: FileTab, driver?: string) => {
    onTab(next === 'overview' ? null : next);
    setHit(driver ? { id: driver, n: Date.now() } : null);
  };
  // after a tab opens: bring it under the pinned bar, and light up the finding that was asked for
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const found = hit ? [...el.querySelectorAll<HTMLElement>(`[data-ev~="${hit.id}"]`)] : [];
    if (found.length) {
      found[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      found.forEach((f) => f.classList.add('ev-hit'));
      const t = window.setTimeout(() => found.forEach((f) => f.classList.remove('ev-hit')), 2600);
      return () => {
        window.clearTimeout(t);
        found.forEach((f) => f.classList.remove('ev-hit'));
      };
    }
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  }, [tab, hit]);

  return (
    <>
      <div className={`tf-work ${pinned ? 'pinned' : ''}`}>
        <div className="tabs" role="tablist" aria-label={tr('Sections of the tender file')} onKeyDown={tabKeys}>
          <button role="tab" id="tf-tab-overview" aria-selected={tab === 'overview'} tabIndex={tab === 'overview' ? 0 : -1} aria-controls="tf-panel" onClick={() => show('overview')}>
            <Gauge size={15} strokeWidth={1.9} />
            {tr('Risk overview')}
          </button>
          {SECTIONS.map((sid, i) => (
            <button key={sid} role="tab" id={`tf-tab-${sid}`} aria-selected={tab === sid} tabIndex={tab === sid ? 0 : -1} aria-controls="tf-panel" onClick={() => show(sid)}>
              <span className="tab-n num">{i + 1}</span>
              {SECTION_LABEL[sid]}
            </button>
          ))}
        </div>
        {tab !== 'overview' && (
          <button className={`btn sm tf-act ${pending ? 'primary' : ''}`} onClick={onOpenCase}>
            {pending ? tr('Review and decide') : tr('Open the full case')} <ArrowRight size={12} className="flip" />
          </button>
        )}
        <div className="tf-pin" aria-hidden={!pinned}>
          <span className="pin-fig">
            <span>{tr('Risk score')}</span>
            <b className="num bad">{HERO.base + HERO.drivers.reduce((a, d) => a + d.pts, 0)}</b>
          </span>
          <span className="pin-fig wide">
            <span>{L('Contract value', 'قيمة العقد')}</span>
            <b className="num">{iqd(HERO.bids[0].price)}</b>
          </span>
          <span className="pin-fig">
            <span>{tr('Estimated overpayment')}</span>
            <b className="num bad">{iqd(over)}</b>
          </span>
          <span className="pin-fig wider">
            <span>{tr('Objection period closes in')}</span>
            <b className="num">
              {AR ? daysLong(left.d) : `${left.d}d`} <span className="en">{left.clock}</span>
            </b>
          </span>
          <button className={`btn sm ${pending ? 'primary' : ''}`} onClick={onOpenCase} tabIndex={pinned ? 0 : -1}>
            {pending ? tr('Review and decide') : tr('Open the full case')} <ArrowRight size={12} className="flip" />
          </button>
        </div>
      </div>

      <div id="tf-panel" role="tabpanel" aria-labelledby={`tf-tab-${tab}`} className="tf-panel" ref={panel} key={tab}>
        {tab === 'overview' && (
          <>
            <Assessment onOpenCase={onOpenCase} onOpenMethod={onOpenMethod} onEvidence={(d) => show(EVIDENCE_FOR[d], d)} />
            <div className="tf-evhead">
              <h2>{tr('Evidence')}</h2>
              <span>{tr('Four sections in the order of the procurement. Each risk driver opens the section that supports it.')}</span>
            </div>
            <EvidenceCards onOpen={(sid) => show(sid)} />
          </>
        )}
        {tab === 'process' && <Lifecycle steps={HERO.timeline} norms={HERO.norms} note={tr('113 days elapsed · 3 steps flagged')} numbered />}
        {tab === 'bids' && <Bids />}
        {tab === 'doc' && <Evidence />}
        {tab === 'parties' && <Connected onOpenNetwork={onOpenNetwork} />}
      </div>
      <p className="lead-note tf-fine">
        <Info size={13} />
        <span>
          <b>{tr('For review only.')}</b> {tr('Indicators identify matters for review. They do not establish wrongdoing by any company or person.')}
        </span>
      </p>
    </>
  );
}

/** One card per evidence section: its two headline figures and the way in. */
function EvidenceCards({ onOpen }: { onOpen: (id: SectionId) => void }) {
  const ring = RINGS[0];
  const cards: { id: SectionId; note: string; figs: { v: React.ReactNode; label: string; bad?: boolean }[] }[] = [
    {
      id: 'process',
      note: tr('3 of 7 steps flagged'),
      figs: [
        { v: daysShort(HERO.norms[0].here), label: tr('to bid, against {n} in comparable tenders', { n: HERO.norms[0].norm }), bad: true },
        { v: daysShort(HERO.norms[1].here), label: tr('to evaluate, against {n}', { n: HERO.norms[1].norm }), bad: true },
      ],
    },
    {
      id: 'bids',
      note: tr('3 bids · {n} line items compared', { n: HERO.lineItems }),
      figs: [
        { v: <span className="en">{HERO.corr}</span>, label: tr('price correlation between bidders A and B'), bad: true },
        { v: <span className="en">+{fmtPct(HERO.bids[0].price / HERO.benchmark - 1)}</span>, label: tr('above comparable contracts'), bad: true },
      ],
    },
    {
      id: 'doc',
      note: tr('{n} pages read in Arabic', { n: HERO.docPages }),
      figs: [
        { v: FINDINGS.length, label: tr('clauses raised') },
        { v: <span className="en">{fmtPct(HERO.docMatch)}</span>, label: tr("match between clause 4.2.3 and the winner's offer"), bad: true },
      ],
    },
    {
      id: 'parties',
      note: tr('3 bidders · 1 connected group'),
      figs: [
        { v: ring.firms, label: tr('connected firms') },
        { v: ring.tenders, label: tr('awards since March 2025') },
      ],
    },
  ];
  return (
    <div className="tf-evcards">
      {cards.map((c) => (
        <button key={c.id} className="panel tf-evcard" onClick={() => onOpen(c.id)}>
          <span className="evc-head">
            <span className="ev-n num">{SECTIONS.indexOf(c.id) + 1}</span>
            <b>{SECTION_LABEL[c.id]}</b>
            <ArrowRight size={15} className="flip" />
          </span>
          <span className="evc-figs">
            {c.figs.map((f) => (
              <span key={f.label}>
                <b className={`num ${f.bad ? 'bad' : ''}`}>{f.v}</b>
                <span>{f.label}</span>
              </span>
            ))}
          </span>
          <span className="evc-note">{c.note}</span>
        </button>
      ))}
    </div>
  );
}

/** The verdict an officer needs before any chart: why, how much, and what now. */
function Assessment({ onOpenCase, onOpenMethod, onEvidence }: { onOpenCase: () => void; onOpenMethod: () => void; onEvidence: (driver: string) => void }) {
  const { rulings } = useSession();
  const standing = heroStanding(rulings);
  const max = Math.max(...HERO.drivers.map((d) => d.pts));
  const added = HERO.drivers.reduce((a, d) => a + d.pts, 0);
  const bid = HERO.bids[0].price;
  const over = bid - HERO.benchmark;
  const scale = bid * 1.02;
  const pending = APPROVALS.filter((a) => !rulings[a.id]).length;
  const prices = [
    { label: tr('Comparable contracts'), v: HERO.benchmark, tone: '' },
    { label: tr('Ministry estimate'), v: HERO.estimate, tone: '' },
    { label: tr('Recommended bid'), v: bid, tone: 'hot' },
  ];
  return (
    <section className="tf-assess">
      <div className="panel raised as-card as-why">
        <header>
          <h2>{tr('Risk drivers')}</h2>
          <span className="sp" />
          <AiTag kind="ml" label={tr('Explained')} />
        </header>
        <p className="as-lead">{tr('6 indicators raised by 4 detection methods')}</p>
        <ul className="as-drivers">
          {HERO.drivers.map((d) => {
            const ind = indicatorById(d.id);
            const to = EVIDENCE_FOR[d.id];
            return (
              <li key={d.id}>
                <button onClick={() => onEvidence(d.id)} title={tr('Open the evidence')}>
                  <span className="as-name">
                    <b>{ind.name}</b>
                    <span>{d.note}</span>
                  </span>
                  <span className="as-bar">
                    <i style={{ width: `${(d.pts / max) * 100}%` }} />
                  </span>
                  <b className="num en as-pts">+{d.pts}</b>
                  <span className="as-to" title={tr('Open the evidence: {s}', { s: SECTION_LABEL[to] })}>
                    {SECTION_SHORT[to]}
                    <ArrowRight size={11} strokeWidth={2.4} className="flip" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <footer className="as-total">
          <span>
            {tr('Baseline {a} for the ministry and value band, plus {b} from indicators', { a: HERO.base, b: added })}
            <button className="as-how" onClick={onOpenMethod}>
              {tr('How a score is made')}
            </button>
          </span>
          <Score value={HERO.base + added} size={24} />
        </footer>
      </div>

      <div className="panel as-card as-stake">
        <header>
          <h2>{tr('Financial exposure')}</h2>
          <span className="sp" />
          <AiTag kind="ml" label={tr('Price benchmark')} />
        </header>
        <div className="as-big">
          <Money bn={over} />
        </div>
        <p className="as-lead">{tr('Estimated overpayment at the recommended bid price')}</p>
        <ul className="as-prices">
          {prices.map((p) => (
            <li key={p.label} className={p.tone}>
              <span>{p.label}</span>
              <b className="num">{p.v.toFixed(1)}</b>
              <span className="as-bar">
                <i style={{ width: `${(p.v / scale) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
        <div className="as-deltas">
          <div>
            <b className="num en">+{fmtPct(bid / HERO.benchmark - 1)}</b>
            <span>{tr('above comparable contracts')}</span>
          </div>
          <div>
            <b className="num en">+{fmtPct(bid / HERO.estimate - 1)}</b>
            <span>{tr('above the ministry estimate')}</span>
          </div>
        </div>
        <p className="as-fine">{tr('Prices in IQD bn. The benchmark is drawn from twelve comparable substations since 2023.')}</p>
      </div>

      <div className="panel as-card as-do">
        <header>
          <h2>{tr('Recommended actions')}</h2>
          <span className="sp" />
          <AiTag kind="agent" label={tr('Prepared')} />
        </header>
        <div className="as-window">
          <Hourglass size={15} />
          <span>
            <b>{standing.stage ?? tr('Hold available until signature')}</b>
            {standing.stage ? outcomeOf(APPROVALS[0], rulings.pause?.option).done : tr('Signature is planned for {d}. After signature, only recovery remains available.', { d: HERO.signature })}
          </span>
        </div>
        <ul className="tf-next">
          {APPROVALS.map((a) => {
            const st = rulings[a.id]?.verdict;
            const I = st === 'approved' ? Check : st === 'returned' ? Undo2 : CircleDashed;
            return (
              <li key={a.id} className={st ?? 'pending'}>
                <I size={14} />
                <div>
                  <b>{a.title}</b>
                  <span>{a.effect}</span>
                </div>
                <span className={`chip ${st === 'approved' ? 'ok' : st === 'returned' ? '' : 'warn'}`}>{st === 'approved' ? tr('Approved') : st === 'returned' ? tr('Sent back') : tr('Awaiting decision')}</span>
              </li>
            );
          })}
        </ul>
        <button className={`btn ${pending ? 'primary' : ''}`} onClick={onOpenCase}>
          {pending ? tr('Review and decide') : tr('Open the full case')} <ArrowRight size={14} className="flip" />
        </button>
      </div>
    </section>
  );
}

/** Days carry their own plural in Arabic, so the unit is chosen for each number. */
const unitFor = (unit: string, v: number) => (unit === 'd' ? (AR ? ` ${v === 1 ? 'يوم' : v === 2 ? 'يومان' : v >= 3 && v <= 10 ? 'أيام' : 'يوماً'}` : ' d') : unit);

function Lifecycle({ steps, norms, note, numbered }: { steps: RecordStep[]; norms: RecordNorm[]; note: string; numbered?: boolean }) {
  return (
    <section className="panel tf-life" id="ev-process">
      <header className="tf-sec">
        <h2>{numbered ? <Ev id="process">{tr('Procurement timeline')}</Ev> : tr('Procurement timeline')}</h2>
        <span className="muted">{note}</span>
        <span className="sp" />
        <AiTag kind="sql" label={tr('Timeline')} />
      </header>
      <ol className="life" style={{ ['--life-n' as string]: steps.length }}>
        {steps.map((s, i) => {
          const before = i > 0 ? steps[i - 1].day : undefined;
          const gap = s.day != null && before != null ? s.day - before : null;
          return (
            <li key={s.label} data-ev={s.flag} className={`${s.flag ? (s.atNode ? 'flagged-node' : 'flagged') : ''} ${s.now ? 'now' : ''} ${s.future ? 'future' : ''}`}>
              {gap != null && <span className="life-gap num">{daysShort(gap)}</span>}
              {s.flag && (
                <span className={`life-flag ${s.atNode ? 'at-node' : ''}`}>
                  <TriangleAlert size={11} strokeWidth={2.4} />
                  {s.flagText}
                </span>
              )}
              <i className="life-dot" />
              <time>{s.at}</time>
              <b>{s.label}</b>
            </li>
          );
        })}
      </ol>
      <div className="norms" style={{ ['--norm-n' as string]: norms.length }}>
        {norms.map((n, i) => {
          const max = Math.max(n.here, n.norm) * 1.12;
          const worse = n.highIsWorse ? n.here > n.norm : n.here < n.norm;
          return (
            <div key={n.label} className="norm" data-ev={numbered && i === 0 ? 'window' : undefined}>
              <div className="stat-label">{n.label}</div>
              <div className="norm-row">
                <b className={`num ${worse ? 'bad' : ''}`}>
                  {n.here}
                  <small>{unitFor(n.unit, n.here)}</small>
                </b>
                <span>
                  {n.against ?? tr('comparable tenders')}{' '}
                  <b className="num">
                    {n.norm}
                    {unitFor(n.unit, n.norm)}
                  </b>
                </span>
              </div>
              <div className="norm-bar">
                <i style={{ width: `${(n.here / max) * 100}%` }} />
                <u style={{ insetInlineStart: `${(n.norm / max) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Bids() {
  const win = HERO.bids[0].price;
  return (
    <Panel id="ev-bids" className="tf-card" serif title={<Ev id="bids">{tr('Bid analysis')}</Ev>} sub={tr('Prices in IQD bn')} right={<AiTag kind="ml" label={tr('Bid pattern')} />}>
      <div className="tf-tablewrap">
        <table className="tf-table">
          <thead>
            <tr>
              <th>{tr('Bidder')}</th>
              <th className="r">{tr('Bid price')}</th>
              <th className="r">{tr('Vs winner')}</th>
              <th className="r">{tr('Technical')}</th>
              <th>{tr('Registered')}</th>
              <th>{tr('Links found')}</th>
            </tr>
          </thead>
          <tbody>
            {HERO.bids.map((b) => (
              <tr key={b.id} className={b.win ? 'win' : ''} data-ev={b.fresh ? 'newco' : undefined}>
                <td>
                  <span className="bid-cell">
                    <span className="bid-id">{letter(b.id)}</span>
                    <span className="bid-name">
                      <b>{b.name}</b>
                      <span className="alt" lang={L('ar', 'en')}>{b.alt}</span>
                    </span>
                  </span>
                </td>
                <td className="r num">
                  <b>{b.price.toFixed(1)}</b>
                </td>
                <td className="r num">{b.win ? <span className="chip warn">{tr('Recommended')}</span> : <span className="en">+{fmtPct(b.price / win - 1, 1)}</span>}</td>
                <td className="r num">{b.tech}</td>
                <td className={b.fresh ? 'bad' : ''}>{b.registered}</td>
                <td className="wrap">
                  <span className="bid-notes">
                    {b.notes.map((n) => (
                      <span key={n} className="chip ind">
                        {n}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tf-charts">
        <figure data-ev="cover">
          <figcaption>
            <b>{tr('Unit price comparison')}</b>
            <span>{tr('Bidder B against the winner across {n} lines of the bill of quantities', { n: HERO.lineItems })}</span>
          </figcaption>
          <LineItemScatter />
          <p className="fig-note">
            <Rich text={tr('Bidder B is **{p}** above bidder A on almost every line item (correlation **{r}**). Independent bids normally show wider variation.', { p: fmtPct(HERO.ratioB - 1, 1), r: HERO.corr })} />
          </p>
        </figure>
        <figure data-ev="price">
          <figcaption>
            <b>{tr('Comparable contract prices')}</b>
            <span>{tr('Cost per MVA for twelve 132 kV substations since 2023, benchmark = 100')}</span>
          </figcaption>
          <Comparables />
          <p className="fig-note">
            <Rich text={tr('The recommended bid is **31%** above the benchmark and **16%** above the dearest comparable contract.')} />
          </p>
        </figure>
      </div>
    </Panel>
  );
}

function LineItemScatter() {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const h = 210;
  const pad = { l: 30, r: 10, t: 8, b: 26 };
  const x = (v: number) => pad.l + v * (w - pad.l - pad.r);
  const y = (v: number) => h - pad.b - (v / 1.06) * (h - pad.t - pad.b);
  const pts = lineItemPoints(HERO.ratioB, 417);
  const cloud = independentPoints(99);
  return (
    <div ref={ref} className="chart" style={{ height: h }}>
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={tr('Scatter of unit prices: bidder B against bidder A')}>
          <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} className="axis" />
          <line x1={pad.l} x2={pad.l} y1={pad.t} y2={h - pad.b} className="axis" />
          <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="grid" strokeDasharray="3 4" />
          {cloud.map((p, i) => (
            <circle key={`c${i}`} cx={x(p.x)} cy={y(p.y)} r={2.4} fill="var(--n-1)" opacity={0.8} />
          ))}
          {pts.map((p, i) => (
            <circle key={i} cx={x(p.x)} cy={y(p.y)} r={2.3} fill="var(--gold-hi)" opacity={0.95} />
          ))}
          <text x={w - pad.r} y={h - 8} className="tick" textAnchor="end">
            {tr("Winner's unit price →")}
          </text>
          <text x={pad.l + 8} y={pad.t + 8} className="tick">
            {tr("↑ Bidder B's unit price")}
          </text>
        </svg>
      )}
      <div className="legend fig-legend">
        <span>
          <i style={{ background: 'var(--gold-hi)', borderRadius: '50%' }} />
          {tr('This tender')}
        </span>
        <span>
          <i style={{ background: 'var(--n-1)', borderRadius: '50%' }} />
          {tr('Typical independent bids')}
        </span>
        <span>
          <i style={{ height: 0, borderTop: '1.5px dashed var(--text-3)', background: 'none', borderRadius: 0 }} />
          {tr('Equal price')}
        </span>
      </div>
    </div>
  );
}

function Comparables() {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const h = 210;
  const pad = { l: 14, r: 22, t: 60, b: 44 };
  const lo = 80;
  const hi = 140;
  const x = (v: number) => pad.l + ((v - lo) / (hi - lo)) * (w - pad.l - pad.r);
  const cy = h - pad.b - 22;
  const here = Math.round((HERO.bids[0].price / HERO.benchmark) * 100);
  return (
    <div ref={ref} className="chart" style={{ height: h }}>
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={tr('Dot strip of comparable contract prices')}>
          <rect x={x(88)} y={cy - 16} width={x(113) - x(88)} height={32} rx={8} fill="rgb(var(--tint) / .06)" stroke="var(--line)" />
          <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} className="axis" />
          {[80, 100, 120, 140].map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={h - pad.b} y2={h - pad.b + 5} className="axis" />
              <text x={x(t)} y={h - pad.b + 18} className="tick" textAnchor="middle">
                {t}
              </text>
            </g>
          ))}
          <line x1={x(100)} x2={x(100)} y1={cy - 16} y2={h - pad.b} stroke="var(--text-3)" strokeDasharray="2 3" />
          <text x={x(100)} y={h - pad.b + 32} className="tick" textAnchor="middle">
            {tr('benchmark')}
          </text>
          {HERO.comparables.map((v, i) => (
            <circle key={i} cx={x(v)} cy={cy + ((i % 3) - 1) * 7} r={4.5} fill="var(--n-3)" opacity={0.85} stroke="var(--surface)" strokeWidth={1.5} />
          ))}
          <text x={x(88)} y={cy - 24} className="tick" textAnchor="start">
            {tr('12 comparable contracts')}
          </text>
          <line x1={x(here)} x2={x(here)} y1={cy - 26} y2={cy + 14} stroke="var(--sev-critical)" strokeWidth={1.5} />
          <circle cx={x(here)} cy={cy} r={7} fill="var(--sev-critical)" stroke="var(--surface)" strokeWidth={2} />
          <text x={x(here)} y={cy - 46} className="val" textAnchor="middle" style={{ fill: 'var(--text)', fontSize: 12 }}>
            {tr('This tender')}
          </text>
          <text x={x(here)} y={cy - 32} className="val" textAnchor="middle" style={{ fill: 'var(--sev-critical)', fontSize: 12 }}>
            {here}
          </text>
        </svg>
      )}
    </div>
  );
}

const CLAUSES: { n: string; ar: string; mark?: 'spec' | 'time' }[] = [
  { n: '٤-٢-١', ar: 'تُصمَّم المحطة للعمل في درجة حرارة محيطة تصل إلى (٥٥) درجة مئوية.' },
  { n: '٤-٢-٢', ar: 'تكون جميع المعدات مطابقة للمواصفة القياسية IEC 62271-203.' },
  { n: '٤-٢-٣', ar: 'تكون المحطات الثانوية المعزولة بالغاز (GIS) جهد (١٣٢) ك.ف من الطراز KT-145G حصراً، ولا تُقبل البدائل المماثلة.', mark: 'spec' },
  { n: '٤-٢-٤', ar: 'تُرفق مع العطاء شهادة فحص نوعي صادرة خلال سنة ٢٠٢٤ عن مختبر الشركة المصنِّعة نفسها.', mark: 'spec' },
  { n: '٤-٢-٥', ar: 'مدة تقديم العطاءات (٩) أيام من تاريخ نشر الإعلان.', mark: 'time' },
  { n: '٤-٢-٦', ar: 'يلتزم المقاول بتدريب كوادر الوزارة على التشغيل والصيانة.' },
];
const FINDINGS: { clause: string; mark: 'spec' | 'time'; quote: string; why: string }[] = [
  {
    clause: '4.2.3', mark: 'spec',
    quote: L('The 132 kV gas-insulated substations shall be model KT-145G only; equivalent alternatives are not accepted.', 'تكون المحطات الثانوية المعزولة بالغاز (GIS) جهد (132) ك.ف من الطراز KT-145G حصراً، ولا تُقبل البدائل المماثلة.'),
    why: L('Names a single model and rules out equivalents.', 'تسمّي طرازاً واحداً وتستبعد البدائل المماثلة.'),
  },
  {
    clause: '4.2.4', mark: 'spec',
    quote: L("Bids shall include a type-test certificate issued in 2024 by the manufacturer's own laboratory.", 'تُرفق مع العطاء شهادة فحص نوعي صادرة خلال سنة 2024 عن مختبر الشركة المصنِّعة نفسها.'),
    why: L('One bidder held a certificate with that date and origin.', 'مقدّم عطاء واحد فقط يملك شهادة بهذا التاريخ ومن هذا المصدر.'),
  },
  {
    clause: '4.2.5', mark: 'time',
    quote: L('Bids are due nine days after the notice is published.', 'مدة تقديم العطاءات (9) أيام من تاريخ نشر الإعلان.'),
    why: L('Comparable tenders allow a median of 34 days.', 'وسيط مدة التقديم في المناقصات المماثلة 34 يوماً.'),
  },
];

function Evidence() {
  return (
    <Panel
      id="ev-doc"
      className="tf-card"
      serif
      title={<Ev id="doc">{tr('Document analysis')}</Ev>}
      sub={tr('{n} pages read in Arabic', { n: HERO.docPages })}
      right={
        <>
          <AiTag kind="doc" />
          <AiTag kind="genai" />
        </>
      }
    >
      <div className="tf-evidence">
        <div className="paper-wrap">
          <div className="paper" lang="ar" dir="rtl">
            <div className="paper-head">
              <b>جمهورية العراق</b>
              <b>وزارة الكهرباء</b>
              <span>وثيقة المناقصة العامة رقم (٤١٧) لسنة ٢٠٢٦</span>
            </div>
            <h3>القسم الرابع — المواصفات الفنية</h3>
            {CLAUSES.map((c) => (
              <p key={c.n} className={c.mark ? `hl ${c.mark}` : ''}>
                <span className="cl-n">{c.n}</span>
                <span>{c.ar}</span>
              </p>
            ))}
            <div className="paper-foot" dir="ltr">
              <span>47 / {HERO.docPages}</span>
              <span>{L('Synthetic document', 'وثيقة افتراضية')}</span>
            </div>
          </div>
        </div>
        <div className="findings">
          {FINDINGS.map((f) => (
            <div key={f.clause} className={`finding ${f.mark}`} data-ev={f.mark === 'spec' ? 'spec' : undefined}>
              <div className="finding-head">
                <span className="finding-n">
                  {tr('Clause')} <span className="en num">{f.clause}</span>
                </span>
                <span className="chip ind plain">
                  <Flag size={10} strokeWidth={2.4} />
                  {indicatorById(f.mark === 'spec' ? 'spec' : 'window').name}
                </span>
              </div>
              <blockquote>{f.quote}</blockquote>
              <p>{f.why}</p>
            </div>
          ))}
          <div className="match">
            <ScanText size={15} />
            <div>
              <b>{tr("Clause 4.2.3 repeats the winner's technical offer")}</b>
              <span>{tr('The same model name and the same sentence order appear in both documents.')}</span>
              <div className="match-bar">
                <i style={{ width: `${HERO.docMatch * 100}%` }} />
              </div>
            </div>
            <b className="num match-n">{fmtPct(HERO.docMatch)}</b>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/** The three bidders and what they share: a small, hand-placed excerpt of the network, with the record behind each link. */
function Connected({ onOpenNetwork }: { onOpenNetwork: () => void }) {
  const N = { A: [52, 44], B: [164, 118], C: [276, 44], dir: [80, 132], addr: [150, 30], phone: [244, 132] } as const;
  const edge = (a: keyof typeof N, b: keyof typeof N) => <line x1={N[a][0]} y1={N[a][1]} x2={N[b][0]} y2={N[b][1]} />;
  const ring = RINGS[0];
  return (
    <Panel id="ev-parties" className="tf-card" serif title={<Ev id="parties">{tr('Bidder relationships')}</Ev>} sub={tr('3 bidders · 1 connected group')} right={<AiTag kind="graph" />}>
      <div className="tf-parties">
        <div className="tf-graph" data-ev="linked">
          <svg className="mini-graph" viewBox="0 0 328 170" role="img" aria-label={tr('Bidders A and B share a director and an address; B and C share a phone number')}>
            <g className="mg-edges">
              {edge('A', 'dir')}
              {edge('B', 'dir')}
              {edge('A', 'addr')}
              {edge('B', 'addr')}
              {edge('B', 'phone')}
              {edge('C', 'phone')}
            </g>
            {(['A', 'B', 'C'] as const).map((k) => (
              <g key={k} transform={`translate(${N[k][0]} ${N[k][1]})`} className="mg-co">
                <circle r={17} />
                <text dy="0.36em">{letter(k)}</text>
                <text className="mg-name" y={k === 'B' ? 32 : -24}>
                  {HERO.bids.find((b) => b.id === k)!.name.split(' ').slice(0, 2).join(' ')}
                </text>
              </g>
            ))}
            {(
              [
                ['dir', tr('Director'), L('H. J. A.', 'ح. ج. ع.')],
                ['addr', tr('Address'), L('Al-Ashar', 'العشّار')],
                ['phone', tr('Phone'), '•• 4471'],
              ] as [keyof typeof N, string, string][]
            ).map(([k, a, b]) => (
              <g key={k} transform={`translate(${N[k][0]} ${N[k][1]})`} className="mg-at">
                <rect x={-36} y={-17} width={72} height={34} rx={8} />
                <text y={-3}>{a}</text>
                <text y={10} className="s">
                  {b}
                </text>
              </g>
            ))}
          </svg>
          <p className="mg-note">
            <Rich text={tr('The winner **A** and the second bidder **B** share a director and an address. **B** and **C** list the same phone number. All three belong to a group of four firms with five awards since March 2025; this recommendation would be the sixth.')} />
          </p>
        </div>
        <div className="tf-links">
          <div className="tf-ringfacts">
            <div>
              <b className="num">{ring.firms}</b>
              <span>{tr('connected firms')}</span>
            </div>
            <div>
              <b className="num">{ring.awards}</b>
              <span>{tr('awards since March 2025')}</span>
            </div>
            <div>
              <b className="num">
                <Money bn={ring.awarded} />
              </b>
              <span>{tr('awarded or recommended')}</span>
            </div>
          </div>
          <ul className="tf-records">
            {EVIDENCE.slice(0, 4).map((e) => (
              <li key={e.text}>
                <span className="chip">{LINK_LABEL[e.kind]}</span>
                <span className="tf-rec-text">
                  <b>{e.text}</b>
                  <span>{e.source}</span>
                </span>
                <span className="tf-rec-conf" title={tr('Confidence of the match')}>
                  <span>{tr('Match')}</span>
                  <b className="num">{fmtPct(e.conf)}</b>
                </span>
              </li>
            ))}
          </ul>
          <button className="btn" onClick={onOpenNetwork}>
            {tr('Open the network')} <ArrowUpRight size={14} className="flip" />
          </button>
        </div>
      </div>
    </Panel>
  );
}

/* ───────────────────────── summary for the other sample files ───────────────────────── */

function SummaryFile({
  t, rec, onOpenHero, onOpenCase, onOpenContract, onOpenMethod,
}: { t: Tender; rec: TenderRecord; onOpenHero: () => void; onOpenCase: (caseId?: string | null) => void; onOpenContract: (contractId: string) => void; onOpenMethod: () => void }) {
  const { requested, request } = useSession();
  const g = STAGE_SPLIT.find((s) => s.id === stageGroup(t))!;
  const c = caseByTender(t.id);
  const k = CONTRACTS.find((x) => x.tenderId === t.id);
  const asked = requested.includes(t.id); // a case was requested from this record
  const max = Math.max(...rec.drivers.map((d) => d.pts));
  const added = rec.drivers.reduce((a, d) => a + d.pts, 0);
  const facts = [
    { label: tr('Procurement method'), v: rec.method },
    ...(rec.estimate != null ? [{ label: tr('Ministry estimate'), v: iqd(rec.estimate) }] : []),
    { label: tr('Offers'), v: rec.bids },
    ...(rec.contractor ? [{ label: tr('Contractor'), v: rec.contractor }] : []),
    { label: tr('Stage'), v: t.stage },
  ];
  return (
    <div className="tf-summary">
      <section className="tf-assess">
        <div className="panel raised as-card as-why">
          <header>
            <h2>{tr('Risk drivers')}</h2>
            <span className="sp" />
            <AiTag kind="ml" label={tr('Explained')} />
          </header>
          <p className="as-lead">{t.lead}</p>
          <ul className="as-drivers plain">
            {rec.drivers.map((d) => {
              const ind = indicatorById(d.id);
              return (
                <li key={d.id}>
                  <div className="as-row">
                    <span className="as-name">
                      <b>{ind.name}</b>
                      <span>{d.note}</span>
                    </span>
                    <span className="as-bar">
                      <i style={{ width: `${(d.pts / max) * 100}%` }} />
                    </span>
                    <b className="num en as-pts">+{d.pts}</b>
                    <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                  </div>
                </li>
              );
            })}
          </ul>
          <footer className="as-total">
            <span>
              {tr('Baseline {a} for the ministry and value band, plus {b} from indicators', { a: rec.base, b: added })}
              <button className="as-how" onClick={onOpenMethod}>
                {tr('How a score is made')}
              </button>
            </span>
            <Score value={rec.base + added} size={24} />
          </footer>
        </div>

        <div className="panel as-card as-stake">
          <header>
            <h2>{tr('Amount under review')}</h2>
          </header>
          <div className="as-big">
            <Money bn={rec.stake.amount} />
          </div>
          <p className="as-lead">{rec.stake.label}</p>
          <dl className="as-facts">
            {facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.v}</dd>
              </div>
            ))}
          </dl>
          <p className="as-fine">{rec.stake.basis}</p>
        </div>

        <div className="panel as-card as-do">
          <header>
            <h2>{tr('Recommended actions')}</h2>
            <span className="sp" />
            <AiTag kind="agent" label={tr('Prepared')} />
          </header>
          <div className="as-window">
            <Hourglass size={15} />
            <span>
              <b>{g.can}</b>
              {t.stage} · {nextStep(t)}
            </span>
          </div>
          <ul className="tf-next">
            {rec.actions.map((a) => (
              <li key={a.title} className="pending">
                <CircleDashed size={14} />
                <div>
                  <b>{a.title}</b>
                  <span>{a.detail}</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="as-fine">
            {c ? tr('Case {id} is open and sits with {who}.', { id: c.id, who: c.owner.replace(/\.$/, '') }) : asked ? tr('A case is requested for this tender and waits in triage.') : tr('No case has been opened for this tender yet.')}
            {k && <> {tr('The contract is in delivery: {a} of its value is paid and {b} is certified as complete.', { a: fmtPct(k.paid / k.current), b: fmtPct(k.certified) })}</>}
          </p>
          <div className="as-btns">
            {c ? (
              <button className="btn" onClick={() => onOpenCase(c.id)}>
                {tr('Open the case')} <ArrowRight size={14} className="flip" />
              </button>
            ) : asked ? (
              <span className="as-asked">
                <Check size={13} strokeWidth={2.4} />
                {tr('Case requested')}
              </span>
            ) : (
              <button className="btn primary" onClick={() => request(t.id)}>
                {tr('Open a case')}
              </button>
            )}
            {k && (
              <button className="btn" onClick={() => onOpenContract(k.id)}>
                {tr('Contract payments')} <ArrowRight size={14} className="flip" />
              </button>
            )}
          </div>
        </div>
      </section>

      <Lifecycle steps={rec.timeline} norms={rec.norms} note={rec.span} />

      <div className="panel sum-note">
        <Info size={15} />
        <div>
          <b>{tr('Bid analysis, document analysis and bidder relationships')}</b>
          <span>{tr('These three evidence sections are built out for one file in this demonstration.')}</span>
        </div>
        <button className="btn" onClick={onOpenHero}>
          {tr('Open that file')} <ArrowRight size={14} className="flip" />
        </button>
      </div>
      <p className="lead-note tf-fine">
        <Info size={13} />
        <span>
          <b>{tr('For review only.')}</b> {tr('Indicators identify matters for review. They do not establish wrongdoing by any company or person.')}
        </span>
      </p>
    </div>
  );
}
