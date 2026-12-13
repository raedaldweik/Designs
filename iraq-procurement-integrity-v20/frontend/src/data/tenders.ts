import { BOOT } from '../lib/api';
import type { Severity } from '../lib/format';
import { sevOf } from '../lib/format';
import { L } from '../lib/i18n';
import { baghdad } from '../lib/now';
import { T1162 } from './imaging';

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
  /** the price against similar purchases, adjusted for region and date: 100 is their median */
  price: number;
};

const T = (
  n: number, id: string, title: string, ministry: string, gov: string, place: string, lon: number, lat: number, value: number, score: number,
  flags: string[], lead: string, stage: string, mins: number, preSignature = false,
): Tender => ({ n, id, title, ministry, gov, place, lon, lat, value, score, sev: sevOf(score), flags, lead, stage, mins, preSignature, price: PRICE_INDEX[n] });

/**
 * Each sample tender's price against similar purchases (100 is their median), from the price benchmark: unit prices
 * set against past contract lines for the same items, adjusted for region and date. The first two are the price
 * outliers the files show; the fibre contract was signed far below the usual range.
 */
const PRICE_INDEX: Record<number, number> = { 1: 131, 2: 142, 3: 104, 4: 108, 5: 103, 6: 109, 7: 111, 8: 107, 9: 97, 10: 82, 11: 112, 12: 104 };
/** The usual range of similar purchases (10th to 90th percentile), as an index of their median. */
export const PRICE_RANGE = { lo: 88, hi: 113 };
/** Where a price sits against the usual range. */
export type PriceBand = 'far' | 'above' | 'within' | 'below';
export const priceBand = (v: number): PriceBand => (v > PRICE_RANGE.hi + 7 ? 'far' : v > PRICE_RANGE.hi ? 'above' : v < PRICE_RANGE.lo ? 'below' : 'within');
export const PRICE_BAND_LABEL: Record<PriceBand, string> = {
  far: L('Far above the usual range', 'أعلى كثيراً من المدى المعتاد'),
  above: L('Above the usual range', 'أعلى من المدى المعتاد'),
  within: L('Within the usual range', 'ضمن المدى المعتاد'),
  below: L('Below the usual range', 'أدنى من المدى المعتاد'),
};
/** Past contract price lines the benchmark compares against, all ministries, 2019 to 2026. */
export const PRICE_LINES_PAST = L('2.1 million', '2.1 مليون');

export const HERO_ID = 'MOE-2026-T-0417';

