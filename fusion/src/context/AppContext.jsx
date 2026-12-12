import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const AppContext = createContext(null);

/**
 * Global app state: language, current page, the two investigations and the
 * daily brief. Everything lives in memory; a reload returns the demo to 08:00.
 */
export function AppProvider({ children }) {
  const [lang, setLang] = useState('ar');
  const [page, setPage] = useState('watch');
  const [caseId, setCaseId] = useState('a');
  // status: 'open' → 'confirmed' (analyst accepted the proposed verdict) or
  // 'returned' (analyst asked for more evidence). inBrief: added to today's brief.
  const [cases, setCases] = useState({
    a: { status: 'open', inBrief: false },
    b: { status: 'open', inBrief: false },
  });
  const [briefApproved, setBriefApproved] = useState(false);
  const [assistant, setAssistant] = useState('closed'); // closed | docked | full

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = lang === 'ar' ? 'FUSION · مركز الرصد الوطني' : 'FUSION · National Watch Center';
  }, [lang]);

  /** Pick the string for the current language from an { ar, en } pair. */
  const t = useCallback((pair) => (pair == null ? '' : typeof pair === 'string' ? pair : pair[lang] ?? pair.en ?? ''), [lang]);

  const setCaseStatus = useCallback((id, status) => {
    setCases((c) => ({ ...c, [id]: { ...c[id], status, inBrief: status === 'confirmed' ? c[id].inBrief : false } }));
    if (status !== 'confirmed') setBriefApproved(false);
  }, []);

  const addToBrief = useCallback((id) => {
    setCases((c) => ({ ...c, [id]: { ...c[id], inBrief: true } }));
    setBriefApproved(false); // a new finding always needs a fresh approval
  }, []);

  const investigate = useCallback((id) => {
    setCaseId(id);
    setPage('studio');
  }, []);

  const value = useMemo(
    () => ({
      lang, setLang, ar: lang === 'ar', dir: lang === 'ar' ? 'rtl' : 'ltr', t,
      page, setPage, caseId, setCaseId, investigate,
      cases, setCaseStatus, addToBrief,
      briefApproved, setBriefApproved,
      assistant, setAssistant,
    }),
    [lang, t, page, caseId, investigate, cases, setCaseStatus, addToBrief, briefApproved, assistant],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
