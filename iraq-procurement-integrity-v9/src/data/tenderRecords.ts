import { L } from '../lib/i18n';

/**
 * Synthetic. The record behind each sample tender other than the one built out in full: how the score is
 * made up, what is at stake, the dates, how the tender compares with others like it, and what comes next.
 * Figures agree with `tenders.ts` and with the projects in `spend.ts`; the demonstration's clock reads 9 December 2026.
 */
export type RecordStep = { at: string; label: string; day?: number; flag?: string; flagText?: string; atNode?: boolean; now?: boolean; future?: boolean };
export type RecordNorm = { label: string; here: number; norm: number; unit: string; highIsWorse: boolean; against?: string };
export type TenderRecord = {
  method: string;
  /** what the headline amount is, where it is not yet a contract value */
  valueLabel?: string;
  estimate: number | null; // ministry cost estimate, IQD bn
  bids: string; // how many offers came in, as the record states it
  contractor?: string; // named only where a contract is signed
  base: number; // score before any indicator fires
  drivers: { id: string; pts: number; note: string }[];
  /** the amount the review is about, and what it is */
  stake: { amount: number; label: string; basis: string };
  span: string; // one line over the timeline
  timeline: RecordStep[];
  norms: RecordNorm[];
  /** what comes next in the process, and what can be checked before it */
  next: { title: string; detail: string }[];
};

const M = {
  open: L('Open tender', 'مناقصة عامة'),
  direct: L('Direct invitation', 'دعوة مباشرة'),
  orders: L('Direct purchase orders', 'أوامر شراء مباشرة'),
};
const S = {
  notice: L('Notice published', 'نشر الإعلان'),
  opened: L('Bids closed and opened', 'غلق المناقصة وفتح العطاءات'),
  evalSigned: L('Evaluation signed', 'توقيع محضر التحليل'),
  evalNow: L('Evaluation under way', 'التحليل جارٍ'),
  evalDue: L('Evaluation report due', 'موعد محضر التحليل'),
  award: L('Award recommended', 'التوصية بالإحالة'),
  objection: L('Objection period closes', 'انتهاء مدة الاعتراض'),
  signature: L('Signature planned', 'موعد التوقيع'),
  signed: L('Contract signed', 'توقيع العقد'),
};
const N = {
  bids: L('Bids received', 'العطاءات المستلمة'),
  daysToBid: L('Days to bid', 'أيام التقديم'),
  priceBench: L('Price against benchmark', 'السعر مقابل المرجعي'),
  priceEst: L('Price against estimate', 'السعر مقابل الكلفة التخمينية'),
  bidEst: L('Winning bid against estimate', 'العطاء الفائز مقابل الكلفة التخمينية'),
  growth: L('Value growth since signature', 'زيادة القيمة منذ التوقيع'),
  extensions: L('Time extensions', 'تمديدات المدة'),
};
const AG = {
  contracts: L('comparable contracts', 'العقود المماثلة'),
  imagery: L('visible in imagery', 'الظاهر في الصور الفضائية'),
  alert: L('alert level', 'حدّ التنبيه'),
  directorates: L('other directorates', 'المديريات الأخرى'),
};
const D = (en: string, ar: string) => L(en, ar);
const LOWEST = L('Lowest bid', 'أوطأ عطاء');
const RECOMMENDED = L('Recommended bid', 'العطاء الموصى به');

