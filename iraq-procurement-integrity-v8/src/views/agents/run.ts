/** The state of the simulated run at a moment, the player that moves through it, and the briefing decision. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BRIEF, COORD, RECON, REQUEST, STEPS, T_END, type Agent, type Span, type Tool } from '../../data/agentrun';

/** idle: not started · run: working · wait: paused for another agent · done */
export type St = 'idle' | 'run' | 'wait' | 'done';
export const stOf = (t: number, [a, b]: Span): St => (t < a ? 'idle' : t < b ? 'run' : 'done');
export const toolSt = (t: number, x: Tool): St => stOf(t, x.span);
export function agentSt(t: number, a: Agent): St {
  if (t < a.span[0]) return 'idle';
  if (t >= a.span[1]) return 'done';
  if (a.wait && t >= a.wait.span[0] && t < a.wait.span[1]) return 'wait';
  return 'run';
}
export function coordSt(t: number): St {
  if (t >= T_END) return 'done';
  if (t >= COORD.acts[2].span[0] && t < COORD.acts[2].span[1]) return 'wait';
  return 'run';
}
export const requestSt = (t: number) => stOf(t, REQUEST.span);
export const reconSt = (t: number) => stOf(t, RECON);
export const briefSt = (t: number) => stOf(t, BRIEF);
export const coordAct = (t: number) => (t >= T_END ? COORD.done : (COORD.acts.find((a) => t >= a.span[0] && t < a.span[1]) ?? COORD.acts[0]).label);
/** the step the run is at */
export const stepAt = (t: number) => [...STEPS].reverse().find((s) => t >= s.t - 1e-6) ?? STEPS[0];

/** 00:31 */
export const clock = (t: number) => {
  const s = Math.floor(t + 1e-6);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** simulated seconds per real second: the 47 s run plays in about 31 s */
const RATE = 1.5;

/** The visitor's motion setting, followed live. */
export function useReducedMotion() {
  const q = '(prefers-reduced-motion: reduce)';
  const [r, setR] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}

/** Plays the run: a position in simulated seconds, moved by animation frames while playing. */
export function usePlayer(autoplay: boolean) {
  const [t, setT] = useState(autoplay ? 0 : T_END);
  const [playing, setPlaying] = useState(autoplay);
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let acc = tRef.current >= T_END ? 0 : tRef.current;
    const tick = (now: number) => {
      acc = Math.min(T_END, acc + ((now - last) / 1000) * RATE);
      last = now;
      // a tenth of a simulated second is fine enough for the clock and the states; the edges animate on their own
      const q = acc >= T_END ? T_END : Math.floor(acc * 10) / 10;
      if (q !== tRef.current) setT(q);
      if (acc >= T_END) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const play = useCallback(() => {
    if (tRef.current >= T_END) setT(0);
    setPlaying(true);
  }, []);
  const pause = useCallback(() => setPlaying(false), []);
  const replay = useCallback(() => {
    setT(0);
    tRef.current = 0;
    setPlaying(true);
  }, []);
  const seek = useCallback((v: number) => {
    setPlaying(false);
    setT(Math.max(0, Math.min(T_END, v)));
  }, []);
  const finish = useCallback(() => {
    setPlaying(false);
    setT(T_END);
  }, []);
  const stepFwd = useCallback(() => {
    setPlaying(false);
    setT((x) => STEPS.find((s) => s.t > x + 0.05)?.t ?? T_END);
  }, []);
  const stepBack = useCallback(() => {
    setPlaying(false);
    setT((x) => [...STEPS].reverse().find((s) => s.t < x - 0.05)?.t ?? 0);
  }, []);
  return { t, playing, play, pause, replay, seek, finish, stepFwd, stepBack };
}
export type Player = ReturnType<typeof usePlayer>;

/* ───────── the decision on the briefing, kept for the sitting ───────── */

export type Decision = { state: 'pending' | 'approved' | 'returned'; at: number | null; editedAt: number | null };
let decision: Decision = { state: 'pending', at: null, editedAt: null };
const subs = new Set<() => void>();
export const verdict = {
  get: () => decision,
  set(patch: Partial<Decision>) {
    decision = { ...decision, ...patch };
    subs.forEach((f) => f());
  },
  reset() {
    this.set({ state: 'pending', at: null, editedAt: null });
  },
};
export const useVerdict = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => decision,
  );
