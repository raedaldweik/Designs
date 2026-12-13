/**
 * The backend. Every page asks it for its rows; the figures each page opens with arrive once, before the app is
 * drawn (BOOT), and overlay the ones bundled with the build. Opened without a backend, as the single-file build is,
 * BOOT stays null and the pages show the bundled sample.
 */
import { AR } from './i18n';

export const LANG: 'en' | 'ar' = AR ? 'ar' : 'en';
const BASE = `${(import.meta.env.VITE_API as string | undefined) ?? ''}/api`;

type N = { n: number; value: number };
export type Boot = {
  clock: string;
  totals: { tenders: number; flagged: number; value: number; flaggedValue: number; avgBidders: number; singleBid: number; protectedValue: number };
  ministries: { id: string; tenders: number; flagged: number; value: number; flaggedValue: number; avgBidders: number; singleBid: number }[];
  stageSplit: Record<'open' | 'award' | 'signed', N>;
  stageSplitHigh: Record<'open' | 'award' | 'signed', N>;
  indicators: Record<string, number>;
  reasons: Record<string, string>;
  governorates: { id: string; value: number; flagged: number; flaggedValue: number }[];
  projects: { active: number; delayed: number; stalled: number; onTrack: number; paidAhead: number; paidAheadValue: number; imaged: number; due2027: number; late2027: number };
  budget: { id: string; allocated: number; committed: number; paid: number; projects: number; delayed: number; stalled: number; paidAhead: number }[];
  savings: { total: number; prices: number; payments: number; duplicates: number };
  documents: { count: number; pages: number };
  suppliers: { companies: number; groups: number };
  /** live: a language model answers; prepared: suggested questions keep their prepared answers all the same */
  assistant: { live: boolean; label: string; prepared: boolean };
};

/** set once, before any page or data file is loaded */
export let BOOT: Boot | null = null;
export const online = () => BOOT !== null;
/** whether a language model answers on this deployment; without one the assistant uses the analysis built into the page */
export const liveAssistant = () => !!BOOT?.assistant.live;

export async function loadBoot(): Promise<void> {
  if (location.protocol === 'file:') return;
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), 5000);
  try {
    const r = await fetch(`${BASE}/bootstrap?lang=${LANG}`, { signal: stop.signal });
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) BOOT = (await r.json()) as Boot;
  } catch {
    // no backend: the bundled sample
  } finally {
    window.clearTimeout(timer);
  }
}

type Params = Record<string, string | number | boolean | null | undefined>;
const query = (p?: Params) => {
  const u = new URLSearchParams({ lang: LANG });
  for (const [k, v] of Object.entries(p ?? {})) if (v !== null && v !== undefined && v !== '') u.set(k, String(v));
  return u.toString();
};

export async function get<T>(path: string, params?: Params, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`${BASE}${path}?${query(params)}`, { signal });
  if (!r.ok) throw new Error(`${r.status}`);
  return (await r.json()) as T;
}
export async function send<T>(method: 'POST' | 'DELETE', path: string, body?: unknown, params?: Params): Promise<T> {
  const r = await fetch(`${BASE}${path}${params ? `?${query(params)}` : ''}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status}`);
  return (await r.json()) as T;
}

/** POSTs and reads the reply line by line as it arrives: one JSON object per line */
export async function stream(path: string, body: unknown, onEvent: (ev: Record<string, unknown>) => void, signal?: AbortSignal): Promise<void> {
  const r = await fetch(`${BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  if (!r.ok || !r.body) throw new Error(`${r.status}`);
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let at: number;
    while ((at = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, at).trim();
      buf = buf.slice(at + 1);
      if (line) onEvent(JSON.parse(line));
    }
    if (done) break;
  }
  if (buf.trim()) onEvent(JSON.parse(buf));
}
