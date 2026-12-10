import { L } from '../lib/i18n';
import { rng } from '../lib/rng';
import { OPEN_CASES, MEDIAN_DAYS_TO_RESOLVE } from './cases';
import { INDICATORS, indicatorById } from './indicators';
import { FLAGGED_BY_MONTH, METHODS, MINISTRIES, ministryById, TOTALS } from './ministries';
import { RINGS } from './network';

/* ───────────────────────── Root cause analysis ─────────────────────────
 * Change in flagged value between two three-month periods, broken down one dimension at a time.
 * The period totals come from the monthly series; every breakdown below is synthetic and sums to its parent. */

const sumMonths = (a: number, b: number) => FLAGGED_BY_MONTH.slice(a, b).flat().reduce((x, y) => x + y, 0);
export const PERIOD = {
  prev: { label: L('Jun – Aug 2026', 'حزيران – آب 2026'), value: sumMonths(5, 8) },
  cur: { label: L('Sep – Nov 2026', 'أيلول – ت2 2026'), value: sumMonths(8, 11) },
};
export const NET_CHANGE = PERIOD.cur.value - PERIOD.prev.value;

export type RcNode = {
  id: string;
  label: string;
  v: number; // IQD bn, contribution to the change
  ministry?: string; // for the logo on the first level
  tender?: string; // a tender that explains most of this node
  ring?: string; // a supplier group behind it
};
export const LEVELS = [L('Ministry', 'الوزارة'), L('Procurement method', 'أسلوب التعاقد'), L('Primary indicator', 'المؤشر الرئيس'), L('Supplier group', 'مجموعة المجهّزين')];

/** Level 1 is authored so that it adds up to the net change. */
const BY_MINISTRY: [string, number][] = [['moe', 142], ['moch', 46], ['moh', 41], ['mot', 33], ['moo', 12], ['mowr', 6], ['motr', 3], ['mohe', -8], ['moed', -14]];
const OTHER_MINISTRIES = MINISTRIES.length - BY_MINISTRY.length;
const ROOT: RcNode[] = [
  ...BY_MINISTRY.map(([id, v]) => ({ id, label: ministryById(id).short, v, ministry: id })),
  { id: 'rest', label: L(`Other ${OTHER_MINISTRIES} ministries`, `${OTHER_MINISTRIES} وزارات أخرى`), v: NET_CHANGE - BY_MINISTRY.reduce((a, [, v]) => a + v, 0) },
].sort((a, b) => b.v - a.v);

const METHOD_IDS = ['open', 'limited', 'direct', 'single'];
const methodNodes = () => METHOD_IDS.map((id, i) => ({ id, label: METHODS[i] }));
const IND_POOL = ['spec', 'linked', 'price', 'single', 'window', 'amend', 'direct', 'cover', 'concentration', 'extend'];
const OTHER_IND = { id: 'other', label: L('Other indicators', 'مؤشرات أخرى') };
const SUPPLIERS = [
  { id: 's1', label: L('Largest supplier', 'أكبر مجهّز') },
  { id: 's5', label: L('Next five suppliers', 'المجهّزون الخمسة التالون') },
  { id: 'sx', label: L('All other suppliers', 'بقية المجهّزين') },
];
const ringName = (id: string) => {
  const r = RINGS.find((x) => x.id === id)!;
  return L(`${r.name} group`, `مجموعة ${r.name}`);
};

/** Where one tender or one supplier group explains most of a branch, that share is fixed; the rest is distributed. */
type Pin = { id: string; v: number; label?: string; tender?: string; ring?: string };
const PINS: Record<string, Pin> = {
  moe: { id: 'open', v: 161 },
  'moe/open': { id: 'spec', v: 178 },
  'moe/open/spec': { id: 's1', v: 186.4, label: ringName('south'), tender: 'MOE-2026-T-0417', ring: 'south' },
  moh: { id: 'open', v: 52 },
  'moh/open': { id: 'price', v: 58 },
  'moh/open/price': { id: 's1', v: 64.2, label: ringName('imaging'), tender: 'MOH-2026-T-1162', ring: 'imaging' },
  mot: { id: 'direct', v: 38 },
  'mot/direct': { id: 'direct', v: 41 },
  'mot/direct/direct': { id: 's1', v: 41, tender: 'MOT-2026-D-0214' },
  moch: { id: 'open', v: 39 },
  'moch/open': { id: 'amend', v: 37 },
  'moch/open/amend': { id: 's1', v: 37, tender: 'MOCH-2025-C-0731' },
};

