import { L } from '../lib/i18n';

/**
 * Synthetic. The Data page: how each of the 10 sources in spend.ts is loaded, checked and joined; one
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
      [L('Tender number', 'رقم المناقصة'), 'MOA-2026-C-0418'],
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
    dupes: 517,
    fields: [L('Registration number', 'رقم التسجيل'), L('Name in Arabic', 'الاسم بالعربية'), L('Name in English', 'الاسم بالإنجليزية'), L('Directors', 'المدراء المفوّضون'), L('Owners', 'المالكون'), L('Address', 'العنوان')],
    keys: ['company'],
    sample: [
      [L('Registration', 'التسجيل'), '4417 / 2009'],
      [L('Name', 'الاسم'), 'دار الكوفة للمقاولات العامة'],
      [L('Authorised director', 'المدير المفوّض'), L('H. A. K.', 'ح. ع. ك.')],
      [L('Address', 'العنوان'), L('Al-Sahla, Kufa, Najaf', 'حي السهلة، الكوفة، النجف')],
    ],
    more: 'matching',
  },
  debar: {
    owner: L('Ministry of Planning, with published international lists', 'وزارة التخطيط، مع القوائم الدولية المنشورة'),
    count: L('2,940 entries', '2,940 قيداً'),
    loaded: '06:02',
    quality: 1,
    dupes: 12,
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
      [L('Holder', 'صاحب الحساب'), 'DAR AL-KUFA CONSTRUCTION'],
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
      [L('Scene', 'الصورة'), L('10 Nov 2026', '10 تشرين الثاني 2026')],
      [L('Cloud cover', 'الغطاء الغيمي'), '0%'],
      [L('Pivot units counted', 'المنظومات المحوريّة المحصاة'), '13'],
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
  { id: 'addr', label: L('Same address', 'العنوان نفسه'), value: L('Al-Sahla, Kufa, Najaf', 'حي السهلة، الكوفة، النجف'), score: 0.91 },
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
  { id: 'r1', name: 'دار الكوفة للمقاولات العامة', script: 'ar', source: 'registry', ref: '4417 / 2009', name_score: 1, has: ['reg', 'dir', 'addr'] },
  { id: 'r2', name: 'شركة دار الكوفه للمقاولات', script: 'ar', source: 'tenders', where: L('Education', 'التربية'), ref: 'MOED-2025-T-0882', name_score: 0.9, has: ['reg', 'dir', 'addr'] },
  { id: 'r3', name: 'دار الكوفة للمقاولاة العامة', script: 'ar', source: 'docs', where: L('read from a scan', 'مقروءة من نسخة ممسوحة'), ref: 'MOED-2025-C-2207', name_score: 0.95, has: ['reg', 'dir'], note: L('Typing error in the source', 'خطأ طباعي في المصدر') },
  { id: 'r4', name: 'Dar Al-Kufa General Construction', script: 'en', source: 'tenders', where: L('award notice', 'إعلان الإحالة'), ref: 'MOED-2025-C-2207', name_score: 0.93, has: ['reg', 'dir', 'acct'] },
  { id: 'r5', name: 'Dar Alkufa Gen. Contracting Co.', script: 'en', source: 'payments', ref: 'PR-2207-03', name_score: 0.81, has: ['dir', 'acct'] },
  { id: 'r6', name: 'DAR AL-KUFA CONSTRUCTION', script: 'en', source: 'bank', ref: '•••• 4471', name_score: 0.84, has: ['acct', 'addr'] },
  { id: 'r7', name: 'Dar Al Kufa for General Contracting', script: 'en', source: 'prices', where: L('Construction and Housing', 'الإعمار والإسكان'), ref: 'MOCH-2024-C-1180', name_score: 0.88, has: ['reg', 'addr'] },
];

export const PROFILE = {
  ar: 'دار الكوفة للمقاولات العامة',
  en: 'Dar Al-Kufa General Construction',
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
