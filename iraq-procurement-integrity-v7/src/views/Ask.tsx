import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Check, ChevronDown, CornerDownLeft, FileSearch, History, LayoutGrid, LoaderCircle, MessagesSquare, Satellite, Search, Send, Sparkles, Wallet, Waypoints } from 'lucide-react';
import { Metric, PageHead, SimTag } from '../components/ui';
import { SECTION_PHOTO } from '../data/photos';
import { SOURCES } from '../data/spend';
import { MINISTRIES } from '../data/ministries';
import { ALL_ACCESS_STEP, ANSWERS, answerById, askedIn, GROUPS, isArabic, matchQuestion, type AnswerId, type GroupId, type Lang } from '../data/answers';
import { AR, tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { askedTag, LANG_NAME, reducedMotion, UI } from './ask/parts';
import { NoMatch, Workspace } from './ask/Workspace';

const GROUP_ICON: Record<GroupId, typeof Wallet> = { spending: Wallet, projects: Satellite, tenders: FileSearch, suppliers: Waypoints };
/** what the address asks for: a question id, or text typed elsewhere (the Overview's ask box) */
const sigOf = (q: Query) => (q.t ? `t:${q.t}` : q.q && answerById(q.q) ? `q:${q.q}` : '');
/** the question the start page offers first: the one the tour asks, in Arabic */
const FEATURED: AnswerId = 'exposure';

type Entry = { key: string; text: string; lang: Lang; id: AnswerId | null };
type State = { list: Entry[]; cur: string | null; build: string | null };

/** How long an answer takes to assemble: a short reading, then the panels one after another. */
const panelsOf = (id: AnswerId | null) => (id === 'exposure' ? 6 : id ? 5 : 1);
const buildMs = (id: AnswerId | null) => 260 + (panelsOf(id) - 1) * 85 + 340;

/**
 * Questions in Arabic or English. The question stays at the top as a query bar; its answer assembles below it as a
 * workspace of panels (figures, a chart or map, a table, the sources), and earlier questions stay a click away.
 */
export function Ask({ q }: { q: Query }) {
  const { stay, tourOn } = useNav();
  const seq = useRef(0);
  const make = (text: string, lang: Lang, id: AnswerId | null): Entry => ({ key: `e${++seq.current}`, text, lang, id });
  const fromQuery = (query: Query): Entry | null => {
    if (query.t) return make(query.t, isArabic(query.t) ? 'ar' : 'en', matchQuestion(query.t));
    const a = answerById(query.q);
    if (!a) return null;
    const lang = askedIn(a.id);
    return make(a.q[lang], lang, a.id);
  };
  const [st, setSt] = useState<State>(() => {
    const e = fromQuery(q);
    return e ? { list: [e], cur: e.key, build: e.key } : { list: [], cur: null, build: null };
  });
  const current = st.list.find((e) => e.key === st.cur) ?? null;
  const a = current ? answerById(current.id) : null;
  const handled = useRef(sigOf(q));
  const [text, setText] = useState(current?.text ?? '');
  const [said, setSaid] = useState('');
  const [how, setHow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const howRef = useRef<HTMLDivElement>(null);

  /** a question asked now: it becomes the newest in the history, and its workspace is built */
  const push = useCallback((e: Entry) => {
    setSt((s) => ({ list: [...s.list.filter((x) => (e.id ? x.id !== e.id : x.text !== e.text)), e].slice(-8), cur: e.key, build: e.key }));
  }, []);
  /** the address follows the question on screen, so it can be shared or reopened */
  const mark = useCallback(
    (id: AnswerId | null) => {
      handled.current = id ? `q:${id}` : '';
      stay('ask', null, null, id ? { q: id } : {});
    },
    [stay],
  );

  // a question typed elsewhere is answered here, and the address then names the question it was read as
  useEffect(() => {
    if (q.t) mark(current?.id ?? null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a link or the tour can ask a question while the page is open
  useEffect(() => {
    const sig = sigOf(q);
    if (!sig || sig === handled.current) return;
    handled.current = sig;
    if (!q.t && current?.id === q.q) return;
    const e = fromQuery(q);
    if (!e) return;
    push(e);
    if (q.t) mark(e.id);
  }, [q.q, q.t]); // eslint-disable-line react-hooks/exhaustive-deps

  // the question box is ready on arrival, unless the tour or a question already has the page
  useEffect(() => {
    if (!tourOn && !current) input.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the query bar holds the question on screen
  useEffect(() => {
    setText(current?.text ?? '');
    setHow(false);
  }, [st.cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const steps = useMemo(
    () => (a && current ? [tr('Understood the question, asked {lang}, as: {q}.', { lang: LANG_NAME[current.lang], q: a.intent }), ...a.steps, a.access ?? ALL_ACCESS_STEP] : []),
    [a, current],
  );

  // while the workspace assembles, the bar says what is being done; once it is complete the answer is read out once
  const [step, setStep] = useState<{ key: string | null; n: number }>({ key: null, n: 0 });
  const building = !!current && st.build === current.key && step.key !== current.key;
  useEffect(() => {
    const key = st.build;
    if (!key || !current || current.key !== key) return;
    const plain = a ? `${tr('Answer')}: ${a.text.replace(/\*\*/g, '')}` : tr('No match');
    const total = buildMs(current.id);
    if (reducedMotion()) {
      setStep({ key, n: steps.length });
      setSaid(plain);
      return;
    }
    const t0 = performance.now();
    setStep({ key: null, n: 0 });
    const id = window.setInterval(() => {
      const e = performance.now() - t0;
      if (e >= total) {
        window.clearInterval(id);
        setStep({ key, n: steps.length });
        setSaid(plain);
      } else setStep({ key: null, n: Math.min(steps.length - 1, Math.floor((e / total) * Math.max(1, steps.length))) });
    }, 50);
    return () => window.clearInterval(id);
  }, [st.build]); // eslint-disable-line react-hooks/exhaustive-deps

  // the steps close on Escape or a click elsewhere
  useEffect(() => {
    if (!how) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setHow(false);
    const click = (e: MouseEvent) => !howRef.current?.contains(e.target as Node) && setHow(false);
    window.addEventListener('keydown', key);
    window.addEventListener('mousedown', click);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('mousedown', click);
    };
  }, [how]);

  const ask = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const id = matchQuestion(clean);
    push(make(clean, isArabic(clean) ? 'ar' : 'en', id));
    mark(id);
  };
  const askId = (id: AnswerId, lang: Lang = askedIn(id)) => {
    push(make(answerById(id)!.q[lang], lang, id));
    mark(id);
    if (!tourOn) input.current?.focus({ preventScroll: true });
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    ask(text);
  };
  const reopen = (e: Entry) => {
    setSt((s) => ({ ...s, cur: e.key, build: null }));
    setStep({ key: e.key, n: 0 });
    mark(e.id);
  };
  const toStart = () => {
    setSt((s) => ({ ...s, cur: null, build: null }));
    setSaid('');
    mark(null);
    if (!tourOn) input.current?.focus({ preventScroll: true });
  };

  const earlier = st.list.filter((e) => e.key !== st.cur).reverse().slice(0, 3);
  const other = !!current && current.lang !== UI;
  const readAs = !!a && !!current && (other || current.text.trim() !== a.q[UI]);
  const shown = !!current && text === current.text;

  return (
    <div className="view ask">
      <PageHead
        photo={SECTION_PHOTO.ask}
        icon={MessagesSquare}
        crumb={[tr('Ask')]}
        title={tr('Ask the data')}
        lede={tr('Each answer assembles a workspace from the same governed data as every page: its figures, a chart or map, a table and the sources used.')}
      >
        <Metric label={tr('Sources')} value={<span className="num">{SOURCES.length}</span>} />
        <Metric label={tr('Ministries you can see')} value={<span className="num">{tr('{a} of {b}', { a: MINISTRIES.length, b: MINISTRIES.length })}</span>} />
        <Metric label={tr('Data as of')} value={<span className="num">{tr('Today 06:00')}</span>} />
      </PageHead>

      {/* ── the question ── */}
      <form className={`panel ask-query ${building ? 'is-busy' : ''}`} onSubmit={send} role="search" aria-label={tr('Question')}>
        <div className="ask-q1">
          <div className="ask-field">
            <Search size={16} aria-hidden="true" />
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={(e) => shown && e.currentTarget.select()}
              placeholder={tr('Ask in Arabic or English, then press Enter')}
              aria-label={tr('Question')}
              lang={isArabic(text) ? 'ar' : UI}
              dir="auto"
              autoComplete="off"
            />
            {shown && other && <span className="ak-tag">{askedTag(current!.lang)}</span>}
            <button className={`btn ${current ? '' : 'primary'} ask-go`} type="submit" disabled={!text.trim()}>
              <Send size={14} className="flip" />
              {tr('Ask')}
            </button>
          </div>
          {earlier.length > 0 && (
            <nav className="ask-hist" aria-label={tr('Earlier questions')}>
              <span className="ask-hist-k">
                <History size={13} />
                {tr('Earlier')}
              </span>
              {earlier.map((e) => {
                const ea = answerById(e.id);
                const label = ea ? ea.short : e.text;
                return (
                  <button key={e.key} type="button" className="ask-chip" title={e.text} aria-label={`${label}: ${e.text}`} onClick={() => reopen(e)}>
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}
          {current && (
            <button type="button" className="btn ghost sm ask-all" onClick={toStart}>
              <LayoutGrid size={14} />
              {tr('All questions')}
            </button>
          )}
        </div>
        <div className="ask-q2">
          {current && a && (
            <div className="ask-status" ref={howRef}>
              {building ? (
                <span className="ask-working" role="status">
                  <LoaderCircle size={13} className="ak-spin" />
                  <span key={step.n}>{steps[Math.min(step.n, steps.length - 1)]}</span>
                  <small className="num">{tr('{n} of {t}', { n: Math.min(step.n + 1, steps.length), t: steps.length })}</small>
                </span>
              ) : (
                <>
                  <span className="ask-done">
                    <Check size={13} />
                    {AR ? `أُجيب من ${a.sources.length === 1 ? 'مصدر واحد' : a.sources.length === 2 ? 'مصدرين' : `${a.sources.length} مصادر`}` : `Answered from ${a.sources.length} ${a.sources.length === 1 ? 'source' : 'sources'}`}
                  </span>
                  <button type="button" className="ask-how-b" aria-expanded={how} aria-controls="ask-how" onClick={() => setHow((o) => !o)}>
                    {tr('How this was answered')}
                    <small className="num">{AR ? `${steps.length} خطوات` : `${steps.length} steps`}</small>
                    <ChevronDown size={13} />
                  </button>
                  <div id="ask-how" className="panel ask-how-pop" hidden={!how}>
                    <ol>
                      {steps.map((s, k) => (
                        <li key={k}>{s}</li>
                      ))}
                    </ol>
                  </div>
                </>
              )}
            </div>
          )}
          {current && !a && !building && <span className="ask-done is-none">{tr('No question in the data matches this')}</span>}
          {readAs && (
            <p className="ask-readas" title={a!.q[UI]}>
              <em>{tr('Read as')}</em> {a!.q[UI]}
            </p>
          )}
          {!current && <p className="ask-readas">{tr('Type in Arabic or English, or start with one of these questions.')}</p>}
          <span className="sp" />
          <SimTag label={tr('Answers in this demo are prepared in advance from the sample data')} />
        </div>
      </form>

      {/* ── the answer, or where to start ── */}
      <div className="ask-stage fit-grow">
        {!current ? <Start onAsk={askId} /> : a ? <Workspace key={current.key} a={a} build={st.build === current.key} onAsk={askId} /> : <NoMatch key={current.key} build={st.build === current.key} onAsk={askId} />}
      </div>
      <p className="vh" aria-live="polite">
        {said}
      </p>
    </div>
  );
}

/** Where to start: the question the tour asks, and every question by topic. */
function Start({ onAsk }: { onAsk: (id: AnswerId, lang?: Lang) => void }) {
  const f = answerById(FEATURED)!;
  const fl = askedIn(FEATURED);
  return (
    <div className="ask-start">
      <section className="panel ask-p ask-intro" style={{ '--i': 0 } as CSSProperties}>
        <span className="ask-intro-ic" aria-hidden="true">
          <MessagesSquare size={18} />
        </span>
        <h2>{tr('Ask about the 2026 investment budget')}</h2>
        <p>{tr('Each answer assembles a workspace: the headline figures, a chart or map, a table and the sources it used. It keeps to what your role may see.')}</p>
        <button className="ask-feature" onClick={() => onAsk(FEATURED, fl)}>
          <span className="ask-feature-k">
            <Sparkles size={13} />
            {tr('Start with this question')}
            {fl !== UI && <span className="ak-tag">{askedTag(fl)}</span>}
          </span>
          <span className="ask-feature-q" lang={fl} dir={fl === 'ar' ? 'rtl' : 'ltr'}>
            {f.q[fl]}
          </span>
          {fl !== UI && <span className="ask-feature-t">{f.q[UI]}</span>}
        </button>
        <div className="ask-sketch" aria-hidden="true">
          <i className="f" />
          <i className="m" />
          <i className="t" />
          <i className="s" />
        </div>
      </section>
      {GROUPS.map((g, k) => {
        const I = GROUP_ICON[g.id];
        return (
          <section key={g.id} className="panel ask-p ask-group" style={{ '--i': k + 1 } as CSSProperties}>
            <h2>
              <I size={14} />
              {g.label}
            </h2>
            <ul className="fit-scroll">
              {ANSWERS.filter((x) => x.group === g.id).map((x) => {
                const lang = askedIn(x.id);
                return (
                  <li key={x.id}>
                    <button className={`ask-sugg ${x.id === FEATURED ? 'is-key' : ''}`} onClick={() => onAsk(x.id, lang)}>
                      <CornerDownLeft size={12} className="flip" />
                      <span>
                        <span className="ask-sugg-q" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                          {x.q[lang]}
                        </span>
                        {lang !== UI && <span className="ak-tag">{askedTag(lang)}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
