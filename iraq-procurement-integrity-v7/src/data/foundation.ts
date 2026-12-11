import { L } from '../lib/i18n';

/**
 * Synthetic. The Data page: how each of the 10 sources in spend.ts flows through ingestion, checks, reading and
 * matching into one joined record and on to the pages that use it; one
 * completion certificate as it is read; one company as its records are matched; and other uses of the same
 * foundation. Figures agree with spend.ts and the tour: 10 sources, 1.24 million pages, 88,400 registrations
 * matched into 63,000 companies, 47,200 scenes, 2.1 million price lines, refreshed every morning at 06:00.
 */

/* ───────────────────────── Sources ───────────────────────── */

export type CheckId = 'complete' | 'dupes' | 'fresh' | 'format';
export type KeyId = 'budget' | 'tender' | 'contract' | 'company';
export const CHECK_IDS: CheckId[] = ['complete', 'dupes', 'fresh', 'format'];
export const KEY_IDS: KeyId[] = ['budget', 'tender', 'contract', 'company'];

export const KEY_LABEL: Record<KeyId, string> = {
  budget: L('Budget line', 'باب الصرف'),
  tender: L('Tender number', 'رقم المناقصة'),
  contract: L('Contract number', 'رقم العقد'),
  company: L('Company', 'الشركة'),
};

/** the keys where there is little room */
export const KEY_SHORT: Record<KeyId, string> = {
  budget: L('Budget line', 'باب الصرف'),
  tender: L('Tender no.', 'رقم المناقصة'),
  contract: L('Contract no.', 'رقم العقد'),
  company: L('Company', 'الشركة'),
};

export type SourceMeta = {
  /** the owner keeps the source; the platform takes a copy */
  owner: string;
  /** records with their unit */
  count: string;
  /** last load today, Baghdad time */
  loaded: string;
  /** share of rows passing all four checks */
  quality: number;
  /** duplicates removed at this morning's load */
  dupes: number;
  fields: string[];
  keys: KeyId[];
  sample: [string, string][];
  /** a check that did not pass cleanly, with what was done about it */
  warn?: { check: CheckId; title: string; text: string };
  /** where the page shows more of this source */
  more?: 'reading' | 'matching';
};

const MOF = L('Ministry of Finance', 'وزارة المالية');
const MOP = L('Ministry of Planning', 'وزارة التخطيط');
const EACH = L('Contracts departments of the 12 ministries', 'أقسام العقود في الوزارات الاثنتي عشرة');

