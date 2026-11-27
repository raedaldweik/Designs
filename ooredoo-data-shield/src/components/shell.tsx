'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CircleAlert,
  Cloud,
  Compass,
  Database,
  FileText,
  History,
  House,
  Info,
  LoaderCircle,
  PanelRight,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
  XCircle,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { useRunActions } from '@/lib/actions';
import { cx, num, timeAgo } from '@/lib/format';
import { isActive } from '@/lib/meta';
import type { AssistantIntent, AssistantResponse, IntegrationStatus, RunEvent, RunState } from '@/lib/types';
import { Atmosphere } from './Atmosphere';
import { Chip } from './ui';

const LOGO = '/assets/ooredoo/hd/ooredoo-logo-concept-alpha.png';

/* ───────────────────────────── top bar ───────────────────────────── */

function IntRow({ name, s }: { name: string; s: IntegrationStatus }) {
  const tone = s.status === 'active' ? 'ok' : s.status === 'simulated' ? 'warn' : s.status === 'error' ? 'bad' : 'muted';
  const label =
    s.status === 'active' ? 'Active' : s.status === 'simulated' ? 'Simulated' : s.status === 'error' ? 'Error' : 'Not configured';
  return (
    <div className="int-row">
      <div>
        <b style={{ fontWeight: 600 }}>{name}</b>
        <small>{s.detail}</small>
      </div>
      <Chip tone={tone}>{label}</Chip>
    </div>
  );
}

function TopBar({ onToggleAssistant }: { onToggleAssistant: () => void }) {
  const { health } = useApp();
  const [envOpen, setEnvOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!envOpen) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setEnvOpen(false);
    };
    window.addEventListener('mousedown', h);
    return () => window.removeEventListener('mousedown', h);
  }, [envOpen]);

  const gemini = health?.ai.mode === 'gemini' && health.ai.active;
  const reviewer = health?.reviewer ?? { name: 'Demo Analyst', role: 'Privacy Analyst' };
  const initials = reviewer.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="topbar">
      <div className="topbar-art" aria-hidden />
      <Link href="/home" className="brandmark" aria-label="Ooredoo Data Shield home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src={LOGO} alt="Ooredoo (concept wordmark)" />
        <span className="divider" aria-hidden />
        <span className="product">
          <Shield className="shield" size={30} strokeWidth={1.7} />
          <span>
            <span className="title" style={{ display: 'block' }}>
              Data Shield
            </span>
            <span className="subtitle" style={{ display: 'block' }}>
              Intelligent Data Privacy &amp; Protection
            </span>
          </span>
        </span>
      </Link>

      <div className="spacer" />

      <span className="demo-notice" role="note">
        <i className="dot" aria-hidden />
        DEMO · SYNTHETIC DATA · SIMULATED ON-PREM
      </span>
      <span className="demo-notice compact" role="note" title="Demo · synthetic data · simulated on-prem">
        <i className="dot" aria-hidden />
        DEMO · SYNTHETIC · SIMULATED ON-PREM
      </span>

      <div style={{ position: 'relative' }} ref={ref}>
        <button className="pill" onClick={() => setEnvOpen((v) => !v)} aria-expanded={envOpen} aria-haspopup="dialog">
          <Cloud size={16} />
          <span className="lbl">Cloud demo</span>
          <ChevronDown size={14} />
        </button>
        {envOpen && (
          <div className="popover" role="dialog" aria-label="Environment and integrations">
            <h4>Cloud demo · simulated on-prem</h4>
            <p>
              This demonstration runs the real protection engine on synthetic data. The on-premises boundary is represented
              logically only — nothing here enforces a physical network or residency boundary.
            </p>
            {health ? (
              <>
                <IntRow name="Source & destination · SQLite" s={health.integrations.sqlite} />
                <IntRow name="On-premises boundary" s={health.integrations.on_prem} />
                <IntRow name="Gemini (Vertex AI)" s={health.integrations.gemini} />
                <IntRow name="Gemma · local model" s={health.integrations.gemma} />
                <IntRow name="BigQuery destination" s={health.integrations.bigquery} />
              </>
            ) : (
              <p style={{ marginTop: 10 }}>Engine status unavailable.</p>
            )}
          </div>
        )}
      </div>

      <span className="pill" title={health?.ai.detail ?? 'AI mode'}>
        <Sparkles size={15} className="ai-dot" />
        <span className="lbl">{gemini ? 'Gemini' : 'Rules mode'}</span>
      </span>

      <button className="pill assistant-toggle" onClick={onToggleAssistant} aria-label="Toggle privacy assistant">
        <PanelRight size={16} />
        <span className="lbl">Assistant</span>
      </button>

      <div className="analyst" title="Local demo reviewer identity — no SSO or RBAC in this demo">
        <span className="avatar">{initials}</span>
        <span className="who">
          <b>{reviewer.name}</b>
          <span>{reviewer.role}</span>
        </span>
      </div>
    </header>
  );
}

