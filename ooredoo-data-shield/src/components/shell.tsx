'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Cpu, History, Info, LayoutGrid, Plug, Settings, Shield, X, XCircle } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { cx } from '@/lib/format';
import { Atmosphere } from './Atmosphere';

const LOGO = '/assets/ooredoo/hd/ooredoo-logo-concept-alpha.png';

const NAV = [
  { href: '/workspace', label: 'Workspace', icon: LayoutGrid },
  { href: '/connectors', label: 'Connectors', icon: Plug },
  { href: '/history', label: 'History', icon: History },
];

function TopBar() {
  const pathname = usePathname();
  const { health } = useApp();
  const slm = health?.ai.mode === 'slm' && health.ai.active;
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
      <Link href="/" className="brandmark" aria-label="Ooredoo Data Shield">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src={LOGO} alt="Ooredoo (concept wordmark)" />
        <span className="divider" aria-hidden />
        <span className="product">
          <Shield className="shield" size={26} strokeWidth={1.7} />
          <span className="title">Data Shield</span>
        </span>
      </Link>

      <nav className="topnav" aria-label="Primary">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={cx(pathname.startsWith(n.href) && 'active')} aria-current={pathname.startsWith(n.href) ? 'page' : undefined}>
            <n.icon size={15} />
            <span>{n.label}</span>
          </Link>
        ))}
      </nav>

      <div className="spacer" />

      <span className="demo-notice" role="note" title="Demo · synthetic data · simulated on-prem">
        <i className="dot" aria-hidden />
        DEMO · SYNTHETIC DATA<span className="long"> · SIMULATED ON-PREM</span>
      </span>
      <span className="pill" title={health?.ai.detail ?? 'Local model status'}>
        <Cpu size={15} style={{ color: slm ? 'var(--success)' : 'var(--muted)' }} />
        <span className="lbl">{slm ? `SLM · ${health?.ai.model ?? 'local'}` : 'SLM off'}</span>
        <i className={slm ? 'on' : 'off'} aria-hidden />
      </span>
      <Link href="/settings" className={cx('icon-btn', pathname.startsWith('/settings') && 'on')} aria-label="Settings" title="Settings">
        <Settings size={18} />
      </Link>
      <span className="avatar" title={`${reviewer.name} · ${reviewer.role} (local demo identity)`}>
        {initials}
      </span>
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
                The Data Shield engine is not reachable, so no data can be shown. Start it with <code>npm run backend</code> (port 8000) — the
                page reconnects automatically.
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
