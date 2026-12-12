import { useApp } from '../context/AppContext';
import { UI } from '../data/common';
import { ASSISTANT_TEXT as TX, CONNECTED_SOURCES, STARTERS, SUGGESTIONS, TOPICS, inBriefCount, pendingCount } from '../data/assistant';
import { ChatComposer, ChatThread } from '../components/Chat';
import { DirArrow, Panel } from '../components/ui';
import { Icon, Spark } from '../components/icons';

/** The assistant as a page: one conversation, connected to every part of the watch center. */
export default function AssistantPage() {
  const { t, chat, chatBusy, ask, clearChat, cases, briefApproved, setPage } = useApp();
  const snap = { cases, briefApproved };
  const empty = chat.length === 0;
  const st = (id) => t({ open: TX.stOpen, confirmed: TX.stConfirmed, returned: TX.stReturned }[cases[id].status]);

  const modules = [
    { id: 'watch', icon: 'globe', name: t(UI.nav.watch), note: t(TX.watchStat).replace('{p}', pendingCount(snap)) },
    { id: 'studio', icon: 'scope', name: t(UI.nav.studio), note: `${t(TX.caseA)}: ${st('a')} · ${t(TX.caseB)}: ${st('b')}` },
    { id: 'briefs', icon: 'file', name: t(UI.nav.briefs), note: t(briefApproved ? TX.briefOk : TX.briefDraft).replace('{k}', inBriefCount(snap)) },
  ];

  const welcome = (
    <div className="asst-welcome">
      <span className="spark lg"><Spark size={26} /></span>
      <h2 className="asst-welcome-t">{t(TX.pageTitle)}</h2>
      <p className="asst-welcome-s">{t(TX.pageSub)}</p>
      <div className="starter-grid">
        {STARTERS.map((g, i) => (
          <div key={i} className="starter-col">
            <div className="starter-group"><Icon name={g.icon} size={13} /> {t(g.group)}</div>
            {g.ids.map((id) => (
              <button key={id} type="button" className="starter-card" disabled={chatBusy} onClick={() => ask(id)}>
                {t(TOPICS[id].q)}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="asst-grid animate-fade-up">
      {/* ── What the assistant is connected to ── */}
      <div className="col">
        <Panel
          title={t(TX.connected)} className="flex-1" scroll
          right={<span className="status-pill"><span className="live-dot" />{t(TX.live)}</span>}
        >
          <div className="conn-label">{t(TX.modules)}</div>
          {modules.map((m) => (
            <button key={m.id} type="button" className="conn-row" onClick={() => setPage(m.id)}>
              <span className="conn-icon"><Icon name={m.icon} size={15} /></span>
              <span className="min-w-0 flex-1">
                <span className="conn-name">{m.name}</span>
                <span className="conn-note num">{m.note}</span>
              </span>
              <DirArrow size={13} />
            </button>
          ))}
          <div className="conn-label mt-3">{t(TX.dataSources)}</div>
          {CONNECTED_SOURCES.map((s) => (
            <button key={s.id} type="button" className="conn-row" disabled={chatBusy} onClick={() => ask(s.id)} title={t(TOPICS[s.id].q)}>
              <span className="conn-icon"><Icon name={s.icon} size={15} /></span>
              <span className="min-w-0 flex-1">
                <span className="conn-name">{t(s.name)}</span>
                <span className="conn-note">{t(s.role)}</span>
              </span>
              <span className="conn-dot" aria-label={t(TX.live)} />
            </button>
          ))}
        </Panel>
      </div>

      {/* ── The conversation ── */}
      <section className="glass-card asst-main flex flex-col min-h-0" aria-label={t(TX.title)}>
        <header className="asst-head">
          <span className="spark"><Spark size={16} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-14 font-extrabold text-ink leading-tight">{t(TX.title)}</h2>
            <div className="text-12 text-ink-dim">{t(TX.sub)}</div>
          </div>
          <button type="button" className="btn btn-secondary" onClick={clearChat} disabled={empty}>
            <Icon name="plus" size={14} stroke={2.4} /> {t(TX.newChat)}
          </button>
        </header>
        <ChatThread intro={empty ? welcome : null} />
        <ChatComposer suggestions={empty ? [] : SUGGESTIONS.assistant} placeholder={t(TX.placeholder.assistant)} autoFocus />
      </section>
    </div>
  );
}
