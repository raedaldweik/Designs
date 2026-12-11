import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, ChevronRight, Printer, Undo2 } from 'lucide-react';
import { ScoreRing, Spark } from '../components/charts/Charts';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Rich, Score, Seg, useSize, useTip } from '../components/ui';
import { BRIEF_DECISIONS, briefAsOf, briefParas, COVERAGE_FLOOR, coverageById, decisionStatus, isPartial, PARTIAL_NAMES, pendingAwards, weekMoves } from '../data/analytics';
import { FAMILIES, FLAGGED_BY_MONTH, METHODS, MINISTRIES, ministryById, MONTHS, TOTALS, type Ministry } from '../data/ministries';
import { TENDERS } from '../data/tenders';
import { daysShort, fmtInt, fmtPct, iqd, sevOf } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';

type SortKey = 'risk' | 'flaggedValue' | 'singleBid';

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
const rankLabel = (rank: number, n: number) =>
  rank === 1 ? tr('Highest risk of {b}', { b: n }) : rank === n ? tr('Lowest risk of {b}', { b: n }) : tr('{a} of {b} by risk, highest first', { a: rank, b: n });

/** How a ministry buys, as one bar: the share by open tender is written out, the rest is read from the steps. */
function Mix({ parts }: { parts: number[] }) {
  return (
    <span className="sc-mix" title={METHODS.map((m, i) => `${m} ${parts[i]}%`).join(' · ')}>
      <b className="num">{parts[0]}%</b>
      <span className="mixbar" aria-hidden>
        {parts.map((p, i) => (
          <i key={i} style={{ flexGrow: p, background: STEPS[i] }} />
        ))}
      </span>
    </span>
  );
}

/** Flagged value by month, stacked by indicator family. Each family is named at the last column, so no legend is needed. */
function FlaggedMonths({ height = 236 }: { height?: number }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const pad = { l: 34, r: 156, t: 18, b: 24 };
  const data = FLAGGED_BY_MONTH;
  const totals = data.map((r) => r.reduce((a, b) => a + b, 0));
  const top = Math.ceil(Math.max(...totals) / 100) * 100;
  const ih = height - pad.t - pad.b;
  const iw = Math.max(10, w - pad.l - pad.r);
  const band = iw / MONTHS.length;
  const bw = Math.min(22, band * 0.42);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const xOf = (i: number) => pad.l + band * i + (band - bw) / 2;
  // each family is named beside its segment in the last month, moved apart where two segments are thin
  const last = data[data.length - 1];
  let acc = 0;
  const tags = last.map((v, j) => {
    const mid = y(acc + v / 2);
    acc += v;
    return { j, v, mid, at: mid };
  });
  for (let i = tags.length - 2; i >= 0; i--) if (tags[i].at - tags[i + 1].at < 17) tags[i].at = tags[i + 1].at + 17;
  const edge = xOf(data.length - 1) + bw;
  return (
    <div ref={ref} className="chart fm-chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={`${tr('Flagged value by month')}, ${tr('IQD bn · 2026')}`}>
          {[0, top / 2, top].map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={edge + 6} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" className="tick" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {data.map((row, i) => {
            let sum = 0;
            const x = xOf(i);
            return (
              <g
                key={i}
                onMouseMove={(e) =>
                  tip.show(
                    e,
                    <>
                      <b>{MONTHS[i]} 2026</b>
                      {FAMILIES.map((s, j) => (
                        <div className="tip-row" key={s}>
                          <span>{s}</span>
                          <span>
                            {row[j]} {tr('bn')}
                          </span>
                        </div>
                      ))}
                    </>,
                  )
                }
                onMouseLeave={tip.hide}
              >
                <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill="transparent" />
                {row.map((v, j) => {
                  const y1 = y(sum + v);
                  const hh = y(sum) - y1;
                  sum += v;
                  return <rect key={j} x={x} y={y1 + 1} width={bw} height={Math.max(0, hh - 2)} rx={2} fill={STEPS[j]} />;
                })}
                <text x={x + bw / 2} y={y(totals[i]) - 6} className="val" textAnchor="middle">
                  {totals[i]}
                </text>
                <text x={x + bw / 2} y={height - 6} className="tick" textAnchor="middle">
                  {MONTHS[i]}
                </text>
              </g>
            );
          })}
          {tags.map((t) => (
            <path key={t.j} d={`M${edge + 3} ${t.mid} L${edge + 12} ${t.at} H${edge + 18}`} className="fm-lead" />
          ))}
        </svg>
      )}
      {w > 0 &&
        tags.map((t) => (
          <span key={t.j} className={`fm-tag ${t.j === 0 ? 'key' : ''}`} style={{ left: edge + 23, top: t.at }}>
            {FAMILIES[t.j]} <span className="num">{t.v}</span>
          </span>
        ))}
      {tip.el}
    </div>
  );
}

