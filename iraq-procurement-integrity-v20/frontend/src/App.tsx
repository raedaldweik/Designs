import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bell, Boxes, CircleCheck, Database, FileSearch, MessagesSquare, Play, Radar, ScanText, Satellite, Wallet, Waypoints, Workflow } from 'lucide-react';
import { Landing } from './views/Landing';
import { Overview } from './views/Overview';
import { Spending } from './views/Spending';
import { Projects } from './views/Projects';
import { GeminiButton, GeminiDock } from './views/GeminiDock';
import { Tenders } from './views/Tenders';
import { rowById } from './data/tenderList';
import { Suppliers } from './views/Suppliers';
import { Ask } from './views/Ask';
import { DataPage } from './views/DataPage';
import { Agents } from './views/Agents';
import { Architecture } from './views/Architecture';
import { useVerdict } from './views/agents/run';
import { Tour } from './components/Tour';
import { Emblem } from './components/ministry';
import { Clock, LangButton } from './components/ui';
import { HERO_ID, tenderById } from './data/tenders';
import { projectById } from './data/spend';
import { INBOX } from './data/tour';
import { ASSESSMENT, T1162 } from './data/imaging';
import { arCount, baghdadTime } from './lib/format';
import { countUp } from './lib/countup';
import { BarSlots } from './components/BarHead';
import { HoverTip } from './components/HoverTip';
import { AR, L, tr } from './lib/i18n';
import { useDesk } from './lib/desk';
import { DATA_VIEWS, FILE_TABS, follow, NavContext, SPENDING_VIEWS, toHash, useNav, type DataView, type Nav as NavState, type Query, type Route, type Section, type SpendingView, type Tab } from './lib/route';
import { OFFICER, SessionContext, type Session } from './lib/session';

export type { Query, Route, Section, Tab };

/** Every page. The ones with nav: false are reached from the Overview and stay out of the bar. */
export const SECTIONS: { id: Section; label: string; title: string; icon: typeof Radar; nav?: false }[] = [
  { id: 'overview', label: tr('Overview'), title: tr('National overview'), icon: Radar },
  { id: 'spending', label: tr('Spending'), title: tr('Budget and spending'), icon: Wallet },
  { id: 'projects', label: tr('Projects'), title: tr('Public projects'), icon: Satellite },
  { id: 'tender', label: tr('Tenders'), title: tr('Procurement intelligence'), icon: FileSearch },
  { id: 'networks', label: tr('Suppliers'), title: tr('Supplier relationships'), icon: Waypoints },
  { id: 'documents', label: tr('Documents'), title: tr('Document intelligence'), icon: ScanText, nav: false },
  { id: 'ask', label: L('Assistant', 'المساعد'), title: L('AI assistant', 'المساعد الذكي'), icon: MessagesSquare },
  { id: 'agents', label: tr('Agents'), title: tr('Agent review'), icon: Workflow, nav: false },
  { id: 'data', label: tr('Data'), title: tr('Data foundation'), icon: Database, nav: false },
  { id: 'architecture', label: tr('Architecture'), title: tr('Architecture'), icon: Boxes, nav: false },
];

/**
 * How much of the landscape a page shows. full: the picture as supplied (entrance, overview). head: the
 * picture behind the page head, fading to deep teal where the work is. dim: a trace of it at the top, for
 * the canvases (graph, agents) and the documents, where nothing may compete with the content.
 */
const BACKGROUND: Partial<Record<Tab, 'full' | 'head' | 'dim' | 'plain'>> = { home: 'full', ask: 'plain' };

