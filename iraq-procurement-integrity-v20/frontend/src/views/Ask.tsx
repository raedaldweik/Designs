import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { ArrowUp, SquarePen, Sparkles } from 'lucide-react';
import { answerById, askedIn, isArabic, type AnswerId, type Lang } from '../data/answers';
import { BarHead } from '../components/BarHead';
import { L, tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { OFFICER } from '../lib/session';
import { UI } from './ask/parts';
import { type Follow } from './chat/engine';
import { BotMessage, LiveMessage, UserMessage } from './chat/Message';
import { ask, newChat, openFromLink, useChats } from './chat/store';

/** four questions under the box: one each from tenders, spending, suppliers and projects */
const SUGGEST: { id: AnswerId; tag: string }[] = [
  { id: 'imaging', tag: tr('Tenders') },
  { id: 'yearend', tag: tr('Spending') },
  { id: 'suppliers', tag: tr('Suppliers') },
  { id: 'paidahead', tag: tr('Projects') },
];
const PREPARED: AnswerId[] = ['imaging', 'stalled', 'yearend', 'paidahead', 'cash2027', 'health', 'schools', 'savings', 'singlebid', 'suppliers', 'matched'];

/**
 * Gemini: one box with a welcome; once asked, a conversation in which a coordinator and its agents answer with
 * the steps they took, a chart and the sources. Answers are prepared or computed in this page from the
 * synthetic data; no service is called.
 */
export function Ask({ q }: { q: Query }) {
  const { stay } = useNav();
  const { convs, active } = useChats();
  const conv = convs.find((c) => c.id === active) ?? null;
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // a link from another page asks its question here; the address then returns to plain Gemini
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
    const qs = el.querySelectorAll<HTMLElement>('.gm-msg.is-user');
    const last = qs[qs.length - 1];
    el.scrollTop = last ? Math.max(0, last.offsetTop - 16) : 0;
  }, [active, turns]);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, [active]);

  const send = (text: string, id?: AnswerId, lang?: Lang) => {
    if (!text.trim() && !id) return;
    ask(text.trim(), id, lang);
  };
  const follow = (f: Follow) => {
    const id = PREPARED.find((x) => {
      const a = answerById(x)!;
      return a.q.en === f.text || a.q.ar === f.text;
    });
    send(f.text, id, f.lang);
  };

  const empty = !conv || conv.turns.length === 0;
  if (empty) {
    return (
      <div className="view ask gm is-empty">
        <BarHead plain title={L('What do you want to know?', 'ماذا تريد أن تعرف؟')} />
        <div className="gm-hello fit-grow">
          <span className="gm-mark" aria-hidden="true">
            <Sparkles size={26} />
          </span>
          <h1>{tr('Good morning, {name}', { name: OFFICER.name.split(' ')[0] })}</h1>
          <p>{tr('Ask about spending, tenders, suppliers or projects, in Arabic or English.')}</p>
          <Composer onSend={(t) => send(t)} box={box} big />
          <div className="gm-suggest">
            {SUGGEST.map((c) => {
              const a = answerById(c.id)!;
              const lang = askedIn(c.id);
              return (
                <button key={c.id} type="button" className="gm-chip" onClick={() => send(a.q[lang], c.id, lang)}>
                  <em>{c.tag}</em>
                  <span>{a.short ?? a.q[UI]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view ask gm">
      <BarHead plain title={L('What do you want to know?', 'ماذا تريد أن تعرف؟')} />
      <section className="gm-chat fit-grow" aria-label={tr('Conversation')}>
        <header className="gm-top">
          <span className="gm-top-bar" aria-hidden="true" />
          <h1>{conv!.title}</h1>
          <button type="button" className="gm-new" onClick={newChat}>
            <SquarePen size={14} aria-hidden="true" />
            {tr('New chat')}
          </button>
        </header>
        <div className="gm-scroll" ref={scroller}>
          <div className="gm-col">
            {conv!.turns.map((t, i) =>
              t.role === 'user' ? (
                <UserMessage key={t.k} turn={t} initials={OFFICER.initials} />
              ) : t.role === 'live' ? (
                <LiveMessage key={t.k} turn={t} />
              ) : (
                <BotMessage key={t.k} turn={t} last={i === conv!.turns.length - 1} onAsk={follow} />
              ),
            )}
            <div className="gm-tail" aria-hidden="true" />
          </div>
        </div>
        <Composer onSend={(t) => send(t)} box={box} />
      </section>
    </div>
  );
}

/* ───────────────────────── the box ───────────────────────── */

export function Composer({ onSend, box, big, hint }: { onSend: (t: string) => void; box: RefObject<HTMLTextAreaElement | null>; big?: boolean; hint?: string }) {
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
    el.style.height = `${Math.min(el.scrollHeight, big ? 140 : 110)}px`;
  }, [text, box, big]);
  const ar = isArabic(text);
  return (
    <form className={`gm-compose ${big ? 'is-big' : ''}`} onSubmit={submit} role="search" aria-label={tr('Ask a question')}>
      <textarea
        ref={box}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={keys}
        placeholder={hint ?? (big ? tr('Ask anything about spending, tenders, suppliers or projects') : tr('Ask a follow-up'))}
        aria-label={tr('Question')}
        lang={ar ? 'ar' : UI}
        dir="auto"
        autoComplete="off"
      />
      <button className="gm-send" type="submit" disabled={!text.trim()} aria-label={tr('Ask')} title={tr('Ask')}>
        <ArrowUp size={big ? 18 : 16} />
      </button>
    </form>
  );
}
