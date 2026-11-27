'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, subscribeRunEvents } from './api';
import { isActive } from './meta';
import type { Health, Run, RunEvent } from './types';

type Tone = 'ok' | 'bad' | 'info' | 'warn';
export interface Toast {
  id: number;
  tone: Tone;
  title: string;
  detail?: string;
}

interface AppCtx {
  health: Health | null;
  backend: 'unknown' | 'up' | 'down';
  runId: string | null;
  run: Run | null;
  runLoading: boolean;
  events: RunEvent[];
  stream: 'idle' | 'live' | 'reconnecting' | 'polling';
  selectRun: (id: string | null) => void;
  /** adopt a Run returned by an action call immediately */
  adoptRun: (run: Run) => void;
  refreshRun: () => Promise<Run | null>;
  refreshHealth: () => Promise<void>;
  guide: boolean;
  setGuide: (on: boolean) => void;
  toasts: Toast[];
  toast: (tone: Tone, title: string, detail?: string) => void;
  dismissToast: (id: number) => void;
  /** report an error from an API call as a toast */
  fail: (e: unknown, fallback?: string) => void;
}

const Ctx = createContext<AppCtx | null>(null);
const RUN_KEY = 'ds.currentRunId';
const GUIDE_KEY = 'ds.guide';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [health, setHealth] = useState<Health | null>(null);
  const [backend, setBackend] = useState<'unknown' | 'up' | 'down'>('unknown');
  const [runId, setRunId] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [runLoading, setRunLoading] = useState(true);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [stream, setStream] = useState<AppCtx['stream']>('idle');
  const [guide, setGuideState] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(1);
  const runIdRef = useRef<string | null>(null);
  runIdRef.current = runId;

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (tone: Tone, title: string, detail?: string) => {
      const id = toastSeq.current++;
      setToasts((t) => [...t.slice(-3), { id, tone, title, detail }]);
      window.setTimeout(() => dismissToast(id), tone === 'bad' ? 9000 : 5000);
    },
    [dismissToast],
  );
  const fail = useCallback(
    (e: unknown, fallback = 'Something went wrong') => {
      if (e instanceof ApiError) {
        const title = e.code.replace(/_/g, ' ').toLowerCase();
        toast('bad', title.charAt(0).toUpperCase() + title.slice(1), e.message);
      }
      else toast('bad', fallback, e instanceof Error ? e.message : undefined);
    },
    [toast],
  );

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.health();
      setHealth(h);
      setBackend('up');
    } catch {
      setBackend('down');
    }
  }, []);

  const refreshRun = useCallback(async (): Promise<Run | null> => {
    const id = runIdRef.current;
    if (!id) return null;
    try {
      const r = await api.run(id);
      if (runIdRef.current === id) setRun(r);
      return r;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404 && runIdRef.current === id) {
        // the run no longer exists (e.g. after a demo reset)
        try {
          window.localStorage.removeItem(RUN_KEY);
        } catch {
          /* storage unavailable */
        }
        setRunId(null);
        setRun(null);
      }
      return null;
    }
  }, []);

  const selectRun = useCallback((id: string | null) => {
    try {
      if (id) window.localStorage.setItem(RUN_KEY, id);
      else window.localStorage.removeItem(RUN_KEY);
    } catch {
      /* storage unavailable */
    }
    setRun((prev) => (prev && prev.id === id ? prev : null));
    setEvents([]);
    setRunId(id);
  }, []);

  const adoptRun = useCallback(
    (r: Run) => {
      if (runIdRef.current !== r.id) selectRun(r.id);
      setRun(r);
    },
    [selectRun],
  );

  const setGuide = useCallback((on: boolean) => {
    setGuideState(on);
    try {
      window.localStorage.setItem(GUIDE_KEY, on ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, []);

  // boot: health, guide preference and the run to show (stored id → latest run)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refreshHealth();
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem(RUN_KEY);
        setGuideState(window.localStorage.getItem(GUIDE_KEY) === '1');
      } catch {
        /* storage unavailable */
      }
      let chosen: Run | null = null;
      if (stored) {
        try {
          chosen = await api.run(stored);
        } catch {
          chosen = null;
        }
      }
      if (!chosen) {
        try {
          chosen = (await api.runs(1))[0] ?? null;
        } catch {
          chosen = null;
        }
      }
      if (cancelled) return;
      if (chosen) {
        setRun(chosen);
        setRunId(chosen.id);
      }
      setRunLoading(false);
    })();
    const t = window.setInterval(refreshHealth, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [refreshHealth]);

  // live events for the selected run
  useEffect(() => {
    if (!runId) {
      setStream('idle');
      return;
    }
    let stop: (() => void) | null = null;
    let cancelled = false;
    let pending: number | null = null;
    const scheduleRefresh = () => {
      if (pending !== null) return;
      pending = window.setTimeout(() => {
        pending = null;
        void refreshRun();
      }, 220);
    };
    (async () => {
      let history: RunEvent[] = [];
      try {
        history = await api.eventsList(runId, 0, 500);
      } catch {
        history = [];
      }
      if (cancelled) return;
      setEvents(history);
      const last = history.length ? history[history.length - 1].seq : 0;
      void refreshRun();
      stop = subscribeRunEvents(
        runId,
        last,
        (e) => {
          setEvents((prev) => (prev.length > 600 ? [...prev.slice(-500), e] : [...prev, e]));
          scheduleRefresh();
        },
        setStream,
      );
    })();
    return () => {
      cancelled = true;
      stop?.();
      if (pending !== null) window.clearTimeout(pending);
    };
  }, [runId, refreshRun]);

  // safety net: while a job is running keep the snapshot fresh even if the stream stalls
  const active = isActive(run?.state);
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => void refreshRun(), 1500);
    return () => window.clearInterval(t);
  }, [active, refreshRun]);

  const value = useMemo<AppCtx>(
    () => ({
      health,
      backend,
      runId,
      run,
      runLoading,
      events,
      stream,
      selectRun,
      adoptRun,
      refreshRun,
      refreshHealth,
      guide,
      setGuide,
      toasts,
      toast,
      dismissToast,
      fail,
    }),
    [
      health,
      backend,
      runId,
      run,
      runLoading,
      events,
      stream,
      selectRun,
      adoptRun,
      refreshRun,
      refreshHealth,
      guide,
      setGuide,
      toasts,
      toast,
      dismissToast,
      fail,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <AppProvider>');
  return v;
}

/** Fetch helper: reloads when `deps` change; keeps the previous data while refetching. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], enabled = true) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(enabled);
  const seq = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = await fnRef.current();
      if (mine === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (mine === seq.current) setError(e as Error);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reload, ...deps]);

  return { data, error, loading, reload, setData };
}
