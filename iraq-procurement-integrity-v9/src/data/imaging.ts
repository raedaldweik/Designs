/**
 * Synthetic. The storyline V9 follows across every page: tender MOH-2026-T-1162, MRI and CT systems for six
 * teaching hospitals. Every page that tells part of it reads these figures, so the documents, the price
 * analysis, the answer in Ask, the supplier graph and the agent assessment all say the same thing.
 *
 * The story in one breath: one bid was received and is recommended for award at IQD 64.2 bn. The same twelve
 * systems cost IQD 45.2 bn at the median unit prices of 9 comparable supply contracts (adjusted to Dec 2026 and
 * the same configuration): 42% more, IQD 19.0 bn. Clause 2.4 of the specification asks for a 71 cm magnet bore
 * and a coil connector built into the table; of the four 1.5 T models on the market (fictional Models A–D) only
 * Model A meets it, and the one bidder is Model A's sole distributor in Iraq. Two firms that bid on the two
 * earlier imaging tenders share its signatory and list one phone between them; they did not bid this time.
 *
 * Indicators are for review. None of this establishes wrongdoing; the signature is planned for 15 Dec and a
 * person decides what happens before it. Model names are fictional; no real manufacturer is meant.
 */
import { L } from '../lib/i18n';

/* ───────────────────────── the tender ───────────────────────── */

export const T1162 = {
  id: 'MOH-2026-T-1162',
  short: 'T-1162',
  title: L('MRI and CT systems for six teaching hospitals', 'أجهزة الرنين المغناطيسي والمفراس لستة مستشفيات تعليمية'),
  shortTitle: L('MRI and CT, six hospitals', 'رنين ومفراس لستة مستشفيات'),
  ministry: 'moh',
  buyer: L('Ministry of Health', 'وزارة الصحة'),
  where: L('Baghdad', 'بغداد'),
  /** where the systems go: governorates only, no hospital is named */
  sites: [L('Baghdad', 'بغداد'), L('Baghdad', 'بغداد'), L('Basra', 'البصرة'), L('Nineveh', 'نينوى'), L('Najaf', 'النجف'), L('Babil', 'بابل')],
  method: L('Open tender, lowest compliant bid', 'مناقصة عامة، أوطأ عطاء مستوفٍ للشروط'),

  /** IQD bn */
  estimate: 52.0,
  bid: 64.2,
  comparable: 45.2,
  /** bid less comparable: shown as "IQD 19.0 bn above comparable contracts", never as a loss */
  above: 19.0,
  /** bid as % of comparable, and the difference */
  priceIndex: 142,
  abovePct: 42,
  /** bid against the ministry's own estimate */
  aboveEstimatePct: 23,

  bids: 1,
  registered: 7,
  bidder: 'lam',
  bidderName: L('Lamassu Medical Systems', 'لاماسو للأنظمة الطبية'),
  score: 88,

  /** all weekdays (Sun–Thu) */
  dates: {
    notice: L('12 Oct 2026', '12 تشرين الأول 2026'),
    clarification: L('22 Oct 2026', '22 تشرين الأول 2026'),
    opened: L('2 Nov 2026', '2 تشرين الثاني 2026'),
    evaluation: L('23 Nov 2026', '23 تشرين الثاني 2026'),
    recommended: L('3 Dec 2026', '3 كانون الأول 2026'),
    objectionCloses: L('10 Dec 2026', '10 كانون الأول 2026'),
    signature: L('15 Dec 2026', '15 كانون الأول 2026'),
  },
  /** from the demo clock, Wed 9 Dec 2026 */
  daysToSignature: 6,
} as const;

/* ───────────────────────── the price lines ───────────────────────── */

export type PriceLine = {
  id: string;
  item: string;
  qty: number;
  /** IQD bn a unit, as bid */
  unit: number;
  /** IQD bn a unit, median of the comparable contracts */
  median: number;
  /** IQD bn, as bid and at the median */
  total: number;
  totalMedian: number;
  /** % above the median */
  pct: number;
  /** how many comparable contracts priced this line */
  n: number;
  /** IQD bn a unit: the lowest and highest comparable price */
  lo?: number;
  hi?: number;
};

