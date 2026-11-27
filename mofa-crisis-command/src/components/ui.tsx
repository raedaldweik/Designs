import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, Biohazard, BrainCircuit, CircleAlert, Database, Megaphone, Mountain, ShieldCheck, Sparkles, Swords, Tent, Tornado,
  TrendingDown, TrendingUp, TriangleAlert, Minus, Waves, Wheat, Wind, Workflow, UserCheck,
} from 'lucide-react';
import { FLAGS } from '../lib/flags';
import { SEV_META, type CrisisType, type Severity, type Trend } from '../data/crises';

export function Flag({ iso2, size = 28 }: { iso2: string; size?: number }) {
  const src = FLAGS[iso2];
  return (
    <span
      className="flag"
      role="img"
      aria-label={iso2}
      style={{ width: size, height: size, backgroundImage: src ? `url("${src}")` : undefined, backgroundColor: 'rgba(255,255,255,.12)' }}
    />
  );
}

const SEV_ICON = { critical: TriangleAlert, high: TriangleAlert, medium: CircleAlert, low: ShieldCheck } as const;
export function SevChip({ sev }: { sev: Severity }) {
  const I = SEV_ICON[sev];
  return (
    <span className={`chip sev ${sev}`}>
      <I size={11} strokeWidth={2.4} />
      {SEV_META[sev].label}
    </span>
  );
}

const TYPE_ICON: Record<CrisisType, typeof Activity> = {
  earthquake: Activity, conflict: Swords, flood: Waves, cyclone: Tornado, drought: Wheat, epidemic: Biohazard,
  unrest: Megaphone, volcano: Mountain, storm: Wind, displacement: Tent,
};
export function TypeIcon({ type, size = 14 }: { type: CrisisType; size?: number }) {
  const I = TYPE_ICON[type];
  return <I size={size} strokeWidth={2} />;
}

export function TrendTag({ trend }: { trend: Trend }) {
  const I = trend === 'escalating' ? TrendingUp : trend === 'easing' ? TrendingDown : Minus;
  const cls = trend === 'escalating' ? 'bad' : trend === 'easing' ? 'good' : 'flat';
  return (
    <span className={`delta ${cls}`}>
      <I size={12} strokeWidth={2.4} />
      {trend[0].toUpperCase() + trend.slice(1)}
    </span>
  );
}

const AI_META = {
  genai: { label: 'Gemini', icon: Sparkles },
  agent: { label: 'Agent', icon: Workflow },
  ml: { label: 'ML model', icon: BrainCircuit },
  sql: { label: 'Analytics', icon: Database },
  human: { label: 'Human', icon: UserCheck },
} as const;
/** Marks a capability as simulated in this build (scripted or generated, not a live integration). */
export function SimTag({ label = 'Simulated' }: { label?: string }) {
  return <span className="chip sim" title="Simulated in this build: scripted or generated, not a live integration">{label}</span>;
}
/** Marks a capability that is actually implemented and running. */
export function ImplTag({ label = 'Implemented' }: { label?: string }) {
  return <span className="chip impl" title="Implemented and running in this build">{label}</span>;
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

/** Provenance tag: which capability produced this component. */
export function AiTag({ kind, label }: { kind: keyof typeof AI_META; label?: string }) {
  const m = AI_META[kind];
  const I = m.icon;
  return (
    <span className={`aitag ${kind === 'human' ? 'sql' : kind}`}>
      <I size={11} strokeWidth={2.2} />
      {label ?? m.label}
    </span>
  );
}

export function Panel({
  title, sub, right, children, className = '', style, plain,
}: {
  title?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties; plain?: boolean;
}) {
  return (
    <section className={`panel ${className}`} style={style}>
      {title && (
        <header className="ph">
          <h3 className={plain ? 'plain' : ''}>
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

export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: ReactNode }[] }) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Element size via ResizeObserver, for responsive SVG charts. */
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
        <div className="tip" style={{ left: Math.min(Math.max(tip.x, 110), window.innerWidth - 110), top: Math.max(tip.y, 70) }}>
          {tip.node}
        </div>,
        document.body,
      )
    : null;
  return { show, hide, el };
}

/** Ticks once a second (clock, T+ timers). */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Animated count-up for headline figures. */
export function CountUp({ value, format, ms = 900 }: { value: number; format: (n: number) => string; ms?: number }) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setV(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{format(v)}</>;
}
