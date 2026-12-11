import { AR, L } from '../lib/i18n';
import { baghdad } from '../lib/now';

/** In Arabic a percentage after Arabic words keeps its sign after the digits only inside a left-to-right isolate. */
const iso = (ar: string) => ar.replace(/([−+-]?\d+(?:\.\d+)?%)/g, '\u2066$1\u2069');
const LP = (en: string, ar: string) => L(en, iso(ar));
export const isoPct = (s: string) => (AR ? iso(s) : s);

/**
 * Contracts in delivery and the payments claimed against them. Synthetic: contractors, amounts, dates
 * and progress figures are invented for the demonstration, and tie back to the sample tenders in tenders.ts.
 */

/** the four payment-stage checks, by the indicator that raises them (ids from indicators.ts) */
export type Check = 'prepay' | 'amend' | 'acct' | 'dupinv';
export const CHECKS: Check[] = ['prepay', 'amend', 'acct', 'dupinv'];

/** payment requests awaiting release with an indicator on them, this month. Sums to PAY.flagged and PAY.flaggedValue. */
export const CHECK_SPLIT: { id: Check; n: number; value: number }[] = [
  { id: 'prepay', n: 17, value: 96 },
  { id: 'amend', n: 11, value: 69 },
  { id: 'acct', n: 4, value: 38 },
  { id: 'dupinv', n: 6, value: 11 },
];
export const PAY = {
  screened: 4812, // payment requests screened in 2026
  flagged: CHECK_SPLIT.reduce((a, c) => a + c.n, 0), // 38
  flaggedValue: CHECK_SPLIT.reduce((a, c) => a + c.value, 0), // IQD 214 bn
  contracts: 699, // flagged contracts in delivery; equals the "Contract in delivery" stage in tenders.ts
  recovered: 57, // IQD bn withheld or recovered after review, 2026
  dueWeek: { n: 21, value: 118 }, // of the flagged requests, those due for release within 7 days
};

export type PayState = 'await' | 'review';
export const PAY_STATE: Record<PayState, string> = {
  await: L('Awaiting release', 'بانتظار الصرف'),
  review: L('Under review', 'قيد المراجعة'),
};

