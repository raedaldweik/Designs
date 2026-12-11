import { Fragment, useEffect, useRef, useState, type FormEvent, type WheelEvent } from 'react';
import { ArrowUpRight, CornerDownLeft, Info, Send, Sparkles, X } from 'lucide-react';
import type { Query, Route } from '../App';
import { answer, chipOf, chipTurn, SUGGESTIONS, whyTurn, type ChipId, type Cite, type Ctx, type Turn } from '../data/assistant';
import { HERO_ID, tenderById } from '../data/tenders';
import { SimTag } from './ui';
import { AR, L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';

/** a turn in the other language carries that language's script, direction and font */
const OTHER = L('ar', 'en');

type Said = { key: string; turn: Turn; chip?: ChipId };

/** Latin inside Arabic text (references, initials, product names) is isolated so it keeps its own order. */
const LATIN = /([A-Za-z][A-Za-z0-9.\-·:/ ]*[A-Za-z0-9.]|[A-Za-z])/g;
function Text({ text, ar }: { text: string; ar: boolean }) {
  return (
    <>
      {text.split('**').map((s, i) => {
        const body = ar ? s.split(LATIN).map((p, j) => (j % 2 ? <bdi key={j}>{p}</bdi> : p)) : s;
        return i % 2 ? <b key={i}>{body}</b> : <Fragment key={i}>{body}</Fragment>;
      })}
    </>
  );
}

/**
 * The assistant, docked beside the page under the bar. It leaves the page usable: no scrim, the page
 * keeps its scroll and its keyboard, and the panel stays open while its links are followed. Answers are
 * scripted in this build; the layout is what a grounded answer would use.
 */
export function Assistant({
  route, onClose, onOpenFile, onOpenNetwork, onOpenTenders, onOpenCase, onOpenContract, onOpenRequest, onOpenSupplier, onOpenMethod, onOpenAnalytics,
}: {
  route: Route;
  onClose: () => void;
  onOpenFile: (id: string, tab?: string) => void;
  onOpenNetwork: () => void;
  onOpenTenders: (scope: Query) => void;
  onOpenCase: (id: string) => void;
  onOpenContract: (id: string) => void;
  onOpenRequest: (id: string) => void;
  onOpenSupplier: (id: string) => void;
  onOpenMethod: (view?: 'data' | 'architecture') => void;
  /** the ministry scorecard, with a ministry selected; without it the address is set and the app follows it */
  onOpenAnalytics?: (ministry?: string) => void;
}) {
  const focus = route.tab === 'tender' && route.id ? (tenderById(route.id) ?? null) : null;
  const { rulings, holds } = useSession();
  const ctx: Ctx = { focus: focus?.id ?? null, rulings, holds };
  // the first answer is about what was in view when the panel opened, with figures that follow today's decisions
  const [openedOn] = useState(() => focus?.id ?? null);
  const own = openedOn ? whyTurn(openedOn) : null;
  const firstChip: ChipId | undefined = !own ? 'pause' : openedOn === HERO_ID ? 'why' : undefined;
  const first: Said = { key: 'open', turn: own ?? chipTurn('pause', ctx), chip: firstChip };
  const [said, setSaid] = useState<Said[]>([]);
  const turns = [first, ...said];
  const [text, setText] = useState('');

  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // focus goes to the question box on open, and back to where it was on close
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    input.current?.focus({ preventScroll: true });
    return () => {
      const at = document.activeElement;
      if ((!at || at === document.body) && from?.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  // Escape closes it from inside; ⌘K or Ctrl+K from the page comes back to the question box
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = box.current;
      if (!el) return;
      const at = document.activeElement;
      const inside = el.contains(at);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !inside) {
        e.preventDefault();
        e.stopPropagation();
        input.current?.focus();
        return;
      }
      if (e.key !== 'Escape') return;
      const idle = (!at || at === document.body) && !document.querySelector('.drawer.preview');
      if (inside || idle) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', on, true);
    return () => window.removeEventListener('keydown', on, true);
  }, [onClose]);

  // a new question scrolls to its own top, so the answer is read from its start
  useEffect(() => {
    const b = body.current;
    const q = b?.querySelector<HTMLElement>('[data-last]');
    if (b && q && said.length) b.scrollTo({ top: q.offsetTop - 12, behavior: 'smooth' });
  }, [said.length]);

  const add = (turn: Turn, chip?: ChipId) => setSaid((x) => [...x, { key: `t${x.length}`, turn, chip }]);
  const ask = (q: string) => add(answer(q, ctx), chipOf(q));
  const send = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    ask(q);
    setText('');
  };
  const follow = (c: Cite) => {
    const to = c.to;
    if (to.kind === 'tender') onOpenFile(to.id, to.tab);
    else if (to.kind === 'network') onOpenNetwork();
    else if (to.kind === 'case') onOpenCase(to.id);
    else if (to.kind === 'contract') onOpenContract(to.id);
    else if (to.kind === 'request') onOpenRequest(to.id);
    else if (to.kind === 'supplier') onOpenSupplier(to.id);
    else if (to.kind === 'method') onOpenMethod(to.view);
    else if (to.kind === 'analytics') {
      if (onOpenAnalytics) onOpenAnalytics(to.ministry);
      else window.location.hash = to.ministry ? `#analytics?m=${to.ministry}` : '#analytics';
    } else onOpenTenders(to.scope);
    // where the panel covers the page, it steps aside for the record
    if (window.innerWidth < 900) onClose();
  };
  const asked = (id: ChipId) => turns.some((t) => t.chip === id);
  const left = SUGGESTIONS.filter((s) => !asked(s.id));
  // after the first question the suggestions fold into one row, so the answer keeps the room
  const folded = said.length > 0;
  const [about, setAbout] = useState(false);
  // the folded row scrolls sideways; a mouse wheel moves it too
  const sideways = (e: WheelEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    el.scrollLeft += AR ? -e.deltaY : e.deltaY;
  };

  return (
    <div className="drawer ask" role="dialog" aria-modal="false" aria-label={tr('Assistant')} ref={box}>
      <div className="drawer-head">
        <span className="spark-badge">
          <Sparkles size={15} />
        </span>
        <h2>{tr('Assistant')}</h2>
        <SimTag label={tr('Scripted')} />
        <span className="sp" />
        <button className="bar-btn icon" onClick={onClose} aria-label={tr('Close')} title={`${tr('Close')} · Esc`}>
          <X size={15} />
        </button>
      </div>
      {focus && (
        <p className="ask-ctx">
          <span>{tr('In view')}</span>
          <b className="mono">{focus.id}</b>
          <em>{focus.title}</em>
        </p>
      )}
      <div className="drawer-body" ref={body} tabIndex={0} role="log" aria-label={tr('Conversation')}>
        {turns.map((s, n) => {
          const t = s.turn;
          // the text of an answer is Arabic in the Arabic interface, unless it was asked in English
          const ar = AR !== !!t.other;
          return (
            <Fragment key={s.key}>
              <div className={`msg-q ${t.other ? OTHER : ''}`} lang={t.other ? OTHER : undefined} dir="auto" data-last={n === turns.length - 1 && n > 0 ? '' : undefined}>
                {t.q}
              </div>
              <div className="msg-a">
                <span className="spark-badge sm" style={{ marginTop: 2 }}>
                  <Sparkles size={11} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className={t.other ? OTHER : ''} lang={t.other ? OTHER : undefined} dir={t.other ? (ar ? 'rtl' : 'ltr') : undefined}>
                    <p>
                      <Text text={t.a.lead} ar={ar} />
                    </p>
                    {t.a.points && (
                      <ul>
                        {t.a.points.map((p, j) => (
                          <li key={j}>
                            <Text text={p} ar={ar} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {t.a.close && (
                      <p className="muted">
                        <Text text={t.a.close} ar={ar} />
                      </p>
                    )}
                  </div>
                  {t.cites.length > 0 && (
                    <div className="cites">
                      {t.cites.map((c) => (
                        <button key={c.label} className="cite" onClick={() => follow(c)}>
                          <span dir="auto">{c.label}</span>
                          <ArrowUpRight size={11} className="flip" />
                        </button>
                      ))}
                    </div>
                  )}
                  {t.next && t.next.length > 0 && (
                    <div className="ask-next">
                      {t.next.map((q) => (
                        <button key={q} onClick={() => ask(q)}>
                          <CornerDownLeft size={11} className="flip" />
                          <span dir="auto">{q}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>
      <div className="drawer-foot">
        {left.length > 0 &&
          (folded ? (
            <div className="suggest folded">
              <span className="suggest-k" aria-hidden="true">
                {tr('Suggested')}
              </span>
              <div className="suggest-row" role="group" aria-label={tr('Suggested questions')} tabIndex={0} onWheel={sideways}>
                {left.map((s) => (
                  <button key={s.id} onClick={() => add(chipTurn(s.id, ctx), s.id)}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="suggest" role="group" aria-label={tr('Suggested questions')}>
              {left.map((s) => (
                <button key={s.id} onClick={() => add(chipTurn(s.id, ctx), s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          ))}
        <div className="ask-scope">
          <button type="button" className="ask-about" aria-expanded={about} aria-controls="ask-about" onClick={() => setAbout((a) => !a)}>
            <Info size={12} />
            <span>{tr('Answers cite the sample records and take no action')}</span>
          </button>
          <p id="ask-about" hidden={!about}>
            {tr('Answers draw on the tender files, supplier records and cases in this demonstration, and cite them. The assistant cannot issue a hold, a letter or a referral.')}
          </p>
        </div>
        <form className="ask-input" onSubmit={send}>
          <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Ask a question, or type a reference or a company')} aria-label={tr('Question')} dir="auto" />
          <button className="send" type="submit" aria-label={tr('Send')} disabled={!text.trim()}>
            <Send size={14} className="flip" />
          </button>
        </form>
      </div>
    </div>
  );
}
