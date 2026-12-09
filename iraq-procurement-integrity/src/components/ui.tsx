import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BrainCircuit, CircleAlert, Database, ScanText, ShieldCheck, Sparkles, TriangleAlert, UserCheck, Waypoints, Workflow } from 'lucide-react';
import { iqdParts, SEV_LABEL, sevOf, type Severity } from '../lib/format';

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

/** IQD amount with the unit set small: IQD 186.4 bn */
export function Money({ bn, prefix = true }: { bn: number; prefix?: boolean }) {
  const p = iqdParts(bn);
  return (
    <>
      {prefix && <small>IQD</small>}
      {p.v}
      <small style={{ marginLeft: 4, marginRight: 0 }}>{p.unit}</small>
    </>
  );
}

const AI_META = {
  genai: { label: 'Gemini', icon: Sparkles },
  agent: { label: 'Agent', icon: Workflow },
  ml: { label: 'ML model', icon: BrainCircuit },
  graph: { label: 'Graph', icon: Waypoints },
  sql: { label: 'Analytics', icon: Database },
  doc: { label: 'Document AI', icon: ScanText },
  human: { label: 'Officer', icon: UserCheck },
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
export function SimTag({ label = 'Simulated' }: { label?: string }) {
  return (
    <span className="chip sim" title="Simulated in this build: scripted or authored, not a live integration">
      {label}
    </span>
  );
}
export function ImplTag({ label = 'Implemented' }: { label?: string }) {
  return (
    <span className="chip impl" title="Implemented and running in this build">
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
  title, sub, right, children, className = '', style, plain, serif,
}: {
  title?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties; plain?: boolean; serif?: boolean;
}) {
  return (
    <section className={`panel ${className}`} style={style}>
      {title && (
        <header className="ph">
          <h3 className={serif ? 'serif' : plain ? 'plain' : ''}>
            {title}
            {sub && <span className="sub">{sub}</span>}
          </h3>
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
  const el = tip
    ? createPortal(
        <div className="tip" style={{ left: Math.min(Math.max(tip.x, 150), window.innerWidth - 150), top: Math.max(tip.y, 90) }}>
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