export const RECORDS: Record<string, TenderRecord> = {
  'MOH-2026-T-1162': {
    method: M.open,
    valueLabel: RECOMMENDED,
    estimate: 52.0,
    bids: L('1 bid', 'عطاء واحد'),
    base: 14,
    drivers: [
      { id: 'price', pts: 30, note: L('Unit prices 42% above 9 comparable supply contracts', 'أسعار الوحدات أعلى بنسبة 42% من 9 عقود تجهيز مماثلة') },
      { id: 'single', pts: 25, note: L('One bid received; 7 suppliers are registered for this equipment', 'عطاء واحد مستلم، و7 مجهّزين مسجّلون لهذا النوع من الأجهزة') },
      { id: 'spec', pts: 19, note: L('Clause 2.4 fixes a magnet bore and coil set that one model matches', 'الفقرة 2.4 تحدّد قطر فتحة المغناطيس وطقم الملفات بما يطابق طرازاً واحداً') },
    ],
    stake: { amount: 19.0, label: L('Above 9 comparable contracts at the recommended bid', 'فوق 9 عقود مماثلة بسعر العطاء الموصى به'), basis: L('Recommended bid of IQD 64.2 bn against IQD 45.2 bn for comparable contracts.', 'العطاء الموصى به 64.2 مليار د.ع مقابل 45.2 مليار د.ع للعقود المماثلة.') },
    span: L('58 days since the notice · 3 steps flagged', '58 يوماً منذ الإعلان · 3 خطوات عليها مؤشر'),
    timeline: [
      { at: D('12 Oct', '12 تشرين الأول'), label: S.notice, day: 0 },
      { at: D('22 Oct', '22 تشرين الأول'), label: L('Clarification: 70 cm bore not accepted', 'استيضاح: لم يُقبل قطر 70 سم'), day: 10, flag: 'spec', flagText: L('Clause 2.4 kept as written', 'الفقرة 2.4 باقية كما هي') },
      { at: D('02 Nov', '2 تشرين الثاني'), label: S.opened, day: 21, flag: 'single', flagText: L('1 bid received', 'عطاء واحد مستلم') },
      { at: D('23 Nov', '23 تشرين الثاني'), label: S.evalSigned, day: 42 },
      { at: D('03 Dec', '3 كانون الأول'), label: S.award, day: 52, flag: 'price', flagText: L('42% above comparable contracts', 'أعلى من العقود المماثلة بـ42%'), atNode: true },
      { at: D('10 Dec', '10 كانون الأول'), label: S.objection, day: 59, now: true },
      { at: D('15 Dec', '15 كانون الأول'), label: S.signature, day: 64, future: true },
    ],
    norms: [
      { label: N.bids, here: 1, norm: 5.4, unit: '', highIsWorse: false },
      { label: N.priceBench, here: 142, norm: 100, unit: '%', highIsWorse: true },
      { label: N.daysToBid, here: 21, norm: 30, unit: 'd', highIsWorse: false },
    ],
    next: [
      { title: L('Signature planned for 15 December', 'موعد التوقيع 15 كانون الأول'), detail: L('Unit prices far above the usual range are shown for review before then', 'تُعرض أسعار الوحدات التي تتجاوز المدى المعتاد كثيراً للمراجعة قبل ذلك التاريخ') },
      { title: L('Price justification', 'مبررات الأسعار'), detail: L('The committee can explain the unit prices against the 9 comparable contracts', 'يمكن للجنة أن تبيّن أسعار الوحدات قياساً إلى العقود التسعة المماثلة') },
    ],
  },

  'MOCH-2025-C-0731': {
    method: M.open,
    estimate: 93.0,
    bids: L('5 bids', '5 عطاءات'),
    contractor: L('Qantara Al-Shamal Roads', 'قنطرة الشمال للطرق'),
    base: 15,
    drivers: [
      { id: 'amend', pts: 35, note: L('Five variation orders have added IQD 26.8 bn, 38% of the signed value', 'خمسة أوامر تغيير أضافت 26.8 مليار د.ع، أي 38% من قيمة العقد عند التوقيع') },
      { id: 'lowball', pts: 28, note: L('Signed at 24% below the ministry estimate', 'وُقّع العقد بأقل من الكلفة التخمينية بنسبة 24%') },
      { id: 'extend', pts: 8, note: L('Completion date extended twice with no delay penalty applied', 'مُدّد موعد الإنجاز مرتين من دون فرض غرامة تأخيرية') },
    ],
    stake: { amount: 26.8, label: L('Added by variation orders since signature', 'أضافتها أوامر التغيير منذ التوقيع'), basis: L('Signed at IQD 70.7 bn; the value now stands at IQD 97.5 bn, 5% above the estimate.', 'وُقّع العقد بمبلغ 70.7 مليار د.ع، والقيمة الآن 97.5 مليار د.ع، أي أعلى من الكلفة التخمينية بنسبة 5%.') },
    span: L('21 months in delivery · 3 indicators', '21 شهراً قيد التنفيذ · 3 مؤشرات'),
    timeline: [
      { at: D('Jan 2025', 'كانون الثاني 2025'), label: S.award, flag: 'lowball', flagText: L('24% under estimate', 'أقل من الكلفة التخمينية بـ24%'), atNode: true },
      { at: D('Mar 2025', 'آذار 2025'), label: S.signed },
      { at: D('Jun 2025', 'حزيران 2025'), label: L('Variation order 1', 'أمر التغيير الأول') },
      { at: D('Sep 2026', 'أيلول 2026'), label: L('Variation order 4', 'أمر التغيير الرابع') },
      { at: D('09 Dec 2026', '9 كانون الأول 2026'), label: L('Variation order 5 filed and approved', 'تقديم أمر التغيير الخامس وإقراره'), flag: 'amend', flagText: L('Value up 38%', 'ارتفاع القيمة 38%'), now: true },
    ],
    norms: [
      { label: N.growth, here: 38, norm: 9, unit: '%', highIsWorse: true, against: AG.contracts },
      { label: N.bidEst, here: 76, norm: 94, unit: '%', highIsWorse: false, against: AG.contracts },
      { label: L('Variation orders', 'أوامر التغيير'), here: 5, norm: 1.4, unit: '', highIsWorse: true, against: AG.contracts },
      { label: N.extensions, here: 2, norm: 0.6, unit: '', highIsWorse: true, against: AG.contracts },
    ],
    next: [
      { title: L('Variation order 5', 'أمر التغيير الخامس'), detail: L('Filed and approved on 9 December; shown for review with the four before it', 'قُدّم وأُقرّ في 9 كانون الأول، ويُعرض للمراجعة مع الأوامر الأربعة التي سبقته') },
      { title: L('Revised design', 'التصميم المعدَّل'), detail: L('Variation order 3 raised the asphalt course with no revised design on file', 'أمر التغيير الثالث زاد سُمك الطبقة الإسفلتية من دون تصميم معدَّل في الملف') },
    ],
  },

  'MOT-2026-D-0214': {
    method: M.direct,
    estimate: 38.5,
    bids: L('1 firm invited', 'شركة واحدة مدعوّة'),
    contractor: L('Marsa Al-Faw Marine Works', 'مرسى الفاو للأعمال البحرية'),
    base: 14,
    drivers: [
      { id: 'direct', pts: 34, note: L('Fourth direct invitation in a row to one contractor; no justification memo on file', 'رابع دعوة مباشرة على التوالي للمقاول نفسه، ولا توجد مذكرة تسويغ في الملف') },
      { id: 'single', pts: 24, note: L('No other firm was invited; 5 dredging contractors are registered', 'لم تُدعَ شركة أخرى، و5 مقاولي حفر بحري مسجّلون') },
      { id: 'prepay', pts: 9, note: L('The second payment claim comes six weeks after signature with 6% of the dredging certified against a 20% advance', 'المطالبة بالدفعة الثانية جاءت بعد التوقيع بستة أسابيع، والمؤيَّد 6% من الحفر مقابل سلفة 20%') },
    ],
    stake: { amount: 41.0, label: L('Awarded without competition', 'أُحيل من دون منافسة'), basis: L('The whole contract value. A 20% advance of IQD 8.2 bn was paid at signature.', 'قيمة العقد كاملة. صُرفت عند التوقيع سلفة مقدَّمة بنسبة 20% قدرها 8.2 مليار د.ع.') },
    span: L('6 weeks since signature · 3 indicators', '6 أسابيع منذ التوقيع · 3 مؤشرات'),
    timeline: [
      { at: D('07 Sep', '7 أيلول'), label: L('Requirement approved', 'إقرار الحاجة'), day: 0 },
      { at: D('21 Sep', '21 أيلول'), label: L('Direct invitation issued', 'إصدار الدعوة المباشرة'), day: 14, flag: 'direct', flagText: L('No justification on file', 'لا مسوّغ في الملف'), atNode: true },
      { at: D('05 Oct', '5 تشرين الأول'), label: L('Offer received', 'استلام العرض'), day: 28, flag: 'single', flagText: L('1 firm invited', 'شركة واحدة مدعوّة') },
      { at: D('26 Oct', '26 تشرين الأول'), label: S.signed, day: 49 },
      { at: D('07 Dec', '7 كانون الأول'), label: L('Second payment in review', 'الدفعة الثانية قيد التدقيق'), day: 91, now: true, flag: 'prepay', flagText: L('6% certified', 'المؤيَّد 6%') },
    ],
    norms: [
      { label: L('Direct awards in a row', 'دعوات مباشرة متتالية'), here: 4, norm: 1, unit: '', highIsWorse: true, against: AG.contracts },
      { label: L('Firms invited', 'الشركات المدعوّة'), here: 1, norm: 3, unit: '', highIsWorse: false, against: AG.contracts },
      { label: N.priceEst, here: 106, norm: 98, unit: '%', highIsWorse: true, against: AG.contracts },
      { label: L('Advance at signature', 'السلفة المقدَّمة عند التوقيع'), here: 20, norm: 10, unit: '%', highIsWorse: true, against: AG.contracts },
    ],
    next: [
      { title: L('Progress against the advance', 'الإنجاز مقابل السلفة'), detail: L('6% of the dredging is certified against a 20% advance paid at signature', 'أُيّد إنجاز 6% من الحفر مقابل سلفة مقدَّمة بنسبة 20% صُرفت عند التوقيع') },
      { title: L('Justification memo', 'مذكرة التسويغ'), detail: L('The contracts department can state why a direct invitation was used four times', 'يمكن لقسم العقود أن يبيّن سبب اللجوء إلى الدعوة المباشرة أربع مرات') },
    ],
  },

  'MOED-2026-P-2209': {
    method: M.orders,
    valueLabel: L('Value of orders', 'قيمة أوامر الشراء'),
    estimate: null,
    bids: L('23 orders, 3 suppliers', '23 أمر شراء، 3 مجهّزين'),
    base: 12,
    drivers: [
      { id: 'split', pts: 41, note: L('23 orders of IQD 540 to 559 million; the approval ceiling is IQD 560 million', '23 أمر شراء بمبالغ بين 540 و559 مليون د.ع، وسقف الصلاحية 560 مليون د.ع') },
      { id: 'linked', pts: 26, note: L('19 of the 23 orders went to three suppliers registered at one address', '19 من أصل 23 أمراً ذهبت إلى ثلاثة مجهّزين مسجّلين في عنوان واحد') },
    ],
    stake: { amount: 12.8, label: L('Ordered in 23 purchases under the approval ceiling', 'صدرت في 23 أمر شراء دون سقف الصلاحية'), basis: L('Taken together the orders would have required a public tender.', 'لو جُمعت الأوامر لاستوجبت مناقصة عامة.') },
    span: L('23 orders in 9 weeks · 1 step flagged', '23 أمر شراء في 9 أسابيع · خطوة واحدة عليها مؤشر'),
    timeline: [
      { at: D('24 Aug', '24 آب'), label: L('Purchase plan approved', 'إقرار خطة الشراء'), day: 0 },
      { at: D('31 Aug', '31 آب'), label: L('Order 1 placed', 'صدور أمر الشراء الأول'), day: 7 },
      { at: D('02 Nov', '2 تشرين الثاني'), label: L('Order 23 placed', 'صدور أمر الشراء 23'), day: 70, flag: 'split', flagText: L('23 orders in 9 weeks', '23 أمراً في 9 أسابيع') },
      { at: D('08 Nov', '8 تشرين الثاني'), label: L('Indicator raised', 'رصد المؤشر'), day: 76 },
      { at: D('09 Dec', '9 كانون الأول'), label: L('Deliveries under way', 'التجهيز جارٍ'), day: 107, now: true },
    ],
    norms: [
      { label: L('Orders within 5% of the ceiling', 'أوامر تقل عن السقف بما لا يتجاوز 5%'), here: 23, norm: 2, unit: '', highIsWorse: true, against: AG.directorates },
      { label: L('Suppliers used', 'المجهّزون المتعامَل معهم'), here: 3, norm: 9, unit: '', highIsWorse: false, against: AG.directorates },
      { label: L('Days between orders', 'الأيام بين أمر وآخر'), here: 3, norm: 21, unit: 'd', highIsWorse: false, against: AG.directorates },
    ],
    next: [
      { title: L('The requirement taken together', 'الحاجة مجتمعةً'), detail: L('The 23 orders come to IQD 12.8 bn, above the threshold for a public tender', 'تبلغ أوامر الشراء الـ23 مجتمعةً 12.8 مليار د.ع، وهو ما يتجاوز حدّ المناقصة العامة') },
      { title: L('Directorates’ explanation', 'إيضاح المديريات'), detail: L('Why the requirement was not combined into one tender', 'عن سبب عدم جمع الحاجة في مناقصة واحدة') },
    ],
  },

  'MOWR-2026-T-0388': {
    method: M.open,
    valueLabel: LOWEST,
    estimate: 26.1,
    bids: L('4 bids', '4 عطاءات'),
    base: 13,
    drivers: [
      { id: 'rotation', pts: 36, note: L('The same four firms bid on all five tenders since 2024; the four awarded so far went to each firm in turn', 'الشركات الأربع نفسها تقدّمت إلى المناقصات الخمس كلها منذ 2024، وذهبت الإحالات الأربع حتى الآن إلى كل شركة منها بالتناوب') },
      { id: 'cover', pts: 28, note: L('The three higher bids sit 4.8%, 5.1% and 5.3% above the lowest', 'العطاءات الثلاثة الأعلى تزيد على أوطأ عطاء بنسب 4.8% و5.1% و5.3%') },
    ],
    stake: { amount: 28.3, label: L('Lowest bid, under evaluation', 'أوطأ عطاء، قيد التحليل'), basis: L('Nothing is committed yet. The evaluation report is due on 20 December.', 'لا التزام حتى الآن. موعد محضر التحليل 20 كانون الأول.') },
    span: L('51 days since the notice · 1 step flagged', '51 يوماً منذ الإعلان · خطوة واحدة عليها مؤشر'),
    timeline: [
      { at: D('21 Sep', '21 أيلول'), label: L('Plan approved', 'إقرار الخطة'), day: 0 },
      { at: D('19 Oct', '19 تشرين الأول'), label: S.notice, day: 28 },
      { at: D('23 Nov', '23 تشرين الثاني'), label: S.opened, day: 63, flag: 'cover', flagText: L('Bids within 5.3%', 'فارق العطاءات 5.3%'), atNode: true },
      { at: D('09 Dec', '9 كانون الأول'), label: S.evalNow, day: 79, now: true },
      { at: D('20 Dec', '20 كانون الأول'), label: S.evalDue, day: 90, future: true },
    ],
    norms: [
      { label: N.bids, here: 4, norm: 6.2, unit: '', highIsWorse: false },
      { label: L('Spread between bids', 'الفارق بين العطاءات'), here: 5.3, norm: 18, unit: '%', highIsWorse: false },
      { label: L('Tenders shared by the same bidders', 'مناقصات اشترك فيها المتنافسون أنفسهم'), here: 5, norm: 1, unit: '', highIsWorse: true },
    ],
    next: [
      { title: L('Evaluation report due on 20 December', 'موعد محضر التحليل 20 كانون الأول'), detail: L('The bids can be compared line by line before it is signed', 'يمكن مقارنة العطاءات فقرة بفقرة قبل توقيعه') },
      { title: L('The four bidders in the supplier graph', 'المتنافسون الأربعة في شبكة المجهّزين'), detail: L('Five tenders and four firms, with who won each', 'خمس مناقصات وأربع شركات، مع الفائز في كل منها') },
    ],
  },

  'MOTR-2026-T-0096': {
    method: M.open,
    valueLabel: LOWEST,
    estimate: 31.0,
    bids: L('3 bids', '3 عطاءات'),
    base: 13,
    drivers: [
      { id: 'coi', pts: 40, note: L('A committee member and a partner in the lowest bidder are registered at one home address', 'عضو في اللجنة وشريك في الشركة صاحبة أوطأ عطاء مسجّلان في عنوان سكن واحد') },
      { id: 'window', pts: 21, note: L('10 days to bid; comparable tenders allow 30', '10 أيام للتقديم، والمعتاد في المناقصات المماثلة 30') },
    ],
    stake: { amount: 33.6, label: L('Lowest bid, under evaluation', 'أوطأ عطاء، قيد التحليل'), basis: L('Nothing is committed yet. The evaluation report is due on 17 December.', 'لا التزام حتى الآن. موعد محضر التحليل 17 كانون الأول.') },
    span: L('30 days since the notice · 2 steps flagged', '30 يوماً منذ الإعلان · خطوتان عليهما مؤشر'),
    timeline: [
      { at: D('09 Nov', '9 تشرين الثاني'), label: S.notice, day: 0 },
      { at: D('19 Nov', '19 تشرين الثاني'), label: S.opened, day: 10, flag: 'window', flagText: L('10 days to bid', '10 أيام للتقديم') },
      { at: D('23 Nov', '23 تشرين الثاني'), label: L('Evaluation committee formed', 'تشكيل لجنة التحليل'), day: 14, flag: 'coi', flagText: L('Member linked to a bidder', 'عضو تربطه صلة بمتنافس'), atNode: true },
      { at: D('09 Dec', '9 كانون الأول'), label: S.evalNow, day: 30, now: true },
      { at: D('17 Dec', '17 كانون الأول'), label: S.evalDue, day: 38, future: true },
    ],
    norms: [
      { label: N.daysToBid, here: 10, norm: 30, unit: 'd', highIsWorse: false },
      { label: N.bids, here: 3, norm: 5.8, unit: '', highIsWorse: false },
      { label: N.priceEst, here: 108, norm: 97, unit: '%', highIsWorse: true },
    ],
    next: [
      { title: L('Evaluation report due on 17 December', 'موعد محضر التحليل 17 كانون الأول'), detail: L('The committee member’s link to a bidder is shown for review before it is signed', 'تُعرض صلة عضو اللجنة بأحد المتنافسين للمراجعة قبل توقيعه') },
      { title: L('Bidding window', 'مدة التقديم'), detail: L('10 days were given; comparable tenders allow 30', 'مُنحت 10 أيام، والمعتاد في المناقصات المماثلة 30 يوماً') },
    ],
  },

  'MOO-2026-T-0553': {
    method: M.open,
    valueLabel: RECOMMENDED,
    estimate: 21.4,
    bids: L('1 bid', 'عطاء واحد'),
    base: 12,
    drivers: [
      { id: 'late', pts: 34, note: L('The bid was logged at 15:40; the tender closed at 12:00', 'سُجّل العطاء في الساعة 15:40، وموعد الغلق 12:00') },
      { id: 'single', pts: 25, note: L('No other bid was received; 6 inspection firms are qualified', 'لم يُستلم عطاء آخر، و6 شركات فحص مؤهَّلة') },
    ],
    stake: { amount: 22.1, label: L('Recommended award', 'الإحالة الموصى بها'), basis: L('Signature is planned for 23 December. The award can be reviewed until then.', 'موعد التوقيع 23 كانون الأول، وتمكن مراجعة الإحالة حتى ذلك التاريخ.') },
    span: L('49 days since the notice · 1 step flagged', '49 يوماً منذ الإعلان · خطوة واحدة عليها مؤشر'),
    timeline: [
      { at: D('21 Oct', '21 تشرين الأول'), label: S.notice, day: 0 },
      { at: D('18 Nov, 12:00', '18 تشرين الثاني، 12:00'), label: L('Tender closed', 'غلق المناقصة'), day: 28 },
      { at: D('18 Nov, 15:40', '18 تشرين الثاني، 15:40'), label: L('Bid logged', 'تسجيل العطاء'), flag: 'late', flagText: L('3 h 40 min after closing', 'بعد الغلق بـ3 ساعات و40 دقيقة') },
      { at: D('30 Nov', '30 تشرين الثاني'), label: S.evalSigned },
      { at: D('07 Dec', '7 كانون الأول'), label: S.award, now: true },
      { at: D('23 Dec', '23 كانون الأول'), label: S.signature, future: true },
    ],
    norms: [
      { label: N.bids, here: 1, norm: 4.9, unit: '', highIsWorse: false },
      { label: L('Hours after closing', 'ساعات بعد الغلق'), here: 3.7, norm: 0, unit: '', highIsWorse: true },
      { label: N.priceEst, here: 103, norm: 96, unit: '%', highIsWorse: true },
    ],
    next: [
      { title: L('Signature planned for 23 December', 'موعد التوقيع 23 كانون الأول'), detail: L('The time on the receipt log is shown for review before then', 'يُعرض التوقيت المثبَّت في سجل الاستلام للمراجعة قبل ذلك التاريخ') },
      { title: L('Receipt log', 'سجل استلام العطاءات'), detail: L('The signed log and the gate register for 18 November', 'السجل الموقَّع وسجل الاستعلامات ليوم 18 تشرين الثاني') },
    ],
  },

  'MOHE-2026-T-0127': {
    method: M.open,
    valueLabel: RECOMMENDED,
    estimate: 19.6,
    bids: L('4 bids', '4 عطاءات'),
    base: 12,
    drivers: [
      { id: 'debar', pts: 37, note: L('Name, director and phone match a firm debarred in 2024; the names differ by one word', 'الاسم والمدير المفوّض ورقم الهاتف تطابق شركة أُدرجت في القائمة السوداء عام 2024، والاسمان يختلفان بكلمة واحدة') },
      { id: 'newco', pts: 20, note: L('Registered 4 months before the notice', 'سُجّلت قبل الإعلان بأربعة أشهر') },
    ],
    stake: { amount: 18.9, label: L('Recommended award', 'الإحالة الموصى بها'), basis: L('Signature is planned for 21 December. The award can be reviewed until then.', 'موعد التوقيع 21 كانون الأول، وتمكن مراجعة الإحالة حتى ذلك التاريخ.') },
    span: L('58 days since the notice · 3 steps flagged', '58 يوماً منذ الإعلان · 3 خطوات عليها مؤشر'),
    timeline: [
      { at: D('Jun 2026', 'حزيران 2026'), label: L('Winning company registered', 'تسجيل الشركة الفائزة'), flag: 'newco', flagText: L('4 months before the notice', 'قبل الإعلان بـ4 أشهر'), atNode: true },
      { at: D('12 Oct', '12 تشرين الأول'), label: S.notice },
      { at: D('11 Nov', '11 تشرين الثاني'), label: S.opened },
      { at: D('30 Nov', '30 تشرين الثاني'), label: S.evalSigned },
      { at: D('08 Dec', '8 كانون الأول'), label: S.award, flag: 'debar', flagText: L('93% name match', 'تطابق الاسم 93%'), now: true },
      { at: D('21 Dec', '21 كانون الأول'), label: S.signature, future: true },
    ],
    norms: [
      { label: L('Match with a debarred entity', 'التطابق مع جهة في القائمة السوداء'), here: 93, norm: 85, unit: '%', highIsWorse: true, against: AG.alert },
      { label: L('Company age at the notice, months', 'عمر الشركة عند الإعلان بالأشهر'), here: 4, norm: 102, unit: '', highIsWorse: false },
      { label: N.bids, here: 4, norm: 5.6, unit: '', highIsWorse: false },
    ],
    next: [
      { title: L('Signature planned for 21 December', 'موعد التوقيع 21 كانون الأول'), detail: L('The name match is shown for review before then; a match is not a finding', 'يُعرض تطابق الاسم للمراجعة قبل ذلك التاريخ، والتطابق وحده ليس مخالفة') },
      { title: L('The two company records', 'سجلّا الشركتين'), detail: L('Founders, directors and addresses of both firms side by side, from the companies registrar', 'المؤسسون والمديرون والعناوين للشركتين جنباً إلى جنب، من دائرة تسجيل الشركات') },
    ],
  },

  'MOC-2025-C-0342': {
    method: M.open,
    estimate: 34.2,
    bids: L('6 bids', '6 عطاءات'),
    contractor: L('Noor Al-Badiya Networks', 'نور البادية للشبكات'),
    base: 12,
    drivers: [
      { id: 'lowball', pts: 31, note: L('Signed at 36% below the ministry estimate', 'وُقّع العقد بأقل من الكلفة التخمينية بنسبة 36%') },
      { id: 'amend', pts: 23, note: L('Three amendments have added IQD 4.8 bn, 22% of the signed value', 'ثلاثة ملاحق أضافت 4.8 مليار د.ع، أي 22% من قيمة العقد عند التوقيع') },
    ],
    stake: { amount: 4.8, label: L('Added by amendments since signature', 'أضافتها الملاحق منذ التوقيع'), basis: L('Signed at IQD 21.9 bn; the value now stands at IQD 26.7 bn.', 'وُقّع العقد بمبلغ 21.9 مليار د.ع، والقيمة الآن 26.7 مليار د.ع.') },
    span: L('15 months in delivery · 2 steps flagged', '15 شهراً قيد التنفيذ · خطوتان عليهما مؤشر'),
    timeline: [
      { at: D('Jul 2025', 'تموز 2025'), label: S.award, flag: 'lowball', flagText: L('36% under estimate', 'أقل من الكلفة التخمينية بـ36%'), atNode: true },
      { at: D('Sep 2025', 'أيلول 2025'), label: S.signed },
      { at: D('Dec 2025', 'كانون الأول 2025'), label: L('Amendment 1', 'الملحق الأول') },
      { at: D('Jun 2026', 'حزيران 2026'), label: L('Amendment 2', 'الملحق الثاني') },
      { at: D('Sep 2026', 'أيلول 2026'), label: L('Amendment 3', 'الملحق الثالث'), flag: 'amend', flagText: L('Value up 22%', 'ارتفاع القيمة 22%') },
      { at: D('Dec 2026', 'كانون الأول 2026'), label: L('Payment 11 in review', 'الدفعة 11 قيد التدقيق'), now: true },
    ],
    norms: [
      { label: N.bidEst, here: 64, norm: 94, unit: '%', highIsWorse: false, against: AG.contracts },
      { label: N.growth, here: 22, norm: 9, unit: '%', highIsWorse: true, against: AG.contracts },
      { label: N.extensions, here: 1, norm: 0.6, unit: '', highIsWorse: true, against: AG.contracts },
    ],
    next: [
      { title: L('Amendment 3 against the route survey', 'الملحق الثالث مقابل مسح المسار'), detail: L('The added 34 km is not in the survey on file', 'الطول المضاف البالغ 34 كم غير وارد في المسح المحفوظ') },
      { title: L('Payment 11', 'الدفعة 11'), detail: L('IQD 1.8 bn, in the usual checks before release', '1.8 مليار د.ع، قيد التدقيق المعتاد قبل الصرف') },
    ],
  },

  'MOCH-2026-T-0592': {
    method: M.open,
    valueLabel: RECOMMENDED,
    estimate: 11.9,
    bids: L('4 bids, 1 withdrawn', '4 عطاءات، انسحب أحدها'),
    base: 13,
    drivers: [
      { id: 'withdraw', pts: 31, note: L('The lowest bidder withdrew 11 days after opening; the next bid is 14% higher', 'انسحب صاحب أوطأ عطاء بعد فتح العطاءات بأحد عشر يوماً، والعطاء التالي أعلى بنسبة 14%') },
      { id: 'window', pts: 18, note: L('14 days to bid; comparable tenders allow 30', '14 يوماً للتقديم، والمعتاد في المناقصات المماثلة 30') },
    ],
    stake: { amount: 1.4, label: L('Between the withdrawn lowest bid and the recommended bid', 'الفرق بين أوطأ عطاء المنسحب والعطاء الموصى به'), basis: L('The withdrawn bid was IQD 10.2 bn; the recommended bid is IQD 11.6 bn. Signature is planned for 28 December.', 'كان العطاء المنسحب 10.2 مليار د.ع، والعطاء الموصى به 11.6 مليار د.ع. موعد التوقيع 28 كانون الأول.') },
    span: L('45 days since the notice · 2 steps flagged', '45 يوماً منذ الإعلان · خطوتان عليهما مؤشر'),
    timeline: [
      { at: D('25 Oct', '25 تشرين الأول'), label: S.notice, day: 0 },
      { at: D('08 Nov', '8 تشرين الثاني'), label: S.opened, day: 14, flag: 'window', flagText: L('14 days to bid', '14 يوماً للتقديم') },
      { at: D('19 Nov', '19 تشرين الثاني'), label: L('Lowest bidder withdrew', 'انسحاب صاحب أوطأ عطاء'), day: 25, flag: 'withdraw', flagText: L('Next bid 14% higher', 'العطاء التالي أعلى بـ14%'), atNode: true },
      { at: D('26 Nov', '26 تشرين الثاني'), label: S.evalSigned, day: 32 },
      { at: D('06 Dec', '6 كانون الأول'), label: S.award, day: 42, now: true },
      { at: D('28 Dec', '28 كانون الأول'), label: S.signature, day: 64, future: true },
    ],
    norms: [
      { label: N.daysToBid, here: 14, norm: 30, unit: 'd', highIsWorse: false },
      { label: N.bids, here: 4, norm: 5.2, unit: '', highIsWorse: false },
      { label: N.priceBench, here: 112, norm: 100, unit: '%', highIsWorse: true },
    ],
    next: [
      { title: L('Signature planned for 28 December', 'موعد التوقيع 28 كانون الأول'), detail: L('The withdrawal and the price of the next bid are shown for review before then', 'يُعرض الانسحاب وسعر العطاء التالي للمراجعة قبل ذلك التاريخ') },
      { title: L('Withdrawal letter', 'كتاب الانسحاب'), detail: L('Its date, its stated reason and what happened to the bid security, from the tender file', 'تاريخه وسببه المذكور ومصير التأمينات الأولية، من ملف المناقصة') },
    ],
  },

  'MOIM-2026-T-0071': {
    method: M.open,
    valueLabel: LOWEST,
    estimate: 13.5,
    bids: L('3 bids', '3 عطاءات'),
    base: 12,
    drivers: [
      { id: 'spec', pts: 46, note: L('Addendum 2 changed three part numbers 4 days after opening; one offer already matched them', 'الملحق رقم 2 غيّر ثلاثة أرقام قطع بعد فتح العطاءات بأربعة أيام، وكان أحد العطاءات مطابقاً لها من قبل') },
    ],
    stake: { amount: 14.2, label: L('Lowest bid, under evaluation', 'أوطأ عطاء، قيد التحليل'), basis: L('Nothing is committed yet. The evaluation report is due on 22 December.', 'لا التزام حتى الآن. موعد محضر التحليل 22 كانون الأول.') },
    span: L('44 days since the notice · 1 step flagged', '44 يوماً منذ الإعلان · خطوة واحدة عليها مؤشر'),
    timeline: [
      { at: D('26 Oct', '26 تشرين الأول'), label: S.notice, day: 0 },
      { at: D('16 Nov', '16 تشرين الثاني'), label: S.opened, day: 21 },
      { at: D('19 Nov', '19 تشرين الثاني'), label: L('Addendum 2 issued', 'صدور الملحق رقم 2'), day: 24, flag: 'spec', flagText: L('After bid opening', 'بعد فتح العطاءات') },
      { at: D('09 Dec', '9 كانون الأول'), label: S.evalNow, day: 44, now: true },
      { at: D('22 Dec', '22 كانون الأول'), label: S.evalDue, day: 57, future: true },
    ],
    norms: [
      { label: L('Addenda after bid opening', 'ملاحق بعد فتح العطاءات'), here: 1, norm: 0, unit: '', highIsWorse: true },
      { label: N.daysToBid, here: 21, norm: 30, unit: 'd', highIsWorse: false },
      { label: N.bids, here: 3, norm: 4.7, unit: '', highIsWorse: false },
    ],
    next: [
      { title: L('Evaluation report due on 22 December', 'موعد محضر التحليل 22 كانون الأول'), detail: L('Addendum 2, issued after the bids were opened, is shown for review before it is signed', 'يُعرض الملحق رقم 2 الصادر بعد فتح العطاءات للمراجعة قبل توقيعه') },
      { title: L('The three offers against both versions', 'العطاءات الثلاثة مقابل الصيغتين'), detail: L('Which offers meet the specification before and after the change', 'أيّ العطاءات يستوفي المواصفة قبل التعديل وبعده') },
    ],
  },
};
export const tenderRecord = (id: string): TenderRecord | undefined => RECORDS[id];
