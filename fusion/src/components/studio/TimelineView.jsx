import { useApp } from '../../context/AppContext';
import { STUDIO_TEXT as TX } from '../../data/studio';
import { DirArrow } from '../ui';

const TONES = { brand: 'var(--brand)', ink: 'var(--text-dim)', gold: 'var(--gold)' };

/** Events in time order, following the reading direction. Spacing is not to scale. */
export default function TimelineView({ c, analystEvent }) {
  const { t } = useApp();
  // The last event of Case A is the analyst's decision, which changes as they act.
  const events = c.events.map((e) => (e.final && analystEvent ? { ...e, t: analystEvent } : e));
  return (
    <div className="flex flex-col gap-4 h-full justify-center">
      <div className="flex items-center justify-between text-12 font-bold text-ink-dim px-1">
        <span>{t(TX.earlier)}</span>
        <span className="inline-flex items-center gap-1.5">{t(TX.later)} <DirArrow size={13} /></span>
      </div>
      <ol className="tline list-none">
        {events.map((e, i) => (
          <li key={i} className="tline-ev">
            <span className="tline-dot" style={{ background: TONES[e.tone] }} />
            {e.gap && (
              <span className="tline-gap num">{t(e.gap)}</span>
            )}
            <span className="tline-date num">{t(e.d)}</span>
            <span className="tline-card">{t(e.t)}</span>
          </li>
        ))}
      </ol>
      <p className="canvas-note">{t(TX.timelineNote)}</p>
    </div>
  );
}