export const LINES: PriceLine[] = [
  { id: 'mri', item: L('MRI system, 1.5 T', 'جهاز رنين مغناطيسي 1.5 تسلا'), qty: 6, unit: 5.9, median: 4.05, total: 35.4, totalMedian: 24.3, pct: 46, n: 7, lo: 3.92, hi: 4.24 },
  { id: 'ct', item: L('CT scanner, 128-slice', 'جهاز مفراس 128 مقطعاً'), qty: 6, unit: 2.85, median: 2.05, total: 17.1, totalMedian: 12.3, pct: 39, n: 7, lo: 1.95, hi: 2.11 },
  { id: 'site', item: L('Site preparation and RF shielding', 'تهيئة الموقع والعزل الترددي'), qty: 6, unit: 0.95, median: 0.8, total: 5.7, totalMedian: 4.8, pct: 19, n: 6 },
  { id: 'install', item: L('Installation and training', 'النصب والتدريب'), qty: 6, unit: 0.25, median: 0.2, total: 1.5, totalMedian: 1.2, pct: 25, n: 9 },
  { id: 'maint', item: L('Maintenance, five years, all 12 systems', 'الصيانة لخمس سنوات لجميع الأجهزة الـ12'), qty: 1, unit: 4.5, median: 2.6, total: 4.5, totalMedian: 2.6, pct: 73, n: 5 },
];
/** checks: 35.4 + 17.1 + 5.7 + 1.5 + 4.5 = 64.2 · 24.3 + 12.3 + 4.8 + 1.2 + 2.6 = 45.2 */

export const PRICE_BASIS = L(
  'Comparable prices are adjusted to December 2026 and to the same configuration. A difference is a question for the committee, not a finding.',
  'الأسعار المماثلة معدّلة إلى كانون الأول 2026 وإلى المواصفات نفسها. والفرق سؤال يُوجَّه إلى اللجنة وليس مخالفة.',
);

/** The 9 comparable supply contracts. IQD bn a unit; null where the contract did not buy the item. */
export type Comparable = { id: string; buyer: string; year: number; mri: number | null; ct: number | null; mriQty: number; ctQty: number };
export const COMPARABLES: Comparable[] = [
  { id: 'MOH-2024-T-0318', buyer: L('Basra Health Directorate', 'دائرة صحة البصرة'), year: 2024, mri: 3.92, ct: 1.98, mriQty: 2, ctQty: 2 },
  { id: 'MOH-2024-T-0577', buyer: L('Nineveh Health Directorate', 'دائرة صحة نينوى'), year: 2024, mri: 4.1, ct: null, mriQty: 1, ctQty: 0 },
  { id: 'MOH-2025-T-0102', buyer: L('Ministry of Health', 'وزارة الصحة'), year: 2025, mri: null, ct: 2.11, mriQty: 0, ctQty: 3 },
  { id: 'MOH-2025-T-0466', buyer: L('Najaf Health Directorate', 'دائرة صحة النجف'), year: 2025, mri: 4.05, ct: 2.02, mriQty: 2, ctQty: 1 },
  { id: 'MOHE-2025-T-0219', buyer: L('Ministry of Higher Education', 'وزارة التعليم العالي'), year: 2025, mri: 4.24, ct: null, mriQty: 1, ctQty: 0 },
  { id: 'MOH-2025-T-0790', buyer: L('Diyala Health Directorate', 'دائرة صحة ديالى'), year: 2025, mri: null, ct: 2.08, mriQty: 0, ctQty: 2 },
  { id: 'MOH-2025-T-0845', buyer: L('Kirkuk Health Directorate', 'دائرة صحة كركوك'), year: 2025, mri: 3.96, ct: 1.95, mriQty: 1, ctQty: 1 },
  { id: 'MOH-2026-T-0241', buyer: L('Dhi Qar Health Directorate', 'دائرة صحة ذي قار'), year: 2026, mri: 4.18, ct: 2.09, mriQty: 2, ctQty: 2 },
  { id: 'MOH-2026-T-0730', buyer: L('Babil Health Directorate', 'دائرة صحة بابل'), year: 2026, mri: 4.02, ct: 2.05, mriQty: 1, ctQty: 1 },
];
/** medians: MRI 4.05 (7 contracts), CT 2.05 (7 contracts) */

