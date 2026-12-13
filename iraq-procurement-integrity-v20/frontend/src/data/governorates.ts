import { L } from '../lib/i18n';
import { indicatorById } from './indicators';
import { TOTALS } from './ministries';
import { BOOT } from '../lib/api';

/** Synthetic. Governorate names and positions are real; every figure is generated for the demonstration. */
export type Governorate = {
  id: string; // matches the id in the boundary file
  en: string;
  ar: string;
  name: string; // in the interface language
  alt: string; // in the other language
  capital: string;
  lon: number;
  lat: number;
  value: number; // IQD bn
  flaggedValue: number; // IQD bn
  flagged: number; // tenders
  share: number; // flagged value / value
  top: string; // most frequent indicator
  topId: string;
};

// [id, en, ar, capital, lon, lat, weight of national value (%), relative flag intensity, id of the most frequent indicator]
const RAW: [string, string, string, string, number, number, number, number, string][] = [
  ['IQ.BG', 'Baghdad', 'بغداد', 'Baghdad', 44.37, 33.31, 26, 1.0, 'single'],
  ['IQ.BA', 'Basra', 'البصرة', 'Basra', 47.81, 30.51, 17, 1.55, 'linked'],
  ['IQ.NI', 'Nineveh', 'نينوى', 'Mosul', 43.13, 36.34, 8, 1.3, 'amend'],
  ['IQ.DQ', 'Dhi Qar', 'ذي قار', 'Nasiriyah', 46.26, 31.04, 5, 1.25, 'rotation'],
  ['IQ.AN', 'Anbar', 'الأنبار', 'Ramadi', 43.3, 33.43, 5, 1.05, 'lowball'],
  ['IQ.TS', 'Kirkuk', 'كركوك', 'Kirkuk', 44.39, 35.47, 4, 0.95, 'late'],
  ['IQ.NA', 'Najaf', 'النجف', 'Najaf', 44.34, 32.0, 4, 0.9, 'debar'],
  ['IQ.KA', 'Karbala', 'كربلاء', 'Karbala', 44.02, 32.62, 4, 0.7, 'split'],
  ['IQ.BB', 'Babil', 'بابل', 'Hillah', 44.43, 32.48, 4, 1.0, 'coi'],
  ['IQ.SD', 'Saladin', 'صلاح الدين', 'Tikrit', 43.68, 34.6, 3.5, 0.85, 'single'],
  ['IQ.MA', 'Maysan', 'ميسان', 'Amarah', 47.15, 31.84, 3.5, 1.15, 'linked'],
  ['IQ.DI', 'Diyala', 'ديالى', 'Baqubah', 44.64, 33.75, 3, 0.8, 'price'],
  ['IQ.WA', 'Wasit', 'واسط', 'Kut', 45.82, 32.5, 3, 0.9, 'prepay'],
  ['IQ.QA', 'Al-Qadisiyyah', 'القادسية', 'Diwaniyah', 44.93, 31.99, 2.5, 0.75, 'split'],
  ['IQ.MU', 'Muthanna', 'المثنى', 'Samawah', 45.28, 31.31, 2.5, 0.8, 'single'],
  ['IQ.AR', 'Erbil', 'أربيل', 'Erbil', 44.01, 36.19, 2, 0.55, 'window'],
  ['IQ.SU', 'Sulaymaniyah', 'السليمانية', 'Sulaymaniyah', 45.43, 35.56, 1.6, 0.5, 'price'],
  ['IQ.DA', 'Duhok', 'دهوك', 'Duhok', 42.99, 36.87, 1.4, 0.5, 'window'],
];

const norm = RAW.reduce((a, r) => a + r[6] * r[7], 0);
export const GOVERNORATES: Governorate[] = RAW.map(([id, en, ar, capital, lon, lat, w, k, top]) => {
  const db = BOOT?.governorates.find((g) => g.id === id);
  const value = db?.value ?? Math.round((TOTALS.value * w) / 100);
  const flaggedValue = db?.flaggedValue ?? Math.round((TOTALS.flaggedValue * w * k) / norm);
  return { id, en, ar, name: L(en, ar), alt: L(ar, en), capital, lon, lat, value, flaggedValue, flagged: db?.flagged ?? Math.round((TOTALS.flagged * w * k) / norm), share: flaggedValue / value, top: indicatorById(top).name, topId: top };
});
export const govById = (id: string) => GOVERNORATES.find((g) => g.id === id);
export const MAX_SHARE = Math.max(...GOVERNORATES.map((g) => g.share));

/** Where each sample contract with a payment request is delivered, so a governorate scope can tell its own requests from the rest. */
export const CONTRACT_GOV: Record<string, string> = {
  'MOCH-2026-T-0592': 'IQ.MA',
  'MOCH-2025-C-0731': 'IQ.NI',
  'MOWR-2026-C-1127': 'IQ.MA',
  'MOE-2025-C-0655': 'IQ.MA',
  'MOT-2026-D-0214': 'IQ.BA',
  'MOH-2026-C-0988': 'IQ.BG',
  'MOC-2025-C-0342': 'IQ.AN',
  'MOTR-2026-C-1304': 'IQ.QA',
  'MOCH-2026-C-0771': 'IQ.KA',
  'MOE-2026-C-0389': 'IQ.DI',
  'MOCH-2026-C-0526': 'IQ.TS',
  'MOH-2025-C-0903': 'IQ.NA',
};

/** Neighbouring names, for cartographic context only. */
export const NEIGHBOURS: { name: string; lon: number; lat: number }[] = [
  { name: L('Türkiye', 'تركيا'), lon: 41.6, lat: 38.0 },
  { name: L('Iran', 'إيران'), lon: 48.9, lat: 33.6 },
  { name: L('Syria', 'سوريا'), lon: 39.3, lat: 35.3 },
  { name: L('Jordan', 'الأردن'), lon: 37.6, lat: 31.4 },
  { name: L('Saudi Arabia', 'السعودية'), lon: 43.4, lat: 28.9 },
  { name: L('Kuwait', 'الكويت'), lon: 47.75, lat: 29.32 },
];
