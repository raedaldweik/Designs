import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { ArrowUpRight, Building2, ChevronDown, ChevronUp, CircleCheck, Clock3, Flag, Info, Search, TriangleAlert, Waypoints } from 'lucide-react';
import { ScoreRing } from '../components/charts/Charts';
import { Drawer } from '../components/Drawer';
import { AiTag, Empty, Money, Panel, Score, Seg, useTip } from '../components/ui';
import { caseByTender } from '../data/cases';
import { contractById, PAY_ROWS, PAY_STATE } from '../data/contracts';
import { indicatorById, METHOD_LABEL } from '../data/indicators';
import { LINK_LABEL, LINKS, NODES, RINGS, ringTally } from '../data/network';
import { recordFor } from '../data/records';
import { decidedBids, matches, openBids, SCREEN_EVIDENCE, SCREENING_LABEL, SUPPLIERS, tendersOf, type Screening, type SupplierRow, type TenderOutcome } from '../data/suppliers';
import { fmtPct, iqd, iqdBare, SEV_LABEL, sevOf } from '../lib/format';
import { tr } from '../lib/i18n';
import { useSession } from '../lib/session';

type Filter = 'all' | 'group' | 'screening';
const SCREEN_ICON: Record<Screening, typeof CircleCheck> = { clear: CircleCheck, debar: TriangleAlert, review: Clock3 };
const SCREEN_CLASS: Record<Screening, string> = { clear: 'ok', debar: 'sev critical', review: 'warn' };
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
const OUTCOME: Record<TenderOutcome, string> = {
  won: tr('Won'), rec: tr('Recommended, not signed'), eval: tr('In evaluation'), notrec: tr('Not recommended'), lost: tr('Lost'),
};
/** What a supplier's score rests on, for its tooltip in the register and the preview. */
function scoreTip(s: SupplierRow) {
  const ring = RINGS.find((r) => r.id === s.ring);
  return (
    <>
      <b>
        {tr('Score')} {s.score} · {SEV_LABEL[sevOf(s.score)]}
      </b>
      <div className="tip-row">
        <span>{tr('Indicators raised')}</span>
        <span>{s.flags.length}</span>
      </div>
      <div className="tip-row">
        <span>{tr('Connected group')}</span>
        <span>{ring ? ring.name : tr('None found')}</span>
      </div>
      <div className="tip-row">
        <span>{tr('Screening')}</span>
        <span>{SCREENING_LABEL[s.screening]}</span>
      </div>
      <div className="tip-hint">{tr('For review only.')}</div>
    </>
  );
}
/** Bids that have a result. A supplier whose only bid is still open has no win rate yet. */
const winRate = (s: SupplierRow) => (decidedBids(s) ? fmtPct(s.wins / decidedBids(s)) : '—');
/** What every win rate in the register is taken over, for the column's readout. */
const WIN_BASE = tr('Awards as a share of bids with a result. Bids on tenders still in evaluation or awaiting signature are left out.');
/** One supplier's win rate with its base: the awards, the bids with a result, and the open bids left out. */
function winTip(s: SupplierRow) {
  const open = openBids(s);
  return (
    <>
      <b>
        {tr('Win rate')} · {winRate(s)}
      </b>
      <TipRow label={tr('Awards')} value={s.wins} />
      <TipRow label={tr('Bids with a result')} value={decidedBids(s)} />
      {open.length > 0 && <TipRow label={tr('Left out, no signed award yet')} value={<bdi className="mono">{open.map((t) => t.ref).join(' · ')}</bdi>} />}
    </>
  );
}
type Routes = {
  onOpenGroup: (ringId: string, supplierId?: string) => void;
  onOpenFile: (tid?: string) => void;
  onOpenCase: (caseId?: string) => void;
  onOpenContract?: (contractId: string) => void;
  onOpenRequest?: (requestId: string) => void;
};

