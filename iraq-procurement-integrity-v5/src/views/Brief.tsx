import { ArrowLeft, FileText, Printer } from 'lucide-react';
import { Emblem } from '../components/ministry';
import { LangButton, Rich } from '../components/ui';
import { CHECK_SPLIT, PAY } from '../data/contracts';
import { indicatorById } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { TENDERS } from '../data/tenders';
import { fmtInt, fmtPct, iqd, sevOf } from '../lib/format';
import { L, tr } from '../lib/i18n';

const WEEK = tr('Week of 6 December 2026');
const share = fmtPct(TOTALS.flaggedValue / TOTALS.value, 1);

const FIGS = [
  { k: tr('Contract value monitored'), v: iqd(TOTALS.value), n: tr('{n} tenders · 12 ministries', { n: fmtInt(TOTALS.tenders) }) },
  { k: tr('Flagged value'), v: iqd(TOTALS.flaggedValue), n: tr('{p} of value · {n} tenders', { p: share, n: fmtInt(TOTALS.flagged) }) },
  { k: tr('High-risk awards pending signature'), v: String(TOTALS.pausable), n: tr('Total value {v}', { v: iqd(TOTALS.pausableValue) }) },
  { k: tr('Value protected'), v: iqd(TOTALS.protectedValue), n: tr('Paused, re-tendered or repriced in 2026') },
];

const PARAS = [
  tr('Contract value monitored across 12 ministries in 2026 is **{v}**. Tenders with indicators account for **{f}**, or {p} of that value.', { v: iqd(TOTALS.value), f: iqd(TOTALS.flaggedValue), p: share }),
  tr('Highest priority: a **{v}** substation award at the Ministry of Electricity. The objection period closes in three days. A ten-day hold has been drafted and is pending officer approval.', { v: iqd(186.4) }),
  tr('The single-bid rate is rising at Transport and Electricity. Education and Higher Education continue to improve as more purchasing moves to open tender.'),
];

const DECISIONS = [
  { title: tr('Hold the Basra North substation award'), ministry: 'moe', why: L('IQD 186.4 bn · the objection period closes in three days', '186.4 مليار د.ع · تنتهي مدة الاعتراض خلال ثلاثة أيام'), by: L('12 Dec', '12 كانون الأول') },
  { title: tr('Re-benchmark imaging prices before signature'), ministry: 'moh', why: L('IQD 64.2 bn · unit prices 42% above comparable contracts', '64.2 مليار د.ع · أسعار الوحدات أعلى بـ42% من العقود المماثلة'), by: L('14 Dec', '14 كانون الأول') },
  { title: tr('Review repeat direct awards for dredging'), ministry: 'mot', why: L('IQD 41 bn · fourth consecutive direct award to one contractor', '41 مليار د.ع · رابع دعوة مباشرة متتالية للمقاول نفسه'), by: L('17 Dec', '17 كانون الأول') },
];

/** high-risk tenders that can still be held: not yet signed, a score of 70 or more, highest first */
const OPEN = TENDERS.filter((t) => t.preSignature && t.score >= 70).sort((a, b) => b.score - a.score);

/** what moved during the week; synthetic */
const MOVES = [
  { k: tr('New flagged tenders'), v: TOTALS.flaggedThisWeek },
  { k: tr('Cases opened'), v: 5 },
  { k: tr('Awards held'), v: 2 },
  { k: tr('Payments held'), v: 3 },
  { k: tr('Files referred to the Commission of Integrity'), v: 1 },
];

const NOTES = [
  tr('Scores run from 0 to 100. A score of 70 or more is high risk and 85 or more is critical.'),
  tr('An award can be held until the contract is signed, and a payment until it is released.'),
  tr('Sources: the tender and contract registers of the 12 ministries, payment requests, the company register and satellite imagery of 10 November.'),
];
const ROWS = [...MINISTRIES].sort((a, b) => b.risk - a.risk);
const MAX_FLAGGED = Math.max(...MINISTRIES.map((m) => m.flaggedValue));

