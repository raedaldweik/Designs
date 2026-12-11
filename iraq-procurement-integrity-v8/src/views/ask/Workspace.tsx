import { useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { Seg } from '../../components/ui';
import { ANSWERS, GROUPS, type Answer, type AnswerId, type Lang } from '../../data/answers';
import { arCount } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { AnswerChart, DataTable } from './charts';
import { Exposure } from './Exposure';
import { asOf, AskNext, Links, SourceList, Strip, UI, WsPanel } from './parts';

/** "12 rows" · «12 صفاً» */
const rows = (n: number) => (AR ? arCount(n, 'صف واحد', 'صفان', 'صفوف', 'صفاً') : `${n} ${n === 1 ? 'row' : 'rows'}`);

/** The key under a chart: what each colour or line stands for. */
export function Key({ a }: { a: Answer }) {
  if (!a.chart.legend) return null;
  return (
    <div className="ak-key">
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
 * An answer as a workspace of panels: the answer and its headline figures across the top, the chart as the main
 * panel, the figures behind it as a table, and a column with the pages it leads to, its sources and what to ask
 * next. A table too wide to sit beside the chart is shown in the chart's panel instead, by a switch. The panels
 * arrive one after another when the answer is new (`build`), all at once otherwise.
 */
export function Workspace({ a, build, onAsk }: { a: Answer; build: boolean; onAsk: (id: AnswerId, lang?: Lang) => void }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  if (a.id === 'exposure') return <Exposure a={a} build={build} />;
  const kind = a.chart.spec.kind;
  const solo = !!a.table.wide;
  const table = solo && view === 'table';
  return (
    <div className={`ask-ws is-std is-${kind} ${solo ? 'is-solo' : ''} ${build ? 'is-build' : ''}`} data-tour="ask-workspace" role="region" aria-label={tr('Answer workspace')}>
      <Strip a={a} i={0} />
      <WsPanel i={1} area="act" className="ask-act" title={tr('Open in the platform')}>
        <Links a={a} />
      </WsPanel>
      <WsPanel
        i={2}
        area="main"
        className="ask-main"
        title={a.chart.title}
        sub={table ? rows(a.table.rows.length) : undefined}
        right={
          solo && (
            <Seg
              value={view}
              onChange={setView}
              label={tr('Show the figures as')}
              options={[
                { v: 'chart', label: tr('Chart') },
                { v: 'table', label: tr('Table') },
              ]}
            />
          )
        }
      >
        {table ? (
          <DataTable table={a.table} label={a.chart.title} />
        ) : (
          <>
            <Key a={a} />
            <div className={`ask-chart is-${kind}`}>
              <AnswerChart a={a} />
            </div>
            {a.chart.note && <p className="ask-note">{a.chart.note}</p>}
          </>
        )}
      </WsPanel>
      {!solo && (
        <WsPanel i={3} area="table" className="ask-tbl" title={tr('The figures')} sub={rows(a.table.rows.length)}>
          <DataTable table={a.table} label={a.chart.title} />
        </WsPanel>
      )}
      <WsPanel i={4} area="side" className="ask-side-p" title={tr('Sources')} sub={asOf()}>
        <div className="ask-side-in fit-scroll" tabIndex={0} role="region" aria-label={tr('Sources and questions to ask next')}>
          <SourceList a={a} />
          <AskNext ids={a.next} onAsk={onAsk} />
        </div>
      </WsPanel>
    </div>
  );
}

/** Shown when nothing in the data answers what was typed: what can be asked instead. Nothing is guessed. */
export function NoMatch({ build, onAsk }: { build: boolean; onAsk: (id: AnswerId, lang?: Lang) => void }) {
  return (
    <div className={`ask-ws is-none ${build ? 'is-build' : ''}`} role="region" aria-label={tr('Answer workspace')}>
      <WsPanel i={0} area="none" className="ask-none" title={tr('No match')}>
        <p className="ask-none-t">
          {tr('No answer to this from the platform’s data. Answers cover the 2026 investment budget, projects, tenders and suppliers of the 12 ministries, and nothing outside them is guessed. Questions that can be answered now:')}
        </p>
        <div className="ask-none-g fit-scroll">
          {GROUPS.map((g) => (
            <section key={g.id} aria-label={g.label}>
              <h3>{g.label}</h3>
              {ANSWERS.filter((x) => x.group === g.id).map((x) => (
                <button key={x.id} onClick={() => onAsk(x.id, UI)}>
                  <CornerDownLeft size={12} className="flip" />
                  <span>{x.q[UI]}</span>
                </button>
              ))}
            </section>
          ))}
        </div>
      </WsPanel>
    </div>
  );
}
