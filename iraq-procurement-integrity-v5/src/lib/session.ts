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

/**
 * The record of officer decisions on a case. Entries are only ever added: withdrawing a decision adds an
 * entry of its own with the reason, and the decision it withdraws stays in the record.
 */
export type LogEntry = {
  /** the proposed action the entry is about */
  rid: string;
  act: Verdict | 'withdrawn';
  /** for a withdrawal: what was withdrawn */
  of?: Verdict;
  option?: string;
  optionName?: string;
  /** the officer's note, or the reason for a withdrawal */
  note: string;
  at: number;
};
/** The same for payment requests: each hold and each release, in order. */
export type PayEntry = { id: string; act: 'held' | 'released'; reason: string; note: string; at: number };

export type Session = {
  /** the decision in force on each proposed action, if any */
  rulings: Partial<Record<string, Ruling>>;
  /** every decision and withdrawal, oldest first */
  log: LogEntry[];
  holds: Partial<Record<string, Hold>>;
  payLog: PayEntry[];
  /** tenders for which the officer asked for a case to be opened */
  requested: string[];
  rule: (id: string, r: Ruling) => void;
  /** Withdraws the decision in force. The reason is recorded with the withdrawal. */
  unrule: (id: string, reason: string) => void;
  hold: (requestId: string, h: Hold) => void;
  release: (requestId: string) => void;
  request: (tenderId: string) => void;
};

const idle = () => undefined;
export const SessionContext = createContext<Session>({ rulings: {}, log: [], holds: {}, payLog: [], requested: [], rule: idle, unrule: idle, hold: idle, release: idle, request: idle });
export const useSession = () => useContext(SessionContext);
