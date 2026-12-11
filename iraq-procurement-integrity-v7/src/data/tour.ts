import { L } from '../lib/i18n';
import type { Query, Tab } from '../lib/route';
import { TOUR_PROJECT } from './spend';

export type Place = { tab: Tab; id?: string; sub?: string; q?: Query };

/**
 * The guided tour: nine stops, each on a page and a part of it marked data-tour="…". Each stop names the
 * capability it shows by what it does, never by a product.
 */
export type TourStep = { to: Place; target: string; cap: string; title: string; body: string };

export const TOUR: TourStep[] = [
  {
    to: { tab: 'overview' },
    target: 'overview-figures',
    cap: L('Joined-up data', 'بيانات موحّدة'),
    title: L('The 2026 investment budget, as of this morning', 'موازنة الاستثمار لعام 2026 حتى صباح اليوم'),
    body: L(
      'Budget, tenders, contracts, payments, the company registry and satellite imagery are joined into one picture for 12 ministries and 18 governorates. This tour follows one contract through it: sprinkler irrigation in Wasit.',
      'تُجمع الموازنة والمناقصات والعقود والصرف وسجل الشركات وصور الأقمار الصناعية في صورة واحدة لـ 12 وزارة و18 محافظة. وتتبع هذه الجولة عقداً واحداً فيها: منظومات الري بالرش في واسط.',
    ),
  },
  {
    to: { tab: 'spending' },
    target: 'spending-projection',
    cap: L('Forecasting and simulation', 'التنبؤ والمحاكاة'),
    title: L('Where spending will land', 'إلى أين يتجه الصرف'),
    body: L(
      'A model trained on 6 years of payments forecasts spending to 31 December, with a range. Today: about 68% of the budget paid by year end. Move a lever to see how a decision bends the forecast.',
      'يتنبأ نموذج دُرِّب على صرف 6 سنوات بالصرف حتى 31 كانون الأول، مع مدى متوقع. تقدير اليوم: صرف نحو 68% من الموازنة بنهاية السنة. حرّك أحد المتغيرات لترى أثر القرار في التقدير.',
    ),
  },
  {
    to: { tab: 'data' },
    target: 'data-flow',
    cap: L('Data foundation', 'أساس البيانات'),
    title: L('10 government systems, one record', 'عشرة أنظمة حكومية في سجل واحد'),
    body: L(
      'Each source stays with the ministry that owns it. A copy is checked, read and matched on the keys the systems share. Follow the Wasit certificate from its scan to every page that uses it.',
      'يبقى كل مصدر لدى الوزارة المالكة له، وتُفحص نسخة منه وتُقرأ وتُطابق بالمفاتيح المشتركة بين الأنظمة. تتبّع شهادة إنجاز واسط من صورتها الممسوحة إلى كل صفحة تستخدمها.',
    ),
  },
  {
    to: { tab: 'data', id: 'reading' },
    target: 'data-reading',
    cap: L('Arabic document reading', 'قراءة الوثائق العربية'),
    title: L('Certificate 6, read from the scan', 'شهادة الإنجاز السادسة مقروءة من الصورة الممسوحة'),
    body: L(
      'The completion certificate of 1 December is read in Arabic, typed and handwritten: 33 pivot units listed, IQD 900 million due. Each field links to its place on the page, and the handwritten date the model is unsure of goes to a person.',
      'تُقرأ شهادة الإنجاز المؤرخة 1 كانون الأول بالعربية، مطبوعةً ومكتوبةً بخط اليد: 33 منظومة محورية مدرجة، و900 مليون دينار مستحقة. ويرتبط كل حقل بموضعه في الصفحة، ويُحال إلى موظف التاريخُ المكتوب بخط اليد الذي لا يثق النموذج بقراءته.',
    ),
  },
  {
    to: { tab: 'projects', id: TOUR_PROJECT },
    target: 'project-imagery',
    cap: L('Satellite imagery analysis', 'تحليل صور الأقمار الصناعية'),
    title: L('Progress measured from above', 'قياس الإنجاز من الجو'),
    body: L(
      'Imagery of 7 December shows 13 of the 40 pivot units running. By value, 70% of the contract is paid and 31% can be seen built: a gap of about IQD 3.7 billion to verify. An installed unit that is not running shows no circle, so the next step is a site visit.',
      'تُظهر صورة 7 كانون الأول 13 منظومة عاملة من أصل 40. وبالقيمة، صُرف 70% من العقد ويظهر منجزاً 31%: فجوة بنحو 3.7 مليار دينار تستوجب التحقق. والمنظومة المنصوبة غير العاملة لا تُظهر دائرة ري، لذا فالخطوة التالية زيارة الموقع.',
    ),
  },
  {
    to: { tab: 'networks' },
    target: 'supplier-graph',
    cap: L('Graph analytics', 'تحليل الشبكات'),
    title: L('Connections no single record shows', 'صلات لا يُظهرها سجل منفرد'),
    body: L(
      'Companies, owners, directors, addresses and accounts form one graph. People or accounts shared by firms bidding against each other are shown for review. A link on its own is not a finding.',
      'تشكّل الشركات والمالكون والمدراء والعناوين والحسابات شبكة واحدة، وتُعرض للمراجعة الأشخاصُ أو الحسابات المشتركة بين شركات تتنافس في المناقصة نفسها. والصلة وحدها ليست مخالفة.',
    ),
  },
  {
    to: { tab: 'ask', q: { q: 'exposure' } },
    target: 'ask-workspace',
    cap: L('Questions in plain language', 'أسئلة باللغة اليومية'),
    title: L('One question, a full workspace', 'سؤال واحد ومساحة عمل كاملة'),
    body: L(
      'Asked in Arabic: which projects are more than 60% paid but less than 40% seen built? The answer arrives as a map and a ranked table, with its figures and sources beside them: 41 projects in 11 governorates, with Wasit irrigation first.',
      'سؤال بالعربية: ما المشاريع التي صُرف منها أكثر من 60% ويظهر من إنجازها أقل من 40%؟ تأتي الإجابة خريطةً وجدولاً مرتباً، وإلى جانبهما أرقامها ومصادرها: 41 مشروعاً في 11 محافظة، يتصدّرها مشروع الري في واسط.',
    ),
  },
  {
    to: { tab: 'agents', q: { run: 'wasit' } },
    target: 'agents-canvas',
    cap: L('Agents', 'الوكلاء'),
    title: L('5 agents check one payment', '5 وكلاء يفحصون دفعة واحدة'),
    body: L(
      'A coordinator hands payment request PR-0418-06 to 4 agents: documents, imagery, finance and the company registry. Each shows the tools it called and the sources it read, and the coordinator sets their findings side by side. This run is simulated.',
      'يوزّع المنسّق فحص المعاملة PR-0418-06 على 4 وكلاء: الوثائق والصور والمالية وسجل الشركات. ويُظهر كل وكيل الأدوات التي استدعاها والمصادر التي قرأها، ثم يضع المنسّق نتائجهم جنباً إلى جنب. هذا التشغيل محاكاة.',
    ),
  },
  {
    to: { tab: 'agents', q: { run: 'wasit' } },
    target: 'agents-briefing',
    cap: L('A person decides', 'القرار لموظف'),
    title: L('A briefing in Arabic, waiting for approval', 'موجز بالعربية بانتظار الموافقة'),
    body: L(
      'The agents draft a briefing that recommends a site visit before request PR-0418-06 is released. Nothing is sent until a person approves it.',
      'يُعدّ الوكلاء موجزاً يوصي بزيارة الموقع قبل إطلاق المعاملة PR-0418-06. ولا يُرسل شيء قبل موافقة موظف.',
    ),
  },
];

