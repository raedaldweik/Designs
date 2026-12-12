import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CircleCheck, CircleDashed, Gauge, Hourglass, MessagesSquare, Tags, Workflow } from 'lucide-react';
import { AiTag, Money, Score, tabKeys } from '../../components/ui';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { indicatorById } from '../../data/indicators';
import { ASSESSMENT, COMPARABLES, DOCS, LINES, MODELS, PRICE_BASIS, RING, T1162 } from '../../data/imaging';
import { tenderRecord } from '../../data/tenderRecords';
import { daysShort, fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { bn1 } from './data';
import { Parties, Prices, Process, Spec } from './ImagingSections';

/** The evidence sections, in the order of the procurement. */
export const SECS = ['process', 'bids', 'doc', 'parties'] as const;
export type Sec = (typeof SECS)[number];
export const SEC_LABEL: Record<Sec, string> = { process: tr('Procurement timeline'), bids: tr('Bids and prices'), doc: tr('Document analysis'), parties: tr('Bidder relationships') };
const SEC_SHORT: Record<Sec, string> = { process: tr('Timeline'), bids: tr('Prices'), doc: tr('Document'), parties: tr('Bidders') };
/** the section each risk driver opens */
const EVIDENCE_FOR: Record<string, Sec> = { price: 'bids', single: 'bids', spec: 'doc' };

/** A numbered section title. */
export const Ev = ({ id, children }: { id: Sec; children: ReactNode }) => (
  <>
    <span className="ev-n num">{SECS.indexOf(id) + 1}</span>
    {children}
  </>
);

const REC = tenderRecord(T1162.id)!;
const SCORE = REC.base + REC.drivers.reduce((a, d) => a + d.pts, 0);
const inDays = (n: number) => (AR ? `خلال ${n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`}` : `in ${n} ${n === 1 ? 'day' : 'days'}`);

/**
 * The file of T-1162, the tender the storyline follows: MRI and CT systems for six teaching hospitals. An overview
 * of why it is listed and what comes before signature, then four evidence sections: the timeline, the prices against
 * 9 comparable contracts, clause 2.4 and the four models, and the three connected firms.
 */
export function ImagingFile({ tab: address, onTab, onOpenData }: { tab: string | null; onTab: (tab: string | null) => void; onOpenData: () => void }) {
  const { go } = useNav();
  const tab: 'overview' | Sec = SECS.includes(address as Sec) ? (address as Sec) : 'overview';
  const [hit, setHit] = useState<{ id: string; n: number } | null>(null);
  const [pinned, setPinned] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const ask = () => go('ask', null, null, { q: 'imaging' });

  // once the title has scrolled away, the score and the money stay in view beside the tabs
  useEffect(() => {
    const head = document.querySelector('.tf-head');
    if (!head) return;
    const io = new IntersectionObserver(([e]) => setPinned(!e.isIntersecting), { rootMargin: '-84px 0px 0px 0px' });
    io.observe(head);
    return () => io.disconnect();
  }, []);

  const show = (next: 'overview' | Sec, driver?: string) => {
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
      <div className={`tf-work tn9-work ${pinned ? 'pinned' : ''}`}>
        <div className="tabs" role="tablist" aria-label={tr('Sections of the tender file')} onKeyDown={tabKeys}>
          <button role="tab" id="tf-tab-overview" aria-selected={tab === 'overview'} tabIndex={tab === 'overview' ? 0 : -1} aria-controls="tf-panel" onClick={() => show('overview')}>
            <Gauge size={15} strokeWidth={1.9} />
            {tr('Risk overview')}
          </button>
          {SECS.map((sid, i) => (
            <button key={sid} role="tab" id={`tf-tab-${sid}`} aria-selected={tab === sid} tabIndex={tab === sid ? 0 : -1} aria-controls="tf-panel" onClick={() => show(sid)}>
              <span className="tab-n num">{i + 1}</span>
              {SEC_LABEL[sid]}
            </button>
          ))}
        </div>
        {tab !== 'overview' && (
          <button className="btn sm tf-act" onClick={ask}>
            <MessagesSquare size={13} />
            {tr('Ask about this tender')}
          </button>
        )}
        <div className="tf-pin" aria-hidden={!pinned}>
          <span className="pin-fig">
            <span>{tr('Risk score')}</span>
            <b className="num bad">{SCORE}</b>
          </span>
          <span className="pin-fig wide">
            <span>{tr('Recommended bid')}</span>
            <b className="num">{iqd(T1162.bid)}</b>
          </span>
          <span className="pin-fig">
            <span>{tr('Above comparable contracts')}</span>
            <b className="num bad">{iqd(T1162.above)}</b>
          </span>
          <span className="pin-fig wider">
            <span>{tr('Signature planned')}</span>
            <b className="num">
              {T1162.dates.signature} · {inDays(T1162.daysToSignature)}
            </b>
          </span>
          <button className="btn sm" onClick={ask} tabIndex={pinned ? 0 : -1}>
            <MessagesSquare size={13} />
            {tr('Ask about this tender')}
          </button>
        </div>
      </div>

      <div id="tf-panel" role="tabpanel" aria-labelledby={`tf-tab-${tab}`} className="tf-panel tn9-panel" ref={panel} key={tab}>
        {tab === 'overview' && (
          <>
            <Overview onEvidence={(d) => show(EVIDENCE_FOR[d] ?? 'bids', d)} onOpenData={onOpenData} onPrices={() => show('bids', 'price')} />
            <div className="tf-evhead">
              <h2>{tr('Evidence')}</h2>
              <span>{tr('Four sections in the order of the procurement. Each risk driver opens the section that supports it.')}</span>
            </div>
            <EvidenceCards onOpen={(sid) => show(sid)} />
          </>
        )}
        {tab === 'process' && <Process />}
        {tab === 'bids' && <Prices />}
        {tab === 'doc' && <Spec />}
        {tab === 'parties' && <Parties />}
      </div>
      <p className="lead-note tf-fine">
        <CircleDashed size={13} />
        <span>
          <b>{tr('For review only.')}</b> {tr('Indicators identify matters for review. They do not establish wrongdoing by any company or person.')}
        </span>
      </p>
    </>
  );
}

/** The file at a glance: why it is listed, the price against comparable contracts, and what comes before signature. */
function Overview({ onEvidence, onOpenData, onPrices }: { onEvidence: (driver: string) => void; onOpenData: () => void; onPrices: () => void }) {
  const { go } = useNav();
  const tip = useChartTip();
  const max = Math.max(...REC.drivers.map((d) => d.pts));
  const added = REC.drivers.reduce((a, d) => a + d.pts, 0);
  const scale = T1162.bid * 1.02;
  const prices = [
    { k: 'cmp', label: tr('At comparable prices'), v: T1162.comparable },
    { k: 'est', label: tr('Ministry estimate'), v: T1162.estimate },
    { k: 'bid', label: tr('Recommended bid'), v: T1162.bid },
  ];
  return (
    <section className="tf-assess tn9-assess">
      <div className="panel raised as-card as-why">
        <header>
          <h2>{tr('Risk drivers')}</h2>
          <span className="sp" />
          <AiTag kind="ml" label={tr('Explained')} />
        </header>
        <p className="as-lead">{tr('3 indicators raised; each opens the evidence behind it')}</p>
        <ul className="as-drivers">
          {REC.drivers.map((d) => {
            const ind = indicatorById(d.id);
            const to = EVIDENCE_FOR[d.id] ?? 'bids';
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
                  <span className="as-to" title={tr('Open the evidence: {s}', { s: SEC_LABEL[to] })}>
                    {SEC_SHORT[to]}
                    <ArrowRight size={11} strokeWidth={2.4} className="flip" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <footer className="as-total">
          <span>
            {tr('Baseline {a} for the ministry and value band, plus {b} from indicators', { a: REC.base, b: added })}
            <button className="as-how" onClick={onOpenData}>
              {tr('Data behind the score')}
            </button>
          </span>
          <Score value={SCORE} size={24} />
        </footer>
      </div>

      <div className="panel as-card as-stake">
        <header>
          <h2>{tr('Price against comparable contracts')}</h2>
          <span className="sp" />
          <AiTag kind="sql" label={tr('Price check')} />
        </header>
        <div className="as-big">
          <Money bn={T1162.above} />
        </div>
        <p className="as-lead">{tr('Above {n} comparable contracts, at the recommended bid', { n: COMPARABLES.length })}</p>
        <ul className="as-prices">
          {prices.map((p) => (
            <li
              key={p.k}
              className={p.k === 'bid' ? 'hot' : ''}
              {...markProps<HTMLLIElement>(tip, () => (
                <>
                  <b>{p.label}</b>
                  <TipRow label={tr('Price, IQD bn')} value={<bdi className="num">{bn1(p.v)}</bdi>} />
                  {p.k !== 'bid' && <TipRow color="var(--sev-critical)" label={tr('Recommended bid above it')} value={<bdi className="num">+{fmtPct(T1162.bid / p.v - 1)}</bdi>} />}
                </>
              ), { label: `${p.label} ${bn1(p.v)}` })}
            >
              <span>{p.label}</span>
              <b className="num">{bn1(p.v)}</b>
              <span className="as-bar">
                <i style={{ width: `${(p.v / scale) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
        <div className="as-deltas">
          <div>
            <b className="num en">+{T1162.abovePct}%</b>
            <span>{tr('above comparable contracts')}</span>
          </div>
          <div>
            <b className="num en">+{T1162.aboveEstimatePct}%</b>
            <span>{tr('above the ministry estimate')}</span>
          </div>
        </div>
        <p className="as-fine">{PRICE_BASIS}</p>
        {tip.el}
      </div>

      <div className="panel as-card as-do">
        <header>
          <h2>{tr('Before signature')}</h2>
          <span className="sp" />
          <AiTag kind="agent" label={ASSESSMENT.id} />
        </header>
        <div className="as-window">
          <Hourglass size={15} />
          <span>
            <b>
              {tr('Signature planned for {d}', { d: T1162.dates.signature })} · {inDays(T1162.daysToSignature)}
            </b>
            {tr('The objection period closes on {d}.', { d: T1162.dates.objectionCloses })}
          </span>
        </div>
        <p className="tn9-as-sub">{tr('Assessment {id}, prepared by the agents for a person to decide', { id: ASSESSMENT.id })}</p>
        <ul className="tf-next tn9-options">
          {ASSESSMENT.options.map((o) => (
            <li key={o.id} className={o.recommended ? 'rec' : 'pending'}>
              {o.recommended ? <CircleCheck size={14} /> : <CircleDashed size={14} />}
              <div>
                <b>{o.title}</b>
                {o.recommended && <span>{tr('Proposed in the assessment, with {a} sources and {b} citations', { a: ASSESSMENT.sources, b: ASSESSMENT.citations })}</span>}
              </div>
            </li>
          ))}
        </ul>
        <div className="as-btns">
          <button className="btn primary" onClick={() => go('agents')}>
            <Workflow size={14} />
            {tr('Open the assessment')}
          </button>
          <button className="btn" onClick={onPrices}>
            <Tags size={14} />
            {tr('Prices')}
          </button>
        </div>
      </div>
    </section>
  );
}

