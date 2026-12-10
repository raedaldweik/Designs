import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Send, Sparkles, X } from 'lucide-react';
import { SUGGESTIONS, TURNS, type Turn } from '../data/assistant';
import { tenderById } from '../data/tenders';
import { Rich, SimTag } from './ui';
import { L, tr } from '../lib/i18n';

/** a turn in the other language carries that language's script, direction and font */
const OTHER = L('ar', 'en');

/** The assistant drawer. Answers are scripted in this build; the layout is what a grounded Gemini answer would use. */
export function Assistant({ onClose, onOpenFile }: { onClose: () => void; onOpenFile: (id: string) => void }) {
  const [turns, setTurns] = useState<Turn[]>([TURNS.pause]);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);

  // focus moves into the drawer when it opens and back to where it was when it closes
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => from?.focus?.();
  }, []);
  // Escape closes; Tab stays inside while the drawer is open
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      const el = box.current;
      if (e.key !== 'Tab' || !el) return;
      const stops = el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href]');
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !el.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  useEffect(() => {
    if (turns.length > 1) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={tr('Assistant')} tabIndex={-1} ref={box}>
        <header className="drawer-head">
          <span className="spark-badge">
            <Sparkles size={15} />
          </span>
          <h2>{tr('Assistant')}</h2>
          <SimTag label={tr('Scripted')} />
          <span className="sp" />
          <button className="bar-btn icon" onClick={onClose} aria-label={tr('Close')}>
            <X size={15} />
          </button>
        </header>
        <div className="drawer-body">
          {turns.map((t, i) => (
            <div key={i} style={{ display: 'contents' }}>
              <div className={`msg-q ${t.other ? OTHER : ''}`} lang={t.other ? OTHER : undefined}>
                {t.q}
              </div>
              <div className="msg-a">
                <span className="spark-badge sm" style={{ marginTop: 2 }}>
                  <Sparkles size={11} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className={t.other ? OTHER : ''} lang={t.other ? OTHER : undefined}>
                    <p>{t.a.lead}</p>
                    {t.a.points && (
                      <ul>
                        {t.a.points.map((p, j) => (
                          <li key={j}>
                            <Rich text={p} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {t.a.close && <p className="muted">{t.a.close}</p>}
                  </div>
                  <div className="cites">
                    {t.cites.map((c) =>
                      tenderById(c) ? (
                        <button key={c} className="cite" onClick={() => onOpenFile(c)}>
                          {c}
                          <ArrowUpRight size={11} className="flip" />
                        </button>
                      ) : (
                        <span key={c} className="cite">
                          {c}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        <footer className="drawer-foot">
          <div className="suggest">
            {SUGGESTIONS.filter((s) => !turns.includes(TURNS[s.id])).map((s) => (
              <button key={s.id} className={s.other ? OTHER : ''} lang={s.other ? OTHER : undefined} onClick={() => setTurns((x) => [...x, TURNS[s.id]])}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="ask-scope">{tr('Answers draw on the tender files, supplier records and cases in this demonstration, and cite them. The assistant cannot issue a hold, a letter or a referral.')}</p>
          <label className="ask-input">
            <input placeholder={tr('Ask in Arabic or English')} aria-label={tr('Assistant')} />
            <button className="send" aria-label={tr('Send')}>
              <Send size={14} className="flip" />
            </button>
          </label>
        </footer>
      </aside>
    </>
  );
}
