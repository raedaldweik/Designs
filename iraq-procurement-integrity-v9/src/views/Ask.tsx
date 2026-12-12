import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, CornerDownLeft, FastForward, LayoutGrid, MessagesSquare, RotateCcw, Search, Send, Undo2 } from 'lucide-react';
import { BuiltWithButton } from '../components/BuiltWith';
import { TechBar } from '../components/tech';
import { answerById, askedIn, isArabic, matchQuestion, type Answer, type AnswerId, type Lang } from '../data/answers';
import { tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { OFFICER } from '../lib/session';
import { ENTITIES, FOLLOW, Q_PARTS, STEP_MS } from './ask/imagingRun';
import { ImagingWorkspace } from './ask/Imaging';
import { askedTag, GoLink, UI } from './ask/parts';
import { usePlayback, type Playback } from './ask/usePlayback';
import { Library, NoMatch, STEP_MS_STD, stepsOf, Workspace } from './ask/Workspace';

/** the question the page opens on, and every link to Ask without a question */
const LEAD: AnswerId = 'imaging';

type Entry = { key: string; text: string; lang: Lang; id: AnswerId | null };
/** what the address asks for: a question id, or text typed elsewhere (the Overview's ask box) */
const sigOf = (q: Query) => (q.t ? `t:${q.t}` : `q:${answerById(q.q)?.id ?? LEAD}`);

/**
 * Conversational analytics. A question in Arabic or English at the top; under it the answer assembles as an
 * analytical workspace, step by step: the question read, the tables chosen, the SQL written and run, the chart and
 * the answer with its citations. Under that, what to ask next. The playback is simulated and every answer is
 * prepared in advance from the synthetic data.
 */
export function Ask({ q }: { q: Query }) {
  const { stay } = useNav();
  const seq = useRef(0);
  const make = (text: string, lang: Lang, id: AnswerId | null): Entry => ({ key: `e${++seq.current}`, text, lang, id });
  const fromQuery = (query: Query): Entry => {
    if (query.t) return make(query.t, isArabic(query.t) ? 'ar' : 'en', matchQuestion(query.t));
    const a = answerById(query.q) ?? answerById(LEAD)!;
    const lang = askedIn(a.id);
    return make(a.q[lang], lang, a.id);
  };
  const [cur, setCur] = useState<Entry>(() => fromQuery(q));
  const [lib, setLib] = useState(false);
  const handled = useRef(sigOf(q));

  /** the address follows the question on screen, so it can be shared or reopened */
  const mark = useCallback(
    (id: AnswerId | null, text: string) => {
      // a question with no answer keeps its words in the address, so reopening it shows the same reply
      const next: Query = id ? { q: id } : { t: text };
      handled.current = sigOf(next);
      stay('ask', null, null, next);
    },
    [stay],
  );

  // a question typed elsewhere that matches, or a question this build no longer has, is answered here and the address names it
  useEffect(() => {
    if ((q.t && cur.id) || (q.q && !answerById(q.q))) mark(cur.id, cur.text);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a link or the tour can ask a question while the page is open
  useEffect(() => {
    const sig = sigOf(q);
    // a link to a question this build no longer has opens the lead question, and the address says so
    const stale = !q.t && !!q.q && !answerById(q.q);
    if (sig === handled.current) {
      if (stale) mark(LEAD, '');
      return;
    }
    handled.current = sig;
    const e = fromQuery(q);
    setLib(false);
    if (stale) mark(e.id, e.text);
    if (!q.t && e.id === cur.id) return;
    setCur(e);
    if (q.t && e.id) mark(e.id, e.text);
  }, [q.q, q.t]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const id = matchQuestion(clean);
    setCur(make(clean, isArabic(clean) ? 'ar' : 'en', id));
    setLib(false);
    mark(id, clean);
  };
  const askId = (id: AnswerId, lang: Lang = askedIn(id)) => {
    setCur(make(answerById(id)!.q[lang], lang, id));
    setLib(false);
    mark(id, '');
  };

  return (
    <div className="view ask ak9">
      <header className="ak9-head">
        <div className="ak9-crumb">
          <span className="crumb-ic" aria-hidden="true">
            <MessagesSquare size={14} />
          </span>
          <span className="ak9-crumb-s">{tr('Ask')}</span>
          <i aria-hidden="true" />
          <h1>{tr('Conversational analytics')}</h1>
          <BuiltWithButton />
        </div>
        <TechBar
          className="ak9-tech"
          items={[
            { name: 'Conversational Analytics API', state: 'simulated' },
            { name: 'BigQuery', state: 'prepared' },
            { name: 'Gemini', state: 'simulated' },
          ]}
        >
          {tr('Answers are prepared in advance from the synthetic data.')}
        </TechBar>
      </header>
      <Session key={cur.key} entry={cur} lib={lib} setLib={setLib} onAsk={askId} onText={ask} />
    </div>
  );
}

/** One question and its answer: the playback belongs to it, so a new question starts a new one. */
function Session({ entry, lib, setLib, onAsk, onText }: { entry: Entry; lib: boolean; setLib: (v: boolean) => void; onAsk: (id: AnswerId, lang?: Lang) => void; onText: (t: string) => void }) {
  const a = answerById(entry.id);
  const lead = a?.id === LEAD;
  const durs = a ? (lead ? STEP_MS : stepsOf(a, entry.lang).map(() => STEP_MS_STD)) : [1];
  const pb = usePlayback(durs, !!a);
  const [said, setSaid] = useState('');

  // once the workspace is complete the answer is read out once
  useEffect(() => {
    if (!pb.done || !a) return;
    setSaid(`${tr('Answer')}: ${(a.say?.[entry.lang] ?? a.text).replace(/\*\*|\[\d\]/g, '')}`);
  }, [pb.done]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {lib ? (
        <section className="ak9-q is-lib">
          <div className="ak9-q-main">
            <h2 className="ak9-q-title">{tr('All questions')}</h2>
            <p className="ak9-q-read">{tr('Every question this build can answer, in Arabic or English. Each one assembles its own workspace.')}</p>
          </div>
          <div className="ak9-q-act">
            <button type="button" className="btn sm" onClick={() => setLib(false)}>
              <Undo2 size={14} className="flip" aria-hidden="true" />
              {tr('Back to the answer')}
            </button>
          </div>
        </section>
      ) : (
        <Question entry={entry} a={a} pb={pb} onLib={() => setLib(true)} />
      )}

      <div className="ak9-stage fit-grow">
        {lib ? (
          <Library onAsk={onAsk} />
        ) : !a ? (
          <NoMatch onAsk={onAsk} />
        ) : lead ? (
          <ImagingWorkspace a={a} pb={pb} lang={entry.lang} />
        ) : (
          <Workspace a={a} pb={pb} lang={entry.lang} />
        )}
      </div>

      <Composer a={lib ? null : a} pb={pb} onAsk={onAsk} onText={onText} />
      <p className="vh" aria-live="polite">
        {said}
      </p>
    </>
  );
}

/** The question as asked. In the lead question the phrases the agent recognised are marked as it reads them. */
function Question({ entry, a, pb, onLib }: { entry: Entry; a: Answer | null; pb: Playback; onLib: () => void }) {
  const lead = a?.id === LEAD;
  const marked = lead && entry.text === a!.q.ar;
  const lit = (id: string) => {
    const i = ENTITIES.findIndex((e) => e.id === id);
    return pb.has(0) || (pb.step === 0 && pb.local > (i + 0.4) / ENTITIES.length);
  };
  // what the question was read as: its English reading when it is the lead question asked in Arabic, otherwise the
  // question in the interface language when it was asked in another language or in other words
  const reading: { k: string; t: string; lang: Lang } | null = !a
    ? null
    : lead && entry.lang === 'ar'
      ? { k: tr('English reading'), t: a.q.en, lang: 'en' }
      : entry.lang !== UI || entry.text.trim() !== a.q[UI]
        ? { k: tr('Read as'), t: a.q[UI], lang: UI }
        : null;
  let text: ReactNode = entry.text;
  if (marked)
    text = Q_PARTS.map((p, i) =>
      p.e ? (
        <mark key={i} className={`ak9-ent ${lit(p.e) ? 'is-lit' : ''}`}>
          {p.t}
        </mark>
      ) : (
        <span key={i}>{p.t}</span>
      ),
    );
  return (
    <section className="ak9-q" aria-label={tr('Question')}>
      <span className="ak9-q-who" aria-hidden="true">
        {OFFICER.initials}
      </span>
      <div className="ak9-q-main">
        <p className="ak9-q-text" lang={entry.lang} dir={entry.lang === 'ar' ? 'rtl' : 'ltr'}>
          {text}
        </p>
        {(reading || entry.lang !== UI) && (
          <p className="ak9-q-read">
            {entry.lang !== UI && <span className="ak9-tag">{askedTag(entry.lang)}</span>}
            {reading && (
              <>
                <em>{reading.k}</em>{' '}
                <span lang={reading.lang} dir={reading.lang === 'ar' ? 'rtl' : 'ltr'}>
                  {reading.t}
                </span>
              </>
            )}
          </p>
        )}
        {!a && <p className="ak9-q-read">{tr('No question in the data matches this')}</p>}
      </div>
      <div className="ak9-q-act">
        {a &&
          (pb.done ? (
            <button type="button" className="btn sm" onClick={pb.replay}>
              <RotateCcw size={14} aria-hidden="true" />
              {tr('Replay')}
            </button>
          ) : (
            <button type="button" className="btn sm" onClick={pb.skip}>
              <FastForward size={14} className="flip" aria-hidden="true" />
              {tr('Show the answer')}
            </button>
          ))}
        <button type="button" className="btn sm ghost" onClick={onLib}>
          <LayoutGrid size={14} aria-hidden="true" />
          {tr('All questions')}
        </button>
      </div>
    </section>
  );
}

/** What to ask next, and the box to ask it in, in Arabic or English. */
function Composer({ a, pb, onAsk, onText }: { a: Answer | null; pb: Playback; onAsk: (id: AnswerId, lang?: Lang) => void; onText: (t: string) => void }) {
  const [text, setText] = useState('');
  const send = (e: FormEvent) => {
    e.preventDefault();
    onText(text);
    setText('');
  };
  const chips: { lang: Lang; text: string; id?: AnswerId; to?: (typeof FOLLOW)[number]['to']; where?: string }[] = !a
    ? []
    : a.id === LEAD
      ? FOLLOW
      : a.next.map((id) => {
          const l = askedIn(id);
          return { lang: l, text: answerById(id)!.q[l], id };
        });
  const show = !!a && pb.done;
  return (
    <form className="panel ak9-composer" onSubmit={send} role="search" aria-label={tr('Ask a question')}>
      <div className={`ak9-next ${show ? 'is-in' : ''}`} aria-label={tr('Ask next')} role="group">
        {show && chips.length > 0 && (
          <>
            <span className="ak9-next-k">{tr('Ask next')}</span>
            {chips.map((c, k) => {
              const body = (
                <>
                  {c.to ? <ArrowRight size={13} className="flip" aria-hidden="true" /> : <CornerDownLeft size={13} className="flip" aria-hidden="true" />}
                  <span lang={c.lang} dir={c.lang === 'ar' ? 'rtl' : 'ltr'}>
                    {c.text}
                  </span>
                </>
              );
              return c.to ? (
                <GoLink key={c.text} to={c.to} className={`ak9-chip is-go k${k}`} label={`${c.text} ${c.where ?? ''}`}>
                  {body}
                </GoLink>
              ) : (
                <button key={c.text} type="button" className={`ak9-chip k${k}`} title={c.text} onClick={() => onAsk(c.id!, c.lang)}>
                  {body}
                </button>
              );
            })}
          </>
        )}
      </div>
      <div className="ak9-field">
        <Search size={16} aria-hidden="true" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={tr('Ask in Arabic or English')}
          aria-label={tr('Question')}
          lang={isArabic(text) ? 'ar' : UI}
          dir="auto"
          autoComplete="off"
        />
        <button className="btn sm gold" type="submit" disabled={!text.trim()}>
          <Send size={14} className="flip" aria-hidden="true" />
          {tr('Ask')}
        </button>
      </div>
    </form>
  );
}

