import { BOOT } from '../lib/api';
import { L } from '../lib/i18n';

/** The indicator library: what the platform looks for, at which stage, and by which method. Counts are synthetic. */
export type Method = 'rule' | 'stat' | 'ml' | 'graph' | 'genai';
export type Phase = 'Planning' | 'Tender' | 'Evaluation' | 'Award' | 'Contract' | 'Payment';
export type Indicator = { id: string; name: string; phase: Phase; method: Method; count: number; what: string; /** how a term in the definition is measured, where it needs saying */ note?: string };

export const PHASES: Phase[] = ['Planning', 'Tender', 'Evaluation', 'Award', 'Contract', 'Payment'];
export const PHASE_LABEL: Record<Phase, string> = {
  Planning: L('Planning', 'التخطيط'), Tender: L('Tender', 'الإعلان'), Evaluation: L('Evaluation', 'التحليل'), Award: L('Award', 'الإحالة'), Contract: L('Contract', 'التنفيذ'), Payment: L('Payment', 'الصرف'),
};
export const METHOD_LABEL: Record<Method, string> = {
  rule: L('Rule', 'قاعدة'), stat: L('Statistics', 'إحصاء'), ml: L('ML model', 'نموذج تعلّم آلي'), graph: L('Graph', 'تحليل شبكي'), genai: L('Language model', 'نموذج لغوي'),
};