/* ───────────────────────── the specification ───────────────────────── */

/** Clause 2.4 of the technical specification, as written in Arabic, with an English reading. */
export const CLAUSE = {
  no: '2.4',
  page: 23,
  pages: 64,
  doc: L('Technical specification, volume 2', 'دفتر المواصفات الفنية، الجزء الثاني'),
  ar: '2.4 جهاز الرنين المغناطيسي: شدة المجال المغناطيسي 1.5 تسلا، وقطر فتحة المغناطيس لا يقل عن 71 سم، مع طقم ملفات للرأس والرقبة لا يقل عن 48 قناة يتصل بموصل مدمج في طاولة المريض، ونظام تبريد لا يفقد الهيليوم.',
  en: '2.4 MRI system: field strength 1.5 T; magnet bore no less than 71 cm; a head and neck coil of at least 48 channels connecting through a connector built into the patient table; cooling with zero helium boil-off.',
};

export type ReqId = 'field' | 'bore' | 'coil' | 'connector' | 'cooling';
export const REQUIREMENTS: { id: ReqId; label: string; need: string }[] = [
  { id: 'field', label: L('Field strength', 'شدة المجال'), need: L('1.5 T', '1.5 تسلا') },
  { id: 'bore', label: L('Magnet bore', 'قطر فتحة المغناطيس'), need: L('71 cm or more', '71 سم فأكثر') },
  { id: 'coil', label: L('Head and neck coil', 'ملف الرأس والرقبة'), need: L('48 channels or more', '48 قناة فأكثر') },
  { id: 'connector', label: L('Coil connector', 'موصل الملفات'), need: L('Built into the table', 'مدمج في الطاولة') },
  { id: 'cooling', label: L('Cooling', 'التبريد'), need: L('Zero helium boil-off', 'بلا فقدان للهيليوم') },
];

/** The four 1.5 T models read from their public datasheets. Fictional. */
export type Model = { id: string; name: string; distributors: number; values: Record<ReqId, string>; meets: Record<ReqId, boolean> };
export const MODELS: Model[] = [
  {
    id: 'A', name: L('Model A', 'الطراز A'), distributors: 1,
    values: { field: '1.5 T', bore: L('71 cm', '71 سم'), coil: L('48 ch', '48 قناة'), connector: L('In table', 'في الطاولة'), cooling: L('Zero boil-off', 'بلا فقدان') },
    meets: { field: true, bore: true, coil: true, connector: true, cooling: true },
  },
  {
    id: 'B', name: L('Model B', 'الطراز B'), distributors: 3,
    values: { field: '1.5 T', bore: L('70 cm', '70 سم'), coil: L('64 ch', '64 قناة'), connector: L('On the coil', 'على الملف'), cooling: L('Zero boil-off', 'بلا فقدان') },
    meets: { field: true, bore: false, coil: true, connector: false, cooling: true },
  },
  {
    id: 'C', name: L('Model C', 'الطراز C'), distributors: 2,
    values: { field: '1.5 T', bore: L('70 cm', '70 سم'), coil: L('48 ch', '48 قناة'), connector: L('In table', 'في الطاولة'), cooling: L('Yearly top-up', 'تعبئة سنوية') },
    meets: { field: true, bore: false, coil: true, connector: true, cooling: false },
  },
  {
    id: 'D', name: L('Model D', 'الطراز D'), distributors: 1,
    values: { field: '1.5 T', bore: L('60 cm', '60 سم'), coil: L('32 ch', '32 قناة'), connector: L('On the coil', 'على الملف'), cooling: L('Zero boil-off', 'بلا فقدان') },
    meets: { field: true, bore: false, coil: false, connector: false, cooling: true },
  },
];
export const SPEC_FINDING = L(
  'Only Model A meets clause 2.4. Models B and C differ by 1 cm of bore. The specification’s own justification asks for wide-bore access for larger patients and children, which a 70 cm bore also gives.',
  'لا يستوفي الفقرة 2.4 إلا الطراز A. ويختلف الطرازان B وC عنه بسنتيمتر واحد في قطر الفتحة. ويبرّر دفتر المواصفات نفسه الشرطَ بالحاجة إلى فتحة واسعة للمرضى ذوي الأوزان الكبيرة والأطفال، وهو ما توفره فتحة 70 سم أيضاً.',
);

