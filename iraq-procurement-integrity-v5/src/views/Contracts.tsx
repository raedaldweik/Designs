import { useMemo, useState } from 'react';
import { demoNow } from '../lib/now';
import { Activity, ArrowDown, ArrowLeft, ArrowUpRight, Check as Tick, ChevronDown, ChevronUp, CircleCheck, CircleX, Copy, FilePlus2, Flag, Gauge, Hand, Info, Landmark, ReceiptText, Satellite, Search, X } from 'lucide-react';
import type { Query } from '../App';
import { Legend, LineChart, type Line } from '../components/charts/LineChart';
import { Drawer } from '../components/Drawer';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Empty, Metric, Money, PageHead, Panel, Score, Seg } from '../components/ui';
import { CHECK_SPLIT, CONTRACTS, contractById, DUE_IN, FEATURED_PAY, HOLD_REASONS, MATCH, PAY, PAY_FACTS, PAY_ROWS, PAY_STATE, type Check, type Contract, type PayRow, type PayState } from '../data/contracts';
import { indicatorById, METHOD_LABEL } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { SECTION_PHOTO } from '../data/photos';
import { fmtPct, iqd, iqdBare, stamp, iqdParts } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { OFFICER, useSession, type Hold } from '../lib/session';

export type ContractsView = 'queue' | 'monitor';
export const CONTRACTS_VIEWS: ContractsView[] = ['queue', 'monitor'];

