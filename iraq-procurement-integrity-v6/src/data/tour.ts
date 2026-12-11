import { L } from '../lib/i18n';
import type { Query, Tab } from '../lib/route';
import { HERO_ID } from './tenders';
import { TOUR_PROJECT } from './spend';

export type Place = { tab: Tab; id?: string; sub?: string; q?: Query };

/**
 * The guided tour: ten stops, each on a page and a part of it marked data-tour="…". Each stop names the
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
      'Budget, tenders, contracts, payments, the company registry and satellite imagery are joined into one picture for 12 ministries and 18 governorates. The figures refresh every morning at 06:00.',
      'تُجمع الموازنة والمناقصات والعقود والصرف وسجل الشركات وصور الأقمار الصناعية في صورة واحدة لـ 12 وزارة و18 محافظة، وتُحدَّث الأرقام كل صباح في الساعة 06:00.',
    ),
  },
  {
    to: { tab: 'data' },
    target: 'data-sources',
    cap: L('Data foundation', 'أساس البيانات'),
    title: L('10 government systems, one record', 'عشرة أنظمة حكومية في سجل واحد'),
    body: L(
      'Each source stays with the ministry that owns it. A copy is taken on a schedule, checked, and joined on the keys they share: budget line, tender number, contract number and company.',
      'يبقى كل مصدر لدى الوزارة المالكة له، وتُؤخذ منه نسخة وفق جدول محدد، فتُفحص وتُربط بالمفاتيح المشتركة: باب الصرف ورقم المناقصة ورقم العقد والشركة.',
    ),
  },
  {
    to: { tab: 'data', id: 'reading' },
    target: 'data-reading',
    cap: L('Arabic document reading', 'قراءة الوثائق العربية'),
    title: L('Scanned paperwork becomes searchable fields', 'الأوراق الممسوحة تصبح حقولاً قابلة للبحث'),
    body: L(
      'Completion certificates, invoices and contracts are read in Arabic, typed or handwritten. Each field keeps a link to the place on the page it came from, and readings the model is unsure of go to a person.',
      'تُقرأ شهادات الإنجاز والفواتير والعقود بالعربية، مطبوعة كانت أو مكتوبة بخط اليد. ويبقى كل حقل مرتبطاً بموضعه في الصفحة، وتُحال إلى موظف القراءاتُ التي لا يثق بها النموذج.',
    ),
  },
  {
    to: { tab: 'data', id: 'matching' },
    target: 'data-matching',
    cap: L('Record matching', 'مطابقة السجلات'),
    title: L('88,400 registrations, 63,000 companies', '88,400 تسجيل تعود إلى 63,000 شركة'),
    body: L(
      'The same company is spelled many ways across ministries, in Arabic and in English. Records are matched on registration number, directors, address and bank account, and every merge shows its evidence.',
      'تُكتب الشركة الواحدة بصيغ كثيرة بين الوزارات، بالعربية والإنجليزية. فتُطابَق السجلات برقم التسجيل والمدراء والعنوان والحساب المصرفي، ويُعرض دليل كل دمج.',
    ),
  },
  {
    to: { tab: 'projects', id: TOUR_PROJECT },
    target: 'project-imagery',
    cap: L('Satellite imagery analysis', 'تحليل صور الأقمار الصناعية'),
    title: L('Progress measured from above', 'قياس الإنجاز من الجو'),
    body: L(
      'Every site that can be seen from above is imaged every 5 days. A model counts what is built and sets it beside what was paid. On this project 70% is paid and 31% can be seen on the ground.',
      'يُصوَّر كل موقع يمكن رصده من الجو كل 5 أيام، ويحصي نموذج ما أُنجز ويضعه بجانب ما صُرف. في هذا المشروع صُرف 70% ويظهر على الأرض 31%.',
    ),
  },
  {
    to: { tab: 'tender', id: HERO_ID, sub: 'bids' },
    target: 'tender-prices',
    cap: L('Price benchmarking', 'مقارنة الأسعار'),
    title: L('Each price checked against similar purchases', 'مقارنة كل سعر بمشتريات مماثلة'),
    body: L(
      'Unit prices are compared with 2.1 million price lines from past contracts, adjusted for region and date. Lines far above the usual range are shown for review before the award is signed.',
      'تُقارن أسعار الوحدات بـ 2.1 مليون فقرة سعرية من عقود سابقة بعد تعديلها حسب المنطقة والتاريخ، وتُعرض للمراجعة الفقراتُ التي تتجاوز المدى المعتاد كثيراً قبل توقيع الإحالة.',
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
    to: { tab: 'spending', id: 'forecast' },
    target: 'spending-forecast',
    cap: L('Forecasting', 'التنبؤ'),
    title: L('Where spending will land', 'إلى أين يتجه الصرف'),
    body: L(
      'A model trained on 6 years of payments forecasts each ministry’s spending to 31 December and the cash needed in 2027, with a range. Today’s forecast: about 68% of the budget paid by year end.',
      'يتنبأ نموذج دُرِّب على صرف 6 سنوات بما ستصرفه كل وزارة حتى 31 كانون الأول وبالسيولة المطلوبة في 2027، مع مدى متوقع. تقدير اليوم: صرف نحو 68% من الموازنة بنهاية السنة.',
    ),
  },
  {
    to: { tab: 'ask', q: { q: 'stalled' } },
    target: 'ask-answer',
    cap: L('Questions in plain language', 'أسئلة باللغة اليومية'),
    title: L('Ask in Arabic or English', 'اسأل بالعربية أو بالإنجليزية'),
    body: L(
      'Questions are answered from the same governed data, with a chart, the figures behind it and the sources used. Each answer keeps to what the person asking is allowed to see.',
      'تُجاب الأسئلة من البيانات نفسها الخاضعة للحوكمة، مع رسم بياني والأرقام التي بُني عليها والمصادر المستخدمة. وتلتزم كل إجابة بما يحق للسائل الاطلاع عليه.',
    ),
  },
  {
    to: { tab: 'overview' },
    target: 'overview-brief',
    cap: L('Agents, approved by a person', 'وكلاء بموافقة بشرية'),
    title: L('This morning’s briefing, prepared by agents', 'موجز هذا الصباح من إعداد الوكلاء'),
    body: L(
      'Overnight, agents check new payments, imagery, tenders and registrations, and draft the morning briefing with a source for every line. Nothing is sent until a person approves it.',
      'يفحص الوكلاء ليلاً الصرف الجديد والصور والمناقصات والتسجيلات، ويعدّون مسودة موجز الصباح مع مصدر لكل سطر. ولا يُرسل شيء قبل موافقة موظف.',
    ),
  },
];

/** What the agents prepared since 06:00, in the bell. */
export const INBOX: { id: string; title: string; note: string; to: Place }[] = [
  { id: 'brief', title: L('Morning briefing ready for approval', 'موجز الصباح جاهز للموافقة'), note: L('Prepared by 4 agents at 06:40', 'أعدّه 4 وكلاء في 06:40'), to: { tab: 'overview' } },
  { id: 'stalled', title: L('3 projects stopped this week', '3 مشاريع توقفت هذا الأسبوع'), note: L('No change on site in 90 days · imagery of 8 Dec', 'لا تغيّر في الموقع منذ 90 يوماً · صور 8 ك1'), to: { tab: 'projects', q: { status: 'stalled' } } },
  { id: 'forecast', title: L('Year-end forecast revised', 'تحديث تقدير نهاية السنة'), note: L('68% of the budget, from 70% last week', '68% من الموازنة، بعد 70% الأسبوع الماضي'), to: { tab: 'spending', id: 'forecast' } },
  { id: 'matching', title: L('1,120 new registrations matched', 'مطابقة 1,120 تسجيلاً جديداً'), note: L('14 need a person to confirm', '14 منها بحاجة إلى تأكيد موظف'), to: { tab: 'data', id: 'matching' } },
];