/** The documents in the tender file, as read. */
export type DocId = 'spec' | 'clar' | 'bid' | 'auth' | 'eval' | 'sheets';
export type FileDoc = { id: DocId; title: string; lang: 'ar' | 'en' | 'ar+en'; pages: number; kind: string; date: string };
export const DOCS: FileDoc[] = [
  { id: 'spec', title: L('Technical specification, volume 2', 'دفتر المواصفات الفنية، الجزء الثاني'), lang: 'ar', pages: 64, kind: L('Scanned, typed', 'ممسوح ضوئياً، مطبوع'), date: T1162.dates.notice },
  { id: 'clar', title: L('Clarification minutes', 'محضر الاستيضاحات'), lang: 'ar', pages: 4, kind: L('Scanned, typed and signed', 'ممسوح ضوئياً، مطبوع وموقَّع'), date: T1162.dates.clarification },
  { id: 'bid', title: L('Bid and price schedule, Lamassu', 'العطاء وجدول الأسعار، لاماسو'), lang: 'ar+en', pages: 38, kind: L('Scanned, typed', 'ممسوح ضوئياً، مطبوع'), date: T1162.dates.opened },
  { id: 'auth', title: L('Manufacturer’s authorisation, Model A', 'تخويل الشركة المصنّعة، الطراز A'), lang: 'en', pages: 1, kind: L('Scanned, stamped', 'ممسوح ضوئياً، مختوم'), date: T1162.dates.opened },
  { id: 'eval', title: L('Evaluation committee report', 'تقرير لجنة تحليل وتقييم العطاءات'), lang: 'ar', pages: 9, kind: L('Scanned, typed and handwritten', 'ممسوح ضوئياً، مطبوع ومكتوب بخط اليد'), date: T1162.dates.evaluation },
  { id: 'sheets', title: L('Datasheets, Models A to D', 'النشرات الفنية للطرز من A إلى D'), lang: 'en', pages: 16, kind: L('Public PDF', 'ملف PDF عام'), date: L('2026', '2026') },
];
/** what the clarification minutes record: a request to accept 70 cm, declined */
export const CLARIFICATION = L(
  'On 22 Oct a supplier asked whether a 70 cm bore would be accepted. The committee answered that clause 2.4 stands as written.',
  'في 22 تشرين الأول سأل أحد المجهّزين عن قبول فتحة بقطر 70 سم، فأجابت اللجنة بأن الفقرة 2.4 تبقى كما هي.',
);

/* ───────────────────────── the bidder, matched across sources ───────────────────────── */

/** The one company, as each source spells it. Matched on registry and tax numbers, phone and address. */
export const SPELLINGS: { source: string; text: string; dir: 'rtl' | 'ltr'; on: string }[] = [
  { source: L('Company registry', 'سجل الشركات'), text: 'شركة لاماسو للأنظمة الطبية المحدودة', dir: 'rtl', on: L('Registry no. 2015-B-04417', 'رقم التسجيل 2015-B-04417') },
  { source: L('Tax authority', 'الهيئة العامة للضرائب'), text: 'LAMASSU MEDICAL SYSTEMS LLC', dir: 'ltr', on: L('Tax no. ••• 3318', 'الرقم الضريبي ••• 3318') },
  { source: L('Bid cover letter', 'كتاب تقديم العطاء'), text: 'Lamassu Medical Systems Co.', dir: 'ltr', on: L('Registry no. on the letterhead', 'رقم التسجيل في ترويسة الكتاب') },
  { source: L('Bank guarantee', 'خطاب الضمان'), text: 'لاماسو للانظمه الطبيه', dir: 'rtl', on: L('Tax no. and address', 'الرقم الضريبي والعنوان') },
  { source: L('Manufacturer’s authorisation', 'تخويل الشركة المصنّعة'), text: 'Lamasu Medical Sys.', dir: 'ltr', on: L('Address and phone', 'العنوان والهاتف') },
  { source: L('Customs import records', 'سجلات الاستيراد الكمركية'), text: 'LAMMASU MEDICAL', dir: 'ltr', on: L('Tax no.', 'الرقم الضريبي') },
];
export const MATCH_CONFIDENCE = 0.97;

