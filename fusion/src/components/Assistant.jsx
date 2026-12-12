import { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { UI } from '../data/common';
import { ASSISTANT_TEXT as TX, SUGGESTIONS } from '../data/assistant';
import { ChatComposer, ChatThread } from './Chat';
import { Icon, Spark } from './icons';

/**
 * The assistant docked beside the work. It shares one conversation with the
 * Digital Assistant page; the expand button opens that page.
 */
export default function Assistant() {
  const { assistant, setAssistant, page, setPage, caseId, t, dir, lang } = useApp();
  const open = assistant !== 'closed' && page !== 'assistant';

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setAssistant('closed'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setAssistant]);

  if (!open) return null;
  const context = page === 'studio' ? `studio:${caseId}` : page;

  return (
    <aside className="asst docked" role="dialog" aria-label={t(TX.title)} dir={dir} lang={lang}>
      <header className="asst-head">
        <span className="spark"><Spark size={16} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-14 font-extrabold text-ink leading-tight">{t(TX.title)}</div>
          <div className="text-12 text-ink-dim">{t(TX.sub)}</div>
        </div>
        <button type="button" className="icon-btn" onClick={() => setPage('assistant')} aria-label={t(TX.openPage)} title={t(TX.openPage)}>
          <Icon name="expand" size={15} />
        </button>
        <button type="button" className="icon-btn" onClick={() => setAssistant('closed')} aria-label={t(UI.close)} title={t(UI.close)}>
          <Icon name="close" size={15} />
        </button>
      </header>
      <ChatThread intro={<div className="msg-bot">{t(TX.hello)}</div>} />
      <ChatComposer suggestions={SUGGESTIONS[context]} placeholder={t(TX.placeholder[page])} autoFocus />
    </aside>
  );
}
