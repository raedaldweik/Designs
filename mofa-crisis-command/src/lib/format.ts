/** Number & time formatting helpers shared by every view. */

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

/** 1,284 · 12.9K · 4.2M · 1.3B */
export function fmtCompact(n: number, digits = 1): string {
  const a = Math.abs(n);
  if (a >= 1e9) return trim(n / 1e9, digits) + 'B';
  if (a >= 1e6) return trim(n / 1e6, digits) + 'M';
  if (a >= 1e4) return trim(n / 1e3, digits) + 'K';
  return fmtInt(n);
}
const trim = (v: number, d: number) => String(parseFloat(v.toFixed(d)));

/** Money is stored in US$ millions throughout the data layer. */
export function fmtUsdM(m: number, digits = 1): string {
  if (Math.abs(m) >= 1000) return '$' + trim(m / 1000, 2) + 'B';
  if (Math.abs(m) >= 100) return '$' + Math.round(m) + 'M';
  return '$' + trim(m, digits) + 'M';
}

export const fmtPct = (v: number, digits = 0) => (v * 100).toFixed(digits) + '%';

/** "12 min ago" · "3 hr ago" · "2 d ago" */
export function ago(mins: number): string {
  if (mins < 1) return 'just now';
  if (mins < 60) return `${Math.round(mins)} min ago`;
  if (mins < 60 * 36) return `${Math.round(mins / 60)} hr ago`;
  return `${Math.round(mins / 1440)} d ago`;
}

/** Elapsed since an event as T+HH:MM:SS */
export function tPlus(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (x: number) => String(x).padStart(2, '0');
  return `T+${p(h)}:${p(m)}:${p(ss)}`;
}

/** Short T+ label from minutes: T+00:04, T+02:40 */
export function tPlusMin(mins: number): string {
  const m = Math.floor(mins);
  const s = Math.round((mins - m) * 60);
  const p = (x: number) => String(x).padStart(2, '0');
  return m >= 60 ? `T+${Math.floor(m / 60)}h${p(m % 60)}` : `T+${p(m)}:${p(s)}`;
}

const DOHA_TZ = 'Asia/Qatar';
export function dohaTime(d: Date) {
  return {
    time: new Intl.DateTimeFormat('en-GB', { timeZone: DOHA_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d),
    date: new Intl.DateTimeFormat('en-GB', { timeZone: DOHA_TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(d),
  };
}
export function dohaClock(minsAgo: number, now = Date.now()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: DOHA_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(
    new Date(now - minsAgo * 60_000),
  );
}
