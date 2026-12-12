import { useCallback, useEffect, useRef, useState } from 'react';

export const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type Playback = {
  /** the step being worked on, 0-based; equals the number of steps once everything is done */
  step: number;
  /** how far through that step, 0–1 */
  local: number;
  done: boolean;
  /** has the step finished: the part of the workspace it produces is shown */
  has: (k: number) => boolean;
  replay: () => void;
  skip: () => void;
};

/**
 * The simulated assembly of an answer: a timer that walks through the steps, so each part of the workspace can
 * appear as its step completes. With reduced motion, or when an answer is reopened, everything is there at once.
 */
export function usePlayback(durations: number[], animate: boolean): Playback {
  const total = durations.reduce((a, b) => a + b, 0);
  const instant = !animate || reducedMotion();
  const [t, setT] = useState(instant ? total : 0);
  const [run, setRun] = useState(instant ? 0 : 1);
  const timer = useRef(0);

  useEffect(() => {
    if (!run) return;
    if (reducedMotion()) {
      setT(total);
      return;
    }
    setT(0);
    const t0 = performance.now();
    timer.current = window.setInterval(() => {
      const e = performance.now() - t0;
      if (e >= total) {
        window.clearInterval(timer.current);
        setT(total);
      } else setT(e);
    }, 40);
    return () => window.clearInterval(timer.current);
  }, [run, total]);

  const replay = useCallback(() => setRun((r) => r + 1), []);
  const skip = useCallback(() => {
    window.clearInterval(timer.current);
    setT(total);
  }, [total]);

  let step = 0;
  let acc = 0;
  while (step < durations.length && t >= acc + durations[step]) {
    acc += durations[step];
    step++;
  }
  const local = step < durations.length ? (t - acc) / durations[step] : 1;
  const done = step >= durations.length;
  return { step, local, done, has: (k: number) => step > k, replay, skip };
}

/** a short window: the workspace puts the chart and the table behind one switch instead of stacking them */
const SHORT = '(max-height: 860px)';
export function useShort(): boolean {
  const [on, setOn] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(SHORT).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia(SHORT);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}
