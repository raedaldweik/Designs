/**
 * Synthetic. The Documents page: the tender file of MOH-2026-T-1162 as it was read. One page of each document is
 * drawn as a facsimile; every field read from it keeps the page and the lines it came from, how sure the reading
 * is, and the typed value the structured output carries. Readings were prepared in advance from these synthetic
 * pages; no service is called. Confidence scores are illustrative.
 *
 * The figures are the ones in imaging.ts: the price lines (LINES), clause 2.4 (CLAUSE), the four models (MODELS),
 * the dates of the tender. Lines on a page are numbered as the layout reader numbers them: the printed lines of the
 * body, from the top, without the letterhead.
 */
import { AR, L } from '../lib/i18n';
import { arCount } from '../lib/format';
import { LINES, MODELS, T1162, type DocId, type ReqId } from './imaging';

export type ModelId = 'A' | 'B' | 'C' | 'D';
export const MODEL_IDS: ModelId[] = ['A', 'B', 'C', 'D'];

/** A value the structured output carries: a number, text, true or false, nothing, or a small record. */
export type JsonValue = string | number | boolean | null | { [k: string]: string | number | boolean | null };

/** One field read from a page. */
export type ReadField = {
  /** unique on the page, and the id of the region drawn on the facsimile */
  id: string;
  doc: DocId;
  /** the datasheets only: which model's page */
  model?: ModelId;
  page: number;
  /** first and last printed line */
  lines: [number, number];
  label: string;
  /** as printed, in the script of the page */
  printed: string;
  /** the value read, in the interface language */
  reading: string;
  conf: number;
  /** the key in the structured output, and its typed value */
  key: string;
  value: JsonValue;
  /** a requirement of clause 2.4 that this field states or answers */
  req?: ReqId;
  /** sent to a person: the readings to choose between, and why the reader is unsure */
  person?: { options: string[]; why: string };
};

/** What each document is, as the reader treated it. */
export type DocRead = {
  /** the page drawn on the facsimile; for the datasheets, the first model's page */
  page: number;
  /** the direction of the printed page */
  dir: 'rtl' | 'ltr';
  read: string;
  schema: string;
  instruction: string;
};

