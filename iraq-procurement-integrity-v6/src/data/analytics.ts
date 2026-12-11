import { baghdadTime, dayMonth, iqd, stamp } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { baghdad } from '../lib/now';
import { rng } from '../lib/rng';
import type { Hold, Ruling } from '../lib/session';
import { APPROVALS, OPEN_CASES, MEDIAN_DAYS_TO_RESOLVE, REGISTER, WEEK_MOVES, decidedTitle, heroStanding, outcomeOf } from './cases';
import { COVERAGE, coverageOf } from './fabric';
import { INDICATORS, indicatorById } from './indicators';
import { FLAGGED_BY_MONTH, METHODS, MINISTRIES, ministryById, peerOf, TOTALS } from './ministries';
import { RINGS } from './network';
import { HERO, HERO_ID } from './tenders';

/* ───────────────────────── Change analysis ─────────────────────────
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
  { id: 's5', label: L('Next five suppliers', 'الخمسة التالون') },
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
  { id: 'coverage', label: L('Detection coverage', 'تغطية الكشف'), v: 47, note: L('Payment records from two more ministries were connected in October', 'رُبطت سجلات الصرف لوزارتين إضافيتين في تشرين الأول') },
];

/** Tender-level and ministry-level items behind the change, largest first, then the largest reductions. */
export const CONTRIBUTORS: { id: string; title: string; ministry: string; cause: string; v: number; tender?: string; ring?: string }[] = [
  { id: 'c1', title: L('132 kV GIS substations, Basra North', 'محطات ثانوية غازية 132 ك.ف، شمال البصرة'), ministry: 'moe', cause: L('Award recommended on a specification that admits one model', 'توصية بالإحالة على مواصفة لا تقبل إلا طرازاً واحداً'), v: 186.4, tender: 'MOE-2026-T-0417', ring: 'south' },
  { id: 'c2', title: L('MRI and CT systems, six teaching hospitals', 'أجهزة رنين ومفراس لستة مستشفيات تعليمية'), ministry: 'moh', cause: L('Unit prices 42% above comparable contracts', 'أسعار الوحدات أعلى بنسبة 42% من العقود المماثلة'), v: 64.2, tender: 'MOH-2026-T-1162', ring: 'imaging' },
  { id: 'c3', title: L('Maintenance dredging, Umm Qasr', 'حفر وصيانة قناة أم قصر'), ministry: 'mot', cause: L('Fourth consecutive direct award to one contractor', 'رابع دعوة مباشرة على التوالي للمقاول نفسه'), v: 41, tender: 'MOT-2026-D-0214' },
  { id: 'c4', title: L('Mosul to Duhok highway, Section 3', 'طريق الموصل – دهوك، المقطع الثالث'), ministry: 'moch', cause: L('Variation order 4 (3 Sep) took amendments to 31%; the 20% threshold was crossed at order 3 (Mar)', 'رفع أمر التغيير الرابع (3 أيلول) التعديلات إلى 31%، وتجاوزت حدّ 20% عند الأمر الثالث (آذار)'), v: 37, tender: 'MOCH-2025-C-0731' },
  { id: 'c5', title: L('School furniture and supplies', 'الأثاث واللوازم المدرسية'), ministry: 'moed', cause: L('Supplies for other directorates moved to three open tenders', 'نُقلت مشتريات اللوازم لمديريات أخرى إلى ثلاث مناقصات عامة'), v: -14 },
  { id: 'c6', title: L('University construction programme', 'برنامج الأبنية الجامعية'), ministry: 'mohe', cause: L('Two flagged awards cancelled and re-tendered', 'أُلغيت إحالتان عليهما مؤشرات وأُعيد إعلان المناقصتين'), v: -8 },
];
export const TOP_CONTRIBUTOR = CONTRIBUTORS[0];

/* ───────────────────────── Scenario simulation ─────────────────────────
 * A small projection model: what happens to workload, precision and outcomes when the case threshold,
 * the number of reviewers or the hold policy changes. Flagged tenders at or above the threshold go to triage;
 * about one in four triaged becomes a case. Parameters are illustrative, set to reproduce the figures shown
 * elsewhere (5 cases opened this week, 143 open, 96 resolved in 2026, 38 days to resolve, IQD 412 bn protected). */

