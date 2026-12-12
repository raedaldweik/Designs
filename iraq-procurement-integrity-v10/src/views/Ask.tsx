import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { ArrowUp, ArrowUpRight, Banknote, BarChart3, GitCompareArrows, HardHat, Languages, LineChart, ListOrdered, MapPin, Network, ScanSearch, SquarePen, Sparkles, type LucideIcon } from 'lucide-react';
import { BuiltWithButton } from '../components/BuiltWith';
import { Tech } from '../components/tech';
import { answerById, askedIn, isArabic, type AnswerId, type Lang } from '../data/answers';
import { tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { OFFICER } from '../lib/session';
import { UI } from './ask/parts';
import { STARTERS, type Follow } from './chat/engine';
import { BotMessage, UserMessage } from './chat/Message';
import { ask, newChat, openFromLink, useChats } from './chat/store';
import { Flag } from './overview/parts';

/** the four questions a new chat suggests, one from each part of the platform */
const CARDS: { id: AnswerId; group: string; icon: LucideIcon }[] = [
  { id: 'imaging', group: tr('Tenders'), icon: ScanSearch },
  { id: 'yearend', group: tr('Spending'), icon: Banknote },
  { id: 'suppliers', group: tr('Suppliers'), icon: Network },
  { id: 'paidahead', group: tr('Projects'), icon: HardHat },
];
/** an icon for each chart a new chat offers, in the order of STARTERS */
const STARTER_ICON: LucideIcon[] = [BarChart3, MapPin, LineChart, GitCompareArrows, ListOrdered, MapPin];

/**
 * Ask: a conversation with the data, on one glass surface under the page's name. A new chat opens on a greeting,
 * the box, four questions and six chart requests; once asked, the conversation runs in a single column with the box
 * at the foot. A question in Arabic or English is answered with the steps taken, the SQL, a chart or a table, the
 * sources and what to ask next. Answers are prepared or computed in this page from the synthetic data; no service
 * is called.
 */
export function Ask({ q }: { q: Query }) {
  const { stay } = useNav();
  const { convs, active } = useChats();
  const conv = convs.find((c) => c.id === active) ?? null;
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // a link from another page asks its question here; the address then returns to plain Ask
  useEffect(() => {
    if (q.q && answerById(q.q)) openFromLink(`q:${q.q}`, '', q.q as AnswerId);
    else if (q.t) openFromLink(`t:${q.t}`, q.t);
    else return;
    stay('ask', null, null, {});
  }, [q.q, q.t]); // eslint-disable-line react-hooks/exhaustive-deps

  // the newest question sits at the top of the view, and its answer is written below it
  const turns = conv?.turns.length ?? 0;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const qs = el.querySelectorAll<HTMLElement>('.ch-msg.is-user');
    const last = qs[qs.length - 1];
    el.scrollTop = last ? Math.max(0, last.offsetTop - 16) : 0;
  }, [active, turns]);

  // the box takes the focus whenever the conversation changes
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, [active]);

  const send = (text: string, id?: AnswerId, lang?: Lang) => {
    if (!text.trim() && !id) return;
    ask(text.trim(), id, lang);
  };
  const follow = (f: Follow) => {
    // a suggestion that is one of the prepared questions is asked as that question
    const id = (['imaging', 'stalled', 'yearend', 'paidahead', 'cash2027', 'health', 'schools', 'savings', 'singlebid', 'suppliers', 'matched'] as AnswerId[]).find((x) => {
      const a = answerById(x)!;
      return a.q.en === f.text || a.q.ar === f.text;
    });
    send(f.text, id, f.lang);
  };

  const empty = !conv || conv.turns.length === 0;
  return (
    <div className="view ask ch">
      <header className="ch-head">
        <div className="ch-head-t">
          <p className="ch-eyebrow">
            <Flag />
            {tr('AI assistant')}
          </p>
          <h1>{tr('Ask the data')}</h1>
          <p className="ch-lede">{tr('Questions in Arabic or English, answered with a chart, the SQL behind it and its sources.')}</p>
        </div>
        <div className="ch-head-end">
          <Tech name="Conversational Analytics API" state="simulated" />
          <Tech name="BigQuery" state="prepared" />
          <BuiltWithButton />
          {!empty && (
            <button type="button" className="ch-newchat" onClick={newChat}>
              <SquarePen size={15} aria-hidden="true" />
              {tr('New chat')}
            </button>
          )}
        </div>
      </header>

      <section className={`ch-main fit-grow ${empty ? 'is-empty' : 'is-chat'}`} aria-label={tr('Conversation')}>
        <div className="ch-scroll" ref={scroller}>
          {empty ? (
            <Hello onAsk={send} box={box} />
          ) : (
            <div className="ch-col">
              {conv!.turns.map((t, i) =>
                t.role === 'user' ? (
                  <UserMessage key={t.k} turn={t} initials={OFFICER.initials} />
                ) : (
                  <BotMessage key={t.k} turn={t} last={i === conv!.turns.length - 1} onAsk={follow} />
                ),
              )}
              <div className="ch-tail" aria-hidden="true" />
            </div>
          )}
        </div>
        {!empty && <Composer onSend={(t) => send(t)} box={box} />}
      </section>
    </div>
  );
}

