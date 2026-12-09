import type { Severity } from '../lib/format';
import { sevOf } from '../lib/format';

/** Synthetic. Tenders, suppliers and people are fictional; any resemblance to real entities is coincidental. */
export type Tender = {
  id: string;
  n: number; // rank in the priority queue
  title: string;
  ministry: string; // ministry id
  gov: string; // governorate id
  place: string;
  lon: number;
  lat: number;
  value: number; // IQD bn
  score: number;
  sev: Severity;
  flags: string[]; // indicator ids, strongest first
  lead: string; // one-line reason
  stage: string;
  mins: number; // minutes since the last signal
  preSignature: boolean;
};

const T = (
  n: number, id: string, title: string, ministry: string, gov: string, place: string, lon: number, lat: number, value: number, score: number,
  flags: string[], lead: string, stage: string, mins: number, preSignature = false,
): Tender => ({ n, id, title, ministry, gov, place, lon, lat, value, score, sev: sevOf(score), flags, lead, stage, mins, preSignature });

export const HERO_ID = 'MOE-2026-T-0417';

export const TENDERS: Tender[] = [
  T(1, HERO_ID, '132 kV GIS substations, Basra North · Package 4', 'moe', 'IQ.BA', 'Basra North', 47.62, 30.72, 186.4, 94,
    ['spec', 'linked', 'cover', 'price', 'window', 'newco'], 'Specification fits one model; two rival bidders share a director', 'Award recommended', 38, true),
  T(2, 'MOH-2026-T-1162', 'MRI and CT systems for six teaching hospitals', 'moh', 'IQ.BG', 'Baghdad', 44.37, 33.31, 64.2, 88,
    ['price', 'single', 'spec'], 'Unit prices 42% above comparable contracts', 'Award recommended', 126, true),
  T(3, 'MOCH-2025-C-0731', 'Mosul to Duhok highway rehabilitation · Section 3', 'moch', 'IQ.NI', 'Mosul', 43.13, 36.34, 97.5, 86,
    ['amend', 'lowball'], 'Value up 38% through five variation orders', 'In delivery', 204),
  T(4, 'MOT-2026-D-0214', 'Maintenance dredging, Umm Qasr approach channel', 'mot', 'IQ.BA', 'Umm Qasr', 47.93, 30.03, 41.0, 81,
    ['direct', 'single'], 'Fourth consecutive direct award to one contractor', 'Contract signed', 318),
  T(5, 'MOED-2026-P-2209', 'School furniture for 14 education directorates', 'moed', 'IQ.KA', 'Karbala', 44.02, 32.62, 12.8, 79,
    ['split', 'linked'], '23 orders placed just under the approval threshold', 'Ordering', 402),
  T(6, 'MOWR-2026-T-0388', 'Pumping station rehabilitation, Dhi Qar', 'mowr', 'IQ.DQ', 'Nasiriyah', 46.26, 31.04, 28.3, 77,
    ['rotation', 'cover'], 'Four firms have rotated wins across nine tenders', 'Evaluation', 515, true),
  T(7, 'MOTR-2026-T-0096', 'Flour milling and transport, public distribution', 'motr', 'IQ.BB', 'Hillah', 44.43, 32.48, 33.6, 74,
    ['coi', 'window'], 'A committee member is linked to the lead bidder', 'Evaluation', 760, true),
  T(8, 'MOO-2026-T-0553', 'Pipeline corrosion inspection services', 'moo', 'IQ.TS', 'Kirkuk', 44.39, 35.47, 22.1, 71,
    ['late', 'single'], 'Winning bid logged 3 h 40 min after closing', 'Award recommended', 1130, true),
  T(9, 'MOHE-2026-T-0127', 'University dormitories, Najaf', 'mohe', 'IQ.NA', 'Najaf', 44.34, 32.0, 18.9, 69,
    ['debar', 'newco'], 'Winner matches a debarred firm under a variant name', 'Award recommended', 1480, true),
  T(10, 'MOC-2025-C-0342', 'Fibre backbone extension, western corridor', 'moc', 'IQ.AN', 'Ramadi', 43.3, 33.43, 26.7, 66,
    ['lowball', 'amend'], 'Bid 36% below estimate, then three amendments', 'In delivery', 2210),
  T(11, 'MOA-2026-C-0418', 'Sprinkler irrigation systems, Wasit', 'moa', 'IQ.WA', 'Kut', 45.82, 32.5, 9.4, 62,
    ['prepay'], 'Imagery shows 31% complete against 70% paid', 'In delivery', 2950),
  T(12, 'MOIM-2026-T-0071', 'Spare parts for the fertiliser plant', 'moim', 'IQ.BA', 'Khor Al-Zubair', 47.72, 30.2, 14.2, 58,
    ['spec'], 'Specification revised after bids were opened', 'Evaluation', 4100),
];
export const tenderById = (id: string) => TENDERS.find((t) => t.id === id);

export const SEV_COUNTS = (['critical', 'high', 'medium', 'low'] as Severity[]).map((s) => ({ sev: s, n: TENDERS.filter((t) => t.sev === s).length }));

