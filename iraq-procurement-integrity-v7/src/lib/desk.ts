/**
 * What the person signed in has done in this sitting, held in memory and read by every screen: the morning
 * briefing they approved, and the briefing items they set aside.
 */
import { useSyncExternalStore } from 'react';

export type Desk = {
  /** when the morning briefing was approved for sending, or null while it waits */
  briefApprovedAt: number | null;
  /** briefing items taken out before approval */
  briefDropped: string[];
};

let state: Desk = { briefApprovedAt: null, briefDropped: [] };
const subs = new Set<() => void>();

export const desk = {
  get: () => state,
  set(patch: Partial<Desk>) {
    state = { ...state, ...patch };
    subs.forEach((f) => f());
  },
};

export const useDesk = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
