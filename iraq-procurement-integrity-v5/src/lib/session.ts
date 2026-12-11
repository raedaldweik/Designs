/**
 * What the officer has done in this sitting. It is held in memory for the session and read by every
 * screen, so a decision taken on one page is the same decision on all the others.
 */
import { createContext, useContext } from 'react';
import { L } from './i18n';

/** The officer signed in to the demonstration. */
export const OFFICER = { name: L('R. A.', 'ر. ع.'), role: L('Duty officer', 'الموظف المناوب'), initials: L('RA', 'ر ع') };

export type Verdict = 'approved' | 'returned';
/** One officer decision on a proposed action. */
export type Ruling = { verdict: Verdict; /** the option chosen, where several were offered */ option?: string; optionName?: string; note: string; at: number };
/** A payment request held before release. */
export type Hold = { reason: string; note: string; at: number };

export type Session = {
  rulings: Partial<Record<string, Ruling>>;
  holds: Partial<Record<string, Hold>>;
  /** tenders for which the officer asked for a case to be opened */
  requested: string[];
  rule: (id: string, r: Ruling) => void;
  unrule: (id: string) => void;
  hold: (requestId: string, h: Hold) => void;
  release: (requestId: string) => void;
  request: (tenderId: string) => void;
};

const idle = () => undefined;
export const SessionContext = createContext<Session>({ rulings: {}, holds: {}, requested: [], rule: idle, unrule: idle, hold: idle, release: idle, request: idle });
export const useSession = () => useContext(SessionContext);