export type Scenario = { threshold: number; reviewers: number; autoHold: boolean };
export const CURRENT: Scenario = { threshold: 70, reviewers: 14, autoHold: false };
export const SIM = { minT: 50, maxT: 90, minR: 8, maxR: 30, weeks: 12, holdAt: 85, triagePerReviewer: 5.6, closePerReviewer: 0.6, caseShare: 0.25 };
export const PRESETS: { id: string; label: string; s: Scenario }[] = [
  { id: 'current', label: L('Current policy', 'السياسة الحالية'), s: CURRENT },
  { id: 'threshold', label: L('Higher threshold', 'حدّ أعلى'), s: { threshold: 76, reviewers: 14, autoHold: false } },
  { id: 'capacity', label: L('Added capacity', 'طاقة مراجعة أكبر'), s: { threshold: 70, reviewers: 20, autoHold: false } },
  { id: 'hold', label: L('Automatic hold', 'تريّث تلقائي'), s: { threshold: 70, reviewers: 14, autoHold: true } },
];

const sig = (x: number) => 1 / (1 + Math.exp(-x));
const WEEKS_PER_MONTH = 4.345;
const AWARDS_AT_RISK = 60; // awards scoring 70 or more that reach signature in 12 weeks
/** Flagged tenders per month scoring at least s: what a threshold of s sends to triage. */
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
/** Flagged tenders a team of this size can triage in a month. */
export const capacityOf = (reviewers: number) => reviewers * SIM.triagePerReviewer;
/** Cases a team of this size closes in a month. */
const closingOf = (reviewers: number) => reviewers * SIM.closePerReviewer;

export type Outcome = {
  cases: number; // flagged tenders sent to triage per month
  opened: number; // cases opened per month
  precision: number; // share upheld on review
  capture: number; // share of all upheld cases that sit above the threshold
  capacity: number; // flagged tenders triaged per month at full utilisation
  backlog: number[]; // open cases, week 0 to week 12
  days: number; // median days to decision at week 12
  signed: number; // high-risk awards signed before review, 12 weeks
  value: number; // IQD bn protected, 12 weeks
};

function project(s: Scenario): Omit<Outcome, 'value'> & { upheldClosed: number } {
  const cases = casesAt(s.threshold);
  const precision = precisionAt(s.threshold);
  const capacity = capacityOf(s.reviewers);
  // what triage gets through becomes cases at about one in four
  const opened = Math.min(cases, capacity) * SIM.caseShare;
  const closing = closingOf(s.reviewers);
  let open = OPEN_CASES;
  let closed = 0;
  const backlog = [open];
  for (let w = 0; w < SIM.weeks; w++) {
    const inflow = opened / WEEKS_PER_MONTH;
    const done = Math.min(closing / WEEKS_PER_MONTH, open + inflow);
    open = open + inflow - done;
    closed += done;
    backlog.push(open);
  }
  const days = Math.max(9, MEDIAN_DAYS_TO_RESOLVE * (open / OPEN_CASES) * (closingOf(CURRENT.reviewers) / closing));
  const inTime = 1 / (1 + Math.exp((days - 52) / 10));
  const top = Math.max(s.threshold, 70);
  const notReviewed = 1 - casesAt(top) / casesAt(70);
  const reviewed = (casesAt(top) - (s.autoHold ? casesAt(Math.max(top, SIM.holdAt)) : 0)) / casesAt(70);
  const signed = AWARDS_AT_RISK * (notReviewed + reviewed * (1 - inTime));
  return { cases, opened, precision, capture: captureAt(s.threshold), capacity, backlog, days, signed, upheldClosed: closed * precision };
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
  L(`Each reviewer triages ${SIM.triagePerReviewer} flagged tenders and closes ${SIM.closePerReviewer} cases a month`, `كل مراجع يفرز ${SIM.triagePerReviewer} مناقصات مؤشَّرة ويُنجز ${SIM.closePerReviewer} ملفاً في الشهر`),
  L('About one flagged tender in four sent to triage becomes a case', 'نحو مناقصة واحدة من كل أربع مناقصات مؤشَّرة تُحال إلى الفرز تصبح ملفاً'),
  L(`Score distribution and upheld rates follow 2026 review outcomes across ${INDICATORS.length} indicators`, `توزيع الدرجات ونسب التأييد وفق نتائج المراجعة لعام 2026 على ${INDICATORS.length} مؤشراً`),
  L(`${AWARDS_AT_RISK} awards scoring 70 or above reach signature in 12 weeks`, `${AWARDS_AT_RISK} إحالة بدرجة 70 فأكثر تبلغ التوقيع خلال 12 أسبوعاً`),
  L('Awards pending signature are reviewed ahead of other cases', 'الإحالات بانتظار التوقيع تُراجَع قبل غيرها من الملفات'),
];

