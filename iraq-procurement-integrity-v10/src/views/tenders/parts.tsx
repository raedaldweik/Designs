import type { ReactNode } from 'react';
import { tr } from '../../lib/i18n';

/** The evidence sections of the T-1162 file, in the order of the procurement. */
export const SECS = ['process', 'bids', 'doc', 'parties'] as const;
export type Sec = (typeof SECS)[number];
export const SEC_LABEL: Record<Sec, string> = { process: tr('Procurement timeline'), bids: tr('Bids and prices'), doc: tr('Document analysis'), parties: tr('Bidder relationships') };
export const SEC_SHORT: Record<Sec, string> = { process: tr('Timeline'), bids: tr('Prices'), doc: tr('Document'), parties: tr('Bidders') };

/** A numbered section title. */
export const Ev = ({ id, children }: { id: Sec; children: ReactNode }) => (
  <>
    <span className="ev-n num">{SECS.indexOf(id) + 1}</span>
    {children}
  </>
);