function readHash(): Route {
  const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [t, a, b] = path.split('/');
  const q: Query = Object.fromEntries(new URLSearchParams(query));
  const tab0: Tab = SECTIONS.find((x) => x.id === t)?.id ?? 'home';
  /* Agents, Data and Architecture are folded into Gemini: an old link lands there (an agent review asks about T-1162) */
  if (tab0 === 'agents') return { tab: 'ask', id: null, sub: null, q: { q: 'imaging' } };
  if (tab0 === 'data' || tab0 === 'architecture') return { tab: 'ask', id: null, sub: null, q: {} };
  /* the documents belong to their tender: an old link to the Documents page opens them there */
  if (tab0 === 'documents') return { tab: 'tender', id: T1162.id, sub: 'documents', q: {} };
  const tab: Tab = tab0;
  const one = (id: string | null, sub: string | null = null): Route => ({ tab, id, sub, q });
  if (tab === 'spending') return one(SPENDING_VIEWS.includes(a as SpendingView) && a !== SPENDING_VIEWS[0] ? a : null);
  if (tab === 'projects') return one(a && projectById(a) ? a : null);
  if (tab === 'networks') return one(null);
  // a sample tender, or any tender number the database may hold
  const isTender = !!a && (!!rowById(a) || /^[A-Z]{2,5}-20\d\d-[A-Z]-\d{3,5}$/.test(a));
  if (tab === 'tender') return one(isTender ? a : null, isTender ? (b === 'documents' || b === 'doc' ? 'documents' : b === 'bidders' ? 'bidders' : null) : null);
  return one(null);
}