/** Columns on the main path are written out in full, so the story on screen is the one in the tender file. */
const FIXED: Record<string, [string, number][]> = {
  moe: [['open', 161], ['direct', 22], ['limited', -9], ['single', -32]],
  'moe/open': [['spec', 178], ['linked', 11], ['window', 4], ['price', -6], ['single', -9], ['other', -17]],
};

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Distributes a parent's contribution over its children so that they add up exactly. */
function split(key: string, total: number, kids: { id: string; label: string }[], pin?: Pin): RcNode[] {
  const rand = rng(hash(key));
  const free = kids.filter((k) => k.id !== pin?.id);
  const rest = total - (pin?.v ?? 0);
  const w = free.map(() => 0.25 + rand());
  const noise = free.map(() => rand() - 0.5);
  const mean = noise.reduce((a, b) => a + b, 0) / noise.length;
  const spread = Math.max(4, Math.abs(total) * 0.22);
  const sumW = w.reduce((a, b) => a + b, 0);
  const vals = free.map((_, i) => Math.round((rest * w[i]) / sumW + (noise[i] - mean) * spread));
  // rounding remainder goes to the largest free child
  const diff = r1(rest - vals.reduce((a, b) => a + b, 0));
  let big = 0;
  vals.forEach((v, i) => Math.abs(v) > Math.abs(vals[big]) && (big = i));
  vals[big] = r1(vals[big] + diff);
  const out: RcNode[] = free.map((k, i) => ({ ...k, v: vals[i] }));
  if (pin) {
    const k = kids.find((x) => x.id === pin.id)!;
    out.push({ id: k.id, label: pin.label ?? k.label, v: pin.v, tender: pin.tender, ring: pin.ring });
  }
  return out.sort((a, b) => b.v - a.v);
}

/** Children of a path such as [], ['moe'], ['moe', 'open'] or ['moe', 'open', 'spec']. */
export function rcChildren(path: string[], parentValue: number): RcNode[] {
  if (path.length === 0) return ROOT;
  const key = path.join('/');
  const pin = PINS[key];
  const fixed = FIXED[key];
  if (fixed) {
    const label = (id: string) => (path.length === 1 ? METHODS[METHOD_IDS.indexOf(id)] : id === 'other' ? OTHER_IND.label : indicatorById(id).name);
    return fixed.map(([id, v]) => ({ id, label: label(id), v }));
  }
  if (path.length === 1) return split(key, parentValue, methodNodes(), pin);
  if (path.length === 2) {
    const rand = rng(hash(key + '#pool'));
    const pool = [...IND_POOL].sort(() => rand() - 0.5).filter((id) => id !== pin?.id).slice(0, pin ? 3 : 4);
    if (pin) pool.unshift(pin.id);
    return split(key, parentValue, [...pool.map((id) => ({ id, label: indicatorById(id).name })), OTHER_IND], pin);
  }
  return split(key, parentValue, SUPPLIERS, pin);
}
export const RC_DEFAULT_PATH = ['moe', 'open', 'spec', 's1'];

/** The same change, split by what kind of effect produced it. Adds up to the net change. */
export const EFFECTS: { id: string; label: string; v: number; note: string }[] = [
  { id: 'rate', label: L('Flag rate', 'معدّل التأشير'), v: 147, note: L('Share of contract value with indicators rose from 7.9% to 8.9%', 'ارتفعت حصة قيمة العقود التي عليها مؤشرات من 7.9% إلى 8.9%') },
  { id: 'volume', label: L('Procurement volume', 'حجم التعاقدات'), v: 62, note: L('Contract value tendered rose 5.8% between the two periods', 'ارتفعت قيمة العقود المعلنة بنسبة 5.8% بين المدتين') },
  { id: 'coverage', label: L('Detection coverage', 'تغطية الكشف'), v: 47, note: L('Two payment-stage indicators were activated in October', 'فُعّل مؤشران لمرحلة الصرف في تشرين الأول') },
];

