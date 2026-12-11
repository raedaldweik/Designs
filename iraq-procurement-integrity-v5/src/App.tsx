import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bell, ChartColumn, FileSearch, Gavel, Layers, Radar, ReceiptText, Sparkles, Waypoints } from 'lucide-react';
import { Landing } from './views/Landing';
import { Oversight } from './views/Oversight';
import { Tenders } from './views/Tenders';
import { TenderFile } from './views/TenderFile';
import { Networks } from './views/Networks';
import { Contracts, CONTRACTS_VIEWS, type ContractsView } from './views/Contracts';
import { CaseDesk } from './views/CaseDesk';
import { Analytics, ANALYTICS_VIEWS, type AnalyticsView } from './views/Analytics';
import { Fabric, FABRIC_VIEWS, type FabricView } from './views/Fabric';
import { Brief } from './views/Brief';
import { Assistant } from './components/Assistant';
import { Emblem } from './components/ministry';
import { Clock, LangButton } from './components/ui';
import { APPROVALS } from './data/cases';
import { HERO_ID, tenderById } from './data/tenders';
import { L, tr } from './lib/i18n';

export type Tab = 'home' | 'oversight' | 'tender' | 'contracts' | 'networks' | 'cases' | 'analytics' | 'fabric' | 'brief';
export type Section = Exclude<Tab, 'home' | 'brief'>;
export type Decision = 'approved' | 'returned';
export type Decisions = Partial<Record<string, Decision>>;

export const SECTIONS: { id: Section; label: string; title: string; icon: typeof Radar }[] = [
  { id: 'oversight', label: tr('Overview'), title: tr('National overview'), icon: Radar },
  { id: 'tender', label: tr('Tenders'), title: tr('Flagged tenders'), icon: FileSearch },
  { id: 'contracts', label: tr('Contracts'), title: tr('Contract payments'), icon: ReceiptText },
  { id: 'networks', label: tr('Suppliers'), title: tr('Supplier networks'), icon: Waypoints },
  { id: 'cases', label: tr('Cases'), title: tr('Case management'), icon: Gavel },
  { id: 'analytics', label: tr('Analytics'), title: tr('Analytics'), icon: ChartColumn },
  { id: 'fabric', label: L('Method', 'المنهجية'), title: tr('Methodology and data'), icon: Layers },
];

function readHash(): { tab: Tab; id: string | null } {
  const [t, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (t === 'brief') return { tab: 'brief', id: null };
  const tab: Tab = SECTIONS.find((x) => x.id === t)?.id ?? 'home';
  if (tab === 'networks') return { tab, id: id === 'register' ? id : null };
  if (tab === 'analytics') return { tab, id: ANALYTICS_VIEWS.includes(id as AnalyticsView) ? id : null };
  if (tab === 'fabric') return { tab, id: FABRIC_VIEWS.includes(id as FabricView) && id !== 'indicators' ? id : null };
  if (tab === 'contracts') return { tab, id: CONTRACTS_VIEWS.includes(id as ContractsView) && id !== 'queue' ? id : null };
  const keepsId = tab === 'oversight' || tab === 'tender';
  return { tab, id: keepsId && id && tenderById(id) ? id : null };
}

/** The sections. A gold outline slides to the current one. */
function Nav({ tab, go, pending }: { tab: Tab; go: (t: Tab) => void; pending: number }) {
  const ref = useRef<HTMLElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [tab]);
  return (
    <nav className="nav" ref={ref} aria-label={tr('Sections')}>
      {thumb && <span className="nav-thumb" style={thumb} />}
      {SECTIONS.map((s) => (
        <button key={s.id} aria-current={tab === s.id ? 'page' : undefined} onClick={() => go(s.id)} title={s.title}>
          <s.icon size={16} strokeWidth={1.9} />
          <span>{s.label}</span>
          {s.id === 'cases' && pending > 0 && <span className="count num">{pending}</span>}
        </button>
      ))}
    </nav>
  );
}

