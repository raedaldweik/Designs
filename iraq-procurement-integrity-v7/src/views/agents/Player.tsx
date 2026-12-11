import type { CSSProperties } from 'react';
import { Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react';
import { STEPS, T_END } from '../../data/agentrun';
import { DIR, tr } from '../../lib/i18n';
import { clock, stepAt, type Player as P } from './run';

/** The run's controls: play, pause or replay, step between moments, and a scrubber with the clock. Time runs
    left to right in both languages, as on every time axis in the product. */
export function Player({ p }: { p: P }) {
  const end = p.t >= T_END;
  const step = stepAt(p.t);
  const main = p.playing
    ? { label: tr('Pause'), icon: Pause, on: p.pause }
    : end
      ? { label: tr('Replay'), icon: RotateCcw, on: p.replay }
      : { label: tr('Play'), icon: Play, on: p.play };
  const I = main.icon;
  return (
    <div className="ag-player" dir="ltr" role="group" aria-label={tr('Run controls')}>
      <button type="button" className={`ag-pmain ${p.playing ? '' : 'is-ready'}`} onClick={main.on}>
        <I size={14} aria-hidden="true" />
        <span>{main.label}</span>
      </button>
      <button type="button" className="ag-pbtn" onClick={p.stepBack} disabled={p.t <= 0} aria-label={tr('Step back')} title={tr('Step back')}>
        <StepBack size={15} aria-hidden="true" />
      </button>
      <button type="button" className="ag-pbtn" onClick={p.stepFwd} disabled={end} aria-label={tr('Step forward')} title={tr('Step forward')}>
        <StepForward size={15} aria-hidden="true" />
      </button>
      <span className="ag-pstep" dir={DIR} aria-live="polite">
        {step.label}
      </span>
      <div className="ag-scrub" style={{ '--p': p.t / T_END } as CSSProperties}>
        <span className="ag-scrub-fill" aria-hidden="true" />
        {STEPS.map((s) => (
          <i key={s.t} className={`ag-tick ${p.t >= s.t ? 'is-past' : ''}`} style={{ '--at': s.t / T_END } as CSSProperties} title={`${clock(s.t)} · ${s.label}`} aria-hidden="true" />
        ))}
        <input
          type="range"
          min={0}
          max={T_END}
          step={0.5}
          value={p.t}
          onChange={(e) => p.seek(Number(e.target.value))}
          aria-label={tr('Position in the run')}
          aria-valuetext={`${clock(p.t)}, ${step.label}`}
        />
      </div>
      <span className="ag-clock num">
        <span className="vh">{tr('Elapsed')}</span>
        <b>{clock(p.t)}</b>
        <small>/ {clock(T_END)}</small>
      </span>
    </div>
  );
}