export const TENDERS: Tender[] = [
  T(1, HERO_ID, L('132 kV GIS substations, Basra North · Package 4', 'محطات ثانوية غازية 132 ك.ف، شمال البصرة · الحزمة الرابعة'), 'moe', 'IQ.BA', L('Basra North', 'شمال البصرة'), 47.62, 30.72, 186.4, 94,
    ['spec', 'linked', 'cover', 'price', 'window', 'newco'], L('Specification fits one model; two rival bidders share a director', 'المواصفة تنطبق على طراز واحد، ومتنافسان يشتركان في مدير مفوّض'), L('Award recommended', 'أُوصي بالإحالة'), 38, true),
  T(2, T1162.id, T1162.title, 'moh', 'IQ.BG', T1162.where, 44.37, 33.31, T1162.bid, T1162.score,
    ['price', 'single', 'spec'], L('Unit prices 42% above comparable contracts', 'أسعار الوحدات أعلى بنسبة 42% من العقود المماثلة'), L('Award recommended', 'أُوصي بالإحالة'), 126, true),
  T(3, 'MOCH-2025-C-0731', L('Mosul to Duhok highway rehabilitation · Section 3', 'تأهيل طريق الموصل – دهوك · المقطع الثالث'), 'moch', 'IQ.NI', L('Mosul', 'الموصل'), 43.13, 36.34, 97.5, 86,
    ['amend', 'lowball', 'extend'], L('Value up 38% through five variation orders', 'ارتفعت القيمة 38% عبر خمسة أوامر تغيير'), L('In delivery', 'قيد التنفيذ'), 204),
  T(4, 'MOT-2026-D-0214', L('Maintenance dredging, Umm Qasr approach channel', 'حفر وصيانة القناة الملاحية لميناء أم قصر'), 'mot', 'IQ.BA', L('Umm Qasr', 'أم قصر'), 47.93, 30.03, 41.0, 81,
    ['direct', 'single', 'prepay'], L('Fourth consecutive direct award to one contractor', 'رابع دعوة مباشرة على التوالي للمقاول نفسه'), L('Contract signed', 'وُقّع العقد'), 318),
  T(5, 'MOED-2026-P-2209', L('School furniture for 14 education directorates', 'أثاث مدرسي لأربع عشرة مديرية تربية'), 'moed', 'IQ.KA', L('Karbala', 'كربلاء'), 44.02, 32.62, 12.8, 79,
    ['split', 'linked'], L('23 orders placed just under the approval threshold', '23 أمر شراء بقيمة تقل قليلاً عن سقف الصلاحية'), L('Ordering', 'قيد الشراء'), 402),
  T(6, 'MOWR-2026-T-0388', L('Pumping station rehabilitation, Dhi Qar', 'تأهيل محطات الضخ في ذي قار'), 'mowr', 'IQ.DQ', L('Nasiriyah', 'الناصرية'), 46.26, 31.04, 28.3, 77,
    ['rotation', 'cover'], L('4 firms have taken turns winning 4 awards; this 5th tender is in evaluation', '4 شركات تناوبت على الفوز بـ4 إحالات، وهذه المناقصة الخامسة قيد التحليل'), L('Evaluation', 'قيد التحليل'), 515, true),
  T(7, 'MOTR-2026-T-0096', L('Flour milling and transport, public distribution', 'طحن ونقل الطحين لنظام البطاقة التموينية'), 'motr', 'IQ.BB', L('Hillah', 'الحلة'), 44.43, 32.48, 33.6, 74,
    ['coi', 'window'], L('A committee member is linked to the lead bidder', 'عضو في لجنة تحليل وتقييم العطاءات تربطه صلة بمقدّم العطاء الأول'), L('Evaluation', 'قيد التحليل'), 760, true),
  T(8, 'MOO-2026-T-0553', L('Pipeline corrosion inspection services', 'خدمات فحص تآكل الأنابيب'), 'moo', 'IQ.TS', L('Kirkuk', 'كركوك'), 44.39, 35.47, 22.1, 71,
    ['late', 'single'], L('Winning bid logged 3 h 40 min after closing', 'سُجّل العطاء الفائز بعد الغلق بثلاث ساعات و40 دقيقة'), L('Award recommended', 'أُوصي بالإحالة'), 1130, true),
  T(9, 'MOHE-2026-T-0127', L('University dormitories, Najaf', 'أقسام داخلية جامعية، النجف'), 'mohe', 'IQ.NA', L('Najaf', 'النجف'), 44.34, 32.0, 18.9, 69,
    ['debar', 'newco'], L('Winner matches a debarred firm under a variant name', 'الشركة الفائزة تطابق شركة مدرجة في القائمة السوداء باسم مختلف'), L('Award recommended', 'أُوصي بالإحالة'), 1480, true),
  T(10, 'MOC-2025-C-0342', L('Fibre backbone extension, western corridor', 'توسعة شبكة الكابل الضوئي، المحور الغربي'), 'moc', 'IQ.AN', L('Ramadi', 'الرمادي'), 43.3, 33.43, 26.7, 66,
    ['lowball', 'amend'], L('Bid 36% below estimate, then three amendments', 'عطاء أقل من الكلفة التخمينية بنسبة 36% ثم ثلاثة ملاحق'), L('In delivery', 'قيد التنفيذ'), 2210),
  T(11, 'MOCH-2026-T-0592', L('Compact water treatment units for rural Maysan', 'وحدات تصفية مياه مدمجة لقرى ميسان'), 'moch', 'IQ.MA', L('Amarah', 'العمارة'), 47.15, 31.84, 11.6, 62,
    ['withdraw', 'window'], L('The lowest bidder withdrew; the next bid, 14% higher, is recommended', 'انسحب صاحب أوطأ عطاء، وأُوصي بالعطاء التالي الأعلى بنسبة 14%'), L('Award recommended', 'أُوصي بالإحالة'), 412, true),
  T(12, 'MOIM-2026-T-0071', L('Spare parts for the fertiliser plant', 'مواد احتياطية لمعمل الأسمدة'), 'moim', 'IQ.BA', L('Khor Al-Zubair', 'خور الزبير'), 47.72, 30.2, 14.2, 58,
    ['spec'], L('Specification revised after bids were opened', 'عُدّلت المواصفة بعد فتح العطاءات'), L('Evaluation', 'قيد التحليل'), 4100, true),
];
export const tenderById = (id: string) => TENDERS.find((t) => t.id === id);