/* ───────────────────────── the connections ───────────────────────── */

export const RING = {
  id: 'imaging',
  firms: ['lam', 'nim', 'ash'],
  signatory: L('N. A. F.', 'ن. ع. ف.'),
  phone: '+964 7•• ••• 1180',
  /** the two earlier imaging tenders, both awarded */
  earlier: [
    { id: 'T-0871', title: L('Cath-lab equipment', 'أجهزة قسطرة القلب'), value: 32.9, winner: 'nim', bidders: ['nim', 'lam', 'ash'] },
    { id: 'T-0644', title: L('Digital radiography', 'أشعة رقمية'), value: 34.4, winner: 'lam', bidders: ['lam', 'ash', 'nim'] },
  ],
  facts: [
    L('One person signs for all three firms', 'شخص واحد مخوَّل بالتوقيع عن الشركات الثلاث'),
    L('Nimrud and Ashur list the same phone', 'تسجّل نمرود وآشور رقم الهاتف نفسه'),
    L('The three bid against each other on the two earlier imaging tenders: Nimrud won one, Lamassu the other', 'تنافست الشركات الثلاث في مناقصتي التصوير السابقتين، ففازت نمرود بإحداهما ولاماسو بالأخرى'),
    L('Nimrud and Ashur did not bid on T-1162', 'لم تتقدّم نمرود وآشور بعطاء في المناقصة T-1162'),
  ],
  note: L('Shown for review. A link on its own is not a finding.', 'تُعرض للمراجعة، والصلة وحدها ليست مخالفة.'),
};

/* ───────────────────────── the assessment the agents prepare ───────────────────────── */

export const ASSESSMENT = {
  id: 'PA-1162-01',
  title: L('Procurement assessment, T-1162', 'تقييم إجراءات التعاقد، المناقصة T-1162'),
  /** what the reviewer is asked to choose between; a person decides */
  options: [
    { id: 'justify', title: L('Ask the committee to justify prices and clause 2.4 before signature', 'الطلب من اللجنة تبرير الأسعار والفقرة 2.4 قبل التوقيع'), recommended: true },
    { id: 'proceed', title: L('Proceed to signature on 15 Dec as planned', 'المضي إلى التوقيع في 15 كانون الأول كما هو مقرر') },
    { id: 'refer', title: L('Refer the file to the ministry’s inspector', 'إحالة الملف إلى المفتش في الوزارة') },
  ],
  sources: 6,
  citations: 14,
};

/* ───────────────────────── the platform, for the technology moments ───────────────────────── */

/** The names the technology moments use, so every page shows the same project, datasets and region. All proposed. */
export const GCP = {
  project: 'iq-ndap-demo',
  region: 'me-central1',
  regionName: L('Doha', 'الدوحة'),
  datasets: {
    procurement: 'procurement',
    registry: 'registry',
    documents: 'documents',
    graph: 'supplier_graph',
  },
};

/** The price comparison, as one query. Shown on Ask, Data and Agents so all three read the same SQL. */
export const PRICE_SQL = `-- Unit prices in T-1162 against comparable supply contracts
WITH comparable AS (
  SELECT item_code,
         APPROX_QUANTILES(unit_price_iqd_adj, 2)[OFFSET(1)] AS median_price,
         COUNT(DISTINCT contract_id)                         AS contracts
  FROM \`iq-ndap-demo.procurement.contract_lines\`
  WHERE item_code IN ('MRI-1.5T', 'CT-128')
    AND award_date >= '2024-01-01'
    AND tender_id != 'MOH-2026-T-1162'
  GROUP BY item_code
)
SELECT b.item_code,
       b.quantity,
       b.unit_price_iqd                                         AS bid_price,
       c.median_price,
       ROUND(100 * (b.unit_price_iqd / c.median_price - 1))     AS pct_above,
       c.contracts
FROM \`iq-ndap-demo.procurement.bid_lines\` AS b
JOIN comparable AS c USING (item_code)
WHERE b.tender_id = 'MOH-2026-T-1162'
ORDER BY pct_above DESC;`;
