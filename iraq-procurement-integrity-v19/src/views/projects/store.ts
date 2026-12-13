/**
 * What has been asked for on the Projects page in this sitting: site visits and newer imagery, by project. It is
 * held in memory for the session, so a request made on one project is still shown after moving to another page.
 */
import { useSyncExternalStore } from 'react';

export type Requests = {
  /** when a site visit was requested, by project id */
  visit: Record<string, number>;
  /** when newer imagery was requested, by project id */
  imagery: Record<string, number>;
};

let state: Requests = { visit: {}, imagery: {} };
const subs = new Set<() => void>();

export const requests = {
  get: () => state,
  ask(kind: keyof Requests, id: string, at: number) {
    state = { ...state, [kind]: { ...state[kind], [id]: at } };
    subs.forEach((f) => f());
  },
};

export const useRequests = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