export const DOC_READ: Record<DocId, DocRead> = {
  spec: {
    page: 23,
    dir: 'rtl',
    read: L('Read 12 Oct', 'قُرئ في 12 تشرين الأول'),
    schema: 'spec_clause',
    instruction: L(
      'Read clause 2.4 on this page. Return each requirement for the MRI system as a typed field, quote the Arabic exactly and give the page and lines. Return null for anything the page does not state.',
      'اقرأ الفقرة 2.4 في هذه الصفحة. أعِد كل شرط من شروط جهاز الرنين المغناطيسي حقلاً محدّد النوع، وانقل النص العربي حرفياً مع رقم الصفحة والأسطر. وأعِد null لكل ما لا تذكره الصفحة.',
    ),
  },
  clar: {
    page: 2,
    dir: 'rtl',
    read: L('Read 22 Oct', 'قُرئ في 22 تشرين الأول'),
    schema: 'clarification_minutes',
    instruction: L(
      'Read the clarification minutes. Return each question about clause 2.4, the committee’s answer, who asked, the date and the signatures, with page and lines. Do not name anyone the minutes do not name.',
      'اقرأ محضر الاستيضاحات. أعِد كل سؤال عن الفقرة 2.4 وجواب اللجنة عنه ومن سأله والتاريخ والتواقيع، مع رقم الصفحة والأسطر. ولا تذكر اسم أحد لم يذكره المحضر.',
    ),
  },
  bid: {
    page: 31,
    dir: 'rtl',
    read: L('Read today 06:04', 'قُرئ اليوم 06:04'),
    schema: 'price_schedule',
    instruction: L(
      'Read the price schedule. Return one row per line with item, quantity, unit price and amount in IQD, check the total and the amount in words, and mark handwritten or covered values for a person to confirm.',
      'اقرأ جدول الأسعار. أعِد صفاً لكل فقرة بالمادة والكمية وسعر الوحدة والمبلغ بالدينار، وتحقّق من المجموع ومن المبلغ كتابةً، وأحِل القيم المكتوبة بخط اليد أو المغطّاة إلى موظف لتأكيدها.',
    ),
  },
  auth: {
    page: 1,
    dir: 'ltr',
    read: L('Read today 06:04', 'قُرئ اليوم 06:04'),
    schema: 'manufacturer_authorisation',
    instruction: L(
      'Read the manufacturer’s authorisation. Return the distributor as written, whether it is exclusive, the product, the tender, the dates and whether it is signed and stamped.',
      'اقرأ تخويل الشركة المصنّعة. أعِد اسم الموزّع كما كُتب، وهل التخويل حصري، والمنتج، والمناقصة، والتواريخ، وهل الكتاب موقّع ومختوم.',
    ),
  },
  eval: {
    page: 9,
    dir: 'rtl',
    read: L('Read 23 Nov', 'قُرئ في 23 تشرين الثاني'),
    schema: 'evaluation_recommendation',
    instruction: L(
      'Read the committee’s recommendation. Return the bids received, the recommended bidder and amount, the estimate and the signatures. Mark handwritten values and signatures you cannot read with certainty for a person to confirm.',
      'اقرأ توصية اللجنة. أعِد عدد العطاءات المستلمة ومقدّم العطاء الموصى بالإحالة عليه والمبلغ والكلفة التخمينية والتواقيع. وأحِل إلى موظف كل قيمة أو توقيع بخط اليد لا يمكن قراءته بثقة.',
    ),
  },
  sheets: {
    page: 3,
    dir: 'ltr',
    read: L('Read 3 Dec', 'قُرئ في 3 كانون الأول'),
    schema: 'mri_datasheet',
    instruction: L(
      'Read the technical data on this datasheet. Return the field strength, bore, cooling, head and neck coil channels and coil connection, with page and line.',
      'اقرأ البيانات الفنية في هذه النشرة. أعِد شدة المجال وقطر الفتحة ونظام التبريد وعدد قنوات ملف الرأس والرقبة وطريقة توصيل الملفات، مع رقم الصفحة والسطر.',
    ),
  },
};

/** the datasheet page of each model, 4 pages a model */
export const SHEET_PAGE: Record<ModelId, number> = { A: 3, B: 7, C: 11, D: 15 };

/* ───────────────────────── the specification, page 23 ───────────────────────── */

const SPEC: ReadField[] = [
  { id: 'spec.clause', doc: 'spec', page: 23, lines: [9, 12], label: L('Clause', 'الفقرة'), printed: '2.4 جهاز الرنين المغناطيسي', reading: L('2.4, MRI system', '2.4، جهاز الرنين المغناطيسي'), conf: 0.99, key: 'clause', value: '2.4' },
  { id: 'spec.field', doc: 'spec', page: 23, lines: [9, 9], label: L('Field strength', 'شدة المجال'), printed: 'شدة المجال المغناطيسي 1.5 تسلا', reading: L('1.5 T', '1.5 تسلا'), conf: 0.99, key: 'field_strength_t', value: 1.5, req: 'field' },
  { id: 'spec.bore', doc: 'spec', page: 23, lines: [10, 10], label: L('Magnet bore', 'قطر فتحة المغناطيس'), printed: 'قطر فتحة المغناطيس لا يقل عن 71 سم', reading: L('71 cm or more', '71 سم فأكثر'), conf: 0.98, key: 'bore_min_cm', value: 71, req: 'bore' },
  { id: 'spec.coil', doc: 'spec', page: 23, lines: [10, 11], label: L('Head and neck coil', 'ملف الرأس والرقبة'), printed: 'طقم ملفات للرأس والرقبة لا يقل عن 48 قناة', reading: L('48 channels or more', '48 قناة فأكثر'), conf: 0.98, key: 'head_neck_coil_min_channels', value: 48, req: 'coil' },
  { id: 'spec.connector', doc: 'spec', page: 23, lines: [11, 11], label: L('Coil connector', 'موصل الملفات'), printed: 'يتصل بموصل مدمج في طاولة المريض', reading: L('Built into the patient table', 'مدمج في طاولة المريض'), conf: 0.97, key: 'coil_connector', value: 'built_into_table', req: 'connector' },
  { id: 'spec.cooling', doc: 'spec', page: 23, lines: [12, 12], label: L('Cooling', 'التبريد'), printed: 'نظام تبريد لا يفقد الهيليوم', reading: L('Zero helium boil-off', 'بلا فقدان للهيليوم'), conf: 0.97, key: 'helium_boil_off', value: 'zero', req: 'cooling' },
  { id: 'spec.reason', doc: 'spec', page: 23, lines: [13, 14], label: L('Stated reason', 'المبرّر المذكور'), printed: 'فتحة واسعة تتيح فحص المرضى ذوي الأوزان الكبيرة والأطفال', reading: L('A wide bore for larger patients and children', 'فتحة واسعة للمرضى ذوي الأوزان الكبيرة والأطفال'), conf: 0.96, key: 'stated_reason', value: 'wide_bore_access' },
];