export const SOURCE_META: Record<string, SourceMeta> = {
  budget: {
    owner: MOF,
    count: L('96,400 budget lines', '96,400 سطر موازنة'),
    loaded: '06:00',
    quality: 1,
    dupes: 0,
    fields: [L('Budget line', 'باب الصرف'), L('Ministry', 'الوزارة'), L('Project code', 'رمز المشروع'), L('Allocation', 'التخصيص'), L('Released to date', 'المُطلق لغاية تاريخه'), L('Transfers', 'المناقلات')],
    keys: ['budget'],
    sample: [
      [L('Budget line', 'باب الصرف'), 'MOA/INV/2026/0418'],
      [L('Project', 'المشروع'), L('Sprinkler irrigation systems, Wasit', 'منظومات الري بالرش، واسط')],
      [L('Allocation 2026', 'تخصيص 2026'), L('IQD 8.0 bn', '8.0 مليار د.ع')],
      [L('Released to date', 'المُطلق لغاية تاريخه'), L('IQD 6.6 bn', '6.6 مليار د.ع')],
    ],
  },
  plan: {
    owner: MOP,
    count: L('4,180 projects', '4,180 مشروعاً'),
    loaded: '06:10',
    quality: 0.998,
    dupes: 3,
    fields: [L('Project code', 'رمز المشروع'), L('Budget line', 'باب الصرف'), L('Ministry', 'الوزارة'), L('Governorate', 'المحافظة'), L('Planned completion', 'موعد الإنجاز المخطط'), L('Contract number', 'رقم العقد')],
    keys: ['budget', 'contract'],
    sample: [
      [L('Project', 'المشروع'), 'PRJ-WA-0418'],
      [L('Governorate', 'المحافظة'), L('Wasit', 'واسط')],
      [L('Planned completion', 'موعد الإنجاز المخطط'), L('Feb 2027', 'شباط 2027')],
      [L('Contract number', 'رقم العقد'), 'MOA-2026-C-0418'],
    ],
  },
  tenders: {
    owner: EACH,
    count: L('18,420 tenders', '18,420 مناقصة'),
    loaded: '10:00',
    quality: 0.996,
    dupes: 41,
    fields: [L('Tender number', 'رقم المناقصة'), L('Method', 'أسلوب التعاقد'), L('Bid opening', 'فتح العطاءات'), L('Bidders', 'مقدّمو العطاءات'), L('Award', 'الإحالة'), L('Budget line', 'باب الصرف')],
    keys: ['tender', 'budget', 'company'],
    sample: [
      [L('Tender number', 'رقم المناقصة'), 'MOA-2026-T-0418'],
      [L('Method', 'أسلوب التعاقد'), L('Open tender, 5 bids', 'مناقصة عامة، 5 عطاءات')],
      [L('Bids opened', 'فتح العطاءات'), L('14 Jan 2026', '14 كانون الثاني 2026')],
      [L('Awarded to', 'أُحيلت إلى'), L('Wadi Al-Saqi Irrigation', 'وادي الساقي للري')],
    ],
  },
  docs: {
    owner: EACH,
    count: L('1.24 M pages', '1.24 مليون صفحة'),
    loaded: '10:44',
    quality: 0.991,
    dupes: 388,
    fields: [L('Document type', 'نوع الوثيقة'), L('Contract number', 'رقم العقد'), L('Pages', 'الصفحات'), L('Fields read', 'الحقول المقروءة'), L('Confidence', 'درجة الثقة')],
    keys: ['contract', 'tender', 'company'],
    sample: [
      [L('Document', 'الوثيقة'), L('Completion certificate 6', 'شهادة إنجاز مرحلية 6')],
      [L('Contract number', 'رقم العقد'), 'MOA-2026-C-0418'],
      [L('Fields read', 'الحقول المقروءة'), L('15, of which 1 sent to a person', '15، أُحيل منها حقل واحد إلى موظف')],
      [L('Filed', 'تاريخ الإيداع'), L('2 Dec 2026', '2 كانون الأول 2026')],
    ],
    more: 'reading',
  },
  payments: {
    owner: L('Ministry of Finance and ministry accounts departments', 'وزارة المالية وأقسام الحسابات في الوزارات'),
    count: L('61,300 requests', '61,300 معاملة'),
    loaded: '06:04',
    quality: 0.995,
    dupes: 126,
    fields: [L('Request number', 'رقم المعاملة'), L('Contract number', 'رقم العقد'), L('Certificate', 'شهادة الإنجاز'), L('Amount', 'المبلغ'), L('Payee account', 'حساب المستفيد'), L('Status', 'الحالة')],
    keys: ['contract', 'budget', 'company'],
    sample: [
      [L('Request', 'المعاملة'), 'PR-0418-06'],
      [L('Contract number', 'رقم العقد'), 'MOA-2026-C-0418'],
      [L('Certificate', 'شهادة الإنجاز'), L('No. 6 of 1 Dec 2026', 'رقم 6 في 1 كانون الأول 2026')],
      [L('Amount', 'المبلغ'), L('IQD 900,000,000', '900,000,000 د.ع')],
      [L('Status', 'الحالة'), L('Waiting for release', 'بانتظار الإطلاق')],
    ],
    warn: {
      check: 'complete',
      title: L('312 rows without a contract number', '312 سطراً بلا رقم عقد'),
      text: L(
        '312 payment rows arrived without a contract number. They were matched by amount and date; 9 are left for review.',
        'وصل 312 سطر صرف بلا رقم عقد، فطوبقت بالمبلغ والتاريخ، وبقيت 9 منها للمراجعة.',
      ),
    },
  },
  registry: {
    owner: L('Companies Registration Department, Ministry of Trade', 'دائرة تسجيل الشركات، وزارة التجارة'),
    count: L('88,400 registrations', '88,400 تسجيل'),
    loaded: '06:12',
    quality: 0.989,
    dupes: 53,
    fields: [L('Registration number', 'رقم التسجيل'), L('Name in Arabic', 'الاسم بالعربية'), L('Name in English', 'الاسم بالإنجليزية'), L('Directors', 'المدراء المفوّضون'), L('Owners', 'المالكون'), L('Address', 'العنوان')],
    keys: ['company'],
    sample: [
      [L('Registration', 'التسجيل'), '4417 / 2009'],
      [L('Name', 'الاسم'), 'دار الفاو للمقاولات العامة'],
      [L('Authorised director', 'المدير المفوّض'), L('H. A. K.', 'ح. ع. ك.')],
      [L('Address', 'العنوان'), L('Al-Zubair, Basra', 'قضاء الزبير، البصرة')],
    ],
    more: 'matching',
  },
  debar: {
    owner: L('Ministry of Planning, with published international lists', 'وزارة التخطيط، مع القوائم الدولية المنشورة'),
    count: L('2,940 entries', '2,940 قيداً'),
    loaded: '06:02',
    quality: 1,
    dupes: 1,
    fields: [L('Registration number', 'رقم التسجيل'), L('Listed by', 'جهة الإدراج'), L('Listed on', 'تاريخ الإدراج'), L('Period', 'المدة'), L('Scope', 'النطاق')],
    keys: ['company'],
    sample: [
      [L('Registration', 'التسجيل'), '1203 / 2015'],
      [L('Listed by', 'جهة الإدراج'), MOP],
      [L('Listed on', 'تاريخ الإدراج'), L('17 Sep 2024', '17 أيلول 2024')],
      [L('Period', 'المدة'), L('2 years', 'سنتان')],
    ],
  },
  bank: {
    owner: L('Ministry of Finance, from the paying banks', 'وزارة المالية، من المصارف الدافعة'),
    count: L('22,700 accounts', '22,700 حساب'),
    loaded: '10:46',
    quality: 0.997,
    dupes: 19,
    fields: [L('Account (masked)', 'الحساب (مُخفى)'), L('Holder name', 'اسم صاحب الحساب'), L('Opened', 'تاريخ الفتح'), L('Branch city', 'مدينة الفرع'), L('First used', 'أول استخدام')],
    keys: ['company', 'contract'],
    sample: [
      [L('Account', 'الحساب'), '•••• 4471'],
      [L('Holder', 'صاحب الحساب'), 'DAR AL-FAW CONTRACTING'],
      [L('Opened', 'تاريخ الفتح'), L('Mar 2011', 'آذار 2011')],
      [L('Used on', 'استُخدم في'), L('2 contracts', 'عقدين')],
    ],
  },
  imagery: {
    owner: L('Licensed imagery, held for the Ministry of Planning', 'صور مرخّصة، محفوظة لصالح وزارة التخطيط'),
    count: L('47,200 scenes', '47,200 صورة'),
    loaded: '05:52',
    quality: 0.986,
    dupes: 0,
    fields: [L('Site', 'الموقع'), L('Scene date', 'تاريخ الصورة'), L('Resolution', 'الدقة'), L('Cloud cover', 'الغطاء الغيمي'), L('Objects counted', 'العناصر المحصاة')],
    keys: ['contract'],
    sample: [
      [L('Site', 'الموقع'), L('PRJ-WA-0418, Kut', 'PRJ-WA-0418، الكوت')],
      [L('Scene', 'الصورة'), L('7 Dec 2026', '7 كانون الأول 2026')],
      [L('Cloud cover', 'الغطاء الغيمي'), '0%'],
      [L('Pivot units seen running', 'المنظومات المحورية الظاهرة عاملة'), '13'],
    ],
  },
  prices: {
    owner: EACH,
    count: L('2.1 M price lines', '2.1 مليون فقرة سعرية'),
    loaded: '10:31',
    quality: 0.994,
    dupes: 98,
    fields: [L('Item', 'الفقرة'), L('Unit', 'الوحدة'), L('Quantity', 'الكمية'), L('Unit price', 'سعر الوحدة'), L('Region', 'المنطقة'), L('Date', 'التاريخ')],
    keys: ['contract', 'tender'],
    sample: [
      [L('Item', 'الفقرة'), L('Centre-pivot irrigation unit', 'منظومة ري محوري')],
      [L('Unit price', 'سعر الوحدة'), L('IQD 158,000,000', '158,000,000 د.ع')],
      [L('Region', 'المنطقة'), L('Wasit', 'واسط')],
      [L('Contract number', 'رقم العقد'), 'MOA-2026-C-0418'],
    ],
  },
};

