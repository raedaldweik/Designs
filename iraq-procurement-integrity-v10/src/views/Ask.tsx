import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { ArrowUp, Banknote, Building2, Languages, MessagesSquare, Network, PanelLeftClose, PanelLeftOpen, SquarePen, Trash2, type LucideIcon } from 'lucide-react';
import { BuiltWithButton } from '../components/BuiltWith';
import { Tech } from '../components/tech';
import { answerById, askedIn, isArabic, type AnswerId, type Lang } from '../data/answers';
import { tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { OFFICER } from '../lib/session';
import { UI } from './ask/parts';
import { STARTERS, type Follow } from './chat/engine';
import { BotMessage, UserMessage } from './chat/Message';
import { ask, deleteChat, newChat, openChat, openFromLink, useChats, type Conversation, type When } from './chat/store';

/** the four questions a new chat suggests, one from each part of the platform */
const CARDS: { id: AnswerId; group: string; icon: LucideIcon }[] = [
  { id: 'imaging', group: tr('Tenders'), icon: Building2 },
  { id: 'yearend', group: tr('Spending'), icon: Banknote },
  { id: 'suppliers', group: tr('Suppliers'), icon: Network },
  { id: 'paidahead', group: tr('Projects'), icon: MessagesSquare },
];

const WHEN: { id: When; label: string }[] = [
  { id: 'today', label: tr('Today') },
  { id: 'yesterday', label: tr('Yesterday') },
  { id: 'week', label: tr('Earlier this week') },
];

/**
 * Ask: a conversation with the data. The history on the start side; the conversation in a single column; the box
 * to ask in at the foot. A question in Arabic or English is answered with the steps taken, the SQL, a chart, a
 * table and the sources, and what to ask next. A new chat opens on a greeting, four questions and the box in the
 * middle. Answers are prepared or computed in this page from the synthetic data; no service is called.
 */
export function Ask({ q }: { q: Query }) {
  const { stay } = useNav();
  const { convs, active } = useChats();
  const conv = convs.find((c) => c.id === active) ?? null;
  const [side, setSide] = useState(true);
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
    el.scrollTop = last ? Math.max(0, last.offsetTop - 12) : 0;
  }, [active, turns]);

  // ⌘K or Ctrl+K lands in the box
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
      <div className={`ch-wrap fit-grow ${side ? 'has-side' : ''}`}>
        {side && <History convs={convs} active={active} onClose={() => setSide(false)} />}
        <section className="ch-main" aria-label={tr('Conversation')}>
          <header className="ch-top">
            {!side && (
              <button type="button" className="ch-icon" onClick={() => setSide(true)} aria-label={tr('Show the history')} title={tr('Show the history')}>
                <PanelLeftOpen size={17} className="flip" />
              </button>
            )}
            {!side && (
              <button type="button" className="ch-icon" onClick={newChat} aria-label={tr('New chat')} title={tr('New chat')}>
                <SquarePen size={16} />
              </button>
            )}
            <h1 className="ch-title">{empty ? tr('Ask the data') : conv!.title}</h1>
            <span className="ch-top-end">
              <Tech name="Conversational Analytics API" state="simulated" compact />
              <BuiltWithButton />
            </span>
          </header>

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
    </div>
  );
}

/* ───────────────────────── the history ───────────────────────── */

function History({ convs, active, onClose }: { convs: Conversation[]; active: string | null; onClose: () => void }) {
  const live = convs.filter((c) => c.turns.length);
  return (
    <aside className="panel ch-side" aria-label={tr('Conversations')}>
      <div className="ch-side-head">
        <button type="button" className="ch-new" onClick={newChat} aria-current={active === null ? 'page' : undefined}>
          <SquarePen size={15} aria-hidden="true" />
          {tr('New chat')}
        </button>
        <button type="button" className="ch-icon" onClick={onClose} aria-label={tr('Hide the history')} title={tr('Hide the history')}>
          <PanelLeftClose size={17} className="flip" />
        </button>
      </div>
      <nav className="ch-hist">
        {WHEN.map((w) => {
          const list = live.filter((c) => c.when === w.id);
          if (!list.length) return null;
          return (
            <section key={w.id}>
              <h2>{w.label}</h2>
              <ul>
                {list.map((c) => (
                  <li key={c.id} className={c.id === active ? 'is-on' : ''}>
                    <button type="button" onClick={() => openChat(c.id)} aria-current={c.id === active ? 'page' : undefined} title={c.title}>
                      {c.title}
                    </button>
                    <button type="button" className="ch-del" onClick={() => deleteChat(c.id)} aria-label={tr('Delete “{t}”', { t: c.title })} title={tr('Delete')}>
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>
      <footer className="ch-side-foot">
        <p>{tr('Answers come from the governed tables in BigQuery, under your access: senior analyst, all 12 ministries.')}</p>
        <div className="ch-side-tech">
          <Tech name="Conversational Analytics API" state="simulated" />
          <Tech name="BigQuery" state="prepared" />
          <Tech name="Gemini" state="simulated" />
        </div>
      </footer>
    </aside>
  );
}

/* ───────────────────────── a new chat ───────────────────────── */

function Hello({ onAsk, box }: { onAsk: (t: string, id?: AnswerId, lang?: Lang) => void; box: RefObject<HTMLTextAreaElement | null> }) {
  return (
    <div className="ch-hello">
      <h2 className="ch-hello-t">{tr('Good morning. What would you like to know?')}</h2>
      <p className="ch-hello-s">{tr('Ask about the budget, tenders, suppliers or projects, in Arabic or English. Every answer shows its chart, its SQL and its sources.')}</p>
      <Composer onSend={(t) => onAsk(t)} box={box} big />
      <ul className="ch-cards">
        {CARDS.map((c) => {
          const a = answerById(c.id)!;
          const lang = askedIn(c.id);
          const I = c.icon;
          return (
            <li key={c.id}>
              <button type="button" className="ch-card-q" onClick={() => onAsk(a.q[lang], c.id, lang)}>
                <span className="ch-card-g">
                  <I size={14} aria-hidden="true" />
                  {c.group}
                  {lang !== UI && <em>{lang === 'ar' ? 'العربية' : 'English'}</em>}
                </span>
                <span className="ch-card-t" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                  {a.q[lang]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="ch-try">
        <span>{tr('Or ask for any chart')}</span>
        {STARTERS.map((s) => (
          <button key={s.text} type="button" className="ch-chip" onClick={() => onAsk(s.text)}>
            {s.text}
          </button>
        ))}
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
