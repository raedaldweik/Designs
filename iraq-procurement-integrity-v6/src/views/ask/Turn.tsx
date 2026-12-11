import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Building2, ChevronDown, CircleHelp, CornerDownLeft, Database, Landmark, LoaderCircle, Satellite, ScanText, Sparkles } from 'lucide-react';
import { Seg } from '../../components/ui';
import { TipRow, useChartTip, markProps } from '../../components/charts/tip';
import { ALL_ACCESS_STEP, ANSWERS, answerById, GROUPS, type Answer, type AnswerId, type Lang } from '../../data/answers';
import { SOURCES, type Source } from '../../data/spend';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { AnswerChart, chartMin, DataTable, goTo } from './charts';

export type TurnData = { key: string; text: string; lang: Lang; id: AnswerId | null };

const UI: Lang = AR ? 'ar' : 'en';
/** the language a question was asked in, as a sentence says it: "in Arabic" · «بالعربية» */
const LANG_NAME: Record<Lang, string> = { en: tr('in English'), ar: tr('in Arabic') };
const ASKED_IN: Record<Lang, string> = { en: tr('Asked in English'), ar: tr('Asked in Arabic') };
export const askedTag = (l: Lang) => ASKED_IN[l];

export const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────────────────────── streaming ───────────────────────── */

type Tok = { t: string; b: boolean; word: boolean };
/** The answer as words, each knowing whether it is bold, so it can be written out a word at a time. */
function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  // split on ordinary spaces only: a figure such as IQD 1.31 tn is joined with no-break spaces and stays one word
  text.split('**').forEach((seg, i) => seg.split(/( +)/).forEach((t) => t && out.push({ t, b: i % 2 === 1, word: !/^ +$/.test(t) })));
  return out;
}
function Words({ toks, upto }: { toks: Tok[]; upto: number }) {
  const parts: ReactNode[] = [];
  let seen = 0;
  let run: { b: boolean; s: string } | null = null;
  const flush = () => {
    if (run) parts.push(run.b ? <b key={parts.length}>{run.s}</b> : run.s);
    run = null;
  };
  for (const k of toks) {
    if (k.word) seen++;
    if (seen > upto) break;
    if (!run || run.b !== k.b) {
      flush();
      run = { b: k.b, s: '' };
    }
    run.s += k.t;
  }
  flush();
  return <>{parts}</>;
}

const STEP_MS = 260;
const WORD_MS = 34;
/**
 * The phases of an answer being prepared: the steps are worked through, then the text is written out word by
 * word, then the chart and the rest appear. An answer that is not the newest, or a reader who asks for less
 * motion, gets the finished answer at once.
 */
function useReveal(live: boolean, words: number, steps: number) {
  const [still] = useState(() => !live || reducedMotion());
  const [t, setT] = useState(still ? Infinity : 0);
  const readMs = steps * STEP_MS;
  const total = readMs + words * WORD_MS;
  useEffect(() => {
    if (!live) {
      setT(Infinity);
      return;
    }
    if (still) return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const e = performance.now() - t0;
      if (e >= total) {
        setT(Infinity);
        window.clearInterval(id);
      } else setT(e);
    }, 30);
    return () => window.clearInterval(id);
  }, [live, still, total]);
  if (t >= total) return { phase: 'done' as const, step: steps, words };
  if (t < readMs) return { phase: 'reading' as const, step: Math.floor(t / STEP_MS), words: 0 };
  return { phase: 'writing' as const, step: steps, words: Math.floor((t - readMs) / WORD_MS) };
}

/* ───────────────────────── sources ───────────────────────── */

const SOURCE_ICON: Record<Source['kind'], typeof Database> = { system: Database, documents: ScanText, imagery: Satellite, registry: Building2, bank: Landmark };
const bare = (s: Source) => /^[\d,.]+( M)?$/.test(s.records);
/** "4,180 records" where the count is bare; "1.24 million pages" as it stands */
const recordsOf = (s: Source) => (bare(s) ? (AR ? `${s.records} سجل` : `${s.records} records`) : s.records);