/** who sees what */
export const ROLES: { name: string; sees: string }[] = [
  { name: L('Minister’s office', 'مكتب الوزير'), sees: L('National figures, briefings and every ministry, without personal details', 'الأرقام الوطنية والموجزات وكل الوزارات، دون البيانات الشخصية') },
  { name: L('Ministry planning units', 'أقسام التخطيط في الوزارات'), sees: L('Their own ministry’s budget, projects and contracts', 'موازنة وزارتهم ومشاريعها وعقودها') },
  { name: L('Analysts', 'المحللون'), sees: L('All records, with bank accounts masked', 'جميع السجلات، مع إخفاء الحسابات المصرفية') },
  { name: L('Auditors', 'المدققون'), sees: L('All records and the log of every query and answer', 'جميع السجلات وسجلّ كل استعلام وإجابة') },
];

/* ───────────────────────── The flow: sources, steps, pages ───────────────────────── */

export type StepId = 'ingest' | 'quality' | 'extract' | 'match' | 'join';
export const STEP_IDS: StepId[] = ['ingest', 'quality', 'extract', 'match', 'join'];
export const STEP_LABEL: Record<StepId, string> = {
  ingest: L('Ingestion', 'الاستلام'),
  quality: L('Quality checks', 'فحص الجودة'),
  extract: L('Document reading', 'قراءة الوثائق'),
  match: L('Company matching', 'مطابقة الشركات'),
  join: L('Joined record', 'السجل الموحّد'),
};
export const STEP_NOTE: Record<StepId, string> = {
  ingest: L('A copy from each system, on its own schedule', 'نسخة من كل نظام وفق جدوله'),
  quality: L('Every row checked before it is used', 'فحص كل سطر قبل استخدامه'),
  extract: L('Arabic scans read into fields', 'قراءة الوثائق العربية الممسوحة إلى حقول'),
  match: L('One company, however it is spelled', 'شركة واحدة مهما اختلفت كتابة اسمها'),
  join: L('Joined on the keys the systems share', 'الربط بالمفاتيح المشتركة بين الأنظمة'),
};

/** the steps each source passes through; every source is copied, checked and joined */
export const SOURCE_STEPS: Record<string, StepId[]> = {
  budget: ['ingest', 'quality', 'join'],
  plan: ['ingest', 'quality', 'join'],
  tenders: ['ingest', 'quality', 'match', 'join'],
  docs: ['ingest', 'quality', 'extract', 'match', 'join'],
  payments: ['ingest', 'quality', 'match', 'join'],
  registry: ['ingest', 'quality', 'match', 'join'],
  debar: ['ingest', 'quality', 'match', 'join'],
  bank: ['ingest', 'quality', 'match', 'join'],
  imagery: ['ingest', 'quality', 'join'],
  prices: ['ingest', 'quality', 'extract', 'join'],
};
/** how many records a source sends, 1 to 3: the number of particles on its line */
export const SOURCE_WEIGHT: Record<string, number> = { budget: 2, plan: 1, tenders: 2, docs: 3, payments: 3, registry: 2, debar: 1, bank: 1, imagery: 2, prices: 3 };

/** the pages built on the joined record, and the sources each one reads */
export type OutId = 'overview' | 'spending' | 'projects' | 'tenders' | 'suppliers' | 'ask' | 'agents';
export const OUT_IDS: OutId[] = ['overview', 'spending', 'projects', 'tenders', 'suppliers', 'ask', 'agents'];
export const OUTPUTS: Record<OutId, { page: string; shows: string; text: string; feeds: string[] }> = {
  overview: {
    page: L('Overview', 'نظرة عامة'),
    shows: L('The national map', 'الخريطة الوطنية'),
    text: L(
      'The 2026 investment budget on one map: allocations, payments and the projects to review, by governorate.',
      'موازنة الاستثمار لعام 2026 على خريطة واحدة: التخصيصات والصرف والمشاريع التي تستوجب المراجعة، حسب المحافظة.',
    ),
    feeds: ['budget', 'plan', 'tenders', 'payments', 'imagery'],
  },
  spending: {
    page: L('Spending', 'الإنفاق'),
    shows: L('Year-end projection', 'تقدير نهاية السنة'),
    text: L(
      'Payments to date and a forecast to 31 December, with levers that show how a decision would bend it.',
      'الصرف لغاية تاريخه وتقدير حتى 31 كانون الأول، مع متغيرات تُظهر أثر القرار في التقدير.',
    ),
    feeds: ['budget', 'plan', 'payments'],
  },
  projects: {
    page: L('Projects', 'المشاريع'),
    shows: L('Imagery and payments', 'الصور والصرف'),
    text: L(
      'Scenes of each site over time, set beside what was certified and paid.',
      'صور كل موقع عبر الزمن، بجانب ما أُيّد إنجازه وما صُرف.',
    ),
    feeds: ['plan', 'docs', 'payments', 'imagery'],
  },
  tenders: {
    page: L('Tenders', 'المناقصات'),
    shows: L('Price evidence', 'أدلة الأسعار'),
    text: L(
      'Each unit price set against 2.1 million price lines from past contracts, adjusted for region and date.',
      'مقارنة كل سعر وحدة بـ 2.1 مليون فقرة سعرية من عقود سابقة بعد تعديلها حسب المنطقة والتاريخ.',
    ),
    feeds: ['tenders', 'docs', 'prices', 'registry'],
  },
  suppliers: {
    page: L('Suppliers', 'المجهّزون'),
    shows: L('Company graph', 'شبكة الشركات'),
    text: L(
      'Companies, directors, owners, addresses and accounts as one graph, so links between bidders can be reviewed.',
      'الشركات والمدراء والمالكون والعناوين والحسابات في شبكة واحدة، لتُراجَع الصلات بين مقدّمي العطاءات.',
    ),
    feeds: ['tenders', 'payments', 'registry', 'debar', 'bank'],
  },
  ask: {
    page: L('Ask', 'اسأل'),
    shows: L('Answers with sources', 'إجابات مع مصادرها'),
    text: L(
      'Questions in Arabic or English, answered with a map, a table and figures, each citing the records it used.',
      'أسئلة بالعربية أو الإنجليزية تأتي إجاباتها خريطةً وجدولاً وأرقاماً، يذكر كل منها السجلات التي استند إليها.',
    ),
    feeds: ['budget', 'plan', 'tenders', 'docs', 'payments', 'registry', 'debar', 'bank', 'imagery', 'prices'],
  },
  agents: {
    page: L('Agents', 'الوكلاء'),
    shows: L('Payment review', 'مراجعة الدفعات'),
    text: L(
      'Agents read the documents, the imagery, the payments and the registry for one payment, and draft a briefing for a person to approve.',
      'يقرأ الوكلاء الوثائق والصور والصرف وسجل الشركات لدفعة واحدة، ويُعدّون موجزاً ينتظر موافقة موظف.',
    ),
    feeds: ['plan', 'docs', 'payments', 'registry', 'debar', 'bank', 'imagery', 'prices'],
  },
};