/**
 * Where a tender with indicators sits in the process: before award, before signature, or in delivery.
 * The three groups add up to the 1,204 tenders with indicators and IQD 3,920 bn in TOTALS.
 */
export type StageGroup = 'open' | 'award' | 'signed';
export const STAGE_SPLIT: { id: StageGroup; label: string; can: string; n: number; value: number }[] = [
  { id: 'open', label: L('Tendering and evaluation', 'الإعلان والتحليل'), can: L('Review before award', 'مراجعة قبل الإحالة'), n: 434, value: 1150 },
  { id: 'award', label: L('Awarded, pending signature', 'أُحيلت وبانتظار التوقيع'), can: L('Review before signature', 'مراجعة قبل التوقيع'), n: 71, value: 890 },
  { id: 'signed', label: L('Contract in delivery', 'عقود قيد التنفيذ'), can: L('Delivery monitoring', 'متابعة التنفيذ'), n: 699, value: 1880 },
];
/**
 * The same three stages for the tenders scoring 70 or above, the high-risk band the Overview counts.
 * The award row is the Overview's "High-risk awards pending signature" (TOTALS.pausable, TOTALS.pausableValue).
 */
for (const s of STAGE_SPLIT) Object.assign(s, BOOT?.stageSplit[s.id] ?? {});
export const HIGH_SCORE = 70;
export const STAGE_SPLIT_HIGH: Record<StageGroup, { n: number; value: number }> = {
  open: { n: 118, value: 471 },
  award: { n: 23, value: 612 },
  signed: { n: 164, value: 806 },
};
Object.assign(STAGE_SPLIT_HIGH, BOOT?.stageSplitHigh ?? {});
const GROUP: Record<number, StageGroup> = { 1: 'award', 2: 'award', 3: 'signed', 4: 'signed', 5: 'signed', 6: 'open', 7: 'open', 8: 'award', 9: 'award', 10: 'signed', 11: 'award', 12: 'open' };
export const stageGroup = (t: Tender): StageGroup => GROUP[t.n];
/** The next date or fact that matters for each sample tender. */
const NEXT: Record<number, string> = {
  1: L('Objection period closes in 4 days', 'مدة الاعتراض تنتهي خلال 4 أيام'),
  2: L('Signature due in 6 days', 'التوقيع خلال 6 أيام'),
  3: L('Five variation orders so far', 'خمسة أوامر تغيير حتى الآن'),
  4: L('Signed in October', 'وُقّع في تشرين الأول'),
  5: L('23 orders already placed', '23 أمر شراء صدرت'),
  6: L('Evaluation report due in 11 days', 'محضر التحليل خلال 11 يوماً'),
  7: L('Evaluation report due in 8 days', 'محضر التحليل خلال 8 أيام'),
  8: L('Signature due in 14 days', 'التوقيع خلال 14 يوماً'),
  9: L('Signature due in 12 days', 'التوقيع خلال 12 يوماً'),
  10: L('Three amendments so far', 'ثلاثة ملاحق حتى الآن'),
  11: L('Signature due in 19 days', 'التوقيع خلال 19 يوماً'),
  12: L('Evaluation under way', 'التحليل جارٍ'),
};
export const nextStep = (t: Tender) => NEXT[t.n];

export const SEV_COUNTS = (['critical', 'high', 'medium', 'low'] as Severity[]).map((s) => ({ sev: s, n: TENDERS.filter((t) => t.sev === s).length }));