function SourceChips({ ids }: { ids: string[] }) {
  const tip = useChartTip();
  const { go } = useNav();
  const list = ids.map((id) => SOURCES.find((s) => s.id === id)!).filter(Boolean);
  return (
    <section className="ak-src" aria-label={tr('Sources used')}>
      <h4>
        {tr('Sources used')}
        <span>{tr('refreshed today 06:00')}</span>
      </h4>
      <ul>
        {list.map((s) => {
          const I = SOURCE_ICON[s.kind];
          return (
            <li key={s.id}>
              <button
                className="ak-chip"
                {...markProps<HTMLButtonElement>(
                  tip,
                  () => (
                    <>
                      <b>{s.name}</b>
                      <span className="ak-tip-p">{s.holds}</span>
                      <TipRow label={tr('Records')} value={s.records} />
                      <TipRow label={tr('Updated at source')} value={s.refreshed} />
                      <TipRow label={tr('Copied to the platform')} value={tr('Today 06:00')} />
                      <span className="tip-act">{tr('Select to open the data sources')}</span>
                    </>
                  ),
                  { label: `${s.name}, ${recordsOf(s)}. ${tr('Select to open the data sources')}`, onSelect: () => go('data'), place: 'beside' },
                )}
              >
                <I size={13} />
                <span>{s.name}</span>
                {/* the chip has room for the count; the word is in its name and readout */}
                <small className="num">{bare(s) && !AR ? s.records : recordsOf(s)}</small>
              </button>
            </li>
          );
        })}
      </ul>
      {tip.el}
    </section>
  );
}

/* ───────────────────────── the answer ───────────────────────── */

function Steps({ steps, open, onToggle, id }: { steps: string[]; open: boolean; onToggle: () => void; id: string }) {
  return (
    <section className={`ak-how ${open ? 'is-open' : ''}`}>
      <button className="ak-how-btn" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span>{tr('How this was answered')}</span>
        <small className="num">{AR ? `${steps.length} خطوات` : `${steps.length} steps`}</small>
        <ChevronDown size={14} />
      </button>
      <ol id={id} hidden={!open}>
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </section>
  );
}

