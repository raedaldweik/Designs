import { L } from '../lib/i18n';

/** The indicator library: what the platform looks for, at which stage, and by which method. Counts are synthetic. */
export type Method = 'rule' | 'stat' | 'ml' | 'graph' | 'genai';
export type Phase = 'Planning' | 'Tender' | 'Evaluation' | 'Award' | 'Contract' | 'Payment';
export type Indicator = { id: string; name: string; phase: Phase; method: Method; count: number; what: string };

export const PHASES: Phase[] = ['Planning', 'Tender', 'Evaluation', 'Award', 'Contract', 'Payment'];
export const PHASE_LABEL: Record<Phase, string> = {
  Planning: L('Planning', 'التخطيط'), Tender: L('Tender', 'الإعلان'), Evaluation: L('Evaluation', 'التحليل'), Award: L('Award', 'الإحالة'), Contract: L('Contract', 'التنفيذ'), Payment: L('Payment', 'الصرف'),
};
export const METHOD_LABEL: Record<Method, string> = {
  rule: L('Rule', 'قاعدة'), stat: L('Statistics', 'إحصاء'), ml: L('ML model', 'نموذج تعلّم آلي'), graph: L('Graph', 'تحليل شبكي'), genai: 'Gemini',
};

export const INDICATORS: Indicator[] = [
  { id: 'split', name: L('Split purchases', 'تجزئة المشتريات'), phase: 'Planning', method: 'stat', count: 312, what: L('Orders sized just under an approval threshold', 'أوامر شراء بمبالغ تقل قليلاً عن سقف الصلاحية') },
  { id: 'spec', name: L('Tailored specification', 'مواصفة مفصّلة على مقاس'), phase: 'Planning', method: 'genai', count: 148, what: L('Requirements only one product or bidder can meet', 'شروط لا يستوفيها إلا منتج واحد أو متقدّم واحد') },
  { id: 'rush', name: L('Year-end award concentration', 'تركّز الإحالات في نهاية السنة'), phase: 'Planning', method: 'stat', count: 187, what: L('Awards cluster in the final weeks of the fiscal year', 'الإحالات تتركّز في الأسابيع الأخيرة من السنة المالية') },
  { id: 'window', name: L('Short submission window', 'مدة تقديم قصيرة'), phase: 'Tender', method: 'rule', count: 264, what: L('Days to bid far below the norm for the value band', 'أيام التقديم أقل كثيراً من المعتاد لهذه الفئة') },
  { id: 'single', name: L('Single bidder', 'عطاء وحيد'), phase: 'Tender', method: 'stat', count: 402, what: L('One bid in a market with many active suppliers', 'عطاء واحد في سوق فيها مورّدون كثيرون') },
  { id: 'direct', name: L('Unjustified direct award', 'دعوة مباشرة بلا مسوّغ'), phase: 'Tender', method: 'genai', count: 221, what: L('Direct invitation with no recorded justification', 'دعوة مباشرة من دون مبرّر موثّق') },
  { id: 'cover', name: L('Cover-bid pattern', 'عطاءات صورية'), phase: 'Evaluation', method: 'ml', count: 96, what: L('Losing bids priced in lockstep with the winner', 'عطاءات خاسرة مسعّرة على نسق العطاء الفائز') },
  { id: 'rotation', name: L('Bid rotation', 'تناوب على الفوز'), phase: 'Evaluation', method: 'graph', count: 74, what: L('The same firms take turns to win', 'الشركات نفسها تتناوب على الفوز') },
  { id: 'late', name: L('Late bid accepted', 'قبول عطاء متأخر'), phase: 'Evaluation', method: 'rule', count: 41, what: L('A bid logged after the closing time', 'عطاء سُجّل بعد موعد الغلق') },
  { id: 'lowball', name: L('Abnormally low bid', 'عطاء منخفض غير طبيعي'), phase: 'Evaluation', method: 'stat', count: 133, what: L('Winning price far below estimate, amended later', 'سعر فائز دون الكلفة التخمينية بكثير ثم ملاحق لاحقة') },
  { id: 'withdraw', name: L('Lowest bidder withdrawal', 'انسحاب صاحب أوطأ عطاء'), phase: 'Evaluation', method: 'stat', count: 58, what: L('The lowest bidder withdraws and the next bidder is awarded', 'صاحب أوطأ عطاء ينسحب فتؤول الإحالة إلى من يليه') },
  { id: 'price', name: L('Price outlier', 'سعر شاذ'), phase: 'Award', method: 'ml', count: 287, what: L('Unit prices above comparable contracts', 'أسعار وحدات أعلى من العقود المماثلة') },
  { id: 'linked', name: L('Connected bidders', 'متنافسون مرتبطون'), phase: 'Award', method: 'graph', count: 119, what: L('Rival bidders share owners, address or account', 'متنافسون يشتركون في الملكية أو العنوان أو الحساب') },
  { id: 'coi', name: L('Conflict of interest', 'تضارب مصالح'), phase: 'Award', method: 'graph', count: 38, what: L('A committee member is linked to a bidder', 'عضو لجنة تربطه صلة بأحد المتقدّمين') },
  { id: 'debar', name: L('Debarment match', 'تطابق مع القائمة السوداء'), phase: 'Award', method: 'ml', count: 27, what: L('Supplier matches an excluded entity or a name variant', 'المورّد يطابق جهة مستبعدة أو اسماً مشابهاً لها') },
  { id: 'newco', name: L('New company, large award', 'شركة حديثة وإحالة كبيرة'), phase: 'Award', method: 'rule', count: 164, what: L('A recently registered firm wins a major contract', 'شركة حديثة التسجيل تفوز بعقد كبير') },
  { id: 'concentration', name: L('Supplier concentration', 'تركّز الإحالات لدى مورّد واحد'), phase: 'Award', method: 'stat', count: 143, what: L('One supplier holds an unusual share of a buyer\'s awards', 'مورّد واحد يستحوذ على حصة غير معتادة من إحالات جهة التعاقد') },
  { id: 'sanction', name: L('Sanctions or PEP match', 'تطابق مع قوائم العقوبات'), phase: 'Award', method: 'ml', count: 19, what: L('An owner or director matches a sanctions or politically exposed persons list', 'مالك أو مدير يطابق قائمة عقوبات أو قائمة الأشخاص المعرّضين سياسياً') },
  { id: 'amend', name: L('Amendment creep', 'تضخّم بالملاحق'), phase: 'Contract', method: 'stat', count: 352, what: L('Contract value grows through variation orders', 'قيمة العقد تكبر عبر أوامر الغيار') },
  { id: 'extend', name: L('Repeated time extensions', 'تمديدات متكررة للمدة'), phase: 'Contract', method: 'rule', count: 208, what: L('Completion date extended more than once without delay penalties', 'تمديد مدة الإنجاز أكثر من مرة من دون غرامات تأخيرية') },
  { id: 'prepay', name: L('Payment ahead of delivery', 'صرف يسبق الإنجاز'), phase: 'Payment', method: 'rule', count: 192, what: L('Payments released before milestones are certified', 'دفعات تُصرف قبل تأييد إنجاز المراحل') },
  { id: 'dupinv', name: L('Duplicate invoice', 'فاتورة مكرّرة'), phase: 'Payment', method: 'rule', count: 76, what: L('The same invoice number, amount or date appears in more than one claim', 'رقم الفاتورة أو مبلغها أو تاريخها يتكرر في أكثر من مطالبة') },
  { id: 'acct', name: L('Bank account changed before payment', 'تغيير الحساب المصرفي قبل الصرف'), phase: 'Payment', method: 'rule', count: 23, what: L('Payee account details change shortly before a large payment', 'بيانات حساب المستفيد تتغيّر قبيل دفعة كبيرة') },
  { id: 'staff', name: L('Supplier linked to an employee', 'مورّد مرتبط بموظف'), phase: 'Payment', method: 'graph', count: 31, what: L('A supplier shares a phone, address or account with a staff member', 'المورّد يشترك مع أحد الموظفين في هاتف أو عنوان أو حساب') },
];
export const indicatorById = (id: string) => INDICATORS.find((i) => i.id === id)!;

/** The four indicator families an officer filters by. */
export type Family = 'competition' | 'pricing' | 'parties' | 'changes';
export const FAMILY_ORDER: Family[] = ['competition', 'pricing', 'parties', 'changes'];
export const FAMILY_LABEL: Record<Family, string> = {
  competition: L('Competition', 'المنافسة'), pricing: L('Pricing', 'التسعير'), parties: L('Connected parties', 'الأطراف المرتبطة'), changes: L('Contract and payment', 'العقود والدفعات'),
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
export const UPHELD_OVERALL = INDICATORS.reduce((a, i) => a + i.count * UPHELD[i.id], 0) / INDICATORS.reduce((a, i) => a + i.count, 0);
export const TOTAL_FLAGS = INDICATORS.reduce((a, i) => a + i.count, 0); // 3,615