export type PayRow = {
  id: string;
  n: number; // number of the request under its contract
  title: string; // the contract
  contractId: string;
  ministry: string;
  place: string;
  supplier: string;
  amount: number; // IQD bn
  check: Check;
  why: string;
  due: string;
  state: PayState;
  /** the contract in CONTRACTS, where the sample has one */
  monitor?: string;
  /** a hold placed earlier this week by another officer: the request stays held until it is released */
  seed?: { by: string; at: number };
};
/** Days until each sample request is due for release; a request under officer review has no date. */
/** days to release from 9 Dec; none falls on the Friday–Saturday weekend */
export const DUE_IN: Record<string, number> = { 'PR-0418-06': 1, 'PR-0731-14': 5, 'PR-1127-03': 4, 'PR-0655-04': 6, 'PR-0214-02': 8, 'PR-0988-07': 4, 'PR-0771-09': 8 };
/** What the record shows for a request, beyond the one-line reason. */
export const PAY_FACTS: Record<string, { k: string; v: string }[]> = {
  'PR-1127-03': [
    { k: L('Account at signature', 'الحساب عند التوقيع'), v: L('Ending 3016, state bank, Amarah branch', 'ينتهي بـ 3016، مصرف حكومي، فرع العمارة') },
    { k: L('Account on this request', 'الحساب في هذه المعاملة'), v: L('Ending 9028, private bank, opened 15 Nov 2026', 'ينتهي بـ 9028، مصرف أهلي، فُتح في 15 تشرين الثاني 2026') },
    { k: L('Change asked for by', 'طالب التغيير'), v: L('The contractor, by letter of 6 Dec, signed by an authorised signatory added to the company file on 2 Dec', 'المتعاقد، بكتاب بتاريخ 6 كانون الأول، بتوقيع مخوَّل أُضيف إلى ملف الشركة في 2 كانون الأول') },
    { k: L('New holder confirmed', 'تأكيد صاحب الحساب الجديد'), v: L('Asked of the paying bank on 8 Dec · awaited', 'طُلب من المصرف الدافع في 8 كانون الأول · بالانتظار') },
  ],
  'PR-0418-06': [
    { k: L('Certified by', 'أيّده'), v: L('Resident engineer M. T., interim certificate 6 of 1 Dec 2026', 'المهندس المقيم م. ت.، الشهادة المرحلية 6 بتاريخ 1 كانون الأول 2026') },
    { k: L('Imagery', 'الصور الفضائية'), v: L('Public satellite pass of 10 Nov 2026, 10 m resolution, cloud-free over the site', 'مرور قمر صناعي علني في 10 تشرين الثاني 2026، دقة 10 م، بلا غيوم فوق الموقع') },
  ],
  'PR-1304-05': [
    { k: L('Account at signature', 'الحساب عند التوقيع'), v: L('Ending 2210, state bank, Diwaniyah branch', 'ينتهي بـ 2210، مصرف حكومي، فرع الديوانية') },
    { k: L('Account on this request', 'الحساب في هذه المعاملة'), v: L('Ending 7735, held by Tall Al-Hinta Milling', 'ينتهي بـ 7735، يعود لشركة تل الحنطة للمطاحن') },
  ],
};
/** Why a payment request is held. The officer chooses one and may add a note. */
export const HOLD_REASONS: Record<Check, string> = {
  prepay: L('Quantities are not supported by the site evidence', 'الكميات لا تسندها الأدلة الموقعية'),
  amend: L('The variation order needs review before payment', 'أمر التغيير يحتاج إلى مراجعة قبل الصرف'),
  acct: L('The payee account must be confirmed with the contractor', 'يجب التثبّت من حساب المستفيد مع المتعاقد'),
  dupinv: L('The invoice may already have been paid', 'القائمة التجارية ربما صُرفت سابقاً'),
};

const P = (id: string, n: number, title: string, contractId: string, ministry: string, place: string, supplier: string, amount: number, check: Check, why: string, due: string, state: PayState = 'await', monitor?: string, seed?: PayRow['seed']): PayRow =>
  ({ id, n, title, contractId, ministry, place, supplier, amount, check, why: isoPct(why), due, state, monitor, seed });
/** the officers who placed the holds already in the queue this week */
const BY = { sm: L('S. M.', 'س. م.'), hk: L('H. K.', 'ح. ك.'), zf: L('Z. F.', 'ز. ف.') };

export const FEATURED_PAY = 'PR-0418-06';

