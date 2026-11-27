import { useCallback, useEffect, useState } from 'react';
import { Bell, ChartColumn, Globe2, Network, User, Workflow } from 'lucide-react';
import { Landing } from './views/Landing';
import { Watch } from './views/Watch';
import { Response } from './views/Response';
import { Executive } from './views/Executive';
import { Fabric } from './views/Fabric';
import { Skyline } from './components/Skyline';
import { APPROVALS } from './data/agents';
import { HERO_ID, crisisById } from './data/crises';
import { useNow } from './components/ui';
import { dohaTime } from './lib/format';
import emblem from './assets/mofa/qatar-emblem@3x.png';
import aircraft from './assets/mofa/evacuation-aircraft@2x.jpg';

type Tab = 'home' | 'watch' | 'response' | 'executive' | 'fabric';
export type Decision = 'approved' | 'rejected';
export type Decisions = Partial<Record<string, { state: Decision; at: number }>>;

const TABS: { id: Exclude<Tab, 'home'>; label: string; icon: typeof Globe2 }[] = [
  { id: 'watch', label: 'Global Watch', icon: Globe2 },
  { id: 'response', label: 'Response Desk', icon: Workflow },
  { id: 'executive', label: 'Executive Brief', icon: ChartColumn },
  { id: 'fabric', label: 'Data & Models', icon: Network },
];

function readHash(): { tab: Tab; id: string | null } {
  const [t, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  const tab: Tab = TABS.find((x) => x.id === t)?.id ?? 'home';
  return { tab, id: tab === 'watch' && id && crisisById(id) ? id : null };
}

function Clock() {
  const now = useNow();
  const { time, date } = dohaTime(new Date(now));
  return (
    <div className="clock">
      <b className="num">{time}</b>
      <small>Doha · {date.replace(/ \d{4}$/, '')}</small>
    </div>
  );
}

export default function App() {
  const [{ tab, id }, setRoute] = useState(readHash);
  const [decisions, setDecisions] = useState<Decisions>({});

  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);

  const go = useCallback((t: Tab, cid?: string | null) => {
    const next = `#${t}${t === 'watch' && cid ? `/${cid}` : ''}`;
    if (window.location.hash !== next) window.history.pushState(null, '', next);
    setRoute({ tab: t, id: t === 'watch' ? (cid ?? null) : null });
    if (t !== 'watch') window.scrollTo({ top: 0 });
  }, []);

  const pending = APPROVALS.filter((a) => !decisions[a.id]).length;

  return (
    <>
      <div className="backdrop" />
      {tab === 'home' ? (
        <Landing onEnter={(t) => go(t)} pending={pending} />
      ) : (
        <>
          {/* page artwork: each room has its own atmosphere */}
          <div className={`artwork art-${tab}`} aria-hidden>
            {tab === 'response' && <img className="art-aircraft" src={aircraft} alt="" />}
            {tab === 'executive' && <Skyline className="art-skyline" />}
            {tab === 'fabric' && <div className="art-grid" />}
          </div>

          <div className="app">
            <header className="topbar">
              <span className="flagmark" aria-hidden />
              <button className="brand" onClick={() => go('home')} title="Back to the entrance">
                <img src={emblem} alt="" />
                <div className="brand-text">
                  <div className="brand-ar" lang="ar">وزارة الخارجية</div>
                  <div className="brand-en">Ministry of Foreign Affairs</div>
                  <div className="brand-sub">Crisis Management Command Center</div>
                </div>
              </button>
              <span className="divider" />
              <nav className="nav" role="tablist" aria-label="Sections">
                {TABS.map((t) => (
                  <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => go(t.id)}>
                    <t.icon size={16} strokeWidth={1.8} />
                    {t.label}
                    {t.id === 'response' && pending > 0 && <span className="count">{pending}</span>}
                  </button>
                ))}
              </nav>
              <div className="top-right">
                <span className="sim-flag" title="Every incident, figure and agent action in this environment is synthetic.">
                  <span>Simulated<span className="long"> data</span></span>
                </span>
                <Clock />
                <button className="icon-btn" aria-label={`${pending} decisions awaiting approval`} onClick={() => go('response')}>
                  <Bell size={16} />
                  {pending > 0 && <span className="dot">{pending}</span>}
                </button>
                <button className="icon-btn" aria-label="Duty officer profile"><User size={16} /></button>
              </div>
            </header>

            <main className="main">
              {tab === 'watch' && (
                <Watch selectedId={id} onSelect={(cid: string | null) => go('watch', cid)} onOpenResponse={() => go('response')} onGoExecutive={() => go('executive')} pending={pending} />
              )}
              {tab === 'response' && <Response decisions={decisions} setDecisions={setDecisions} onOpenFile={() => go('watch', HERO_ID)} />}
              {tab === 'executive' && <Executive onOpenFile={(cid: string) => go('watch', cid)} />}
              {tab === 'fabric' && <Fabric />}
            </main>
          </div>
        </>
      )}
    </>
  );
}