/** Tender-level and ministry-level items behind the change, largest first, then the largest reductions. */
export const CONTRIBUTORS: { id: string; title: string; ministry: string; cause: string; v: number; tender?: string; ring?: string }[] = [
  { id: 'c1', title: L('132 kV GIS substations, Basra North', 'محطات غازية 132 ك.ف، شمال البصرة'), ministry: 'moe', cause: L('Award recommended on a specification that admits one model', 'توصية بالإحالة على مواصفة لا تقبل إلا طرازاً واحداً'), v: 186.4, tender: 'MOE-2026-T-0417', ring: 'south' },
  { id: 'c2', title: L('MRI and CT systems, six teaching hospitals', 'أجهزة رنين ومفراس لستة مستشفيات تعليمية'), ministry: 'moh', cause: L('Unit prices 42% above comparable contracts', 'أسعار الوحدات أعلى بنسبة 42% من العقود المماثلة'), v: 64.2, tender: 'MOH-2026-T-1162', ring: 'imaging' },
  { id: 'c3', title: L('Maintenance dredging, Umm Qasr', 'حفر وصيانة قناة أم قصر'), ministry: 'mot', cause: L('Fourth consecutive direct award to one contractor', 'رابع دعوة مباشرة على التوالي للمقاول نفسه'), v: 41, tender: 'MOT-2026-D-0214' },
  { id: 'c4', title: L('Mosul to Duhok highway, Section 3', 'طريق الموصل – دهوك، المقطع الثالث'), ministry: 'moch', cause: L('Fourth and fifth variation orders approved in the period', 'أُقرّ أمرا الغيار الرابع والخامس خلال المدة'), v: 37, tender: 'MOCH-2025-C-0731' },
  { id: 'c5', title: L('School furniture and supplies', 'الأثاث واللوازم المدرسية'), ministry: 'moed', cause: L('Split orders consolidated into three open tenders', 'دُمجت أوامر الشراء المجزّأة في ثلاث مناقصات عامة'), v: -14 },
  { id: 'c6', title: L('University construction programme', 'برنامج الأبنية الجامعية'), ministry: 'mohe', cause: L('Two flagged awards cancelled and re-tendered', 'أُلغيت إحالتان عليهما مؤشرات وأُعيد إعلانهما'), v: -8 },
];
export const TOP_CONTRIBUTOR = CONTRIBUTORS[0];

/* ───────────────────────── Scenario simulation ─────────────────────────
 * A small projection model: what happens to workload, precision and outcomes when the case threshold,
 * the number of reviewers or the hold policy changes. Parameters are illustrative, set to reproduce
 * the 2026 figures shown elsewhere (143 open cases, 38 days to resolve, IQD 412 bn protected). */

export type Scenario = { threshold: number; reviewers: number; autoHold: boolean };
export const CURRENT: Scenario = { threshold: 70, reviewers: 14, autoHold: false };
export const SIM = { minT: 50, maxT: 90, minR: 8, maxR: 30, weeks: 12, holdAt: 85, casesPerReviewer: 5.6 };
export const PRESETS: { id: string; label: string; s: Scenario }[] = [
  { id: 'current', label: L('Current policy', 'السياسة الحالية'), s: CURRENT },
  { id: 'threshold', label: L('Higher threshold', 'حدّ أعلى'), s: { threshold: 76, reviewers: 14, autoHold: false } },
  { id: 'capacity', label: L('Added capacity', 'طاقة مراجعة أكبر'), s: { threshold: 70, reviewers: 20, autoHold: false } },
  { id: 'hold', label: L('Automatic hold', 'تريّث تلقائي'), s: { threshold: 70, reviewers: 14, autoHold: true } },
];

