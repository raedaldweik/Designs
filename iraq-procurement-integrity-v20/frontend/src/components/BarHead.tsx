import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Where the top bar keeps room for the open page's question (beside the mark) and its one line of context (under it). */
export const BarSlots = createContext<{ title: HTMLElement | null; sub: HTMLElement | null }>({ title: null, sub: null });

/** A page's question and context, drawn in the top bar rather than in the page.
 *  `plain` is for a page that keeps its own heading: the bar then shows the same words without a second <h1>. */
export function BarHead({ title, sub, plain }: { title: ReactNode; sub?: ReactNode; plain?: boolean }) {
  const s = useContext(BarSlots);
  return (
    <>
      {s.title &&
        createPortal(
          <>
            {plain ? <p className="b17-h">{title}</p> : <h1>{title}</h1>}
            <span className="h14-rule" aria-hidden="true" />
          </>,
          s.title,
        )}
      {s.sub && sub && createPortal(<p className="h14-sub">{sub}</p>, s.sub)}
    </>
  );
}