/* ───────────────────────────── sidebar ───────────────────────────── */

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/home', label: 'Home', icon: House },
  { href: '/sources', label: 'Data Sources', icon: Database },
  { href: '/pipeline', label: 'Pipeline', icon: Workflow },
  { href: '/explorer', label: 'Data Explorer', icon: Search },
  { href: '/review', label: 'Policy Review', icon: ShieldCheck },
  { href: '/transform', label: 'Transformations', icon: Zap },
  { href: '/deployment', label: 'Deployment', icon: Cloud },
  { href: '/analytics', label: 'Protected Analytics', icon: ChartNoAxesCombined },
  { href: '/audit', label: 'Audit Logs', icon: FileText },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function Sidebar() {
  const pathname = usePathname();
  const { run } = useApp();
  const live = isActive(run?.state);
  return (
    <aside className="sidebar" aria-label="Primary">
      <nav className="nav">
        {NAV.map((n) => {
          const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
          const needsReview = n.href === '/review' && (run?.state === 'AWAITING_APPROVAL' || run?.state === 'REJECTED');
          const running =
            live &&
            ((n.href === '/pipeline' && run?.state === 'SCANNING') ||
              (n.href === '/transform' && (run?.state === 'TRANSFORMING' || run?.state === 'VALIDATING')) ||
              (n.href === '/deployment' && run?.state === 'PUBLISHING'));
          return (
            <Link key={n.href} href={n.href} className={cx('nav-item', active && 'active')} aria-current={active ? 'page' : undefined} title={n.label}>
              <n.icon size={19} strokeWidth={1.8} />
              <span className="lbl">{n.label}</span>
              {needsReview && (
                <span className="badge" title="Waiting for analyst decision">
                  {run?.stats.needs_review_open ? num(run.stats.needs_review_open) : '!'}
                </span>
              )}
              {running && <span className="live" title="Running" />}
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-art">
        <p className="tagline">Enabling a safer digital future</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src={LOGO} alt="" />
      </div>
    </aside>
  );
}

/* ───────────────────────────── assistant ───────────────────────────── */

const NOISE = /\.progress$|^finding\.count\.updated$/;

function ActivityIcon({ e }: { e: RunEvent }) {
  if (e.level === 'error') return <XCircle size={15} />;
  if (e.level === 'warning') return <CircleAlert size={15} />;
  if (e.level === 'success') return <Check size={15} strokeWidth={2.6} />;
  return <Info size={15} />;
}

interface Turn {
  role: 'user' | 'assistant';
  text: string;
  bullets?: string[];
}

export function AssistantPanel({ onClose }: { onClose?: () => void }) {
  const { run, runId, events, health, backend } = useApp();
  const [thread, setThread] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);

  // the opening summary is re-derived from real run state whenever it changes
  const stateKey = `${runId ?? 'none'}|${run?.state ?? ''}|${run?.policy_version ?? 0}`;
  const settled = !isActive(run?.state);
  const { data: summary } = useAsync<AssistantResponse>(
    () => api.assistant(runId, { intent: 'summary' }),
    [stateKey, settled],
    backend === 'up' && settled,
  );
  useEffect(() => setThread([]), [runId]);

  const ask = async (intent: AssistantIntent, text: string) => {
    if (asking) return;
    setAsking(true);
    setThread((t) => [...t, { role: 'user', text }]);
    try {
      const res = await api.assistant(runId, { intent, question: intent === 'free_text' ? text : undefined });
      setThread((t) => [...t, { role: 'assistant', text: res.answer, bullets: res.bullets }]);
    } catch {
      setThread((t) => [...t, { role: 'assistant', text: 'The assistant is unavailable because the engine did not respond.' }]);
    } finally {
      setAsking(false);
      window.setTimeout(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' }), 60);
    }
  };

  const activity = useMemo(() => events.filter((e) => !NOISE.test(e.type)).slice(-5).reverse(), [events]);
  const gemini = health?.ai.mode === 'gemini' && health.ai.active;
  const suggestions = summary?.suggestions?.slice(0, 3) ?? [];

  return (
    <>
      <section className="card assistant" aria-label="Privacy assistant">
        <header className="assistant-head">
          <span className="spark" aria-hidden>
            <Sparkles size={20} strokeWidth={1.8} />
          </span>
          <h3>{gemini ? 'Gemini Privacy Assistant' : 'Privacy Assistant'}</h3>
          <Chip tone="ai" title={health?.ai.detail}>
            {gemini ? 'Beta' : 'Rules mode'}
          </Chip>
          {onClose && (
            <button className="icon-btn close-assistant" onClick={onClose} aria-label="Close assistant">
              <X size={16} />
            </button>
          )}
        </header>

        <div className="assistant-scroll" ref={scroller}>
          <div className="bubble">
            {!settled && run
              ? `${run.waiting_on.message} I will summarise the results as soon as this stage finishes.`
              : summary
                ? summary.answer
                : backend === 'down'
                  ? 'Waiting for the Data Shield engine…'
                  : 'Reading the current pipeline state…'}
          </div>

          {settled && summary && summary.bullets.length > 0 && (
            <div className="inset insights">
              <h4>
                <Sparkles size={15} /> Key insights
              </h4>
              <ul>
                {summary.bullets.slice(0, 4).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              <Link href="/pipeline?tab=discovery" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }}>
                View full analysis <ArrowRight size={14} />
              </Link>
            </div>
          )}

          {thread.map((t, i) => (
            <div key={i} className={cx('bubble', t.role === 'user' && 'me')}>
              {t.text}
              {t.bullets && t.bullets.length > 0 && (
                <ul>
                  {t.bullets.map((b, j) => (
                    <li key={j}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {asking && (
            <div className="bubble thinking">
              <LoaderCircle size={14} className="spin" /> Checking run state…
            </div>
          )}

          <div className="inset activity">
            <h4>
              <History size={15} /> Recent activity
            </h4>
            {activity.length === 0 ? (
              <p className="faint" style={{ fontSize: 12.5, padding: '4px 2px 2px' }}>
                No pipeline activity yet. Start a scan to see real engine events here.
              </p>
            ) : (
              <ol className="timeline">
                {activity.map((e) => (
                  <li key={e.seq} className={`lv-${e.level}`}>
                    <span className="node">
                      <ActivityIcon e={e} />
                    </span>
                    <div className="grow">
                      <div className="t">{e.message}</div>
                      <div className="s">{e.type}</div>
                    </div>
                    <time className="tnum">{timeAgo(e.ts, now)}</time>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {settled && suggestions.length > 0 && (
            <div className="suggest">
              {suggestions.map((s) => (
                <button key={s.label} className="chip" onClick={() => ask(s.intent, s.label)} disabled={asking}>
                  {s.label}
                </button>
              ))}
            </div>
          )}

        </div>

        <div className="assistant-foot">
          <form
            className="ask"
            onSubmit={(e) => {
              e.preventDefault();
              const q = question.trim();
              if (!q) return;
              setQuestion('');
              void ask('free_text', q);
            }}
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a follow-up…"
              aria-label="Ask the privacy assistant"
              maxLength={280}
            />
            <button type="submit" aria-label="Send question" disabled={asking || !question.trim()}>
              <Send size={16} />
            </button>
          </form>
        </div>
      </section>

      <section className="card control-card">
        <div className="art" aria-hidden />
        <h3>Your data. Your control.</h3>
        <p>
          Proposed design: raw data and keys stay on-premises, only protected data reaches the cloud. This cloud demo uses
          synthetic data.
        </p>
      </section>
    </>
  );
}

/* ───────────────────────────── guided demo bar ───────────────────────────── */

interface GuideStep {
  n: number;
  title: string;
  text: string;
  cta: string;
  go: () => void | Promise<unknown>;
  busy?: boolean;
  /** route the step points at — the button is hidden when the presenter is already there */
  at?: string;
}

export function GuideBar() {
  const { run, guide, setGuide } = useApp();
  const actions = useRunActions();
  const router = useRouter();
  const pathname = usePathname();
  if (!guide) return null;

  const state: RunState | 'NONE' = run?.state ?? 'NONE';
  const total = 8;
  let step: GuideStep;
  switch (state) {
    case 'NONE':
    case 'DRAFT':
      step = { n: 1, title: 'Choose a source', text: 'Pick the seeded customer database, an objective and a destination.', cta: 'Open Data Sources', go: () => router.push('/sources'), at: '/sources' };
      break;
    case 'SOURCE_READY':
      step = { n: 2, title: 'Start the scan', text: 'The engine inspects every selected record — progress comes from real events.', cta: 'Start scan', go: () => actions.runCta('scan'), busy: actions.busy === 'scan' };
      break;
    case 'SCANNING':
      step = { n: 2, title: 'Scanning live', text: 'Watch tables and findings update as chunks complete.', cta: 'Open discovery', go: () => router.push('/pipeline?tab=discovery'), at: '/pipeline' };
      break;
    case 'SCANNED':
      step =
        pathname === '/pipeline'
          ? { n: 3, title: 'Generate the protection plan', text: 'Drill into a finding hidden in free-text notes, then ask for recommendations.', cta: 'Generate recommendations', go: () => actions.runCta('recommend'), busy: actions.busy === 'recommend' }
          : { n: 3, title: 'Inspect what was found', text: 'Open discovery and look at an e-mail or ID detected inside a notes field.', cta: 'Open discovery', go: () => router.push('/pipeline?tab=discovery') };
      break;
    case 'POLICY_PROPOSED':
    case 'AWAITING_APPROVAL':
    case 'REJECTED':
      step = { n: 4, title: 'Human review', text: 'Resolve flagged items, try an override, then approve this exact policy version. Nothing is auto-approved.', cta: 'Open Policy Review', go: () => router.push('/review'), at: '/review' };
      break;
    case 'APPROVED':
      step = { n: 5, title: 'Transform', text: 'Apply the approved plan: redaction, keyed hashing and AES-256-GCM encryption.', cta: 'Open Transformation Studio', go: () => router.push('/transform'), at: '/transform' };
      break;
    case 'TRANSFORMING':
    case 'VALIDATING':
    case 'VALIDATION_FAILED':
      step = { n: 5, title: state === 'VALIDATION_FAILED' ? 'Validation blocked publishing' : 'Transforming & validating', text: 'Compare original and protected records and read the validation gate.', cta: 'Open Transformation Studio', go: () => router.push('/transform'), at: '/transform' };
      break;
    case 'READY_TO_PUBLISH':
    case 'PUBLISHING':
      step = { n: 6, title: 'Publish', text: 'Validation passed. Publishing is a separate, explicit action.', cta: 'Open Deployment', go: () => router.push('/deployment'), at: '/deployment' };
      break;
    case 'PUBLISHED':
      step =
        pathname === '/analytics'
          ? { n: 8, title: 'Novel file challenge', text: 'Upload the sample spreadsheet with generic headers and run the same engine on it.', cta: 'Upload a file', go: () => router.push('/sources?mode=upload') }
          : { n: 7, title: 'Business payoff', text: 'Analyse churn on the protected tables — joined on pseudonyms, no identities.', cta: 'Open Protected Analytics', go: () => router.push('/analytics') };
      break;
    default:
      step = { n: 1, title: 'Run needs attention', text: 'This run was cancelled or failed. Retry it or start a new one.', cta: 'Open Pipeline', go: () => router.push('/pipeline') };
  }

  return (
    <div className="guide" role="region" aria-label="Guided demo">
      <Compass size={18} style={{ color: 'var(--ai)', flex: 'none' }} />
      <span className="step">
        GUIDE · {step.n}/{total}
      </span>
      <span className="text">
        <b>{step.title}.</b> <span>{step.text}</span>
      </span>
      {step.at !== pathname && (
        <button className="btn btn-primary btn-sm" onClick={() => void step.go()} disabled={step.busy}>
          {step.busy ? <LoaderCircle size={14} className="spin" /> : null}
          {step.cta}
          <ArrowRight size={14} />
        </button>
      )}
      <button className="icon-btn" onClick={() => setGuide(false)} aria-label="Close guided demo">
        <X size={16} />
      </button>
    </div>
  );
}

/* ───────────────────────────── toasts ───────────────────────────── */

function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx('toast', t.tone)} role={t.tone === 'bad' ? 'alert' : 'status'}>
          <span className="ic">
            {t.tone === 'bad' ? <XCircle size={18} /> : t.tone === 'warn' ? <AlertTriangle size={18} /> : t.tone === 'ok' ? <Check size={18} /> : <Info size={18} />}
          </span>
          <div className="grow">
            <b>{t.title}</b>
            {t.detail && <p>{t.detail}</p>}
          </div>
          <button className="icon-btn" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ───────────────────────────── shell ───────────────────────────── */

const DOCKED = ['/home', '/pipeline', '/review'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { backend } = useApp();
  const docked = DOCKED.includes(pathname);
  const [open, setOpen] = useState(false);
  // Pages are data-driven client views: render them after mount so nothing that
  // depends on live engine state is server-rendered (no hydration drift).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      <Atmosphere />
      <div className={cx('shell', docked && 'with-assistant')}>
        <TopBar onToggleAssistant={() => setOpen((v) => !v)} />
        <Sidebar />
        <main className="content" id="main">
          {backend === 'down' && (
            <div className="backend-banner" role="alert">
              <AlertTriangle size={18} style={{ color: 'var(--brand-hi)', flex: 'none' }} />
              <span>
                The Data Shield engine is not reachable, so no data can be shown. Start it with <code>npm run backend</code> (port
                8000) — the page reconnects automatically.
              </span>
            </div>
          )}
          {mounted ? children : null}
        </main>
        <aside className={cx('assistant-col', !docked && 'floating', open && 'open')}>
          <AssistantPanel onClose={() => setOpen(false)} />
        </aside>
      </div>
      <GuideBar />
      <Toasts />
    </>
  );
}

export function StandaloneChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toasts />
    </>
  );
}
