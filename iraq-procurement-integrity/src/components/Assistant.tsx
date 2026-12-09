import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Send, Sparkles, X } from 'lucide-react';
import { SUGGESTIONS, TURNS, type Turn } from '../data/assistant';
import { tenderById } from '../data/tenders';
import { Rich, SimTag } from './ui';

/** The assistant drawer. Answers are scripted in this build; the layout is what a grounded Gemini answer would use. */
export function Assistant({ onClose, onOpenFile }: { onClose: () => void; onOpenFile: (id: string) => void }) {
  const [turns, setTurns] = useState<Turn[]>([TURNS.pause]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  useEffect(() => {
    if (turns.length > 1) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label="Ask Mizan">
        <header className="drawer-head">
          <span className="spark-badge">
            <Sparkles size={15} />
          </span>
          <h3>Ask Mizan</h3>
          <SimTag label="Scripted" />
          <span className="sp" />
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </header>
        <div className="drawer-body">
          {turns.map((t, i) => (
            <div key={i} style={{ display: 'contents' }}>
              <div className={`msg-q ${t.ar ? 'ar' : ''}`} lang={t.ar ? 'ar' : undefined}>
                {t.q}
              </div>
              <div className="msg-a">
                <span className="spark-badge sm" style={{ marginTop: 2 }}>
                  <Sparkles size={11} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className={t.ar ? 'ar ar-answer' : ''} lang={t.ar ? 'ar' : undefined}>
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
                          <ArrowUpRight size={11} />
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
              <button key={s.id} className={s.ar ? 'ar' : ''} lang={s.ar ? 'ar' : undefined} onClick={() => setTurns((x) => [...x, TURNS[s.id]])}>
                {s.label}
              </button>
            ))}
          </div>
          <label className="ask-input">
            <input placeholder="Ask in Arabic or English" aria-label="Ask Mizan" />
            <button className="icon-btn" aria-label="Send" style={{ width: 30, height: 30 }}>
              <Send size={14} />
            </button>
          </label>
        </footer>
      </aside>
    </>
  );
}