/* ───────────────────────── The hero file ───────────────────────── */

export const HERO = {
  /** the title as it appears on the Arabic tender document */
  ar: 'تجهيز ونصب محطات ثانوية غازية 132 ك.ف — شمال البصرة / الحزمة الرابعة',
  /** the same title in the other language, shown under the headline */
  alt: L('تجهيز ونصب محطات ثانوية غازية 132 ك.ف — شمال البصرة / الحزمة الرابعة', 'Supply and installation of 132 kV GIS substations — Basra North / Package 4'),
  method: L('Open tender', 'مناقصة عامة'),
  estimate: 148.0, // ministry cost estimate, IQD bn
  benchmark: 142.3, // model benchmark for comparable scope, IQD bn
  signature: L('14 Dec', '14 كانون الأول'),
  /** the objection period closes with office hours on Sunday 13 December (Friday and Saturday are the weekend); the demonstration's clock starts on the Wednesday before */
  deadline: baghdad(12, 13, 15, 0),
  base: 12, // score before any indicator fires
  drivers: [
    { id: 'spec', pts: 19, note: L('Clauses 4.2.3 and 4.2.4 admit a single model', 'الفقرتان 4.2.3 و4.2.4 لا تقبلان إلا طرازاً واحداً') },
    { id: 'linked', pts: 18, note: L('Winner and second bidder share a director and an address', 'الفائز وصاحب العطاء الثاني يشتركان في المدير المفوّض والعنوان') },
    { id: 'cover', pts: 16, note: L('Line-item prices move in lockstep, r\u00a0=\u00a00.998', 'أسعار الفقرات تتحرك معاً، معامل الارتباط\u00a00.998') },
    { id: 'price', pts: 13, note: L('31% above 12 comparable substations', 'أعلى بنسبة 31% من 12 محطة مماثلة') },
    { id: 'window', pts: 9, note: L('9 days to bid; comparable tenders allow 34', '9 أيام للتقديم، والمعتاد في المناقصات المماثلة 34') },
    { id: 'newco', pts: 7, note: L('Winner registered five months before the notice', 'سُجّلت الشركة الفائزة قبل الإعلان بخمسة أشهر') },
  ],
  timeline: [
    { at: L('18 Aug', '18 آب'), label: L('Plan approved', 'إقرار الخطة'), day: 0 },
    { at: L('02 Nov', '2 تشرين الثاني'), label: L('Notice published', 'نشر الإعلان'), day: 76 },
    { at: L('11 Nov', '11 تشرين الثاني'), label: L('Bids closed and opened', 'غلق المناقصة وفتح العطاءات'), day: 85, flag: 'window', flagText: L('9 days to bid', '9 أيام للتقديم') },
    { at: L('12 Nov', '12 تشرين الثاني'), label: L('Evaluation signed', 'توقيع محضر التحليل'), day: 86, flag: 'cover', flagText: L('Evaluated in 1 day', 'تحليل في يوم واحد') },
    { at: L('06 Dec', '6 كانون الأول'), label: L('Award recommended', 'التوصية بالإحالة'), day: 110, flag: 'price', flagText: L('31% over benchmark', 'أعلى من السعر المرجعي بـ31%'), atNode: true },
    { at: L('13 Dec', '13 كانون الأول'), label: L('Objection period closes', 'انتهاء مدة الاعتراض'), day: 117, now: true },
    { at: L('14 Dec', '14 كانون الأول'), label: L('Signature planned', 'موعد التوقيع'), day: 118, future: true },
  ],
  norms: [
    { label: L('Days to bid', 'أيام التقديم'), here: 9, norm: 34, unit: 'd', highIsWorse: false },
    { label: L('Days to evaluate', 'أيام التحليل'), here: 1, norm: 21, unit: 'd', highIsWorse: false },
    { label: L('Bids received', 'العطاءات المستلمة'), here: 3, norm: 6.2, unit: '', highIsWorse: false },
    { label: L('Price against benchmark', 'السعر مقابل المرجعي'), here: 131, norm: 100, unit: '%', highIsWorse: true },
  ],
  bids: [
    { id: 'A', name: L('Zaqurah Power Engineering', 'زقورة لهندسة الطاقة'), alt: L('زقورة لهندسة الطاقة', 'Zaqurah Power Engineering'), price: 186.4, tech: 91, registered: L('Jun 2026', 'حزيران 2026'), fresh: true, win: true, result: L('Recommended', 'موصى بها'), notes: [L('New company', 'شركة حديثة'), L('Shares director and address with B', 'مدير مفوّض وعنوان مشتركان مع (ب)')] },
    { id: 'B', name: L('Sawari Al-Khaleej Contracting', 'صواري الخليج للمقاولات'), alt: L('صواري الخليج للمقاولات', 'Sawari Al-Khaleej Contracting'), price: 195.5, tech: 78, registered: L('Mar 2019', 'آذار 2019'), fresh: false, win: false, result: L('Second', 'الثاني'), notes: [L('Shares director and address with A', 'مدير مفوّض وعنوان مشتركان مع (أ)'), L('Shares phone number with C', 'رقم هاتف مشترك مع (ج)')] },
    { id: 'C', name: L('Barq Al-Janoub Electrical', 'برق الجنوب الكهربائية'), alt: L('برق الجنوب الكهربائية', 'Barq Al-Janoub Electrical'), price: 195.9, tech: 74, registered: L('Sep 2017', 'أيلول 2017'), fresh: false, win: false, result: L('Third', 'الثالث'), notes: [L('Shares phone number with B', 'رقم هاتف مشترك مع (ب)')] },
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

/**
 * The price benchmark of the recommended bid, line by line: each of its 212 bill-of-quantities lines against the
 * same item in past contracts (2.1 million price lines, adjusted for region and date). `ratio` is the bid's unit
 * price over the median of those past prices. The named lines carry their figures; the rest are generated, steady
 * from load to load, and scaled so that all lines add up to the bid of IQD 186.4 bn.
 */
export type PriceLine = {
  n: number; // line number in the bill of quantities
  item?: string;
  qty?: string;
  unit?: number; // bid unit price, IQD m
  median?: number; // median unit price of similar purchases, IQD m
  past?: number; // past price lines the item was compared with
  ratio: number;
  value: number; // line value in the bid, IQD bn
  jy: number; // 0–1, where the dot sits across the strip
};
/** The usual range of similar purchases for one line (10th to 90th percentile), and where "far above" begins. */
export const LINE_RANGE = { lo: 0.88, hi: 1.13, far: 1.2 };

const NAMED: { n: number; item: string; qty: string; q: number; unit: number; median: number; past: number }[] = [
  { n: 12, item: L('132 kV GIS bay, complete', 'خلية GIS جهد 132 ك.ف، كاملة'), qty: L('28 bays', '28 خلية'), q: 28, unit: 2350, median: 1640, past: 186 },
  { n: 57, item: L('Protection and control panel', 'لوحة حماية وسيطرة'), qty: L('36 panels', '36 لوحة'), q: 36, unit: 118, median: 84, past: 1140 },
  { n: 88, item: L('132 kV XLPE cable, per km', 'قابلو 132 ك.ف معزول XLPE، لكل كم'), qty: L('14 km', '14 كم'), q: 14, unit: 620, median: 470, past: 412 },
  { n: 31, item: L('Power transformer 132/33 kV, 63 MVA', 'محوّلة قدرة 132/33 ك.ف، 63 م.ف.أ'), qty: L('8 units', '8 وحدات'), q: 8, unit: 3100, median: 2380, past: 96 },
  { n: 19, item: L('Gas-insulated busbar duct, per metre', 'مجرى قضبان معزول بالغاز، لكل متر'), qty: L('160 m', '160 م'), q: 160, unit: 21.5, median: 16.8, past: 73 },
  { n: 64, item: L('33 kV switchgear panel', 'لوحة مفاتيح 33 ك.ف'), qty: L('48 panels', '48 لوحة'), q: 48, unit: 71, median: 65, past: 2310 },
  { n: 140, item: L('Earthing grid, per substation', 'شبكة التأريض، لكل محطة'), qty: L('4 grids', '4 شبكات'), q: 4, unit: 410, median: 395, past: 538 },
  { n: 171, item: L('Control building, civil works, per m²', 'مبنى السيطرة، أعمال مدنية، لكل م²'), qty: L('3,600 m²', '3,600 م²'), q: 3600, unit: 0.92, median: 0.95, past: 6420 },
];

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPriceLines(): PriceLine[] {
  const r = seeded(2126);
  const named = new Map(NAMED.map((x) => [x.n, x]));
  const out: PriceLine[] = [];
  // 18 more lines far above the usual range, spread through the bill; the rest sit around the median
  const farAt = new Set<number>();
  while (farAt.size < 18) {
    const n = 1 + Math.floor(r() * HERO.lineItems);
    if (!named.has(n)) farAt.add(n);
  }
  let rest = 0;
  for (let n = 1; n <= HERO.lineItems; n++) {
    const x = named.get(n);
    if (x) {
      out.push({ n, item: x.item, qty: x.qty, unit: x.unit, median: x.median, past: x.past, ratio: x.unit / x.median, value: (x.q * x.unit) / 1000, jy: r() });
      continue;
    }
    if (farAt.has(n)) {
      out.push({ n, ratio: 1.22 + r() * 0.15, value: 0.12 + r() * 0.33, jy: r() });
      continue;
    }
    // roughly normal around +3%, a few lines below the range
    const z = (r() + r() + r() + r() - 2) * 1.7;
    const w = 0.04 + Math.pow(r(), 2.2) * 1.4;
    rest += w;
    out.push({ n, ratio: Math.min(1.19, Math.max(0.8, 1.03 + z * 0.06)), value: w, jy: r() });
  }
  // the generated lines take whatever the named and far lines leave of the bid
  const fixed = out.reduce((a, l) => a + (l.item || l.ratio > LINE_RANGE.far ? l.value : 0), 0);
  const k = (HERO.bids[0].price - fixed) / rest;
  return out.map((l) => (l.item || l.ratio > LINE_RANGE.far ? l : { ...l, value: l.value * k }));
}
export const PRICE_LINES = buildPriceLines();
/** The lines far above the usual range, and what they come to above the median of similar purchases. */
export const PRICE_FAR = (() => {
  const far = PRICE_LINES.filter((l) => l.ratio > LINE_RANGE.far);
  return { n: far.length, above: far.reduce((a, l) => a + l.value * (1 - 1 / l.ratio), 0), lines: far };
})();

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

/** Latest signals on the sample. Each names the record it is about, so it can open it. */
export type SignalTarget = { kind: 'tender' | 'project' | 'network' | 'register'; id?: string };
export const SIGNALS: { text: string; mins: number; sev: Severity; to: SignalTarget }[] = [
  { text: L('Award recommendation for MOE-2026-T-0417 received; objection period closes Sunday', 'توصية بالإحالة: MOE-2026-T-0417 · الاعتراض حتى الأحد'), mins: 38, sev: 'critical', to: { kind: 'tender', id: HERO_ID } },
  { text: L('Fifth variation order filed and approved the same day on the Mosul to Duhok highway contract', 'أمر تغيير خامس قُدّم وأُقرّ في اليوم نفسه على عقد طريق الموصل – دهوك'), mins: 204, sev: 'high', to: { kind: 'tender', id: 'MOCH-2025-C-0731' } },
  { text: L('New company registration shares an address with three active bidders', 'شركة مسجّلة حديثاً تشترك في العنوان مع ثلاثة متنافسين'), mins: 251, sev: 'medium', to: { kind: 'network' } },
  { text: L('Withdrawal letter of the lowest bidder added to the Maysan water treatment file', 'أُضيف كتاب انسحاب صاحب أوطأ عطاء إلى ملف وحدات تصفية المياه في ميسان'), mins: 412, sev: 'medium', to: { kind: 'tender', id: 'MOCH-2026-T-0592' } },
  { text: L('Debarment list updated: 4 entities added, 1 name variant matched', 'تحديث القائمة السوداء: أُضيفت 4 جهات وطوبق اسم واحد مشابه'), mins: 655, sev: 'low', to: { kind: 'register' } },
];