export default function App() {
  const [{ tab, id }, setRoute] = useState(readHash);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [asking, setAsking] = useState(false);
  const [contract, setContract] = useState<string | null>(null); // the contract the monitor opens on, when a tender file sent the reader there
  const [scrolled, setScrolled] = useState(false);

  // the bar is clear at the top of a page and takes the page colour once something scrolls under it
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);

  // ⌘K or Ctrl+K opens the assistant from anywhere
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAsking((a) => !a);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // a soft light follows the pointer across whichever card it is over
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest?.<HTMLElement>('.panel, .l-card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    window.addEventListener('pointermove', on, { passive: true });
    return () => window.removeEventListener('pointermove', on);
  }, []);

  const go = useCallback((t: Tab, tid?: string | null) => {
    const keepsId = t === 'oversight' || t === 'tender' || t === 'analytics' || t === 'networks' || t === 'contracts' || t === 'fabric';
    const next = `#${t}${keepsId && tid ? `/${tid}` : ''}`;
    if (window.location.hash !== next) window.history.pushState(null, '', next);
    setRoute({ tab: t, id: keepsId ? (tid ?? null) : null });
    setAsking(false);
    if (t !== 'oversight') window.scrollTo({ top: 0 });
  }, []);

  const pending = APPROVALS.filter((a) => !decisions[a.id]).length;
  const section = SECTIONS.find((s) => s.id === tab);

  // each section names the browser tab
  useEffect(() => {
    document.title = tab === 'brief' ? `${tr('Weekly brief')} · ${tr('Procurement integrity')}` : section ? `${section.title} · ${tr('Procurement integrity')}` : tr('National procurement integrity platform');
  }, [section, tab]);

  // the weekly brief is a document of its own: paper on the page, no navigation, ready to print
  if (tab === 'brief') {
    return (
      <>
        <div className="backdrop" />
        <Brief onBack={() => go('analytics')} />
      </>
    );
  }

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
        <button className="skip" onClick={() => document.getElementById('main')?.focus()}>
          {tr('Skip to content')}
        </button>
        <header className={`bar ${scrolled ? 'is-scrolled' : ''}`}>
          <div className="bar-in">
            <div className="bar-start">
              <button className="brand" onClick={() => go('home')} title={tr('Back to the entrance')}>
                <Emblem size={38} />
                <span className="brand-name">
                  <b>{tr('Republic of Iraq')}</b>
                  <small>{tr('Procurement integrity platform')}</small>
                </span>
              </button>
              <span className="sim-flag" title={tr('Every tender, supplier, figure and agent action in this environment is synthetic.')}>
                {tr('Demo data')}
              </span>
              <Clock />
            </div>

            <Nav tab={tab} go={go} pending={pending} />

            <div className="bar-end">
              <button className="bar-btn ask" onClick={() => setAsking(true)} aria-label={tr('Ask the assistant')}>
                <Sparkles size={15} />
                <span>{tr('Ask the assistant')}</span>
                <kbd>⌘K</kbd>
              </button>
              <i className="bar-sep" />
              <LangButton />
              <button className="bar-btn icon" aria-label={tr('{n} decisions awaiting approval', { n: pending })} title={tr('{n} decisions awaiting approval', { n: pending })} onClick={() => go('cases')}>
                <Bell size={17} />
                {pending > 0 && <span className="dot num">{pending}</span>}
              </button>
              <span className="avatar" title={tr('Duty officer')}>
                {L('RA', 'ر ع')}
              </span>
            </div>
          </div>
        </header>

        <div className="stage">
          <main className="main" id="main" tabIndex={-1}>
            {tab === 'oversight' && <Oversight selectedId={id} onSelect={(tid) => go('oversight', tid)} onOpenFile={(tid) => go('tender', tid)} onOpenCases={() => go('cases')} onAsk={() => setAsking(true)} onOpenTenders={() => go('tender')} />}
            {tab === 'tender' && !id && <Tenders onOpen={(tid) => go('tender', tid)} onOpenCases={() => go('cases')} />}
            {tab === 'tender' && id && <TenderFile id={id} decisions={decisions} onSelect={(tid) => go('tender', tid)} onBack={() => go('tender')} onOpenNetwork={() => go('networks')} onOpenCase={() => go('cases')} onOpenContract={(cid) => { setContract(cid); go('contracts', 'monitor'); }} />}
            {tab === 'contracts' && <Contracts focusId={contract} view={(id as ContractsView) ?? 'queue'} onView={(v) => go('contracts', v === 'queue' ? null : v)} onOpenFile={(tid) => go('tender', tid)} onOpenCases={() => go('cases')} />}
            {tab === 'networks' && <Networks view={id === 'register' ? 'register' : 'graph'} onView={(v) => go('networks', v === 'register' ? v : null)} onOpenFile={() => go('tender', HERO_ID)} />}
            {tab === 'cases' && <CaseDesk decisions={decisions} setDecisions={setDecisions} onOpenFile={(tid) => go('tender', tid)} onOpenNetwork={() => go('networks')} />}
            {tab === 'analytics' && (
              <Analytics view={(id as AnalyticsView) ?? 'benchmarking'} onView={(v) => go('analytics', v === 'benchmarking' ? null : v)} onOpenFile={(tid) => go('tender', tid)} onOpenNetwork={() => go('networks')} onOpenTenders={() => go('tender')} onOpenBrief={() => go('brief')} />
            )}
            {tab === 'fabric' && <Fabric view={(id as FabricView) ?? 'indicators'} onView={(v) => go('fabric', v === 'indicators' ? null : v)} />}
          </main>
        </div>
      </div>
      {asking && <Assistant onClose={() => setAsking(false)} onOpenFile={(tid) => go('tender', tid)} />}
    </>
  );
}
