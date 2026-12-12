import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { streamChat } from '../services/api';
import { AX } from '../data/assistant';

const AppContext = createContext(null);

// Conversations with the assistant are kept in the browser, newest first.
const STORE_KEY = 'fusion_chats_v1';
const LANG_KEY = 'fusion_lang';
const MAX_CHATS = 20;
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// The welcome line is drawn in the current language, so it carries no text of its own.
const freshChat = () => ({ id: genId(), title: null, messages: [{ role: 'assistant', welcome: true }] });

function loadStored() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (Array.isArray(raw?.chats) && raw.chats.length && raw.chats.every((c) => c?.id && Array.isArray(c.messages))) return raw;
  } catch { /* private mode or a corrupt entry */ }
  return null;
}

/**
 * Global app state: language, current page, the two investigations, the daily
 * brief and the assistant's conversations. The watch itself lives in memory (a
 * reload returns it to 08:00); conversations are kept in the browser.
 */
export function AppProvider({ children }) {
  // Arabic first; a reader's own choice of language is kept for their next visit.
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
  });
  const [page, setPage] = useState('watch');
  const [caseId, setCaseId] = useState('a');
  // status: 'open' → 'confirmed' (analyst accepted the proposed verdict) or
  // 'returned' (analyst asked for more evidence). inBrief: added to today's brief.
  const [cases, setCases] = useState({
    a: { status: 'open', inBrief: false },
    b: { status: 'open', inBrief: false },
  });
  const [briefApproved, setBriefApproved] = useState(false);
  const [briefDay, setBriefDay] = useState('today'); // which daily brief is open
  const [watchFocus, setWatchFocus] = useState(null); // a development to select when the map opens

  // ── The assistant ──
  const stored = useMemo(loadStored, []);
  const [chats, setChats] = useState(() => stored?.chats || [freshChat()]);
  const [activeChatId, setActiveChatId] = useState(() => stored?.activeChatId || null);
  const [loadingChatId, setLoadingChatId] = useState(null); // the conversation being answered
  const [liveSteps, setLiveSteps] = useState([]);
  const [draft, setDraft] = useState(''); // the answer as it is being written
  const [lastAnswer, setLastAnswer] = useState(null); // { id, text } of the newest answer, for spoken replies
  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0];

  const busyRef = useRef(false);
  const live = useRef({});
  live.current = { lang, cases, briefApproved, activeChat };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = lang === 'ar' ? 'FUSION · مركز الرصد الوطني' : 'FUSION · National Watch Center';
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* storage unavailable */ }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ activeChatId: activeChat.id, chats: chats.slice(0, MAX_CHATS) }));
    } catch { /* quota or private mode */ }
  }, [chats, activeChat.id]);

  /** Pick the string for the current language from an { ar, en } pair. */
  const t = useCallback((pair) => (pair == null ? '' : typeof pair === 'string' ? pair : pair[lang] ?? pair.en ?? ''), [lang]);

  /** Go somewhere specific: a case in the Studio, a development on the map, a day's brief. */
  const go = useCallback((to) => {
    if (to.caseId) setCaseId(to.caseId);
    if ('dev' in to) setWatchFocus(to.dev);
    if (to.day) setBriefDay(to.day);
    setPage(to.page);
  }, []);
  const investigate = useCallback((id) => go({ page: 'studio', caseId: id }), [go]);
  const showOnMap = useCallback((dev) => go({ page: 'watch', dev }), [go]);
  const openBrief = useCallback((day = 'today') => go({ page: 'briefs', day }), [go]);

  const setCaseStatus = useCallback((id, status) => {
    setCases((c) => ({ ...c, [id]: { ...c[id], status, inBrief: status === 'confirmed' ? c[id].inBrief : false } }));
    if (status !== 'confirmed') setBriefApproved(false);
  }, []);

  const addToBrief = useCallback((id) => {
    setCases((c) => ({ ...c, [id]: { ...c[id], inBrief: true } }));
    setBriefApproved(false); // a new finding always needs a fresh approval
  }, []);

  const createNewChat = useCallback(() => {
    const c = freshChat();
    setChats((p) => [c, ...p]);
    setActiveChatId(c.id);
  }, []);

  const addMessage = useCallback((chatId, msg) => {
    setChats((p) => p.map((c) => {
      if (c.id !== chatId) return c;
      const updated = { ...c, messages: [...c.messages, msg] };
      if (msg.role === 'user' && !c.title) updated.title = msg.content.slice(0, 42) + (msg.content.length > 42 ? '…' : '');
      return updated;
    }));
  }, []);

  const renameChat = useCallback((chatId, title) => {
    setChats((p) => p.map((c) => (c.id === chatId ? { ...c, title } : c)));
  }, []);

  const deleteChat = useCallback((chatId) => {
    setChats((p) => {
      const rest = p.filter((c) => c.id !== chatId);
      const next = rest.length ? rest : [freshChat()]; // there is always one conversation
      setActiveChatId((curr) => (next.some((c) => c.id === curr) ? curr : next[0].id));
      return next;
    });
  }, []);

  /**
   * Put a question to the assistant in the active conversation. The server gets
   * the question, the recent turns and the analyst's decisions so far, and streams
   * back agent steps, the answer as it is written, then the finished answer.
   */
  const send = useCallback(async (text, scenarioId = null) => {
    const q = (text || '').trim();
    const { activeChat: chat, lang: lg, cases: cs, briefApproved: approved } = live.current;
    if (!q || busyRef.current || !chat) return;
    busyRef.current = true;
    const chatId = chat.id;
    const history = chat.messages
      .map((m) => (m.role === 'user' ? { role: 'user', text: m.content } : { role: 'assistant', text: m.data?.answer || '' }))
      .filter((m) => m.text).slice(-12);
    addMessage(chatId, { role: 'user', content: q });
    setLoadingChatId(chatId);
    setLiveSteps([]);
    setDraft('');
    try {
      let finalData = null;
      await streamChat({ message: q, sessionId: chatId, lang: lg, scenarioId, state: { cases: cs, briefApproved: approved }, history }, (ev) => {
        if (ev.type === 'step') setLiveSteps((prev) => [...prev, ev]);
        else if (ev.type === 'delta') setDraft((prev) => prev + ev.text);
        else if (ev.type === 'clear') setDraft('');
        else if (ev.type === 'reset') { setDraft(''); setLiveSteps([]); }
        else if (ev.type === 'final') finalData = ev;
      });
      if (finalData) {
        addMessage(chatId, { role: 'assistant', data: finalData, query: q });
        setLastAnswer({ id: genId(), text: finalData.answer });
      } else {
        addMessage(chatId, { role: 'assistant', error: AX.errEmpty });
      }
    } catch (e) {
      const error = e.code === 'idle' ? AX.errIdle : e.code === 'busy' ? AX.errBusy : e.code === 'rate' ? AX.errRate : e.code === 'http' ? AX.errHttp(e.status) : AX.errNet;
      addMessage(chatId, { role: 'assistant', error });
    }
    busyRef.current = false;
    setLoadingChatId(null);
    setLiveSteps([]);
    setDraft('');
  }, [addMessage]);

  /** Ask from another page: open the assistant and put the question in the active conversation. */
  const askAssistant = useCallback((text, scenarioId = null) => {
    setPage('assistant');
    send(text, scenarioId);
  }, [send]);

  const value = useMemo(
    () => ({
      lang, setLang, ar: lang === 'ar', dir: lang === 'ar' ? 'rtl' : 'ltr', t,
      page, setPage, go, caseId, setCaseId, investigate, showOnMap, openBrief,
      cases, setCaseStatus, addToBrief,
      briefApproved, setBriefApproved, briefDay, setBriefDay,
      watchFocus, setWatchFocus,
      chats, activeChat, activeChatId: activeChat.id, setActiveChatId,
      createNewChat, renameChat, deleteChat,
      loading: loadingChatId != null, loadingChatId, liveSteps, draft, lastAnswer, send, askAssistant,
    }),
    [lang, t, page, go, caseId, investigate, showOnMap, openBrief, cases, setCaseStatus, addToBrief,
      briefApproved, briefDay, watchFocus, chats, activeChat, createNewChat, renameChat, deleteChat,
      loadingChatId, liveSteps, draft, lastAnswer, send, askAssistant],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
