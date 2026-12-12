import { useApp } from '../context/AppContext';
import { DISCIPLINES, UI, VERDICTS } from '../data/common';
import { Icon } from './icons';

/** Glass panel with the shared title treatment (the Nabd `Panel` recipe). */
export function Panel({ title, sub, right, children, className = '', bodyClass = '', pad = true, scroll = false, wrapHead = false }) {
  return (
    <section className={`glass-card flex flex-col min-h-0 ${className}`}>
      {(title || right) && (
        <header className={`flex items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-2.5 shrink-0 ${wrapHead ? 'flex-wrap' : ''}`}>
          <div className="min-w-0">
            {title && <h2 className="panel-title">{title}</h2>}
            {sub && <p className="panel-sub mt-1 ps-[10px]">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      <div className={`${pad ? 'px-4 pb-4' : ''} ${scroll ? 'scroll-y flex-1' : ''} ${bodyClass}`}>{children}</div>
    </section>
  );
}

/** Verdict chip: colour + icon + label, never colour alone. */
export function VerdictChip({ v, lg = false, lang }) {
  const { t } = useApp();
  const d = VERDICTS[v];
  if (!d) return null;
  return (
    <span className={`vchip v-${d.tone} ${lg ? 'lg' : ''}`}>
      <Icon name={d.icon} stroke={2.6} />
      {lang ? d.label[lang] : t(d.label)}
    </span>
  );
}

/** Three fixed slots: which disciplines hold evidence. Filled = present. */
export function DisciplineSlots({ e }) {
  const { t } = useApp();
  return (
    <span className="dslots" role="list">
      {DISCIPLINES.map((d, i) => (
        <span
          key={d.id} role="listitem"
          className={`dslot ${e[i] ? 'on' : 'off'}`}
          title={`${t(d.label)} (${d.code})${e[i] ? '' : ' —'}`}
          aria-label={`${t(d.label)} (${d.code}): ${e[i] ? '✓' : '—'}`}
        >
          <Icon name={d.icon} />
        </span>
      ))}
    </span>
  );
}

/** The permanent "simulated data" label. */
export function SimBadge({ small = false, values = false }) {
  const { t } = useApp();
  return (
    <span className={`sim-badge ${small ? 'small' : ''}`}>
      <svg width={small ? 9 : 11} height={small ? 9 : 11} viewBox="0 0 12 12" aria-hidden="true">
        <path d="M6 1l5 9.5H1z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      {t(values ? UI.simulatedValues : UI.simulated)}
    </span>
  );
}

/** Segmented pill control. options: [{ id, label, icon?, count? }] */
export function Segmented({ options, value, onChange, label, className = '' }) {
  return (
    <div className={`seg-track ${className}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id} type="button" role="tab" aria-selected={value === o.id}
          className={`seg-pill ${value === o.id ? 'active' : ''}`}
          onClick={() => onChange(o.id)}
        >
          {o.icon && <Icon name={o.icon} size={14} />}
          {o.label}
          {o.count != null && <span className="pill-count num">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Numbered citation chip. */
export function Cite({ n, onClick, hot, title }) {
  if (onClick) {
    return (
      <button type="button" className={`cite num ${hot ? 'hot' : ''}`} onClick={onClick} title={title} aria-label={title}>
        {n}
      </button>
    );
  }
  return <span className="cite num" title={title}>{n}</span>;
}

/** Directional arrow that follows reading direction. */
export function DirArrow({ size = 15 }) {
  return <Icon name="arrow" size={size} className="flip-rtl" />;
}