export function Ministries({
  onOpenFile, onOpenBrief, onOpenCase, onOpenData, onOpenTenders,
}: {
  onOpenFile: (tid: string) => void;
  onOpenBrief: () => void;
  onOpenCase: (caseId?: string | null, view?: string | null) => void;
  onOpenData: () => void;
  onOpenTenders: (scope?: Record<string, string>) => void;
}) {
  const [sort, setSort] = useState<SortKey>('risk');
  const [sel, setSel] = useState('moe');
  const session = useSession();
  const { rulings } = session;
  const rows = useMemo(() => [...MINISTRIES].sort((a, b) => b[sort] - a[sort]), [sort]);
  const maxFlagged = Math.max(...MINISTRIES.map((m) => m.flaggedValue));
  const m = MINISTRIES.find((x) => x.id === sel)!;
  const pending = pendingAwards(rulings);

  /** The same four figures the Overview leads with, in the same words. */
  const figs = [
    { label: tr('Contract value monitored'), value: <Money bn={TOTALS.value} />, note: `${tr('{n} tenders', { n: fmtInt(TOTALS.tenders) })} · ${tr('2026 to date')}` },
    { label: tr('Flagged tenders'), value: <>{fmtInt(TOTALS.flagged)}</>, note: `${iqd(TOTALS.flaggedValue)} · ${tr('{p} of value', { p: share })}` },
    { label: tr('High-risk awards pending signature'), value: <>{pending.n}</>, note: `${tr('{v} not yet committed', { v: iqd(pending.value) })}${pending.held ? ` · ${tr('1 held today')}` : ''}`, key: true },
    { label: tr('Value protected'), value: <Money bn={TOTALS.protectedValue} />, note: tr('Paused, re-tendered or repriced in 2026') },
  ];

  return (
    <div className="ministries">
      {/* ── four figures in one line: the table below is what the page is for ── */}
      <section className="panel mb-strip">
        {figs.map((f, i) => (
          <div key={i} className={`mb-fig ${f.key ? 'is-key' : ''}`}>
            <span className="mb-fig-label">{f.label}</span>
            <b className="num">{f.value}</b>
            <span className="mb-fig-note">{f.note}</span>
          </div>
        ))}
      </section>

      <section className="mb-grid">
        <Panel
          className="mb-score"
          serif
          title={tr('Ministry scorecard')}
          sub={tr('2026 to date · 12 ministries')}
          right={
            <>
              <span className="label">{tr('Sort')}</span>
              <Seg
                label={tr('Sort by')}
                value={sort}
                onChange={setSort}
                options={[
                  { v: 'risk', label: tr('Risk index') },
                  { v: 'flaggedValue', label: tr('Flagged value') },
                  { v: 'singleBid', label: tr('Single bid') },
                ]}
              />
            </>
          }
        >
          <table className="sc-table">
            <thead>
              <tr>
                <th className="c-rank">
                  <span className="vh">{tr('Rank')}</span>
                </th>
                <th>{tr('Ministry')}</th>
                <th className="r">{tr('Monitored')}</th>
                <th>{tr('Flagged value')}</th>
                <th className="r">{tr('Single bid')}</th>
                <th className="r c-bidders">{tr('Bidders')}</th>
                <th>{tr('Method mix')}</th>
                <th>{tr('12 months')}</th>
                <th className="c-cov">{tr('Data coverage')}</th>
                <th className="r">{tr('Index')}</th>
                <th>
                  <span className="vh">{tr('Selected')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const d = r.trend[11] - r.trend[0];
                const cov = coverageById(r.id);
                const part = isPartial(r.id);
                return (
                  <tr key={r.id} className={`${r.id === sel ? 'on' : ''} ${part ? 'is-part' : ''}`} onClick={() => setSel(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel(r.id)} aria-selected={r.id === sel}>
                    <td className="c-rank num">{i + 1}</td>
                    <td>
                      <div className="sc-name">
                        <MinistryLogo id={r.id} size={34} />
                        <div>
                          <b>{r.short}</b>
                          <span className="alt" lang={L('ar', 'en')}>{r.altShort}</span>
                        </div>
                      </div>
                    </td>
                    <td className="r num">
                      <Money bn={r.value} prefix={false} />
                    </td>
                    <td>
                      <div className="sc-flag">
                        <span className="sc-track">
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
                      <Mix parts={r.mix} />
                    </td>
                    <td>
                      <div className="sc-trend">
                        <Spark values={r.trend} w={64} h={22} color={d > 2 ? WORSE : d < -2 ? BETTER : 'var(--text-3)'} />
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
                        {part && <small>{tr('Partial data')}</small>}
                      </span>
                    </td>
                    <td className="r">
                      <span className={`sc-idx ${part ? 'part' : ''}`}>
                        <Score value={r.risk} size={17} />
                        {part && <small>{tr('Not comparable')}</small>}
                      </span>
                    </td>
                    <td className="c-go">
                      <ChevronRight size={15} className="flip" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="sc-legend">
            <span className="sc-legend-k">{tr('Method mix, with the open-tender share as a figure')}</span>
            {METHODS.map((x, i) => (
              <span key={x}>
                <i style={{ background: STEPS[i] }} />
                {x}
              </span>
            ))}
          </div>
          <div className="sc-notes">
            <p>
              <b>{tr('Partial data.')}</b>{' '}
              {tr('{names} send under {p} of their records. Their index rests on what has arrived and is not comparable with the other ministries.', { names: PARTIAL_NAMES, p: fmtPct(COVERAGE_FLOOR) })}{' '}
              <button className="sc-link" onClick={onOpenData}>
                {tr('Data sources')} <ArrowUpRight size={12} className="flip" />
              </button>
            </p>
            <p>{tr('The index combines indicator rate, flagged value and competition measures. It is used to prioritise review and does not indicate fault.')}</p>
          </div>
        </Panel>

        <Profile
          m={m}
          rank={[...MINISTRIES].sort((a, b) => b.risk - a.risk).findIndex((x) => x.id === m.id) + 1}
          onOpenFile={onOpenFile}
          onOpenData={onOpenData}
          onOpenTenders={onOpenTenders}
        />
      </section>

      <section className="mb-top">
        <article className="panel mb-lede">
          <header className="mb-lede-head">
            <span className="label">
              {tr('Weekly brief')} · {tr('Week of 6 December 2026')}
            </span>
            <span className="label mb-asof">
              {tr('Figures as of')} <span className="num">{briefAsOf(session)}</span>
            </span>
          </header>
          <h2>{tr('{a} new flagged tenders, {b} high-risk awards pending signature', { a: TOTALS.flaggedThisWeek, b: pending.n })}</h2>
          <div className="mb-body">
            {briefParas(rulings).map((p, i) => (
              <p key={i}>
                <Rich text={p} />
              </p>
            ))}
          </div>
          <ul className="mb-moves" aria-label={tr('Movement this week')}>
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
            <span className="sp" />
            <button className="btn sm" onClick={onOpenBrief}>
              <Printer size={13} /> {tr('Print version')}
            </button>
          </footer>
        </article>
        <Panel className="mb-asks" serif title={tr('Decisions due this week')} sub={tr('{n} decisions', { n: BRIEF_DECISIONS.length })}>
          <ol>
            {BRIEF_DECISIONS.map((a) => {
              const st = decisionStatus(a, rulings);
              return (
                <li key={a.caseId} className={st ? 'is-ruled' : ''}>
                  <MinistryLogo id={a.ministry} size={36} />
                  <div className="ask-main">
                    <b>{a.title}</b>
                    <span className="ask-basis">
                      {ministryById(a.ministry).short} · {a.basis}
                    </span>
                    <dl>
                      <div>
                        <dt>{tr('Asked')}</dt>
                        <dd>{a.ask}</dd>
                      </div>
                      <div>
                        <dt>{tr('Recommended')}</dt>
                        <dd>{a.rec}</dd>
                      </div>
                      <div>
                        <dt>{tr('Owner')}</dt>
                        <dd>
                          {a.owner} · <span className="mono">{a.caseId}</span>
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="ask-side">
                    {st ? (
                      <span className={`chip ${st.approved ? 'ok' : ''}`} title={st.what}>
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
                  {st?.what && (
                    <p className="ask-done">
                      {tr('Decision recorded')}: {st.what}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mb-fine">{tr('Ministry names are real. All figures, rankings and cases on this page are synthetic.')}</p>
        </Panel>
      </section>

      <section className="mb-lower">
        <Panel title={tr('Flagged value by month')} sub={`${tr('IQD bn · 2026')} · ${tr('by indicator family')}`}>
          <div className="pb">
            <FlaggedMonths />
          </div>
        </Panel>
      </section>
    </div>
  );
}

function Profile({
  m, rank, onOpenFile, onOpenData, onOpenTenders,
}: {
  m: Ministry; rank: number; onOpenFile: (tid: string) => void; onOpenData: () => void; onOpenTenders: (scope?: Record<string, string>) => void;
}) {
  const d = m.trend[11] - m.trend[0];
  const files = TENDERS.filter((t) => t.ministry === m.id);
  const direct = m.mix[2] + m.mix[3];
  const cov = coverageById(m.id);
  const part = isPartial(m.id);
  const compare = [
    { k: tr('Single-bid tenders'), v: m.singleBid, nat: TOTALS.singleBid, max: 40, fmt: (v: number) => `${Math.round(v)}%`, worse: m.singleBid > TOTALS.singleBid },
    { k: tr('Direct and single source'), v: direct, nat: TOTALS.directShare, max: 40, fmt: (v: number) => `${Math.round(v)}%`, worse: direct > TOTALS.directShare },
    { k: tr('Average bidders'), v: m.avgBidders, nat: TOTALS.avgBidders, max: 6, fmt: (v: number) => v.toFixed(1), worse: m.avgBidders < TOTALS.avgBidders },
    { k: tr('Median days to award'), v: m.daysToAward, nat: TOTALS.daysToAward, max: 90, fmt: (v: number) => daysShort(Math.round(v)), worse: m.daysToAward > TOTALS.daysToAward },
  ];
  return (
    <aside className="panel raised mb-profile" key={m.id}>
      <header className="mp-head">
        <MinistryLogo id={m.id} size={52} />
        <div>
          <h3>{m.name}</h3>
          <div className="mp-alt" lang={L('ar', 'en')}>
            {m.alt}
          </div>
        </div>
      </header>
      <div className="mp-index">
        <ScoreRing score={m.risk} size={86} label={tr('Index')} />
        <div>
          <b>{rankLabel(rank, MINISTRIES.length)}</b>
          <span>
            {d > 2 ? tr('Up {n} points over 12 months', { n: d }) : d < -2 ? tr('Down {n} points over 12 months', { n: Math.abs(d) }) : tr('Steady over 12 months')}
          </span>
          <Spark values={m.trend} w={150} h={30} color={SEV_COLOR[sevOf(m.risk)]} />
        </div>
      </div>
      <div className={`mp-cov ${part ? 'part' : ''}`}>
        <span>
          <b>
            {tr('Records received')} <span className="num">{fmtPct(cov)}</span>
          </b>
          <span>{part ? tr('Partial data. The index is not comparable with other ministries.') : tr('Enough of the record types arrive for the index to be compared.')}</span>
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
        {compare.map((r) => (
          <div key={r.k} className="mp-row" role="listitem">
            <span className="k">{r.k}</span>
            <span className={`v num ${r.worse ? 'worse' : ''}`}>{r.fmt(r.v)}</span>
            <span className="mp-track">
              <i style={{ width: `${Math.min(100, (r.v / r.max) * 100)}%` }} className={r.worse ? 'worse' : ''} />
              <em style={{ insetInlineStart: `${Math.min(100, (r.nat / r.max) * 100)}%` }} title={`${tr('National')} ${r.fmt(r.nat)}`} />
            </span>
            <span className="mp-nat num">{r.fmt(r.nat)}</span>
          </div>
        ))}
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
    </aside>
  );
}