/** What the agents have prepared since the morning, and what has been done with it today. */
function Inbox() {
  const { briefApprovedAt } = useDesk();
  const { go } = useNav();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const review = useVerdict();
  const items = INBOX.filter((i) => !(i.id === 'brief' && briefApprovedAt) && !(i.id === 'review' && review.state !== 'pending'));
  const done = (briefApprovedAt ? 1 : 0) + (review.state !== 'pending' ? 1 : 0);
  const n = items.length;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const label = n === 0 ? tr('Nothing new for you') : AR ? arCount(n, 'بند جديد', 'بندان جديدان', 'بنود جديدة', 'بنداً جديداً') : `${n} new ${n === 1 ? 'item' : 'items'}`;
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div className="inbox" ref={box}>
      <button className="bar-btn icon" aria-haspopup="true" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        <Bell size={17} />
        {n > 0 && <span className="dot num">{n}</span>}
      </button>
      {open && (
        <div className="inbox-menu panel" role="group" aria-label={tr('Prepared for you')}>
          <header>
            <b>{tr('Prepared for you')}</b>
            <span>{label}</span>
          </header>
          <section>
            <h3>{tr('Since 06:00 today')}</h3>
            {items.length ? (
              <ul>
                {items.map((i) => (
                  <li key={i.id}>
                    <button onClick={pick(() => go(i.to.tab, i.to.id ?? null, i.to.sub ?? null, i.to.q))}>
                      <span>
                        <b>{i.title}</b>
                        <small>{i.note}</small>
                      </span>
                      <ArrowRight size={13} className="flip" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inbox-none">{tr('Everything prepared today has been seen.')}</p>
            )}
          </section>
          {done > 0 && (
            <section className="inbox-done">
              <h3>
                {tr('Done today')}
                <span className="num">{done}</span>
              </h3>
              <ul>
                {review.state !== 'pending' && (
                  <li>
                    <button onClick={pick(() => go('agents'))}>
                      <CircleCheck size={14} />
                      <span>
                        <b>{review.state === 'approved' ? tr('Procurement assessment approved') : tr('Procurement assessment returned to the analyst')}</b>
                        <small>
                          {ASSESSMENT.id}{review.at ? <> · <span className="num">{baghdadTime(new Date(review.at)).time}</span></> : null}
                        </small>
                      </span>
                    </button>
                  </li>
                )}
                {briefApprovedAt && (
                  <li>
                    <button onClick={pick(() => go('overview'))}>
                      <CircleCheck size={14} />
                      <span>
                        <b>{tr('Morning briefing approved and sent')}</b>
                        <small>
                          {tr('12 ministries')} · <span className="num">{baghdadTime(new Date(briefApprovedAt)).time}</span>
                        </small>
                      </span>
                    </button>
                  </li>
                )}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** The sections. A gold outline slides to the current one. */
/** set while a top tab is being clicked, so the jump it makes is not offered back */
const NAV_CLICK = { on: false };
const markNav = () => (NAV_CLICK.on = true);

function Nav({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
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
      {SECTIONS.filter((s) => s.nav !== false).map((s) => (
        <a key={s.id} href={toHash(s.id)} aria-current={tab === s.id ? 'page' : undefined} onClick={(e) => follow(e, () => go(s.id))} onPointerDown={() => markNav()} onKeyDown={(e) => e.key === 'Enter' && markNav()} title={s.title}>
          <s.icon size={16} strokeWidth={1.9} />
          <span>{s.label}</span>
        </a>
      ))}
    </nav>
  );
}

/** Who is signed in and what the role may do. */
function Account() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="acct" ref={box}>
      <button className="avatar" aria-haspopup="true" aria-expanded={open} aria-label={`${OFFICER.initials}: ${OFFICER.name}, ${OFFICER.role}`} title={`${OFFICER.name} · ${OFFICER.role}`} onClick={() => setOpen((o) => !o)}>
        {OFFICER.initials}
      </button>
      {open && (
        <div className="acct-menu panel" role="group" aria-label={tr('Signed in')}>
          <div className="acct-who">
            <span className="avatar">{OFFICER.initials}</span>
            <span>
              <b>{OFFICER.name}</b>
              <span>{OFFICER.role}</span>
            </span>
          </div>
          <dl>
            <div>
              <dt>{tr('Sees')}</dt>
              <dd>{tr('All ministries and governorates')}</dd>
            </div>
            <div>
              <dt>{tr('May approve')}</dt>
              <dd>{tr('The morning briefing and site-visit requests')}</dd>
            </div>
            <div>
              <dt>{tr('May not')}</dt>
              <dd>{tr('Change source data or model settings')}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}

/* pages carried over from the integrity demo still read an officer's session; in this version it stays empty */
const idle = () => {};
const EMPTY_SESSION: Session = { rulings: {}, log: [], holds: {}, payLog: [], requested: [], rule: idle, unrule: idle, hold: idle, release: idle, request: idle };

export default function App() {
  const [route, setRoute] = useState(readHash);
  const routeRef = useRef(route);
  routeRef.current = route;
  const [from, setFrom] = useState<{ tab: Tab; hash: string } | null>(null);
  const { tab, id, sub, q } = route;
  const [scrolled, setScrolled] = useState(false);
  /** the step of the guided tour on screen, or null */
  const [tour, setTour] = useState<number | null>(null);

  // the open page draws its question and context into the bar
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const [subSlot, setSubSlot] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ title: titleSlot, sub: subSlot }), [titleSlot, subSlot]);

  // the headline figures count up when a page opens
  useEffect(() => countUp(), [tab]);

  // the bar is clear at the top of a page and takes the page colour once something scrolls under it
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => {
    /* an old link to the Documents page: the address follows it to the tender's documents */
    const old = () => {
      if (/^#\/?documents\b/.test(window.location.hash)) window.history.replaceState(null, '', `#tender/${T1162.id}/documents`);
    };
    old();
    const on = () => {
      old();
      const r = readHash();
      setRoute(r);
      setFrom((f) => (f && f.tab === r.tab ? null : f));
    };
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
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

  const go = useCallback((t: Tab, tid?: string | null, view?: string | null, query?: Query) => {
    const cur = routeRef.current;
    // a jump from one page to another can be undone with the Back button in the bar; a tab or the brand clears it
    if (t !== cur.tab && cur.tab !== 'home' && !NAV_CLICK.on) setFrom({ tab: cur.tab, hash: window.location.hash });
    else if (t !== cur.tab) setFrom(null);
    NAV_CLICK.on = false;
    const next = toHash(t, tid, view, query);
    if (window.location.hash !== next) window.history.pushState(null, '', next);
    setRoute({ tab: t, id: tid ?? null, sub: (tid && view) || null, q: query ?? {} });
    window.scrollTo({ top: 0 });
  }, []);
  const stay = useCallback((t: Tab, tid?: string | null, view?: string | null, query?: Query) => {
    window.history.replaceState(null, '', toHash(t, tid, view, query));
    setRoute({ tab: t, id: tid ?? null, sub: (tid && view) || null, q: query ?? {} });
  }, []);
  const startTour = useCallback((step = 0) => setTour(step), []);

  // ⌘K or Ctrl+K opens Ask from anywhere
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        go('ask');
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [go]);

  const nav = useMemo<NavState>(() => ({ route, go, stay, tourOn: tour !== null, startTour }), [route, go, stay, tour, startTour]);
  const section = SECTIONS.find((s) => s.id === tab);
  /* the working pages fit the window, with lists scrolling inside their panels; a tender file scrolls as a document */
  const fit = tab !== 'architecture';

  useEffect(() => {
    // a tender file is a document: the landscape steps back behind it
    document.body.dataset.bg = BACKGROUND[tab] ?? 'head';
  }, [tab, id]);

  // each section names the browser tab
  useEffect(() => {
    const record = tab === 'tender' && id ? `${id} · ${tr('Tender file')}` : tab === 'projects' && id ? (projectById(id)?.title ?? id) : null;
    const app = L('Public Spending Integrity · Republic of Iraq', 'نزاهة الإنفاق العام · جمهورية العراق');
    document.title = record ? `${record} · ${app}` : section ? `${section.title} · ${app}` : app;
  }, [section, tab, id]);


  if (tab === 'home' || !section) {
    return (
      <NavContext.Provider value={nav}>
        <SessionContext.Provider value={EMPTY_SESSION}>
          <div className="backdrop" />
          <Landing />
        </SessionContext.Provider>
      </NavContext.Provider>
    );
  }

  return (
    <NavContext.Provider value={nav}>
      <SessionContext.Provider value={EMPTY_SESSION}>
        <BarSlots.Provider value={slots}>
        <div className="backdrop" />
        <div className={`app ${fit ? 'is-fit' : ''} ${tour !== null ? 'is-touring' : ''}`}>
          <button className="skip" onClick={() => document.getElementById('main')?.focus()}>
            {tr('Skip to content')}
          </button>
          <header className={`bar ${scrolled ? 'is-scrolled' : ''}`}>
            <div className="bar-in b17">
              <div className="b17-top">
                <button className="brand" onClick={() => { markNav(); go('home'); }} title={tr('Back to the entrance')}>
                  <Emblem size={44} />
                  <span className="brand14">
                    <span className="ar" lang="ar">جمهورية العراق</span>
                    <span className="en" lang="en">Republic of Iraq</span>
                  </span>
                </button>
                <span className="b17-sep" aria-hidden="true" />
                <div className="b17-title" ref={setTitleSlot} />
                <div className="bar-end">
                  <GeminiButton tab={tab} />
                  <LangButton />
                  <Account />
                </div>
              </div>
              <div className="b17-low">
                <Nav tab={tab} go={go} />
                {from && from.tab !== tab && SECTIONS.some((x) => x.id === from.tab) && (
                  <button className="bar-back" onClick={() => window.history.back()}>
                    <ArrowLeft size={15} className="flip" aria-hidden="true" />
                    {tr('Back to {page}', { page: SECTIONS.find((x) => x.id === from.tab)!.label })}
                  </button>
                )}
                <div className="b17-sub" ref={setSubSlot} />
              </div>
            </div>
          </header>

          <div className="stage">
            <main className="main" id="main" tabIndex={-1}>
              {tab === 'overview' && <Overview q={q} />}
              {tab === 'spending' && <Spending view={(id as SpendingView) ?? SPENDING_VIEWS[0]} q={q} />}
              {tab === 'projects' && <Projects id={id} q={q} />}
              {tab === 'tender' && <Tenders openId={id} sub={sub} />}
              {tab === 'networks' && <Suppliers onOpenTender={(tid) => go('tender', tid)} />}
              {tab === 'ask' && <Ask q={q} />}
            </main>
          </div>
          <GeminiDock tab={tab} />
          <HoverTip />
        </div>
        </BarSlots.Provider>
      </SessionContext.Provider>
    </NavContext.Provider>
  );
}