/* ───────────────────────── a new chat ───────────────────────── */

function Hello({ onAsk, box }: { onAsk: (t: string, id?: AnswerId, lang?: Lang) => void; box: RefObject<HTMLTextAreaElement | null> }) {
  return (
    <div className="ch-hello">
      <span className="ch-orb" aria-hidden="true">
        <Sparkles size={22} />
      </span>
      <h2 className="ch-hello-t">{tr('Good morning. What would you like to know?')}</h2>
      <Composer onSend={(t) => onAsk(t)} box={box} big />
      <ul className="ch-cards" aria-label={tr('Suggested questions')}>
        {CARDS.map((c) => {
          const a = answerById(c.id)!;
          const lang = askedIn(c.id);
          const I = c.icon;
          return (
            <li key={c.id}>
              <button type="button" className="ch-card-q" onClick={() => onAsk(a.q[lang], c.id, lang)}>
                <span className="ch-card-ic" aria-hidden="true">
                  <I size={19} />
                </span>
                <span className="ch-card-txt">
                  <span className="ch-card-g">
                    {c.group}
                    {lang !== UI && <em>{lang === 'ar' ? 'العربية' : 'English'}</em>}
                  </span>
                  <span className="ch-card-t" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                    {a.q[lang]}
                  </span>
                </span>
                <ArrowUpRight size={17} className="ch-card-go flip" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="ch-try" role="group" aria-label={tr('Or ask for any chart')}>
        <span className="ch-try-k">{tr('Or ask for any chart')}</span>
        {STARTERS.map((s, i) => {
          const I = STARTER_ICON[i] ?? BarChart3;
          return (
            <button key={s.text} type="button" className="ch-chip is-start" onClick={() => onAsk(s.text)}>
              <I size={14} aria-hidden="true" />
              {s.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────────────────── the box ───────────────────────── */

function Composer({ onSend, box, big }: { onSend: (t: string) => void; box: RefObject<HTMLTextAreaElement | null>; big?: boolean }) {
  const [text, setText] = useState('');
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };
  // the box grows with what is typed, up to a few lines
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text, box]);
  const ar = isArabic(text);
  return (
    <form className={`ch-compose ${big ? 'is-big' : ''}`} onSubmit={submit} role="search" aria-label={tr('Ask a question')}>
      <div className="ch-box">
        <textarea
          ref={box}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={keys}
          placeholder={tr('Ask anything about spending, tenders, suppliers or projects')}
          aria-label={tr('Question')}
          lang={ar ? 'ar' : UI}
          dir="auto"
          autoComplete="off"
        />
        <div className="ch-box-row">
          <span className="ch-box-hint">
            <Languages size={14} aria-hidden="true" />
            {text ? (ar ? tr('Asking in Arabic') : tr('Asking in English')) : tr('Arabic or English')}
          </span>
          <button className="ch-send" type="submit" disabled={!text.trim()} aria-label={tr('Ask')} title={tr('Ask')}>
            <ArrowUp size={17} />
          </button>
        </div>
      </div>
      {!big && <p className="ch-note">{tr('Answers come from the demo data in this build. Indicators are for review; they do not establish wrongdoing.')}</p>}
    </form>
  );
}