/* ───────────────────────── the clarification minutes, page 2 ───────────────────────── */

const CLAR: ReadField[] = [
  { id: 'clar.asker', doc: 'clar', page: 2, lines: [3, 3], label: L('Asked by', 'السائل'), printed: 'السؤال (3)', reading: L('A supplier; the minutes do not name it', 'أحد المجهّزين، ولا يذكر المحضر اسمه'), conf: 0.95, key: 'asked_by', value: null },
  { id: 'clar.q', doc: 'clar', page: 2, lines: [3, 4], label: L('Question', 'السؤال'), printed: 'هل تُقبل أجهزة رنين مغناطيسي بقطر فتحة 70 سم بدلاً من 71 سم الواردة في الفقرة 2.4؟', reading: L('Would a 70 cm bore be accepted instead of 71 cm?', 'هل تُقبل فتحة بقطر 70 سم بدلاً من 71 سم؟'), conf: 0.97, key: 'question', value: 'accept_bore_70cm', req: 'bore' },
  { id: 'clar.a', doc: 'clar', page: 2, lines: [5, 5], label: L('Committee’s answer', 'جواب اللجنة'), printed: 'تبقى الفقرة 2.4 من دفتر المواصفات كما وردت دون تعديل.', reading: L('Clause 2.4 stands as written', 'تبقى الفقرة 2.4 كما وردت'), conf: 0.98, key: 'answer', value: 'clause_unchanged' },
  { id: 'clar.date', doc: 'clar', page: 2, lines: [10, 10], label: L('Date', 'التاريخ'), printed: '22/10/2026', reading: T1162.dates.clarification, conf: 0.99, key: 'date', value: '2026-10-22' },
  { id: 'clar.signed', doc: 'clar', page: 2, lines: [12, 14], label: L('Signatures', 'التواقيع'), printed: 'رئيس اللجنة · عضو · عضو', reading: L('Signed by all 3 members', 'وقّعه الأعضاء الثلاثة'), conf: 0.94, key: 'signed_by_members', value: 3 },
];

/* ───────────────────────── the bid, page 31: the price schedule ───────────────────────── */

/** the item codes the price lines are stored under; MRI-1.5T and CT-128 are the ones PRICE_SQL compares */
export const ITEM_CODE: Record<string, string> = { mri: 'MRI-1.5T', ct: 'CT-128', site: 'SITE-RF', install: 'INSTALL-TRAIN', maint: 'MAINT-5Y' };
/** each line of the schedule as printed: the Arabic item, its English gloss on the form */
export const BID_PRINTED: Record<string, { ar: string; en: string }> = {
  mri: { ar: 'جهاز رنين مغناطيسي 1.5 تسلا', en: 'MRI system, 1.5 T' },
  ct: { ar: 'جهاز مفراس 128 مقطعاً', en: 'CT scanner, 128-slice' },
  site: { ar: 'تهيئة الموقع والعزل الترددي', en: 'Site preparation and RF shielding' },
  install: { ar: 'النصب والتدريب', en: 'Installation and training' },
  maint: { ar: 'الصيانة لخمس سنوات لجميع الأجهزة الـ12', en: 'Maintenance, 5 years, all 12 systems' },
};
/** IQD bn to the dinars printed on the form */
export const dinars = (bn: number) => Math.round(bn * 1e9).toLocaleString('en-US');
const bn2 = (v: number) => v.toFixed(2);
const bn1 = (v: number) => v.toFixed(1);

