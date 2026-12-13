import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Sparkles, SquarePen, X } from 'lucide-react';
import { answerById, type AnswerId, type Lang } from '../data/answers';
import { L } from '../lib/i18n';
import { useNav, type Tab } from '../lib/route';
import { OFFICER } from '../lib/session';
import { Composer } from './Ask';
import { UI } from './ask/parts';
import { type Follow } from './chat/engine';
import { BotMessage, LiveMessage, UserMessage } from './chat/Message';
import { ask, newChat, openFromLink, useChats } from './chat/store';

/* whether the pop-up is open: one small store, so any page can open it with a question */
let isOpen = false;
const subs = new Set<() => void>();
const setOpen = (v: boolean) => {
  isOpen = v;
  subs.forEach((f) => f());
};
const useOpen = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => isOpen,
  );

/** Open the Gemini pop-up on the page in view, asking a prepared question or a typed one. */
export function askGemini(q?: { id?: AnswerId; text?: string }) {
  if (q?.id) openFromLink(`d:${q.id}`, '', q.id, UI);
  else if (q?.text) openFromLink(`t:${q.text}`, q.text);
  setOpen(true);
}

/** The button in the top bar that opens the pop-up; the Gemini tab itself has no need of it. */
export function GeminiButton({ tab }: { tab: Tab }) {
  const open = useOpen();
  if (tab === 'ask' || tab === 'home') return null;
  return (
    <button className="gd14-fab" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="gd14-fab-ic" aria-hidden="true">
        <Sparkles size={15} />
      </span>
      {L('Ask AI', 'اسأل المساعد')}
    </button>
  );
}

/** the questions offered on each page: about what that page shows */
const SUGGEST: Partial<Record<Tab, AnswerId[]>> = {
  overview: ['imaging', 'paidahead', 'yearend'],
  spending: ['yearend', 'cash2027', 'health'],
  projects: ['paidahead', 'stalled', 'schools'],
  tender: ['imaging', 'savings', 'singlebid'],
  networks: ['suppliers', 'matched', 'imaging'],
};
const PREPARED: AnswerId[] = ['imaging', 'stalled', 'yearend', 'paidahead', 'cash2027', 'health', 'schools', 'savings', 'singlebid', 'suppliers', 'matched'];

/**
 * Gemini on every page: a button in the corner opens the same conversation as the Gemini tab in a panel beside the
 * work, with questions about the page in view.
 */
export function GeminiDock({ tab }: { tab: Tab }) {
  const { go } = useNav();
  const open = useOpen();
  const { convs, active } = useChats();
  const conv = convs.find((c) => c.id === active) ?? null;
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const turns = conv?.turns.length ?? 0;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const qs = el.querySelectorAll<HTMLElement>('.gm-msg.is-user');
    const last = qs[qs.length - 1];
    el.scrollTop = last ? Math.max(0, last.offsetTop - 12) : 0;
  }, [active, turns, open]);
  useEffect(() => {
    if (open) box.current?.focus({ preventScroll: true });
  }, [open, active]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.md14') && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  if (tab === 'ask' || tab === 'home') return null;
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

  if (!open) return null;

  return createPortal(
    <aside className="gd14 gm" aria-label={L('AI assistant', 'المساعد الذكي')}>
      <section className="gm-chat">
        <header className="gm-top">
          <span className="gd14-mark" aria-hidden="true">
            <Sparkles size={15} />
          </span>
          <h1>{empty ? L('AI assistant', 'المساعد الذكي') : conv!.title}</h1>
          {!empty && (
            <button type="button" className="gd14-btn" onClick={newChat} title={L('New chat', 'محادثة جديدة')} aria-label={L('New chat', 'محادثة جديدة')}>
              <SquarePen size={15} />
            </button>
          )}
          <button
            type="button"
            className="gd14-btn"
            onClick={() => {
              setOpen(false);
              go('ask');
            }}
            title={L('Open full screen', 'فتح بملء الشاشة')}
            aria-label={L('Open full screen', 'فتح بملء الشاشة')}
          >
            <Maximize2 size={15} />
          </button>
          <button type="button" className="gd14-btn" onClick={() => setOpen(false)} title={L('Close', 'إغلاق')} aria-label={L('Close', 'إغلاق')}>
            <X size={17} />
          </button>
        </header>
        <div className="gm-scroll" ref={scroller}>
          {empty ? (
            <div className="gd14-hello">
              <h2>{L('Ask about this page', 'اسأل عن هذه الصفحة')}</h2>
              <p>{L('In Arabic or English. Every answer shows its sources.', 'بالعربية أو الإنجليزية، وكل جواب يبيّن مصادره.')}</p>
              <div className="gd14-suggest">
                {(SUGGEST[tab] ?? SUGGEST.overview!).map((id) => {
                  const a = answerById(id)!;
                  return (
                    <button key={id} type="button" onClick={() => send(a.q[UI], id, UI)}>
                      <Sparkles size={14} aria-hidden="true" />
                      <span dir="auto">{a.q[UI]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="gm-col">
              {conv!.turns.map((t, i) =>
                t.role === 'user' ? <UserMessage key={t.k} turn={t} initials={OFFICER.initials} /> : t.role === 'live' ? <LiveMessage key={t.k} turn={t} /> : <BotMessage key={t.k} turn={t} last={i === conv!.turns.length - 1} onAsk={follow} />,
              )}
              <div className="gm-tail" aria-hidden="true" />
            </div>
          )}
        </div>
        <Composer onSend={(t) => send(t)} box={box} hint={empty ? L('Ask about spending, tenders, suppliers or projects', 'اسأل عن الإنفاق أو المناقصات أو المجهّزين أو المشاريع') : undefined} />
      </section>
    </aside>,
    document.body,
  );
}
