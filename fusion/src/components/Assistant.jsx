import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UI } from '../data/common';
import { ASSISTANT_TEXT as TX, QA, SUGGESTIONS, matchQuestion } from '../data/assistant';
import { Cite } from './ui';
import { Icon, Spark } from './icons';

/**
 * The Gemini assistant: not a page. It docks over whichever page is open and
 * expands to full screen. Every answer carries numbered sources.
 */
export default function Assistant() {
  const { assistant, setAssistant, page, caseId, t, dir, lang } = useApp();
  const [msgs, setMsgs] = useState([]); // { role: 'user', qa?, text? } | { role: 'bot', qa? } (no qa = fallback)
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const timer = useRef(null);
  const open = assistant !== 'closed';
  const full = assistant === 'full';

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open, full]);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setAssistant(full ? 'docked' : 'closed'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, full, setAssistant]);

  if (!open) return null;

  const context = page === 'studio' ? `studio:${caseId}` : page;
  const asked = new Set(msgs.filter((m) => m.role === 'user' && m.qa).map((m) => m.qa));
  const suggestions = SUGGESTIONS[context].filter((id) => !asked.has(id));

  const ask = (qa, text) => {
    if (busy) return;
    setMsgs((m) => [...m, { role: 'user', qa, text }]);
    setBusy(true);
    timer.current = setTimeout(() => {
      setMsgs((m) => [...m, { role: 'bot', qa }]);
      setBusy(false);
    }, 900);
  };
  const submit = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    ask(matchQuestion(text), text);
  };

  return (
    <>
      {full && <div className="asst-scrim" onClick={() => setAssistant('docked')} />}
      <aside className={`asst ${full ? 'full' : 'docked'}`} role="dialog" aria-label={t(UI.askGemini)} dir={dir} lang={lang}>
        <header className="asst-head">
          <span className="spark"><Spark size={16} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-14 font-extrabold text-ink leading-tight">{t(TX.title)}</div>
            <div className="text-12 text-ink-dim">{t(TX.sub)}</div>
          </div>
          <button type="button" className="icon-btn" onClick={() => setAssistant(full ? 'docked' : 'full')} aria-label={t(full ? TX.dock : TX.full)} title={t(full ? TX.dock : TX.full)}>
            <Icon name={full ? 'collapse' : 'expand'} size={15} />
          </button>
          <button type="button" className="icon-btn" onClick={() => setAssistant('closed')} aria-label={t(UI.close)} title={t(UI.close)}>
            <Icon name="close" size={15} />
          </button>
        </header>

        <div className="asst-body" ref={bodyRef} aria-live="polite">
          <div className="msg-bot">{t(TX.hello)}</div>
          {msgs.map((m, i) => {
            if (m.role === 'user') return <div key={i} className="msg-user">{m.text || t(QA[m.qa].q)}</div>;
            const qa = m.qa && QA[m.qa];
            if (!qa) return <div key={i} className="msg-bot animate-fade-up">{t(TX.fallback)}</div>;
            return (
              <div key={i} className="msg-bot animate-fade-up">
                <div className="trace-panel mb-2">
                  <div className="trace-step !py-1.5">
                    <span className="trace-dot done"><Icon name="check" stroke={3.4} /></span>
                    <span className="min-w-0"><span className="trace-who">{t(TX.title)}</span> <span className="text-ink-md">{t(qa.trace)}</span></span>
                  </div>
                </div>
                <p className="num">
                  {qa.a.map((seg, k) => (seg.c ? <Cite key={k} n={seg.c} title={t(qa.sources[seg.c - 1])} /> : <span key={k}>{t(seg.t)}</span>))}
                </p>
                <div className="msg-sources">
                  <div className="text-11 font-extrabold text-ink-dim upper">{t(UI.sources)}</div>
                  <ol className="list-none">
                    {qa.sources.map((s, k) => (
                      <li key={k}><Cite n={k + 1} /><span className="num">{t(s)}</span></li>
                    ))}
                  </ol>
                </div>
              </div>
            );
          })}
          {busy && (
            <div className="msg-bot flex items-center gap-2.5" style={{ width: 'fit-content' }}>
              <span className="typing" aria-hidden="true"><span /><span /><span /></span>
              <span className="text-12 text-ink-dim">{t(TX.thinking)}</span>
            </div>
          )}
        </div>

        <footer className="asst-foot">
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2.5" role="group" aria-label={t(TX.suggested)}>
              {suggestions.map((id) => (
                <button key={id} type="button" className="suggestion-chip" disabled={busy} onClick={() => ask(id)}>
                  {t(QA[id].q)}
                </button>
              ))}
            </div>
          )}
          <form className="asst-input" onSubmit={submit}>
            <input
              ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)}
              placeholder={t(TX.placeholder[page])} aria-label={t(TX.placeholder[page])}
            />
            <button type="submit" className="asst-send" disabled={busy || !input.trim()} aria-label={t(TX.send)}>
              <Icon name="send" size={15} className="flip-rtl" />
            </button>
          </form>
        </footer>
      </aside>
    </>
  );
}
