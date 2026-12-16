'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChartNoAxesCombined,
  Check,
  Cpu,
  FileText,
  History,
  Inbox,
  Info,
  LayoutGrid,
  MessageCircle,
  Plug,
  Scale,
  Settings,
  Waypoints,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { cx } from '@/lib/format';
import { APP_NAME, LOGO } from '@/lib/brand';
import { Atmosphere } from './Atmosphere';


/* Two sides of one product. Protect is on-prem: the Privacy Office and Data Engineering prepare, approve and
   write the protected copy. Analyse is what that copy is for: the analyst works on it and on nothing else. */
const NAV = {
  protect: [
    { href: '/workspace', label: 'Tables', icon: LayoutGrid },
    { href: '/documents', label: 'Documents', icon: FileText },
    { href: '/policy', label: 'Policy', icon: Scale },
    { href: '/connectors', label: 'Connectors', icon: Plug },
    { href: '/requests', label: 'Requests', icon: Inbox },
    { href: '/history', label: 'History', icon: History },
  ],
  analyse: [
    { href: '/ask', label: 'Ask', icon: MessageCircle },
    { href: '/insights', label: 'Insights', icon: ChartNoAxesCombined },
    { href: '/graph', label: 'Graph', icon: Waypoints },
  ],
};

/** Re-identification requests waiting for a decision: shown on the Requests tab. */
function usePending(enabled: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    const read = () =>
      api
        .reidRequests()
        .then((r) => !stop && setN(r.filter((x) => x.status === 'pending').length))
        .catch(() => undefined);
    void read();
    const t = window.setInterval(read, 8000);
    const onChange = () => void read();
    window.addEventListener('ds:reid', onChange);
    return () => {
      stop = true;
      window.clearInterval(t);
      window.removeEventListener('ds:reid', onChange);
    };
  }, [enabled]);
  return enabled ? n : 0;
}

function TopBar() {
  const pathname = usePathname();
  const { health, side, onPrem } = useApp();
  const slm = health?.integrations.slm.status === 'active';
  const model = health?.integrations.analyst_model;
  const pending = usePending(side === 'protect');
  const engine =
    side === 'analyse'
      ? { on: model?.status === 'active', label: model?.status === 'active' ? 'Gemini' : 'Rules engine', title: model?.detail }
      : { on: slm, label: slm ? health?.ai.model ?? 'Local model' : 'Rules engine', title: health?.ai.detail };

  return (
    <header className="topbar">
      <div className="topbar-art" aria-hidden />
      <Link href={side === 'analyse' ? '/ask' : '/workspace'} className="brandmark" aria-label={`Ooredoo ${APP_NAME}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src={LOGO} alt="Ooredoo" />
        <span className="divider" aria-hidden />
        <span className="title">{APP_NAME}</span>
      </Link>

      <nav className="topnav" aria-label="Primary">
        {NAV[side].map((n) => (
          <Link key={n.href} href={n.href} className={cx(pathname.startsWith(n.href) && 'active')} aria-current={pathname.startsWith(n.href) ? 'page' : undefined}>
            <n.icon size={15} />
            <span>{n.label}</span>
            {n.href === '/requests' && pending > 0 && (
              <b className="nav-badge" aria-label={`${pending} waiting`}>
                {pending}
              </b>
            )}
          </Link>
        ))}
      </nav>

      <div className="spacer" />

      <span className="pill" title={engine.title ?? 'Engine status'}>
        <Cpu size={15} style={{ color: engine.on ? 'var(--success)' : 'var(--muted)' }} />
        <span className="lbl">{engine.label}</span>
        <i className={engine.on ? 'on' : 'off'} aria-hidden />
      </span>
      <div className="persona" role="group" aria-label="Working as">
        <Link
          href="/workspace"
          className={cx(side === 'protect' && 'on')}
          aria-current={side === 'protect' ? 'true' : undefined}
          title="On-prem. Prepares and approves the protection, holds the keys."
        >
          <span>{onPrem === 'engineer' ? 'Data Engineering' : 'Privacy Office'}</span>
        </Link>
        <Link
          href="/ask"
          className={cx(side === 'analyse' && 'on')}
          aria-current={side === 'analyse' ? 'true' : undefined}
          title="Works on the protected copy only. Never sees a source, an original value or a key."
        >
          <span>Analyst</span>
        </Link>
      </div>
      {side === 'protect' && (
        <Link href="/settings" className={cx('icon-btn', pathname.startsWith('/settings') && 'on')} aria-label="Settings" title="Settings">
          <Settings size={18} />
          <span className="lbl">Settings</span>
        </Link>
      )}
    </header>
  );
}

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

export function AppShell({ children }: { children: React.ReactNode }) {
  const { backend } = useApp();
  // Pages are data-driven client views: render them after mount so nothing that
  // depends on live engine state is server-rendered (no hydration drift).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <>
      <Atmosphere />
      <div className="shell">
        <TopBar />
        <main className="content" id="main">
          {backend === 'down' && (
            <div className="backend-banner" role="alert">
              <AlertTriangle size={18} style={{ color: 'var(--brand-hi)', flex: 'none' }} />
              <span>
                The engine is not reachable. Start it with <code>npm run backend</code> (port 8000). This page reconnects automatically.
              </span>
            </div>
          )}
          {mounted ? children : null}
        </main>
      </div>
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