const BID_LINES: ReadField[] = LINES.map((l, i) => ({
  id: `bid.${l.id}`,
  doc: 'bid' as const,
  page: 31,
  lines: [4 + i, 4 + i] as [number, number],
  label: l.item,
  printed: `${BID_PRINTED[l.id].ar} · ${l.qty} · ${dinars(l.unit)}`,
  reading: L(`${l.qty} × IQD ${bn2(l.unit)} bn = ${bn1(l.total)} bn`, `${l.qty} × ${bn2(l.unit)} مليار = ${bn1(l.total)} مليار د.ع`),
  conf: l.id === 'site' ? 0.98 : 0.99,
  key: `lines[${i}]`,
  value: { item_code: ITEM_CODE[l.id], quantity: l.qty, unit_price_iqd: Math.round(l.unit * 1e9), amount_iqd: Math.round(l.total * 1e9) },
}));

const BID: ReadField[] = [
  ...BID_LINES,
  { id: 'bid.total', doc: 'bid', page: 31, lines: [9, 9], label: L('Total', 'المجموع'), printed: dinars(T1162.bid), reading: L('IQD 64.2 bn; the five lines add up to it', '64.2 مليار د.ع، ومجموع الفقرات الخمس يساويه'), conf: 0.99, key: 'total_iqd', value: Math.round(T1162.bid * 1e9) },
  { id: 'bid.words', doc: 'bid', page: 31, lines: [10, 10], label: L('Amount in words', 'المبلغ كتابةً'), printed: 'فقط أربعة وستون مليار ومئتا مليون دينار عراقي لا غير', reading: L('Sixty-four billion two hundred million dinars; agrees with the figures', 'أربعة وستون مليار ومئتا مليون دينار، ويطابق الأرقام'), conf: 0.97, key: 'total_in_words_agrees', value: true },
  {
    id: 'bid.validity', doc: 'bid', page: 31, lines: [11, 11], label: L('Bid validity, handwritten', 'مدة نفاذ العطاء، بخط اليد'), printed: '١٢٠', reading: L('120 days, or 130', '120 يوماً، أو 130'), conf: 0.63, key: 'validity_days', value: 120,
    person: { options: [L('120 days', '120 يوماً'), L('130 days', '130 يوماً')], why: L('The middle digit is handwritten and could be a 2 or a 3.', 'الرقم الأوسط مكتوب بخط اليد وقد يكون 2 أو 3.') },
  },
  {
    id: 'bid.security', doc: 'bid', page: 31, lines: [12, 12], label: L('Bid security letter no.', 'رقم خطاب الضمان'), printed: '7731/2026', reading: L('7731/2026, or 7781/2026', '7731/2026، أو 7781/2026'), conf: 0.58, key: 'bid_security_no', value: '7731/2026',
    person: { options: ['7731/2026', '7781/2026'], why: L('The bidder’s stamp covers the third digit.', 'ختم مقدّم العطاء يغطي الرقم الثالث.') },
  },
  { id: 'bid.signatory', doc: 'bid', page: 31, lines: [13, 13], label: L('Signed for the bidder', 'الموقّع عن مقدّم العطاء'), printed: 'المدير المفوّض: ن. ع. ف.', reading: L('N. A. F., authorised director', 'ن. ع. ف.، المدير المفوّض'), conf: 0.96, key: 'signatory', value: 'N. A. F.' },
];

/** the rows the bid's price schedule adds to procurement.bid_lines */
export const BID_ROWS = LINES.map((l, i) => ({ line: i + 1, item_code: ITEM_CODE[l.id], quantity: l.qty, unit_price_iqd: Math.round(l.unit * 1e9), source_page: 31, source_line: 4 + i }));

