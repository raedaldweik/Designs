import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UI } from '../data/common';
import { ASSISTANT_TEXT as TX, TOPICS, answerFor, matchQuestion } from '../data/assistant';
import { Cite, DirArrow } from './ui';
import { Icon } from './icons';

/** One answer: what the assistant looked at, the cited text, its sources, and where to go next. */
function BotMessage({ m }) {
  const { t, go } = useApp();
  const [hot, setHot] = useState(null);
  const ans = answerFor(m.qa, m.snap);
  if (!ans) return <div className="msg-bot animate-fade-up">{t(TX.fallback)}</div>;
  const text = (
    <p className="num">
      {ans.a.map((seg, k) =>
        seg.c ? (
          <Cite
            key={k} n={seg.c} hot={hot === seg.c} title={t(ans.sources[seg.c - 1])}
            onClick={() => setHot(hot === seg.c ? null : seg.c)}
          />
        ) : <span key={k}>{t(seg.t)}</span>,
      )}
    </p>
  );
  if (ans.plain) return <div className="msg-bot animate-fade-up">{text}</div>;
  return (
    <div className="msg-bot animate-fade-up">
      <div className="trace-panel mb-2">
        <div className="trace-step !py-1.5">
          <span className="trace-dot done"><Icon name="check" stroke={3.4} /></span>
          <span className="min-w-0"><span className="trace-who">{TX.actor}</span> <span className="text-ink-md">{t(ans.trace)}</span></span>
        </div>
      </div>
      {text}
      <div className="msg-sources">
        <div className="text-11 font-extrabold text-ink-dim upper">{t(UI.sources)}</div>
        <ol className="list-none">
          {ans.sources.map((s, k) => (
            <li key={k} className={hot === k + 1 ? 'hot' : ''}>
              <Cite n={k + 1} hot={hot === k + 1} title={t(TX.showSource)} onClick={() => setHot(hot === k + 1 ? null : k + 1)} />
              <span className="num">{t(s)}</span>
            </li>
          ))}
        </ol>
      </div>
      {ans.actions.length > 0 && (
        <div className="msg-actions">
          {ans.actions.map((act, k) => (
            <button key={k} type="button" className="msg-action" onClick={() => go(act.to)}>
              {t(act.label)} <DirArrow size={12} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The conversation. `intro` is shown above the first message. */
export function ChatThread({ intro, className = '' }) {
  const { chat, chatBusy, t } = useApp();
  const ref = useRef(null);
  useEffect(() => {
    // Follow the conversation; an empty thread stays at the top (the welcome screen).
    if (chat.length || chatBusy) ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
    else ref.current?.scrollTo({ top: 0 });
  }, [chat, chatBusy]);
  return (
    <div className={`asst-body ${className}`} ref={ref} aria-live="polite">
      {intro}
      {chat.map((m, i) =>
        m.role === 'user'
          ? <div key={i} className="msg-user">{m.text || t(TOPICS[m.qa].q)}</div>
          : <BotMessage key={i} m={m} />,
      )}
      {chatBusy && (
        <div className="msg-bot flex items-center gap-2.5" style={{ width: 'fit-content' }}>
          <span className="typing" aria-hidden="true"><span /><span /><span /></span>
          <span className="text-12 text-ink-dim">{t(TX.thinking)}</span>
        </div>
      )}
    </div>
  );
}

/** Suggested questions and the input. Typed text is matched to a topic. */
export function ChatComposer({ suggestions = [], placeholder, autoFocus = false }) {
  const { chat, chatBusy, ask, t } = useApp();
  const [input, setInput] = useState('');
  const inputRef = useRef(null);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const asked = new Set(chat.filter((m) => m.role === 'user' && m.qa).map((m) => m.qa));
  const chips = suggestions.filter((id) => !asked.has(id));
  const submit = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || chatBusy) return;
    setInput('');
    ask(matchQuestion(text), text);
  };

  return (
    <footer className="asst-foot">
      {chips.length > 0 && (
        <div className="chip-row flex flex-wrap gap-1.5 mb-2.5" role="group" aria-label={t(TX.suggested)}>
          {chips.map((id) => (
            <button key={id} type="button" className="suggestion-chip" disabled={chatBusy} onClick={() => ask(id)}>
              {t(TOPICS[id].q)}
            </button>
          ))}
        </div>
      )}
      <form className="asst-input" onSubmit={submit}>
        <input
          ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder} aria-label={placeholder}
        />
        <button type="submit" className="asst-send" disabled={chatBusy || !input.trim()} aria-label={t(TX.send)}>
          <Icon name="send" size={15} className="flip-rtl" />
        </button>
      </form>
    </footer>
  );
}
