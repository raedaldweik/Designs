import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const AppContext = createContext(null);

/**
 * Global app state: language, current page, the two investigations, the daily
 * brief and the assistant's conversation. Everything lives in memory; a reload
 * returns the watch center to 08:00.
 */
export function AppProvider({ children }) {
  const [lang, setLang] = useState('ar');
  const [page, setPageRaw] = useState('watch');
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
  const [assistant, setAssistant] = useState('closed'); // closed | docked
  const [chat, setChat] = useState([]); // { role: 'user', qa, text } | { role: 'bot', qa, snap }
  const [chatBusy, setChatBusy] = useState(false);
  const chatTimer = useRef(null);
  const busyRef = useRef(false);
  const stateRef = useRef({ cases, briefApproved });
  stateRef.current = { cases, briefApproved };
  const pageRef = useRef(page);
  pageRef.current = page;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = lang === 'ar' ? 'FUSION · مركز الرصد الوطني' : 'FUSION · National Watch Center';
  }, [lang]);
  useEffect(() => () => clearTimeout(chatTimer.current), []);

  /** Pick the string for the current language from an { ar, en } pair. */
  const t = useCallback((pair) => (pair == null ? '' : typeof pair === 'string' ? pair : pair[lang] ?? pair.en ?? ''), [lang]);

  const setPage = useCallback((p) => {
    setPageRaw(p);
    if (p === 'assistant') setAssistant('closed'); // the page is the assistant; no dock on top of it
  }, []);

  /** Go somewhere specific: a case in the Studio, a development on the map, a day's brief. */
  const go = useCallback((to) => {
    if (to.caseId) setCaseId(to.caseId);
    if ('dev' in to) setWatchFocus(to.dev);
    if (to.day) setBriefDay(to.day);
    setPage(to.page);
  }, [setPage]);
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

  /**
   * Put a question to the assistant. `qa` is a topic id (null when free text
   * matched nothing). The answer is built from the state at the moment of asking.
   */
  const ask = useCallback((qa, text) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setChat((m) => [...m, { role: 'user', qa, text }]);
    setChatBusy(true);
    const snap = stateRef.current;
    chatTimer.current = setTimeout(() => {
      setChat((m) => [...m, { role: 'bot', qa, snap }]);
      setChatBusy(false);
      busyRef.current = false;
    }, 900);
  }, []);
  const clearChat = useCallback(() => {
    clearTimeout(chatTimer.current);
    busyRef.current = false;
    setChatBusy(false);
    setChat([]);
  }, []);
  /** Ask from anywhere: opens the dock unless the assistant page is already showing. */
  const askFrom = useCallback((qa) => {
    if (pageRef.current !== 'assistant') setAssistant('docked');
    ask(qa);
  }, [ask]);

  const value = useMemo(
    () => ({
      lang, setLang, ar: lang === 'ar', dir: lang === 'ar' ? 'rtl' : 'ltr', t,
      page, setPage, go, caseId, setCaseId, investigate, showOnMap, openBrief,
      cases, setCaseStatus, addToBrief,
      briefApproved, setBriefApproved, briefDay, setBriefDay,
      watchFocus, setWatchFocus,
      assistant, setAssistant,
      chat, chatBusy, ask, askFrom, clearChat,
    }),
    [lang, t, page, setPage, go, caseId, investigate, showOnMap, openBrief, cases, setCaseStatus, addToBrief,
      briefApproved, briefDay, watchFocus, assistant, chat, chatBusy, ask, askFrom, clearChat],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
