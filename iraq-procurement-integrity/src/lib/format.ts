/** Number, money and time formatting shared by every view. */

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
const trim = (v: number, d: number) => String(parseFloat(v.toFixed(d)));

/** 1,284 · 12.9K · 4.2M */
export function fmtCompact(n: number, digits = 1): string {
  const a = Math.abs(n);
  if (a >= 1e9) return trim(n / 1e9, digits) + 'B';
  if (a >= 1e6) return trim(n / 1e6, digits) + 'M';
  if (a >= 1e4) return trim(n / 1e3, digits) + 'K';
  return fmtInt(n);
}

/** Money is stored in IQD billions throughout the data layer. */
export const IQD_PER_USD = 1300; // indicative official rate

/** { v: '48.6', unit: 'tn' } — so the unit can be set smaller than the numeral */
export function iqdParts(bn: number): { v: string; unit: string } {
  const a = Math.abs(bn);
  if (a >= 1000) return { v: trim(bn / 1000, a >= 10000 ? 1 : 2), unit: 'tn' };
  return { v: trim(bn, 1), unit: 'bn' };
}
/** IQD 186.4 bn · IQD 3.92 tn */
export function iqd(bn: number): string {
  const p = iqdParts(bn);
  return `IQD ${p.v} ${p.unit}`;
}
/** US$143M · US$37.4B (from IQD billions) */
export function usd(bn: number): string {
  const m = (bn * 1e9) / IQD_PER_USD / 1e6;
  if (m >= 1000) return 'US$' + trim(m / 1000, 1) + 'B';
  return 'US$' + Math.round(m) + 'M';
}

export const fmtPct = (v: number, digits = 0) => (v * 100).toFixed(digits) + '%';

/** "12 min ago" · "3 hr ago" · "2 d ago" */
export function ago(mins: number): string {
  if (mins < 1) return 'just now';
  if (mins < 60) return `${Math.round(mins)} min ago`;
  if (mins < 60 * 36) return `${Math.round(mins / 60)} hr ago`;
  return `${Math.round(mins / 1440)} d ago`;
}

/** Time left as 3d 04:12:09 */
export function countdown(totalSeconds: number): { d: number; clock: string } {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const p = (x: number) => String(x).padStart(2, '0');
  return { d, clock: `${p(h)}:${p(m)}:${p(s % 60)}` };
}

const TZ = 'Asia/Baghdad';
export function baghdadTime(d: Date) {
  return {
    time: new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d),
    date: new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(d),
    long: new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(d),
  };
}

export type Severity = 'critical' | 'high' | 'medium' | 'low';
/** Score bands used everywhere a 0–100 risk score is shown. */
export function sevOf(score: number): Severity {
  return score >= 85 ? 'critical' : score >= 70 ? 'high' : score >= 50 ? 'medium' : 'low';
}
export const SEV_LABEL: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
