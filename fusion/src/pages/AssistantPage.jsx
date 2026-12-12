import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getScenarios } from '../services/api';
import { AX, AGENT_ORDER } from '../data/assistant';
import ResponseCard from '../components/ResponseCard';
import SourceViewer from '../components/SourceViewer';
import DetailsPopup from '../components/DetailsPopup';
import { VoiceInput, SpeakerToggle, useSpeaker } from '../components/VoiceControls';
import { AgentChip } from '../components/ui';
import { Icon } from '../components/icons';

const G = `${import.meta.env.BASE_URL}google-g.svg`;

function BotAvatar() {
  return (
    <div className="chat-avatar bot">
      <img src={G} alt="" className="w-full h-full object-contain" />
    </div>
  );
}

/** The Digital Assistant: conversations on the side, one chat with the agents in the middle. */
export default function AssistantPage() {
  const {
    t, lang, chats, activeChat, activeChatId, setActiveChatId, createNewChat, renameChat, deleteChat,
    loading, loadingChatId, liveSteps, draft, lastAnswer, send,
  } = useApp();
  const messages = activeChat?.messages || [];
  const answering = loadingChatId === activeChatId;

  const [input, setInput] = useState('');
  const [scenarios, setScenarios] = useState([]);
  const [llmInfo, setLlmInfo] = useState(null);
  const [source, setSource] = useState(null);
  const [details, setDetails] = useState(null);
  const [voiceLang, setVoiceLang] = useState(lang);
  const [chatMenu, setChatMenu] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const speaker = useSpeaker();
  const inputRef = useRef(null);
  const endRef = useRef(null);
  const spoken = useRef(lastAnswer?.id);

  useEffect(() => {
    let live = true;
    getScenarios(lang).then((r) => {
      if (!live) return;
      setScenarios(r.scenarios || []);
      setLlmInfo({ enabled: r.llm_enabled, model: r.model });
    }).catch(() => live && setScenarios([]));
    return () => { live = false; };
  }, [lang]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, liveSteps, answering, draft]);

  // Read a new answer aloud when spoken answers are on.
  useEffect(() => {
    if (lastAnswer && lastAnswer.id !== spoken.current) { spoken.current = lastAnswer.id; speaker.speak(lastAnswer.text); }
  }, [lastAnswer, speaker]);

  // The conversation menu closes on a press anywhere else, or Esc.
  useEffect(() => {
    if (!chatMenu) return undefined;
    const away = (e) => { if (!e.target.closest?.('.chat-menu, .chat-more')) setChatMenu(null); };
    const esc = (e) => { if (e.key === 'Escape') setChatMenu(null); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [chatMenu]);

  const submit = (text, scenarioId = null) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    setInput('');
    send(q, scenarioId).then(() => inputRef.current?.focus());
  };

  const startRename = (chat) => { setRenaming(chat.id); setRenameValue(chat.title || t(AX.newTitle)); setChatMenu(null); };
  const finishRename = (id) => { if (renameValue.trim()) renameChat(id, renameValue.trim()); setRenaming(null); };

  const doneSteps = liveSteps.filter((s) => s.status === 'done');
  const liveVisible = doneSteps.slice(-6);

  return (
    <div className="chat-page animate-fade-up">

      {/* Side rail: recent conversations and the agent system */}
      <div className="chat-rail">
        <div className="glass-card flex flex-col flex-1 min-h-0">
          <div className="p-4 border-b chat-rule">
            <p className="panel-title">{t(AX.recent)}</p>
          </div>
          <div className="chat-list flex-1 overflow-y-auto p-2 space-y-1">
            {chats.map((chat) => {
              const menuOpen = chatMenu === chat.id;
              return (
                <div key={chat.id} className="relative group">
                  {renaming === chat.id ? (
                    <div className="px-2 py-1.5">
                      <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => finishRename(chat.id)}
                        onKeyDown={(e) => { if (e.key === 'Enter') finishRename(chat.id); if (e.key === 'Escape') setRenaming(null); }}
                        autoFocus aria-label={t(AX.rename)}
                        className="w-full rounded-lg px-2 py-1.5 text-xs border outline-none"
                        style={{ background: 'rgba(255,255,255,0.5)', borderColor: 'var(--brand-hi)', color: 'var(--text)' }} />
                    </div>
                  ) : (
                    <div className="flex items-center">
                      <button type="button" onClick={() => setActiveChatId(chat.id)}
                        className={`chat-item ${chat.id === activeChatId ? 'active' : ''}`}
                        aria-current={chat.id === activeChatId ? 'true' : undefined}>
                        <span className="text-sm" aria-hidden="true">💬</span>
                        <span className="chat-title truncate flex-1" dir="auto">{chat.title || t(AX.newTitle)}</span>
                      </button>
                      <button type="button" className="chat-more" aria-label={t(AX.chatOptions)} aria-expanded={menuOpen}
                        onClick={(e) => { e.stopPropagation(); setChatMenu(menuOpen ? null : chat.id); }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" />
                        </svg>
                      </button>
                    </div>
                  )}
                  {menuOpen && (
                    <div className="chat-menu animate-fade-up" role="menu">
                      <button type="button" role="menuitem" onClick={() => startRename(chat)}>{t(AX.rename)}</button>
                      <button type="button" role="menuitem" className="danger" onClick={() => { setChatMenu(null); deleteChat(chat.id); }}>{t(AX.remove)}</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="p-3 border-t chat-rule">
            <button type="button" onClick={createNewChat} className="chat-new">{t(AX.newChat)}</button>
          </div>
        </div>

        <div className="glass-card p-3.5 shrink-0">
          <p className="panel-title mb-2.5">{t(AX.agentSystem)}</p>
          <div className="flex flex-wrap gap-1.5">
            {AGENT_ORDER.map((a) => <AgentChip key={a} agent={a} />)}
          </div>
          <p className="text-[0.64rem] mt-2 leading-snug" style={{ color: 'var(--text-faint)' }}>
            {llmInfo?.enabled
              ? <>{t(AX.liveNote)[0]}<b style={{ color: 'var(--text-dim)' }}>{t(AX.liveNote)[1]}</b>{t(AX.liveNote)[2]}</>
              : t(AX.directNote)}
          </p>
        </div>
      </div>

      {/* The chat */}
      <div className="glass-card chat-main">
        <img src={G} alt="" className="chat-watermark" />

        <div className="flex items-center justify-between gap-3 px-6 py-3 border-b chat-rule relative z-[5]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-[3px] h-4 rounded shrink-0" style={{ background: 'var(--brand-grad)' }} />
            <span className="chat-title text-sm font-bold truncate" dir="auto" style={{ color: 'var(--text)' }}>{activeChat?.title || t(AX.newTitle)}</span>
          </div>
          <span className="text-[0.68rem] px-2 py-0.5 rounded-full font-semibold shrink-0"
            style={{ background: 'rgba(var(--brand-rgb), 0.08)', color: 'var(--brand-lo)' }}>
            {t(AX.role)}
          </span>
        </div>

        <div className="chat-scroll flex-1 overflow-y-auto px-6 py-5 space-y-5 relative z-[1]" aria-live="polite">
          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-2.5 animate-fade-up ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
              {msg.role === 'user'
                ? <div className="chat-avatar user"><Icon name="user" size={16} /></div>
                : <BotAvatar />}
              <div className="chat-bubble-wrap max-w-[78%] min-w-0">
                {msg.role === 'user' ? (
                  <div className="msg-user-bubble px-4 py-3 chat-text" dir="auto">{msg.content}</div>
                ) : msg.error ? (
                  <div className="msg-bot-bubble px-4 py-3 chat-text" style={{ color: 'var(--danger)' }}>{t(msg.error)}</div>
                ) : msg.welcome ? (
                  <div className="msg-bot-bubble px-4 py-3 chat-text">{t(AX.welcome)}</div>
                ) : (
                  <ResponseCard data={msg.data} onOpenSource={setSource}
                    onOpenDetails={(d) => setDetails({ data: d, query: msg.query })} />
                )}
              </div>
            </div>
          ))}

          {answering && (
            <div className="flex gap-2.5 animate-fade-up">
              <BotAvatar />
              <div className="msg-bot-bubble px-4 py-3 min-w-[240px] max-w-[78%] chat-bubble-wrap">
                {liveVisible.length > 0 && (
                  <div className="mb-2.5 space-y-1.5">
                    {liveVisible.map((s, i, arr) => (
                      <div key={`${doneSteps.length - arr.length + i}`} className="flex items-center gap-2 text-[0.72rem] animate-fade-up"
                        style={{ color: i === arr.length - 1 ? 'var(--brand-lo)' : 'var(--text-dim)' }}>
                        <AgentChip agent={s.agent} />
                        <span className="truncate font-mono text-[0.66rem] shrink-0 max-w-[40%]" dir="ltr">{s.tool}</span>
                        <span className="truncate text-[0.66rem] flex-1 min-w-0">{s.detail}</span>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--v-supported)" strokeWidth="3" className="shrink-0" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </div>
                    ))}
                  </div>
                )}
                {draft && (
                  <div className="mb-2 chat-text whitespace-pre-wrap" dir="auto" style={{ lineHeight: 1.7 }}>
                    {draft.replace(/[*#`]/g, '')}<span className="inline-block w-1.5 h-3.5 ms-0.5 align-middle animate-pulse" style={{ background: 'var(--brand)' }} />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5" aria-hidden="true">
                    {[0, 1, 2].map((j) => (
                      <span key={j} className="w-1.5 h-1.5 rounded-full"
                        style={{ background: 'var(--brand)', opacity: 0.3, animation: `pop 1.4s ease-in-out infinite ${j * 0.15}s` }} />
                    ))}
                  </div>
                  <span className="text-[0.66rem]" style={{ color: 'var(--text-faint)' }}>
                    {draft ? t(AX.writing) : doneSteps.length > 0 ? t(AX.stepsSoFar(doneSteps.length)) : t(AX.working)}
                  </span>
                </div>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Suggested questions and the input bar */}
        <div className="chat-foot px-5 pb-4 pt-1 relative z-[1]">
          {scenarios.length > 0 && (
            <div className="chip-row flex flex-wrap gap-1.5 mb-2">
              {scenarios.map((s) => (
                <button type="button" key={s.id} className="suggestion-chip" disabled={loading} title={s.question}
                  onClick={() => submit(s.question, s.id)}>
                  <span className="chip-tag">{s.tag}</span>
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <div className="chat-input">
            <VoiceInput onTranscript={(text) => submit(text)} disabled={loading} lang={voiceLang} />
            <button type="button" onClick={() => setVoiceLang(voiceLang === 'en' ? 'ar' : 'en')} title={t(AX.voiceLang)} aria-label={t(AX.voiceLang)}
              className="chat-tool lang">
              {voiceLang === 'en' ? 'EN' : 'ع'}
            </button>
            <SpeakerToggle speaker={speaker} />
            <textarea ref={inputRef} rows="1" value={input} dir="auto"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
              placeholder={t(AX.placeholder)} aria-label={t(AX.placeholder)} />
            <button type="button" onClick={() => submit()} disabled={loading || !input.trim()} className="chat-send" aria-label={t(AX.send)} title={t(AX.send)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flip-rtl" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {source && <SourceViewer source={source} onClose={() => setSource(null)} />}
      {details && (
        <DetailsPopup data={details.data} query={details.query} onClose={() => setDetails(null)} onOpenSource={setSource} />
      )}
    </div>
  );
}