/** One card per evidence section, with its two headline figures and the way in. */
function EvidenceCards({ onOpen }: { onOpen: (id: Sec) => void }) {
  const flagged = REC.timeline.filter((s) => s.flag).length;
  const meets = MODELS.filter((m) => Object.values(m.meets).every(Boolean)).length;
  const mri = LINES.find((l) => l.id === 'mri')!;
  const cards: { id: Sec; note: string; figs: { v: ReactNode; label: string; bad?: boolean }[] }[] = [
    {
      id: 'process',
      note: tr('{a} of {b} steps flagged', { a: flagged, b: REC.timeline.length }),
      figs: [
        { v: T1162.bids, label: tr('bid received; {n} suppliers registered', { n: T1162.registered }), bad: true },
        { v: daysShort(REC.norms[2].here), label: tr('to bid, against {n} in comparable tenders', { n: REC.norms[2].norm }) },
      ],
    },
    {
      id: 'bids',
      note: tr('{a} price lines against {b} comparable contracts', { a: LINES.length, b: COMPARABLES.length }),
      figs: [
        { v: <span className="en">+{T1162.abovePct}%</span>, label: tr('above comparable contracts'), bad: true },
        { v: <span className="en">+{mri.pct}%</span>, label: tr('MRI unit price above the median'), bad: true },
      ],
    },
    {
      id: 'doc',
      note: tr('{n} documents read; clause 2.4 on page {p}', { n: DOCS.length, p: 23 }),
      figs: [
        { v: tr('{a} of {b}', { a: meets, b: MODELS.length }), label: tr('models meet clause 2.4'), bad: true },
        { v: AR ? '1 سم' : '1 cm', label: tr('of bore between Model A and Models B and C') },
      ],
    },
    {
      id: 'parties',
      note: tr('1 signatory and 1 phone shared'),
      figs: [
        { v: RING.firms.length, label: tr('firms with one signatory') },
        { v: RING.earlier.length, label: tr('earlier imaging tenders between them') },
      ],
    },
  ];
  return (
    <div className="tf-evcards">
      {cards.map((c) => (
        <button key={c.id} className="panel tf-evcard" onClick={() => onOpen(c.id)}>
          <span className="evc-head">
            <span className="ev-n num">{SECS.indexOf(c.id) + 1}</span>
            <b>{SEC_LABEL[c.id]}</b>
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