export const INDICATORS: Indicator[] = [
  { id: 'split', name: L('Split purchases', 'تجزئة المشتريات'), phase: 'Planning', method: 'stat', count: 312, what: L('Orders sized just under an approval threshold', 'أوامر شراء بمبالغ تقل قليلاً عن سقف الصلاحية') },
  { id: 'spec', name: L('Tailored specification', 'مواصفة مقيِّدة للمنافسة'), phase: 'Planning', method: 'genai', count: 148, what: L('Requirements only one product or bidder can meet', 'شروط لا يستوفيها إلا منتج واحد أو مقدّم عطاء واحد') },
  { id: 'rush', name: L('Year-end award concentration', 'تركّز الإحالات في نهاية السنة'), phase: 'Planning', method: 'stat', count: 187, what: L('Awards cluster in the final weeks of the fiscal year', 'الإحالات تتركّز في الأسابيع الأخيرة من السنة المالية') },
  { id: 'window', name: L('Short submission window', 'مدة تقديم قصيرة'), phase: 'Tender', method: 'rule', count: 264, what: L('Days to bid far below the norm for the value band', 'أيام التقديم أقل كثيراً من المعتاد لهذه الفئة') },
  { id: 'single', name: L('Single bidder', 'مقدّم عطاء واحد'), phase: 'Tender', method: 'stat', count: 402, what: L('One bid in a market with many active suppliers', 'عطاء واحد في سوق فيها مجهّزون كثيرون') },
  { id: 'direct', name: L('Unjustified direct award', 'دعوة مباشرة بلا مسوّغ'), phase: 'Tender', method: 'genai', count: 221, what: L('Direct invitation with no recorded justification', 'دعوة مباشرة من دون مبرّر موثّق') },
  { id: 'cover', name: L('Cover-bid pattern', 'عطاءات صورية'), phase: 'Evaluation', method: 'ml', count: 96, what: L('Losing bids priced in lockstep with the winner', 'عطاءات خاسرة مسعّرة على نسق العطاء الفائز') },
  { id: 'rotation', name: L('Bid rotation', 'تناوب على الفوز'), phase: 'Evaluation', method: 'graph', count: 74, what: L('The same firms take turns to win', 'الشركات نفسها تتناوب على الفوز') },
  { id: 'late', name: L('Late bid accepted', 'قبول عطاء متأخر'), phase: 'Evaluation', method: 'rule', count: 41, what: L('A bid logged after the closing time', 'عطاء سُجّل بعد موعد الغلق') },
  { id: 'lowball', name: L('Abnormally low bid', 'عطاء منخفض غير طبيعي'), phase: 'Evaluation', method: 'stat', count: 133, what: L('Winning price far below estimate, amended later', 'سعر فائز أقل كثيراً من الكلفة التخمينية، تتبعه ملاحق للعقد') },
  { id: 'withdraw', name: L('Lowest bidder withdrawal', 'انسحاب صاحب أوطأ عطاء'), phase: 'Evaluation', method: 'stat', count: 58, what: L('The lowest bidder withdraws and the next bidder is awarded', 'صاحب أوطأ عطاء ينسحب فتؤول الإحالة إلى من يليه') },
  { id: 'price', name: L('Price outlier', 'سعر شاذ'), phase: 'Award', method: 'ml', count: 287, what: L('Unit prices above comparable contracts', 'أسعار وحدات أعلى من العقود المماثلة') },
  { id: 'linked', name: L('Connected bidders', 'متنافسون مرتبطون'), phase: 'Award', method: 'graph', count: 119, what: L('Rival bidders share owners, address or account', 'متنافسون يشتركون في الملكية أو العنوان أو الحساب') },
  { id: 'coi', name: L('Conflict of interest', 'تضارب مصالح'), phase: 'Award', method: 'graph', count: 38, what: L('A committee member is linked to a bidder', 'عضو لجنة تربطه صلة بأحد مقدّمي العطاءات') },
  { id: 'debar', name: L('Debarment match', 'تطابق مع القائمة السوداء'), phase: 'Award', method: 'ml', count: 27, what: L('Supplier matches an excluded entity or a name variant', 'اسم المجهّز يطابق اسم جهة مدرجة في القائمة السوداء أو اسماً مشابهاً له') },
  { id: 'newco', name: L('New company, large award', 'شركة حديثة وإحالة كبيرة'), phase: 'Award', method: 'rule', count: 164, what: L('A recently registered firm wins a major contract', 'شركة حديثة التسجيل تفوز بعقد كبير') },
  { id: 'concentration', name: L('Supplier concentration', 'تركّز الإحالات لدى مجهّز واحد'), phase: 'Award', method: 'stat', count: 143, what: L('One supplier holds an unusual share of a buyer\'s awards', 'مجهّز واحد يستحوذ على حصة غير معتادة من إحالات جهة التعاقد') },
  { id: 'sanction', name: L('Sanctions or PEP match', 'تطابق مع قوائم العقوبات'), phase: 'Award', method: 'ml', count: 19, what: L('An owner or director matches a sanctions or politically exposed persons list', 'مالك أو مدير يرد اسمه في قائمة عقوبات أو في قائمة الأشخاص المعرّضين سياسياً') },
  { id: 'amend', name: L('Amendment creep', 'تضخّم بالملاحق'), phase: 'Contract', method: 'stat', count: 352, what: L('Contract value grows through variation orders', 'قيمة العقد تزداد بأوامر التغيير') },
  { id: 'extend', name: L('Repeated time extensions', 'تمديدات متكررة للمدة'), phase: 'Contract', method: 'rule', count: 208, what: L('Completion date extended more than once without delay penalties', 'تمديد مدة الإنجاز أكثر من مرة من دون غرامات تأخيرية') },
  { id: 'prepay', name: L('Payment ahead of delivery', 'صرف يسبق الإنجاز'), phase: 'Payment', method: 'rule', count: 192, what: L('Payment requested or released ahead of verified progress', 'مبلغ يُطلب صرفه أو يُصرف بما يسبق الإنجاز المتحقَّق منه'),
    note: L('Verified progress is the lower of two figures: progress certified by the resident engineer and progress seen in satellite imagery. Where the works cannot be seen from above, certified progress is used.', 'الإنجاز المتحقَّق منه هو الأدنى بين رقمين: الإنجاز المؤيَّد من المهندس المقيم والإنجاز الظاهر في الصور الفضائية. وحيث لا تظهر الأعمال من الأعلى يُعتمد الإنجاز المؤيَّد وحده.') },
  { id: 'dupinv', name: L('Duplicate invoice', 'قائمة تجارية مكرّرة'), phase: 'Payment', method: 'rule', count: 76, what: L('The same invoice number, amount or date appears in more than one claim', 'رقم القائمة أو مبلغها أو تاريخها يتكرر في أكثر من معاملة صرف') },
  { id: 'acct', name: L('Bank account changed before payment', 'تغيير الحساب المصرفي قبل الصرف'), phase: 'Payment', method: 'rule', count: 23, what: L('Payee account details change shortly before a large payment', 'بيانات حساب المستفيد تتغيّر قبيل صرف مبلغ كبير') },
  { id: 'staff', name: L('Supplier linked to an employee', 'مجهّز مرتبط بموظف'), phase: 'Payment', method: 'graph', count: 31, what: L('A supplier shares a phone, address or account with a staff member', 'المجهّز يشترك مع أحد الموظفين في هاتف أو عنوان أو حساب') },
];
for (const i of INDICATORS) i.count = BOOT?.indicators[i.id] ?? i.count;
export const indicatorById = (id: string) => INDICATORS.find((i) => i.id === id)!;

