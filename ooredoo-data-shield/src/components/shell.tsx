'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Cpu, FileText, History, Info, LayoutGrid, Moon, Plug, Scale, Settings, Sun, X, XCircle } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { cx } from '@/lib/format';
import { APP_NAME, LOGO } from '@/lib/brand';
import { Atmosphere } from './Atmosphere';


const NAV = [
  { href: '/workspace', label: 'Tables', icon: LayoutGrid },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/policy', label: 'Policy', icon: Scale },
  { href: '/connectors', label: 'Connectors', icon: Plug },
  { href: '/history', label: 'History', icon: History },
];

/** The theme currently applied to the document. Follows the toggle. */
export function useTheme(): 'light' | 'dark' {
  const read = () => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const [theme, setTheme] = useState<'light' | 'dark'>(read);
  useEffect(() => {
    const sync = () => setTheme(read());
    sync();
    window.addEventListener('themechange', sync);
    return () => window.removeEventListener('themechange', sync);
  }, []);
  return theme;
}

/** Light is the default; the choice is remembered on this device. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);
  const flip = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem('ds.theme', next);
    } catch {
      /* storage unavailable */
    }
    setTheme(next);
    window.dispatchEvent(new Event('themechange'));
  };
  return (
    <button className="icon-btn" onClick={flip} aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'} title={theme === 'light' ? 'Dark theme' : 'Light theme'}>
      {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
      <span className="lbl">{theme === 'light' ? 'Dark theme' : 'Light theme'}</span>
    </button>
  );
}

function TopBar() {
  const pathname = usePathname();
  const { health } = useApp();
  const slm = health?.integrations.slm.status === 'active';

  return (
    <header className="topbar">
      <div className="topbar-art" aria-hidden />
      <Link href="/workspace" className="brandmark" aria-label={`Ooredoo ${APP_NAME}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src={LOGO} alt="Ooredoo" />
        <span className="divider" aria-hidden />
        <span className="title">{APP_NAME}</span>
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

      <span className="pill" title={health?.ai.detail ?? 'Local model status'}>
        <Cpu size={15} style={{ color: slm ? 'var(--success)' : 'var(--muted)' }} />
        <span className="lbl">{slm ? health?.ai.model ?? 'Local model' : 'Rules engine'}</span>
        <i className={slm ? 'on' : 'off'} aria-hidden />
      </span>
      <ThemeToggle />
      <Link href="/settings" className={cx('icon-btn', pathname.startsWith('/settings') && 'on')} aria-label="Settings" title="Settings">
        <Settings size={18} />
        <span className="lbl">Settings</span>
      </Link>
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
