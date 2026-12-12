import { Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { UI } from './data/common';
import GlobalWatch from './pages/GlobalWatch';
import Assistant from './components/Assistant';
import { Segmented } from './components/ui';
import { Spark } from './components/icons';

// The Studio (charts), the brief and the assistant page load on first visit;
// the watch map is the landing page.
const FusionStudio = lazy(() => import('./pages/FusionStudio'));
const Briefings = lazy(() => import('./pages/Briefings'));
const AssistantPage = lazy(() => import('./pages/AssistantPage'));

function Bokeh() {
  return (
    <div className="bokeh-layer" aria-hidden="true">
      <div className="bokeh-dot bk-lapis a1" /><div className="bokeh-dot bk-sand a2" />
      <div className="bokeh-dot bk-amber a3" /><div className="bokeh-dot bk-lapis a4" />
      <div className="bokeh-dot bk-sand a5" />
    </div>
  );
}

function Header() {
  const { t, lang, setLang, page, setPage, setAssistant, assistant } = useApp();
  const pages = [
    { id: 'watch', label: t(UI.nav.watch) },
    { id: 'studio', label: t(UI.nav.studio) },
    { id: 'briefs', label: t(UI.nav.briefs) },
    { id: 'assistant', label: t(UI.nav.assistant) },
  ];
  return (
    <header className="app-header">
      <button type="button" className="brand-home" onClick={() => setPage('watch')} aria-label={t(UI.home)} title={t(UI.home)}>
        <img src={`${import.meta.env.BASE_URL}iraq-emblem.svg`} alt={t(UI.republic)} className="brand-logo" />
      </button>
      <div className="title-block">
        <div className="header-eyebrow">{t(UI.republic)}</div>
        <div className="title-row">
          <h1 className="app-title">{UI.product} {t(UI.center)}</h1>
          <div className="accent-line" />
        </div>
        <nav className="nav-row" aria-label={t(UI.center)}>
          <Segmented options={pages} value={page} onChange={setPage} label={t(UI.center)} />
          <span className="nav-divider" />
          <span className="status-pill num"><span className="live-dot" />{t(UI.clock[page])}</span>
        </nav>
      </div>
      <div className="header-actions">
        <Segmented
          options={[{ id: 'ar', label: 'العربية' }, { id: 'en', label: 'English' }]}
          value={lang} onChange={setLang} label="Language / اللغة"
        />
        {page !== 'assistant' && (
          <button
            type="button" className="gemini-btn"
            onClick={() => setAssistant(assistant === 'closed' ? 'docked' : 'closed')}
            aria-expanded={assistant !== 'closed'}
          >
            <span style={{ color: 'var(--brand)' }}><Spark size={15} /></span>
            {t(UI.ask)}
          </button>
        )}
      </div>
    </header>
  );
}

function Layout() {
  const { page, dir, lang } = useApp();
  return (
    <div className="app-shell" dir={dir} lang={lang}>
      <Bokeh />
      <Header />
      <main className="page">
        <Suspense fallback={null}>
          {page === 'watch' && <GlobalWatch />}
          {page === 'studio' && <FusionStudio />}
          {page === 'briefs' && <Briefings />}
          {page === 'assistant' && <AssistantPage />}
        </Suspense>
      </main>
      <Assistant />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