/* ───────────────────────── Data coverage ─────────────────────────
 * The share of each ministry's record types that arrive, read from the Data sources page. A ministry that sends
 * under 70% is compared on partial data: its index is shown, and marked as not comparable with the others. */

export const COVERAGE_FLOOR = 0.7;
export const coverageById = (id: string) => {
  const c = COVERAGE.find((x) => x.ministry === id);
  return c ? coverageOf(c.feeds) : 1;
};
export const isPartial = (id: string) => coverageById(id) < COVERAGE_FLOOR;
export const PARTIAL_MINISTRIES = MINISTRIES.filter((m) => isPartial(m.id));
/**
 * A ministry's place by risk index among the ministries it can fairly be compared with: all those with enough
 * data, or, like for like, those that buy similar things. A ministry on partial data is not ranked.
 */
export function riskRank(id: string, peer = false): { rank: number; of: number } | null {
  if (isPartial(id)) return null;
  const pool = MINISTRIES.filter((m) => !isPartial(m.id) && (!peer || peerOf(m.id) === peerOf(id))).sort((a, b) => b.risk - a.risk);
  return { rank: pool.findIndex((m) => m.id === id) + 1, of: pool.length };
}
export const RANKED_COUNT = MINISTRIES.length - MINISTRIES.filter((m) => isPartial(m.id)).length;
/** How the index is built, said where it is shown. Weights are illustrative. */
export const INDEX_WEIGHTS = [
  { k: L('Indicator rate', 'معدّل تسجيل المؤشرات'), w: 40 },
  { k: L('Share of value flagged', 'حصة القيمة المؤشَّرة'), w: 35 },
  { k: L('Competition: single bid, bidders, direct awards', 'المنافسة: العطاء الواحد وعدد مقدّمي العطاءات والدعوات المباشرة'), w: 25 },
];
/** "Education, Communications, Agriculture and Industry & Minerals" */
export const PARTIAL_NAMES = (() => {
  const n = PARTIAL_MINISTRIES.map((m) => m.short);
  return n.length > 1 ? `${n.slice(0, -1).join(L(', ', '، '))} ${L('and', 'و')}${L(' ', '')}${n[n.length - 1]}` : (n[0] ?? '');
})();

/* ───────────────────────── Weekly brief ─────────────────────────
 * What the brief in Analytics and the printed brief both say, so the two cannot disagree. Figures are drawn
 * at 10:48 on 9 December, the time on the app's clock; a decision the officer takes today is stated with its own time. */

type Rulings = Partial<Record<string, Ruling>>;
/** Estimated overpayment on the Basra recommendation: the recommended bid against the model benchmark. */
export const HERO_OVERPAY = Math.round((HERO.bids[0].price - HERO.benchmark) * 10) / 10;
const clock = (ms: number) => ({ d: dayMonth(ms), t: baghdadTime(new Date(ms)).time });

/** Where the signature decision stands, as one sentence. */
function holdSentence(rulings: Rulings): string {
  const r = rulings.pause;
  if (!r) return tr('A hold of 10 working days has been drafted and is pending officer approval.');
  const at = clock(r.at);
  if (r.verdict === 'returned') return tr('The drafted hold was sent back by the duty officer on {d} at {t}.', at);
  // an option taken in place of the hold is named as itself, never as an approved hold
  if (r.option === 'cancel') return tr('{n} was decided on {d} at {t}: the recommendation went to the ministry.', { ...at, n: decidedTitle(APPROVALS[0], r) });
  if (r.option === 'proceed') return tr('{n} was decided on {d} at {t}: the signature goes ahead and payment milestones are watched.', { ...at, n: decidedTitle(APPROVALS[0], r) });
  const ends = outcomeOf(APPROVALS[0], 'hold').next[0]?.when ?? '';
  return tr('A hold of 10 working days was approved on {d} at {t} and ends on {e}.', { ...at, e: ends });
}

