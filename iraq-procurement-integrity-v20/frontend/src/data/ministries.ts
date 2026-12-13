import { L } from '../lib/i18n';
import { walk } from '../lib/rng';
import { BOOT } from '../lib/api';

/** Synthetic. Ministry names are real; every figure is generated for the demonstration. */
export type Ministry = {
  id: string;
  en: string;
  ar: string;
  name: string; // full name in the interface language
  alt: string; // full name in the other language
  short: string; // short name in the interface language
  brief: string; // the full name without its long tail, for a single line
  altShort: string; // short name in the other language
  value: number; // IQD bn, contract value monitored, 2026 to date
  tenders: number;
  flagged: number; // tenders with at least one indicator
  flaggedValue: number; // IQD bn
  avgBidders: number;
  singleBid: number; // % of competitive tenders with one bid
  daysToAward: number; // median
  risk: number; // 0–100 composite index
  mix: [number, number, number, number]; // open tender, limited invitation, direct invitation, single source (%)
  trend: number[]; // risk index, last 12 months
};

const SHORT_AR: Record<string, string> = {
  moe: 'الكهرباء', moh: 'الصحة', mot: 'النقل', moch: 'الإعمار والإسكان', motr: 'التجارة', moo: 'النفط', mowr: 'الموارد المائية', moc: 'الاتصالات',
  moed: 'التربية', moim: 'الصناعة والمعادن', moa: 'الزراعة', mohe: 'التعليم العالي',
};

const M = (
  id: string, en: string, short: string, ar: string, value: number, tenders: number, flagged: number, flaggedValue: number,
  avgBidders: number, singleBid: number, daysToAward: number, risk: number, mix: [number, number, number, number], seed: number, drift: number,
): Ministry => {
  const raw = walk(seed, 12, risk - drift * 11, drift, 2.2, 5);
  const off = risk - raw[11];
  return { id, en, ar, name: L(en, ar), alt: L(ar, en), short: L(short, SHORT_AR[id]), altShort: L(SHORT_AR[id], short), brief: L(en.replace(', Municipalities and Public Works', ''), ar.replace(' والبلديات والأشغال العامة', '')), value, tenders, flagged, flaggedValue, avgBidders, singleBid, daysToAward, risk, mix, trend: raw.map((v) => Math.round(v + off)) };
};

export const MINISTRIES: Ministry[] = [
  M('moe', 'Ministry of Electricity', 'Electricity', 'وزارة الكهرباء', 9840, 2310, 212, 1020, 2.9, 31, 64, 71, [52, 21, 17, 10], 11, 0.9),
  M('moh', 'Ministry of Health', 'Health', 'وزارة الصحة', 5460, 3120, 236, 540, 3.1, 28, 49, 66, [55, 21, 15, 9], 12, 0.5),
  M('mot', 'Ministry of Transport', 'Transport', 'وزارة النقل', 3620, 960, 84, 310, 2.7, 34, 77, 63, [49, 22, 18, 11], 13, 0.3),
  M('moch', 'Ministry of Construction, Housing, Municipalities and Public Works', 'Construction & Housing', 'وزارة الإعمار والإسكان والبلديات والأشغال العامة', 7930, 2480, 204, 720, 3.4, 24, 58, 61, [66, 18, 11, 5], 14, -0.2),
  M('motr', 'Ministry of Trade', 'Trade', 'وزارة التجارة', 2210, 820, 61, 170, 3.0, 26, 42, 57, [47, 22, 19, 12], 15, 0.4),
  M('moo', 'Ministry of Oil', 'Oil', 'وزارة النفط', 11200, 1640, 118, 610, 3.8, 22, 71, 52, [58, 23, 12, 7], 16, -0.4),
  M('mowr', 'Ministry of Water Resources', 'Water Resources', 'وزارة الموارد المائية', 2540, 1130, 79, 190, 3.6, 21, 55, 49, [67, 18, 10, 5], 17, 0.1),
  M('moc', 'Ministry of Communications', 'Communications', 'وزارة الاتصالات', 640, 520, 14, 60, 3.3, 23, 52, 47, [60, 19, 14, 7], 18, -0.3),
  M('moed', 'Ministry of Education', 'Education', 'وزارة التربية', 2880, 2940, 131, 150, 4.6, 15, 38, 44, [72, 16, 9, 3], 19, -0.5),
  M('moim', 'Ministry of Industry and Minerals', 'Industry & Minerals', 'وزارة الصناعة والمعادن', 400, 530, 11, 40, 3.9, 19, 47, 41, [63, 19, 12, 6], 20, 0.2),
  M('moa', 'Ministry of Agriculture', 'Agriculture', 'وزارة الزراعة', 760, 880, 21, 50, 4.2, 17, 41, 38, [70, 16, 10, 4], 21, -0.2),
  M('mohe', 'Ministry of Higher Education and Scientific Research', 'Higher Education', 'وزارة التعليم العالي والبحث العلمي', 1120, 1090, 33, 60, 4.9, 12, 36, 35, [76, 14, 8, 2], 22, -0.6),
];