/* ── this morning's load ── */

/** rows received from each source since yesterday's load; documents count pages, imagery counts scenes */
export const LOAD_BY_SOURCE: Record<string, number> = { budget: 1_240, plan: 86, tenders: 2_310, docs: 4_880, payments: 6_420, registry: 1_120, debar: 14, bank: 530, imagery: 212, prices: 21_600 };
/** passed as they came, fixed automatically, or sent to a person: 35,967 + 2,433 + 12 = 38,412 */
export const LOAD = {
  rows: Object.values(LOAD_BY_SOURCE).reduce((a, n) => a + n, 0), // 38,412
  passed: 35_967,
  fixed: 2_433,
  person: 12,
};
/** what the checks fixed: duplicates (the sum of SOURCE_META dupes, 729), formats, and contract numbers found */
export const FIXED: { label: string; n: number }[] = [
  { label: L('Duplicates removed', 'مكررات محذوفة'), n: Object.values(SOURCE_META).reduce((a, m) => a + m.dupes, 0) }, // 729
  { label: L('Dates and amounts written one way', 'تواريخ ومبالغ وُحّدت كتابتها'), n: 1_401 },
  { label: L('Contract number found from amount and date', 'رقم عقد استُدلّ عليه من المبلغ والتاريخ'), n: 303 },
];
export const TO_PERSON: { label: string; n: number }[] = [
  { label: L('Payment rows with no contract number and no match', 'أسطر صرف بلا رقم عقد ولا مطابقة'), n: 9 },
  { label: L('Negative amounts', 'مبالغ سالبة'), n: 2 },
  { label: L('Debarment entry with no registration number', 'قيد إقصاء بلا رقم تسجيل'), n: 1 },
];

/* ── records as they arrive ── */

/** a raw value as it came, or one the checks fixed or sent to a person, with what was done */
export type RawCell = string | { v: string; flag: 'fix' | 'person'; note: string };
export type RawSample = { as: string; cols: string[]; rows: RawCell[][] };
const fix = (v: string, note: string): RawCell => ({ v, flag: 'fix', note });
const person = (v: string, note: string): RawCell => ({ v, flag: 'person', note });