export const PAY_ROWS: PayRow[] = [
  P(FEATURED_PAY, 6, L('Sprinkler irrigation systems, Wasit', 'منظومات الري بالرش، واسط'), 'MOA-2026-C-0418', 'moa', L('Kut', 'الكوت'), L('Wadi Al-Saqi Irrigation', 'وادي الساقي للري'), 0.9, 'prepay',
    L('33 pivot units certified as installed; imagery of 10 November shows 13', 'أُيّد نصب 33 مرشّة محورية، والصور الفضائية بتاريخ 10 تشرين الثاني تُظهر 13'), L('Release due in 1 day', 'الصرف خلال يوم واحد'), 'await', 'MOA-2026-C-0418'),
  P('PR-0731-14', 14, L('Mosul to Duhok highway rehabilitation · Section 3', 'تأهيل طريق الموصل – دهوك · المقطع الثالث'), 'MOCH-2025-C-0731', 'moch', L('Mosul', 'الموصل'), L('Qantara Al-Shamal Roads', 'قنطرة الشمال للطرق'), 5.2, 'amend',
    L('Claimed against variation order 5 on the day the order was filed and approved', 'مطالبة على أمر التغيير الخامس في يوم تقديمه وإقراره'), L('Release due in 5 days', 'الصرف خلال 5 أيام'), 'await', 'MOCH-2025-C-0731'),
  P('PR-1127-03', 3, L('Compact water treatment units, Maysan', 'وحدات مجمّعة لتصفية الماء، ميسان'), 'MOWR-2026-C-1127', 'mowr', L('Amarah', 'العمارة'), L('Hor Al-Janoub Water Works', 'هور الجنوب لأعمال الماء'), 12.6, 'acct',
    L('Payee account changed 3 days before the request; the new account was opened in November', 'تغيّر حساب المستفيد قبل معاملة الصرف بثلاثة أيام، والحساب الجديد فُتح في تشرين الثاني'), L('Release due in 4 days', 'الصرف خلال 4 أيام'), 'await', 'MOWR-2026-C-1127'),
  P('PR-0655-04', 4, L('33 kV feeders, Maysan', 'مغذّيات 33 ك.ف، ميسان'), 'MOE-2025-C-0655', 'moe', L('Amarah', 'العمارة'), L('Barq Al-Janoub Electrical', 'برق الجنوب الكهربائية'), 6.9, 'prepay',
    L('55% of the value paid; acceptance certificates cover 38%', 'صُرف 55% من القيمة، ومحاضر الاستلام تغطي 38%'), L('Release due in 6 days', 'الصرف خلال 6 أيام')),
  P('PR-0214-02', 2, L('Maintenance dredging, Umm Qasr approach channel', 'حفر وصيانة القناة الملاحية لميناء أم قصر'), 'MOT-2026-D-0214', 'mot', L('Umm Qasr', 'أم قصر'), L('Marsa Al-Faw Marine Works', 'مرسى الفاو للأعمال البحرية'), 4.1, 'prepay',
    L('Second request 6 weeks after signature; the survey certifies 6% dredged', 'معاملة صرف ثانية بعد التوقيع بستة أسابيع، والمسح يؤيّد إنجاز 6% من الحفر'), L('Release due in 8 days', 'الصرف خلال 8 أيام'), 'await', 'MOT-2026-D-0214'),
  P('PR-0988-07', 7, L('Medical consumables framework, 2026', 'عقد إطاري للمستلزمات الطبية، 2026'), 'MOH-2026-C-0988', 'moh', L('Baghdad', 'بغداد'), L('Shams Sumer Medical Supplies', 'شمس سومر للتجهيزات الطبية'), 1.4, 'dupinv',
    L('Invoice 2217 matches a request paid in August: same amount and date', 'القائمة التجارية 2217 تطابق معاملة صُرفت في آب: المبلغ نفسه والتاريخ نفسه'), L('Release due in 4 days', 'الصرف خلال 4 أيام')),
  P('PR-0342-11', 11, L('Fibre backbone extension, western corridor', 'توسعة شبكة الكابل الضوئي، المحور الغربي'), 'MOC-2025-C-0342', 'moc', L('Ramadi', 'الرمادي'), L('Noor Al-Badiya Networks', 'نور البادية للشبكات'), 1.8, 'amend',
    L('Third amendment adds 34 km that the route survey does not list', 'الملحق الثالث يضيف 34 كم غير واردة في مسح المسار'), L('Officer review since 6 Dec', 'قيد مراجعة الموظف منذ 6 كانون الأول'), 'review', 'MOC-2025-C-0342'),
  P('PR-1304-05', 5, L('Grain silo rehabilitation, Diwaniyah', 'تأهيل سايلو الحبوب، الديوانية'), 'MOTR-2026-C-1304', 'motr', L('Diwaniyah', 'الديوانية'), L('Sanabil Babil Milling', 'سنابل بابل للمطاحن'), 3.3, 'acct',
    L('Payee account changed to one held by another supplier in the same group', 'تغيّر حساب المستفيد إلى حساب يعود لمجهّز آخر في المجموعة نفسها'), L('Officer review since 3 Dec', 'قيد مراجعة الموظف منذ 3 كانون الأول'), 'review'),
  P('PR-0771-09', 9, L('Street lighting, Karbala centre', 'إنارة الشوارع، مركز كربلاء'), 'MOCH-2026-C-0771', 'moch', L('Karbala', 'كربلاء'), L('Qibab Al-Noor Electrical', 'قباب النور للأعمال الكهربائية'), 0.7, 'dupinv',
    L('One delivery note is attached to two requests', 'محضر استلام واحد مرفق بمعاملتَي صرف'), L('Release due in 8 days', 'الصرف خلال 8 أيام')),
  // held earlier this week by other officers: the three "payments held" the Overview and the brief count
  P('PR-0389-04', 4, L('33 kV substations, Diyala', 'محطات ثانوية 33 ك.ف، ديالى'), 'MOE-2026-C-0389', 'moe', L('Baqubah', 'بعقوبة'), L('Hamrin Power Works', 'حمرين لأعمال الطاقة'), 5.6, 'acct',
    L('Payee account changed to one opened 9 days before the request', 'تغيّر حساب المستفيد إلى حساب فُتح قبل المعاملة بتسعة أيام'), L('Held since 8 Dec', 'قيد التريّث منذ 8 كانون الأول'), 'await', undefined, { by: BY.zf, at: baghdad(12, 8, 9, 15) }),
  P('PR-0526-07', 7, L('Ring road resurfacing, Kirkuk', 'إعادة تبليط الطريق الحلقي، كركوك'), 'MOCH-2026-C-0526', 'moch', L('Kirkuk', 'كركوك'), L('Jisr Kirkuk Contracting', 'جسر كركوك للمقاولات'), 3.7, 'amend',
    L('Claimed against variation order 2 before the order was approved', 'مطالبة على أمر التغيير الثاني قبل إقراره'), L('Held since 7 Dec', 'قيد التريّث منذ 7 كانون الأول'), 'await', undefined, { by: BY.hk, at: baghdad(12, 7, 11, 40) }),
  P('PR-0903-05', 5, L('Air handling units, Najaf teaching hospital', 'وحدات مناولة الهواء، مستشفى النجف التعليمي'), 'MOH-2025-C-0903', 'moh', L('Najaf', 'النجف'), L('Nasim Al-Najaf Engineering', 'نسيم النجف للهندسة'), 2.4, 'dupinv',
    L('Invoice 4410 repeats the number of an invoice paid in October', 'القائمة التجارية 4410 تكرّر رقم قائمة صُرفت في تشرين الأول'), L('Held since 6 Dec', 'قيد التريّث منذ 6 كانون الأول'), 'await', undefined, { by: BY.sm, at: baghdad(12, 6, 13, 5) }),
];
/** requests already held by other officers this week */
export const SEEDED_HOLDS = PAY_ROWS.filter((r) => r.seed).length;