// with a backend, the figures are the database's
for (const b of BOOT?.ministries ?? []) {
  const m = MINISTRIES.find((x) => x.id === b.id);
  if (m) Object.assign(m, { tenders: b.tenders, flagged: b.flagged, value: b.value, flaggedValue: b.flaggedValue, avgBidders: b.avgBidders, singleBid: b.singleBid });
}

export const ministryById = (id: string) => MINISTRIES.find((m) => m.id === id)!;
const sum = (f: (m: Ministry) => number) => MINISTRIES.reduce((a, m) => a + f(m), 0);

export const TOTALS = {
  value: sum((m) => m.value), // 48,600 bn
  tenders: sum((m) => m.tenders), // 18,420
  flagged: sum((m) => m.flagged), // 1,204
  flaggedValue: sum((m) => m.flaggedValue), // 3,920 bn
  flaggedThisWeek: 37,
  /** awards recommended but not yet signed, with a score of 70 or more */
  pausable: 23,
  pausableValue: 612,
  /** awards held, re-tendered or repriced after review, 2026 to date */
  protectedValue: BOOT?.totals.protectedValue ?? 412,
  avgBidders: sum((m) => m.avgBidders * m.tenders) / sum((m) => m.tenders),
  singleBid: sum((m) => m.singleBid * m.tenders) / sum((m) => m.tenders),
  directShare: sum((m) => (m.mix[2] + m.mix[3]) * m.value) / sum((m) => m.value),
  daysToAward: 54,
};

export const METHODS = [L('Open tender', 'مناقصة عامة'), L('Limited invitation', 'مناقصة محدودة'), L('Direct invitation', 'دعوة مباشرة'), L('Single source', 'العطاء الواحد')];

/** Flagged value by month and indicator family, IQD bn, January to the brief's date: December is the month in progress. */
export const MONTHS = [L('Jan', 'ك2'), L('Feb', 'شباط'), L('Mar', 'آذار'), L('Apr', 'نيسان'), L('May', 'أيار'), L('Jun', 'حزيران'), L('Jul', 'تموز'), L('Aug', 'آب'), L('Sep', 'أيلول'), L('Oct', 'ت1'), L('Nov', 'ت2'), L('Dec', 'ك1')];
/** the month still running, and how far it runs */
export const MONTH_TO_DATE = { at: 11, label: L('to 9 Dec', 'حتى 9 ك1') };
export const FAMILIES = [L('Competition', 'المنافسة'), L('Pricing', 'التسعير'), L('Connected parties', 'الأطراف المرتبطة'), L('Contract and payment', 'العقود والصرف')];
/** Sums to TOTALS.flaggedValue, so the twelve columns add up to the 2026 figure on every screen. */
export const FLAGGED_BY_MONTH: number[][] = (() => {
  const shape = [0.066, 0.071, 0.078, 0.083, 0.088, 0.086, 0.092, 0.097, 0.104, 0.112, 0.123];
  const fam = [0.36, 0.27, 0.15, 0.22];
  const rows = shape.map((s, i) => fam.map((f, j) => Math.round(TOTALS.flaggedValue * s * (f + ((i * 7 + j * 3) % 5) * 0.006 - 0.012))));
  rows[rows.length - 1][0] += TOTALS.flaggedValue - rows.flat().reduce((a, b) => a + b, 0);
  // December to the 9th, at November's rate
  rows.push(rows[10].map((v) => Math.round((v * 9) / 30)));
  // January to May make room for it, so the two periods compared in Change analysis keep their totals
  const over = rows.flat().reduce((a, b) => a + b, 0) - TOTALS.flaggedValue;
  const early = rows.slice(0, 5).flat().reduce((a, b) => a + b, 0);
  for (let i = 0; i < 5; i++) rows[i] = rows[i].map((v) => Math.round((v * (early - over)) / early));
  rows[0][0] += TOTALS.flaggedValue - rows.flat().reduce((a, b) => a + b, 0);
  return rows;
})();
/** The months the 12-month index trend runs over; the last is the index today. */
export const TREND_LABELS = MONTHS.map((m, i) => (i === 11 ? L('Dec 2026, to date', 'ك1 2026، حتى الآن') : `${m} 2026`));

/** Ministries that buy similar things, compared with each other when the scorecard is set to like for like. */
export const PEERS = [
  { id: 'works', label: L('Infrastructure and energy', 'البنى التحتية والطاقة'), ids: ['moe', 'moo', 'moch', 'mowr', 'mot', 'moc'] },
  { id: 'goods', label: L('Goods and services', 'السلع والخدمات'), ids: ['moh', 'motr', 'moed', 'mohe', 'moim', 'moa'] },
];
export const peerOf = (id: string) => PEERS.find((p) => p.ids.includes(id)) ?? PEERS[0];
