import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, Copy, CornerDownLeft, Database, LoaderCircle, RotateCcw, Sparkles } from 'lucide-react';
import { Seg } from '../../components/ui';
import { Tech } from '../../components/tech';
import { answerById, type Lang } from '../../data/answers';
import { tr } from '../../lib/i18n';
import { Bars, Cash, DataTable, Gap, Graphs, SchoolMap, Trend } from '../ask/charts';
import { ENTITIES, Q_PARTS } from '../ask/imagingRun';
import { askedTag, asOf, GoLink, Tile, UI } from '../ask/parts';
import { RangeChart, RangeKey } from '../ask/RangeChart';
import { usePlayback } from '../ask/usePlayback';
import type { ChatChart, Follow, Reply } from './engine';
import { Lines } from './Lines';
import { settle, type BotTurn, type UserTurn } from './store';

/* ───────────────────────── the question ───────────────────────── */

export function UserMessage({ turn, initials }: { turn: UserTurn; initials: string }) {
  const a = turn.id ? answerById(turn.id) : null;
  const marked = a?.id === 'imaging' && turn.text === a.q.ar;
  // what it was read as, where it was asked in the other language
  const reading = a && turn.lang !== UI ? a.q[UI] : null;
  return (
    <article className="ch-msg is-user" aria-label={tr('Your question')}>
      <div className="ch-user">
        <p className="ch-bubble" lang={turn.lang} dir={turn.lang === 'ar' ? 'rtl' : 'ltr'}>
          {marked
            ? Q_PARTS.map((p, i) =>
                p.e ? (
                  <mark key={i} className="ch-ent" title={ENTITIES.find((e) => e.id === p.e)?.gloss}>
                    {p.t}
                  </mark>
                ) : (
                  <span key={i}>{p.t}</span>
                ),
              )
            : turn.text}
        </p>
        {turn.lang !== UI && (
          <p className="ch-read">
            <span className="ch-tag">{askedTag(turn.lang)}</span>
            {reading && (
              <>
                <em>{UI === 'en' ? tr('English reading') : tr('Read as')}</em>{' '}
                <span lang={UI} dir={UI === 'ar' ? 'rtl' : 'ltr'}>
                  {reading}
                </span>
              </>
            )}
          </p>
        )}
      </div>
      <span className="ch-ava is-user" aria-hidden="true">
        {initials}
      </span>
    </article>
  );
}

/* ───────────────────────── the answer ───────────────────────── */

const plain = (s: string) => s.replace(/\*\*|\[\d\]/g, '');

/** the answer written out: **bold** spans and [n] citations, revealed up to `upto` characters as it is written */
function Written({ text, upto }: { text: string; upto: number }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\d\])/g).filter(Boolean);
  let left = upto;
  const out: ReactNode[] = [];
  for (let i = 0; i < parts.length && left > 0; i++) {
    const s = parts[i];
    const c = /^\[(\d)\]$/.exec(s);
    if (c) {
      out.push(
        <sup key={i} className="ch-cite">
          <span className="vh">{tr('source')} </span>
          {c[1]}
        </sup>,
      );
      continue;
    }
    const bold = s.startsWith('**');
    const body = bold ? s.slice(2, -2) : s;
    const shown = body.slice(0, left);
    left -= body.length;
    out.push(bold ? <b key={i}>{shown}</b> : <span key={i}>{shown}</span>);
  }
  return <>{out}</>;
}