/** The sample requests due soonest that nobody has held: what the Overview and the bell list as waiting on the officer. */
export const duePayments = (holds: Partial<Record<string, unknown>>, n = 2): PayRow[] =>
  PAY_ROWS.filter((r) => DUE_IN[r.id] != null && !holds[r.id]).sort((a, b) => DUE_IN[a.id] - DUE_IN[b.id]).slice(0, n);

/* ───────────────────────── The featured request: quantities checked four ways ───────────────────────── */

export const MATCH = {
  imagery: L('10 Nov', '10 تشرين الثاني'),
  /** per line: contract quantity, invoiced to date, certified on site, and counted in imagery where the item can be seen from above */
  lines: [
    { item: L('Centre-pivot units, 60 ha', 'مرشّات محورية، 60 هكتاراً'), unit: L('units', 'وحدة'), contract: 42, invoiced: 34, certified: 33, seen: 13 as number | null },
    { item: L('Pump houses, 75 kW sets', 'بيوت مضخات، مجموعات 75 كيلوواط'), unit: L('units', 'وحدة'), contract: 18, invoiced: 14, certified: 14, seen: 6 as number | null },
    { item: L('PVC main line', 'الخط الرئيس PVC'), unit: L('km', 'كم'), contract: 64, invoiced: 51, certified: 51, seen: null as number | null },
    { item: L('Control panels', 'لوحات السيطرة'), unit: L('units', 'وحدة'), contract: 18, invoiced: 14, certified: 14, seen: null as number | null },
  ],
  /** why the contract's certified share differs from the shares in this table: the four lines are 86% of the value, at about 79% each, and the rest is at 0, so 0.86 × 0.79 = 68% */
  byValue: LP(
    'By quantity, the four lines are certified at 78% to 80%. They make up 86% of the contract value. Land preparation, commissioning and training make up the other 14% and have not started, so certified progress across the whole contract value is 68%.',
    'بحسب الكمية، أُيّد إنجاز الفقرات الأربع بنسب بين 78% و80%، وهي تمثّل 86% من قيمة العقد. أما تهيئة الأرض والتشغيل والتدريب فتمثّل 14% الباقية ولم يبدأ أيٌّ منها، لذا فالإنجاز المؤيَّد من قيمة العقد كلها 68%.',
  ),
  /** the same, said under the progress bars */
  certNote: LP(
    'Certified 68% is weighted by value across the whole contract. The four lines in the quantity check below, 86% of the value, stand at 78% to 80%; the other 14% has not started.',
    'الإنجاز المؤيَّد 68% موزون بالقيمة على العقد كله. الفقرات الأربع في تدقيق الكميات أدناه، وهي 86% من القيمة، أُيّدت بنسب بين 78% و80%، أما 14% الباقية فلم تبدأ.',
  ),
  checks: [
    { ok: true, text: L('Invoice number not used before', 'رقم القائمة التجارية غير مستخدم سابقاً') },
    { ok: true, text: L('Payee account unchanged since signature', 'حساب المستفيد لم يتغيّر منذ التوقيع') },
    { ok: false, text: L('Invoiced quantity exceeds certified quantity on 1 line', 'الكمية في القائمة التجارية تزيد على الكمية المؤيَّدة في فقرة واحدة') },
    { ok: false, text: L('Certified quantities are not supported by imagery on 2 lines', 'الكميات المؤيَّدة لا تسندها الصور الفضائية في فقرتين') },
  ],
};

