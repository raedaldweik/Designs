import { useState } from 'react';
import { CornerDownLeft, Info, LockKeyhole, Sparkles } from 'lucide-react';
import { Seg } from '../../components/ui';
import { ALL_ACCESS_STEP, ANSWERS, answerById, askedIn, GROUPS, type Answer, type AnswerId, type Lang } from '../../data/answers';
import { arCount } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { AnswerChart, DataTable } from './charts';
import { askedTag, asOf, Cited, Head, Links, langName, Slot, SourceList, Tile, Trace, UI, type TraceStep } from './parts';
import type { Playback } from './usePlayback';

/** "12 rows" · «12 صفاً» */
const rows = (n: number) => (AR ? arCount(n, 'صف واحد', 'صفّان', 'صفوف', 'صفاً') : `${n} ${n === 1 ? 'row' : 'rows'}`);

/** the steps of an answer from the library: the question read, what was done, the access check */
export const stepsOf = (a: Answer, lang: Lang) => [tr('Understood the question, asked {lang}, as: {q}.', { lang: langName(lang), q: a.intent }), ...a.steps, a.access ?? ALL_ACCESS_STEP];
export const STEP_MS_STD = 620;

/** The key under a chart: what each colour or line stands for. */
function Key({ a }: { a: Answer }) {
  if (!a.chart.legend) return null;
  return (
    <div className="ak-key ak9-key-std">
      {a.chart.legend.map((l) => (
        <span key={l.label}>
          <i className={l.dashed ? 'line dashed' : l.dot ? 'dot' : l.box ? 'box' : 'line'} style={{ color: l.color }} />
          {l.label}
        </span>
      ))}
    </div>
  );
}

/**
 * An answer from the library as a workspace: how it was answered on the start side, with its sources and the pages
 * it leads to; across the rest, the answer and its figures on glass, then the chart and the table behind it. Each part
 * arrives as the step that makes it is done.
 */
export function Workspace({ a, pb, lang }: { a: Answer; pb: Playback; lang: Lang }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const kind = a.chart.spec.kind;
  const solo = !!a.table.wide;
  const table = solo && view === 'table';
  const list = stepsOf(a, lang);
  const n = list.length;
  const steps: TraceStep[] = list.map((s) => ({ title: s }));
  return (
    <div className={`ak9-ws is-std is-${kind} ${solo ? 'is-solo' : ''}`} data-tour="ask-workspace" role="region" aria-label={tr('Answer workspace')}>
      <Trace
        steps={steps}
        pb={pb}
        start={null}
        foot={
          pb.done ? (
            <div className="ak9-trace-more">
              <h3>{tr('Sources')}</h3>
              <SourceList a={a} />
              <p className="ak9-asof">{asOf()}</p>
              <h3>{tr('Open in the platform')}</h3>
              <Links a={a} />
            </div>
          ) : (
            <>
              <LockKeyhole size={14} aria-hidden="true" />
              <span>{tr('Answered under your access, from the governed data.')}</span>
            </>
          )
        }
      />

      <Slot show={pb.done} area="top" n={n} name={tr('Answer')} className="ak9-top" label={tr('Answer')}>
        <div className="glass ak9-lead">
          <p className="ak9-say">
            <Cited text={a.lead ?? a.text} />
          </p>
          {a.caveat && (
            <p className="ak9-caveat">
              <Info size={13} aria-hidden="true" />
              <span>{a.caveat}</span>
            </p>
          )}
        </div>
        <div className={`ak9-tiles n${a.figures.length}`}>
          {a.figures.map((f, i) => (
            <Tile key={f.label} f={f} i={i} />
          ))}
        </div>
      </Slot>

      <Slot show={pb.has(n - 3)} area="chart" n={n - 2} name={tr('Chart')} className={`panel ak9-chart is-${kind}`} label={a.chart.title}>
        <Head
          title={a.chart.title}
          sub={table ? rows(a.table.rows.length) : undefined}
          end={
            solo ? (
              <Seg
                value={view}
                onChange={setView}
                label={tr('Show the figures as')}
                options={[
                  { v: 'chart', label: tr('Chart') },
                  { v: 'table', label: tr('Table') },
                ]}
              />
            ) : (
              <Key a={a} />
            )
          }
        />
        {table ? (
          <DataTable table={a.table} label={a.chart.title} />
        ) : (
          <>
            {solo && <Key a={a} />}
            <div className={`ask-chart ak9-chart-in is-${kind}`}>
              <AnswerChart a={a} />
            </div>
            {a.chart.note && <p className="ak9-note">{a.chart.note}</p>}
          </>
        )}
      </Slot>
      {!solo && (
        <Slot show={pb.has(n - 2)} area="table" n={n - 1} name={tr('The figures')} className="panel ak9-table" label={tr('The figures')}>
          <Head title={tr('The figures')} sub={rows(a.table.rows.length)} />
          <DataTable table={a.table} label={a.chart.title} />
        </Slot>
      )}
    </div>
  );
}

/** Every question the platform can answer in this build, by topic, with the lead question first. */
export function Library({ onAsk }: { onAsk: (id: AnswerId, lang?: Lang) => void }) {
  const lead = answerById('imaging')!;
  return (
    <div className="ak9-lib" role="region" aria-label={tr('All questions')}>
      <section className="panel raised ak9-lib-lead">
        <span className="ak9-lib-k">
          <Sparkles size={14} aria-hidden="true" />
          {tr('Start with this question')}
        </span>
        <button type="button" className="ak9-lib-q" onClick={() => onAsk(lead.id, 'ar')}>
          <span lang="ar" dir="rtl">
            {lead.q.ar}
          </span>
          {UI === 'en' && <small>{lead.q.en}</small>}
        </button>
        <p>{tr('The answer assembles step by step: the question read, the tables chosen, the SQL, the query run, the chart and the answer, with its sources.')}</p>
      </section>
      {GROUPS.map((g) => (
        <section key={g.id} className="panel ak9-lib-g">
          <h2>{g.label}</h2>
          <ul className="fit-scroll">
            {ANSWERS.filter((x) => x.group === g.id && x.id !== 'imaging').map((x) => {
              const l = askedIn(x.id);
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => onAsk(x.id, l)}>
                    <CornerDownLeft size={13} className="flip" aria-hidden="true" />
                    <span>
                      <span lang={l} dir={l === 'ar' ? 'rtl' : 'ltr'}>
                        {x.q[l]}
                      </span>
                      {l !== UI && <small className="ak9-tag">{askedTag(l)}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Shown when nothing in the data answers what was typed: what can be asked instead. Nothing is guessed. */
export function NoMatch({ onAsk }: { onAsk: (id: AnswerId, lang?: Lang) => void }) {
  return (
    <div className="ak9-none-w">
      <section className="panel ak9-none" role="status">
        <Head title={tr('No match')} />
        <p>
          {tr('No answer to this from the platform’s data. Answers cover the 2026 investment budget, projects, tenders and suppliers of the 12 ministries, and nothing outside them is guessed. Questions that can be answered now:')}
        </p>
      </section>
      <Library onAsk={onAsk} />
    </div>
  );
}
