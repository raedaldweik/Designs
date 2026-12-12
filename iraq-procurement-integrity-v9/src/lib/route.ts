/**
 * The address. #section/record/view?filters carries what is open, so Back returns to it and a link can be
 * shared. Every page reads the route and moves through useNav(), so no page needs its own callbacks.
 */
import { createContext, useContext } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';

export type Tab = 'home' | 'overview' | 'spending' | 'projects' | 'tender' | 'networks' | 'documents' | 'ask' | 'agents' | 'data' | 'architecture';
export type Section = Exclude<Tab, 'home'>;
export type Query = Record<string, string>;
export type Route = { tab: Tab; id: string | null; sub: string | null; q: Query };

/** the views of the pages that have several; the first is the default and does not appear in the address */
export const SPENDING_VIEWS = ['budget', 'forecast', 'whatif'] as const;
export type SpendingView = (typeof SPENDING_VIEWS)[number];
export const DATA_VIEWS = ['lineage', 'tables', 'matching', 'governance'] as const;
export type DataView = (typeof DATA_VIEWS)[number];
/** the evidence tabs of a tender file */
export const FILE_TABS = ['process', 'bids', 'doc', 'parties'];

/**
 * go: opens a page and adds a step to the history.
 * stay: changes what the current page shows (a view, a filter) without adding a step.
 * Both take (section, record or view, sub-view, filters).
 */
export type Go = (t: Tab, id?: string | null, sub?: string | null, q?: Query) => void;
export type Nav = { route: Route; go: Go; stay: Go; tourOn: boolean; startTour: (step?: number) => void };

const idle = () => {};
export const NavContext = createContext<Nav>({ route: { tab: 'home', id: null, sub: null, q: {} }, go: idle, stay: idle, tourOn: false, startTour: idle });
export const useNav = () => useContext(NavContext);

export const toHash = (t: Tab, id?: string | null, sub?: string | null, q?: Query) => {
  const qs = q && Object.keys(q).length ? `?${new URLSearchParams(q).toString()}` : '';
  return `#${t}${id ? `/${id}` : ''}${id && sub ? `/${sub}` : ''}${qs}`;
};

/** A link opens in place on a plain click; with a modifier key it keeps the browser's own behaviour (new tab, new window). */
export function follow(e: ReactMouseEvent, go: () => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  go();
}