/** The four indicator families an officer filters by. */
export type Family = 'competition' | 'pricing' | 'parties' | 'changes';
export const FAMILY_ORDER: Family[] = ['competition', 'pricing', 'parties', 'changes'];
export const FAMILY_LABEL: Record<Family, string> = {
  competition: L('Competition', 'المنافسة'), pricing: L('Pricing', 'التسعير'), parties: L('Connected parties', 'الأطراف المرتبطة'), changes: L('Contract and payment', 'العقود والصرف'),
};
const FAMILY: Record<string, Family> = {
  split: 'competition', spec: 'competition', rush: 'competition', window: 'competition', single: 'competition', direct: 'competition', late: 'competition', withdraw: 'competition', concentration: 'competition',
  cover: 'pricing', lowball: 'pricing', price: 'pricing',
  rotation: 'parties', linked: 'parties', coi: 'parties', debar: 'parties', sanction: 'parties', newco: 'parties', staff: 'parties',
  amend: 'changes', extend: 'changes', prepay: 'changes', dupinv: 'changes', acct: 'changes',
};
export const familyOf = (id: string): Family => FAMILY[id];

/** Share of reviewed flags that the officer confirmed as valid grounds for review. Synthetic. */
const UPHELD: Record<string, number> = {
  split: 0.58, spec: 0.71, window: 0.49, single: 0.44, direct: 0.62, cover: 0.81, rotation: 0.78, late: 0.92,
  lowball: 0.52, price: 0.66, linked: 0.74, coi: 0.69, debar: 0.88, newco: 0.41, amend: 0.55, prepay: 0.63,
  rush: 0.36, withdraw: 0.67, concentration: 0.47, sanction: 0.84, extend: 0.51, dupinv: 0.89, acct: 0.77, staff: 0.72,
};
export const upheldOf = (id: string) => UPHELD[id];
export const TOTAL_FLAGS = INDICATORS.reduce((a, i) => a + i.count, 0); // 3,615

/** How many of the flags raised in 2026 an officer has reviewed so far; the upheld share is taken over these. Synthetic. */
const REVIEWED: Record<string, number> = {
  split: 268, spec: 130, rush: 168, window: 227, single: 354, direct: 186, cover: 88, rotation: 66,
  late: 41, lowball: 106, withdraw: 52, price: 235, linked: 107, coi: 36, debar: 27, newco: 148,
  concentration: 123, sanction: 19, amend: 292, extend: 171, prepay: 163, dupinv: 70, acct: 23, staff: 28,
};
export const reviewedOf = (id: string) => REVIEWED[id];
export const TOTAL_REVIEWED = INDICATORS.reduce((a, i) => a + REVIEWED[i.id], 0); // 3,128
/** The alerts an officer upheld so far: the upheld share of those reviewed. The card, its tooltip and the back-test all read this. */
export const upheldCount = (id: string) => Math.round(REVIEWED[id] * UPHELD[id]);
/** The share upheld across the library, on the same base: upheld over reviewed. */
export const UPHELD_OVERALL = INDICATORS.reduce((a, i) => a + upheldCount(i.id), 0) / TOTAL_REVIEWED;

/**
 * How a score is put together. The same figures are quoted on the Method page and on every tender file:
 * a baseline for the ministry and value band, points from each indicator that fires, a ceiling on one
 * indicator and on the total. Synthetic, and consistent with the sample records.
 */
export const SCORING = { baseMin: 12, baseMax: 15, perIndicator: 50, cap: 100 };
/** Lower edge of each band, highest first. Matches sevOf in lib/format. */
export const BANDS: { sev: 'critical' | 'high' | 'medium' | 'low'; from: number; to: number }[] = [
  { sev: 'critical', from: 85, to: 100 },
  { sev: 'high', from: 70, to: 84 },
  { sev: 'medium', from: 50, to: 69 },
  { sev: 'low', from: 0, to: 49 },
];

/**
 * The one threshold an analyst can propose to change on each indicator. `more` says which way the value
 * has to move for the indicator to raise more alerts. Values and ranges are synthetic.
 */