/** What the agents prepared since 06:00, in the bell. */
export const INBOX: { id: string; title: string; note: string; to: Place }[] = [
  { id: 'review', title: L('Payment review ready for approval', 'مراجعة دفعة جاهزة للموافقة'), note: L('PR-0418-06, Wasit irrigation · 5 agents', 'PR-0418-06، الري في واسط · 5 وكلاء'), to: { tab: 'agents', q: { run: 'wasit' } } },
  { id: 'brief', title: L('Morning briefing ready for approval', 'موجز الصباح جاهز للموافقة'), note: L('Prepared by 4 agents at 06:40', 'أعدّه 4 وكلاء في 06:40'), to: { tab: 'overview' } },
  { id: 'stalled', title: L('3 projects stopped this week', '3 مشاريع توقفت هذا الأسبوع'), note: L('No change on site in 90 days · imagery of 8 Dec', 'لا تغيّر في الموقع منذ 90 يوماً · صور 8 ك1'), to: { tab: 'projects', q: { status: 'stalled' } } },
  { id: 'forecast', title: L('Year-end forecast revised', 'تحديث تقدير نهاية السنة'), note: L('68% of the budget, from 70% last week', '68% من الموازنة، بعد 70% الأسبوع الماضي'), to: { tab: 'spending' } },
  { id: 'matching', title: L('1,120 new registrations matched', 'مطابقة 1,120 تسجيلاً جديداً'), note: L('14 need a person to confirm', '14 منها بحاجة إلى تأكيد موظف'), to: { tab: 'data', id: 'matching' } },
];