/* ───────────────────────── the manufacturer’s authorisation, page 1 ───────────────────────── */

const AUTH: ReadField[] = [
  { id: 'auth.date', doc: 'auth', page: 1, lines: [1, 1], label: L('Date', 'التاريخ'), printed: '28 October 2026', reading: L('Wed 28 Oct 2026', 'الأربعاء 28 تشرين الأول 2026'), conf: 0.99, key: 'date', value: '2026-10-28' },
  { id: 'auth.tender', doc: 'auth', page: 1, lines: [3, 3], label: L('Tender', 'المناقصة'), printed: 'Tender MOH-2026-T-1162', reading: 'MOH-2026-T-1162', conf: 0.99, key: 'tender_id', value: 'MOH-2026-T-1162' },
  { id: 'auth.product', doc: 'auth', page: 1, lines: [5, 5], label: L('Product', 'المنتج'), printed: 'Model A 1.5 T MRI system', reading: L('Model A, 1.5 T MRI', 'الطراز A، رنين مغناطيسي 1.5 تسلا'), conf: 0.99, key: 'product', value: 'Model A 1.5 T' },
  { id: 'auth.dist', doc: 'auth', page: 1, lines: [6, 6], label: L('Distributor, as written', 'الموزّع كما كُتب'), printed: 'Lamasu Medical Sys.', reading: L('Lamassu Medical Systems, registry no. 2015-B-04417', 'لاماسو للأنظمة الطبية، رقم التسجيل 2015-B-04417'), conf: 0.97, key: 'distributor', value: { as_written: 'Lamasu Medical Sys.', company_id: 'CO-2015-B-04417', match: 0.97 } },
  { id: 'auth.sole', doc: 'auth', page: 1, lines: [6, 7], label: L('Exclusivity', 'الحصرية'), printed: 'sole and exclusive distributor in the Republic of Iraq', reading: L('Sole distributor in Iraq', 'الموزّع الوحيد في العراق'), conf: 0.98, key: 'exclusive', value: true },
  { id: 'auth.valid', doc: 'auth', page: 1, lines: [9, 9], label: L('Valid until', 'نافذ حتى'), printed: '30 June 2027', reading: L('30 Jun 2027', '30 حزيران 2027'), conf: 0.99, key: 'valid_until', value: '2027-06-30' },
  { id: 'auth.signed', doc: 'auth', page: 1, lines: [10, 12], label: L('Signature and stamp', 'التوقيع والختم'), printed: 'For and on behalf of Manufacturer A', reading: L('Signed and stamped', 'موقَّع ومختوم'), conf: 0.95, key: 'signed_and_stamped', value: true },
];

/* ───────────────────────── the evaluation report, page 9 ───────────────────────── */

