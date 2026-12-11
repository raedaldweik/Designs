import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { demoNow } from '../lib/now';
import { Activity, ArrowDown, ArrowLeft, ArrowUpRight, Check as Tick, ChevronDown, ChevronUp, CircleCheck, CircleX, FilePlus2, Flag, Hand, Info, LockOpen, ReceiptText, Satellite, Search, X } from 'lucide-react';
import type { Query } from '../App';
import { Legend, LineChart, type Line } from '../components/charts/LineChart';
import { markProps, TipRow, useChartTip, type ChartTip } from '../components/charts/tip';
import { Drawer } from '../components/Drawer';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Empty, Metric, Money, Panel, Photo, Score, Seg, useSize } from '../components/ui';
import { CHECK_SPLIT, CONTRACTS, contractById, DUE_IN, FEATURED_PAY, HOLD_REASONS, IMAGERY_AGE, isoPct, MATCH, PAY, PAY_FACTS, PAY_ROWS, PAY_STATE, type Check, type Contract, type PayRow, type PayState, type Vo } from '../data/contracts';
import { closePreview, SearchBox, stepPreview, useShortWindow } from './Tenders';
import { gapsOf } from '../data/fabric';
import { indicatorById, METHOD_LABEL } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { SECTION_PHOTO } from '../data/photos';
import { baghdadTime, dayMonth, daysLong, fmtPct, iqd, iqdBare, iqdParts, stamp } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { OFFICER, useSession } from '../lib/session';

export type ContractsView = 'queue' | 'monitor';
export const CONTRACTS_VIEWS: ContractsView[] = ['queue', 'monitor'];

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
/** a share as "57%", kept in that order inside Arabic sentences */
const pct = (v: number) => isoPct(fmtPct(v, 0));
const signedPct = (v: number) => isoPct(`${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}%`);
const w100 = (v: number) => `${Math.max(0, Math.min(1, v)) * 100}%`;
/** money in gold, progress in greys: certified a solid mid-grey, imagery a dashed darker one */
const C = { paid: 'var(--gold-hi)', certified: 'var(--n-2)', observed: 'var(--n-1)' };
/** the lower of certified progress and progress seen in imagery; certified alone where the works cannot be seen */
const verifiedOf = (c: Contract) => Math.min(c.certified, c.observed ?? c.certified);
/** whether the ministry sends its contract amendments: without them, variation orders are not known */
const voFeed = (ministry: string): 'none' | 'part' | 'full' => {
  const g = gapsOf(ministry);
  return g.missing.includes('amendments') ? 'none' : g.partial.includes('amendments') ? 'part' : 'full';
};

/** The flagged requests due within 7 days, less the sample requests held today. */
function useDueWeek() {
  const { holds } = useSession();
  const out = PAY_ROWS.filter((r) => holds[r.id] && DUE_IN[r.id] != null && DUE_IN[r.id] <= 7);
  return { n: PAY.dueWeek.n - out.length, value: PAY.dueWeek.value - out.reduce((a, r) => a + r.amount, 0) };
}

/**
 * Contracts in delivery. Two views share the page: the payment requests that carry an indicator and
 * have not been released yet, and each contract's payments set against what has been delivered.
 * The open request and the open contract are part of the address.
 */
export function Contracts({
  view, contractId, requestId, onView, onStay, onOpenFile, onOpenCase,
}: {
  view: ContractsView;
  /** the contract the monitor shows, and the request open beside the queue */
  contractId: string | null;
  requestId: string | null;
  /** go to a view (a step in the history), or change what this view shows (no step) */
  onView: (v: ContractsView, q?: Query) => void;
  onStay: (v: ContractsView, q?: Query) => void;
  onOpenFile: (tid: string) => void;
  onOpenCase: (caseId?: string | null) => void;
}) {
  const { holds } = useSession();
  const heldToday = Object.keys(holds).length;
  const due = useDueWeek();
  const tip = useChartTip();
  const short = useShortWindow();
  const [check, setCheck] = useState<Check | 'all'>('all');
  const tabs: { id: ContractsView; label: string; icon: typeof Activity; lede: string }[] = [
    {
      id: 'queue',
      label: tr('Payment queue'),
      icon: ReceiptText,
      lede: tr('{n} payment requests carry an indicator and have not been released, worth {v}. {m} of them, worth {w}, are due for release within 7 days.', { n: PAY.flagged, v: iqd(PAY.flaggedValue), m: due.n, w: iqd(due.value) }),
    },
    { id: 'monitor', label: tr('Contract monitor'), icon: Activity, lede: tr('Payments, certified progress and variation orders for contracts in delivery, set against what imagery shows on site.') },
  ];
  const tab = tabs.find((t) => t.id === view) ?? tabs[0];
  const nav = (
    <nav className="an-tabs ct-tabs" aria-label={tr('Contract views')}>
      {tabs.map((t) => (
        <button key={t.id} aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => onView(t.id, t.id === 'monitor' && contractId ? { c: contractId } : undefined)}>
          <t.icon size={15} strokeWidth={1.9} />
          {t.label}
        </button>
      ))}
    </nav>
  );
  return (
    <div className={`view contracts ${short ? 'is-short' : ''}`}>
      {/* the page head; in a short window the two views' tabs sit beside the title instead of under the head */}
      <header className="pagehead has-photo">
        <Photo id={SECTION_PHOTO.contracts} className="ph-photo" />
        <div className="ph-main">
          <div className="crumb">
            <span className="crumb-ic">
              <ReceiptText size={14} />
            </span>
            <span>{tr('Contracts')}</span>
            <i />
            <span>
              <span>{tab.label}</span>
            </span>
          </div>
          <h1>{tr('Contracts')}</h1>
          {short && nav}
          <p>{tab.lede}</p>
        </div>
        <div className="ph-side">
        {/* which check raised it: on the queue each card filters the list */}
        {tab.id === 'queue' ? (
          <div className="ct-checks" role="group" aria-label={tr('Filter by indicator')}>
            {CHECK_SPLIT.map((c, i) => {
              const ind = indicatorById(c.id);
              const on = check === c.id;
              const node = () => (
                <>
                  <b>{ind.name}</b>
                  <TipRow label={tr('Requests not released')} value={tr('{a} of {b}', { a: c.n, b: PAY.flagged })} />
                  <TipRow label={tr('Share of the count')} value={pct(c.n / PAY.flagged)} />
                  <TipRow label={tr('Value')} value={iqd(c.value)} />
                  <TipRow label={tr('Share of the flagged value')} value={pct(c.value / PAY.flaggedValue)} />
                  <div className="tip-act">{on ? tr('Select again to show every request') : tr('Select to show only these requests')}</div>
                </>
              );
              return (
                <button
                  key={c.id}
                  className={`panel tn-stage ct-check ${i === 0 ? 'is-key' : ''} ${on ? 'on' : ''}`}
                  aria-pressed={on}
                  {...markProps<HTMLButtonElement>(tip, node, { place: 'beside', onSelect: () => setCheck(on ? 'all' : c.id) })}
                >
                  <span className="tn-stage-label">
                    {i === 0 && <i className="tn-key" aria-hidden="true" />}
                    {ind.name}
                  </span>
                  <span className="ct-check-on" aria-hidden="true">
                    <Tick size={12} strokeWidth={2.8} />
                  </span>
                  <span className="tn-stage-figs">
                    <b className="num">{c.n}</b>
                    <span>
                      {tr('requests')} · {iqd(c.value)}
                    </span>
                  </span>
                  {/* the check's share of the flagged value */}
                  <span className="tn-stage-bar">
                    <i style={{ width: `${(c.value / PAY.flaggedValue) * 100}%` }} />
                  </span>
                </button>
              );
            })}
            {tip.el}
          </div>
        ) : (
          <>
            <Metric label={tr('Not released, with an indicator')} value={PAY.flagged} />
            <Metric
              label={tr('Due within 7 days')}
              value={
                <>
                  {due.n} <small>{iqd(due.value)}</small>
                </>
              }
            />
            <Metric label={heldToday ? tr('Held today') : tr('Withheld or recovered in 2026')} value={heldToday ? heldToday : <Money bn={PAY.recovered} />} />
          </>
        )}
        </div>
      </header>
      {!short && nav}
      {tab.id === 'queue' && (
        <PaymentQueue
          check={check}
          setCheck={setCheck}
          peek={requestId}
          // opening a request is a step in the history, so Back closes it; stepping between requests is not
          onPeek={(id) => stepPreview(!!requestId, () => onStay('queue', { req: id }))}
          onClose={() => closePreview(() => onStay('queue'))}
          onMonitor={(id) => onView('monitor', { c: id })}
        />
      )}
      {tab.id === 'monitor' && (
        <ContractMonitor sel={contractId ?? CONTRACTS[0].id} onSel={(id) => onStay('monitor', { c: id })} onOpenFile={onOpenFile} onOpenCase={onOpenCase} onQueue={() => onView('queue')} onRequest={(id) => onView('queue', { req: id })} />
      )}
    </div>
  );
}

