import { useState, type CSSProperties } from 'react';
import { ArrowRight, Bot, FileText, LockKeyhole, Network, ScrollText } from 'lucide-react';
import { Seg } from '../../components/ui';
import { Tech } from '../../components/tech';
import type { Answer, Lang, RangeSpec } from '../../data/answers';
import { COMPARABLES, LINES, PRICE_BASIS, T1162 } from '../../data/imaging';
import { arCount } from '../../lib/format';
import { AR, L, tr } from '../../lib/i18n';
import { AGENT, CITES, ENTITIES, HANDOFFS, JOB, Q1_ROWS, QUERIES } from './imagingRun';
import { asOf, Cited, GoLink, Head, Slot, Tile, Trace, type TraceStep } from './parts';
import { RangeChart, RangeKey } from './RangeChart';
import { useShort, type Playback } from './usePlayback';

const b2 = (v: number) => v.toFixed(2);
const b1 = (v: number) => v.toFixed(1);
/** "14 rows" · «14 صفاً» */
const rowsOf = (n: number) => (AR ? arCount(n, 'صف واحد', 'صفّان', 'صفوف', 'صفاً') : `${n} ${n === 1 ? 'row' : 'rows'}`);
const mbOf = (n: number) => (AR ? `${n} ميغابايت` : `${n} MB`);
const secOf = (n: number) => (AR ? `${n.toFixed(1)} ثانية` : `${n.toFixed(1)} s`);
const MB_U = AR ? 'ميغابايت' : 'MB';
const S_U = AR ? 'ثانية' : 's';
const HAND_ICON = [Bot, ScrollText, FileText, Network];

/** the step names, also used by the slots that wait for them */
export const STEP_NAMES = () => [tr('Question understood'), tr('Tables chosen'), tr('SQL written'), tr('Query run'), tr('Chart drawn'), tr('Answer written')];

/** SQL with its keywords set apart, the way a console shows it */
const KW = /\b(WITH|AS|SELECT|FROM|WHERE|AND|IN|GROUP BY|ORDER BY|JOIN|USING|DESC|NULL|IF|MAX|MIN|ROUND|COUNT|DISTINCT|APPROX_QUANTILES|OFFSET|EXTRACT|YEAR|ANY_VALUE)\b/g;
function Sql({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => {
        const c = line.indexOf('--');
        const code = c >= 0 ? line.slice(0, c) : line;
        const bits = code.split(/('[^']*'|`[^`]*`)/g);
        return (
          <span key={i} className="ak9-sql-l">
            {bits.map((b, j) =>
              /^['`]/.test(b) ? (
                <span key={j} className="s">
                  {b}
                </span>
              ) : (
                <span key={j} dangerouslySetInnerHTML={{ __html: b.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(KW, '<em>$1</em>') }} />
              ),
            )}
            {c >= 0 && <span className="c">{line.slice(c)}</span>}
            {'\n'}
          </span>
        );
      })}
    </>
  );
}

/** Step 3: the SQL, one tab a query. While the step runs, the first query is written line by line. */
function SqlDetail({ local, active }: { local: number; active: boolean }) {
  const [q, setQ] = useState(0);
  const cur = active ? QUERIES[0] : QUERIES[q];
  // shown with the alignment spaces taken out and the indent capped, so it reads in a narrow column; the query is the same
  const lines = cur.sql.split('\n').map((l) => l.replace(/(\S) {2,}/g, '$1 ').replace(/^ {5,}/, '    '));
  const shown = (active ? lines.slice(0, Math.max(1, Math.ceil(local * lines.length))) : lines).join('\n');
  return (
    <div className="ak9-sqlbox">
      <div className="ak9-sqltabs" role="group" aria-label={tr('Queries')}>
        {QUERIES.map((x, k) => (
          <button key={x.id} type="button" aria-pressed={(active ? 0 : q) === k} onClick={() => setQ(k)} disabled={active}>
            <span className="num">{k + 1}</span>
            {x.title}
          </button>
        ))}
      </div>
      <pre className="ak9-sql" dir="ltr" tabIndex={0} aria-label={tr('SQL, query {n}', { n: (active ? 0 : q) + 1 })}>
        <code>
          <Sql text={shown} />
        </code>
      </pre>
    </div>
  );
}