export const RAW: Record<string, RawSample> = {
  budget: {
    as: L('Database copy', 'نسخة من قاعدة البيانات'),
    cols: ['bab_sarf', 'project', 'alloc', 'released'],
    rows: [
      ['MOA/INV/2026/0418', 'منظومات الري بالرش - واسط', '8000000000', fix('6,600,000,000', L('Separators removed: 6600000000', 'حُذفت الفواصل: 6600000000'))],
      ['MOA/INV/2026/0392', 'استصلاح اراضي ميسان', fix('4.2 مليار', L('Written in words: read as 4200000000', 'مكتوب بالكلمات: قُرئ 4200000000')), '2950000000'],
      ['MOH/INV/2026/1127', 'Al-Kindi hospital, new wing', '12000000000', '7140000000'],
    ],
  },
  plan: {
    as: L('Spreadsheet export', 'تصدير جدول بيانات'),
    cols: ['project_code', 'المحافظة', 'contract', 'planned_end'],
    rows: [
      ['PRJ-WA-0418', 'واسط', 'MOA-2026-C-0418', '28/02/2027'],
      ['PRJ-MA-0392', 'Maysan', 'MOA-2025-C-0392', fix('Q2 2027', L('A quarter: kept as 30 Jun 2027', 'ربع سنة: حُفظ 30 حزيران 2027'))],
      [fix('PRJ-WA-0418', L('Same project twice: removed', 'المشروع مكرر: حُذف')), 'واسط ', 'MOA-2026-C-0418', '28/2/2027'],
    ],
  },
  tenders: {
    as: L('Published notices', 'إعلانات منشورة'),
    cols: ['tender_no', 'awarded_to', 'bids', 'opened'],
    rows: [
      ['MOA-2026-T-0418', 'Wadi Al-Saqi Irrigation', '5', '14/01/2026'],
      [fix('MOA-2026-T-0418', L('Same notice in Arabic: kept once', 'الإعلان نفسه بالعربية: حُفظ مرة واحدة')), 'شركة وادي الساقي للري', '٥', fix('١٤/١/٢٠٢٦', L('Eastern Arabic digits: 14 Jan 2026', 'أرقام مشرقية: 14 كانون الثاني 2026'))],
      ['MOED-2025-T-0882', 'شركه دار الفاو للمقاولات', '3', '2025-11-30'],
    ],
  },
  docs: {
    as: L('Scans and photos of paper', 'صور ممسوحة وصور فوتوغرافية للأوراق'),
    cols: ['file', 'type', 'contract', 'filed'],
    rows: [
      ['scan_20261202_0417.pdf', 'شهادة انجاز 6', 'MOA-2026-C-0418', fix('2/12', L('No year: 2 Dec 2026, from the filing record', 'بلا سنة: 2 كانون الأول 2026 من سجل الإيداع'))],
      ['IMG_4471.jpg', 'فاتورة', fix('', L('Blank: read from the page as MOH-2025-C-1127', 'فارغ: قُرئ من الصفحة MOH-2025-C-1127')), '٣/١٢/٢٠٢٦'],
      [fix('BoQ_1180_v2 (1).pdf', L('A second copy of the same file: removed', 'نسخة ثانية من الملف نفسه: حُذفت')), 'جدول كميات', 'MOCH-2024-C-1180', '07-12-2026'],
    ],
  },
  payments: {
    as: L('Database copy', 'نسخة من قاعدة البيانات'),
    cols: ['req_no', 'contract_no', 'amount', 'date'],
    rows: [
      ['PR-0418-06', 'MOA-2026-C-0418', '900000000', '3/12/2026'],
      ['PR-1127-03', fix('', L('Blank: found from amount and date, MOH-2025-C-1127', 'فارغ: استُدلّ عليه من المبلغ والتاريخ MOH-2025-C-1127')), '412,500,000', fix('٢/١٢', L('Eastern Arabic digits, no year: 2 Dec 2026', 'أرقام مشرقية بلا سنة: 2 كانون الأول 2026'))],
      ['PR-0733-04', 'MOCH-2025-C-0733', person('-128,000,000', L('Negative amount: held for a person to decide', 'مبلغ سالب: أُوقف بانتظار قرار موظف')), '06/12/2026'],
    ],
  },
  registry: {
    as: L('Registry extract', 'مستخرج من السجل'),
    cols: ['reg_no', 'name_ar', 'name_en', 'director'],
    rows: [
      ['2731 / 2012', 'شركة وادي الساقي للري المحدودة', 'Wadi Al-Saqi Irrigation Co. Ltd', 'س. ك. ج.'],
      ['4417 / 2009', 'دار الفاو للمقاولات العامة', 'Dar Al-Faw Gen. Contracting', 'ح. ع. ك.'],
      [fix('٤٤١٧/٢٠٠٩', L('The same registration in Eastern Arabic digits: merged', 'التسجيل نفسه بأرقام مشرقية: دُمج')), 'دار الفاو للمقاولات العامه', '', 'ح.ع.ك'],
    ],
  },
  debar: {
    as: L('National and published lists', 'قوائم وطنية ومنشورة'),
    cols: ['reg_no', 'listed_by', 'listed_on', 'period'],
    rows: [
      ['1203 / 2015', 'وزارة التخطيط', '17/9/2024', 'سنتان'],
      [fix('1203/2015', L('The same entry in English: kept once', 'القيد نفسه بالإنجليزية: حُفظ مرة واحدة')), 'MoP', '2024-09-17', '2 years'],
      [person('', L('No registration number: sent to a person to match', 'بلا رقم تسجيل: أُحيل إلى موظف للمطابقة')), 'International list', '11 Mar 2025', '—'],
    ],
  },
  bank: {
    as: L('Confirmations from the paying banks', 'تأكيدات من المصارف الدافعة'),
    cols: ['account', 'holder', 'opened', 'branch'],
    rows: [
      ['•••• 2290', 'WADI ALSAQI IRRIGATION CO', '2012-05', 'الكوت'],
      ['•••• 4471', 'DAR AL-FAW CONTRACTING', 'Mar 2011', 'Basra'],
      ['•••• 4471', fix('دار الفاو للمقاولات', L('Same account, Arabic name: matched to one company', 'الحساب نفسه باسم عربي: طوبق مع شركة واحدة')), '03/2011', 'البصرة'],
    ],
  },
  imagery: {
    as: L('Image tiles with their metadata', 'مربعات صور مع بياناتها الوصفية'),
    cols: ['scene', 'site', 'date', 'cloud'],
    rows: [
      ['sc_0418_1207', 'PRJ-WA-0418', '2026-12-07', '0%'],
      ['sc_0418_1110', 'PRJ-WA-0418', '2026-11-10', '4%'],
      ['sc_0731_1208', 'PRJ-NI-0731', '2026-12-08', fix('62%', L('Too cloudy to measure: kept, not counted', 'غيوم كثيفة: حُفظت الصورة دون قياس'))],
    ],
  },
  prices: {
    as: L('Bills of quantities, read from documents', 'جداول كميات مقروءة من الوثائق'),
    cols: ['item', 'unit', 'unit_price', 'region'],
    rows: [
      ['منظومة ري محوري', 'عدد', '158000000', 'واسط'],
      [fix('Centre pivot irrigation system', L('English name: given the same item code', 'اسم إنجليزي: أُعطي رمز الفقرة نفسه')), 'No.', '161,500,000', 'Diyala'],
      ['مرشة محورية', 'وحدة', fix('158 مليون', L('Written in words: read as 158000000', 'مكتوب بالكلمات: قُرئ 158000000')), fix('الكوت', L('A city: placed in Wasit', 'مدينة: نُسبت إلى واسط'))],
    ],
  },
};

/** three rows before and after the checks */
export const QC_EXAMPLES: { source: string; ref: string; field: string; before: string; after: string; flag: 'fix' | 'person'; why: string }[] = [
  {
    source: 'payments',
    ref: 'PR-0733-04',
    field: L('Amount', 'المبلغ'),
    before: '-128,000,000',
    after: L('Held, not loaded', 'موقوف، لم يُحمَّل'),
    flag: 'person',
    why: L('A negative amount is a reversal or an error. A person decides which.', 'المبلغ السالب إما قيد عكسي أو خطأ، ويقرر موظف أيّهما.'),
  },
  {
    source: 'payments',
    ref: 'PR-1127-03',
    field: L('Contract number', 'رقم العقد'),
    before: L('(blank)', '(فارغ)'),
    after: 'MOH-2025-C-1127',
    flag: 'fix',
    why: L('Found from the amount and date: one open certificate matches.', 'استُدلّ عليه من المبلغ والتاريخ: تطابقه شهادة إنجاز مفتوحة واحدة.'),
  },
  {
    source: 'payments',
    ref: 'PR-1127-03',
    field: L('Date', 'التاريخ'),
    before: '٢/١٢',
    after: L('2 Dec 2026', '2 كانون الأول 2026'),
    flag: 'fix',
    why: L('Eastern Arabic digits and no year: the year comes from the load.', 'أرقام مشرقية بلا سنة: أُخذت السنة من تاريخ التحميل.'),
  },
];