const sig = (x: number) => 1 / (1 + Math.exp(-x));
const WEEKS_PER_MONTH = 4.345;
const AWARDS_AT_RISK = 60; // awards scoring 70 or more that reach signature in 12 weeks
/** Tenders per month scoring at least s. */
export const casesAt = (s: number) => (s > 100 ? 0 : 212 / (1 + Math.exp((s - 67) / 8)));
/** Probability that a case at score s is upheld on review. */
const upheldProb = (s: number) => 0.1 + 0.78 * sig((s - 71) / 9);
const upheldAt = (t: number) => {
  let u = 0;
  for (let s = Math.round(t); s <= 100; s++) u += (casesAt(s) - casesAt(s + 1)) * upheldProb(s);
  return u;
};
const UPHELD_ALL = upheldAt(40);
export const precisionAt = (t: number) => upheldAt(t) / casesAt(t);
export const captureAt = (t: number) => upheldAt(t) / UPHELD_ALL;
export const capacityOf = (reviewers: number) => reviewers * SIM.casesPerReviewer;

export type Outcome = {
  cases: number; // opened per month
  precision: number; // share upheld on review
  capture: number; // share of all upheld cases that sit above the threshold
  capacity: number; // cases closed per month at full utilisation
  backlog: number[]; // open cases, week 0 to week 12
  days: number; // median days to decision at week 12
  signed: number; // high-risk awards signed before review, 12 weeks
  value: number; // IQD bn protected, 12 weeks
};

function project(s: Scenario): Omit<Outcome, 'value'> & { upheldClosed: number } {
  const cases = casesAt(s.threshold);
  const precision = precisionAt(s.threshold);
  const capacity = capacityOf(s.reviewers);
  let open = OPEN_CASES;
  let closed = 0;
  const backlog = [open];
  for (let w = 0; w < SIM.weeks; w++) {
    const inflow = cases / WEEKS_PER_MONTH;
    const done = Math.min(capacity / WEEKS_PER_MONTH, open + inflow);
    open = open + inflow - done;
    closed += done;
    backlog.push(open);
  }
  const days = Math.max(9, MEDIAN_DAYS_TO_RESOLVE * (open / OPEN_CASES) * (capacityOf(CURRENT.reviewers) / capacity));
  const inTime = 1 / (1 + Math.exp((days - 52) / 10));
  const top = Math.max(s.threshold, 70);
  const notReviewed = 1 - casesAt(top) / casesAt(70);
  const reviewed = (casesAt(top) - (s.autoHold ? casesAt(Math.max(top, SIM.holdAt)) : 0)) / casesAt(70);
  const signed = AWARDS_AT_RISK * (notReviewed + reviewed * (1 - inTime));
  return { cases, precision, capture: captureAt(s.threshold), capacity, backlog, days, signed, upheldClosed: closed * precision };
}
const BASE = project(CURRENT);
/** Set so that the current policy reproduces one quarter of the value protected in 2026. */
const QUARTER_VALUE = Math.round((TOTALS.protectedValue / 11) * 3);
const VALUE_PER_UPHELD = QUARTER_VALUE / BASE.upheldClosed;

export function simulate(s: Scenario): Outcome {
  const p = project(s);
  const preSignature = (1 - p.signed / AWARDS_AT_RISK) / (1 - BASE.signed / AWARDS_AT_RISK);
  return { ...p, value: p.upheldClosed * VALUE_PER_UPHELD * (0.5 + 0.5 * preSignature) };
}
export const BASELINE = simulate(CURRENT);
export const THRESHOLDS = Array.from({ length: SIM.maxT - SIM.minT + 1 }, (_, i) => SIM.minT + i);

/** Assumptions, stated on the page so the projection can be challenged. */
export const ASSUMPTIONS: string[] = [
  L(`Each reviewer closes ${SIM.casesPerReviewer} cases a month`, `كل مراجع يُنجز ${SIM.casesPerReviewer} ملفات في الشهر`),
  L(`Score distribution and upheld rates follow 2026 review outcomes across ${INDICATORS.length} indicators`, `توزيع الدرجات ونسب التأييد وفق نتائج المراجعة لعام 2026 على ${INDICATORS.length} مؤشراً`),
  L(`${AWARDS_AT_RISK} awards scoring 70 or above reach signature in 12 weeks`, `${AWARDS_AT_RISK} إحالة بدرجة 70 فأكثر تبلغ التوقيع خلال 12 أسبوعاً`),
  L('Awards pending signature are reviewed ahead of other cases', 'الإحالات بانتظار التوقيع تُراجَع قبل غيرها من الملفات'),
];
