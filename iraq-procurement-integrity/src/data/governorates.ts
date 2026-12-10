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

/** Neighbouring names, for cartographic context only. */
export const NEIGHBOURS: { en: string; lon: number; lat: number }[] = [
  { en: 'Türkiye', lon: 41.6, lat: 38.0 },
  { en: 'Iran', lon: 48.9, lat: 33.6 },
  { en: 'Syria', lon: 39.3, lat: 35.3 },
  { en: 'Jordan', lon: 37.6, lat: 31.4 },
  { en: 'Saudi Arabia', lon: 43.4, lat: 28.9 },
  { en: 'Kuwait', lon: 47.75, lat: 29.32 },
];