/** Where the referral of the network findings stands, as one sentence, or nothing while it is undecided. */
function referSentence(rulings: Rulings): string {
  const r = rulings.refer;
  if (!r) return '';
  const at = clock(r.at);
  if (r.verdict === 'returned') return tr('The drafted referral of the network findings was sent back on {d} at {t}.', at);
  return tr('The referral of the network findings was approved on {d} at {t} and awaits the signature of the head of oversight.', at);
}

/** The paragraphs of the summary; the monitored and flagged totals are in the tiles above it. */
export function briefParas(rulings: Rulings): string[] {
  const refer = referSentence(rulings);
  return [
    `${tr('Highest priority: a recommended award of **{v}** for substations at the Ministry of Electricity, with an estimated overpayment of **{o}**. The objection period closes on 13 December.', { v: iqd(HERO.bids[0].price), o: iqd(HERO_OVERPAY) })} ${holdSentence(rulings)}${refer ? ` ${refer}` : ''}`,
    tr('The single-bid rate is rising at Transport and Electricity. Education and Higher Education continue to improve as more purchasing moves to open tender.'),
  ];
}

export type BriefDecision = {
  caseId: string;
  /** the case view the decision is taken in, where there is one */
  view?: string;
  tender: string;
  ministry: string;
  title: string;
  basis: string;
  /** what is asked */
  ask: string;
  /** the option the review recommends */
  rec: string;
  owner: string;
  due: string;
  /** the approval the officer can rule on today */
  approval?: string;
  /** what the decision is about, for its name once an option other than the one asked is chosen */
  subject?: string;
  /** a case that carries more than one proposed action says so */
  actions?: string;
};
const owner = (caseId: string, role: string) => `${REGISTER.find((c) => c.id === caseId)?.owner ?? ''}${L(', ', '، ')}${role}`;
const ROLE = { duty: L('duty officer', 'الموظف المناوب'), officer: L('case officer', 'موظف الملف') };
const HOLD = APPROVALS[0].options?.find((o) => o.rec);
/** Cases with a decision due, soonest first. A decision is due when the objection period closes, the last day it can still change the award. */
export const BRIEF_DECISIONS: BriefDecision[] = [
  {
    caseId: 'IQ-2026-0409', tender: 'MOH-2026-T-1162', ministry: 'moh',
    title: tr('Re-benchmark imaging prices before signature'),
    basis: L('IQD 64.2 bn · unit prices 42% above comparable contracts', '64.2 مليار د.ع · أسعار الوحدات أعلى بـ42% من العقود المماثلة'),
    ask: L('Decide whether to sign at the bid prices', 'البتّ في التوقيع بالأسعار المقدَّمة'),
    rec: L('Re-benchmark, then negotiate the price', 'إعادة مقارنة الأسعار ثم التفاوض عليها'),
    owner: owner('IQ-2026-0409', ROLE.officer),
    due: L('10 Dec', '10 كانون الأول'),
  },
  {
    caseId: HERO.caseId, view: 'decisions', tender: HERO_ID, ministry: 'moe', approval: 'pause',
    title: L('Hold the signature on Basra North substations', 'التريّث في توقيع عقد محطات شمال البصرة'),
    subject: L('Basra North substations', 'محطات شمال البصرة'),
    actions: L('3 proposed actions: hold, committee letter, referral', '3 إجراءات مقترحة: التريّث، وكتاب إلى اللجنة، ورفع إلى هيئة النزاهة'),
    basis: L(`IQD 186.4 bn recommended · estimated overpayment IQD ${HERO_OVERPAY} bn`, `186.4 مليار د.ع موصى بإحالتها · زيادة تقديرية في السعر ${HERO_OVERPAY} مليار د.ع`),
    ask: L('Approve a hold on the 14 Dec signature', 'الموافقة على التريّث في توقيع 14 كانون الأول'),
    rec: HOLD ? `${HOLD.k} · ${HOLD.name}` : '',
    owner: owner(HERO.caseId, ROLE.duty),
    due: L('13 Dec', '13 كانون الأول'),
  },
  {
    caseId: 'IQ-2026-0358', tender: 'MOED-2026-P-2209', ministry: 'moed',
    title: L('Stop split orders for school furniture', 'إيقاف تجزئة أوامر شراء الأثاث المدرسي'),
    basis: L('IQD 12.8 bn · 23 orders just under the IQD 560 million approval ceiling', '12.8 مليار د.ع · 23 أمر شراء دون سقف الصلاحية البالغ 560 مليون د.ع بقليل'),
    ask: L('Decide whether to pause orders on this line', 'البتّ في إيقاف الأوامر على هذا الباب'),
    rec: L('Pause further orders during the review', 'إيقاف الأوامر الجديدة خلال المراجعة'),
    owner: owner('IQ-2026-0358', ROLE.officer),
    due: L('17 Dec', '17 كانون الأول'),
  },
];

