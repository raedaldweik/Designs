import { ArrowLeft, FileText, Printer } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { Emblem } from '../components/ministry';
import { LangButton, Rich } from '../components/ui';
import { actionsDecided, BRIEF_CREDIT, BRIEF_DECISIONS, briefAsOf, briefParas, COVERAGE_FLOOR, coverageById, decisionStatus, INDEX_WEIGHTS, isPartial, pendingAwards, RANKED_COUNT, riskRank, weekMoves } from '../data/analytics';
import { heroStanding } from '../data/cases';
import { CHECK_SPLIT, PAY } from '../data/contracts';
import { indicatorById } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { HERO_ID, stageGroup, TENDERS } from '../data/tenders';
import { dayMonth, fmtInt, fmtPct, iqd, sevOf } from '../lib/format';
import { tr } from '../lib/i18n';
import { useSession } from '../lib/session';

const WEEK = tr('Week of 6 December 2026');
const share = fmtPct(TOTALS.flaggedValue / TOTALS.value, 1);
const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}`;

/** high-risk tenders that can still be held: not yet signed, a score of 70 or more, highest first */
const OPEN = TENDERS.filter((t) => t.preSignature && t.score >= 70).sort((a, b) => b.score - a.score);

const NOTES = [
  tr('Scores run from 0 to 100. A score of 70 or more is high risk and 85 or more is critical.'),
  tr('An award can be held until the contract is signed, and a payment until it is released.'),
  tr('Sources: the tender and contract registers of the 12 ministries, payment requests, the company register and satellite imagery of 10 November.'),
];
/** ranked ministries by index, then those on partial data, which are listed but not ranked */
const ROWS = [...MINISTRIES].sort((a, b) => b.risk - a.risk);
const RANKED = ROWS.filter((m) => !isPartial(m.id));
const UNRANKED = ROWS.filter((m) => isPartial(m.id));
const MAX_FLAGGED = Math.max(...MINISTRIES.map((m) => m.flaggedValue));

/** The weekly brief as a document: two A4 pages on white, made to be printed or saved as a PDF. */
export function Brief({ onBack, backLabel }: { onBack: () => void; backLabel: string }) {
  const session = useSession();
  const { rulings } = session;
  const pending = pendingAwards(rulings);
  const standing = heroStanding(rulings);
  const asOf = briefAsOf(session);
  const tip = useChartTip();
  const figs = [
    { k: tr('Contract value monitored'), v: iqd(TOTALS.value), n: tr('{n} tenders · 12 ministries', { n: fmtInt(TOTALS.tenders) }) },
    { k: tr('Flagged value'), v: iqd(TOTALS.flaggedValue), n: tr('{p} of value · {n} tenders', { p: share, n: fmtInt(TOTALS.flagged) }) },
    { k: tr('High-risk awards pending signature'), v: String(pending.n), n: tr('{v} not yet committed', { v: iqd(pending.value) }) },
    { k: tr('Value protected'), v: iqd(TOTALS.protectedValue), n: tr('Held, re-tendered or repriced in 2026') },
  ];
  // of the tenders listed, how many are among the awards pending signature, and how many are still in evaluation
  const awards = OPEN.filter((t) => stageGroup(t) === 'award' && !(pending.held && t.id === HERO_ID)).length;
  const evaluation = OPEN.filter((t) => stageGroup(t) !== 'award').length;
  const shown = pending.held
    ? tr('{k} shown, highest score first: {a} of the {n} awards pending signature, 1 award on hold since {d}, and {e} tenders in evaluation.', { k: OPEN.length, a: awards, n: pending.n, e: evaluation, d: dayMonth(standing.at ?? 0) })
    : tr('{k} shown, highest score first: {a} of the {n} awards pending signature and {e} tenders in evaluation.', { k: OPEN.length, a: awards, n: pending.n, e: evaluation });

  return (
    <div className="brief">
      <aside className="brief-rail">
        <button className="btn ghost sm brief-back" onClick={onBack}>
          <ArrowLeft size={14} className="flip" /> {backLabel}
        </button>
        <span className="crumb-ic">
          <FileText size={15} />
        </span>
        <h1>{tr('Weekly brief')}</h1>
        <p className="brief-week">{WEEK}</p>
        <dl>
          <div>
            <dt>{tr('Format')}</dt>
            <dd>{tr('A4, 2 pages')}</dd>
          </div>
          <div>
            <dt>{tr('Classification')}</dt>
            <dd>{tr('Restricted')}</dd>
          </div>
          <div>
            <dt>{tr('Drafted by')}</dt>
            <dd>{BRIEF_CREDIT.drafted}</dd>
          </div>
          <div>
            <dt>{tr('Checked by')}</dt>
            <dd>{BRIEF_CREDIT.checked}</dd>
          </div>
          <div>
            <dt>{tr('Figures as of')}</dt>
            <dd className="num">{asOf}</dd>
          </div>
        </dl>
        <button className="btn primary" onClick={() => window.print()}>
          <Printer size={15} /> {tr('Print or save as PDF')}
        </button>
        <LangButton />
        <p className="brief-fine">{tr('The printed brief follows the language of the interface. Every figure, tender and company in it is synthetic.')}</p>
      </aside>

      <main className="brief-sheets">
        <article className="sheet" aria-label={tr('Page {a} of {b}', { a: 1, b: 2 })}>
          <header className="sh-head">
            <Emblem size={46} />
            <div className="sh-org">
              <b>{tr('Republic of Iraq')}</b>
              <span>{tr('Procurement integrity platform')}</span>
            </div>
            <div className="sh-doc">
              <b>{tr('Weekly brief')}</b>
              <span>{WEEK}</span>
              <span>
                {tr('Brief {a} of {b}', { a: 49, b: 2026 })} · {tr('Figures as of')} <span className="num">{asOf}</span>
              </span>
            </div>
          </header>
          <p className="sh-class">
            <span>
              <b>{tr('Classification')}:</b> {tr('Restricted')}
            </span>
            <span>
              <b>{tr('Distribution')}:</b> {tr('offices of the ministers concerned, head of oversight, duty officers')}
            </span>
          </p>
          <p className="sh-demo">{tr('Demonstration document. Not an official record. All figures, tenders and companies are synthetic.')}</p>

          <h2 className="sh-title">{tr('{a} new flagged tenders, {b} high-risk awards pending signature', { a: TOTALS.flaggedThisWeek, b: pending.n })}</h2>

          <div className="sh-figs">
            {figs.map((f) => (
              <div key={f.k}>
                <span>{f.k}</span>
                <b className="num">{f.v}</b>
                <small>{f.n}</small>
              </div>
            ))}
          </div>

          <section>
            <h3>{tr('Summary')}</h3>
            <div className="sh-body">
              {briefParas(rulings).map((p, i) => (
                <p key={i}>
                  <Rich text={p} />
                </p>
              ))}
            </div>
          </section>

          <section>
            <h3>
              {tr('Cases with a decision due')}
              <small>
                {tr('{n} cases', { n: BRIEF_DECISIONS.length })} · {tr('what is asked, the recommended option and who holds the case')}
              </small>
            </h3>
            <table className="sh-table sh-dec">
              <thead>
                <tr>
                  <th className="c-n">{tr('No.')}</th>
                  <th>{tr('Decision')}</th>
                  <th>{tr('Asked, recommended and owner')}</th>
                  <th className="r">{tr('Due')}</th>
                </tr>
              </thead>
              <tbody>
                {BRIEF_DECISIONS.map((d, i) => {
                  const st = decisionStatus(d, rulings);
                  const done = d.actions ? actionsDecided(rulings) : 0;
                  return (
                    <tr key={d.caseId}>
                      <td className="c-n num">{i + 1}</td>
                      <td>
                        <b>{st?.title ?? d.title}</b>
                        <span className="sh-sub">
                          {ministryById(d.ministry).short} · {d.basis}
                        </span>
                        {d.actions && (
                          <span className="sh-sub sh-acts">
                            {d.actions}
                            {done > 0 && ` · ${tr('{a} of {b} decided today', { a: done, b: 3 })}`}
                          </span>
                        )}
                      </td>
                      <td>
                        <dl>
                          {st ? (
                            <div>
                              <dt>{tr('Decided')}</dt>
                              <dd>
                                <b>{st.what ?? tr('Sent back for revision')}</b>
                                {st.rec && <> · {tr('as recommended')}</>}
                              </dd>
                            </div>
                          ) : (
                            <div>
                              <dt>{tr('Asked')}</dt>
                              <dd>{d.ask}</dd>
                            </div>
                          )}
                          {!st?.rec && (
                            <div>
                              <dt>{tr('Recommended')}</dt>
                              <dd>{d.rec}</dd>
                            </div>
                          )}
                          <div>
                            <dt>{tr('Owner')}</dt>
                            <dd>
                              {d.owner} · <bdi className="en">{d.caseId}</bdi>
                            </dd>
                          </div>
                        </dl>
                      </td>
                      <td className="r c-due">
                        {st ? (
                          <>
                            {st.verb}
                            <small>{st.day}</small>
                            <small className="num">{st.time}</small>
                          </>
                        ) : (
                          d.due
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section>
            <h3>
              {tr('Tenders not yet signed')}
              <small>{tr('score of 70 or more; each can still be held')}</small>
            </h3>
            <table className="sh-table sh-open">
              <thead>
                <tr>
                  <th>{tr('Tender')}</th>
                  <th>{tr('Ministry')}</th>
                  <th>{tr('Stage')}</th>
                  <th>{tr('Main indicator')}</th>
                  <th className="r">{tr('IQD bn')}</th>
                  <th className="r">{tr('Score')}</th>
                </tr>
              </thead>
              <tbody>
                {OPEN.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <b>{t.title}</b>
                      <span className="mono en">{t.id}</span>
                    </td>
                    <td>{ministryById(t.ministry).short}</td>
                    <td>{t.id === HERO_ID && standing.stage ? standing.stage : t.stage}</td>
                    <td>{indicatorById(t.flags[0]).name}</td>
                    <td className="r num">{t.value.toFixed(1)}</td>
                    <td className="r">
                      <b className={`sh-score ${sevOf(t.score)}`}>{t.score}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="sh-note">{shown}</p>
          </section>

          <footer className="sh-foot">
            <span>{tr('Indicators mark a record for review. They do not establish wrongdoing.')}</span>
            <span className="num">{tr('Page {a} of {b}', { a: 1, b: 2 })}</span>
          </footer>
        </article>

        <article className="sheet" aria-label={tr('Page {a} of {b}', { a: 2, b: 2 })}>
          <header className="sh-run">
            <span>
              {tr('Republic of Iraq')} · {tr('Procurement integrity platform')}
            </span>
            <span>
              {tr('Weekly brief')} · {WEEK} · {tr('Restricted')}
            </span>
          </header>

          <section>
            <h3>
              {tr('Movement this week')}
              <small>{tr('against the week of 29 November')}</small>
            </h3>
            <div className="sh-moves">
              {weekMoves(session).map((m) => (
                <div key={m.k}>
                  {/* the change is its own isolated figure, so its sign stays with its digits in either direction */}
                  <span className="sh-move">
                    <b className="num">{m.v}</b>
                    {m.v !== m.last && (
                      <bdi className="en" dir="ltr">
                        {signed(m.v - m.last)}
                      </bdi>
                    )}
                  </span>
                  <span>{m.k}</span>
                  <small>{tr('last week {n}', { n: m.last })}</small>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3>
              {tr('Contract payments')}
              <small>{tr('{n} requests not released, {v}', { n: PAY.flagged, v: iqd(PAY.flaggedValue) })}</small>
            </h3>
            <table className="sh-table">
              <thead>
                <tr>
                  <th>{tr('Indicator')}</th>
                  <th>{tr('What it checks')}</th>
                  <th className="r">{tr('Requests')}</th>
                  <th className="r">{tr('IQD bn')}</th>
                </tr>
              </thead>
              <tbody>
                {CHECK_SPLIT.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <b>{indicatorById(c.id).name}</b>
                    </td>
                    <td>{indicatorById(c.id).what}</td>
                    <td className="r num">{c.n}</td>
                    <td className="r num">{c.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h3>
              {tr('Ministries')}
              <small>{tr('2026 to date, by risk index · {a} of {b} ranked', { a: RANKED_COUNT, b: MINISTRIES.length })}</small>
            </h3>
            <table className="sh-table sh-min">
              <thead>
                <tr>
                  <th className="c-n">{tr('No.')}</th>
                  <th>{tr('Ministry')}</th>
                  <th className="r">{tr('Monitored, IQD bn')}</th>
                  <th>{tr('Flagged, IQD bn')}</th>
                  <th className="r">{tr('Share')}</th>
                  <th className="r">{tr('Single bid')}</th>
                  <th className="r">{tr('Bidders')}</th>
                  <th className="r">{tr('Since Jan')}</th>
                  <th className="r">{tr('Coverage')}</th>
                  <th className="r">{tr('Index')}</th>
                </tr>
              </thead>
              <tbody>
                {[...RANKED, ...UNRANKED].map((m) => {
                  const d = m.trend[11] - m.trend[0];
                  const part = isPartial(m.id);
                  const rank = riskRank(m.id);
                  return (
                    <tr key={m.id} className={`${part ? 'is-part' : ''} ${m.id === UNRANKED[0]?.id ? 'sh-rule' : ''}`}>
                      <td className="c-n num">{rank ? rank.rank : '·'}</td>
                      <td>
                        <b>{m.short}</b>
                      </td>
                      <td className="r num">{fmtInt(m.value)}</td>
                      <td>
                        <span
                          className="sh-bar"
                          {...markProps<HTMLSpanElement>(tip, () => (
                            <>
                              <b>{m.short}</b>
                              <TipRow color="var(--gold)" label={tr('Flagged value')} value={iqd(m.flaggedValue)} on />
                              <TipRow label={tr('Of value monitored')} value={fmtPct(m.flaggedValue / m.value, 1)} />
                              <TipRow label={tr('Of all flagged value')} value={fmtPct(m.flaggedValue / TOTALS.flaggedValue)} />
                            </>
                          ), { role: 'img', label: `${m.short}: ${tr('Flagged value')} ${iqd(m.flaggedValue)}` })}
                        >
                          <i style={{ width: `${(m.flaggedValue / MAX_FLAGGED) * 100}%` }} />
                          <span className="num">{fmtInt(m.flaggedValue)}</span>
                        </span>
                      </td>
                      <td className="r num">{fmtPct(m.flaggedValue / m.value, 1)}</td>
                      <td className="r num">{m.singleBid}%</td>
                      <td className="r num">{m.avgBidders.toFixed(1)}</td>
                      <td className="r num">
                        <bdi className="en" dir="ltr">
                          {signed(d)}
                        </bdi>
                      </td>
                      <td className="r num sh-cov">
                        {fmtPct(coverageById(m.id))}
                        {part && <sup>†</sup>}
                      </td>
                      <td className="r">
                        <b className={`sh-score ${part ? 'part' : sevOf(m.risk)}`}>{m.risk}</b>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="sh-note">
              <b>†</b>{' '}
              {tr('Partial data: under {p} of the ministry\'s records have arrived. Its index is shown in grey, is not comparable with the others and is not ranked.', { p: fmtPct(COVERAGE_FLOOR) })}{' '}
              {tr('Risk index, 0 to 100')} = {INDEX_WEIGHTS.map((w) => `${w.k} ${w.w}%`).join(' · ')}. {tr('Used to prioritise review; it does not indicate fault.')}
            </p>
          </section>

          <section>
            <h3>{tr('Basis of this brief')}</h3>
            <ul className="sh-list">
              {NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>

          <section className="sh-sign">
            <div>
              <span>{tr('Drafted by')}</span>
              <b>{BRIEF_CREDIT.drafted}</b>
            </div>
            <div>
              <span>{tr('Checked by')}</span>
              <b>{BRIEF_CREDIT.checked}</b>
            </div>
            <div>
              <span>{tr('Approved by')}</span>
              <i />
            </div>
            <div>
              <span>{tr('Date')}</span>
              <i />
            </div>
          </section>

          <footer className="sh-foot">
            <span>{tr('Demonstration document. Not an official record. All figures, tenders and companies are synthetic.')}</span>
            <span className="num">{tr('Page {a} of {b}', { a: 2, b: 2 })}</span>
          </footer>
        </article>
      </main>
      {tip.el}
    </div>
  );
}
