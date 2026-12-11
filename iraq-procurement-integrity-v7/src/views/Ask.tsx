import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CornerDownLeft, FileSearch, MessagesSquare, RotateCcw, Satellite, Send, ShieldCheck, Wallet, Waypoints } from 'lucide-react';
import { Metric, PageHead, SimTag } from '../components/ui';
import { SECTION_PHOTO } from '../data/photos';
import { SOURCES } from '../data/spend';
import { MINISTRIES } from '../data/ministries';
import { ANSWERS, answerById, askedIn, GROUPS, isArabic, matchQuestion, type AnswerId, type GroupId, type Lang } from '../data/answers';
import { AR, tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { askedTag, reducedMotion, Turn, type TurnData } from './ask/Turn';

const UI: Lang = AR ? 'ar' : 'en';
const GROUP_ICON: Record<GroupId, typeof Wallet> = { spending: Wallet, projects: Satellite, tenders: FileSearch, suppliers: Waypoints };
/** what the address asks for: a question id, or text typed elsewhere (the Overview's ask box) */
const sigOf = (q: Query) => (q.t ? `t:${q.t}` : q.q && answerById(q.q) ? `q:${q.q}` : '');

/** Questions in Arabic or English, answered with a chart, the figures and the sources used. */
export function Ask({ q }: { q: Query }) {
  const { stay, tourOn } = useNav();
  const seq = useRef(0);
  const make = (text: string, lang: Lang, id: AnswerId | null): TurnData => ({ key: `t${++seq.current}`, text, lang, id });
  const fromQuery = (query: Query): TurnData | null => {
    if (query.t) return make(query.t, isArabic(query.t) ? 'ar' : 'en', matchQuestion(query.t));
    const a = answerById(query.q);
    if (!a) return null;
    const lang = askedIn(a.id);
    return make(a.q[lang], lang, a.id);
  };
  const [state, setState] = useState<{ turns: TurnData[]; live: string | null }>(() => {
    const t = fromQuery(q);
    return t ? { turns: [t], live: t.key } : { turns: [], live: null };
  });
  const { turns, live } = state;
  const handled = useRef(sigOf(q));
  const [text, setText] = useState('');
  const [said, setSaid] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const push = useCallback((t: TurnData) => setState((s) => ({ turns: [...s.turns, t], live: t.key })), []);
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
    if (q.t) mark(state.turns[state.turns.length - 1]?.id ?? null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a link or the tour can ask a question while the page is open
  useEffect(() => {
    const sig = sigOf(q);
    if (!sig || sig === handled.current) return;
    handled.current = sig;
    const last = turns[turns.length - 1];
    if (!q.t && last?.id === q.q) return;
    const t = fromQuery(q);
    if (!t) return;
    push(t);
    if (q.t) mark(t.id);
  }, [q.q, q.t]); // eslint-disable-line react-hooks/exhaustive-deps

  // the question box is ready on arrival, unless the tour or a question already has the page
  useEffect(() => {
    if (!tourOn && !turns.length) input.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a new question scrolls to its own top, so the answer is read from its start
  const n = turns.length;
  useEffect(() => {
    const box = thread.current;
    if (!box || !n) return;
    const el = box.querySelector<HTMLElement>(`[data-turn="${turns[n - 1].key}"]`);
    if (el) box.scrollTo({ top: Math.max(0, el.offsetTop - 10), behavior: reducedMotion() || n === 1 ? 'auto' : 'smooth' });
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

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
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    ask(text);
    setText('');
  };
  const clear = () => {
    setState({ turns: [], live: null });
    setSaid('');
    mark(null);
    input.current?.focus();
  };
  // once an answer is complete it is brought fully into view if it fits, and read out once
  const settled = useCallback((key: string, el: HTMLElement | null, plain: string) => {
    setSaid(plain);
    const box = thread.current;
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const below = r.bottom - b.bottom + 12;
    const room = r.top - b.top - 6;
    if (below > 0 && room > 0) box.scrollBy({ top: Math.min(below, room), behavior: reducedMotion() ? 'auto' : 'smooth' });
    void key;
  }, []);

  const current = turns[n - 1]?.id ?? null;
  // the tour lights the newest answer to the stalled-projects question
  const tourKey = [...turns].reverse().find((t) => t.id === 'stalled')?.key;

  return (
    <div className="view ask">
      <PageHead
        photo={SECTION_PHOTO.ask}
        icon={MessagesSquare}
        crumb={[tr('Ask')]}
        title={tr('Ask the data')}
        lede={tr('Answers come from the same governed data as every page, with a chart, the figures and the sources used.')}
      >
        <Metric label={tr('Sources')} value={<span className="num">{SOURCES.length}</span>} />
        <Metric label={tr('Ministries you can see')} value={<span className="num">{tr('{a} of {b}', { a: MINISTRIES.length, b: MINISTRIES.length })}</span>} />
        <Metric label={tr('Data as of')} value={<span className="num">{tr('Today 06:00')}</span>} />
      </PageHead>

      <div className="ak-body fit-grow">
        {/* ── the conversation ── */}
        <section className="panel ak-convo" aria-label={tr('Conversation')}>
          <header className="ak-convo-head">
            <h2>{tr('Conversation')}</h2>
            <span className="ak-access">
              <ShieldCheck size={13} />
              {tr('Your access: all ministries and governorates')}
            </span>
            <span className="sp" />
            {n > 0 && (
              <button className="btn sm ghost" onClick={clear}>
                <RotateCcw size={13} />
                {tr('New conversation')}
              </button>
            )}
          </header>
          <div ref={thread} className="ak-thread fit-scroll" tabIndex={0} role="region" aria-label={tr('Questions and answers')}>
            {n === 0 ? (
              <div className="ak-empty">
                <span className="ak-empty-ic" aria-hidden="true">
                  <MessagesSquare size={20} />
                </span>
                <h3>{tr('Ask about the 2026 investment budget')}</h3>
                <p>{tr('Type in Arabic or English, or start with one of these. Each answer shows a chart, the figures behind it and the sources it used, and keeps to what your role may see.')}</p>
                <ul className="ak-starts">
                  {GROUPS.map((g) => {
                    const a = ANSWERS.find((x) => x.group === g.id)!;
                    const lang = askedIn(a.id);
                    const I = GROUP_ICON[g.id];
                    return (
                      <li key={g.id}>
                        <button onClick={() => askId(a.id, lang)}>
                          <span className="ak-start-g">
                            <I size={14} />
                            {g.label}
                          </span>
                          <span className="ak-start-q" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                            {a.q[lang]}
                          </span>
                          {lang !== UI && <span className="ak-tag">{askedTag(lang)}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              turns.map((t) => <Turn key={t.key} turn={t} live={t.key === live} tourTarget={t.key === tourKey} onAsk={askId} onSettled={settled} />)
            )}
          </div>
          <form className="ak-input" onSubmit={send}>
            <div className="ak-field">
              <input
                ref={input}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={tr('Ask in Arabic or English, then press Enter')}
                aria-label={tr('Question')}
                dir="auto"
                autoComplete="off"
              />
              <button className="btn primary ak-send" type="submit" disabled={!text.trim()} aria-label={tr('Ask')}>
                <Send size={14} className="flip" />
                {tr('Ask')}
              </button>
            </div>
            <p className="ak-foot">
              <SimTag label={tr('Answers in this demo are prepared in advance from the sample data')} />
            </p>
          </form>
          <p className="vh" aria-live="polite">
            {said}
          </p>
        </section>

        {/* ── suggestions ── */}
        <aside className="panel ak-side" aria-label={tr('Suggested questions')}>
          <header className="ak-side-head">
            <h2>{tr('Suggested questions')}</h2>
          </header>
          <div className="ak-side-list fit-scroll" tabIndex={0} role="region" aria-label={tr('Suggested questions by topic')}>
            {GROUPS.map((g) => {
              const I = GROUP_ICON[g.id];
              return (
                <section key={g.id} className="ak-group">
                  <h3>
                    <I size={13} />
                    {g.label}
                  </h3>
                  <ul>
                    {ANSWERS.filter((a) => a.group === g.id).map((a) => {
                      const lang = askedIn(a.id);
                      return (
                        <li key={a.id}>
                          <button className="ak-sugg" aria-current={current === a.id ? 'true' : undefined} onClick={() => askId(a.id, lang)}>
                            <CornerDownLeft size={12} className="flip" />
                            <span>
                              <span lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="ak-sugg-q">
                                {a.q[lang]}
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
          <p className="ak-side-foot">
            <ShieldCheck size={14} />
            <span>{tr('Answers use the same data and permissions as the rest of the platform. Your role sees all 12 ministries and 18 governorates.')}</span>
          </p>
        </aside>
      </div>
    </div>
  );
}
