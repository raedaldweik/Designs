import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, ChartColumn, CircleCheck, FileSearch, Gavel, Layers, Radar, ReceiptText, Sparkles, Waypoints } from 'lucide-react';
import type { MouseEvent as ReactMouseEvent } from 'react';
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
import { APPROVALS, decidedTitle, REGISTER } from './data/cases';
import { DUE_IN, duePayments, PAY_ROWS } from './data/contracts';
import { HERO_ID, tenderById } from './data/tenders';
import { arCount, baghdadTime, daysLong, iqd } from './lib/format';
import { AR, L, tr } from './lib/i18n';
import { demoNow } from './lib/now';
import { OFFICER, SessionContext, useSession, type Session } from './lib/session';

export type Tab = 'home' | 'oversight' | 'tender' | 'contracts' | 'networks' | 'cases' | 'analytics' | 'fabric' | 'brief';
export type Section = Exclude<Tab, 'home' | 'brief'>;

export const SECTIONS: { id: Section; label: string; title: string; icon: typeof Radar }[] = [
  { id: 'oversight', label: tr('Overview'), title: tr('National overview'), icon: Radar },
  { id: 'tender', label: tr('Tenders'), title: tr('Flagged tenders'), icon: FileSearch },
  { id: 'contracts', label: tr('Contracts'), title: tr('Contracts'), icon: ReceiptText },
  { id: 'networks', label: tr('Suppliers'), title: tr('Supplier networks'), icon: Waypoints },
  { id: 'cases', label: tr('Cases'), title: tr('Case management'), icon: Gavel },
  { id: 'analytics', label: tr('Analytics'), title: tr('Analytics'), icon: ChartColumn },
  { id: 'fabric', label: L('Method', 'المنهجية'), title: tr('Method and data sources'), icon: Layers },
];

const decisionsWaiting = (n: number) =>
  n === 0 ? tr('No decisions waiting') : AR ? `${arCount(n, 'قرار واحد', 'قراران', 'قرارات', 'قراراً')} بانتظار الموافقة` : `${n} ${n === 1 ? 'decision' : 'decisions'} awaiting approval`;

function without<T extends object>(o: T, key: string): T {
  const next = { ...o } as Record<string, unknown>;
  delete next[key];
  return next as T;
}

export type Query = Record<string, string>;
export type Route = { tab: Tab; id: string | null; sub: string | null; q: Query };
/** The evidence tabs of a tender file and the views of a case, as they appear in the address. */
export const FILE_TABS = ['process', 'bids', 'doc', 'parties'];
export const CASE_VIEWS = ['decisions', 'audit'];

/** #section/record/view?filters: the address carries what is open, so Back returns to it. */
function readHash(): Route {
  const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [t, a, b] = path.split('/');
  const q: Query = Object.fromEntries(new URLSearchParams(query));
  if (t === 'brief') return { tab: 'brief', id: null, sub: null, q };
  const tab: Tab = SECTIONS.find((x) => x.id === t)?.id ?? 'home';
  const one = (id: string | null, sub: string | null = null): Route => ({ tab, id, sub, q });
  if (tab === 'networks') return one(a === 'register' ? a : null);
  if (tab === 'analytics') return one(ANALYTICS_VIEWS.includes(a as AnalyticsView) ? a : null);
  if (tab === 'fabric') return one(FABRIC_VIEWS.includes(a as FabricView) && a !== 'indicators' ? a : null);
  if (tab === 'contracts') return one(CONTRACTS_VIEWS.includes(a as ContractsView) && a !== 'queue' ? a : null);
  if (tab === 'cases') {
    if (a === 'decisions') return one(REGISTER[0].id, 'decisions'); // the short address the bell uses
    const known = REGISTER.some((c) => c.id === a);
    return one(known ? a : null, known && CASE_VIEWS.includes(b) ? b : null);
  }
  if (tab === 'tender') return one(a && tenderById(a) ? a : null, a === HERO_ID && FILE_TABS.includes(b) ? b : null);
  if (tab === 'oversight') return one(a && tenderById(a) ? a : null);
  return one(null);
}
const toHash = (t: Tab, id?: string | null, sub?: string | null, q?: Query) => {
  const qs = q && Object.keys(q).length ? `?${new URLSearchParams(q).toString()}` : '';
  return `#${t}${id ? `/${id}` : ''}${id && sub ? `/${sub}` : ''}${qs}`;
};

