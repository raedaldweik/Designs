'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ACTION_DONE, ACTION_LABEL, INFO_TYPES, SEVERITY_LABEL, infoTypeLabel } from '@/lib/meta';
import { cx, num } from '@/lib/format';
import type { Action, InfoType, Severity, Span } from '@/lib/types';

/* ───────────── cards ───────────── */

export function Card({
  children,
  className,
  solid,
  lift,
  style,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { solid?: boolean; lift?: boolean }) {
  return (
    <section className={cx('card', solid && 'solid', lift && 'lift', className)} style={style} {...rest}>
      {children}
    </section>
  );
}

export function CardHead({
  icon: Icon,
  iconTone,
  title,
  sub,
  right,
  chip,
}: {
  icon?: LucideIcon;
  iconTone?: 'brand' | 'ai' | 'plain';
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  chip?: React.ReactNode;
}) {
  return (
    <header className="card-head">
      {Icon && <Icon size={20} strokeWidth={1.8} className={cx('ic', iconTone === 'ai' && 'ai', iconTone === 'plain' && 'plain')} />}
      <div className="grow">
        <div className="row" style={{ gap: 10 }}>
          <h3 className="card-title">{title}</h3>
          {chip}
        </div>
        {sub && <p className="card-sub">{sub}</p>}
      </div>
      {right && <div className="right">{right}</div>}
    </header>
  );
}

/* ───────────── chips ───────────── */

export function Chip({
  tone,
  children,
  icon: Icon,
  pulse,
  title,
}: {
  tone?: 'ok' | 'warn' | 'bad' | 'info' | 'ai' | 'muted';
  children: React.ReactNode;
  icon?: LucideIcon;
  pulse?: boolean;
  title?: string;
}) {
  return (
    <span className={cx('chip', tone)} title={title}>
      {pulse && <i className="pulse" />}
      {Icon && <Icon size={12} strokeWidth={2.2} />}
      {children}
    </span>
  );
}

export function InfoTag({ type }: { type: InfoType | string }) {
  const meta = INFO_TYPES[type as InfoType];
  const tone =
    type === 'NON_SENSITIVE' || type === 'FREE_TEXT' ? 't-neutral' : type === 'UNKNOWN_REVIEW' ? 't-review' : undefined;
  return (
    <span className={cx('tag', tone)} title={meta ? `${meta.name}${meta.custom ? ' · custom infoType' : ''}` : type}>
      {infoTypeLabel(type)}
    </span>
  );
}

export function ActionChip({ action, past, title }: { action: Action | 'MIXED'; past?: boolean; title?: string }) {
  const label = action === 'MIXED' ? (past ? 'MIXED' : 'Per span') : past ? ACTION_DONE[action].toUpperCase() : ACTION_LABEL[action];
  return (
    <span className={cx('act', action, past && 'upper')} title={title}>
      {label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  if (severity === 'NONE') return <span className="faint">—</span>;
  return (
    <span className={cx('sev', severity)}>
      <i aria-hidden>
        <b />
        <b />
        <b />
        <b />
      </i>
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

/* ───────────── feedback ───────────── */

export function Notice({
  tone = 'info',
  children,
  icon,
}: {
  tone?: 'info' | 'warn' | 'bad' | 'ok' | 'ai';
  children: React.ReactNode;
  icon?: LucideIcon;
}) {
  const Icon = icon ?? (tone === 'warn' || tone === 'bad' ? AlertTriangle : tone === 'ok' ? CheckCircle2 : tone === 'ai' ? Sparkles : Info);
  return (
    <div className={cx('notice', tone !== 'info' && tone)} role={tone === 'bad' ? 'alert' : 'note'}>
      <Icon size={16} />
      <div>{children}</div>
    </div>
  );
}

export function Empty({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="orb">
        <Icon size={24} strokeWidth={1.6} />
      </div>
      <h4>{title}</h4>
      {children && <p>{children}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function Skeleton({ h = 14, w = '100%', r }: { h?: number; w?: number | string; r?: number }) {
  return <div className="skel" style={{ height: h, width: w, borderRadius: r }} aria-hidden />;
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="col" style={{ gap: 10, padding: 6 }} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} h={16} w={`${92 - ((i * 13) % 34)}%`} />
      ))}
    </div>
  );
}

/* ───────────── controls ───────────── */

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

export function Meter({
  value,
  tone,
  live,
  thin,
  label,
}: {
  value: number;
  tone?: 'ok' | 'info';
  live?: boolean;
  thin?: boolean;
  label?: string;
}) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div
      className={cx('meter', tone, live && v < 1 && 'live', thin && 'thin')}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      aria-label={label}
    >
      <i style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
  noun = 'rows',
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  noun?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="pager">
      <span className="tnum">
        {num(from)}–{num(to)} of {num(total)} {noun}
      </span>
      <div className="ctrl">
        <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={14} />
        </button>
        <span className="tnum" style={{ minWidth: 74, textAlign: 'center' }}>
          Page {num(page)} / {num(pages)}
        </span>
        <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: string; count?: number | null; icon?: LucideIcon }[];
}) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button
          key={it.id}
          role="tab"
          aria-selected={value === it.id}
          className={cx('tab', value === it.id && 'active')}
          onClick={() => onChange(it.id)}
        >
          {it.icon && <it.icon size={15} />}
          {it.label}
          {it.count !== undefined && it.count !== null && <span className="count">{num(it.count)}</span>}
        </button>
      ))}
    </div>
  );
}