/* ── the Wasit contractor, as five records spell it ── */
export const WS_COMPANY = {
  ar: 'شركة وادي الساقي للري المحدودة',
  en: 'Wadi Al-Saqi Irrigation Co. Ltd',
  reg: '2731 / 2012',
  /** match score; illustrative */
  score: 0.99,
};
export const WS_EVIDENCE: { id: EvidenceId; label: string; value: string }[] = [
  { id: 'reg', label: L('Registration number', 'رقم التسجيل'), value: '2731 / 2012' },
  { id: 'dir', label: L('Authorised director', 'المدير المفوّض'), value: L('S. K. J.', 'س. ك. ج.') },
  { id: 'addr', label: L('Address', 'العنوان'), value: L('Kut, Wasit', 'الكوت، واسط') },
  { id: 'acct', label: L('Bank account', 'الحساب المصرفي'), value: '•••• 2290' },
];
/** name similarity is illustrative */
export const WS_SPELLINGS: { name: string; script: 'ar' | 'en'; source: string; has: EvidenceId[]; sim: number }[] = [
  { name: 'شركة وادي الساقي للري المحدودة', script: 'ar', source: 'registry', has: ['reg', 'dir', 'addr'], sim: 1 },
  { name: 'Wadi Al-Saqi Irrigation', script: 'en', source: 'tenders', has: ['reg', 'addr'], sim: 0.93 },
  { name: 'شركة وادي الساقي للري', script: 'ar', source: 'docs', has: ['reg'], sim: 0.97 },
  { name: 'وادي الساقى للرى', script: 'ar', source: 'payments', has: ['reg', 'acct'], sim: 0.89 },
  { name: 'WADI ALSAQI IRRIGATION CO', script: 'en', source: 'bank', has: ['acct', 'dir'], sim: 0.86 },
];
/** the Wasit contract's keys in the systems that are not in story.ts */
export const WASIT_BUDGET_LINE = 'MOA/INV/2026/0418';
export const WASIT_TENDER = 'MOA-2026-T-0418';

/* ───────────────────────── Reading a document ───────────────────────── */

export type BoxId = 'contract' | 'project' | 'contractor' | 'certno' | 'date' | 'period' | 'items' | 'item-0' | 'item-1' | 'item-2' | 'item-3' | 'total' | 'due' | 'received' | 'signature' | 'stamp';

/** one line of the certificate's table, as printed */
export type CertLine = { desc: string; gloss: string; unit: string; qty: number; price: number; conf: number };
export const CERT_LINES: CertLine[] = [
  { desc: 'منظومة ري محوري', gloss: L('Centre-pivot irrigation unit', 'منظومة ري محوري'), unit: 'عدد', qty: 33, price: 158_000_000, conf: 0.99 },
  { desc: 'خط ناقل رئيسي PVC قطر 315 ملم', gloss: L('Main PVC line, 315 mm', 'خط ناقل رئيسي 315 ملم'), unit: 'م.ط', qty: 10_150, price: 42_000, conf: 0.97 },
  { desc: 'مضخة غاطسة مع لوحة سيطرة', gloss: L('Submersible pump with control panel', 'مضخة غاطسة مع لوحة سيطرة'), unit: 'عدد', qty: 31, price: 21_500_000, conf: 0.98 },
  { desc: 'قواعد خرسانية للمنظومات', gloss: L('Concrete bases', 'قواعد خرسانية'), unit: 'م³', qty: 396, price: 185_000, conf: 0.96 },
];
export const CERT_TOTAL = CERT_LINES.reduce((a, l) => a + l.qty * l.price, 0); // 6,380,060,000
export const CERT_DUE = 900_000_000;
export const CERT_BEFORE = CERT_TOTAL - CERT_DUE;

/** a field read from the page: as printed, what it was read as, and how sure the reading is */
export type DocField = { id: BoxId; label: string; read: string; norm?: string; conf: number; hand?: boolean };
export const DOC_FIELDS: DocField[] = [
  { id: 'contract', label: L('Contract number', 'رقم العقد'), read: 'MOA-2026-C-0418', norm: L('Found in the contract register', 'موجود في سجل العقود'), conf: 0.99 },
  { id: 'project', label: L('Project', 'المشروع'), read: 'منظومات الري بالرش في محافظة واسط', norm: L('Project PRJ-WA-0418', 'المشروع PRJ-WA-0418'), conf: 0.98 },
  { id: 'contractor', label: L('Contractor', 'المتعاقد'), read: 'شركة وادي الساقي للري', norm: L('Wadi Al-Saqi Irrigation, in the registry', 'وادي الساقي للري، في سجل الشركات'), conf: 0.97 },
  { id: 'certno', label: L('Certificate number', 'رقم الشهادة'), read: '6', norm: L('Interim certificate 6', 'شهادة مرحلية 6'), conf: 0.99 },
  { id: 'date', label: L('Date', 'التاريخ'), read: '1/12/2026', norm: L('Tue 1 Dec 2026', 'الثلاثاء 1 كانون الأول 2026'), conf: 0.99 },
  { id: 'period', label: L('Period', 'المدة'), read: 'من 1/11/2026 ولغاية 30/11/2026', norm: L('November 2026', 'تشرين الثاني 2026'), conf: 0.97 },
  { id: 'total', label: L('Total to date', 'المجموع لغاية تاريخه'), read: '6,380,060,000', norm: L('IQD 6.38 bn · 68% of the contract', '6.38 مليار د.ع · 68% من العقد'), conf: 0.98 },
  { id: 'due', label: L('Due on this certificate', 'المستحق بهذه الشهادة'), read: '900,000,000', norm: L('IQD 0.9 bn · request PR-0418-06', '0.9 مليار د.ع · المعاملة PR-0418-06'), conf: 0.98 },
  { id: 'received', label: L('Received by accounts, handwritten', 'تاريخ الورود، بخط اليد'), read: 'وردنا 2/12', norm: L('2 Dec 2026, or 7 Dec', '2 كانون الأول 2026، أو 7 كانون الأول'), conf: 0.61, hand: true },
  { id: 'signature', label: L('Signature', 'التوقيع'), read: L('Present', 'موجود'), norm: L('Resident engineer M. T.', 'المهندس المقيم م. ت.'), conf: 0.99 },
  { id: 'stamp', label: L('Stamp', 'الختم'), read: L('Present', 'موجود'), norm: L('Wasit Agriculture Directorate', 'مديرية زراعة واسط'), conf: 0.96 },
];

