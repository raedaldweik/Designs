import { TOTALS } from './ministries';

/** Synthetic. Governorate names and positions are real; every figure is generated for the demonstration. */
export type Governorate = {
  id: string; // matches the id in the boundary file
  en: string;
  ar: string;
  capital: string;
  lon: number;
  lat: number;
  value: number; // IQD bn
  flaggedValue: number; // IQD bn
  flagged: number; // tenders
  share: number; // flagged value / value
  top: string; // most frequent indicator
};

// [id, en, ar, capital, lon, lat, weight of national value (%), relative flag intensity, most frequent indicator]
const RAW: [string, string, string, string, number, number, number, number, string][] = [
  ['IQ.BG', 'Baghdad', 'بغداد', 'Baghdad', 44.37, 33.31, 26, 1.0, 'Single bidder'],
  ['IQ.BA', 'Basra', 'البصرة', 'Basra', 47.81, 30.51, 17, 1.55, 'Connected bidders'],
  ['IQ.NI', 'Nineveh', 'نينوى', 'Mosul', 43.13, 36.34, 8, 1.3, 'Amendment creep'],
  ['IQ.DQ', 'Dhi Qar', 'ذي قار', 'Nasiriyah', 46.26, 31.04, 5, 1.25, 'Bid rotation'],
  ['IQ.AN', 'Anbar', 'الأنبار', 'Ramadi', 43.3, 33.43, 5, 1.05, 'Abnormally low bid'],
  ['IQ.TS', 'Kirkuk', 'كركوك', 'Kirkuk', 44.39, 35.47, 4, 0.95, 'Late bid accepted'],
  ['IQ.NA', 'Najaf', 'النجف', 'Najaf', 44.34, 32.0, 4, 0.9, 'Debarment match'],
  ['IQ.KA', 'Karbala', 'كربلاء', 'Karbala', 44.02, 32.62, 4, 0.7, 'Split purchases'],
  ['IQ.BB', 'Babil', 'بابل', 'Hillah', 44.43, 32.48, 4, 1.0, 'Conflict of interest'],
  ['IQ.SD', 'Saladin', 'صلاح الدين', 'Tikrit', 43.68, 34.6, 3.5, 0.85, 'Single bidder'],
  ['IQ.MA', 'Maysan', 'ميسان', 'Amarah', 47.15, 31.84, 3.5, 1.15, 'Connected bidders'],
  ['IQ.DI', 'Diyala', 'ديالى', 'Baqubah', 44.64, 33.75, 3, 0.8, 'Price outlier'],
  ['IQ.WA', 'Wasit', 'واسط', 'Kut', 45.82, 32.5, 3, 0.9, 'Payment ahead of delivery'],
  ['IQ.QA', 'Al-Qadisiyyah', 'القادسية', 'Diwaniyah', 44.93, 31.99, 2.5, 0.75, 'Split purchases'],
  ['IQ.MU', 'Muthanna', 'المثنى', 'Samawah', 45.28, 31.31, 2.5, 0.8, 'Single bidder'],
  ['IQ.AR', 'Erbil', 'أربيل', 'Erbil', 44.01, 36.19, 2, 0.55, 'Short submission window'],
  ['IQ.SU', 'Sulaymaniyah', 'السليمانية', 'Sulaymaniyah', 45.43, 35.56, 1.6, 0.5, 'Price outlier'],
  ['IQ.DA', 'Duhok', 'دهوك', 'Duhok', 42.99, 36.87, 1.4, 0.5, 'Short submission window'],
];

const norm = RAW.reduce((a, r) => a + r[6] * r[7], 0);
export const GOVERNORATES: Governorate[] = RAW.map(([id, en, ar, capital, lon, lat, w, k, top]) => {
  const value = Math.round((TOTALS.value * w) / 100);
  const flaggedValue = Math.round((TOTALS.flaggedValue * w * k) / norm);
  return { id, en, ar, capital, lon, lat, value, flaggedValue, flagged: Math.round((TOTALS.flagged * w * k) / norm), share: flaggedValue / value, top };
});
export const govById = (id: string) => GOVERNORATES.find((g) => g.id === id);
export const MAX_SHARE = Math.max(...GOVERNORATES.map((g) => g.share));

/** The two rivers, hand-traced through the cities they pass (lon, lat). Decorative, not survey-grade. */
export const TIGRIS: [number, number][] = [
  [42.38, 37.07], [42.72, 36.72], [43.13, 36.34], [43.29, 35.8], [43.24, 35.52], [43.49, 34.93], [43.68, 34.6], [43.87, 34.2],
  [44.14, 34.01], [44.4, 33.34], [44.58, 33.1], [45.06, 32.91], [45.4, 32.56], [45.82, 32.5], [46.69, 32.46], [47.15, 31.84],
  [47.29, 31.52], [47.43, 31.02],
];
export const EUPHRATES: [number, number][] = [
  [41.0, 34.38], [41.98, 34.37], [42.38, 34.13], [42.83, 33.64], [43.3, 33.43], [43.78, 33.35], [44.29, 32.78], [44.22, 32.54],
  [44.4, 32.03], [44.72, 31.6], [45.28, 31.31], [46.26, 31.04], [46.6, 30.9], [47.05, 30.94], [47.43, 31.02],
];
export const SHATT: [number, number][] = [[47.43, 31.02], [47.62, 30.78], [47.81, 30.51], [48.02, 30.42], [48.3, 30.16], [48.47, 29.98], [48.62, 29.9]];

/** Neighbouring names, for cartographic context only. */
export const NEIGHBOURS: { en: string; lon: number; lat: number }[] = [
  { en: 'Türkiye', lon: 42.2, lat: 37.62 },
  { en: 'Iran', lon: 47.3, lat: 34.3 },
  { en: 'Syria', lon: 40.1, lat: 35.5 },
  { en: 'Jordan', lon: 39.05, lat: 32.2 },
  { en: 'Saudi Arabia', lon: 43.2, lat: 30.05 },
  { en: 'Kuwait', lon: 47.55, lat: 29.42 },
];