/* ───────────── overlays ───────────── */

function useEscape(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

function Portal({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? createPortal(children, document.body) : null;
}

/**
 * A select whose list is drawn by the app, so it is the same glass as every other surface.
 * The trigger keeps the classes of the field it replaces (`select`, `pane-select`).
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  className = 'select',
  style,
  disabled,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** accessible name of the field */
  label: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  const close = (refocus = true) => {
    setOpen(false);
    setPos(null);
    if (refocus) trigger.current?.focus();
  };

  // place the list under the field, inside the app window; above it when there is no room below
  useLayoutEffect(() => {
    if (!open || !trigger.current || !list.current) return;
    const r = trigger.current.getBoundingClientRect();
    const frame = document.querySelector('.shell')?.getBoundingClientRect();
    const minX = (frame?.left ?? 0) + 12;
    const maxX = (frame?.right ?? window.innerWidth) - 12;
    const minY = (frame?.top ?? 0) + 12;
    const maxY = (frame?.bottom ?? window.innerHeight) - 12;
    const width = Math.max(r.width, list.current.offsetWidth);
    const h = list.current.offsetHeight;
    const below = r.bottom + 6;
    const above = r.top - h - 6;
    setPos({
      left: Math.max(minX, Math.min(maxX - width, r.left)),
      top: below + h <= maxY ? below : above >= minY ? above : Math.max(minY, maxY - h),
      width,
    });
    (list.current.querySelector<HTMLElement>('[aria-selected="true"]') ?? list.current.querySelector<HTMLElement>('[role="option"]'))?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !trigger.current?.contains(t)) close(false);
    };
    const away = () => close(false);
    window.addEventListener('mousedown', down);
    window.addEventListener('resize', away);
    return () => {
      window.removeEventListener('mousedown', down);
      window.removeEventListener('resize', away);
    };
  }, [open]);

  const onListKey = (e: React.KeyboardEvent) => {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[Math.min(items.length - 1, i + 1)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[Math.max(0, i - 1)]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        className={cx(className, 'sel', open && 'open')}
        style={style}
        disabled={disabled}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {current?.label ?? ''}
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            className="menu"
            role="listbox"
            aria-label={label}
            onKeyDown={onListKey}
            style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, minWidth: pos?.width, opacity: pos ? 1 : 0 }}
          >
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={cx('menu-item', o.value === value && 'on')}
                onClick={() => {
                  close();
                  if (o.value !== value) onChange(o.value);
                }}
              >
                <span className="ellipsis">{o.label}</span>
                {o.value === value && <Check size={15} strokeWidth={2.4} />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

export function Modal({
  title,
  sub,
  icon,
  onClose,
  children,
  foot,
  wide,
}: {
  title: string;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  foot?: React.ReactNode;
  wide?: boolean;
}) {
  useEscape(onClose);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <Portal>
      <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className={cx('modal', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
          <div className="modal-head">
            {icon}
            <div className="grow">
              <h3>{title}</h3>
              {sub && <p>{sub}</p>}
            </div>
            <button className="icon-btn x" onClick={onClose} aria-label="Close dialog">
              <X size={18} />
            </button>
          </div>
          <div className="modal-body">{children}</div>
          {foot && <div className="modal-foot">{foot}</div>}
        </div>
      </div>
    </Portal>
  );
}

export function Drawer({
  title,
  sub,
  icon,
  onClose,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEscape(onClose);
  return (
    <Portal>
      <div className="drawer-overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer-head">
          {icon}
          <div className="grow">
            <h3 className="card-title" style={{ fontSize: 16 }}>
              {title}
            </h3>
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close panel">
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </Portal>
  );
}

/* ───────────── data rendering ───────────── */

/**
 * Renders a cell value with detected spans highlighted. Values are only ever
 * emitted as React text nodes — uploaded content is never interpreted as HTML.
 */
export function MaskedText({
  value,
  spans,
  clip,
}: {
  value: string | number | null | undefined;
  spans?: Span[];
  clip?: boolean;
}) {
  if (value === null || value === undefined) return <span className="null">null</span>;
  const text = String(value);
  if (text === '') return <span className="null">empty</span>;
  const sorted = [...(spans ?? [])].filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  const out: React.ReactNode[] = [];
  let cursor = 0;
  sorted.forEach((s, i) => {
    const start = Math.max(cursor, Math.min(text.length, s.start));
    const end = Math.max(start, Math.min(text.length, s.end));
    if (start > cursor) out.push(text.slice(cursor, start));
    if (end > start) {
      out.push(
        <mark key={i} className={cx('span-hl', `sev-${s.severity}`)} title={infoTypeLabel(s.info_type)}>
          {text.slice(start, end)}
        </mark>,
      );
    }
    cursor = end;
  });
  if (cursor < text.length) out.push(text.slice(cursor));
  return (
    <span className={clip ? 'ellipsis' : undefined} style={clip ? { display: 'block' } : undefined}>
      {out}
    </span>
  );
}

/** Animates between two real values (never invents intermediate "progress"). */
export function CountUp({ value, format = num }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    const delta = value - start;
    if (delta === 0) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    const dur = 520;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = Math.round(start + delta * eased);
      from.current = cur;
      setShown(cur);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(shown)}</>;
}