/** pages read in 2026 by document type; the share each reads without a person */
export const DOC_TYPES: { name: string; pages: number; auto: number }[] = [
  { name: L('Contracts', 'العقود'), pages: 468_000, auto: 0.97 },
  { name: L('Bills of quantities', 'جداول الكميات'), pages: 341_000, auto: 0.95 },
  { name: L('Completion certificates', 'شهادات الإنجاز'), pages: 263_000, auto: 0.94 },
  { name: L('Invoices', 'الفواتير'), pages: 168_000, auto: 0.98 },
];
export const PAGES_2026 = DOC_TYPES.reduce((a, d) => a + d.pages, 0); // 1,240,000
export const AUTO_SHARE = DOC_TYPES.reduce((a, d) => a + d.pages * d.auto, 0) / PAGES_2026; // 0.96

/** Pages read each month of 2026, adding up to the 1.24 million; December runs to the 9th. */
export const PAGES_BY_MONTH: { m: string; full: string; pages: number }[] = [
  { m: L('Jan', 'ك2'), full: L('January 2026', 'كانون الثاني 2026'), pages: 85_000 },
  { m: L('Feb', 'شباط'), full: L('February 2026', 'شباط 2026'), pages: 91_000 },
  { m: L('Mar', 'آذار'), full: L('March 2026', 'آذار 2026'), pages: 99_000 },
  { m: L('Apr', 'نيسان'), full: L('April 2026', 'نيسان 2026'), pages: 104_000 },
  { m: L('May', 'أيار'), full: L('May 2026', 'أيار 2026'), pages: 107_000 },
  { m: L('Jun', 'حزيران'), full: L('June 2026', 'حزيران 2026'), pages: 112_000 },
  { m: L('Jul', 'تموز'), full: L('July 2026', 'تموز 2026'), pages: 115_000 },
  { m: L('Aug', 'آب'), full: L('August 2026', 'آب 2026'), pages: 118_000 },
  { m: L('Sep', 'أيلول'), full: L('September 2026', 'أيلول 2026'), pages: 123_000 },
  { m: L('Oct', 'ت1'), full: L('October 2026', 'تشرين الأول 2026'), pages: 130_000 },
  { m: L('Nov', 'ت2'), full: L('November 2026', 'تشرين الثاني 2026'), pages: 126_000 },
  { m: L('Dec', 'ك1'), full: L('December 2026, to the 9th', 'كانون الأول 2026، حتى يوم 9'), pages: 30_000 },
];

/* ───────────────────────── Matching records ───────────────────────── */

export type EvidenceId = 'reg' | 'dir' | 'addr' | 'acct';
export const EVIDENCE: { id: EvidenceId; label: string; value: string; score: number }[] = [
  { id: 'reg', label: L('Same registration number', 'رقم التسجيل نفسه'), value: '4417 / 2009', score: 1 },
  { id: 'dir', label: L('Same authorised director', 'المدير المفوّض نفسه'), value: L('H. A. K.', 'ح. ع. ك.'), score: 0.97 },
  { id: 'addr', label: L('Same address', 'العنوان نفسه'), value: L('Al-Zubair, Basra', 'قضاء الزبير، البصرة'), score: 0.91 },
  { id: 'acct', label: L('Same bank account', 'الحساب المصرفي نفسه'), value: '•••• 4471', score: 1 },
];

/** shorter names for the sources where a record line has little room */
export const SOURCE_SHORT: Record<string, string> = {
  budget: L('Budget', 'الموازنة'),
  plan: L('Project register', 'سجل المشاريع'),
  tenders: L('Tenders', 'المناقصات'),
  docs: L('Contract documents', 'وثائق العقود'),
  payments: L('Payment requests', 'معاملات الصرف'),
  registry: L('Company registry', 'سجل الشركات'),
  debar: L('Debarment lists', 'قوائم الإقصاء'),
  bank: L('Bank accounts', 'الحسابات المصرفية'),
  imagery: L('Imagery', 'الصور الفضائية'),
  prices: L('Price lines', 'فقرات الأسعار'),
};

/** the same company as seven records spell it; `source` is an id in SOURCES */
export type MatchRecord = { id: string; name: string; script: 'ar' | 'en'; source: string; where?: string; ref: string; name_score: number; has: EvidenceId[]; note?: string };
export const MATCH_RECORDS: MatchRecord[] = [
  { id: 'r1', name: 'دار الفاو للمقاولات العامة', script: 'ar', source: 'registry', ref: '4417 / 2009', name_score: 1, has: ['reg', 'dir', 'addr'] },
  { id: 'r2', name: 'شركه دار الفاو للمقاولات', script: 'ar', source: 'tenders', where: L('Education', 'التربية'), ref: 'MOED-2025-T-0882', name_score: 0.9, has: ['reg', 'dir', 'addr'] },
  { id: 'r3', name: 'دار الفاو للمقاولاة العامة', script: 'ar', source: 'docs', where: L('read from a scan', 'مقروءة من نسخة ممسوحة'), ref: 'MOED-2025-C-2207', name_score: 0.95, has: ['reg', 'dir'], note: L('Typing error in the source', 'خطأ طباعي في المصدر') },
  { id: 'r4', name: 'Dar Al-Faw General Contracting', script: 'en', source: 'tenders', where: L('award notice', 'إعلان الإحالة'), ref: 'MOED-2025-C-2207', name_score: 0.93, has: ['reg', 'dir', 'acct'] },
  { id: 'r5', name: 'Dar Alfaw Gen. Contracting Co.', script: 'en', source: 'payments', ref: 'PR-2207-03', name_score: 0.81, has: ['dir', 'acct'] },
  { id: 'r6', name: 'DAR AL-FAW CONTRACTING', script: 'en', source: 'bank', ref: '•••• 4471', name_score: 0.84, has: ['acct', 'addr'] },
  { id: 'r7', name: 'Dar Al Faw for General Contracting', script: 'en', source: 'prices', where: L('Construction and Housing', 'الإعمار والإسكان'), ref: 'MOCH-2024-C-1180', name_score: 0.88, has: ['reg', 'addr'] },
];

export const PROFILE = {
  ar: 'دار الفاو للمقاولات العامة',
  en: 'Dar Al-Faw General Contracting',
  score: 0.98,
  project: 'PRJ-BA-2207',
};