/** Step 4: the BigQuery jobs and what the first returned. The counters run up while the step plays. */
function RunDetail({ local, active }: { local: number; active: boolean }) {
  const k = active ? local : 1;
  const nDone = active ? Math.floor(local * QUERIES.length) : QUERIES.length;
  return (
    <div className="ak9-run">
      <Tech name="BigQuery" state="prepared" compact />
      <dl className="ak9-run-stats">
        <div>
          <dt>{tr('Rows returned')}</dt>
          <dd className="num">{Math.round(JOB.rows * k)}</dd>
        </div>
        <div>
          <dt>{tr('Bytes processed')}</dt>
          <dd className="num">
            {k < 1 ? Math.round(JOB.mb * k) : JOB.mb}
            <small>{MB_U}</small>
          </dd>
        </div>
        <div>
          <dt>{tr('Duration')}</dt>
          <dd className="num">
            {(JOB.s * k).toFixed(1)}
            <small>{S_U}</small>
          </dd>
        </div>
      </dl>
      <table className="ak9-jobs">
        <caption className="vh">{tr('Jobs')}</caption>
        <tbody>
          {QUERIES.map((x, i) => (
            <tr key={x.id} className={i < nDone ? '' : 'is-wait'}>
              <th scope="row">
                <span className="num">{i + 1}</span> {x.title}
              </th>
              <td className="num">{rowsOf(x.rows)}</td>
              <td className="num">
                {x.mb}
                <small>{MB_U}</small>
              </td>
              <td className="num">
                {x.s.toFixed(1)}
                <small>{S_U}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ak9-result" dir="ltr" tabIndex={0} role="region" aria-label={tr('Result of query 1')}>
        <table>
          <thead>
            <tr>
              <th>item_code</th>
              <th>quantity</th>
              <th>bid_price</th>
              <th>median_price</th>
              <th>pct_above</th>
              <th>contracts</th>
            </tr>
          </thead>
          <tbody>
            {Q1_ROWS.map((r) => (
              <tr key={r.code}>
                <td>{r.code}</td>
                <td>{r.qty}</td>
                <td>{b2(r.bid)}</td>
                <td>{b2(r.median)}</td>
                <td>{r.pct}</td>
                <td>{r.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>{tr('Prices in IQD bn a unit')}</small>
      </div>
      <p className="ak9-d-note">
        {tr('Project {p}, region {r}.', { p: JOB.project, r: JOB.where })}
      </p>
    </div>
  );
}

/** The comparable contracts, as the third query returned them, with the median and the bid under them. */
function Contracts({ a }: { a: Answer }) {
  return (
    <div className="ak9-tbl fit-scroll" tabIndex={0} role="region" aria-label={tr('Table')}>
      <table>
        <thead>
          <tr>
            {a.table.head.map((h, i) => (
              <th key={i} scope="col" className={i > 1 ? 'is-n' : ''}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARABLES.map((c) => (
            <tr key={c.id}>
              <th scope="row">
                <code dir="ltr">{c.id}</code>
              </th>
              <td>{c.buyer}</td>
              <td className="is-n num">{c.year}</td>
              <td className={`is-n num ${c.mri === null ? 'is-none' : ''}`}>{c.mri === null ? '—' : b2(c.mri)}</td>
              <td className={`is-n num ${c.ct === null ? 'is-none' : ''}`}>{c.ct === null ? '—' : b2(c.ct)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              {tr('Median, 7 contracts each')}
            </th>
            <td className="is-n num">{b2(LINES[0].median)}</td>
            <td className="is-n num">{b2(LINES[1].median)}</td>
          </tr>
          <tr className="is-bid">
            <th scope="row" colSpan={3}>
              {tr('The bid in T-1162')}
            </th>
            <td className="is-n num">{b2(LINES[0].unit)}</td>
            <td className="is-n num">{b2(LINES[1].unit)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/**
 * The lead answer as an analytical workspace. On the start side, how it was answered: the question read, the tables
 * chosen, the SQL, the jobs. Across the rest, what came back, each part arriving as the step that makes it completes:
 * the comparable contracts after the query, the chart, then the headline figures and the answer with its citations.
 */
export function ImagingWorkspace({ a, pb, lang }: { a: Answer; pb: Playback; lang: Lang }) {
  const [say, setSay] = useState<Lang>(lang);
  const short = useShort();
  // on a short window the chart and the contracts share a panel: it shows what the playback last produced until
  // the officer picks
  const [pick, setPick] = useState<'chart' | 'table' | null>(null);
  const ev = pick ?? (pb.has(4) ? 'chart' : 'table');
  const names = STEP_NAMES();
  const spec = a.chart.spec as RangeSpec;

  const steps: TraceStep[] = [
    {
      title: names[0],
      summary: AR ? `${ENTITIES.length} عبارات` : `${ENTITIES.length} terms`,
      detail: (local, active) => (
        <div className="ak9-ents">
          <Tech name="Gemini" state="simulated" compact />
          <ul>
            {ENTITIES.map((e, i) => (
              <li key={e.id} className={active && local < (i + 0.4) / ENTITIES.length ? 'is-wait' : ''}>
                <span className="ak9-ent-p" lang="ar" dir="rtl">
                  {e.phrase}
                </span>
                <ArrowRight size={12} className="flip" aria-hidden="true" />
                <span className="ak9-ent-v">
                  {e.code ? <code dir="ltr">{e.code}</code> : <span>{e.as}</span>}
                  {!AR && <small>{e.gloss}</small>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      title: names[1],
      summary: AR ? 'جدولان من 5' : '2 of 5 tables',
      detail: (local, active) => (
        <div className="ak9-tables">
          <p className="ak9-d-note">
            <Tech name="Conversational Analytics API" state="simulated" compact />
            <span>
              {tr('Data agent')}: <b>{AGENT.name}</b>
            </span>
          </p>
          <ul>
            {AGENT.tables.map((t, i) => {
              const on = !!t.used && (!active || local > (i - 1) / AGENT.tables.length);
              return (
                <li key={t.name} className={on ? 'is-on' : ''}>
                  <code dir="ltr">{t.name}</code>
                  <small>{on ? t.used : t.holds}</small>
                </li>
              );
            })}
          </ul>
          <p className="ak9-d-sub">
            <code dir="ltr">{AGENT.dataset}</code> · {AGENT.withheld}
          </p>
        </div>
      ),
    },
    {
      title: names[2],
      summary: AR ? '3 استعلامات' : '3 queries',
      detail: (local, active) => <SqlDetail local={local} active={active} />,
    },
    {
      title: names[3],
      // the Arabic units are longer, so the summary there leaves the bytes to the detail
      summary: <span className="num">{AR ? `${rowsOf(JOB.rows)} · ${JOB.s.toFixed(1)} ث` : `${rowsOf(JOB.rows)} · ${mbOf(JOB.mb)} · ${secOf(JOB.s)}`}</span>,
      detail: (local, active) => <RunDetail local={local} active={active} />,
    },
    {
      title: names[4],
      summary: AR ? `${LINES.length} فقرات` : `${LINES.length} price lines`,
      detail: () => (
        <p className="ak9-d-text">
          {tr('Dot and range: each line of the price schedule as a percentage of the comparable median. The range shows where the comparable contracts priced the same configuration.')}
        </p>
      ),
    },
    {
      title: names[5],
      summary: lang === 'ar' ? tr('In Arabic, 2 sources') : tr('In English, 2 sources'),
      detail: () => (
        <div className="ak9-d-text">
          <Tech name="Gemini" state="simulated" compact />
          <p>{tr('Written in the language of the question. Every figure in it is read from the query results, and each sentence cites its table.')}</p>
        </div>
      ),
    },
  ];

  const text = a.say ? a.say[say] : a.text;
  return (
    <div className="ak9-ws is-imaging" data-tour="ask-workspace" role="region" aria-label={tr('Answer workspace')}>
      <Trace
        steps={steps}
        pb={pb}
        start={2}
        fill
        foot={
          <>
            <LockKeyhole size={14} aria-hidden="true" />
            <span className="ak9-long">
              {tr('Data agent: {n} tables.', { n: AGENT.tables.length })} {AGENT.access}
            </span>
            <span className="ak9-short" title={AGENT.access}>
              {tr('Row-level security: all 12 ministries')}
            </span>
          </>
        }
      />

      <Slot show={pb.has(5)} area="tiles" n={6} name={names[5]} className="ak9-tiles" label={tr('Headline figures')}>
        {a.figures.map((f, i) => (
          <Tile key={f.label} f={f} i={i} lead={i === 0} />
        ))}
      </Slot>

      {short ? (
        <Slot show={pb.has(3)} area="evidence" n={4} name={names[3]} className="panel ak9-chart ak9-table" label={ev === 'chart' ? a.chart.title : tr('Comparable contracts')}>
          <Head
            title={ev === 'chart' ? a.chart.title : tr('Comparable contracts')}
            sub={ev === 'table' ? (AR ? `${COMPARABLES.length} صفوف · الاستعلام 3` : `${COMPARABLES.length} rows · query 3`) : undefined}
            end={
              pb.has(4) && (
                <Seg
                  value={ev}
                  onChange={setPick}
                  label={tr('Show')}
                  options={[
                    { v: 'chart', label: tr('Chart') },
                    { v: 'table', label: tr('Contracts') },
                  ]}
                />
              )
            }
          />
          {ev === 'chart' ? (
            <>
              <RangeKey />
              <RangeChart spec={spec} />
            </>
          ) : (
            <Contracts a={a} />
          )}
        </Slot>
      ) : (
        <>
          <Slot show={pb.has(4)} area="chart" n={5} name={names[4]} className="panel ak9-chart" label={a.chart.title}>
            <Head title={a.chart.title} end={<RangeKey />} />
            <RangeChart spec={spec} />
            <p className="ak9-note">{PRICE_BASIS}</p>
          </Slot>
          <Slot show={pb.has(3)} area="table" n={4} name={names[3]} className="panel ak9-table" label={tr('Comparable contracts')}>
            <Head title={tr('Comparable contracts')} sub={AR ? `${COMPARABLES.length} صفوف · الاستعلام 3` : `${COMPARABLES.length} rows · query 3`} />
            <Contracts a={a} />
          </Slot>
        </>
      )}

      <Slot show={pb.has(5)} area="answer" n={6} name={names[5]} className="glass ak9-answer" label={tr('Answer')}>
        <Head
          title={tr('Answer')}
          end={
            <Seg
              value={say}
              onChange={setSay}
              label={tr('Language of the answer')}
              options={[
                { v: 'ar', label: <span lang="ar">العربية</span> },
                { v: 'en', label: <span lang="en">English</span> },
              ]}
            />
          }
        />
        <div className="ak9-answer-b fit-scroll">
          <p className="ak9-say" lang={say} dir={say === 'ar' ? 'rtl' : 'ltr'}>
            <Cited text={text} />
          </p>
          <ol className="ak9-cites" aria-label={tr('Sources')}>
            {CITES.map((c) => (
              <li key={c.n}>
                <i className="num" aria-hidden="true">
                  {c.n}
                </i>
                <span>
                  <code dir="ltr">{c.table}</code>
                  <b>{c.title}</b>
                  <small>{c.note}</small>
                </span>
              </li>
            ))}
          </ol>
          <p className="ak9-asof">{asOf()}</p>
        </div>
      </Slot>

      <Slot show={pb.has(5)} area="next" n={6} name={names[5]} className="panel ak9-hand" label={tr('Next steps')}>
        <Head title={tr('Next steps')} sub={L(`signature planned for ${T1162.dates.signature}`, `التوقيع مقرر في ${T1162.dates.signature}`)} />
        <ul>
          {HANDOFFS.map((h, i) => {
            const I = HAND_ICON[i];
            return (
              <li key={h.label} style={{ '--i': i } as CSSProperties}>
                <GoLink to={h.to} className={`ak9-hand-b ${h.primary ? 'is-primary' : ''}`}>
                  <I size={16} aria-hidden="true" />
                  <span>
                    <b>{h.label}</b>
                    <small>{h.sub}</small>
                  </span>
                  <ArrowRight size={14} className="flip" aria-hidden="true" />
                </GoLink>
              </li>
            );
          })}
        </ul>
      </Slot>
    </div>
  );
}
