import { useCallback, useEffect, useState } from 'react';
import { Bell, ChartColumn, Globe2, Network, User, Workflow } from 'lucide-react';
import { Watch } from './views/Watch';
import { Response } from './views/Response';
import { Executive } from './views/Executive';
import { Fabric } from './views/Fabric';
import { APPROVALS } from './data/agents';
import { HERO_ID, crisisById } from './data/crises';
import { SOURCES } from './data/sources';
import { useNow } from './components/ui';
import { dohaTime } from './lib/format';
import headerBg from './assets/mofa/header-background@2x.jpg';
import emblem from './assets/mofa/qatar-emblem@3x.png';

type Tab = 'watch' | 'response' | 'executive' | 'fabric';
export type Decision = 'approved' | 'rejected';
export type Decisions = Partial<Record<string, { state: Decision; at: number }>>;

const TABS: { id: Tab; label: string; icon: typeof Globe2 }[] = [
  { id: 'watch', label: 'Global Watch', icon: Globe2 },
  { id: 'response', label: 'Response Desk', icon: Workflow },
  { id: 'executive', label: 'Executive Brief', icon: ChartColumn },
  { id: 'fabric', label: 'Data & Models', icon: Network },
];

function readHash(): { tab: Tab; id: string | null } {
  const [t, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  const tab = (TABS.find((x) => x.id === t)?.id ?? 'watch') as Tab;
  return { tab, id: tab === 'watch' && id && crisisById(id) ? id : null };
}

function Clock() {
  const now = useNow();
  const { time, date } = dohaTime(new Date(now));
  return (
    <div className="clock">
      <small>Doha (AST)</small>
      <b className="num">{time}</b>
      <small>{date}</small>
    </div>
  );
}

export default function App() {
  const [{ tab, id }, setRoute] = useState(readHash);
  const [decisions, setDecisions] = useState<Decisions>({});

  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const go = useCallback((t: Tab, cid?: string | null) => {
    const next = `#${t}${t === 'watch' && cid ? `/${cid}` : ''}`;
    if (window.location.hash !== next) window.history.pushState(null, '', next);
    setRoute({ tab: t, id: t === 'watch' ? (cid ?? null) : null });
    if (t !== 'watch') window.scrollTo({ top: 0 });
  }, []);

  const pending = APPROVALS.filter((a) => !decisions[a.id]).length;
  const live = SOURCES.filter((s) => s.status === 'live').length;

  return (
    <>
      <div className="backdrop" />
      <div className="app">
        <header className="hdr">
          <div className="hdr-bg" style={{ backgroundImage: `url(${headerBg})` }} />
          <div className="hdr-scrim" />
          <div className="hdr-inner">
            <div className="brand">
              <div className="brand-text">
                <div className="brand-ar" lang="ar">وزارة الخارجية</div>
                <div className="brand-en">Ministry of Foreign Affairs</div>
                <div className="brand-sub">State of Qatar • <span className="ar-inline" lang="ar">دولة قطر</span></div>
              </div>
              <img src={emblem} alt="" />
            </div>
            <div className="hdr-div" />
            <div className="hdr-title">
              <h1>Crisis Management Command Center</h1>
              <p>Global Situational Awareness<i>•</i>Citizen Safety<i>•</i>Humanitarian Response</p>
            </div>
            <div className="hdr-right">
              <span className="demo-flag" title="Concept demo. Every incident, figure and timing is simulated. Not an official system.">Demo · synthetic data</span>
              <Clock />
              <button className="icon-btn" aria-label={`${pending} decisions awaiting approval`} onClick={() => go('response')}>
                <Bell size={17} />
                {pending > 0 && <span className="dot">{pending}</span>}
              </button>
              <button className="icon-btn" aria-label="Duty officer profile"><User size={17} /></button>
            </div>
          </div>
        </header>

        <div className="navrow">
          <nav className="nav" role="tablist" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => go(t.id)}>
                <t.icon size={17} strokeWidth={1.9} />
                {t.label}
                {t.id === 'response' && pending > 0 && <span className="count">{pending}</span>}
              </button>
            ))}
          </nav>
          <div className="nav-right">
            <span className="status-pill"><span className="live-dot" /><b>{live}</b> of {SOURCES.length} sources live</span>
            <span className="status-pill">Data residency <b>Qatar</b></span>
          </div>
        </div>

        <main className="main">
          {tab === 'watch' && (
            <Watch selectedId={id} onSelect={(cid) => go('watch', cid)} onOpenResponse={() => go('response')} onGoExecutive={() => go('executive')} pending={pending} />
          )}
          {tab === 'response' && <Response decisions={decisions} setDecisions={setDecisions} onOpenFile={() => go('watch', HERO_ID)} />}
          {tab === 'executive' && <Executive onOpenFile={(cid) => go('watch', cid)} />}
          {tab === 'fabric' && <Fabric />}
        </main>
      </div>
    </>
  );
}
