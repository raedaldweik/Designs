/** The state of the simulated run at a moment, the player that moves through it, and the decision on the assessment. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AGENTS, FINDINGS, HAND_TO_WRITER, SPANS, SPECIALISTS, STEPS, T_END, toolsOf, type AgentId, type Span, type TraceSpan } from '../../data/agentrun';
import { tr } from '../../lib/i18n';

/** idle: not started · run: working · wait: paused for another agent · done */
export type St = 'idle' | 'run' | 'wait' | 'done';
export const stOf = (t: number, [a, b]: Span): St => (t < a ? 'idle' : t < b ? 'run' : 'done');
export const spanSt = (t: number, s: TraceSpan): St => {
  const st = stOf(t, s.span);
  return st === 'run' && s.kind === 'wait' ? 'wait' : st;
};

export function agentSt(t: number, id: AgentId): St {
  const a = AGENTS[id];
  if (t < a.span[0]) return 'idle';
  if (t >= a.span[1]) return 'done';
  if (a.wait && t >= a.wait.span[0] && t < a.wait.span[1]) return 'wait';
  // the coordinator waits while its agents work, and while the writer drafts
  if (id === 'coord' && t >= 2 && !activeSpan(t, 'coord')) return 'wait';
  return 'run';
}

/** the span an agent is in at a moment: its running tool or model call, or its wait */
export const activeSpan = (t: number, id: AgentId) =>
  SPANS.find((s) => s.agent === id && s.kind !== 'agent' && t >= s.span[0] && t < s.span[1]);

/** what an agent's card says: its role before it starts, what it is doing, or what it returned */
export function agentLine(t: number, id: AgentId): string {
  const a = AGENTS[id];
  const st = agentSt(t, id);
  if (st === 'idle') return a.role;
  if (st === 'done') return a.short;
  const now = activeSpan(t, id);
  if (now?.doing) return now.doing;
  if (id === 'coord') {
    if (t >= AGENTS.writer.span[0]) return tr('Waiting for the briefing writer');
    const back = SPECIALISTS.filter((x) => t >= AGENTS[x].span[1]).length;
    return tr('Waiting for 4 agents · {n} back', { n: back });
  }
  return a.role;
}

/** a tool on an agent's card: running while any call runs; done once every call has returned */
export function toolSt(t: number, spans: TraceSpan[]): { st: St; done: number } {
  const done = spans.filter((s) => t >= s.span[1]).length;
  if (spans.some((s) => stOf(t, s.span) === 'run')) return { st: 'run', done };
  return { st: done === spans.length ? 'done' : done > 0 ? 'run' : 'idle', done };
}
export { toolsOf };

/** the findings drafted by a moment, and whether the draft is complete */
export const draftedAt = (t: number) => FINDINGS.filter((f) => t >= f.at).length;
export const handToWriterSt = (t: number) => stOf(t, HAND_TO_WRITER);

/** the spans that have started by a moment */
export const startedAt = (t: number) => SPANS.filter((s) => t >= s.span[0]);

/** the step the run is at */
export const stepAt = (t: number) => [...STEPS].reverse().find((s) => t >= s.t - 1e-6) ?? STEPS[0];

/** 01:18 */
export const clock = (t: number) => {
  const s = Math.floor(t + 1e-6);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
/** 7.8 s · 7.8 ث */
export const secs = (v: number, ar: boolean) => `${v.toFixed(1)} ${ar ? 'ث' : 's'}`;

/** simulated seconds per real second: the 78 s run plays in 30 s */
const RATE = T_END / 30;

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

/* ───────── the decision on the assessment, kept for the sitting ───────── */

/** state and at are read by the inbox in App; option is the course the reviewer chose */
export type Decision = { state: 'pending' | 'approved' | 'returned'; at: number | null; option: string | null };
let decision: Decision = { state: 'pending', at: null, option: null };
const subs = new Set<() => void>();
export const verdict = {
  get: () => decision,
  set(patch: Partial<Decision>) {
    decision = { ...decision, ...patch };
    subs.forEach((f) => f());
  },
  reset() {
    this.set({ state: 'pending', at: null, option: null });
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
