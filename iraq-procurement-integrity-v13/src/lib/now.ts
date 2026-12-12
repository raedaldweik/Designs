/**
 * The demonstration runs at one fixed moment, so the clock, the countdowns and every date on screen
 * agree whenever it is opened. Seconds still tick from that moment.
 */
const OPENED = Date.now();
/** Wednesday 9 December 2026, 10:48 in Baghdad (UTC+3). */
export const DEMO_START = Date.UTC(2026, 11, 9, 7, 48, 0);
export const demoNow = () => DEMO_START + (Date.now() - OPENED);
/** A moment in Baghdad time on the demonstration calendar. */
export const baghdad = (month: number, day: number, hour = 0, minute = 0) => Date.UTC(2026, month - 1, day, hour - 3, minute, 0);