/** A link opens in place on a plain click; with a modifier key it keeps the browser's own behaviour (new tab, new window). */
function follow(e: ReactMouseEvent, go: () => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  go();
}

/** What is waiting on the officer: the decisions on the open case and the payment requests due soonest. */
function Inbox({ pending, onCase, onRequest }: { pending: number; onCase: () => void; onRequest: (id: string) => void }) {
  const { rulings, holds } = useSession();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const due = duePayments(holds, 2);
  const waiting = APPROVALS.filter((a) => !rulings[a.id]);
  const n = pending + due.length;
  /* what the officer has already done today, newest first, so a hold that lets the next request in still shows */
  const done = [
    ...APPROVALS.flatMap((a) => {
      const r = rulings[a.id];
      return r ? [{ k: a.id, at: r.at, title: decidedTitle(a, r), what: r.verdict === 'approved' ? tr('Approved') : tr('Sent back'), go: onCase }] : [];
    }),
    ...PAY_ROWS.flatMap((p) => {
      const h = holds[p.id];
      return h ? [{ k: p.id, at: h.at, title: p.title, what: `${tr('Payment held')} · ${p.id}`, go: () => onRequest(p.id) }] : [];
    }),
  ].sort((a, b) => b.at - a.at);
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
  const label = n === 0 ? tr('Nothing waiting on you') : AR ? `${arCount(n, 'بند واحد', 'بندان', 'بنود', 'بنداً')} بانتظارك` : `${n} ${n === 1 ? 'item' : 'items'} waiting on you`;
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
        <div className="inbox-menu panel" role="group" aria-label={tr('Waiting on you')}>
          <header>
            <b>{tr('Waiting on you')}</b>
            <span>{label}</span>
          </header>
          <section>
            <h3>
              {decisionsWaiting(pending)}
              <span className="mono">{REGISTER[0].id}</span>
            </h3>
            {waiting.length > 0 && <p className="inbox-due">{tr('Before the objection period closes on 12 Dec')}</p>}
            {waiting.length ? (
              <ul>
                {waiting.map((a) => (
                  <li key={a.id}>
                    <button onClick={pick(onCase)}>
                      <span>
                        <b>{a.title}</b>
                      </span>
                      <ArrowRight size={13} className="flip" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inbox-none">{tr('Every decision on this case is taken.')}</p>
            )}
          </section>
          <section>
            <h3>{tr('Payment requests due for release')}</h3>
            {due.length ? (
              <ul>
                {due.map((r) => (
                  <li key={r.id}>
                    <button onClick={pick(() => onRequest(r.id))}>
                      <span>
                        <b>{r.title}</b>
                        <small>
                          <bdi className="mono">{r.id}</bdi> · {iqd(r.amount)} · {AR ? `خلال ${arCount(DUE_IN[r.id], 'يوم واحد', 'يومين', 'أيام', 'يوماً')}` : tr('due in {d}', { d: daysLong(DUE_IN[r.id]) })}
                        </small>
                      </span>
                      <ArrowRight size={13} className="flip" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inbox-none">{tr('No flagged request is due this week.')}</p>
            )}
          </section>
          {done.length > 0 && (
            <section className="inbox-done">
              <h3>
                {tr('Done today')}
                <span className="num">{done.length}</span>
              </h3>
              <ul>
                {done.map((d) => (
                  <li key={d.k}>
                    <button onClick={pick(d.go)}>
                      <CircleCheck size={14} />
                      <span>
                        <b>{d.title}</b>
                        <small>
                          {d.what} · <span className="num">{baghdadTime(new Date(d.at)).time}</span>
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** The sections. A gold outline slides to the current one. */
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
      {SECTIONS.map((s) => (
        <a key={s.id} href={toHash(s.id)} aria-current={tab === s.id ? 'page' : undefined} onClick={(e) => follow(e, () => go(s.id))} title={s.title}>
          <s.icon size={16} strokeWidth={1.9} />
          <span>{s.label}</span>
        </a>
      ))}
    </nav>
  );
}

/** Who is signed in, what the role may do, and where the rules for it are kept. */
function Account({ onRoles }: { onRoles: () => void }) {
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
              <dd>{tr('Holds, letters, referrals and payment holds')}</dd>
            </div>
            <div>
              <dt>{tr('May not')}</dt>
              <dd>{tr('Change indicators or thresholds')}</dd>
            </div>
          </dl>
          <button
            className="btn sm"
            onClick={() => {
              setOpen(false);
              onRoles();
            }}
          >
            {tr('Roles and permissions')} <ArrowRight size={12} className="flip" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(readHash);
  /* the page the officer was on before the brief, for the brief's back link */
  const cameFrom = useRef<Tab | null>(null);
  useEffect(() => {
    if (route.tab !== 'brief') cameFrom.current = route.tab;
  }, [route.tab]);
  const { tab, id, sub, q } = route;
  const [rulings, setRulings] = useState<Session['rulings']>({});
  const [log, setLog] = useState<Session['log']>([]);
  const [holds, setHolds] = useState<Session['holds']>({});
  const [payLog, setPayLog] = useState<Session['payLog']>([]);
  const [requested, setRequested] = useState<string[]>([]);
  const session = useMemo<Session>(
    () => ({
      rulings,
      log,
      holds,
      payLog,
      requested,
      rule: (rid, r) => {
        setRulings((x) => ({ ...x, [rid]: r }));
        setLog((x) => [...x, { rid, act: r.verdict, option: r.option, optionName: r.optionName, note: r.note, at: r.at }]);
      },
      // a withdrawal never removes the decision from the record: it is added after it, with its reason
      unrule: (rid, reason) => {
        const was = rulings[rid];
        if (!was) return;
        setLog((x) => [...x, { rid, act: 'withdrawn', of: was.verdict, option: was.option, optionName: was.optionName, note: reason, at: Math.max(demoNow(), was.at + 1000) }]);
        setRulings((x) => without(x, rid));
      },
      hold: (rid, h) => {
        setHolds((x) => ({ ...x, [rid]: h }));
        setPayLog((x) => [...x, { id: rid, act: 'held', reason: h.reason, note: h.note, at: h.at }]);
      },
      release: (rid) => {
        const was = holds[rid];
        if (!was) return;
        setPayLog((x) => [...x, { id: rid, act: 'released', reason: was.reason, note: '', at: Math.max(demoNow(), was.at + 1000) }]);
        setHolds((x) => without(x, rid));
      },
      request: (tid) => setRequested((x) => (x.includes(tid) ? x : [...x, tid])),
    }),
    [rulings, log, holds, payLog, requested],
  );
  const [asking, setAsking] = useState(false);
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

  const go = useCallback((t: Tab, tid?: string | null, view?: string | null, query?: Query) => {
    const next = toHash(t, tid, view, query);
    if (window.location.hash !== next) window.history.pushState(null, '', next);
    setRoute({ tab: t, id: tid ?? null, sub: (tid && view) || null, q: query ?? {} });
    // the assistant stays docked while the officer moves between pages; the entrance and the brief have none
    if (t === 'home' || t === 'brief') setAsking(false);
    if (t !== 'oversight') window.scrollTo({ top: 0 });
  }, []);
  /** Changes what the current page shows (a tab, a filter) without adding a step to the history. */
  const stay = useCallback((t: Tab, tid?: string | null, view?: string | null, query?: Query) => {
    window.history.replaceState(null, '', toHash(t, tid, view, query));
    setRoute({ tab: t, id: tid ?? null, sub: (tid && view) || null, q: query ?? {} });
  }, []);
  /** A case opens on the decisions while any are waiting on it. */
  const openCase = useCallback(
    (caseId?: string | null, view?: string | null) => {
      const cid = caseId ?? REGISTER[0].id;
      const waiting = cid === REGISTER[0].id && APPROVALS.some((a) => !rulings[a.id]);
      go('cases', cid, view ?? (waiting ? 'decisions' : null));
    },
    [go, rulings],
  );
  const openContract = useCallback((cid: string) => go('contracts', 'monitor', null, { c: cid }), [go]);

  const pending = APPROVALS.filter((a) => !rulings[a.id]).length;
  const section = SECTIONS.find((s) => s.id === tab);
  /* the working pages fit the window, with lists scrolling inside their panels; documents (a tender file,
     the method, the brief) scroll as pages */
  const fit = tab === 'oversight' || (tab === 'tender' && !id) || tab === 'contracts' || tab === 'networks' || tab === 'cases' || tab === 'analytics';

  // each section names the browser tab
  useEffect(() => {
    const record = tab === 'tender' && id ? `${id} · ${tr('Tender file')}` : tab === 'cases' && id ? `${id} · ${tr('Case management')}` : null;
    document.title = tab === 'brief' ? `${tr('Weekly brief')} · ${tr('Procurement integrity')}` : record ? `${record} · ${tr('Procurement integrity')}` : section ? `${section.title} · ${tr('Procurement integrity')}` : tr('National procurement integrity platform');
  }, [section, tab, id]);

  // the weekly brief is a document of its own: paper on the page, no navigation, ready to print.
  // Its back link names the page it was opened from and returns there; opened from a link, it goes to Analytics.
  if (tab === 'brief') {
    const from = cameFrom.current;
    const fromLabel = from ? (SECTIONS.find((x) => x.id === from)?.label ?? tr('Back')) : tr('Analytics');
    return (
      <SessionContext.Provider value={session}>
        <div className="backdrop" />
        <Brief backLabel={fromLabel} onBack={() => (from ? window.history.back() : go('analytics'))} />
      </SessionContext.Provider>
    );
  }

  if (tab === 'home' || !section) {
    return (
      <SessionContext.Provider value={session}>
        <div className="backdrop" />
        <Landing onEnter={(t) => go(t)} onOpenTenders={(scope) => go('tender', null, null, scope)} onOpenCase={() => openCase()} pending={pending} />
      </SessionContext.Provider>
    );
  }

  return (
    <SessionContext.Provider value={session}>
      <div className="backdrop" />
      <div className={`app ${fit ? 'is-fit' : ''}`}>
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

            <Nav tab={tab} go={go} />

            <div className="bar-end">
              <button className="bar-btn ask" onClick={() => setAsking(true)} aria-label={tr('Ask the assistant')} title={tr('Ask the assistant')}>
                <Sparkles size={15} />
                <span className="ask-long">{tr('Ask the assistant')}</span>
                <span className="ask-short">{tr('Ask')}</span>
                <kbd>⌘K</kbd>
              </button>
              <i className="bar-sep" />
              <LangButton />
              <Inbox pending={pending} onCase={() => openCase(REGISTER[0].id, 'decisions')} onRequest={(rid) => go('contracts', null, null, { req: rid })} />
              <Account onRoles={() => go('fabric', 'architecture')} />
            </div>
          </div>
        </header>

        <div className="stage">
          <main className="main" id="main" tabIndex={-1}>
            {tab === 'oversight' && (
              <Oversight
                selectedId={id}
                gov={q.gov ?? null}
                onSelect={(tid) => go('oversight', tid, null, q)}
                onGov={(g) => stay('oversight', id && (!g || tenderById(id)?.gov === g) ? id : null, null, g ? { gov: g } : {})}
                onOpenFile={(tid) => go('tender', tid)}
                onOpenCase={openCase}
                onOpenTenders={(scope) => go('tender', null, null, scope)}
                onOpenContract={openContract}
                onOpenRequest={(rid) => go('contracts', null, null, { req: rid })}
                onOpenBrief={() => go('brief')}
                onOpen={(s) => go(s)}
                onAsk={() => setAsking(true)}
              />
            )}
            {tab === 'tender' && !id && <Tenders scope={q} onScope={(s) => stay('tender', null, null, s)} onOpen={(tid) => go('tender', tid)} onOpenCase={openCase} />}
            {tab === 'tender' && id && (
              <TenderFile
                id={id}
                tab={sub}
                onTab={(v) => stay('tender', id, v)}
                onSelect={(tid) => go('tender', tid)}
                onBack={() => go('tender')}
                onOpenNetwork={() => go('networks')}
                onOpenCase={openCase}
                onOpenContract={openContract}
                onOpenMethod={() => go('fabric')}
              />
            )}
            {tab === 'contracts' && (
              <Contracts
                view={(id as ContractsView) ?? 'queue'}
                contractId={q.c ?? null}
                requestId={q.req ?? null}
                onView={(v, query) => go('contracts', v === 'queue' ? null : v, null, query)}
                onStay={(v, query) => stay('contracts', v === 'queue' ? null : v, null, query)}
                onOpenFile={(tid) => go('tender', tid)}
                onOpenCase={openCase}
              />
            )}
            {tab === 'networks' && (
              <Networks
                view={id === 'register' ? 'register' : 'graph'}
                onView={(v) => go('networks', v === 'register' ? v : null)}
                onOpenFile={(tid) => go('tender', tid ?? HERO_ID)}
                onOpenCase={openCase}
                supplier={id === 'register' ? (q.s ?? null) : null}
                onSupplier={(sid) => stay('networks', 'register', null, sid ? { s: sid } : {})}
                onOpenContract={openContract}
                onOpenRequest={(rid) => go('contracts', null, null, { req: rid })}
              />
            )}
            {tab === 'cases' && <CaseDesk caseId={id} view={sub ?? (!id && pending > 0 ? 'decisions' : null)} onCase={(cid, v) => stay('cases', cid, v)} onOpenFile={(tid, v) => go('tender', tid, v)} onOpenNetwork={() => go('networks')} />}
            {tab === 'analytics' && (
              <Analytics
                view={(id as AnalyticsView) ?? 'benchmarking'}
                onView={(v) => go('analytics', v === 'benchmarking' ? null : v)}
                ministry={q.m ?? null}
                onMinistry={(m) => stay('analytics', id, null, m ? { m } : {})}
                onOpenFile={(tid) => go('tender', tid)}
                onOpenNetwork={() => go('networks')}
                onOpenTenders={(scope) => go('tender', null, null, scope)}
                onOpenBrief={() => go('brief')}
                onOpenCase={openCase}
                onOpenData={() => go('fabric', 'data')}
                onOpenMethod={() => go('fabric')}
              />
            )}
            {tab === 'fabric' && <Fabric view={(id as FabricView) ?? 'indicators'} onView={(v) => go('fabric', v === 'indicators' ? null : v)} onOpenFile={(tid) => go('tender', tid)} onOpenTenders={(scope) => go('tender', null, null, scope)} onOpenCase={openCase} />}
          </main>
        </div>
      </div>
      {asking && (
        <Assistant
          route={route}
          onClose={() => setAsking(false)}
          onOpenFile={(tid, v) => go('tender', tid, v)}
          onOpenNetwork={() => go('networks')}
          onOpenTenders={(scope) => go('tender', null, null, scope)}
          onOpenCase={(cid) => go('cases', cid)}
          onOpenContract={openContract}
          onOpenRequest={(rid) => go('contracts', null, null, { req: rid })}
          onOpenSupplier={(sid) => go('networks', 'register', null, { s: sid })}
          onOpenMethod={(v) => go('fabric', v ?? null)}
          onOpenAnalytics={(m) => go('analytics', null, null, m ? { m } : {})}
        />
      )}
    </SessionContext.Provider>
  );
}