const EVAL: ReadField[] = [
  { id: 'eval.bids', doc: 'eval', page: 9, lines: [2, 2], label: L('Bids received', 'العطاءات المستلمة'), printed: 'العطاء الوحيد المستلم', reading: L('1 bid', 'عطاء واحد'), conf: 0.99, key: 'bids_received', value: T1162.bids },
  { id: 'eval.basis', doc: 'eval', page: 9, lines: [3, 3], label: L('Basis', 'الأساس'), printed: 'مستوفٍ للشروط الفنية الواردة في دفتر المواصفات', reading: L('Meets the technical conditions of the specification', 'مستوفٍ للشروط الفنية في دفتر المواصفات'), conf: 0.96, key: 'basis', value: 'meets_specification' },
  { id: 'eval.bidder', doc: 'eval', page: 9, lines: [4, 4], label: L('Recommended bidder', 'العطاء الموصى بالإحالة عليه'), printed: 'شركة لاماسو للأنظمة الطبية المحدودة', reading: L('Lamassu Medical Systems, registry no. 2015-B-04417', 'لاماسو للأنظمة الطبية، رقم التسجيل 2015-B-04417'), conf: 0.98, key: 'recommended_bidder', value: 'CO-2015-B-04417' },
  { id: 'eval.amount', doc: 'eval', page: 9, lines: [5, 5], label: L('Recommended amount', 'المبلغ الموصى به'), printed: '(64,200,000,000)', reading: L('IQD 64.2 bn', '64.2 مليار د.ع'), conf: 0.99, key: 'amount_iqd', value: Math.round(T1162.bid * 1e9) },
  { id: 'eval.estimate', doc: 'eval', page: 9, lines: [6, 7], label: L('Estimate', 'الكلفة التخمينية'), printed: '(52,000,000,000)', reading: L('IQD 52.0 bn; the bid is 23% above it', '52.0 مليار د.ع، والعطاء يزيد عليها بنسبة 23%'), conf: 0.98, key: 'estimate_iqd', value: Math.round(T1162.estimate * 1e9) },
  {
    id: 'eval.date', doc: 'eval', page: 9, lines: [11, 11], label: L('Date beside the chair’s signature, handwritten', 'التاريخ بجانب توقيع رئيس اللجنة، بخط اليد'), printed: '٢٣/١١', reading: L('23 Nov 2026, or 22 Nov', '23 تشرين الثاني 2026، أو 22 تشرين الثاني'), conf: 0.64, key: 'chair_signed_on', value: '2026-11-23',
    person: { options: [L('23 Nov 2026', '23 تشرين الثاني 2026'), L('22 Nov 2026', '22 تشرين الثاني 2026')], why: L('The second digit could be a 3 or a 2. Page 1 of the report is dated 23 Nov.', 'قد يكون الرقم الثاني 3 أو 2. والصفحة الأولى من التقرير مؤرخة في 23 تشرين الثاني.') },
  },
  {
    id: 'eval.sig3', doc: 'eval', page: 9, lines: [10, 12], label: L('Third member’s signature', 'توقيع العضو الثالث'), printed: '(توقيع)', reading: L('Signed; the name cannot be read', 'موقَّع، والاسم غير مقروء'), conf: 0.58, key: 'member_3_signed', value: true,
    person: { options: [L('Signed by the third member', 'موقَّع من العضو الثالث'), L('Cannot be read: ask the committee', 'غير مقروء: يُسأل عنه في اللجنة')], why: L('No name is typed under this signature to compare it with.', 'لا يوجد اسم مطبوع تحت هذا التوقيع للمقارنة به.') },
  },
];

/* ───────────────────────── the datasheets, one page a model ───────────────────────── */

/** the technical data as printed on each datasheet; the requirement rows agree with MODELS in imaging.ts */
export const SHEET: Record<ModelId, { field: string; bore: string; cooling: string; coil: string; connector: string; amplitude: string; slew: string; weight: string; room: string }> = {
  A: { field: '1.5 T', bore: '71 cm', cooling: 'Zero helium boil-off', coil: '48 channels', connector: 'Integrated in the patient table', amplitude: '45 mT/m', slew: '200 T/m/s', weight: '250 kg', room: '29 m²' },
  B: { field: '1.5 T', bore: '70 cm', cooling: 'Zero helium boil-off', coil: '64 channels', connector: 'On the coil, cable connector', amplitude: '33 mT/m', slew: '125 T/m/s', weight: '250 kg', room: '31 m²' },
  C: { field: '1.5 T', bore: '70 cm', cooling: 'Helium top-up once a year', coil: '48 channels', connector: 'Integrated in the patient table', amplitude: '40 mT/m', slew: '150 T/m/s', weight: '227 kg', room: '33 m²' },
  D: { field: '1.5 T', bore: '60 cm', cooling: 'Zero helium boil-off', coil: '32 channels', connector: 'On the coil, cable connector', amplitude: '30 mT/m', slew: '120 T/m/s', weight: '200 kg', room: '26 m²' },
};
/** the printed line of each requirement on a datasheet page */
export const SHEET_LINE: Record<ReqId, number> = { field: 4, bore: 5, cooling: 6, coil: 11, connector: 12 };
const SHEET_KEY: Record<ReqId, string> = { field: 'field_strength_t', bore: 'bore_cm', cooling: 'helium', coil: 'head_neck_coil_channels', connector: 'coil_connector' };
const SHEET_VALUE: Record<ModelId, Record<ReqId, JsonValue>> = {
  A: { field: 1.5, bore: 71, cooling: 'zero_boil_off', coil: 48, connector: 'in_table' },
  B: { field: 1.5, bore: 70, cooling: 'zero_boil_off', coil: 64, connector: 'on_coil' },
  C: { field: 1.5, bore: 70, cooling: 'yearly_top_up', coil: 48, connector: 'in_table' },
  D: { field: 1.5, bore: 60, cooling: 'zero_boil_off', coil: 32, connector: 'on_coil' },
};
const SHEET_LABEL: Record<ReqId, string> = {
  field: L('Field strength', 'شدة المجال'),
  bore: L('Bore diameter', 'قطر الفتحة'),
  cooling: L('Cooling', 'التبريد'),
  coil: L('Head and neck coil', 'ملف الرأس والرقبة'),
  connector: L('Coil connection', 'توصيل الملفات'),
};
const SHEET_ORDER: ReqId[] = ['field', 'bore', 'cooling', 'coil', 'connector'];

