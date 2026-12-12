import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { STUDIO_TEXT as TX } from '../../data/studio';
import { DirArrow } from '../ui';

const TONES = { brand: 'var(--brand)', ink: 'var(--text-dim)', gold: 'var(--gold)' };

/**
 * Events in time order, following the reading direction. Spacing is not to scale.
 * Each event opens the evidence it rests on; the last step of an open case leads to the verdict.
 */
export default function TimelineView({ c, analystEvent, onEvidence, onVerdict }) {
  const { t } = useApp();
  const [sel, setSel] = useState(null);
  // The last event of Case A is the analyst's decision, which changes as they act.
  const events = c.events.map((e) => (e.final && analystEvent ? { ...e, t: analystEvent } : e));
  const pick = (e, i) => {
    setSel(i);
    if (e.ev) onEvidence(e.ev);
    else if (e.final) onVerdict();
  };
  return (
    <div className="flex flex-col gap-4 h-full justify-center">
      <div className="flex items-center justify-between text-12 font-bold text-ink-dim px-1">
        <span>{t(TX.earlier)}</span>
        <span className="inline-flex items-center gap-1.5">{t(TX.later)} <DirArrow size={13} /></span>
      </div>
      <ol className="tline list-none">
        {events.map((e, i) => (
          <li key={i} className="tline-li">
            <button
              type="button" className={`tline-ev ${sel === i ? 'sel' : ''}`} aria-pressed={sel === i}
              onClick={() => pick(e, i)}
              title={e.ev ? `${t(TX.citesEvidence)} ${e.ev}` : t(TX.goVerdict)}
            >
              <span className="tline-dot" style={{ background: TONES[e.tone] }} />
              <span className="tline-date num">{t(e.d)}</span>
              <span className="tline-card">
                {t(e.t)}
                {e.ev && <span className="cite num">{e.ev}</span>}
              </span>
            </button>
            {e.gap && <span className="tline-gap num">{t(e.gap)}</span>}
          </li>
        ))}
      </ol>
      <p className="canvas-note">{t(TX.timelineNote)}</p>
    </div>
  );
}