/** The imagery the quantity check rests on, set against the certificate it is read with: 10 Nov against 1 Dec. */
export const IMAGERY_AGE = {
  imagery: L('10 Nov 2026', '10 تشرين الثاني 2026'),
  certificate: L('1 Dec 2026', '1 كانون الأول 2026'),
  resolution: 10, // metres per pixel
  days: 21,
  /** what a newer pass is asked for: a demonstration action */
  ask: L('A pass at 0.5 m or finer over the site', 'مرور بدقة 0.5 م أو أفضل فوق الموقع'),
};

/* ───────────────────────── Contracts in delivery ───────────────────────── */

export type Vo = { n: number; at: string; reason: string; amount: number; pending?: boolean; note?: string };
export type Cert = { n: number; at: string; amount: number; state: 'paid' | 'await' | 'review' };
export type Contract = {
  id: string;
  tenderId?: string; // the sample tender this contract came from
  title: string;
  ministry: string;
  place: string;
  supplier: string;
  period: string;
  elapsed: number; // share of the contract period that has passed
  extensions: number;
  estimate: number; // ministry cost estimate, IQD bn
  original: number; // value at signature
  current: number; // value now
  paid: number; // IQD bn paid to date
  certified: number; // share of works certified by the resident engineer
  observed: number | null; // share visible in imagery; null where the works cannot be seen from above
  advance: { paid: number; recovered: number };
  retention: number;
  score: number;
  flags: string[];
  caseId?: string;
  finding: string;
  /** equal steps in time; the three progress series are cumulative shares of the current value */
  points: string[];
  paidSeries: number[];
  certifiedSeries: number[];
  observedSeries: number[] | null;
  valueSeries: number[];
  /** the value axis: it does not start at zero, so the steps can be read; its ends are printed on the chart */
  axis: [number, number];
  vos: Vo[];
  certs: Cert[];
};