/**
 * How a decision stands once the officer has ruled on it today; null while it is still open. An option taken in
 * place of the one asked gives the decision its own name, so a cancellation never reads as an approved hold.
 */
export function decisionStatus(d: BriefDecision, rulings: Rulings): { approved: boolean; label: string; verb: string; when: string; day: string; time: string; what?: string; title: string; rec?: boolean } | null {
  const r = d.approval ? rulings[d.approval] : undefined;
  if (!r) return null;
  const at = clock(r.at);
  const when = `${at.d}${L(', ', '، ')}${at.t}`;
  if (r.verdict === 'returned') return { approved: false, label: tr('Sent back {w}', { w: when }), verb: tr('Sent back'), when, day: at.d, time: at.t, title: d.title };
  const a = APPROVALS.find((x) => x.id === d.approval);
  const o = a ? outcomeOf(a, r.option) : undefined;
  const instead = a?.options?.find((x) => x.id === r.option)?.instead;
  const title = a && instead ? `${decidedTitle(a, r)}${L(': ', ': ')}${d.subject ?? ''}` : d.title;
  const rec = a?.options?.find((x) => x.id === r.option)?.rec;
  return { approved: true, label: tr('Decided {w}', { w: when }), verb: tr('Decided'), when, day: at.d, time: at.t, what: o?.name ? `${o.k} · ${o.name}` : undefined, title, rec };
}
/** Of the proposed actions on the Basra case, how many are decided today. */
export const actionsDecided = (rulings: Rulings) => APPROVALS.filter((a) => rulings[a.id]).length;

/** What moved in the week, against the week before, with what the officer has done in the session added. */
export function weekMoves(s: { rulings: Rulings; holds: Partial<Record<string, Hold>> }): { k: string; v: number; last: number }[] {
  const held = heroStanding(s.rulings).held ? 1 : 0;
  const payments = Object.values(s.holds).filter(Boolean).length;
  // a referral approved today waits for the head of oversight's signature: it reaches the Commission once signed
  const referred = 0;
  return [
    { k: tr('New flagged tenders'), v: WEEK_MOVES.flagged[0], last: WEEK_MOVES.flagged[1] },
    { k: tr('Cases opened'), v: WEEK_MOVES.cases[0], last: WEEK_MOVES.cases[1] },
    { k: tr('Awards held'), v: WEEK_MOVES.awardsHeld[0] + held, last: WEEK_MOVES.awardsHeld[1] },
    { k: tr('Payments held'), v: WEEK_MOVES.paymentsHeld[0] + payments, last: WEEK_MOVES.paymentsHeld[1] },
    { k: tr('Files referred to the Commission of Integrity'), v: WEEK_MOVES.referred[0] + referred, last: WEEK_MOVES.referred[1] },
  ];
}

/** The figures are drawn at 10:48, the app's clock. A decision taken today moves the stamp to that decision's time. */
const DRAWN = baghdad(12, 9, 10, 48);
export function briefAsOf(s: { rulings: Rulings; holds: Partial<Record<string, Hold>> }): string {
  const times = [...Object.values(s.rulings), ...Object.values(s.holds)].map((x) => x?.at ?? 0);
  return stamp(Math.max(DRAWN, ...times));
}
/** High-risk awards still pending signature, and their value, once a hold approved today is taken out. */
export function pendingAwards(rulings: Rulings): { n: number; value: number; held: boolean } {
  const held = heroStanding(rulings).held;
  return { n: TOTALS.pausable - (held ? 1 : 0), value: TOTALS.pausableValue - (held ? HERO.bids[0].price : 0), held };
}
/** The brief is drafted by an automated writer and checked by a named officer: both are credited by role. */
export const BRIEF_CREDIT = { drafted: L('Case Writer (automated)', 'محرّر الملف (صياغة آلية)'), checked: tr('R. A., duty officer') };
