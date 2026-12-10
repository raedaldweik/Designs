import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BrainCircuit, Check, CircleAlert, Database, Languages, Palette, ScanText, ShieldCheck, Sparkles, TriangleAlert, UserCheck, Waypoints, Workflow } from 'lucide-react';
import { baghdadTime, iqdParts, SEV_LABEL, sevOf, type Severity } from '../lib/format';
import { AR, switchLang, tr } from '../lib/i18n';
import { getTheme, onTheme, setTheme, THEMES } from '../lib/theme';

const SEV_ICON = { critical: TriangleAlert, high: TriangleAlert, medium: CircleAlert, low: ShieldCheck } as const;
export function SevChip({ sev, label }: { sev: Severity; label?: string }) {
  const I = SEV_ICON[sev];
  return (
    <span className={`chip sev ${sev}`}>
      <I size={11} strokeWidth={2.4} />
      {label ?? SEV_LABEL[sev]}
    </span>
  );
}

/** The 0–100 risk score, coloured by band. */
export function Score({ value, size = 22 }: { value: number; size?: number }) {
  return (
    <span className={`score ${sevOf(value)}`} style={{ fontSize: size }}>
      {value}
    </span>
  );
}

/** An IQD amount with the unit set small: IQD 186.4 bn · 186.4 مليار د.ع */
export function Money({ bn, prefix = true }: { bn: number; prefix?: boolean }) {
  const p = iqdParts(bn);
  if (AR)
    return (
      <>
        {p.v}
        <small className="unit">{p.unit}{prefix ? ' د.ع' : ''}</small>
      </>
    );
  return (
    <>
      {prefix && <small>IQD</small>}
      {p.v}
      <small className="unit">{p.unit}</small>
    </>
  );
}

const AI_META = {
  genai: { label: tr('Gemini'), icon: Sparkles },
  agent: { label: tr('Agent'), icon: Workflow },
  ml: { label: tr('ML model'), icon: BrainCircuit },
  graph: { label: tr('Graph'), icon: Waypoints },
  sql: { label: tr('Analytics'), icon: Database },
  doc: { label: tr('Document AI'), icon: ScanText },
  human: { label: tr('Officer'), icon: UserCheck },
} as const;
export type AiKind = keyof typeof AI_META;
/** Provenance tag: which capability produced this component. */
export function AiTag({ kind, label }: { kind: AiKind; label?: string }) {
  const m = AI_META[kind];
  const I = m.icon;
  return (
    <span className={`aitag ${kind === 'human' ? 'sql' : kind}`}>
      <I size={11} strokeWidth={2.2} />
      {label ?? m.label}
    </span>
  );
}
/** Marks a capability as simulated in this build. */
export function SimTag({ label = tr('Simulated') }: { label?: string }) {
  return (
    <span className="chip sim" title={tr('Simulated in this build: scripted or authored, not a live integration')}>
      {label}
    </span>
  );
}
export function ImplTag({ label = tr('Implemented') }: { label?: string }) {
  return (
    <span className="chip impl" title={tr('Implemented and running in this build')}>
      {label}
    </span>
  );
}

/** Open figure: label, numeral and note, without a container. */
export function Stat({ label, value, note, aside }: { label: ReactNode; value: ReactNode; note?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-row">
        <span className="stat-val">{value}</span>
        {aside}
      </div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

export function Panel({
  title, sub, right, children, className = '', style, plain, serif, id, level = 2,
}: {
  title?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties; plain?: boolean; serif?: boolean; id?: string;
  /** heading level of the title: 2 directly under the page title, 3 inside a titled section */
  level?: 2 | 3;
}) {
  const H = level === 3 ? 'h3' : 'h2';
  return (
    <section id={id} className={`panel ${className}`} style={style}>
      {title && (
        <header className="ph">
          <H className={serif ? 'serif' : plain ? 'plain' : ''}>
            {title}
            {sub && <span className="sub">{sub}</span>}
          </H>
          <span className="sp" />
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: ReactNode }[]; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Element size via ResizeObserver, for responsive SVG. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setSize((s) => (Math.abs(s.w - width) > 0.5 || Math.abs(s.h - height) > 0.5 ? { w: width, h: height } : s));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** One floating tooltip per chart; values are also always available as direct labels. */
export function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; node: ReactNode } | null>(null);
  const show = (e: { clientX: number; clientY: number }, node: ReactNode) => setTip({ x: e.clientX, y: e.clientY, node });
  const hide = () => setTip(null);
  // a tooltip can be dismissed without moving the pointer
  const open = tip !== null;
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && setTip(null);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open]);
  const el = tip
    ? createPortal(
        <div className="tip" role="tooltip" style={{ left: Math.min(Math.max(tip.x, 150), window.innerWidth - 150), top: Math.max(tip.y, 90) }}>
          {tip.node}
        </div>,
        document.body,
      )
    : null;
  return { show, hide, el };
}

/** Ticks once a second (clock, countdowns). */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Renders **bold** spans from scripted copy. */
export function Rich({ text }: { text: string }) {
  return <>{text.split('**').map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s))}</>;
}

export function Clock() {
  const now = useNow();
  const { time, date } = baghdadTime(new Date(now));
  return (
    <div className="clock">
      <b className="num">{time}</b>
      <small>
        {tr('Baghdad')} · {date}
      </small>
    </div>
  );
}

/** Switches the whole interface between English and Arabic. It is labelled in the language it switches to. */
export function LangButton() {
  const to = AR ? 'en' : 'ar';
  return (
    <button className="bar-btn lang" lang={to} onClick={() => switchLang(to)} title={AR ? 'Switch to English' : 'التحويل إلى العربية'}>
      <Languages size={15} />
      {AR ? 'English' : 'العربية'}
    </button>
  );
}

/** Chooses the colour theme. The list stays open so the themes can be compared one after another. */
export function ThemeButton() {
  const theme = useSyncExternalStore(onTheme, getTheme);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      box.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="theme" ref={box}>
      <button className="bar-btn icon" aria-expanded={open} aria-label={tr('Colour theme')} title={tr('Colour theme')} onClick={() => setOpen((o) => !o)}>
        <Palette size={16} />
      </button>
      {open && (
        <div className="theme-menu" role="group" aria-label={tr('Colour theme')}>
          {THEMES.map((t) => (
            <button key={t.id} aria-pressed={t.id === theme} onClick={() => setTheme(t.id)}>
              <i style={{ background: t.swatch }} />
              {tr(t.name)}
              {t.id === theme && <Check size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The top of a page: where you are, the one thing the page says, and its figures. */
export function PageHead({
  icon: Icon, crumb, title, quiet, lede, stack, children,
}: {
  icon?: typeof Languages; crumb: ReactNode[]; title: ReactNode; quiet?: ReactNode; lede?: ReactNode; stack?: boolean; children?: ReactNode;
}) {
  return (
    <header className="pagehead">
      <div className="ph-main">
        <div className="crumb">
          {Icon && (
            <span className="crumb-ic">
              <Icon size={14} />
            </span>
          )}
          {crumb.map((c, i) => (
            <span key={i} style={{ display: 'contents' }}>
              {i > 0 && <i />}
              <span>{c}</span>
            </span>
          ))}
        </div>
        <h1 className={stack ? 'stack' : undefined}>
          {title}
          {quiet && (
            <>
              {' '}
              <em>{quiet}</em>
            </>
          )}
        </h1>
        {lede && <p>{lede}</p>}
      </div>
      {children && <div className="ph-side">{children}</div>}
    </header>
  );
}
/** A figure beside a page title. */
export function Metric({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}