/** Every supplier with a score, so an officer can start from the firm as well as from the tender. */
export function SupplierRegister({
  onOpenGroup, onOpenFile, onOpenCase, onOpenContract, onOpenRequest, supplier, onSupplier,
}: Routes & {
  /** the supplier open in the preview drawer, as the address gives it (#networks/register?s=<id>) */
  supplier?: string | null;
  onSupplier?: (id: string | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [own, setOwn] = useState<string | null>(null);
  const tip = useTip();
  // the supplier open in the preview drawer: the address holds it where the page is given one
  const asked = supplier === undefined ? own : supplier;
  const peek = asked && SUPPLIERS.some((x) => x.id === asked) ? asked : null;
  const setPeek = (id: string | null) => (onSupplier ? onSupplier(id) : setOwn(id));
  const [q, setQ] = useState('');
  const ctip = useChartTip();
  // the search reads the name in both languages, the people on the record, the city, the group and the tender references
  const rows = useMemo(
    () => SUPPLIERS.filter((s) => (filter === 'group' ? !!s.ring : filter === 'screening' ? s.screening !== 'clear' : true)).filter((s) => matches(s, q)),
    [filter, q],
  );
  // a supplier opened from its address (#networks/register?s=<id>) or stepped to in the preview is brought into view
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (peek) scroller.current?.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' });
  }, [peek]);
  return (
    <Panel
      className="sr-panel"
      title={tr('Sample suppliers')}
      sub={tr('{n} suppliers, highest risk score first · bids and awards in 2025 and 2026', { n: SUPPLIERS.length })}
      right={
        <>
          <label className="tn-search sr-search">
            <Search size={14} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Supplier, person, city, group or tender')} aria-label={tr('Search by supplier, person, city, group or tender')} />
          </label>
          <Seg
            label={tr('Filter suppliers')}
            value={filter}
            onChange={setFilter}
            options={[
              { v: 'all', label: tr('All') },
              { v: 'group', label: tr('In a connected group') },
              { v: 'screening', label: tr('Screening match') },
            ]}
          />
          <AiTag kind="graph" />
        </>
      }
    >
      <div className="sr-scroll fit-scroll scroll-cue" ref={scroller} tabIndex={0} role="region" aria-label={tr('Sample suppliers')}>
      <table className="sr-table">
        <thead>
          <tr>
            <th>{tr('Score')}</th>
            <th>{tr('Supplier')}</th>
            <th>{tr('Connected group')}</th>
            <th className="r">{tr('Bids')}</th>
            <th className="r">{tr('Awards')}</th>
            <th className="r">
              {/* every win rate is taken over the same base, and the header says which */}
              <span
                className="sr-th-tip"
                {...markProps<HTMLSpanElement>(
                  ctip,
                  () => (
                    <>
                      <b>{tr('Win rate')}</b>
                      <div className="sr-tip-note">{WIN_BASE}</div>
                    </>
                  ),
                  { role: 'group', label: `${tr('Win rate')}: ${WIN_BASE}` },
                )}
              >
                {tr('Win rate')}
                <Info size={12} aria-hidden />
              </span>
            </th>
            <th className="r">{tr('Awarded value')}</th>
            <th>{tr('Indicators')}</th>
            <th>{tr('Screening')}</th>
            <th>
                  <span className="vh">{tr('Open')}</span>
                </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const ring = RINGS.find((r) => r.id === s.ring);
            const I = SCREEN_ICON[s.screening];
            return (
              <tr key={s.id} className={`link ${peek === s.id ? 'on' : ''}`} onClick={() => setPeek(s.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setPeek(s.id)}>
                <td onMouseMove={(e) => tip.show(e, scoreTip(s))} onMouseLeave={tip.hide}>
                  <Score value={s.score} size={18} />
                </td>
                <td className="sr-name">
                  <b>{s.name}</b>
                  <span>{tr('Registered {y} · {c}', { y: s.reg, c: s.city })}</span>
                </td>
                <td>{ring ? <span className="chip warn">{ring.name}</span> : <span className="muted">{tr('None found')}</span>}</td>
                <td className="r num">{s.bids}</td>
                <td className="r num">
                  {s.wins}
                  {s.pending && <small className="sr-pend">{s.pending.kind === 'recommended' ? tr('1 recommended') : tr('1 in evaluation')}</small>}
                </td>
                <td className="r num" onMouseMove={(e) => tip.show(e, winTip(s))} onMouseLeave={tip.hide}>
                  {winRate(s)}
                </td>
                <td className="r num">
                  {s.value ? <Money bn={s.value} prefix={false} /> : '—'}
                  {s.pending && (
                    <small className="sr-pend">
                      {s.pending.kind === 'recommended' ? tr('{v} recommended', { v: iqdBare(s.pending.value) }) : tr('{v} lowest bid', { v: iqdBare(s.pending.value) })}
                    </small>
                  )}
                </td>
                <td>
                  <span className="sr-flags">
                    {s.flags.length ? (
                      <>
                        {/* the first indicator by name, the rest counted: one line a row, the drawer lists them all */}
                        <span className="chip ind">{indicatorById(s.flags[0]).name}</span>
                        {s.flags.length > 1 && (
                          <span className="chip sr-more" title={s.flags.slice(1).map((f) => indicatorById(f).name).join(' · ')}>
                            +{s.flags.length - 1}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="muted">{tr('None')}</span>
                    )}
                  </span>
                </td>
                <td>
                  <span className={`chip ${SCREEN_CLASS[s.screening]}`}>
                    <I size={11} strokeWidth={2.4} />
                    {SCREENING_LABEL[s.screening]}
                  </span>
                </td>
                <td className="sr-go">
                  {ring && (
                    <button
                      aria-label={`${tr('Open in the network')}: ${s.name}`}
                      title={tr('Open in the network')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenGroup(ring.id, s.id);
                      }}
                    >
                      <Waypoints size={15} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {rows.length === 0 && (
        <Empty
          icon={Search}
          title={tr('No supplier matches')}
          text={tr('Nothing in the sample fits this search and filter.')}
          action={tr('Clear filters')}
          onAction={() => {
            setQ('');
            setFilter('all');
          }}
        />
      )}
      <p className="an-fine">
        <Info size={13} />
        {tr('The supplier score combines indicators raised on the supplier\'s tenders, membership of a connected group and screening against debarment, sanctions and politically exposed persons lists. For review only.')}
      </p>
      {tip.el}
      {ctip.el}
      {peek && (
        <SupplierPreview
          s={SUPPLIERS.find((x) => x.id === peek)!}
          rows={rows}
          onStep={setPeek}
          onClose={() => setPeek(null)}
          onOpenGroup={onOpenGroup}
          onOpenFile={onOpenFile}
          onOpenCase={onOpenCase}
          onOpenContract={onOpenContract}
          onOpenRequest={onOpenRequest}
        />
      )}
    </Panel>
  );
}

/** One supplier, read beside the register: its figures, its tenders, what its screening rests on, its group and its links. */
function SupplierPreview({
  s, rows, onStep, onClose, onOpenGroup, onOpenFile, onOpenCase, onOpenContract, onOpenRequest,
}: { s: SupplierRow; rows: SupplierRow[]; onStep: (id: string) => void; onClose: () => void } & Routes) {
  const { requested, request } = useSession();
  const at = rows.findIndex((r) => r.id === s.id);
  const ring = RINGS.find((r) => r.id === s.ring);
  const I = SCREEN_ICON[s.screening];
  const tenders = tendersOf(s);
  const beyond = s.bids - tenders.length; // bids on record that the sample does not hold
  const open = openBids(s); // bids on tenders with no signed award yet, left out of the win rate
  const screen = SCREEN_EVIDENCE[s.id];
  const screenCase = screen ? caseByTender(screen.tender) : undefined;
  const asked = screen ? requested.includes(screen.tender) : false;
  // the file to open from the foot where the supplier is in no group
  const own = tenders.find((t) => t.tid);
  // ownership and shared details on record for this supplier, where it appears in the graph
  const tip = useTip();
  const ties = NODES.some((n) => n.id === s.id) ? LINKS.filter((l) => (l.s === s.id || l.t === s.id) && l.kind !== 'won' && l.kind !== 'rec' && l.kind !== 'bid') : [];
  // what the sample holds on the supplier's contracts, its payment requests, and the cases opened on its tenders
  const pays = PAY_ROWS.filter((p) => s.pay?.includes(p.id));
  const cases = [...new Set([...tenders.map((t) => t.tid), screen?.tender].filter((t): t is string => !!t))]
    .map((t) => caseByTender(t))
    .filter((c): c is NonNullable<typeof c> => !!c);
  return (
    <Drawer
      label={tr('Supplier preview')}
      icon={
        <span className="spark-badge">
          <Building2 size={15} />
        </span>
      }
      title={tr('Supplier preview')}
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
        <>
          {/* the action a screening result calls for comes first; then the way on to the group or the tender */}
          {screen &&
            (screenCase ? (
              <button className="btn primary" onClick={() => onOpenCase(screenCase.id)}>
                {tr('Open case {id}', { id: screenCase.id })} <ArrowUpRight size={14} className="flip" />
              </button>
            ) : (
              <button className="btn primary" disabled={asked} onClick={() => request(screen.tender)}>
                {asked ? tr('Case requested') : tr('Open a case')}
              </button>
            ))}
          {ring ? (
            <button className={`btn ${screen ? '' : 'primary'}`} onClick={() => onOpenGroup(ring.id, s.id)}>
              {tr('Open in the network')} <ArrowUpRight size={14} className="flip" />
            </button>
          ) : own ? (
            <button className={`btn ${screen ? '' : 'primary'}`} onClick={() => onOpenFile(own.tid)}>
              {tr('Open tender file {t}', { t: own.ref })} <ArrowUpRight size={14} className="flip" />
            </button>
          ) : (
            <span className="pv-nofoot">{tr('No connected group found for this supplier.')}</span>
          )}
        </>
      }
    >
      <div className="pv" key={s.id}>
        <div className="pv-who">
          <span className="pv-ico">
            <Building2 size={17} />
          </span>
          <span>
            <b>{tr('Supplier')}</b>
            <span>{tr('Registered {y} · {c}', { y: s.reg, c: s.city })}</span>
          </span>
        </div>
        <h3 className="display">{s.name}</h3>

        <div className="pv-score">
          <span
            className="pv-ring"
            tabIndex={0}
            aria-label={`${tr('Score')} ${s.score}`}
            onMouseMove={(e) => tip.show(e, scoreTip(s))}
            onMouseLeave={tip.hide}
            onFocus={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              tip.show({ clientX: r.left + r.width / 2, clientY: r.top }, scoreTip(s));
            }}
            onBlur={tip.hide}
          >
            <ScoreRing score={s.score} size={78} />
          </span>
          {tip.el}
          <div>
            <span className="pv-chips">
              <span className={`chip ${SCREEN_CLASS[s.screening]}`}>
                <I size={11} strokeWidth={2.4} />
                {tr('Screening')}: {SCREENING_LABEL[s.screening]}
              </span>
            </span>
            <span className="pv-chips">{ring ? <span className="chip warn">{ring.name}</span> : <span className="chip">{tr('No connected group')}</span>}</span>
          </div>
        </div>

        <dl className="pv-figs">
          <div>
            <dt>{tr('Bids')}</dt>
            <dd className="num">{s.bids}</dd>
          </div>
          <div>
            <dt>{tr('Awards')}</dt>
            <dd className="num">{s.wins}</dd>
          </div>
          <div>
            <dt>{tr('Win rate')}</dt>
            <dd className="num">{winRate(s)}</dd>
          </div>
          <div>
            <dt>{tr('Awarded value')}</dt>
            <dd className="num">{s.value ? <Money bn={s.value} /> : '—'}</dd>
          </div>
        </dl>
        {/* the base of the win rate, the same for every supplier */}
        <p className="pv-base">
          {decidedBids(s) === 0
            ? tr('No bid has a result yet.')
            : decidedBids(s) === 1
              ? tr('Win rate on the 1 bid with a result.')
              : tr('Win rate on the {n} bids with a result.', { n: decidedBids(s) })}
          {open.length > 0 && (
            <>
              {' '}
              {open.length === 1
                ? tr('The bid on {t} is left out until its award is signed.', { t: open[0].ref })
                : tr('The bids on {t} are left out until their awards are signed.', { t: open.map((t) => t.ref).join(', ') })}
            </>
          )}
        </p>
        {s.pending && (
          <p className="pv-pending">
            <Clock3 size={13} />
            <span>
              {s.pending.kind === 'recommended'
                ? tr('Recommended for {t} at {v}. The contract is not signed, so it is not counted as an award.', { t: s.pending.ref, v: iqd(s.pending.value) })
                : tr('Lowest bidder on {t} at {v}. The bids are in evaluation, so it is not counted as an award.', { t: s.pending.ref, v: iqd(s.pending.value) })}
            </span>
          </p>
        )}

        {screen && (
          <section className="pv-sec">
            <h4>
              {tr('Screening evidence')} <AiTag kind="ml" />
            </h4>
            <dl className="pv-screen">
              <div>
                <dt>{tr('List')}</dt>
                <dd>{screen.list}</dd>
              </div>
              <div>
                <dt>{tr('Matched entry')}</dt>
                <dd>
                  <b>{screen.entity}</b>
                  <span>{screen.listed}</span>
                </dd>
              </div>
              <div>
                <dt>{tr('Basis of the match')}</dt>
                <dd>
                  <ul>
                    {screen.basis.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div>
                <dt>{tr('Screened')}</dt>
                <dd>{screen.screened}</dd>
              </div>
              <div>
                <dt>{tr('Tender')}</dt>
                <dd>
                  <button className="pv-file mono en" onClick={() => onOpenFile(screen.tender)} title={tr('Open tender file')}>
                    {screen.tender} <ArrowUpRight size={12} className="flip" />
                  </button>
                  <span>{screen.tenderWhat}</span>
                </dd>
              </div>
            </dl>
            {asked && !screenCase && (
              <p className="pv-screen-done" role="status">
                <CircleCheck size={13} /> {tr('A case was requested on {t}. It joins the duty officer\'s queue.', { t: screen.tender })}
              </p>
            )}
            <p className="pv-screen-note">{tr('For review only. A match is a lead to verify with the companies registrar. It is not a finding against the supplier.')}</p>
          </section>
        )}

        <section className="pv-sec">
          <h4>
            {tr('Tenders and awards')}
            {beyond > 0 && <span className="pv-h-note">{tr('{a} of {b} bids are in the sample', { a: tenders.length, b: s.bids })}</span>}
          </h4>
          <ul className="pv-tenders">
            {tenders.map((t) => (
              <li key={t.ref}>
                <span>
                  <b className="mono">{t.ref}</b>
                  <span>{t.what}</span>
                </span>
                <span className={`nw-state ${t.outcome}`}>{OUTCOME[t.outcome]}</span>
                {t.tid ? (
                  <button className="nw-file" onClick={() => onOpenFile(t.tid)} aria-label={`${tr('Open tender file')} ${t.ref}`} title={tr('Open tender file')}>
                    <ArrowUpRight size={14} className="flip" />
                  </button>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ul>
        </section>

        {pays.length > 0 && (
          <section className="pv-sec">
            <h4>{tr('Contracts and payment requests')}</h4>
            <ul className="pv-tenders">
              {pays.map((p) => {
                const c = contractById(p.contractId);
                return (
                  <Fragment key={p.id}>
                    <li>
                      <span>
                        <b className="mono">{p.contractId}</b>
                        <span>{p.title}</span>
                      </span>
                      <span className="nw-state">{c ? tr('Contract') : tr('No monitor in the sample')}</span>
                      {c && onOpenContract ? (
                        <button className="nw-file" onClick={() => onOpenContract(c.id)} aria-label={`${tr('Open contract')} ${c.id}`} title={tr('Open contract')}>
                          <ArrowUpRight size={14} className="flip" />
                        </button>
                      ) : (
                        <span />
                      )}
                    </li>
                    <li>
                      <span>
                        <b className="mono">{p.id}</b>
                        <span>
                          {tr('Request {n}', { n: p.n })} · {iqd(p.amount)} · {indicatorById(p.check).name}
                        </span>
                      </span>
                      <span className={`nw-state ${p.state === 'await' ? 'rec' : 'eval'}`}>{PAY_STATE[p.state]}</span>
                      {onOpenRequest ? (
                        <button className="nw-file" onClick={() => onOpenRequest(p.id)} aria-label={`${tr('Open the payment request')} ${p.id}`} title={tr('Open the payment request')}>
                          <ArrowUpRight size={14} className="flip" />
                        </button>
                      ) : (
                        <span />
                      )}
                    </li>
                  </Fragment>
                );
              })}
            </ul>
          </section>
        )}

        {cases.length > 0 && (
          <section className="pv-sec">
            <h4>{tr('Cases')}</h4>
            <ul className="pv-tenders">
              {cases.map((c) => (
                <li key={c.id}>
                  <span>
                    <b className="mono">{c.id}</b>
                    <span>{c.title}</span>
                  </span>
                  <span className="nw-state">{c.stage}</span>
                  <button className="nw-file" onClick={() => onOpenCase(c.id)} aria-label={`${tr('Open case {id}', { id: c.id })}`} title={tr('Open case {id}', { id: c.id })}>
                    <ArrowUpRight size={14} className="flip" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {ring && (
          <section className="pv-sec">
            <h4>{tr('Connected group')}</h4>
            <div className="pv-group">
              <span>
                <b>{ring.name}</b>
                <span>
                  {ring.pattern} · {ring.firms === 1 ? tr('1 firm') : tr('{a} firms', { a: ring.firms })} · {ringTally(ring)}
                </span>
              </span>
              <Score value={ring.score} size={20} />
            </div>
          </section>
        )}

        {ties.length > 0 && (
          <section className="pv-sec">
            <h4>
              {tr('Links on record')} <AiTag kind="graph" />
            </h4>
            <ul className="pv-ties">
              {ties.map((l) => {
                const other = NODES.find((n) => n.id === (l.s === s.id ? l.t : l.s))!;
                const rec = recordFor(l);
                return (
                  <li key={`${l.s}-${l.t}-${l.kind}`}>
                    <span>
                      <b>
                        {LINK_LABEL[l.kind]} · <bdi>{other.label}</bdi>
                      </b>
                      <span>
                        {rec.source} · <bdi className="mono">{rec.ref}</bdi>
                      </span>
                    </span>
                    {rec.conf && <em className="num">{fmtPct(rec.conf)}</em>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="pv-sec">
          <h4>{tr('Indicators raised')}</h4>
          {s.flags.length ? (
            <ul className="pv-flags">
              {s.flags.map((f) => {
                const ind = indicatorById(f);
                return (
                  <li key={f}>
                    <Flag size={12} strokeWidth={2.2} />
                    <span>
                      <b>{ind.name}</b>
                      <span>{ind.what}</span>
                    </span>
                    <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{tr('None')}</p>
          )}
        </section>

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
