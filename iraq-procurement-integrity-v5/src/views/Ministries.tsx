import { Fragment, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronRight, Info, Printer, Undo2 } from 'lucide-react';
import { MixBar, ScoreRing, Spark, StackedColumns } from '../components/charts/Charts';
import { ChartKey } from '../components/charts/LineChart';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Rich, Score, Seg } from '../components/ui';
import {
  actionsDecided, BRIEF_DECISIONS, briefAsOf, briefParas, COVERAGE_FLOOR, coverageById, decisionStatus, INDEX_WEIGHTS, isPartial, pendingAwards, RANKED_COUNT, riskRank, weekMoves,
} from '../data/analytics';
import { FAMILIES, FLAGGED_BY_MONTH, METHODS, MINISTRIES, ministryById, MONTH_TO_DATE, MONTHS, PEERS, peerOf, TOTALS, TREND_LABELS, type Ministry } from '../data/ministries';
import { TENDERS } from '../data/tenders';
import { daysShort, fmtInt, fmtPct, iqd, sevOf } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';
import type { Head } from './Analytics';

/**
 * Categories are drawn in one accent and three stepped greys, so no series borrows a severity colour.
 * Open tender, and the largest indicator family, take the accent.
 */
const STEPS = ['var(--gold)', 'var(--cat-2)', 'var(--cat-3)', 'var(--cat-4)'];
/** A rising index is worse and a falling one better: one pair, used for every change on the page. */
const WORSE = 'var(--worse, var(--high-hi))';
const BETTER = 'var(--better, var(--low-hi))';
const SEV_COLOR = { critical: 'var(--sev-critical)', high: 'var(--sev-high)', medium: 'var(--sev-medium)', low: 'var(--sev-low)' } as const;
const share = fmtPct(TOTALS.flaggedValue / TOTALS.value, 1);
const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}`;
const change = (m: Ministry) => m.trend[11] - m.trend[0];
const INDEX_RULE = INDEX_WEIGHTS.map((w) => `${w.k} ${w.w}%`).join(' · ');
/** a share against the national figure, both to one decimal, so the two sides and their difference agree */
const pct1 = (v: number) => `${v.toFixed(1)}%`;

type SortKey = 'risk' | 'value' | 'flaggedValue' | 'singleBid' | 'avgBidders' | 'change' | 'coverage';
const SORT: Record<SortKey, (m: Ministry) => number> = {
  risk: (m) => m.risk,
  value: (m) => m.value,
  flaggedValue: (m) => m.flaggedValue,
  singleBid: (m) => m.singleBid,
  avgBidders: (m) => m.avgBidders,
  change,
  coverage: (m) => coverageById(m.id),
};
type Side = 'ministry' | 'brief' | 'decisions';

const rankText = (id: string, peer: boolean) => {
  const r = riskRank(id, peer);
  if (!r) return tr('Not ranked · partial data');
  return peer ? tr('{a} of {b} ranked in {g}', { a: r.rank, b: r.of, g: peerOf(id).label.toLowerCase() }) : tr('{a} of {b} ranked', { a: r.rank, b: r.of });
};

/** How a ministry buys, as one bar: the share by open tender is written out, the rest is read from the steps. */
function Mix({ m, onSelect }: { m: Ministry; onSelect: () => void }) {
  return (
    <span className="sc-mix">
      <b className="num">{m.mix[0]}%</b>
      <MixBar parts={m.mix} colors={STEPS} labels={METHODS} title={`${m.short} · ${tr('Method mix')}`} onSelect={onSelect} />
    </span>
  );
}

export function Ministries({
  head, ministry, onMinistry, onOpenFile, onOpenBrief, onOpenCase, onOpenData, onOpenTenders,
}: {
  head: Head;
  ministry: string | null;
  onMinistry?: (id: string | null) => void;
  onOpenFile: (tid: string) => void;
  onOpenBrief: () => void;
  onOpenCase: (caseId?: string | null, view?: string | null) => void;
  onOpenData: () => void;
  onOpenTenders: (scope?: Record<string, string>) => void;
}) {
  const [sort, setSort] = useState<{ k: SortKey; up: boolean }>({ k: 'risk', up: false });
  const [peer, setPeer] = useState<'all' | 'peer'>('all');
  const [show, setShow] = useState<'table' | 'months'>('table');
  const [side, setSide] = useState<Side>('ministry');
  // without the address, the selection stays on the page
  const [own, setOwn] = useState('moe');
  const sel = ministry && MINISTRIES.some((x) => x.id === ministry) ? ministry : own;
  const pick = (id: string) => {
    setOwn(id);
    setSide('ministry');
    onMinistry?.(id);
  };
  const session = useSession();
  const { rulings } = session;
  const tip = useChartTip();
  const like = peer === 'peer';
  const maxFlagged = Math.max(...MINISTRIES.map((m) => m.flaggedValue));
  const m = ministryById(sel);
  const pending = pendingAwards(rulings);
  const open = BRIEF_DECISIONS.filter((d) => !decisionStatus(d, rulings)).length;

  // ranked ministries first, sorted as asked; those on partial data after a rule, never ranked
  const groups = useMemo(() => {
    const by = (a: Ministry, b: Ministry) => (SORT[sort.k](a) - SORT[sort.k](b)) * (sort.up ? 1 : -1) || b.risk - a.risk;
    const part = (list: Ministry[]) => ({ ranked: list.filter((x) => !isPartial(x.id)).sort(by), partial: list.filter((x) => isPartial(x.id)).sort(by) });
    return like ? PEERS.map((g) => ({ id: g.id, label: g.label, ...part(MINISTRIES.filter((x) => g.ids.includes(x.id))) })) : [{ id: 'all', label: '', ...part(MINISTRIES) }];
  }, [sort, like]);

  /** The same four figures the Overview leads with, in the same words. */
  const figs = [
    { label: tr('Contract value monitored'), value: <Money bn={TOTALS.value} />, note: `${tr('{n} tenders', { n: fmtInt(TOTALS.tenders) })} · ${tr('2026 to date')}` },
    { label: tr('Flagged tenders'), value: <>{fmtInt(TOTALS.flagged)}</>, note: `${iqd(TOTALS.flaggedValue)} · ${tr('{p} of value', { p: share })}` },
    { label: tr('High-risk awards pending signature'), value: <>{pending.n}</>, note: `${tr('{v} not yet committed', { v: iqd(pending.value) })}${pending.held ? ` · ${tr('1 held today')}` : ''}`, key: true },
    { label: tr('Value protected'), value: <Money bn={TOTALS.protectedValue} />, note: tr('Held, re-tendered or repriced in 2026') },
  ];

  const th = (k: SortKey, label: string, cls = '') => {
    const on = sort.k === k;
    return (
      <th className={cls} aria-sort={on ? (sort.up ? 'ascending' : 'descending') : undefined}>
        <button className={`sc-sort ${on ? 'on' : ''}`} onClick={() => setSort(on ? { k, up: !sort.up } : { k, up: false })}>
          {label}
          {on ? sort.up ? <ArrowUp size={11} strokeWidth={2.4} /> : <ArrowDown size={11} strokeWidth={2.4} /> : null}
        </button>
      </th>
    );
  };

  const row = (r: Ministry) => {
    const d = change(r);
    const cov = coverageById(r.id);
    const part = isPartial(r.id);
    const rank = riskRank(r.id, like);
    return (
      <tr key={r.id} className={`${r.id === sel ? 'on' : ''} ${part ? 'is-part' : ''}`} onClick={() => pick(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && pick(r.id)} aria-selected={r.id === sel}>
        <td className="c-rank num">{rank ? rank.rank : <span className="vh">{tr('Not ranked')}</span>}</td>
        <td>
          <div className="sc-name">
            <MinistryLogo id={r.id} size={30} />
            <div>
              <b>{r.short}</b>
              <span className="alt" lang={L('ar', 'en')}>
                {r.altShort}
              </span>
            </div>
          </div>
        </td>
        <td className="r num">
          <Money bn={r.value} prefix={false} />
        </td>
        <td>
          <div className="sc-flag">
            <span
              className="sc-track"
              {...markProps<HTMLSpanElement>(
                tip,
                () => (
                  <>
                    <b>
                      {r.short} · {tr('Flagged value')}
                    </b>
                    <TipRow color="var(--gold)" label={tr('Flagged value')} value={iqd(r.flaggedValue)} on />
                    <TipRow label={tr('Of value monitored')} value={fmtPct(r.flaggedValue / r.value, 1)} />
                    <TipRow label={tr('Of all flagged value')} value={fmtPct(r.flaggedValue / TOTALS.flaggedValue)} />
                  </>
                ),
                { role: 'button', onSelect: () => pick(r.id), label: `${r.short}: ${tr('Flagged value')} ${iqd(r.flaggedValue)}` },
              )}
            >
              <i style={{ width: `${(r.flaggedValue / maxFlagged) * 100}%` }} />
            </span>
            <b className="num">
              <Money bn={r.flaggedValue} prefix={false} />
            </b>
            <span className="num muted">{fmtPct(r.flaggedValue / r.value, 1)}</span>
          </div>
        </td>
        <td className={`r num ${r.singleBid >= 30 ? 'hot' : ''}`}>{r.singleBid}%</td>
        <td className="r num c-bidders">{r.avgBidders.toFixed(1)}</td>
        <td>
          <Mix m={r} onSelect={() => pick(r.id)} />
        </td>
        <td>
          <div className="sc-trend">
            <Spark
              values={r.trend}
              w={56}
              h={18}
              color={d > 2 ? WORSE : d < -2 ? BETTER : 'var(--text-3)'}
              labels={TREND_LABELS}
              title={`${r.short} · ${tr('Risk index')}`}
              extra={<TipRow label={tr('Change since January')} value={`${signed(d)} ${tr('pts')}`} />}
              onSelect={() => pick(r.id)}
            />
            <span className={`num en ${d > 2 ? 'up' : d < -2 ? 'down' : ''}`}>{signed(d)}</span>
          </div>
        </td>
        <td>
          <span className={`sc-cov ${part ? 'part' : ''}`}>
            <span className="sc-cov-top">
              <b className="num">{fmtPct(cov)}</b>
              <span className="sc-cov-track" aria-hidden>
                <i style={{ width: `${cov * 100}%` }} />
              </span>
            </span>
          </span>
        </td>
        <td className="r">
          <span className={`sc-idx ${part ? 'part' : ''}`}>
            <Score value={r.risk} size={16} />
          </span>
        </td>
        <td className="c-go">
          <ChevronRight size={15} className="flip" />
        </td>
      </tr>
    );
  };

  return (
    <>
      {head(figs)}

      <section className="an-body mb-body fit-grow">
        <Panel
          className="mb-score"
          serif
          title={show === 'table' ? tr('Ministry scorecard') : tr('Flagged value by month')}
          sub={show === 'table' ? (like ? tr('2026 to date · like for like') : tr('2026 to date · {a} of {b} ranked', { a: RANKED_COUNT, b: MINISTRIES.length })) : tr('IQD bn · 2026 to date')}
          right={
            <>
              {show === 'table' ? (
                <Seg
                  label={tr('Compare with')}
                  value={peer}
                  onChange={setPeer}
                  options={[
                    { v: 'all', label: tr('All ministries') },
                    { v: 'peer', label: tr('Like for like') },
                  ]}
                />
              ) : null}
              <Seg
                label={tr('Show')}
                value={show}
                onChange={setShow}
                options={[
                  { v: 'table', label: tr('Scorecard') },
                  { v: 'months', label: tr('By month') },
                ]}
              />
            </>
          }
        >
          {show === 'table' ? (
            <>
              <ChartKey box lead={tr('Method mix')} items={METHODS.map((x, i) => ({ label: x, color: STEPS[i] }))} note={tr('Index change: points, January to December 2026')} />
              {like && <p className="sc-peer-note">{tr('Like for like ranks each ministry only against ministries that buy similar things: infrastructure and energy, or goods and services.')}</p>}
              <div className="sc-scroll fit-scroll scroll-cue">
                <table className="sc-table">
                  <thead>
                    <tr>
                      <th className="c-rank">
                        <span className="vh">{tr('Rank')}</span>
                      </th>
                      <th>{tr('Ministry')}</th>
                      {th('value', tr('Monitored'), 'r')}
                      {th('flaggedValue', tr('Flagged value'))}
                      {th('singleBid', tr('Single bid'), 'r')}
                      {th('avgBidders', tr('Bidders'), 'r c-bidders')}
                      <th>{tr('Method mix')}</th>
                      {th('change', tr('Index change'), 'c-trend')}
                      {th('coverage', tr('Data coverage'), 'c-cov')}
                      {th('risk', tr('Index'), 'r')}
                      <th>
                        <span className="vh">{tr('Selected')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g) => (
                      <Fragment key={g.id}>
                        {g.label && (
                          <tr className="sc-group">
                            <td colSpan={11}>
                              <span className="sc-grp">
                                <b>{g.label}</b>
                                <span>{tr('{n} ranked', { n: g.ranked.length })}</span>
                              </span>
                            </td>
                          </tr>
                        )}
                        {g.ranked.map(row)}
                        {g.partial.length > 0 && (
                          <tr className="sc-group sc-unranked">
                            <td colSpan={11}>
                              <span className="sc-grp">
                                <b>{tr('Not ranked · partial data')}</b>
                                <span>{tr('Under {p} of their records arrive, so their index is not comparable.', { p: fmtPct(COVERAGE_FLOOR) })}</span>
                                <button
                                  className="sc-link"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenData();
                                  }}
                                >
                                  {tr('Data sources')} <ArrowUpRight size={12} className="flip" />
                                </button>
                              </span>
                            </td>
                          </tr>
                        )}
                        {g.partial.map(row)}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="sc-foot">
                <p className="sc-rule">
                  <Info size={13} />
                  <span>
                    <b>{tr('Risk index, 0 to 100')}</b> = {INDEX_RULE}. {tr('Used to prioritise review; it does not indicate fault.')}
                  </span>
                </p>
              </footer>
            </>
          ) : (
            <>
            <ChartKey box items={FAMILIES.map((f, i) => ({ label: f, color: STEPS[i] }))} />
            <div className="fm-box">
              <StackedColumns
                fill
                labels={MONTHS}
                series={FAMILIES}
                data={FLAGGED_BY_MONTH}
                colors={STEPS}
                unit={tr('bn')}
                partial={MONTH_TO_DATE}
                label={`${tr('Flagged value by month')}, ${tr('IQD bn · 2026 to date')}`}
              />
            </div>
            </>
          )}
        </Panel>

        <aside className="panel raised mb-side">
          <header className="mb-side-tabs">
            <Seg
              label={tr('Side panel')}
              value={side}
              onChange={setSide}
              options={[
                { v: 'ministry', label: tr('Ministry') },
                { v: 'brief', label: tr('Brief') },
                {
                  v: 'decisions',
                  label: (
                    <>
                      {tr('Cases due')}{open > 0 && <span className="seg-n num">{open}</span>}
                    </>
                  ),
                },
              ]}
            />
          </header>
          <div className="mb-side-body fit-scroll scroll-cue" key={side === 'ministry' ? m.id : side}>
            {side === 'ministry' && <Profile m={m} like={like} onOpenFile={onOpenFile} onOpenData={onOpenData} onOpenTenders={onOpenTenders} />}
            {side === 'brief' && (
              <article className="mb-lede">
                <header className="mb-lede-head">
                  <span className="label">{tr('Week of 6 December 2026')}</span>
                  <span className="label mb-asof">
                    {tr('Figures as of')} <span className="num">{briefAsOf(session)}</span>
                  </span>
                </header>
                <h3>{tr('{a} new flagged tenders, {b} high-risk awards pending signature', { a: TOTALS.flaggedThisWeek, b: pending.n })}</h3>
                <div className="mb-text">
                  {briefParas(rulings).map((p, i) => (
                    <p key={i}>
                      <Rich text={p} />
                    </p>
                  ))}
                </div>
                <span className="label mb-moves-k">{tr('Movement this week')}</span>
                <ul className="mb-moves">
                  {weekMoves(session).map((x) => (
                    <li key={x.k}>
                      <b className="num">{x.v}</b>
                      <span>{x.k}</span>
                      <small>{tr('last week {n}', { n: x.last })}</small>
                    </li>
                  ))}
                </ul>
                <footer>
                  <AiTag kind="genai" label={tr('Automated draft')} />
                  <span>{tr('Drafted by Case Writer · checked by R. A., duty officer')}</span>
                </footer>
                <button className="btn sm mb-print" onClick={onOpenBrief}>
                  <Printer size={13} /> {tr('Print version')}
                </button>
              </article>
            )}
            {side === 'decisions' && (
              <div className="mb-asks">
                <p className="mb-asks-head">
                  <b>{tr('Cases with a decision due')}</b> <span>{tr('{n} cases', { n: BRIEF_DECISIONS.length })}</span>
                </p>
                <ol>
                  {BRIEF_DECISIONS.map((a) => {
                    const st = decisionStatus(a, rulings);
                    const done = a.actions ? actionsDecided(rulings) : 0;
                    return (
                      <li key={a.caseId} className={st ? 'is-ruled' : ''}>
                        <div className="ask-top">
                          <MinistryLogo id={a.ministry} size={30} />
                          <div className="ask-main">
                            <b>{st?.title ?? a.title}</b>
                            <span className="ask-basis">
                              {ministryById(a.ministry).short} · {a.basis}
                            </span>
                          </div>
                        </div>
                        {a.actions && (
                          <p className="ask-actions">
                            {a.actions}
                            {done > 0 && <span> · {tr('{a} of {b} decided today', { a: done, b: 3 })}</span>}
                          </p>
                        )}
                        <dl>
                          <div>
                            <dt>{st ? tr('Decided') : tr('Asked')}</dt>
                            <dd>{st ? (st.what ?? tr('Sent back for revision')) : a.ask}</dd>
                          </div>
                          <div>
                            <dt>{tr('Recommended')}</dt>
                            <dd>{a.rec}</dd>
                          </div>
                          <div>
                            <dt>{tr('Owner')}</dt>
                            <dd>
                              {a.owner} · <bdi className="mono">{a.caseId}</bdi>
                            </dd>
                          </div>
                        </dl>
                        <div className="ask-side">
                          {st ? (
                            <span className={`chip ${st.approved ? 'ok' : ''}`}>
                              {st.approved ? <Check size={11} strokeWidth={2.6} /> : <Undo2 size={11} strokeWidth={2.4} />}
                              {st.label}
                            </span>
                          ) : (
                            <span className="ask-due">{tr('Due {d}', { d: a.due })}</span>
                          )}
                          <button className="btn sm" onClick={() => onOpenCase(a.caseId, a.view ?? null)} aria-label={`${a.view ? tr('Open the decision') : tr('Open the case')}: ${a.title}`}>
                            {a.view ? tr('Open the decision') : tr('Open the case')} <ArrowUpRight size={12} className="flip" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <p className="mb-fine">{tr('Ministry names are real. All figures, rankings and cases on this page are synthetic.')}</p>
              </div>
            )}
          </div>
        </aside>
      </section>
      {tip.el}
    </>
  );
}

function Profile({
  m, like, onOpenFile, onOpenData, onOpenTenders,
}: {
  m: Ministry; like: boolean; onOpenFile: (tid: string) => void; onOpenData: () => void; onOpenTenders: (scope?: Record<string, string>) => void;
}) {
  const tip = useChartTip();
  const d = change(m);
  const files = TENDERS.filter((t) => t.ministry === m.id);
  const direct = m.mix[2] + m.mix[3];
  const cov = coverageById(m.id);
  const part = isPartial(m.id);
  const compare = [
    { k: tr('Single-bid tenders'), v: m.singleBid, nat: TOTALS.singleBid, max: 40, fmt: pct1, dp: 1, worse: m.singleBid > TOTALS.singleBid, unit: tr('pts') },
    { k: tr('Direct and single source'), v: direct, nat: TOTALS.directShare, max: 40, fmt: pct1, dp: 1, worse: direct > TOTALS.directShare, unit: tr('pts') },
    { k: tr('Average bidders'), v: m.avgBidders, nat: TOTALS.avgBidders, max: 6, fmt: (v: number) => v.toFixed(1), dp: 1, worse: m.avgBidders < TOTALS.avgBidders, unit: '' },
    { k: tr('Median days to award'), v: m.daysToAward, nat: TOTALS.daysToAward, max: 90, fmt: (v: number) => daysShort(Math.round(v)), dp: 0, worse: m.daysToAward > TOTALS.daysToAward, unit: tr('days') },
  ];
  return (
    <div className="mb-profile">
      <header className="mp-head">
        <MinistryLogo id={m.id} size={44} />
        <div>
          <h3>{m.name}</h3>
          <div className="mp-alt" lang={L('ar', 'en')}>
            {m.alt}
          </div>
        </div>
      </header>
      <div className="mp-index">
        <ScoreRing score={m.risk} size={78} label={tr('Index')} />
        <div>
          <b>{rankText(m.id, like)}</b>
          <span>
            {d > 2 ? tr('Up {n} points since January', { n: d }) : d < -2 ? tr('Down {n} points since January', { n: Math.abs(d) }) : tr('Steady since January')}
          </span>
          <Spark values={m.trend} w={150} h={30} color={SEV_COLOR[sevOf(m.risk)]} labels={TREND_LABELS} title={`${m.short} · ${tr('Risk index')}`} />
        </div>
      </div>
      <div className={`mp-cov ${part ? 'part' : ''}`}>
        <span>
          <b>
            {tr('Records received')} <span className="num">{fmtPct(cov)}</span>
          </b>
          <span>{part ? tr('Partial data. The index is not comparable with other ministries, so it is not ranked.') : tr('Enough of the record types arrive for the index to be compared.')}</span>
        </span>
        <button className="sc-link" onClick={onOpenData}>
          {tr('Data sources')} <ArrowUpRight size={12} className="flip" />
        </button>
      </div>
      <div className="mp-compare" role="list">
        <div className="mp-cap">
          <span className="label">{tr('Compared with the national average')}</span>
          <span className="nat-key">
            <i /> {tr('National')}
          </span>
        </div>
        {compare.map((r) => {
          // the difference of the two figures as shown, at their precision
          const shown = (v: number) => Number(v.toFixed(r.dp));
          const gap = shown(r.v) - shown(r.nat);
          const diff = `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap).toFixed(r.dp)}`;
          return (
            <div
              key={r.k}
              className="mp-row"
              role="listitem"
              {...markProps<HTMLDivElement>(tip, () => (
                <>
                  <b>{r.k}</b>
                  <TipRow color={r.worse ? WORSE : 'var(--text-2)'} label={m.short} value={r.fmt(r.v)} on />
                  <TipRow color="var(--text)" label={tr('National')} value={r.fmt(r.nat)} />
                  <TipRow label={tr('Difference')} value={`${diff}${r.unit ? ` ${r.unit}` : ''}`} />
                </>
              ), { label: `${r.k}: ${r.fmt(r.v)}, ${tr('National')} ${r.fmt(r.nat)}` })}
            >
              <span className="k">{r.k}</span>
              <span className={`v num ${r.worse ? 'worse' : ''}`}>{r.fmt(r.v)}</span>
              <span className="mp-track">
                <i style={{ width: `${Math.min(100, (r.v / r.max) * 100)}%` }} className={r.worse ? 'worse' : ''} />
                <em style={{ insetInlineStart: `${Math.min(100, (r.nat / r.max) * 100)}%` }} />
              </span>
              <span className="mp-nat num">{r.fmt(r.nat)}</span>
            </div>
          );
        })}
      </div>
      <div className="mp-files">
        <span className="label">{tr('Priority tenders this week')}</span>
        {files.length ? (
          files.map((t) => (
            <button key={t.id} onClick={() => onOpenFile(t.id)}>
              <Score value={t.score} size={16} />
              <span>
                <b>{t.title}</b>
                <span>
                  {iqd(t.value)} · {t.lead}
                </span>
              </span>
              <ArrowUpRight size={14} className="flip" />
            </button>
          ))
        ) : (
          <p className="muted small">{tr('No tender from this ministry is in the priority queue this week.')}</p>
        )}
        <button className="btn sm mp-all" onClick={() => onOpenTenders({ min: m.id })}>
          {tr('Open the worklist for this ministry')} <ArrowUpRight size={12} className="flip" />
        </button>
      </div>
      {tip.el}
    </div>
  );
}
