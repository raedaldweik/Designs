/**
 * The Tenders page's rows. With a backend the list is the database's: every flagged tender, filtered, sorted and
 * paged by the server, with the price what-if worked out over everything that matches. Without one, the bundled
 * sample is filtered here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ministryById } from '../../data/ministries';
import { ROWS, type Row } from '../../data/tenderList';
import type { StageGroup } from '../../data/tenders';
import { get, online, send } from '../../lib/api';
import type { Detail } from './detail';

export type Period = 'all' | '2026' | 'q4' | '30d';
export type Risk = 'all' | 'high' | 'mid' | 'low';
export type Size = 'all' | 'big' | 'mid' | 'small';
export type SortKey = 'score' | 'value' | 'price' | 'bids' | 'published';
export type Filters = { q: string; period: Period; ministry: string; reason: string; risk: Risk; status: 'all' | StageGroup; size: Size };
export type Sort = { key: SortKey; dir: 1 | -1 };
export type Cap = { n: number; now: number; capped: number; saved: number };
type Page = { total: number; value: number; offset: number; rows: Row[]; whatif: Record<string, Cap> };
export type List = { rows: Row[]; total: number; value: number; cap: (allow: number) => Cap; loading: boolean; more: (() => void) | null };

const PAGE = 60;
const inPeriod = (r: Row, p: Period) => p === 'all' || (p === '2026' ? r.published >= '2026-01-01' : p === 'q4' ? r.published >= '2026-10-01' : r.published >= '2026-11-09');
const inRisk = (r: Row, k: Risk) => k === 'all' || (k === 'high' ? r.score >= 80 : k === 'mid' ? r.score >= 60 && r.score < 80 : r.score < 60);
const inSize = (r: Row, k: Size) => k === 'all' || (k === 'big' ? r.value >= 50 : k === 'mid' ? r.value >= 10 && r.value < 50 : r.value < 10);

function localList(f: Filters, sort: Sort): List {
  const needle = f.q.trim().toLowerCase();
  const list = ROWS.filter(
    (r) =>
      inPeriod(r, f.period) &&
      (f.ministry === 'all' || r.ministry === f.ministry) &&
      (f.reason === 'all' || r.flags.includes(f.reason)) &&
      inRisk(r, f.risk) &&
      (f.status === 'all' || r.group === f.status) &&
      inSize(r, f.size) &&
      (!needle || `${r.title} ${r.id} ${r.place} ${ministryById(r.ministry)?.name ?? ''}`.toLowerCase().includes(needle)),
  );
  const v = (r: Row) => (sort.key === 'published' ? Date.parse(r.published) : r[sort.key]);
  const rows = [...list].sort((a, b) => (v(a) - v(b)) * sort.dir || b.score - a.score);
  const pick = rows.filter((t) => t.group !== 'signed' && t.price > 100);
  const now = pick.reduce((s, t) => s + t.value, 0);
  const cap = (allow: number): Cap => {
    const capped = pick.reduce((s, t) => s + Math.min(t.value, ((t.value * 100) / t.price) * (1 + allow / 100)), 0);
    return { n: pick.length, now, capped, saved: now - capped };
  };
  return { rows, total: rows.length, value: rows.reduce((s, r) => s + r.value, 0), cap, loading: false, more: null };
}

const NONE: Cap = { n: 0, now: 0, capped: 0, saved: 0 };

export function useTenderList(f: Filters, sort: Sort): List {
  const live = online();
  const local = useMemo(() => (live ? null : localList(f, sort)), [live, f, sort]);
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(live);
  const asked = useRef(0);
  const params = useMemo(() => ({ ...f, sort: sort.key, dir: sort.dir === 1 ? 'asc' : 'desc' }), [f, sort]);

  useEffect(() => {
    if (!live) return;
    const stop = new AbortController();
    const id = ++asked.current;
    setLoading(true);
    // typing waits a moment; a filter or a sort asks at once
    const timer = window.setTimeout(() => {
      get<Page>('/tenders', { ...params, limit: PAGE }, stop.signal)
        .then((p) => {
          if (id === asked.current) setPage(p);
        })
        .catch(() => {})
        .finally(() => {
          if (id === asked.current) setLoading(false);
        });
    }, 140);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [live, params]);

  const more = useCallback(() => {
    if (!page || loading || page.rows.length >= page.total) return;
    const id = asked.current;
    setLoading(true);
    get<Page>('/tenders', { ...params, limit: PAGE, offset: page.rows.length })
      .then((p) => {
        if (id === asked.current) setPage({ ...page, rows: [...page.rows, ...p.rows] });
      })
      .catch(() => {})
      .finally(() => {
        if (id === asked.current) setLoading(false);
      });
  }, [page, loading, params]);

  if (local) return local;
  if (!page) return { rows: [], total: 0, value: 0, cap: () => NONE, loading: true, more: null };
  return { rows: page.rows, total: page.total, value: page.value, cap: (allow) => page.whatif[String(allow)] ?? NONE, loading, more: page.rows.length < page.total ? more : null };
}

/* ───────────────────────── one tender, as the database holds it ───────────────────────── */

export type Bidder = { id: string; name: string; city: string; registered: string; amount: number; rank: number; status: 'bid' | 'lowest' | 'recommended' | 'won' | 'withdrawn'; late: boolean; group: string | null };
export type Recorded = { id: number; at: string; kind: string; target: string; note: string; officer: string; status: 'recorded' | 'withdrawn' };
export type Live = { row: Row; detail: Detail & { drivers: { id: string; note: string; points: number }[] }; bidders: Bidder[]; checksNow: string[]; actions: Recorded[] };

/** `undefined` while it is being fetched, `null` where there is no backend or no such tender */
export function useTender(id: string | null): { live: Live | null | undefined; record: (kind: string, note: string, officer: string) => Promise<void>; withdraw: (actionId: number, officer: string) => Promise<void> } {
  const [got, setGot] = useState<{ id: string; live: Live | null } | null>(null);
  useEffect(() => {
    if (!id || !online()) return;
    const stop = new AbortController();
    get<Live>(`/tenders/${encodeURIComponent(id)}`, undefined, stop.signal)
      .then((live) => setGot({ id, live }))
      .catch((e) => {
        if (!stop.signal.aborted) setGot({ id, live: null });
        void e;
      });
    return () => stop.abort();
  }, [id]);
  const live = !id || !online() ? null : got?.id === id ? got.live : undefined;
  const refresh = async () => {
    if (!id) return;
    const { actions } = await get<{ actions: Recorded[] }>('/actions', { target: id });
    setGot((g) => (g?.id === id && g.live ? { id, live: { ...g.live, actions } } : g));
  };
  return {
    live,
    record: async (kind, note, officer) => {
      await send('POST', '/actions', { kind, target: id, note, officer });
      await refresh();
    },
    withdraw: async (actionId, officer) => {
      await send('DELETE', `/actions/${actionId}`, undefined, { officer });
      await refresh();
    },
  };
}