const CHECK_ICON: Record<Check, typeof Gauge> = { prepay: Gauge, amend: FilePlus2, acct: Landmark, dupinv: Copy };
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
const pct = (v: number) => fmtPct(v, 0);
const signedPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}%`;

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
  const held = Object.keys(holds).length;
  const [check, setCheck] = useState<Check | 'all'>('all');
  const maxValue = Math.max(...CHECK_SPLIT.map((c) => c.value));
  const tabs: { id: ContractsView; label: string; icon: typeof Gauge; lede: string }[] = [
    {
      id: 'queue',
      label: tr('Payment queue'),
      icon: ReceiptText,
      lede: tr('{n} payment requests carry an indicator and have not been released, worth {v}. {m} of them, worth {w}, are due for release within 7 days.', { n: PAY.flagged, v: iqd(PAY.flaggedValue), m: PAY.dueWeek.n, w: iqd(PAY.dueWeek.value) }),
    },
    { id: 'monitor', label: tr('Contract monitor'), icon: Activity, lede: tr('Payments, certified progress and variation orders for contracts in delivery, set against what imagery shows on site.') },
  ];
  const tab = tabs.find((t) => t.id === view) ?? tabs[0];
  return (
    <div className="view contracts">
      <PageHead photo={SECTION_PHOTO.contracts} icon={ReceiptText} crumb={[tr('Contracts'), tab.label]} title={tr('Contracts')} lede={tab.lede}>
        {/* which check raised it: on the queue each tile filters the list */}
        {tab.id === 'queue' ? (
            <div className="ct-checks" role="group" aria-label={tr('Filter by indicator')}>
              {CHECK_SPLIT.map((c, i) => {
                const ind = indicatorById(c.id);
                const I = CHECK_ICON[c.id];
                const on = check === c.id;
                return (
                  <button key={c.id} className={`panel tn-stage ct-check ${i === 0 ? 'is-key' : ''} ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setCheck(on ? 'all' : c.id)}>
                    <span className="tn-stage-top">
                      <span className="tn-stage-label">{ind.name}</span>
                      <span className="ct-check-ic">
                        <I size={15} strokeWidth={1.9} />
                      </span>
                      <span className="tn-stage-on">
                        <Tick size={12} strokeWidth={2.6} />
                        {tr('Filtering the list')}
                      </span>
                    </span>
                    <span className="tn-stage-figs">
                      <b className="num">{c.n}</b>
                      <span>
                        {tr('requests')} · {iqd(c.value)}
                      </span>
                    </span>
                    <span className="tn-stage-bar">
                      <i style={{ width: `${(c.value / maxValue) * 100}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>
        ) : (
          <>
            <Metric label={tr('Not released, with an indicator')} value={PAY.flagged} />
            <Metric label={tr('Due within 7 days')} value={PAY.dueWeek.n} />
            <Metric label={held ? tr('Held in this session') : tr('Withheld or recovered in 2026')} value={held ? held : <Money bn={PAY.recovered} />} />
          </>
        )}
      </PageHead>
      <nav className="an-tabs" aria-label={tr('Contract views')}>
        {tabs.map((t) => (
          <button key={t.id} aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => onView(t.id, t.id === 'monitor' && contractId ? { c: contractId } : undefined)}>
            <t.icon size={15} strokeWidth={1.9} />
            {t.label}
          </button>
        ))}
      </nav>
      {tab.id === 'queue' && <PaymentQueue check={check} setCheck={setCheck} peek={requestId} onPeek={(id) => onStay('queue', id ? { req: id } : undefined)} onMonitor={(id) => onView('monitor', { c: id })} />}
      {tab.id === 'monitor' && (
        <ContractMonitor sel={contractId ?? CONTRACTS[0].id} onSel={(id) => onStay('monitor', { c: id })} onOpenFile={onOpenFile} onOpenCase={onOpenCase} onQueue={() => onView('queue')} onRequest={(id) => onView('queue', { req: id })} />
      )}
    </div>
  );
}

/* ───────────────────────── Payment queue ───────────────────────── */

type Status = PayState | 'held' | 'all';
/** soonest release first; requests already with an officer follow */
const byRelease = (a: PayRow, b: PayRow) => (DUE_IN[a.id] ?? 99) - (DUE_IN[b.id] ?? 99);

function PaymentQueue({ check, setCheck, peek, onPeek, onMonitor }: { check: Check | 'all'; setCheck: (c: Check | 'all') => void; peek: string | null; onPeek: (id: string | null) => void; onMonitor: (contractId: string) => void }) {
  const { holds } = useSession();
  const [state, setState] = useState<Status>('all');
  const [sort, setSort] = useState<'release' | 'amount'>('release');
  const [q, setQ] = useState('');
  const setPeek = onPeek;
  const statusOf = (r: PayRow): Status => (holds[r.id] ? 'held' : r.state);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return PAY_ROWS.filter((r) => check === 'all' || r.check === check)
      .filter((r) => state === 'all' || statusOf(r) === state)
      .filter((r) => !needle || `${r.title} ${r.id} ${r.contractId} ${r.supplier} ${r.place} ${ministryById(r.ministry).name}`.toLowerCase().includes(needle))
      .sort(sort === 'release' ? byRelease : (a, b) => b.amount - a.amount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check, state, q, sort, holds]);
  const nHeld = PAY_ROWS.filter((r) => holds[r.id]).length;
  const filtered = check !== 'all' || state !== 'all' || q.trim() !== '';
  const clear = () => {
    setCheck('all');
    setState('all');
    setQ('');
  };

  return (
    <>
      <section className="panel tn-list">
        <header className="tn-tools">
          <h2>
            {tr('Payment requests')}
            <span className="sub">{tr('{a} sample requests of {b}', { a: PAY_ROWS.length, b: PAY.flagged })}</span>
          </h2>
          <span className="sp" />
          <label className="tn-search">
            <Search size={14} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search contract, contractor or place')} aria-label={tr('Search contract, contractor or place')} />
          </label>
        </header>
        <div className="tn-filters">
          <div className="tn-filter">
            <span>{tr('Status')}</span>
            <Seg
              label={tr('Status')}
              value={state}
              onChange={setState}
              options={[
                { v: 'all', label: tr('All') },
                { v: 'await', label: PAY_STATE.await },
                { v: 'review', label: PAY_STATE.review },
                {
                  v: 'held',
                  label: (
                    <>
                      {tr('Held')} <b className="seg-n num">{nHeld}</b>
                    </>
                  ),
                },
              ]}
            />
          </div>
          {check !== 'all' && (
            <button className="tn-applied" onClick={() => setCheck('all')} title={tr('Remove this filter')}>
              <span>{tr('Indicator')}</span>
              {indicatorById(check).name}
              <X size={13} strokeWidth={2.4} />
            </button>
          )}
          <span className="sp" />
          <AiTag kind="sql" label={tr('Screened before release')} />
        </div>

        <div className="tf-tablewrap">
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
                const isHeld = !!h;
                return (
                  <tr key={r.id} className={peek === r.id ? 'on' : ''} onClick={() => setPeek(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setPeek(r.id)}>
                    <td className="ct-req">
                      <span className="mono">{r.id}</span>
                      <span>{tr('Request {n}', { n: r.n })}</span>
                    </td>
                    <td className="wrap tn-name">
                      <span className="ct-contract">
                        <MinistryLogo id={r.ministry} size={28} />
                        <span>
                          <b>{r.title}</b>
                          <span>
                            <span className="mono">{r.contractId}</span> · {ministryById(r.ministry).short}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="ct-who">
                      {r.supplier}
                      <span>{r.place}</span>
                    </td>
                    <td className="r num">
                      <b>
                        <Money bn={r.amount} prefix={false} />
                      </b>
                    </td>
                    <td className="wrap tn-why">
                      <span className="tn-flags">
                        <span className="chip ind">{indicatorById(r.check).name}</span>
                      </span>
                      <span>{r.why}</span>
                    </td>
                    <td className="wrap tn-do">
                      {isHeld ? (
                        <b className="held">
                          <Hand size={12} strokeWidth={2.2} />
                          {tr('Held')}
                        </b>
                      ) : (
                        <b className={r.state === 'await' ? 'award' : 'signed'}>{PAY_STATE[r.state]}</b>
                      )}
                      <span>{h ? tr('{name} · {t}', { name: OFFICER.name, t: stamp(h.at) }) : r.due}</span>
                    </td>
                    <td className="tn-go">
                      <button
                        aria-label={`${tr('Preview')}: ${r.id}`}
                        title={tr('Preview')}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPeek(r.id);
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
        <footer className="tn-foot">
          <span>{filtered ? tr('{a} of {b} sample requests shown.', { a: rows.length, b: PAY_ROWS.length }) : tr('Soonest release first. Select a row to read the request and hold it. The quantity check is built out for the first request.')}</span>
        </footer>
      </section>

      {peek && PAY_ROWS.some((r) => r.id === peek) && <PaymentPreview r={PAY_ROWS.find((r) => r.id === peek)!} rows={rows} onStep={setPeek} onClose={() => setPeek(null)} onMonitor={onMonitor} />}
    </>
  );
}

/** One payment request, read beside the list: what was claimed, what the checks found, and whether to hold it. */
function PaymentPreview({ r, rows, onStep, onClose, onMonitor }: { r: PayRow; rows: PayRow[]; onStep: (id: string) => void; onClose: () => void; onMonitor: (contractId: string) => void }) {
  const { holds, hold, release } = useSession();
  const h: Hold | undefined = holds[r.id];
  const held = !!h;
  const [asking, setAsking] = useState(false); // the hold is being confirmed
  const [note, setNote] = useState('');
  const at = rows.findIndex((x) => x.id === r.id);
  const ind = indicatorById(r.check);
  const c = r.monitor ? contractById(r.monitor) : undefined;
  const facts = PAY_FACTS[r.id];
  const reason = HOLD_REASONS[r.check];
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
          <div className="pv-hold">
            <div className="pv-hold-h">
              <button className="btn ghost sm" onClick={() => setAsking(false)}>
                <ArrowLeft size={13} className="flip" /> {tr('Back')}
              </button>
              <b>{tr('Confirm the hold')}</b>
            </div>
            <dl>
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
            <button
              className="btn primary"
              onClick={() => {
                hold(r.id, { reason, note: note.trim(), at: demoNow() });
                setAsking(false);
              }}
            >
              <Hand size={14} /> {tr('Confirm the hold')}
            </button>
          </div>
        ) : (
          <>
            {held ? (
              <button className="btn" onClick={() => release(r.id)} title={tr('Lift the hold. The release is recorded.')}>
                {tr('Release the hold')}
              </button>
            ) : (
              <button className="btn primary" onClick={() => setAsking(true)} disabled={r.state === 'review'}>
                <Hand size={14} />
                {r.state === 'review' ? PAY_STATE.review : tr('Hold this payment')}
              </button>
            )}
            {c && (
              <button className="btn" onClick={() => onMonitor(c.id)}>
                {tr('Open contract')}
              </button>
            )}
          </>
        )
      }
    >
      <div className="pv" key={r.id}>
        <div className="pv-who">
          <MinistryLogo id={r.ministry} size={34} />
          <span>
            <b>{ministryById(r.ministry).name}</b>
            <span>
              {r.place} · <span className="mono">{r.contractId}</span>
            </span>
          </span>
        </div>
        <h3 className="display">{r.title}</h3>

        <dl className="pv-figs ct-figs">
          <div>
            <dt>{tr('Request')}</dt>
            <dd className="mono">{r.id}</dd>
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
        {h && (
          <dl className="pv-record" aria-label={tr('Hold record')}>
            <div>
              <dt>{tr('Hold placed by')}</dt>
              <dd>
                {OFFICER.name}, {OFFICER.role.toLowerCase()} · <span className="num">{stamp(h.at)}</span>
              </dd>
            </div>
            <div>
              <dt>{tr('Reason')}</dt>
              <dd>{h.reason}</dd>
            </div>
            {h.note && (
              <div>
                <dt>{tr('Note')}</dt>
                <dd>{h.note}</dd>
              </div>
            )}
          </dl>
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
                    return (
                      <tr key={l.item}>
                        <td>
                          {l.item}
                          <span>{l.unit}</span>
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

        {c && (
          <section className="pv-sec">
            <h4>{tr('Contract to date')}</h4>
            <dl className="pv-figs ct-figs four">
              <div>
                <dt>{tr('Value')}</dt>
                <dd>
                  <Money bn={c.current} />
                </dd>
              </div>
              <div>
                <dt>{tr('Paid')}</dt>
                <dd>{pct(c.paid / c.current)}</dd>
              </div>
              <div>
                <dt>{tr('Certified')}</dt>
                <dd>{pct(c.certified)}</dd>
              </div>
              <div>
                <dt>{tr('In imagery')}</dt>
                <dd>{c.observed === null ? <span className="na">{tr('Not visible')}</span> : pct(c.observed)}</dd>
              </div>
            </dl>
            <p className="pv-after">{tr('Paid {a} before this request and {b} with it.', { a: pct(c.paid / c.current), b: pct((c.paid + r.amount) / c.current) })}</p>
          </section>
        )}

        <p className="lead-note">
          <Info size={13} />
          <span>
            <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
          </span>
        </p>
      </div>
    </Drawer>
  );
}

/* ───────────────────────── Contract monitor ───────────────────────── */

/* money in gold, progress in neutral: the gap between the gold line and the grey ones is the finding */
const C = { paid: 'var(--gold-hi)', certified: 'var(--text-2)', observed: 'var(--n-1)', value: 'var(--gold-hi)' };

function ContractMonitor({
  sel, onSel, onOpenFile, onOpenCase, onQueue, onRequest,
}: { sel: string; onSel: (id: string) => void; onOpenFile: (tid: string) => void; onOpenCase: (caseId?: string | null) => void; onQueue: () => void; onRequest: (id: string) => void }) {
  const c = contractById(sel) ?? CONTRACTS[0];
  return (
    <div className="cd-body ct-body">
      <aside className="panel cd-queue">
        <header className="ph">
          <h2>
            {tr('Contracts in delivery')}
            <span className="sub">{tr('{a} sample contracts of {b}', { a: CONTRACTS.length, b: PAY.contracts })}</span>
          </h2>
        </header>
        <ul>
          {CONTRACTS.map((k) => (
            <li key={k.id}>
              <button className={k.id === c.id ? 'on' : ''} onClick={() => onSel(k.id)} aria-pressed={k.id === c.id}>
                <MinistryLogo id={k.ministry} size={30} />
                <span className="cq-main">
                  <b>{k.title}</b>
                  <span>
                    <span className="mono">{k.id}</span>
                  </span>
                  <span className="ct-gap">
                    {tr('Paid {a} · certified {b}', { a: pct(k.paid / k.current), b: pct(k.certified) })}
                  </span>
                </span>
                <span className="cq-due">
                  <Score value={k.score} size={15} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="cd-file" key={c.id}>
        <ContractFile c={c} onOpenFile={onOpenFile} onOpenCase={onOpenCase} onQueue={onQueue} onRequest={onRequest} />
      </div>
    </div>
  );
}

function ContractFile({
  c, onOpenFile, onOpenCase, onQueue, onRequest,
}: { c: Contract; onOpenFile: (tid: string) => void; onOpenCase: (caseId?: string | null) => void; onQueue: () => void; onRequest: (id: string) => void }) {
  const { holds } = useSession();
  const xs = c.points.map((_, i) => i);
  const last = xs.length - 1;
  const ticks = xs.length > 4 ? [0, Math.round(last / 2), last] : xs;
  const growth = c.current / c.original - 1;
  const lines: Line[] = [
    { key: 'paid', label: tr('Paid'), color: C.paid, values: c.paidSeries },
    { key: 'certified', label: tr('Certified'), color: C.certified, values: c.certifiedSeries },
    ...(c.observedSeries ? [{ key: 'observed', label: tr('In imagery'), color: C.observed, values: c.observedSeries, dashed: true }] : []),
  ];
  // each variation order is named where the value steps up
  let running = c.original;
  const vos = c.vos.map((v) => {
    running += v.amount;
    return { ...v, total: running, x: c.points.indexOf(v.at) };
  });
  const payState = (s: 'paid' | 'await' | 'review') => (s === 'paid' ? tr('Paid') : PAY_STATE[s]);

  return (
    <>
      <section className="panel raised ct-head">
        <div className="ct-head-main">
          <div className="cd-id">
            <span className="mono">{c.id}</span>
            <i />
            <span>{tr('In delivery')}</span>
            <i />
            <span>{c.period}</span>
          </div>
          <h2 className="display">{c.title}</h2>
          <div className="cd-meta">
            <MinistryLogo id={c.ministry} size={28} />
            <span>
              {ministryById(c.ministry).name} · {c.supplier}
            </span>
          </div>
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
              {tr('Case')} <span className="mono">{c.caseId}</span> <ArrowUpRight size={13} className="flip" />
            </button>
          )}
        </div>
      </section>

      <div className="ct-facts">
        <div className="panel an-tile">
          <span className="an-tile-label">{tr('Value at signature')}</span>
          <b className="an-tile-val">
            <Money bn={c.original} />
          </b>
          <span className="an-tile-note">{tr('{p} against the ministry estimate', { p: signedPct(c.original / c.estimate - 1) })}</span>
        </div>
        <div className={`panel an-tile ${growth > 0.15 ? 'is-key' : ''}`}>
          <span className="an-tile-label">{tr('Current value')}</span>
          <b className="an-tile-val">
            <Money bn={c.current} />
          </b>
          <span className="an-tile-note">{c.vos.length ? tr('{p} through {n} variation orders', { p: signedPct(growth), n: c.vos.length }) : tr('No variation order')}</span>
        </div>
        <div className="panel an-tile">
          <span className="an-tile-label">{tr('Paid to date')}</span>
          <b className="an-tile-val">{pct(c.paid / c.current)}</b>
          <span className="an-tile-note">{iqd(c.paid)}</span>
        </div>
        <div className="panel an-tile">
          <span className="an-tile-label">{tr('Certified progress')}</span>
          <b className="an-tile-val">{pct(c.certified)}</b>
          <span className="an-tile-note">{tr('{p} of the contract period has passed', { p: pct(c.elapsed) })}</span>
        </div>
        <div className={`panel an-tile ${c.observed !== null && c.certified - c.observed > 0.15 ? 'is-key' : ''}`}>
          <span className="an-tile-label">{tr('Seen in imagery')}</span>
          <b className="an-tile-val">{c.observed === null ? '—' : pct(c.observed)}</b>
          <span className="an-tile-note">{c.observed === null ? tr('These works cannot be seen from above') : tr('{n} points below certified progress', { n: Math.round((c.certified - c.observed) * 100) })}</span>
        </div>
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
              height={250}
              label={tr('Paid, certified and observed progress over time')}
            />
          </div>
        </Panel>
        <Panel title={L('Contract value', 'قيمة العقد')} sub={tr('IQD bn, with each variation order')}>
          <div className="ct-chart">
            <Legend items={[{ label: L('Contract value', 'قيمة العقد'), color: C.value }, { label: tr('Ministry estimate'), color: 'var(--text-2)', dashed: true }]} />
            <LineChart
              xs={xs}
              lines={[{ key: 'value', label: L('Contract value', 'قيمة العقد'), color: C.value, values: c.valueSeries, step: true }]}
              yMin={c.axis[0]}
              yMax={c.axis[1]}
              yFmt={(v) => String(parseFloat(v.toFixed(1)))}
              xFmt={(i) => c.points[i]}
              xTicks={ticks}
              xTickFmt={(i) => c.points[i]}
              hline={{ y: c.estimate, label: tr('Ministry estimate'), start: true }}
              notes={vos.filter((v) => v.x >= 0).map((v) => ({ x: v.x, y: v.total, label: tr('VO {n}', { n: v.n }) }))}
              endLabels
              height={250}
              label={tr('Contract value over time with variation orders')}
            />
          </div>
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
                  <tr key={v.n}>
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
          ) : (
            <Empty icon={FilePlus2} title={tr('No variation order')} text={tr('The contract value is unchanged since signature.')} />
          )}
          {c.vos.length > 0 && <p className="ct-vo-rule">{tr('The indicator is raised when variation orders add {p} or more to the value at signature. This contract stands at {q}.', { p: '20%', q: '\u2066' + signedPct(growth) + '\u2069' })}</p>}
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
                  <span className="mono">{id}</span>
                  <span>{p.at}</span>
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
            <div>
              <span>
                {tr('Advance recovered')}
                <b className="num">{c.advance.paid ? `${iqdBare(c.advance.recovered)} / ${iqdBare(c.advance.paid)}` : '—'}</b>
              </span>
              <i>
                <i style={{ width: `${c.advance.paid ? (c.advance.recovered / c.advance.paid) * 100 : 0}%` }} />
              </i>
            </div>
            <div>
              <span>
                {tr('Retention held')}
                <b className="num">{c.retention ? iqdBare(c.retention) : '—'}</b>
              </span>
              <i>
                <i style={{ width: `${Math.min(100, (c.retention / (c.current * 0.05)) * 100)}%` }} />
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