export function BotMessage({ turn, last, onAsk }: { turn: BotTurn; last: boolean; onAsk: (f: Follow) => void }) {
  const r = turn.reply;
  const lead = r.id === 'imaging';
  const S = r.steps.length;
  const durs = useMemo(() => [...r.steps.map(() => (r.kind === 'note' ? 300 : lead ? 760 : 520)), lead ? 2200 : 1500, 500], [r, lead]);
  const pb = usePlayback(durs, turn.fresh);
  const [lang, setLang] = useState<Lang>(r.say ? turn.lang : UI);
  const text = r.say?.[lang] ?? r.text;
  const writing = pb.step === S;
  const written = pb.step > S;
  const upto = written ? text.length : writing ? Math.round(text.length * pb.local) : 0;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (pb.done) settle(turn.k);
  }, [pb.done, turn.k]);

  const copy = () => {
    navigator.clipboard?.writeText(plain(text)).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  };

  return (
    <article className={`ch-msg is-bot ${pb.done ? 'is-done' : 'is-working'}`} aria-label={tr('Answer')} aria-busy={!pb.done}>
      <span className="ch-ava is-bot" aria-hidden="true">
        <Sparkles size={15} />
      </span>
      <div className="ch-body">
        {r.kind === 'answer' && <Thinking r={r} step={Math.min(pb.step, S)} done={pb.step >= S} lead={lead} />}

        {(writing || written) && (
          <div className="ch-answer">
            {r.say && written && (
              <div className="ch-lang">
                <Seg
                  value={lang}
                  onChange={setLang}
                  label={tr('Language of the answer')}
                  options={[
                    { v: 'ar', label: 'العربية' },
                    { v: 'en', label: 'English' },
                  ]}
                />
              </div>
            )}
            <p className="ch-text" lang={r.say ? lang : UI} dir={(r.say ? lang : UI) === 'ar' ? 'rtl' : 'ltr'}>
              <Written text={text} upto={upto} />
              {writing && <i className="ch-caret" aria-hidden="true" />}
            </p>
          </div>
        )}

        {written && r.figures && r.figures.length > 0 && (
          <div className="ch-figs">
            {r.figures.map((f, i) => (
              <Tile key={f.label} f={f} i={i} lead={i === 0} />
            ))}
          </div>
        )}

        {written && (r.chart || r.table) && <ChartCard r={r} />}

        {pb.done && r.caveat && <p className="ch-caveat">{r.caveat}</p>}

        {pb.done && r.cites.length > 0 && (
          <section className="ch-sources" aria-label={tr('Sources')}>
            <h3>{tr('Sources')}</h3>
            <ol>
              {r.cites.map((c) => (
                <li key={c.n}>
                  <span className="ch-src-n" aria-hidden="true">
                    {c.n}
                  </span>
                  <span>
                    {c.table && <code>{c.table}</code>}
                    <b>{c.name}</b>
                    <small>{c.note}</small>
                  </span>
                </li>
              ))}
            </ol>
            <p className="ch-asof">{asOf()}</p>
          </section>
        )}

        {pb.done && r.actions.length > 0 && (
          <div className={`ch-actions ${r.actions.some((x) => x.sub) ? 'is-cards' : ''}`}>
            {r.actions.map((x, i) => (
              <GoLink key={x.label} to={x.to} className={`ch-act ${x.primary || (i === 0 && !r.actions.some((y) => y.primary)) ? 'is-primary' : ''}`}>
                <span>
                  <b>{x.label}</b>
                  {x.sub && <small>{x.sub}</small>}
                </span>
                <ArrowRight size={14} className="flip" aria-hidden="true" />
              </GoLink>
            ))}
          </div>
        )}

        {pb.done && (
          <div className="ch-tools">
            <button type="button" className="ch-tool" onClick={copy} aria-label={tr('Copy the answer')}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? tr('Answer copied') : tr('Copy')}</span>
            </button>
            {r.kind === 'answer' && (
              <button type="button" className="ch-tool" onClick={pb.replay} aria-label={tr('Replay how it was answered')}>
                <RotateCcw size={14} />
                <span>{tr('Replay')}</span>
              </button>
            )}
          </div>
        )}

        {pb.done && last && r.follow.length > 0 && (
          <div className="ch-follow" role="group" aria-label={tr('Ask next')}>
            {r.follow.map((f) => {
              const body = (
                <>
                  {f.to ? <ArrowRight size={13} className="flip" aria-hidden="true" /> : <CornerDownLeft size={13} className="flip" aria-hidden="true" />}
                  <span lang={f.lang} dir={f.lang === 'ar' ? 'rtl' : 'ltr'}>
                    {f.text}
                  </span>
                  {f.where && <small>{f.where}</small>}
                </>
              );
              return f.to ? (
                <GoLink key={f.text} to={f.to} className="ch-chip is-go">
                  {body}
                </GoLink>
              ) : (
                <button key={f.text} type="button" className="ch-chip" onClick={() => onAsk(f)}>
                  {body}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {pb.done && (
        <p className="vh" aria-live="polite">
          {tr('Answer')}: {plain(text)}
        </p>
      )}
    </article>
  );
}

/* ───────────────────────── how it was answered ───────────────────────── */

function Thinking({ r, step, done, lead }: { r: Reply; step: number; done: boolean; lead: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(0);
  const rows = r.sql.reduce((a, x) => a + x.rows, 0);
  const mb = Math.round(r.sql.reduce((a, x) => a + x.mb, 0) * 10) / 10;
  const s = Math.round(r.sql.reduce((a, x) => a + x.s, 0) * 10) / 10;
  const show = !done || open;
  return (
    <section className={`ch-think ${done ? 'is-done' : ''} ${open ? 'is-open' : ''}`} data-tour={lead ? 'ask-trace' : undefined} aria-label={tr('How this was answered')}>
      {done ? (
        <button type="button" className="ch-think-head" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Database size={14} aria-hidden="true" />
          <b>{tr('How this was answered')}</b>
          <span className="ch-think-meta">
            {tr('{n} steps', { n: r.steps.length })}
            {r.sql.length > 0 && <> · {tr('{rows} rows · {mb} MB · {s} s', { rows, mb, s })}</>}
          </span>
          <ChevronDown size={15} className="ch-think-chev" aria-hidden="true" />
        </button>
      ) : (
        <div className="ch-think-head is-live" role="status">
          <LoaderCircle size={14} className="ch-spin" aria-hidden="true" />
          <b>{tr('Working on it')}</b>
          <span className="ch-think-meta">
            <Tech name="Conversational Analytics API" state="simulated" compact />
          </span>
        </div>
      )}
      {show && (
        <div className="ch-think-body">
          <ol className="ch-steps">
            {r.steps.map((t, i) =>
              i <= step ? (
                <li key={i} className={i < step || done ? 'is-done' : 'is-now'}>
                  {i < step || done ? <Check size={13} aria-hidden="true" /> : <LoaderCircle size={13} className="ch-spin" aria-hidden="true" />}
                  <span>{t}</span>
                </li>
              ) : null,
            )}
          </ol>
          {done && (
            <>
              {r.tables.length > 0 && (
                <p className="ch-tables">
                  <span>{tr('Tables')}</span>
                  {r.tables.map((t) => (
                    <code key={t}>{t}</code>
                  ))}
                </p>
              )}
              {r.sql.length > 0 && (
                <div className="ch-sql">
                  <div className="ch-sql-head">
                    {r.sql.length > 1 ? (
                      <div className="ch-sql-tabs" role="tablist" aria-label={tr('Queries')}>
                        {r.sql.map((x, i) => (
                          <button key={x.title} type="button" role="tab" aria-selected={q === i} onClick={() => setQ(i)}>
                            {i + 1} {x.title}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="ch-sql-k">SQL</span>
                    )}
                    <span className="ch-sql-job">
                      BigQuery · {tr('{rows} rows · {mb} MB · {s} s', { rows: r.sql[q].rows, mb: r.sql[q].mb, s: r.sql[q].s })}
                    </span>
                  </div>
                  <pre dir="ltr" tabIndex={0} aria-label={tr('SQL')}>
                    <code>{r.sql[q].sql}</code>
                  </pre>
                </div>
              )}
              <div className="ch-think-tech">
                <Tech name="Conversational Analytics API" state="simulated" />
                <Tech name="BigQuery" state="prepared" />
                <Tech name="Gemini" state="simulated" />
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* ───────────────────────── the chart and the table ───────────────────────── */

function ChartView({ chart }: { chart: ChatChart }) {
  const s = chart.spec;
  if (s.kind === 'lines') return <Lines spec={s} label={chart.title} />;
  if (s.kind === 'bars') return <Bars spec={s} />;
  if (s.kind === 'trend') return <Trend spec={s} label={chart.title} />;
  if (s.kind === 'cash') return <Cash spec={s} label={chart.title} />;
  if (s.kind === 'gap') return <Gap spec={s} />;
  if (s.kind === 'map') return <SchoolMap spec={s} />;
  if (s.kind === 'range') return <RangeChart spec={s} />;
  return <Graphs spec={s} />;
}

function ChartCard({ r }: { r: Reply }) {
  const both = !!r.chart && !!r.table;
  const [view, setView] = useState<'chart' | 'table'>(r.tableFirst || !r.chart ? 'table' : 'chart');
  const title = view === 'table' && r.tableTitle ? r.tableTitle : (r.chart?.title ?? '');
  const kind = r.chart?.spec.kind ?? 'table';
  return (
    <section className={`panel ch-card is-${view} is-${kind}`} aria-label={title || tr('Table')}>
      <header className="ch-card-head">
        <h3>{title}</h3>
        {both && (
          <Seg
            value={view}
            onChange={setView}
            label={tr('Show as')}
            options={[
              { v: 'chart', label: tr('Chart') },
              { v: 'table', label: tr('Table') },
            ]}
          />
        )}
      </header>
      {view === 'chart' && r.chart ? (
        <>
          {r.chart.spec.kind === 'range' ? <RangeKey /> : r.chart.legend && r.chart.spec.kind !== 'lines' && <Key legend={r.chart.legend} />}
          {r.chart.spec.kind === 'lines' && r.chart.legend && r.chart.legend.length > 1 && <Key legend={r.chart.legend} />}
          <div className="ch-chart">
            <ChartView chart={r.chart} />
          </div>
          {r.chart.note && <p className="ch-card-note">{r.chart.note}</p>}
        </>
      ) : (
        r.table && <DataTable table={r.table} label={title || tr('Table')} />
      )}
    </section>
  );
}

function Key({ legend }: { legend: NonNullable<ChatChart['legend']> }) {
  return (
    <div className="ak-key ch-key">
      {legend.map((l) => (
        <span key={l.label}>
          <i className={l.dashed ? 'line dashed' : l.dot ? 'dot' : l.box ? 'box' : 'line'} style={{ color: l.color }} />
          {l.label}
        </span>
      ))}
    </div>
  );
}