/** uncertain pairs waiting for a person; 14 in all this week */
export type ReviewPair = { id: string; a: { name: string; source: string }; b: { name: string; source: string }; why: string; score: number };
export const REVIEW_WAITING = 14;
export const REVIEW: ReviewPair[] = [
  {
    id: 'q1',
    a: { name: 'نسيم النجف للهندسة', source: 'tenders' },
    b: { name: 'Naseem Al-Najaf Engineering Bureau', source: 'payments' },
    why: L('Same director and address; one record has no registration number', 'المدير والعنوان نفساهما، وأحد السجلّين بلا رقم تسجيل'),
    score: 0.88,
  },
  {
    id: 'q2',
    a: { name: 'Hamrin Power Works', source: 'tenders' },
    b: { name: 'حمرين لأعمال الطاقة والكهرباء', source: 'registry' },
    why: L('Same registration number; the names differ by two words', 'رقم التسجيل نفسه، ويختلف الاسمان بكلمتين'),
    score: 0.91,
  },
  {
    id: 'q3',
    a: { name: 'هور الجنوب لأعمال الماء', source: 'registry' },
    b: { name: 'هور الجنوب للمقاولات المائية', source: 'tenders' },
    why: L('Same address; different directors', 'العنوان نفسه، والمديران مختلفان'),
    score: 0.74,
  },
  {
    id: 'q4',
    a: { name: 'سومر لهندسة القنوات', source: 'registry' },
    b: { name: 'سومر للهندسة', source: 'prices' },
    why: L('Same city; different registration numbers', 'المدينة نفسها، ورقما التسجيل مختلفان'),
    score: 0.62,
  },
];

/* ───────────────────────── Other uses ───────────────────────── */

export type CapId = 'imagery' | 'reading' | 'matching' | 'forecast' | 'questions';
export const CAP_IDS: CapId[] = ['imagery', 'reading', 'matching', 'forecast', 'questions'];
export const CAP_LABEL: Record<CapId, string> = {
  imagery: L('Imagery', 'الصور الفضائية'),
  reading: L('Document reading', 'قراءة الوثائق'),
  matching: L('Record matching', 'مطابقة السجلات'),
  forecast: L('Forecasting', 'التنبؤ'),
  questions: L('Questions in Arabic', 'الأسئلة بالعربية'),
};
/** where each capability works today */
export const CAP_TODAY: Record<CapId, string> = {
  imagery: L('47,200 scenes of project sites', '47,200 صورة لمواقع المشاريع'),
  reading: L('1.24 M pages read in 2026', '1.24 مليون صفحة في 2026'),
  matching: L('63,000 companies from 88,400', '63,000 شركة من 88,400 تسجيل'),
  forecast: L('Spending to year end', 'الصرف حتى نهاية السنة'),
  questions: L('Answers cite their sources', 'إجابات تذكر مصادرها'),
}

export type UseId = 'customs' | 'medicine' | 'agriculture' | 'citizens';
export const USES: { id: UseId; title: string; text: string; adds: string; ask: string; caps: CapId[] }[] = [
  {
    id: 'customs',
    title: L('Customs and tax revenue', 'الإيرادات الكمركية والضريبية'),
    text: L(
      'Read customs declarations and invoices, and match importers to the company registry and tax files. Declared values are set beside the prices paid for the same goods.',
      'قراءة التصاريح الكمركية والفواتير، ومطابقة المستوردين مع سجل الشركات والملفات الضريبية، ووضع القيم المصرّح بها بجانب أسعار السلع نفسها.',
    ),
    adds: L('Customs declarations, tax files', 'التصاريح الكمركية، الملفات الضريبية'),
    ask: L('Which goods were declared this year below the price the state paid for the same goods?', 'ما السلع التي صُرّح عنها هذا العام بأقل من السعر الذي دفعته الدولة للسلع نفسها؟'),
    caps: ['reading', 'matching', 'forecast', 'questions'],
  },
  {
    id: 'medicine',
    title: L('Medicine supply for hospitals', 'تجهيز المستشفيات بالأدوية'),
    text: L(
      'Forecast what each hospital will use of essential medicines and compare it with stock and orders. Shortages show weeks ahead, by governorate.',
      'التنبؤ باستهلاك كل مستشفى من الأدوية الأساسية ومقارنته بالمخزون والطلبيات، فتظهر حالات النقص قبل أسابيع، حسب المحافظة.',
    ),
    adds: L('Hospital dispensing and stock records', 'سجلات الصرف والمخزون في المستشفيات'),
    ask: L('Which hospitals in Basra will run short of insulin before March?', 'أيّ مستشفيات البصرة سينفد لديها الأنسولين قبل آذار؟'),
    caps: ['forecast', 'reading', 'matching', 'questions'],
  },
  {
    id: 'agriculture',
    title: L('Agriculture', 'الزراعة'),
    text: L(
      'Measure the area planted with each crop from imagery every season, and set it beside the seed and fertiliser subsidies paid in each district.',
      'قياس المساحة المزروعة بكل محصول من الصور الفضائية في كل موسم، ووضعها بجانب دعم البذور والأسمدة المصروف في كل قضاء.',
    ),
    adds: L('Farmer register, subsidy payments', 'سجل المزارعين، مدفوعات الدعم'),
    ask: L('In which districts was fertiliser support paid for more land than was planted?', 'في أيّ الأقضية صُرف دعم الأسمدة لمساحة أكبر مما زُرع فعلاً؟'),
    caps: ['imagery', 'matching', 'forecast', 'questions'],
  },
  {
    id: 'citizens',
    title: L('Citizen services', 'خدمات المواطنين'),
    text: L(
      'Read complaints and requests in Arabic, typed or handwritten, and route each to the office that owns it. Repeated complaints about one service or place show together.',
      'قراءة الشكاوى والطلبات بالعربية، مطبوعة أو مكتوبة بخط اليد، وإحالة كل منها إلى الدائرة المختصة، فتظهر معاً الشكاوى المتكررة عن خدمة أو مكان واحد.',
    ),
    adds: L('Complaints and requests from service offices', 'الشكاوى والطلبات من دوائر الخدمات'),
    ask: L('Which complaints about water supply in Najaf are still open after 30 days?', 'ما الشكاوى المتعلقة بتجهيز الماء في النجف التي ما زالت مفتوحة بعد 30 يوماً؟'),
    caps: ['reading', 'matching', 'questions'],
  },
];