const Q = {
  mar25: L('Mar 2025', 'آذار 2025'), jun25: L('Jun 2025', 'حزيران 2025'), sep25: L('Sep 2025', 'أيلول 2025'), dec25: L('Dec 2025', 'كانون الأول 2025'),
  feb26: L('Feb 2026', 'شباط 2026'), mar26: L('Mar 2026', 'آذار 2026'), apr26: L('Apr 2026', 'نيسان 2026'), jun26: L('Jun 2026', 'حزيران 2026'),
  aug26: L('Aug 2026', 'آب 2026'), sep26: L('Sep 2026', 'أيلول 2026'), oct26: L('Oct 2026', 'تشرين الأول 2026'), nov26: L('Nov 2026', 'تشرين الثاني 2026'), dec26: L('Dec 2026', 'كانون الأول 2026'),
};

export const CONTRACTS: Contract[] = [
  {
    id: 'MOCH-2025-C-0731',
    tenderId: 'MOCH-2025-C-0731',
    title: L('Mosul to Duhok highway rehabilitation · Section 3', 'تأهيل طريق الموصل – دهوك · المقطع الثالث'),
    ministry: 'moch',
    place: L('Mosul', 'الموصل'),
    supplier: L('Qantara Al-Shamal Roads', 'قنطرة الشمال للطرق'),
    period: L('Mar 2025 to Mar 2027', 'آذار 2025 – آذار 2027'),
    elapsed: 0.88,
    extensions: 2,
    estimate: 93.0,
    original: 70.7,
    current: 97.5,
    paid: 58.5,
    certified: 0.57,
    observed: 0.49,
    advance: { paid: 7.1, recovered: 5.7 },
    retention: 2.9,
    score: 86,
    flags: ['amend', 'lowball', 'extend'],
    caseId: 'IQ-2026-0377',
    finding: LP('The bid won at 24% below the ministry estimate. Five variation orders have since raised the value by 38%, to 5% above the estimate.', 'فاز العطاء بأقل من الكلفة التخمينية بنسبة 24%، ثم رفعت خمسة أوامر تغيير القيمة بنسبة 38% لتتجاوز الكلفة التخمينية بنسبة 5%.'),
    points: [Q.mar25, Q.jun25, Q.sep25, Q.dec25, Q.mar26, Q.jun26, Q.sep26, Q.dec26],
    paidSeries: [10, 16, 24, 32, 41, 49, 55, 60],
    certifiedSeries: [0, 7, 17, 27, 37, 46, 53, 57],
    observedSeries: [0, 6, 14, 23, 31, 39, 45, 49],
    valueSeries: [70.7, 74.9, 74.9, 80.8, 87.2, 87.2, 92.3, 97.5],
    axis: [60, 100],
    vos: [
      { n: 1, at: Q.jun25, reason: L('Additional culverts, km 14 to 19', 'عبّارات إضافية، كم 14 – 19'), amount: 4.2 },
      { n: 2, at: Q.dec25, reason: L('Subgrade replacement, km 22 to 31', 'استبدال طبقة الأساس، كم 22 – 31'), amount: 5.9 },
      { n: 3, at: Q.mar26, reason: L('Asphalt course raised from 5 cm to 7 cm', 'زيادة سُمك الطبقة الإسفلتية من 5 سم إلى 7 سم'), amount: 6.4, note: L('No revised design on file', 'لا يوجد تصميم معدَّل في الملف') },
      { n: 4, at: Q.sep26, reason: L('Slope protection and retaining walls', 'حماية الميول وجدران ساندة'), amount: 5.1 },
      { n: 5, at: Q.dec26, reason: L('Interchange redesign at the Tel Kaif junction', 'إعادة تصميم تقاطع تلكيف'), amount: 5.2, note: L('Filed and approved on 9 Dec; a payment request followed the same day', 'قُدّم وأُقرّ في 9 كانون الأول، وتبعته معاملة صرف في اليوم نفسه') },
    ],
    certs: [
      { n: 12, at: Q.jun26, amount: 4.6, state: 'paid' },
      { n: 13, at: Q.sep26, amount: 5.3, state: 'paid' },
      { n: 14, at: Q.dec26, amount: 5.2, state: 'await' },
    ],
  },
  {
    id: 'MOA-2026-C-0418',
    tenderId: 'MOA-2026-C-0418',
    title: L('Sprinkler irrigation systems, Wasit', 'منظومات الري بالرش، واسط'),
    ministry: 'moa',
    place: L('Kut', 'الكوت'),
    supplier: L('Wadi Al-Saqi Irrigation', 'وادي الساقي للري'),
    period: L('Feb 2026 to Feb 2027', 'شباط 2026 – شباط 2027'),
    elapsed: 0.83,
    extensions: 0,
    estimate: 9.9,
    original: 9.4,
    current: 9.4,
    paid: 6.6,
    certified: 0.68,
    observed: 0.31,
    advance: { paid: 0.94, recovered: 0.56 },
    retention: 0.33,
    score: 62,
    flags: ['prepay'],
    finding: LP('70% of the value is paid and 68% is certified as complete. Imagery of 10 November shows 31%.', 'صُرف 70% من القيمة وأُيّد إنجاز 68%، والصور الفضائية بتاريخ 10 تشرين الثاني تُظهر 31%.'),
    points: [Q.feb26, Q.apr26, Q.jun26, Q.aug26, Q.oct26, Q.dec26],
    paidSeries: [10, 22, 38, 52, 63, 70],
    certifiedSeries: [0, 14, 33, 50, 62, 68],
    observedSeries: [0, 8, 15, 22, 27, 31],
    valueSeries: [9.4, 9.4, 9.4, 9.4, 9.4, 9.4],
    axis: [8, 12],
    vos: [],
    certs: [
      { n: 4, at: Q.aug26, amount: 1.3, state: 'paid' },
      { n: 5, at: Q.oct26, amount: 1.0, state: 'paid' },
      { n: 6, at: Q.dec26, amount: 0.9, state: 'await' },
    ],
  },
  {
    id: 'MOC-2025-C-0342',
    tenderId: 'MOC-2025-C-0342',
    title: L('Fibre backbone extension, western corridor', 'توسعة شبكة الكابل الضوئي، المحور الغربي'),
    ministry: 'moc',
    place: L('Ramadi', 'الرمادي'),
    supplier: L('Noor Al-Badiya Networks', 'نور البادية للشبكات'),
    period: L('Sep 2025 to May 2027', 'أيلول 2025 – أيار 2027'),
    elapsed: 0.75,
    extensions: 1,
    estimate: 34.2,
    original: 21.9,
    current: 26.7,
    paid: 17.1,
    certified: 0.61,
    observed: null,
    advance: { paid: 2.2, recovered: 1.9 },
    retention: 0.86,
    score: 66,
    flags: ['lowball', 'amend'],
    finding: LP('The bid won at 36% below the ministry estimate. Three amendments have since raised the value by 22%.', 'فاز العطاء بأقل من الكلفة التخمينية بنسبة 36%، ثم رفعت ثلاثة ملاحق القيمة بنسبة 22%.'),
    points: [Q.sep25, Q.dec25, Q.mar26, Q.jun26, Q.sep26, Q.dec26],
    paidSeries: [10, 19, 31, 44, 56, 64],
    certifiedSeries: [0, 11, 24, 39, 52, 61],
    observedSeries: null,
    valueSeries: [21.9, 23.5, 23.5, 24.9, 26.7, 26.7],
    axis: [20, 40],
    vos: [
      { n: 1, at: Q.dec25, reason: L('Rock excavation along 41 km', 'حفر صخري بطول 41 كم'), amount: 1.6 },
      { n: 2, at: Q.jun26, reason: L('Additional handholes and ducts', 'غرف تفتيش ومجارٍ إضافية'), amount: 1.4 },
      { n: 3, at: Q.sep26, reason: L('Route extended by 34 km', 'تمديد المسار 34 كم'), amount: 1.8, note: L('The added length is not in the route survey', 'الطول المضاف غير وارد في مسح المسار') },
    ],
    certs: [
      { n: 9, at: Q.jun26, amount: 2.4, state: 'paid' },
      { n: 10, at: Q.sep26, amount: 2.1, state: 'paid' },
      { n: 11, at: Q.dec26, amount: 1.8, state: 'review' },
    ],
  },
  {
    id: 'MOT-2026-D-0214',
    tenderId: 'MOT-2026-D-0214',
    title: L('Maintenance dredging, Umm Qasr approach channel', 'حفر وصيانة القناة الملاحية لميناء أم قصر'),
    ministry: 'mot',
    place: L('Umm Qasr', 'أم قصر'),
    supplier: L('Marsa Al-Faw Marine Works', 'مرسى الفاو للأعمال البحرية'),
    period: L('Oct 2026 to Oct 2027', 'تشرين الأول 2026 – تشرين الأول 2027'),
    elapsed: 0.17,
    extensions: 0,
    estimate: 38.5,
    original: 41.0,
    current: 41.0,
    paid: 8.2,
    certified: 0.06,
    observed: null,
    advance: { paid: 8.2, recovered: 0 },
    retention: 0,
    score: 81,
    flags: ['direct', 'single', 'prepay'],
    caseId: 'IQ-2026-0362',
    finding: LP('A 20% advance was paid at signature. A second request arrived 6 weeks later, with 6% of the dredging certified.', 'صُرفت سلفة مقدَّمة بنسبة 20% عند التوقيع، ووردت معاملة صرف ثانية بعد ستة أسابيع مع تأييد إنجاز 6% من الحفر.'),
    points: [Q.oct26, Q.nov26, Q.dec26],
    paidSeries: [20, 20, 20],
    certifiedSeries: [0, 3, 6],
    observedSeries: null,
    valueSeries: [41.0, 41.0, 41.0],
    axis: [36, 44],
    vos: [],
    certs: [
      { n: 1, at: Q.oct26, amount: 8.2, state: 'paid' },
      { n: 2, at: Q.dec26, amount: 4.1, state: 'await' },
    ],
  },
  {
    id: 'MOWR-2026-C-1127',
    title: L('Compact water treatment units, Maysan', 'وحدات مجمّعة لتصفية الماء، ميسان'),
    ministry: 'mowr',
    place: L('Amarah', 'العمارة'),
    supplier: L('Hor Al-Janoub Water Works', 'هور الجنوب لأعمال الماء'),
    period: L('Mar 2026 to Mar 2027', 'آذار 2026 – آذار 2027'),
    elapsed: 0.75,
    extensions: 0,
    estimate: 86.0,
    original: 84.0,
    current: 84.0,
    paid: 33.6,
    certified: 0.58,
    observed: 0.55,
    advance: { paid: 8.4, recovered: 2.5 },
    retention: 1.3,
    score: 68,
    flags: ['acct'],
    finding: LP('Payments and certified progress are in step. Request 3 asks for payment to an account opened in November, named 3 days before the request.', 'المصروف والإنجاز المؤيَّد متوازيان. معاملة الصرف الثالثة تطلب الدفع إلى حساب فُتح في تشرين الثاني وأُبلغ به قبل المعاملة بثلاثة أيام.'),
    points: [Q.mar26, Q.jun26, Q.aug26, Q.oct26, Q.dec26],
    paidSeries: [10, 10, 25, 40, 40],
    certifiedSeries: [0, 14, 31, 46, 58],
    observedSeries: [0, 12, 28, 43, 55],
    valueSeries: [84, 84, 84, 84, 84],
    axis: [70, 100],
    vos: [],
    certs: [
      { n: 1, at: Q.aug26, amount: 12.6, state: 'paid' },
      { n: 2, at: Q.oct26, amount: 12.6, state: 'paid' },
      { n: 3, at: Q.dec26, amount: 12.6, state: 'await' },
    ],
  },
];
export const contractById = (id: string) => CONTRACTS.find((c) => c.id === id);
