import { useCallback, useEffect, useState } from 'react';
import { Bell, ChartColumn, FileSearch, Gavel, Layers, Radar, Sparkles, User, Waypoints } from 'lucide-react';
import iqFlag from 'flag-icons/flags/4x3/iq.svg';
import { Landing } from './views/Landing';
import { Oversight } from './views/Oversight';
import { TenderFile } from './views/TenderFile';
import { Networks } from './views/Networks';
import { CaseDesk } from './views/CaseDesk';
import { Ministries } from './views/Ministries';
import { Fabric } from './views/Fabric';
import { Assistant } from './components/Assistant';
import { Seal } from './components/Seal';
import { useNow } from './components/ui';
import { APPROVALS } from './data/cases';
import { HERO_ID, tenderById } from './data/tenders';
import { baghdadTime } from './lib/format';

export type Tab = 'home' | 'oversight' | 'tender' | 'networks' | 'cases' | 'ministries' | 'fabric';
export type Section = Exclude<Tab, 'home'>;
export type Decision = 'approved' | 'returned';
export type Decisions = Partial<Record<string, Decision>>;

export const SECTIONS: { id: Section; label: string; title: string; ar: string; icon: typeof Radar }[] = [
  { id: 'oversight', label: 'Oversight', title: 'National Oversight', ar: 'الرقابة الوطنية', icon: Radar },
  { id: 'tender', label: 'Tenders', title: 'Tender Files', ar: 'ملفات المناقصات', icon: FileSearch },
  { id: 'networks', label: 'Networks', title: 'Supplier Networks', ar: 'شبكات المورّدين', icon: Waypoints },
  { id: 'cases', label: 'Cases', title: 'Case Desk', ar: 'مكتب القضايا', icon: Gavel },
  { id: 'ministries', label: 'Ministries', title: 'Ministries Brief', ar: 'موجز الوزارات', icon: ChartColumn },
  { id: 'fabric', label: 'Data', title: 'Data and Models', ar: 'البيانات والنماذج', icon: Layers },
];

function readHash(): { tab: Tab; id: string | null } {
  const [t, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  const tab: Tab = SECTIONS.find((x) => x.id === t)?.id ?? 'home';
  const keepsId = tab === 'oversight' || tab === 'tender';
  return { tab, id: keepsId && id && tenderById(id) ? id : null };
}

function Clock() {
  const now = useNow();
  const { time, date } = baghdadTime(new Date(now));
  return (
    <div className="clock">
      <b className="num">{time}</b>
      <small>Baghdad · {date}</small>
    </div>
  );
}

export default function App() {
  const [{ tab, id }, setRoute] = useState(readHash);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);

  const go = useCallback((t: Tab, tid?: string | null) => {
    const keepsId = t === 'oversight' || t === 'tender';
    const next = `#${t}${keepsId && tid ? `/${tid}` : ''}`;
    if (window.location.hash !== next) window.history.pushState(null, '', next);
    setRoute({ tab: t, id: keepsId ? (tid ?? null) : null });
    setAsking(false);
    if (t !== 'oversight') window.scrollTo({ top: 0 });
  }, []);

  const pending = APPROVALS.filter((a) => !decisions[a.id]).length;
  const section = SECTIONS.find((s) => s.id === tab);

  if (tab === 'home' || !section) {
    return (
      <>
        <div className="backdrop" />
        <Landing onEnter={(t) => go(t)} pending={pending} />
      </>
    );
  }

  return (
    <>
      <div className="backdrop" />
      <div className="app">
        <aside className="rail">
          <button className="rail-seal" onClick={() => go('home')} title="Back to the entrance" aria-label="Back to the entrance">
            <Seal size={50} />
          </button>
          <span className="rail-rule" />
          <nav aria-label="Sections">
            {SECTIONS.map((s) => (
              <button key={s.id} aria-current={tab === s.id ? 'page' : undefined} onClick={() => go(s.id)} title={s.title}>
                <s.icon size={19} strokeWidth={1.7} />
                {s.label}
                {s.id === 'cases' && pending > 0 && <span className="count">{pending}</span>}
              </button>
            ))}
          </nav>
          <div className="rail-foot">
            <img src={iqFlag} alt="Flag of Iraq" />
            IRAQ
          </div>
        </aside>

        <div className="stage">
          <header className="strip">
            <div className="lockup">
              <span className="lock-ar" lang="ar">ميزان</span>
              <span className="lock-en">Mizan</span>
              <span className="lock-sub">National Procurement Integrity Platform</span>
            </div>
            <div className="strip-right">
              <span className="sim-flag" title="Every tender, supplier, figure and agent action in this environment is synthetic.">
                Simulated data
              </span>
              <Clock />
              <button className="ask-btn" onClick={() => setAsking(true)}>
                <span className="spark-badge sm">
                  <Sparkles size={12} />
                </span>
                Ask Mizan
              </button>
              <button className="icon-btn" aria-label={`${pending} decisions awaiting approval`} onClick={() => go('cases')}>
                <Bell size={16} />
                {pending > 0 && <span className="dot">{pending}</span>}
              </button>
              <button className="icon-btn" aria-label="Officer profile">
                <User size={16} />
              </button>
            </div>
          </header>

          <main className="main">
            {tab === 'oversight' && <Oversight selectedId={id} onSelect={(tid) => go('oversight', tid)} onOpenFile={(tid) => go('tender', tid)} onOpenCases={() => go('cases')} onAsk={() => setAsking(true)} />}
            {tab === 'tender' && <TenderFile id={id ?? HERO_ID} onSelect={(tid) => go('tender', tid)} onOpenNetwork={() => go('networks')} onOpenCase={() => go('cases')} />}
            {tab === 'networks' && <Networks onOpenFile={() => go('tender', HERO_ID)} />}
            {tab === 'cases' && <CaseDesk decisions={decisions} setDecisions={setDecisions} onOpenFile={() => go('tender', HERO_ID)} />}
            {tab === 'ministries' && <Ministries onOpenFile={(tid) => go('tender', tid)} />}
            {tab === 'fabric' && <Fabric />}
          </main>
        </div>
      </div>
      {asking && <Assistant onClose={() => setAsking(false)} onOpenFile={(tid) => go('tender', tid)} />}
    </>
  );
}