/** The weekly brief as a document: two A4 pages on white, made to be printed or saved as a PDF. */
export function Brief({ onBack }: { onBack: () => void }) {
  return (
    <div className="brief">
      <aside className="brief-rail">
        <button className="btn ghost sm brief-back" onClick={onBack}>
          <ArrowLeft size={14} className="flip" /> {tr('Analytics')}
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
            <dt>{tr('Drafted by')}</dt>
            <dd>{L('Case Writer', 'محرّر الملف')}</dd>
          </div>
          <div>
            <dt>{tr('Checked by')}</dt>
            <dd>{tr('R. A., duty officer')}</dd>
          </div>
          <div>
            <dt>{tr('Figures as of')}</dt>
            <dd>{tr('9 December 2026, 06:00')}</dd>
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
              <span>{tr('Brief {a} of {b}', { a: 49, b: 2026 })}</span>
            </div>
          </header>
          <p className="sh-demo">{tr('Demonstration document. Not an official record. All figures, tenders and companies are synthetic.')}</p>

          <h2 className="sh-title">{tr('{a} new flagged tenders this week, {b} high-risk awards pending signature', { a: TOTALS.flaggedThisWeek, b: TOTALS.pausable })}</h2>

          <div className="sh-figs">
            {FIGS.map((f) => (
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
              {PARAS.map((p, i) => (
                <p key={i}>
                  <Rich text={p} />
                </p>
              ))}
            </div>
          </section>

          <section>
            <h3>{tr('Decisions due this week')}</h3>
            <table className="sh-table">
              <thead>
                <tr>
                  <th className="c-n">{tr('No.')}</th>
                  <th>{tr('Decision')}</th>
                  <th>{tr('Ministry')}</th>
                  <th>{tr('Basis')}</th>
                  <th className="r">{tr('Due')}</th>
                </tr>
              </thead>
              <tbody>
                {DECISIONS.map((d, i) => (
                  <tr key={d.title}>
                    <td className="c-n num">{i + 1}</td>
                    <td>
                      <b>{d.title}</b>
                    </td>
                    <td>{ministryById(d.ministry).short}</td>
                    <td>{d.why}</td>
                    <td className="r nw">{d.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h3>
              {tr('Tenders not yet signed')}
              <small>{tr('score of 70 or more; each can still be held')}</small>
            </h3>
            <table className="sh-table">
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
                      <span className="mono">{t.id}</span>
                    </td>
                    <td>{ministryById(t.ministry).short}</td>
                    <td>{t.stage}</td>
                    <td>{indicatorById(t.flags[0]).name}</td>
                    <td className="r num">{t.value.toFixed(1)}</td>
                    <td className="r">
                      <b className={`sh-score ${sevOf(t.score)}`}>{t.score}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
              {tr('Weekly brief')} · {WEEK}
            </span>
          </header>

          <section>
            <h3>{tr('Movement this week')}</h3>
            <div className="sh-moves">
              {MOVES.map((m) => (
                <div key={m.k}>
                  <b className="num">{m.v}</b>
                  <span>{m.k}</span>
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
              <small>{tr('2026 to date, by risk index')}</small>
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
                  <th className="r">{tr('12 months')}</th>
                  <th className="r">{tr('Index')}</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((m, i) => {
                  const d = m.trend[11] - m.trend[0];
                  return (
                    <tr key={m.id}>
                      <td className="c-n num">{i + 1}</td>
                      <td>
                        <b>{m.short}</b>
                      </td>
                      <td className="r num">{fmtInt(m.value)}</td>
                      <td>
                        <span className="sh-bar">
                          <i style={{ width: `${(m.flaggedValue / MAX_FLAGGED) * 100}%` }} />
                          <span className="num">{fmtInt(m.flaggedValue)}</span>
                        </span>
                      </td>
                      <td className="r num">{fmtPct(m.flaggedValue / m.value, 1)}</td>
                      <td className="r num">{m.singleBid}%</td>
                      <td className="r num">{m.avgBidders.toFixed(1)}</td>
                      <td className="r num">
                        {d > 0 ? '+' : d < 0 ? '−' : ''}
                        {Math.abs(d)}
                      </td>
                      <td className="r">
                        <b className={`sh-score ${sevOf(m.risk)}`}>{m.risk}</b>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="sh-note">{tr('The index combines indicator rate, flagged value and competition measures. It is used to prioritise review and does not indicate fault.')}</p>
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
              <b>{L('Case Writer, with Gemini', 'محرّر الملف، باستخدام Gemini')}</b>
            </div>
            <div>
              <span>{tr('Checked by')}</span>
              <b>{tr('R. A., duty officer')}</b>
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
    </div>
  );
}