/* ───────────────────────── Payment queue ───────────────────────── */

type Status = PayState | 'held' | 'all';
/** soonest release first; requests with an officer, then those already held, follow */
const byRelease = (a: PayRow, b: PayRow) => (DUE_IN[a.id] ?? 99) - (DUE_IN[b.id] ?? 99);

function PaymentQueue({
  check, setCheck, peek, onPeek, onClose, onMonitor,
}: { check: Check | 'all'; setCheck: (c: Check | 'all') => void; peek: string | null; onPeek: (id: string) => void; onClose: () => void; onMonitor: (contractId: string) => void }) {
  const { holds } = useSession();
  const [state, setState] = useState<Status>('all');
  const [sort, setSort] = useState<'release' | 'amount'>('release');
  const [q, setQ] = useState('');
  const statusOf = (r: PayRow): Status => (holds[r.id] || r.seed ? 'held' : r.state);

  // the rows the indicator and the search leave: each status tab counts within them
  const base = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return PAY_ROWS.filter((r) => check === 'all' || r.check === check).filter((r) => !needle || `${r.title} ${r.id} ${r.contractId} ${r.supplier} ${r.place} ${ministryById(r.ministry).name}`.toLowerCase().includes(needle));
  }, [check, q]);
  const rows = useMemo(
    () => base.filter((r) => state === 'all' || statusOf(r) === state).sort(sort === 'release' ? byRelease : (a, b) => b.amount - a.amount),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, state, sort, holds],
  );
  const count = (s: Status) => base.filter((r) => s === 'all' || statusOf(r) === s).length;
  const filtered = check !== 'all' || state !== 'all' || q.trim() !== '';
  const clear = () => {
    setCheck('all');
    setState('all');
    setQ('');
  };
  const tab = (s: Status, label: ReactNode) => ({
    v: s,
    label: (
      <>
        {label} <b className="seg-n num">{count(s)}</b>
      </>
    ),
  });

  return (
    <>
      <section className="panel tn-list ct-list fit-grow">
        <header className="tn-tools ct-tools">
          <h2>
            {tr('Payment requests')}
            <span className="sub">{tr('{a} sample requests of {b}', { a: PAY_ROWS.length, b: PAY.flagged })}</span>
          </h2>
          <Seg label={tr('Status')} value={state} onChange={setState} options={[tab('all', tr('All')), tab('await', PAY_STATE.await), tab('review', PAY_STATE.review), tab('held', tr('Held'))]} />
          {check !== 'all' && (
            <button className="tn-applied" onClick={() => setCheck('all')} title={tr('Remove this filter')}>
              <span>{tr('Indicator')}</span>
              {indicatorById(check).name}
              <X size={13} strokeWidth={2.4} />
            </button>
          )}
          <span className="sp" />
          <SearchBox value={q} onChange={setQ} placeholder={tr('Search contract, contractor or place')} label={tr('Search contract, contractor or place')} />
        </header>

        <div className="tf-tablewrap ct-scroll fit-scroll scroll-cue" tabIndex={0} role="group" aria-label={tr('Payment requests')}>
          <table className="tf-table tn-table ct-table">
            <thead>
              <tr>
                <th>{tr('Request')}</th>
                <th>{tr('Contract')}</th>
                <th>{tr('Contractor')}</th>
                <th className="r" aria-sort={sort === 'amount' ? 'descending' : 'none'}>
                  <button className="th-sort" onClick={() => setSort('amount')} title={tr('Sort by amount')}>
                    {tr('Amount')}
                    <ArrowDown size={11} strokeWidth={2.6} />
                  </button>
                </th>
                <th>{tr('Indicator')}</th>
                <th aria-sort={sort === 'release' ? 'ascending' : 'none'}>
                  <button className="th-sort" onClick={() => setSort('release')} title={tr('Sort by release date')}>
                    {tr('Release')}
                    <ArrowDown size={11} strokeWidth={2.6} className="up" />
                  </button>
                </th>
                <th>
                  <span className="vh">{tr('Open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const h = holds[r.id];
                const isHeld = !!h || !!r.seed;
                return (
                  <tr key={r.id} className={peek === r.id ? 'on' : ''} onClick={() => onPeek(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onPeek(r.id)}>
                    <td className="ct-req">
                      <bdi className="mono">{r.id}</bdi>
                      <span>{tr('Request {n}', { n: r.n })}</span>
                    </td>
                    <td className="tn-name">
                      <span className="ct-contract">
                        <MinistryLogo id={r.ministry} size={26} />
                        <span>
                          <b title={r.title}>{r.title}</b>
                          <span>
                            <bdi className="mono">{r.contractId}</bdi> · {ministryById(r.ministry).short}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="ct-who">
                      <b title={r.supplier}>{r.supplier}</b>
                      <span>{r.place}</span>
                    </td>
                    <td className="r num">
                      <b>
                        <Money bn={r.amount} prefix={false} />
                      </b>
                    </td>
                    <td className="tn-why">
                      <span className="chip ind">{indicatorById(r.check).name}</span>
                      <span title={r.why}>{r.why}</span>
                    </td>
                    <td className="tn-do">
                      {isHeld ? (
                        <b className="held">
                          <Hand size={12} strokeWidth={2.2} />
                          {tr('Held')}
                        </b>
                      ) : (
                        <b className={r.state === 'await' ? 'award' : 'signed'}>{PAY_STATE[r.state]}</b>
                      )}
                      <span>{h ? tr('{name} · today {t}', { name: OFFICER.name, t: baghdadTime(new Date(h.at)).time }) : r.seed ? tr('{name} · since {d}', { name: r.seed.by, d: dayMonth(r.seed.at) }) : r.due}</span>
                    </td>
                    <td className="tn-go">
                      <button
                        aria-label={`${tr('Preview')}: ${r.id}`}
                        title={tr('Preview')}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPeek(r.id);
                        }}
                      >
                        <ArrowUpRight size={15} className="flip" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <Empty icon={Search} title={tr('No payment request matches')} text={tr('Nothing in the sample fits these filters.')} action={tr('Clear filters')} onAction={clear} />}
        </div>
        <footer className="tn-foot ct-foot">
          <span>{filtered ? tr('{a} of {b} sample requests shown.', { a: rows.length, b: PAY_ROWS.length }) : tr('Soonest release first. Select a row to read the request and hold it. The quantity check is built out for the first request.')}</span>
          <AiTag kind="sql" label={tr('Screened before release')} />
        </footer>
      </section>

      {peek && PAY_ROWS.some((r) => r.id === peek) && <PaymentPreview r={PAY_ROWS.find((r) => r.id === peek)!} rows={rows} onStep={onPeek} onClose={onClose} onMonitor={onMonitor} />}
    </>
  );
}