function ChartCard({ a }: { a: Answer }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <section className="ak-card" aria-label={a.chart.title}>
      <header className="ak-card-head">
        <h3>{a.chart.title}</h3>
        <Seg
          value={view}
          onChange={setView}
          label={tr('Show the figures as')}
          options={[
            { v: 'chart', label: tr('Chart') },
            { v: 'table', label: tr('Table') },
          ]}
        />
      </header>
      {view === 'chart' && a.chart.legend && (
        <div className="ak-key">
          {a.chart.legend.map((l) => (
            <span key={l.label}>
              <i className={l.dashed ? 'line dashed' : l.dot ? 'dot' : l.box ? 'box' : 'line'} style={{ color: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}
      <div className={`ak-card-body is-${view}`} style={{ minHeight: chartMin(a) }}>{view === 'chart' ? <AnswerChart a={a} /> : <DataTable table={a.table} label={a.chart.title} />}</div>
      {a.chart.note && <p className="ak-card-note">{a.chart.note}</p>}
    </section>
  );
}

function AnswerView({ turn, live, tourTarget, onAsk, onSettled }: { turn: TurnData; live: boolean; tourTarget: boolean; onAsk: (id: AnswerId, lang?: Lang) => void; onSettled: (key: string, el: HTMLElement | null, text: string) => void }) {
  const a = answerById(turn.id)!;
  const { go } = useNav();
  const toks = useMemo(() => tokens(a.text), [a]);
  const nWords = toks.filter((k) => k.word).length;
  const steps = useMemo(
    () => [tr('Understood the question, asked {lang}, as: {q}.', { lang: LANG_NAME[turn.lang], q: a.intent }), ...a.steps, a.access ?? ALL_ACCESS_STEP],
    [a, turn.lang],
  );
  const r = useReveal(live, nWords, steps.length);
  const [how, setHow] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const done = r.phase === 'done';
  const settled = useRef(false);
  useEffect(() => {
    if (!done || settled.current) return;
    settled.current = true;
    onSettled(turn.key, ref.current, a.text.replace(/\*\*/g, ''));
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <article ref={ref} className={`ak-a is-${r.phase}`} data-tour={tourTarget ? 'ask-answer' : undefined} aria-busy={!done} aria-label={tr('Answer')}>
      <header className="ak-a-head">
        <span className="ak-mark" aria-hidden="true">
          <Sparkles size={12} />
        </span>
        <b>{tr('Answer')}</b>
        <span>{AR ? `من ${a.sources.length === 1 ? 'مصدر واحد' : a.sources.length === 2 ? 'مصدرين' : `${a.sources.length} مصادر`}` : `from ${a.sources.length} ${a.sources.length === 1 ? 'source' : 'sources'}`}</span>
        {done && (
          <nav className="ak-go" aria-label={tr('Open in the platform')}>
            {a.links.map((l) => (
              <button key={l.label} className="btn sm" onClick={() => goTo(go, l.to)}>
                {l.label}
                <ArrowRight size={13} className="flip" />
              </button>
            ))}
          </nav>
        )}
      </header>
      <div className="ak-a-grid">
        <div className="ak-a-main">
          {r.phase === 'reading' ? (
            <p className="ak-working" role="status">
              <LoaderCircle size={14} className="ak-spin" />
              <span key={r.step}>{steps[Math.min(r.step, steps.length - 1)]}</span>
              <small className="num">{tr('{n} of {t}', { n: Math.min(r.step + 1, steps.length), t: steps.length })}</small>
            </p>
          ) : (
            <p className="ak-text">
              <Words toks={toks} upto={done ? Infinity : r.words} />
              {r.phase === 'writing' && <i className="ak-caret" aria-hidden="true" />}
            </p>
          )}
          {done && <ChartCard a={a} />}
        </div>
        {done && (
          <aside className="ak-aside">
            <SourceChips ids={a.sources} />
            <Steps steps={steps} open={how} onToggle={() => setHow((o) => !o)} id={`${turn.key}-how`} />
            <section className="ak-next" aria-label={tr('Ask next')}>
              <h4>{tr('Ask next')}</h4>
              {a.next.map((id) => (
                <button key={id} onClick={() => onAsk(id, UI)}>
                  <CornerDownLeft size={12} className="flip" />
                  <span>{answerById(id)!.q[UI]}</span>
                </button>
              ))}
            </section>
          </aside>
        )}
      </div>
    </article>
  );
}

/** The reply when nothing in the data answers the question: what can be asked instead. Nothing is guessed. */
function NoAnswer({ turn, live, onAsk, onSettled }: { turn: TurnData; live: boolean; onAsk: (id: AnswerId, lang?: Lang) => void; onSettled: (key: string, el: HTMLElement | null, text: string) => void }) {
  const text = tr('No answer to this from the platform’s data. Answers cover the 2026 investment budget, projects, tenders and suppliers of the 12 ministries, and nothing outside them is guessed. Questions that can be answered now:');
  const toks = useMemo(() => tokens(text), [text]);
  const r = useReveal(live, toks.filter((k) => k.word).length, 2);
  const ref = useRef<HTMLElement>(null);
  const done = r.phase === 'done';
  const settled = useRef(false);
  useEffect(() => {
    if (!done || settled.current) return;
    settled.current = true;
    onSettled(turn.key, ref.current, text);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <article ref={ref} className={`ak-a is-none is-${r.phase}`} aria-busy={!done} aria-label={tr('Answer')}>
      <header className="ak-a-head">
        <span className="ak-mark" aria-hidden="true">
          <CircleHelp size={12} />
        </span>
        <b>{tr('No match')}</b>
      </header>
      {r.phase === 'reading' ? (
        <p className="ak-working" role="status">
          <LoaderCircle size={14} className="ak-spin" />
          <span>{tr('Looking for a question the data can answer')}</span>
        </p>
      ) : (
        <p className="ak-text">
          <Words toks={toks} upto={done ? Infinity : r.words} />
          {r.phase === 'writing' && <i className="ak-caret" aria-hidden="true" />}
        </p>
      )}
      {done && (
        <div className="ak-none-list">
          {GROUPS.map((g) => (
            <div key={g.id}>
              <h4>{g.label}</h4>
              {ANSWERS.filter((x) => x.group === g.id).map((x) => (
                <button key={x.id} onClick={() => onAsk(x.id, UI)}>
                  <CornerDownLeft size={12} className="flip" />
                  <span>{x.q[UI]}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

/** One question and its answer. A question asked in the other language shows its translation under it. */
export function Turn({ turn, live, tourTarget, onAsk, onSettled }: { turn: TurnData; live: boolean; tourTarget: boolean; onAsk: (id: AnswerId, lang?: Lang) => void; onSettled: (key: string, el: HTMLElement | null, text: string) => void }) {
  const a = answerById(turn.id);
  const other = turn.lang !== UI;
  // a question typed in other words is shown with the question it was read as
  const readAs = a && !other && turn.text.trim() !== a.q[UI];
  return (
    <div className="ak-turn" data-turn={turn.key}>
      <div className="ak-q">
        <p className="ak-q-text" lang={turn.lang} dir={turn.lang === 'ar' ? 'rtl' : 'ltr'}>
          {turn.text}
        </p>
        {(other || readAs) && (
          <p className="ak-q-sub">
            {other && <span className="ak-tag">{ASKED_IN[turn.lang]}</span>}
            {a && (
              <span>
                {!other && <em>{tr('Read as')} </em>}
                {a.q[UI]}
              </span>
            )}
          </p>
        )}
      </div>
      {a ? <AnswerView turn={turn} live={live} tourTarget={tourTarget} onAsk={onAsk} onSettled={onSettled} /> : <NoAnswer turn={turn} live={live} onAsk={onAsk} onSettled={onSettled} />}
    </div>
  );
}