/* ───────────────────────── The hero file ───────────────────────── */

export const HERO = {
  ar: 'تجهيز ونصب محطات ثانوية غازية ١٣٢ ك.ف — شمال البصرة / الحزمة الرابعة',
  method: 'Open tender',
  estimate: 148.0, // ministry cost estimate, IQD bn
  benchmark: 142.3, // model benchmark for comparable scope, IQD bn
  caseId: 'IQ-2026-0417',
  /** time left before the objection period closes; kept relative so the demo always has a live clock */
  deadline: Date.now() + (3 * 86400 + 4 * 3600 + 12 * 60) * 1000,
  base: 12, // score before any indicator fires
  drivers: [
    { id: 'spec', pts: 19, note: 'Clauses 4.2.3 and 4.2.4 admit a single model' },
    { id: 'linked', pts: 18, note: 'Winner and second bidder share a director and an address' },
    { id: 'cover', pts: 16, note: 'Line-item prices move in lockstep, r = 0.998' },
    { id: 'price', pts: 13, note: '31% above 12 comparable substations' },
    { id: 'window', pts: 9, note: '9 days to bid; comparable tenders allow 34' },
    { id: 'newco', pts: 7, note: 'Winner registered five months before the notice' },
  ],
  timeline: [
    { at: '18 Aug', label: 'Plan approved', day: 0 },
    { at: '02 Nov', label: 'Notice published', day: 76 },
    { at: '11 Nov', label: 'Bids closed and opened', day: 85, flag: 'window', flagText: '9 days to bid' },
    { at: '12 Nov', label: 'Evaluation signed', day: 86, flag: 'cover', flagText: 'Evaluated in 1 day' },
    { at: '06 Dec', label: 'Award recommended', day: 110, flag: 'price', flagText: '31% over benchmark', atNode: true },
    { at: '12 Dec', label: 'Objection period closes', day: 116, now: true },
    { at: '13 Dec', label: 'Signature planned', day: 117, future: true },
  ],
  norms: [
    { label: 'Days to bid', here: 9, norm: 34, unit: 'd' },
    { label: 'Days to evaluate', here: 1, norm: 21, unit: 'd' },
    { label: 'Bids received', here: 3, norm: 6.2, unit: '' },
    { label: 'Price against benchmark', here: 131, norm: 100, unit: '%' },
  ],
  bids: [
    { id: 'A', name: 'Zaqurah Power Engineering', ar: 'زقورة لهندسة الطاقة', price: 186.4, tech: 91, registered: 'Jun 2026', result: 'Recommended', notes: ['New company', 'Shares director with B'] },
    { id: 'B', name: 'Sawari Al-Khaleej Contracting', ar: 'صواري الخليج للمقاولات', price: 195.5, tech: 78, registered: 'Mar 2019', result: 'Second', notes: ['Shares director and address with A'] },
    { id: 'C', name: 'Barq Al-Janoub Electrical Works', ar: 'برق الجنوب للأعمال الكهربائية', price: 195.9, tech: 74, registered: 'Sep 2017', result: 'Third', notes: ['Shares phone number with B'] },
  ],
  lineItems: 212,
  ratioB: 1.049,
  ratioC: 1.051,
  corr: 0.998,
  /** comparable 132 kV GIS substation contracts: cost per MVA, indexed to the benchmark (=100) */
  comparables: [88, 92, 95, 97, 98, 100, 101, 103, 104, 107, 109, 113],
  docPages: 214,
  docMatch: 0.96,
};

/** Scatter of unit prices: bidder B against bidder A, one point per bill-of-quantities line. Deterministic. */
export function lineItemPoints(ratio: number, seed: number, n = HERO.lineItems): { x: number; y: number }[] {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: n }, () => {
    const x = Math.pow(r(), 1.5) * 0.9 + 0.04; // most lines are small, a few are large
    const y = x * ratio * (1 + (r() - 0.5) * 0.014);
    return { x, y: Math.min(1.04, y) };
  });
}

/** What independent bids normally look like, for the faint reference cloud. */
export function independentPoints(seed: number, n = 120) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: n }, () => {
    const x = Math.pow(r(), 1.3) * 0.88 + 0.05;
    const y = x * (0.56 + r() * 0.92);
    return { x, y: Math.min(1.04, y) };
  });
}

/** Latest signals for the oversight page. */
export const SIGNALS: { text: string; mins: number; sev: Severity }[] = [
  { text: 'Award recommended on MOE-2026-T-0417; objection period closes Saturday', mins: 38, sev: 'critical' },
  { text: 'Fifth variation order filed on the Mosul to Duhok highway contract', mins: 204, sev: 'high' },
  { text: 'New company registration shares an address with three active bidders', mins: 251, sev: 'medium' },
  { text: 'Payment certificate issued ahead of a site milestone in Wasit', mins: 412, sev: 'medium' },
  { text: 'Debarment list updated: 4 entities added, 1 name variant matched', mins: 655, sev: 'low' },
];
