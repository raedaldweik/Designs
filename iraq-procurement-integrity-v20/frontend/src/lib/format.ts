/** Number, money and time formatting shared by every view. Digits stay Western in both languages. */
import { AR } from './i18n';

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
const trim = (v: number, d: number) => String(parseFloat(v.toFixed(d)));

/** 1,284 · 12.9K · 4.2M */
export function fmtCompact(n: number, digits = 1): string {
  const a = Math.abs(n);
  if (a >= 1e9) return trim(n / 1e9, digits) + (AR ? ' مليار' : 'B');
  if (a >= 1e6) return trim(n / 1e6, digits) + (AR ? ' مليون' : 'M');
  if (a >= 1e4) return trim(n / 1e3, digits) + (AR ? ' ألف' : 'K');
  return fmtInt(n);
}

/** Arabic counted nouns: 1 يوم · 2 يومان · 3–10 أيام · 11+ يوماً. The last two digits decide, so 1,204 takes the plural. */
export function arCount(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  const m = n % 100;
  return m >= 3 && m <= 10 ? `${fmtInt(n)} ${few}` : `${fmtInt(n)} ${many}`;
}
/** "3 days" · "3 أيام" */
export const daysLong = (n: number) => (AR ? arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً') : `${n} ${n === 1 ? 'day' : 'days'}`);
/** "in 2 days" · "خلال يومين": after a preposition Arabic takes the genitive dual */
export const daysWithin = (n: number) => (AR ? arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً') : daysLong(n));
/** "34 d" · "34 يوماً", for dense tables */
export const daysShort = (n: number) => (AR ? arCount(n, 'يوم', 'يومان', 'أيام', 'يوماً') : `${n} d`);

/** Money is stored in IQD billions throughout the data layer. */
export const IQD_PER_USD = 1300; // indicative official rate

/** { v: '48.6', unit: 'tn' } — so the unit can be set smaller than the numeral */
export function iqdParts(bn: number): { v: string; unit: string } {
  const a = Math.abs(bn);
  if (a >= 1000) return { v: trim(bn / 1000, a >= 10000 ? 1 : 2), unit: AR ? 'ترليون' : 'tn' };
  // below a billion, in millions: IQD 240 m
  if (a > 0 && a < 0.9995) return { v: trim(bn * 1000, a < 0.01 ? 1 : 0), unit: AR ? 'مليون' : 'm' };
  return { v: trim(bn, 1), unit: AR ? 'مليار' : 'bn' };
}
/** IQD 186.4 bn · 186.4 مليار د.ع */
export function iqd(bn: number): string {
  const p = iqdParts(bn);
  return AR ? `${p.v} ${p.unit} د.ع` : `IQD ${p.v} ${p.unit}`;
}
/** 186.4 bn · 186.4 مليار, where the currency is already stated nearby */
export function iqdBare(bn: number): string {
  const p = iqdParts(bn);
  return `${p.v} ${p.unit}`;
}
/** USD 143 m · USD 37.4 bn (from IQD billions): the same form as the dinar figures */
export function usd(bn: number): string {
  const m = (bn * 1e9) / IQD_PER_USD / 1e6;
  if (m >= 1000) return AR ? `${trim(m / 1000, 1)} مليار دولار` : `USD ${trim(m / 1000, 1)} bn`;
  return AR ? `${Math.round(m)} مليون دولار` : `USD ${Math.round(m)} m`;
}

export const fmtPct = (v: number, digits = 0) => (v * 100).toFixed(digits) + '%';

/** "12 min ago" · "3 hr ago" · "2 d ago" */
export function ago(mins: number): string {
  if (mins < 1) return AR ? 'الآن' : 'just now';
  if (mins < 60) {
    const n = Math.round(mins);
    return AR ? `قبل ${arCount(n, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}` : `${n} min ago`;
  }
  if (mins < 60 * 36) {
    const n = Math.round(mins / 60);
    return AR ? `قبل ${arCount(n, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}` : `${n} hr ago`;
  }
  const n = Math.round(mins / 1440);
  return AR ? `قبل ${arCount(n, 'يوم', 'يومين', 'أيام', 'يوماً')}` : `${n} d ago`;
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
/** Iraq writes months by their Levantine names (كانون الأول, not ديسمبر); the ar-IQ locale provides them. */
const LOC = AR ? 'ar-IQ-u-nu-latn' : 'en-GB';
export function baghdadTime(d: Date) {
  return {
    time: new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d),
    date: new Intl.DateTimeFormat(LOC, { timeZone: TZ, weekday: AR ? 'long' : 'short', day: 'numeric', month: AR ? 'long' : 'short' }).format(d),
    long: new Intl.DateTimeFormat(LOC, { timeZone: TZ, weekday: AR ? 'long' : 'short', day: 'numeric', month: AR ? 'long' : 'short', year: 'numeric' }).format(d),
  };
}

/** "9 Dec 2026, 10:48" · "9 كانون الأول 2026، 10:48": the form every record of an action uses */
export function stamp(ms: number): string {
  const d = new Date(ms);
  const date = new Intl.DateTimeFormat(LOC, { timeZone: TZ, day: 'numeric', month: AR ? 'long' : 'short', year: 'numeric' }).format(d);
  return `${date}${AR ? '،' : ','} ${baghdadTime(d).time}`;
}
/** "9 Dec" · "9 كانون الأول" */
export function dayMonth(ms: number): string {
  return new Intl.DateTimeFormat(LOC, { timeZone: TZ, day: 'numeric', month: AR ? 'long' : 'short' }).format(new Date(ms));
}

export type Severity = 'critical' | 'high' | 'medium' | 'low';
/** Score bands used everywhere a 0–100 risk score is shown. */
export function sevOf(score: number): Severity {
  return score >= 85 ? 'critical' : score >= 70 ? 'high' : score >= 50 ? 'medium' : 'low';
}
export const SEV_LABEL: Record<Severity, string> = AR
  ? { critical: 'حرج', high: 'مرتفع', medium: 'متوسط', low: 'منخفض' }
  : { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