export type Setting = { label: string; unit: string; min: number; max: number; step: number; value: number; more: 'up' | 'down' };
const S = (label: string, unit: string, min: number, max: number, value: number, more: 'up' | 'down', step = 1): Setting => ({ label, unit, min, max, step, value, more });
const PCT = '%';
const SETTINGS: Record<string, Setting> = {
  split: S(L('Order value within this share below the approval ceiling', 'قيمة أمر الشراء تقل عن سقف الصلاحية بما لا يزيد على'), PCT, 1, 15, 5, 'up'),
  spec: S(L('Share of known products the requirements exclude, at least', 'نسبة المنتجات المعروفة التي تستبعدها الشروط، لا تقل عن'), PCT, 50, 95, 80, 'down', 5),
  rush: S(L('Share of the year\'s awards made in its last four weeks, at least', 'حصة إحالات السنة الواقعة في أسابيعها الأربعة الأخيرة، لا تقل عن'), PCT, 15, 50, 30, 'down', 5),
  window: S(L('Days to bid as a share of the norm for the value band, under', 'أيام التقديم نسبةً إلى المعتاد لفئة القيمة، أقل من'), PCT, 20, 80, 50, 'up', 5),
  single: S(L('Active suppliers in the market, at least', 'عدد المجهّزين الناشطين في السوق، لا يقل عن'), '', 3, 15, 6, 'down'),
  direct: S(L('Contract value above', 'قيمة العقد أعلى من'), L('IQD bn', 'مليار د.ع'), 1, 20, 5, 'down'),
  cover: S(L('Model score, at least', 'درجة النموذج، لا تقل عن'), '', 50, 95, 75, 'down', 5),
  rotation: S(L('Tenders in the rotation, at least', 'عدد المناقصات في التناوب، لا يقل عن'), '', 3, 12, 5, 'down'),
  late: S(L('Minutes after the closing time, more than', 'دقائق بعد موعد الغلق، أكثر من'), L('min', ''), 0, 120, 10, 'down', 5),
  lowball: S(L('Below the ministry estimate by at least', 'أقل من الكلفة التخمينية بما لا يقل عن'), PCT, 10, 50, 25, 'down', 5),
  withdraw: S(L('Withdrawals by a lowest bidder in 12 months, at least', 'انسحابات صاحب أوطأ عطاء خلال 12 شهراً، لا تقل عن'), '', 1, 5, 2, 'down'),
  price: S(L('Above comparable contracts by at least', 'أعلى من العقود المماثلة بما لا يقل عن'), PCT, 10, 60, 25, 'down', 5),
  linked: S(L('Link strength, at least', 'قوة الصلة، لا تقل عن'), '', 50, 95, 70, 'down', 5),
  coi: S(L('Steps between the member and the bidder, at most', 'عدد الحلقات بين العضو ومقدّم العطاء، لا يزيد على'), '', 1, 4, 2, 'up'),
  debar: S(L('Name match score, at least', 'درجة تطابق الاسم، لا تقل عن'), '', 70, 99, 88, 'down'),
  newco: S(L('Company registered for less than', 'عمر تسجيل الشركة بالأشهر، أقل من'), L('months', ''), 3, 36, 12, 'up', 3),
  concentration: S(L('Share of a buyer\'s awards held by one supplier, at least', 'حصة مجهّز واحد من إحالات جهة التعاقد، لا تقل عن'), PCT, 20, 70, 40, 'down', 5),
  sanction: S(L('Name match score, at least', 'درجة تطابق الاسم، لا تقل عن'), '', 70, 99, 90, 'down'),
  amend: S(L('Growth over the signed value, at least', 'الزيادة على قيمة العقد عند التوقيع، لا تقل عن'), PCT, 10, 50, 20, 'down', 5),
  extend: S(L('Extensions without a delay penalty, at least', 'تمديدات من دون غرامة تأخيرية، لا تقل عن'), '', 1, 5, 2, 'down'),
  prepay: S(L('Paid or claimed ahead of verified progress by at least', 'المصروف أو المطلوب صرفه يسبق الإنجاز المتحقَّق منه بنقاط مئوية لا تقل عن'), L('points', ''), 5, 40, 10, 'down', 5),
  dupinv: S(L('Invoice fields that must match, at least', 'حقول القائمة التي يجب أن تتطابق، لا تقل عن'), '', 2, 4, 3, 'down'),
  acct: S(L('Days between the change and the payment, at most', 'الأيام بين التغيير والصرف، لا تزيد على'), L('days', ''), 3, 60, 14, 'up'),
  staff: S(L('Shared details, at least', 'البيانات المشتركة، لا تقل عن'), '', 1, 3, 1, 'down'),
};
export const settingOf = (id: string) => SETTINGS[id];

/**
 * What an indicator would have raised on the 2026 records at a given threshold. A smooth synthetic curve through the
 * live figures. The upheld share is taken over the alerts reviewed, as on the library card; at any threshold the same
 * part of the alerts is reviewed as at the live one. At the live threshold it returns the card's figures exactly.
 */
export function backtest(id: string, v: number): { alerts: number; reviewed: number; upheld: number; kept: number; hours: number } {
  const s = SETTINGS[id];
  const i = indicatorById(id);
  // t > 0 moves towards more alerts, t < 0 towards fewer
  const t = ((v - s.value) / (s.max - s.min)) * (s.more === 'up' ? 1 : -1);
  const alerts = Math.max(Math.round(i.count * 0.12), Math.round(i.count * (1 + 2.1 * t + 1.3 * t * t)));
  const reviewed = Math.round((alerts * REVIEWED[id]) / i.count);
  const upheld = t === 0 ? UPHELD[id] : Math.min(0.97, Math.max(0.22, UPHELD[id] - 0.42 * t));
  return { alerts, reviewed, upheld, kept: Math.round(reviewed * upheld), hours: Math.round((alerts * 1.6) / 49) };
}