const SHEETS: ReadField[] = MODEL_IDS.flatMap((m) => {
  const model = MODELS.find((x) => x.id === m)!;
  return SHEET_ORDER.map(
    (r): ReadField => ({
      id: `sheets.${m}.${r}`,
      doc: 'sheets',
      model: m,
      page: SHEET_PAGE[m],
      lines: [SHEET_LINE[r], SHEET_LINE[r]],
      label: SHEET_LABEL[r],
      printed: SHEET[m][r],
      reading: model.values[r],
      conf: 0.99,
      key: SHEET_KEY[r],
      value: SHEET_VALUE[m][r],
      req: r,
    }),
  );
});

export const FIELDS: ReadField[] = [...SPEC, ...CLAR, ...BID, ...AUTH, ...EVAL, ...SHEETS];
export const fieldById = (id: string) => FIELDS.find((f) => f.id === id);
export const fieldsOf = (doc: DocId, model?: ModelId) => FIELDS.filter((f) => f.doc === doc && (doc !== 'sheets' || f.model === (model ?? 'A')));

/** a document's name where a citation has little room */
export const DOC_SHORT: Record<DocId, string> = {
  spec: L('Specification', 'دفتر المواصفات'),
  clar: L('Clarification minutes', 'محضر الاستيضاحات'),
  bid: L('Bid', 'العطاء'),
  auth: L('Authorisation', 'التخويل'),
  eval: L('Evaluation report', 'تقرير التقييم'),
  sheets: L('Datasheets', 'النشرات الفنية'),
};
/** "p. 23 · lines 9–12" · "ص 23 · الأسطر 9–12" */
export function citeText(page: number, lines: [number, number]): string {
  const [a, b] = lines;
  if (AR) return a === b ? `ص ${page} · السطر ${a}` : `ص ${page} · الأسطر ${a}–${b}`;
  return a === b ? `p. ${page} · line ${a}` : `p. ${page} · lines ${a}–${b}`;
}

/** the threshold under which a reading goes to a person */
export const PERSON_BELOW = 0.8;

/* ───────────────────────── the comparison ───────────────────────── */

/** where each fact of the comparison was read: a document, a page and lines, and the field that opens it */
export type Cite = { doc: DocId; page: number; lines: [number, number]; field: string; model?: ModelId };
export const cite = (fieldId: string): Cite => {
  const f = fieldById(fieldId)!;
  return { doc: f.doc, page: f.page, lines: f.lines, field: f.id, model: f.model };
};

/** "7 fields" · "7 حقول" */
export const fieldsText = (n: number) => (AR ? arCount(n, 'حقل واحد', 'حقلان', 'حقول', 'حقلاً') : `${n} ${n === 1 ? 'field' : 'fields'}`);
/** "5 rows" · "5 صفوف" */
export const rowsText = (n: number) => (AR ? arCount(n, 'صف واحد', 'صفّان', 'صفوف', 'صفاً') : `${n} ${n === 1 ? 'row' : 'rows'}`);