type Rec = { act: 'held' | 'released'; by: string; at: number; reason: string; note: string };
/** Newer imagery asked for in this session, by request. A demonstration action: kept until the page reloads. */
const imageryAsked: Record<string, number> = {};

/** One payment request, read beside the list: what was claimed, what the checks found, and whether to hold it. */
function PaymentPreview({ r, rows, onStep, onClose, onMonitor }: { r: PayRow; rows: PayRow[]; onStep: (id: string) => void; onClose: () => void; onMonitor: (contractId: string) => void }) {
  const { holds, payLog, hold, release } = useSession();
  const mine = holds[r.id];
  const seed = r.seed;
  const held = !!mine || !!seed;
  const [asking, setAsking] = useState(false); // the hold is being confirmed
  const [note, setNote] = useState('');
  const sheet = useRef<HTMLElement>(null);
  const tip = useChartTip();
  const at = rows.findIndex((x) => x.id === r.id);
  const ind = indicatorById(r.check);
  const c = r.monitor ? contractById(r.monitor) : undefined;
  const facts = PAY_FACTS[r.id];
  const reason = HOLD_REASONS[r.check];
  const [newer, setNewer] = useState<number | undefined>(imageryAsked[r.id]);
  const askImagery = () => {
    imageryAsked[r.id] = demoNow();
    setNewer(imageryAsked[r.id]);
  };
  // a different request starts with nothing half-done
  useEffect(() => {
    setAsking(false);
    setNote('');
    setNewer(imageryAsked[r.id]);
  }, [r.id]);
  // the sheet opens at the top of the drawer, its note ready to type in; the evidence stays below it
  useEffect(() => {
    if (!asking) return;
    sheet.current?.closest('.drawer-body')?.scrollTo({ top: 0 });
    sheet.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, [asking]);
  // the whole record: a hold placed earlier by another officer, then every hold and release made today
  const record: Rec[] = [
    ...(seed ? [{ act: 'held' as const, by: seed.by, at: seed.at, reason, note: '' }] : []),
    ...payLog.filter((e) => e.id === r.id).map((e) => ({ act: e.act, by: OFFICER.name, at: e.at, reason: e.reason, note: e.note })),
  ];
  const confirm = () => {
    hold(r.id, { reason, note: note.trim(), at: demoNow() });
    setAsking(false);
    setNote('');
  };

  return (
    <Drawer
      label={tr('Payment request')}
      icon={
        <span className="spark-badge">
          <ReceiptText size={15} />
        </span>
      }
      title={tr('Payment request')}
      onClose={onClose}
      head={
        at >= 0 && (
          <span className="pv-step">
            <span className="num">{tr('{a} of {b}', { a: at + 1, b: rows.length })}</span>
            <button className="bar-btn icon" disabled={at === 0} onClick={() => onStep(rows[at - 1].id)} aria-label={tr('Previous record')}>
              <ChevronUp size={15} />
            </button>
            <button className="bar-btn icon" disabled={at === rows.length - 1} onClick={() => onStep(rows[at + 1].id)} aria-label={tr('Next record')}>
              <ChevronDown size={15} />
            </button>
          </span>
        )
      }
      foot={
        asking && !held ? (
          <>
            <button className="btn" onClick={() => setAsking(false)}>
              <ArrowLeft size={14} className="flip" /> {tr('Back')}
            </button>
            <button className="btn primary" onClick={confirm}>
              <Hand size={14} /> {tr('Confirm the hold')}
            </button>
          </>
        ) : seed ? (
          <p className="pv-nofoot">{tr('Held by {name} since {d}. The officer who placed a hold, or the head of oversight, releases it.', { name: seed.by, d: dayMonth(seed.at) })}</p>
        ) : (
          <>
            {mine ? (
              <button className="btn" onClick={() => release(r.id)} title={tr('Lift the hold. The release is recorded.')}>
                <LockOpen size={14} /> {tr('Release the hold')}
              </button>
            ) : (
              <button className="btn primary" onClick={() => setAsking(true)} disabled={r.state === 'review'}>
                <Hand size={14} />
                {r.state === 'review' ? PAY_STATE.review : tr('Hold this payment')}
              </button>
            )}
            {c && (
              <button className="btn" onClick={() => onMonitor(c.id)}>
                {tr('Open contract')} <ArrowUpRight size={14} className="flip" />
              </button>
            )}
          </>
        )
      }
    >
      <div className="pv" key={r.id}>
        {asking && !held && (
          <section className="ct-sheet" ref={sheet} aria-label={tr('Hold this payment')}>
            <h4>
              <Hand size={14} /> {tr('Hold this payment')}
            </h4>
            <p className="ct-sheet-why">
              <span className="chip ind">{ind.name}</span>
              <span>{r.why}.</span>
            </p>
            <dl className="pv-record">
              <div>
                <dt>{tr('Reason')}</dt>
                <dd>{reason}</dd>
              </div>
              <div>
                <dt>{tr('Takes effect')}</dt>
                <dd>{tr('The paying unit is notified. The request is not released until the hold is lifted.')}</dd>
              </div>
              <div>
                <dt>{tr('Hold placed by')}</dt>
                <dd>
                  {OFFICER.name}, {OFFICER.role.toLowerCase()}
                </dd>
              </div>
            </dl>
            <label className="dec-note">
              <span>{tr('Note for the paying unit')}</span>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Optional')} />
            </label>
          </section>
        )}

        <div className="pv-who">
          <MinistryLogo id={r.ministry} size={34} />
          <span>
            <b>{ministryById(r.ministry).name}</b>
            <span>
              {r.place} · <bdi className="mono">{r.contractId}</bdi>
            </span>
          </span>
        </div>
        <h3 className="display">{r.title}</h3>

        <dl className="pv-figs ct-figs">
          <div>
            <dt>{tr('Request')}</dt>
            <dd className="mono">
              <bdi>{r.id}</bdi>
            </dd>
          </div>
          <div>
            <dt>{tr('Amount')}</dt>
            <dd>
              <Money bn={r.amount} />
            </dd>
          </div>
          <div>
            <dt>{tr('Contractor')}</dt>
            <dd className="ct-name">{r.supplier}</dd>
          </div>
        </dl>

        <div className={`pv-can ${held ? 'held' : r.state === 'await' ? 'award' : ''}`}>
          <Hand size={15} strokeWidth={2.1} />
          <span>
            <b>{held ? tr('Held') : r.state === 'await' ? tr('Awaiting release · can be held') : PAY_STATE.review}</b>
            <span>{held ? tr('The paying unit is notified. The request stays open and is not released.') : r.due}</span>
          </span>
        </div>

        {record.length > 0 && (
          <section className="pv-sec">
            <h4>{tr('Hold record')}</h4>
            <ol className="ct-log">
              {record.map((e, i) => (
                <li key={i} className={e.act}>
                  {e.act === 'held' ? <Hand size={13} strokeWidth={2.2} /> : <LockOpen size={13} strokeWidth={2.2} />}
                  <span>
                    <b>{e.act === 'held' ? tr('Held by {name}', { name: e.by }) : tr('Released by {name}', { name: e.by })}</b>
                    <span className="num">{stamp(e.at)}</span>
                    {e.act === 'held' && <span>{e.reason}</span>}
                    {e.note && <span className="ct-log-note">{e.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="pv-sec">
          <h4>{tr('Indicator raised')}</h4>
          <p>{r.why}.</p>
          <ul className="pv-flags">
            <li>
              <Flag size={12} strokeWidth={2.2} />
              <span>
                <b>{ind.name}</b>
                <span>{ind.what}</span>
              </span>
              <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
            </li>
          </ul>
          {facts && (
            <dl className="pv-record">
              {facts.map((f) => (
                <div key={f.k}>
                  <dt>{f.k}</dt>
                  <dd>{f.v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {c && (
          <section className="pv-sec">
            <h4>
              {tr('Contract to date')}
              <span className="ct-h4-sub">
                <bdi className="mono">{c.id}</bdi> · {iqd(c.current)}
              </span>
            </h4>
            <Progress c={c} amount={r.amount} tip={tip} note={r.id === FEATURED_PAY ? MATCH.certNote : undefined} />
          </section>
        )}

        {r.id === FEATURED_PAY && (
          <>
            <section className="pv-sec">
              <h4>
                {tr('Quantity check')}
                <span className="aitag ml">
                  <Satellite size={11} strokeWidth={2.2} />
                  {tr('Imagery of {d}', { d: MATCH.imagery })}
                </span>
              </h4>
              {/* how old and how coarse the imagery is, against the certificate it is read with */}
              <div className="ct-age">
                <dl>
                  <div>
                    <dt>{tr('Imagery')}</dt>
                    <dd>
                      {IMAGERY_AGE.imagery}
                      <span>{tr('{m} m public pass', { m: IMAGERY_AGE.resolution })}</span>
                    </dd>
                  </div>
                  <div>
                    <dt>{tr('Certificate')}</dt>
                    <dd>
                      {IMAGERY_AGE.certificate}
                      <span>{tr('Interim certificate 6')}</span>
                    </dd>
                  </div>
                  <div className="is-gap">
                    <dt>{tr('Gap')}</dt>
                    <dd>
                      {daysLong(IMAGERY_AGE.days)}
                      <span>{tr('the imagery is older')}</span>
                    </dd>
                  </div>
                </dl>
                <p>{tr('The pass is 3 weeks older than the certificate, and at 10 m it counts pivot units and pump houses but cannot see pipes or panels. A newer, finer pass would settle the count before a hold.')}</p>
                {newer ? (
                  <p className="ct-age-done" role="status">
                    <CircleCheck size={14} />
                    <span>
                      <b>{tr('Newer imagery requested')}</b>
                      <span className="num">
                        {OFFICER.name} · {stamp(newer)}
                      </span>
                      <span>{IMAGERY_AGE.ask}</span>
                    </span>
                  </p>
                ) : (
                  <button className="btn sm" onClick={askImagery}>
                    <Satellite size={13} /> {tr('Request newer imagery')}
                  </button>
                )}
              </div>
              <table className="ct-match">
                <thead>
                  <tr>
                    <th>{tr('Item')}</th>
                    <th className="r">{tr('Contract')}</th>
                    <th className="r">{tr('Invoiced')}</th>
                    <th className="r">{tr('Certified')}</th>
                    <th className="r">{tr('In imagery')}</th>
                  </tr>
                </thead>
                <tbody>
                  {MATCH.lines.map((l) => {
                    const over = l.invoiced > l.certified;
                    const short = l.seen !== null && l.seen < l.certified;
                    const node = () => (
                      <>
                        <b>{l.item}</b>
                        <TipRow label={tr('In the contract')} value={`${l.contract} ${l.unit}`} />
                        <TipRow color={C.paid} label={tr('Invoiced')} value={`${l.invoiced} · ${pct(l.invoiced / l.contract)}`} />
                        <TipRow color={C.certified} label={tr('Certified')} value={`${l.certified} · ${pct(l.certified / l.contract)}`} />
                        <TipRow color={C.observed} dashed label={tr('Seen in imagery')} value={l.seen === null ? tr('Not visible from above') : `${l.seen} · ${pct(l.seen / l.contract)}`} />
                      </>
                    );
                    return (
                      <tr key={l.item} className="ct-mark" {...markProps<HTMLTableRowElement>(tip, node, { label: l.item })}>
                        <td>
                          {l.item}
                          <span>{l.unit}</span>
                          <span className="ct-qbar" aria-hidden="true">
                            <i className="inv" style={{ width: w100(l.invoiced / l.contract) }} />
                            <i className="cert" style={{ width: w100(l.certified / l.contract) }} />
                            <i className={`seen ${l.seen === null ? 'na' : ''}`} style={{ width: l.seen === null ? '100%' : w100(l.seen / l.contract) }} />
                          </span>
                        </td>
                        <td className="r num">{l.contract}</td>
                        <td className={`r num ${over ? 'bad' : ''}`}>{l.invoiced}</td>
                        <td className="r num">{l.certified}</td>
                        <td className={`r num ${short ? 'bad' : ''}`}>{l.seen === null ? <span className="na">{tr('Not visible')}</span> : l.seen}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="ct-match-note">
                <Info size={13} />
                <span>{MATCH.byValue}</span>
              </p>
            </section>
            <section className="pv-sec">
              <h4>{tr('Checks on this request')}</h4>
              <ul className="ct-checklist">
                {MATCH.checks.map((k) => (
                  <li key={k.text} className={k.ok ? 'ok' : 'bad'}>
                    {k.ok ? <CircleCheck size={14} /> : <CircleX size={14} />}
                    <span>{k.text}</span>
                    <em>{k.ok ? tr('Passed') : tr('Raised')}</em>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        <p className="lead-note">
          <Info size={13} />
          <span>
            <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
          </span>
        </p>
      </div>
      {tip.el}
    </Drawer>
  );
}

/**
 * Paid against progress on one scale: paid (before and with the request), certified, seen in imagery, and the
 * verified progress the indicator compares payment with. Each bar shows its figures on hover or focus.
 */
function Progress({ c, amount, tip, note }: { c: Contract; amount: number; tip: ChartTip; note?: string }) {
  const before = c.paid / c.current;
  const after = (c.paid + amount) / c.current;
  const ver = verifiedOf(c);
  const ahead = Math.round((after - ver) * 100);
  const rows: { k: string; label: string; v: number | null; node: () => ReactNode }[] = [
    {
      k: 'paid',
      label: tr('Paid, with this request'),
      v: after,
      node: () => (
        <>
          <b>{tr('Paid')}</b>
          <TipRow color={C.paid} label={tr('Before this request')} value={`${pct(before)} · ${iqd(c.paid)}`} />
          <TipRow label={tr('This request')} value={iqd(amount)} />
          <TipRow color={C.paid} label={tr('With this request')} value={pct(after)} />
        </>
      ),
    },
    {
      k: 'cert',
      label: tr('Certified'),
      v: c.certified,
      node: () => (
        <>
          <b>{tr('Certified progress')}</b>
          <TipRow color={C.certified} label={tr('Share of the whole contract value')} value={pct(c.certified)} />
          <div className="tip-hint">{tr('Certified by the resident engineer, weighted by value across every item of the contract')}</div>
        </>
      ),
    },
    {
      k: 'seen',
      label: tr('Seen in imagery'),
      v: c.observed,
      node: () => (
        <>
          <b>{tr('Seen in imagery')}</b>
          <TipRow color={C.observed} dashed label={tr('Share of the contract value')} value={c.observed === null ? tr('Not visible from above') : pct(c.observed)} />
          <div className="tip-hint">{c.observed === null ? tr('These works cannot be seen from above, so certified progress is used') : tr('From the latest cloud-free satellite pass over the site')}</div>
        </>
      ),
    },
    {
      k: 'ver',
      label: tr('Verified progress'),
      v: ver,
      node: () => (
        <>
          <b>{tr('Verified progress')}</b>
          <TipRow label={tr('The lower of certified and imagery')} value={pct(ver)} />
          <TipRow color={C.paid} label={tr('Paid, with this request')} value={pct(after)} />
          <div className="tip-hint">{ahead > 0 ? tr('Payment would stand {n} points ahead', { n: ahead }) : tr('Payment stays within verified progress')}</div>
        </>
      ),
    },
  ];
  return (
    <>
      <div className="ct-prog">
        {rows.map((x) => (
          <div key={x.k} className={`ct-prog-row ct-mark ${x.k}`} {...markProps<HTMLDivElement>(tip, x.node, { role: 'group', label: `${x.label}: ${x.v === null ? tr('Not visible from above') : pct(x.v)}` })}>
            <span className="ct-prog-k">{x.label}</span>
            <span className="ct-prog-track">
              {x.k === 'paid' ? (
                <>
                  <i style={{ width: w100(before) }} />
                  <i className="add" style={{ insetInlineStart: w100(before), width: w100(after - before) }} />
                </>
              ) : x.v === null ? (
                <i className="na" style={{ width: '100%' }} />
              ) : (
                <i style={{ width: w100(x.v) }} />
              )}
              <em style={{ insetInlineStart: w100(ver) }} />
            </span>
            <b className="ct-prog-v num">{x.v === null ? '—' : pct(x.v)}</b>
          </div>
        ))}
      </div>
      <p className="pv-after">
        {tr('Paid {a} before this request and {b} with it.', { a: pct(before), b: pct(after) })}{' '}
        {ahead > 0 ? tr('That is {n} points ahead of verified progress, the lower of certified progress and progress seen in imagery.', { n: ahead }) : tr('That stays within verified progress, the lower of certified progress and progress seen in imagery.')}
      </p>
      {note && (
        <p className="ct-match-note">
          <Info size={13} />
          <span>{note}</span>
        </p>
      )}
    </>
  );
}

/* ───────────────────────── Contract monitor ───────────────────────── */

function ContractMonitor({
  sel, onSel, onOpenFile, onOpenCase, onQueue, onRequest,
}: { sel: string; onSel: (id: string) => void; onOpenFile: (tid: string) => void; onOpenCase: (caseId?: string | null) => void; onQueue: () => void; onRequest: (id: string) => void }) {
  const c = contractById(sel) ?? CONTRACTS[0];
  const tip = useChartTip();
  // the list reads in one stated order: highest risk score first, as the worklists do
  const list = [...CONTRACTS].sort((a, b) => b.score - a.score);
  return (
    <div className="cd-body ct-body fit-grow">
      <aside className="panel cd-queue ct-queue">
        <header className="ph">
          <h2>
            {tr('Contracts in delivery')}
            <span className="sub">{tr('{a} sample contracts of {b}', { a: CONTRACTS.length, b: PAY.contracts })}</span>
          </h2>
          <span className="ct-sort">
            <ArrowDown size={11} strokeWidth={2.6} />
            {tr('Highest risk score first')}
          </span>
        </header>
        <ul className="ct-qlist fit-scroll scroll-cue" tabIndex={0} aria-label={tr('Contracts in delivery')}>
          {list.map((k) => {
            const paid = k.paid / k.current;
            const ver = verifiedOf(k);
            const node = () => (
              <>
                <b>{k.title}</b>
                <TipRow color={C.paid} label={tr('Paid')} value={pct(paid)} />
                <TipRow color={C.certified} label={tr('Certified')} value={pct(k.certified)} />
                <TipRow color={C.observed} dashed label={tr('Seen in imagery')} value={k.observed === null ? tr('Not visible from above') : pct(k.observed)} />
                <TipRow label={tr('Verified progress')} value={pct(ver)} />
              </>
            );
            return (
              <li key={k.id}>
                <button
                  className={k.id === c.id ? 'on' : ''}
                  onClick={() => onSel(k.id)}
                  aria-pressed={k.id === c.id}
                  onFocus={(e) => tip.over(e.currentTarget.querySelector('.ct-mini') ?? e.currentTarget, node())}
                  onBlur={tip.hide}
                >
                  <MinistryLogo id={k.ministry} size={30} />
                  <span className="cq-main">
                    <b>{k.title}</b>
                    <span>
                      <bdi className="mono">{k.id}</bdi>
                    </span>
                    <span className="ct-mini" onMouseEnter={(e) => tip.over(e.currentTarget, node())} onMouseLeave={tip.hide}>
                      <i className="paid" style={{ width: w100(paid) }} />
                      <em style={{ insetInlineStart: w100(ver) }} />
                    </span>
                    <span className="ct-gap">{tr('Paid {a} · verified {b}', { a: pct(paid), b: pct(ver) })}</span>
                  </span>
                  <span className="cq-due">
                    <Score value={k.score} size={15} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="cd-file ct-file fit-scroll scroll-cue" key={c.id}>
        <ContractFile c={c} tip={tip} onOpenFile={onOpenFile} onOpenCase={onOpenCase} onQueue={onQueue} onRequest={onRequest} />
      </div>
      {tip.el}
    </div>
  );
}

function ContractFile({
  c, tip, onOpenFile, onOpenCase, onQueue, onRequest,
}: { c: Contract; tip: ChartTip; onOpenFile: (tid: string) => void; onOpenCase: (caseId?: string | null) => void; onQueue: () => void; onRequest: (id: string) => void }) {
  const { holds } = useSession();
  const [voOn, setVoOn] = useState<number | null>(null);
  const feed = voFeed(c.ministry);
  const xs = c.points.map((_, i) => i);
  const last = xs.length - 1;
  const ticks = xs.length > 4 ? [0, Math.round(last / 2), last] : xs;
  const growth = c.current / c.original - 1;
  const paid = c.paid / c.current;
  const ver = verifiedOf(c);
  const lines: Line[] = [
    { key: 'paid', label: tr('Paid'), color: C.paid, values: c.paidSeries },
    { key: 'certified', label: tr('Certified'), color: C.certified, values: c.certifiedSeries },
    ...(c.observedSeries ? [{ key: 'observed', label: tr('In imagery'), color: C.observed, values: c.observedSeries, dashed: true }] : []),
  ];
  let running = c.original;
  const vos = c.vos.map((v) => {
    running += v.amount;
    return { ...v, total: running };
  });
  const payState = (s: 'paid' | 'await' | 'review') => (s === 'paid' ? tr('Paid') : PAY_STATE[s]);
  const pickVo = (n: number) => {
    setVoOn(n);
    document.getElementById(`ct-vo-${n}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const ministry = ministryById(c.ministry);
  const cap = c.current * 0.05;

  return (
    <>
      <section className="panel raised ct-head">
        <div className="ct-head-main">
          {/* one line for who and when, the title, then the finding and its indicators */}
          <div className="cd-id">
            <bdi className="mono">{c.id}</bdi>
            <i />
            <span>{tr('In delivery')}</span>
            <i />
            <span>{c.period}</span>
            <i />
            <span className="ct-party" title={ministry.name}>
              <MinistryLogo id={c.ministry} size={18} />
              {ministry.short} · {c.supplier}
            </span>
          </div>
          <h2 className="display">{c.title}</h2>
          <p className="ct-finding">{c.finding}</p>
          <div className="ct-flags">
            {c.flags.map((f) => (
              <span key={f} className="chip ind">
                {indicatorById(f).name}
              </span>
            ))}
          </div>
        </div>
        <div className="ct-head-side">
          <span className="ct-score">
            <Score value={c.score} size={34} />
            <span>{tr('Risk score')}</span>
          </span>
          {c.tenderId && (
            <button className="btn" onClick={() => onOpenFile(c.tenderId!)}>
              {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
            </button>
          )}
          {c.caseId && (
            <button className="btn ghost" onClick={() => onOpenCase(c.caseId)}>
              {tr('Case')} <bdi className="mono">{c.caseId}</bdi> <ArrowUpRight size={13} className="flip" />
            </button>
          )}
        </div>
      </section>

      {/* the figures as one compact strip, each with its full reading on hover or focus */}
      <div className="ct-facts">
        <FactTile
          tip={tip}
          label={tr('Value at signature')}
          value={<Money bn={c.original} />}
          text={iqd(c.original)}
          note={tr('{p} against the estimate', { p: signedPct(c.original / c.estimate - 1) })}
          node={() => (
            <>
              <b>{tr('Value at signature')}</b>
              <TipRow label={c.points[0]} value={iqd(c.original)} />
              <TipRow label={tr('Ministry estimate')} value={iqd(c.estimate)} />
              <TipRow label={tr('Against the ministry estimate')} value={signedPct(c.original / c.estimate - 1)} />
            </>
          )}
        />
        <FactTile
          tip={tip}
          hot={growth > 0.15}
          label={feed === 'none' ? tr('Value on record') : tr('Current value')}
          value={<Money bn={c.current} />}
          text={iqd(c.current)}
          note={feed === 'none' ? tr('As signed') : c.vos.length ? tr('{p} through {n} orders', { p: signedPct(growth), n: c.vos.length }) : tr('No variation order received')}
          node={() => (
            <>
              <b>{feed === 'none' ? tr('Value on record') : tr('Current value')}</b>
              <TipRow label={c.points[c.points.length - 1]} value={iqd(c.current)} />
              {c.vos.length > 0 && <TipRow label={tr('Added since signature')} value={`${iqd(c.current - c.original)} · ${signedPct(growth)}`} />}
              {c.vos.length > 0 && <TipRow label={tr('Variation orders')} value={c.vos.length} />}
              {feed === 'none' && <div className="tip-hint">{tr('As signed: variation orders are not received from this ministry')}</div>}
            </>
          )}
        />
        <ProgTile
          tip={tip}
          label={tr('Paid to date')}
          v={paid}
          mark={ver}
          cls="paid"
          note={iqd(c.paid)}
          node={() => (
            <>
              <b>{tr('Paid to date')}</b>
              <TipRow color={C.paid} label={tr('Paid')} value={`${pct(paid)} · ${iqd(c.paid)}`} />
              <TipRow label={tr('Verified progress')} value={pct(ver)} />
              <div className="tip-hint">{paid > ver ? tr('Payment stands {n} points ahead of verified progress', { n: Math.round((paid - ver) * 100) }) : tr('Payment stays within verified progress')}</div>
            </>
          )}
        />
        <ProgTile
          tip={tip}
          label={tr('Certified progress')}
          v={c.certified}
          mark={c.elapsed}
          cls="cert"
          note={tr('{p} of the period passed', { p: pct(c.elapsed) })}
          node={() => (
            <>
              <b>{tr('Certified progress')}</b>
              <TipRow color={C.certified} label={tr('Share of the whole contract value')} value={pct(c.certified)} />
              <TipRow label={tr('Contract period passed')} value={pct(c.elapsed)} />
              <div className="tip-hint">{tr('Weighted by value across every item of the contract. The mark on the bar is the time passed.')}</div>
            </>
          )}
        />
        <ProgTile
          tip={tip}
          label={tr('Seen in imagery')}
          v={c.observed}
          mark={c.certified}
          cls="seen"
          hot={c.observed !== null && c.certified - c.observed > 0.15}
          note={c.observed === null ? tr('Not visible from above') : tr('{n} points below certified', { n: Math.round((c.certified - c.observed) * 100) })}
          node={() => (
            <>
              <b>{tr('Seen in imagery')}</b>
              <TipRow color={C.observed} dashed label={tr('Share of the contract value')} value={c.observed === null ? tr('Not visible from above') : pct(c.observed)} />
              <TipRow color={C.certified} label={tr('Certified')} value={pct(c.certified)} />
              <div className="tip-hint">{tr('The mark on the bar is certified progress')}</div>
            </>
          )}
        />
      </div>

      <div className="ct-charts">
        <Panel title={tr('Paid against delivered')} sub={tr('cumulative share of the current contract value')}>
          <div className="ct-chart">
            <Legend items={lines.map((l) => ({ label: l.label, color: l.color, dashed: l.dashed }))} />
            <LineChart
              xs={xs}
              lines={lines}
              yMax={100}
              yFmt={(v) => `${Math.round(v)}%`}
              xFmt={(i) => c.points[i]}
              xTicks={ticks}
              xTickFmt={(i) => c.points[i]}
              endLabels
              height={196}
              label={tr('Paid, certified and observed progress over time')}
            />
          </div>
        </Panel>
        <Panel title={L('Contract value', 'قيمة العقد')} sub={feed === 'none' ? tr('as signed; amendments not received') : tr('IQD bn, from signature through each variation order')}>
          <ValueBridge c={c} feed={feed} on={voOn} onVo={pickVo} tip={tip} />
        </Panel>
      </div>

      <div className="ct-lower">
        <Panel title={tr('Variation orders')} sub={c.vos.length ? tr('{n} on this contract · {v} added', { n: c.vos.length, v: iqd(c.current - c.original) }) : undefined}>
          {c.vos.length ? (
            <table className="tf-table ct-vo">
              <thead>
                <tr>
                  <th>{tr('No.')}</th>
                  <th>{tr('Date')}</th>
                  <th>{tr('Stated reason')}</th>
                  <th className="r">{tr('Amount')}</th>
                  <th className="r">{tr('Cumulative')}</th>
                </tr>
              </thead>
              <tbody>
                {vos.map((v) => (
                  <tr key={v.n} id={`ct-vo-${v.n}`} className={voOn === v.n ? 'on' : ''}>
                    <td className="num">{v.n}</td>
                    <td className="ct-nowrap">{v.at}</td>
                    <td className="wrap">
                      {v.reason}
                      {v.pending && <span className="chip warn">{tr('Pending approval')}</span>}
                      {v.note && <span className="ct-vo-note">{v.note}</span>}
                    </td>
                    <td className="r num">
                      <b>
                        <span className="en">+{iqdParts(v.amount).v}</span> {iqdParts(v.amount).unit}
                      </b>
                    </td>
                    <td className="r num">
                      <span className="en">{signedPct(v.total / c.original - 1)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : feed === 'none' ? (
            <Empty icon={FilePlus2} title={tr('Variation orders not received')} text={tr('{m} does not send its contract amendments yet, so variation orders on this contract are not known. The value shown is the value at signature.', { m: ministry.name })} />
          ) : feed === 'part' ? (
            <Empty icon={FilePlus2} title={tr('No variation order received')} text={tr('{m} sends only part of its contract amendments, so an order may be missing. The value shown is the value at signature.', { m: ministry.name })} />
          ) : (
            <Empty icon={FilePlus2} title={tr('No variation order')} text={tr('The contract value is unchanged since signature.')} />
          )}
          {c.vos.length > 0 && (
            <p className="ct-vo-rule">
              {tr('The indicator is raised when variation orders add {p} or more to the value at signature. This contract stands at {q}.', { p: isoPct('20%'), q: signedPct(growth) })}
              {feed === 'part' && <> {tr('This ministry sends only part of its amendments, so orders not received are not shown.')}</>}
            </p>
          )}
          {c.vos.length > 0 && (
            <p className="ct-vo-rule ct-vo-who">
              <b>{tr('Approval')}</b>{' '}
              {tr('Within the delegated ceiling of the ministry, the contracting entity approves variation orders. A cumulative increase above that ceiling rests with the minister or a higher authority. The ceiling is set for each ministry at deployment.')}
            </p>
          )}
        </Panel>

        <Panel
          title={tr('Payments')}
          sub={tr('latest requests')}
          right={
            <button className="btn ghost sm" onClick={onQueue}>
              {tr('Payment queue')} <ArrowUpRight size={13} className="flip" />
            </button>
          }
        >
          <ul className="ct-certs">
            {c.certs.map((p) => {
              const id = `PR-${c.id.slice(-4)}-${String(p.n).padStart(2, '0')}`;
              const isHeld = !!holds[id];
              const inQueue = PAY_ROWS.some((r) => r.id === id);
              const row = (
                <>
                  <bdi className="mono">{id}</bdi>
                  <span className="ct-date">{p.at}</span>
                  <b className="num">
                    <Money bn={p.amount} prefix={false} />
                  </b>
                  <span className={`chip ${isHeld ? 'held' : p.state === 'paid' ? '' : 'warn'}`}>{isHeld ? tr('Held') : payState(p.state)}</span>
                </>
              );
              return (
                <li key={p.n}>
                  {inQueue ? (
                    <button onClick={() => onRequest(id)} title={tr('Open the payment request')}>
                      {row}
                      <ArrowUpRight size={13} className="flip" />
                    </button>
                  ) : (
                    <div>{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="ct-bars">
            <div
              className="ct-mark"
              {...markProps<HTMLDivElement>(
                tip,
                () => (
                  <>
                    <b>{tr('Advance payment')}</b>
                    <TipRow label={tr('Paid at the start')} value={c.advance.paid ? iqd(c.advance.paid) : '—'} />
                    <TipRow label={tr('Recovered from payments')} value={c.advance.paid ? `${iqd(c.advance.recovered)} · ${pct(c.advance.recovered / c.advance.paid)}` : '—'} />
                    <TipRow label={tr('Still to recover')} value={c.advance.paid ? iqd(c.advance.paid - c.advance.recovered) : '—'} />
                  </>
                ),
                { label: tr('Advance recovered'), role: 'group' },
              )}
            >
              <span>
                {tr('Advance recovered')}
                <b className="num">{c.advance.paid ? `${iqdBare(c.advance.recovered)} / ${iqdBare(c.advance.paid)}` : '—'}</b>
              </span>
              <i>
                <i style={{ width: `${c.advance.paid ? (c.advance.recovered / c.advance.paid) * 100 : 0}%` }} />
              </i>
            </div>
            <div
              className="ct-mark"
              {...markProps<HTMLDivElement>(
                tip,
                () => (
                  <>
                    <b>{tr('Retention')}</b>
                    <TipRow label={tr('Held to date')} value={c.retention ? iqd(c.retention) : '—'} />
                    <TipRow label={tr('Ceiling, 5% of the value')} value={iqd(cap)} />
                    <div className="tip-hint">{tr('Kept back from interim payments and released after the defects period')}</div>
                  </>
                ),
                { label: tr('Retention held'), role: 'group' },
              )}
            >
              <span>
                {tr('Retention held')}
                <b className="num">{c.retention ? `${iqdBare(c.retention)} / ${iqdBare(cap)}` : '—'}</b>
              </span>
              <i>
                <i style={{ width: `${Math.min(100, (c.retention / cap) * 100)}%` }} />
              </i>
            </div>
          </div>
        </Panel>
      </div>

      <p className="lead-note ct-note">
        <Info size={13} />
        <span>
          <b>{tr('For review only.')}</b> {tr('A gap between payments and progress is a reason to check the site and the certificates. It does not establish wrongdoing.')}
        </span>
      </p>
    </>
  );
}

/** A figure in the strip: its value and a short note, with the full reading on hover or focus. */
function FactTile({ tip, label, value, text, note, node, hot }: { tip: ChartTip; label: string; value: ReactNode; text: string; note: ReactNode; node: () => ReactNode; hot?: boolean }) {
  return (
    <div className={`panel an-tile ct-ftile ct-mark ${hot ? 'is-key' : ''}`} {...markProps<HTMLDivElement>(tip, node, { role: 'group', label: `${label}: ${text}` })}>
      <span className="an-tile-label">{label}</span>
      <b className="an-tile-val">{value}</b>
      <span className="an-tile-note">{note}</span>
    </div>
  );
}

/** A figure with its bar: the bar shows the share, the mark on it the figure it is read against. */
function ProgTile({ tip, label, v, mark, cls, note, node, hot }: { tip: ChartTip; label: string; v: number | null; mark: number; cls: string; note: ReactNode; node: () => ReactNode; hot?: boolean }) {
  return (
    <div className={`panel an-tile ct-ptile ct-mark ${hot ? 'is-key' : ''}`} {...markProps<HTMLDivElement>(tip, node, { role: 'group', label: `${label}: ${v === null ? '—' : pct(v)}` })}>
      <span className="an-tile-label">{label}</span>
      <b className="an-tile-val">{v === null ? '—' : pct(v)}</b>
      <span className={`ct-tbar ${cls} ${v === null ? 'na' : ''}`} aria-hidden="true">
        <i style={{ width: v === null ? '100%' : w100(v) }} />
        <em style={{ insetInlineStart: w100(mark) }} />
      </span>
      <span className="an-tile-note">{note}</span>
    </div>
  );
}

/**
 * The contract value from signature through each variation order, one row each, with the ministry estimate as a
 * line. Only differences are drawn as bars, so the scale can start where the values are without misleading.
 * An order shows its number, date, reason and amount on hover or focus; choosing it marks its row in the table.
 */
function ValueBridge({ c, feed, on, onVo, tip }: { c: Contract; feed: 'none' | 'part' | 'full'; on: number | null; onVo: (n: number) => void; tip: ChartTip }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const [lo, hi] = c.axis;
  type Step = { key: string; label: string; sub: string; from: number; to: number; vo?: Vo };
  let run = c.original;
  const steps: Step[] = [
    { key: 'sig', label: tr('At signature'), sub: c.points[0], from: c.original, to: c.original },
    ...c.vos.map((v) => {
      const from = run;
      run += v.amount;
      return { key: `vo${v.n}`, label: tr('VO {n}', { n: v.n }), sub: v.at, from, to: run, vo: v };
    }),
    ...(feed === 'none' ? [] : [{ key: 'now', label: tr('Now'), sub: c.points[c.points.length - 1], from: c.current, to: c.current }]),
  ];
  const rowH = 27;
  const top = 28;
  const bottom = 24;
  const labW = Math.min(150, Math.max(96, w * 0.3));
  const valW = 58;
  const x0 = labW + 14;
  const x1 = Math.max(x0 + 60, w - valW);
  const X = (v: number) => x0 + ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * (x1 - x0);
  const gapRow = feed === 'none' ? 1 : 0;
  const H = top + (steps.length + gapRow) * rowH + bottom;
  const ticks = [lo, (lo + hi) / 2, hi];
  const fmt = (v: number) => String(parseFloat(v.toFixed(1)));
  const ex = X(c.estimate);
  return (
    <div className="ct-bridge" ref={ref}>
      {w > 0 && (
        <svg width={w} height={H} role="group" aria-label={tr('Contract value from signature through each variation order')}>
          {ticks.map((t) => (
            <g key={t} className="ct-br-tick">
              <line x1={X(t)} x2={X(t)} y1={top - 6} y2={H - bottom} />
              <text x={X(t)} y={H - 8} textAnchor="middle">
                {fmt(t)}
              </text>
            </g>
          ))}
          <g className="ct-br-est">
            <line x1={ex} x2={ex} y1={top - 10} y2={H - bottom} />
            <text x={ex} y={top - 16} textAnchor={ex > w - 120 ? 'end' : ex < x0 + 60 ? 'start' : 'middle'}>
              {tr('Ministry estimate')} {fmt(c.estimate)}
            </text>
          </g>
          {steps.map((s, i) => {
            const y = top + i * rowH;
            const cy = y + rowH / 2;
            const v = s.vo;
            const prev = i > 0 ? steps[i - 1] : null;
            const node = () =>
              v ? (
                <>
                  <b>
                    {tr('Variation order {n}', { n: v.n })} · {v.at}
                  </b>
                  <div className="ct-tip-text">{v.reason}</div>
                  <TipRow color={C.paid} label={tr('Amount')} value={iqd(v.amount)} />
                  <TipRow label={tr('Value after it')} value={`${iqd(s.to)} · ${signedPct(s.to / c.original - 1)}`} />
                  {v.pending && <TipRow label={tr('Status')} value={tr('Pending approval')} />}
                  <div className="tip-hint">{tr('Select to mark it in the table below')}</div>
                </>
              ) : (
                <>
                  <b>{s.key === 'sig' ? tr('Value at signature') : tr('Current value')}</b>
                  <TipRow label={s.sub} value={iqd(s.to)} />
                  <TipRow label={tr('Against the ministry estimate')} value={signedPct(s.to / c.estimate - 1)} />
                  {s.key === 'now' && c.vos.length > 0 && <TipRow label={tr('Added since signature')} value={signedPct(s.to / c.original - 1)} />}
                </>
              );
            return (
              <g
                key={s.key}
                className={`ct-step ${v ? 'vo' : 'end'} ${v && on === v.n ? 'on' : ''}`}
                role={v ? 'button' : 'img'}
                {...markProps<SVGGElement>(tip, node, { label: v ? undefined : `${s.label} ${s.sub} ${fmt(s.to)}`, onSelect: v ? () => onVo(v.n) : undefined })}
              >
                <rect className="ct-br-hit" x={0} y={y + 1} width={w} height={rowH - 2} rx={4} />
                <text className="ct-br-lab" x={labW} y={cy + 4} textAnchor="end">
                  {s.label}
                  <tspan className="ct-br-sub"> {s.sub}</tspan>
                </text>
                {prev && <line className="ct-br-link" x1={X(s.from)} x2={X(s.from)} y1={cy - rowH + (prev.vo ? 8 : 5)} y2={cy - (v ? 8 : 5)} />}
                {v ? <rect className="ct-br-bar" x={X(s.from)} y={cy - 8} width={Math.max(2, X(s.to) - X(s.from))} height={16} rx={2} /> : <circle className="ct-br-dot" cx={X(s.to)} cy={cy} r={5} />}
                <text className="ct-br-val" x={w - 2} y={cy + 4} textAnchor="end">
                  {v ? `+${fmt(v.amount)}` : fmt(s.to)}
                </text>
              </g>
            );
          })}
          {feed === 'none' && (
            <text className="ct-br-none" x={x0} y={top + steps.length * rowH + rowH / 2 + 4}>
              {tr('Variation orders: not received from this ministry')}
            </text>
          )}
        </svg>
      )}
    </div>
  );
}
