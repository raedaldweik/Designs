import { Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { UI } from './data/common';
import GlobalWatch from './pages/GlobalWatch';
import Assistant from './components/Assistant';
import { Segmented, SimBadge } from './components/ui';
import { Spark } from './components/icons';

// The Studio (charts) and the brief load on first visit; the watch map is the landing page.
const FusionStudio = lazy(() => import('./pages/FusionStudio'));
const Briefings = lazy(() => import('./pages/Briefings'));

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
  ];
  return (
    <header className="app-header">
      <img src={`${import.meta.env.BASE_URL}iraq-emblem.svg`} alt={t(UI.republic)} className="brand-logo" />
      <div className="title-block">
        <div className="header-eyebrow">{t(UI.republic)} · {t(UI.eyebrow)}</div>
        <div className="title-row">
          <h1 className="app-title">
            <img src={`${import.meta.env.BASE_URL}fusion-mark.svg`} alt="" className="brand-mark" />
            <b>{UI.product}</b>
            <span className="title-sub">{t(UI.center)}</span>
          </h1>
          <div className="accent-line" />
        </div>
        <nav className="nav-row" aria-label={t(UI.center)}>
          <Segmented options={pages} value={page} onChange={setPage} label={t(UI.center)} />
          <span className="nav-divider" />
          <span className="status-pill num"><span className="live-dot" />{t(UI.clock[page])}</span>
        </nav>
      </div>
      <div className="header-actions">
        <SimBadge />
        <Segmented
          options={[{ id: 'ar', label: 'العربية' }, { id: 'en', label: 'English' }]}
          value={lang} onChange={setLang} label="Language / اللغة"
        />
        <button
          type="button" className="gemini-btn"
          onClick={() => setAssistant(assistant === 'closed' ? 'docked' : 'closed')}
          aria-expanded={assistant !== 'closed'}
        >
          <span style={{ color: 'var(--brand)' }}><Spark size={15} /></span>
          {t(UI.askGemini)}
        </button>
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
