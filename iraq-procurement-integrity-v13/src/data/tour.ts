import { L } from '../lib/i18n';
import type { Query, Tab } from '../lib/route';
import type { TechState } from '../components/tech';
import { T1162 } from './imaging';

export type Place = { tab: Tab; id?: string; sub?: string; q?: Query };

/**
 * The guided tour: one tender, followed from the morning briefing to the assessment a person approves. Each stop
 * opens a page, lights the part of it marked data-tour="…" and names the Google Cloud product doing the work there,
 * with what the demo really does.
 */
export type TourStep = { to: Place; target: string; cap: string; title: string; body: string; tech?: { name: string; state: TechState }[] };

export const TOUR: TourStep[] = [
  {
    to: { tab: 'overview' },
    target: 'overview-figures',
    cap: L('Joined-up data', 'بيانات موحّدة'),
    title: L('The 2026 investment budget, as of this morning', 'موازنة الاستثمار لعام 2026 حتى صباح اليوم'),
    body: L(
      'Budget, tenders, contracts, payments and the company registry are joined into one picture for 12 ministries and 18 governorates. This tour follows one tender through it: MRI and CT systems for six teaching hospitals, due for signature on 15 December.',
      'تُجمع الموازنة والمناقصات والعقود والصرف وسجل الشركات في صورة واحدة لـ 12 وزارة و18 محافظة. وتتبع هذه الجولة مناقصة واحدة فيها: أجهزة الرنين المغناطيسي والمفراس لستة مستشفيات تعليمية، والمقرر توقيع عقدها في 15 كانون الأول.',
    ),
  },
  {
    to: { tab: 'overview' },
    target: 'overview-brief',
    cap: L('Morning briefing', 'موجز الصباح'),
    title: L('Drafted overnight, waiting for approval', 'أُعدّ ليلاً وينتظر الموافقة'),
    body: L(
      'Agents read the night’s records and drafted this briefing. First: a recommended bid for MRI and CT systems, 42% above 9 comparable contracts. Nothing is sent until a person approves it.',
      'قرأ الوكلاء سجلات الليلة وأعدّوا هذا الموجز، وأوّله: عطاء موصى بقبوله لأجهزة الرنين والمفراس يزيد 42% على 9 عقود مماثلة. ولا يُرسل شيء قبل موافقة موظف.',
    ),
    tech: [{ name: 'Agent Development Kit', state: 'simulated' }],
  },
  {
    to: { tab: 'tender' },
    target: 'tenders-intel',
    cap: L('Procurement intelligence', 'تحليل المناقصات'),
    title: L('Prices against comparable contracts', 'الأسعار مقارنةً بعقود مماثلة'),
    body: L(
      'Every tender in the worklist is set against comparable contracts. T-1162 is the furthest above them: one bid from 7 registered firms, IQD 64.2 billion against an estimate of 52.0, with signature in 6 days.',
      'تُقارن كل مناقصة في قائمة العمل بعقود مماثلة، والمناقصة T-1162 أبعدها عنها: عطاء واحد من 7 شركات مسجّلة، بـ 64.2 مليار دينار مقابل كلفة تخمينية قدرها 52.0، والتوقيع بعد 6 أيام.',
    ),
    tech: [{ name: 'BigQuery', state: 'prepared' }],
  },
  {
    to: { tab: 'tender', id: T1162.id, sub: 'bids' },
    target: 'tender-prices',
    cap: L('Price comparison', 'مقارنة الأسعار'),
    title: L('Each line priced against past contracts', 'كل بند مُسعّر مقابل عقود سابقة'),
    body: L(
      'The bid’s 5 price lines are set against 9 comparable supply contracts from 2024 to 2026. MRI units are 46% above the median, CT units 39% and maintenance 73%: IQD 19.0 billion above in all.',
      'تُقارن بنود العطاء الخمسة بـ 9 عقود توريد مماثلة بين 2024 و2026. فأجهزة الرنين أعلى من الوسيط بـ 46%، والمفراس بـ 39%، والصيانة بـ 73%: أي 19.0 مليار دينار زيادة في المجموع.',
    ),
    tech: [{ name: 'BigQuery', state: 'prepared' }],
  },
  {
    to: { tab: 'documents', id: 'compare' },
    target: 'docs-compare',
    cap: L('Arabic document reading', 'قراءة الوثائق العربية'),
    title: L('Clause 2.4 against four models', 'الفقرة 2.4 مقابل أربعة طُرز'),
    body: L(
      'The 64-page Arabic specification and the bid are read, and clause 2.4 is set against the datasheets of four MRI models. Only Model A meets it; Models B and C miss by 1 cm of bore. Each finding links to its page.',
      'يُقرأ دفتر المواصفات العربي ذو الـ 64 صفحة والعطاء، وتُقارن الفقرة 2.4 بالنشرات الفنية لأربعة طُرز من أجهزة الرنين. لا يستوفيها إلا الطراز A، ويقصر عنها الطرازان B وC بسنتيمتر واحد في قطر الفتحة. ويرتبط كل استنتاج بصفحته.',
    ),
    tech: [{ name: 'Gemini', state: 'prepared' }],
  },
  {
    to: { tab: 'data', id: 'tables' },
    target: 'data-query',
    cap: L('Data foundation', 'أساس البيانات'),
    title: L('One query over the national record', 'استعلام واحد على السجل الوطني'),
    body: L(
      'Tenders, contracts, prices and the registry land in BigQuery in Doha; each source stays with the ministry that owns it. The price comparison is one query over 9 past contracts, shown with its result and job details.',
      'تصل المناقصات والعقود والأسعار وسجل الشركات إلى BigQuery في الدوحة، ويبقى كل مصدر لدى الوزارة المالكة له. ومقارنة الأسعار استعلام واحد على 9 عقود سابقة، معروض مع نتيجته وتفاصيل تنفيذه.',
    ),
    tech: [{ name: 'BigQuery', state: 'prepared' }],
  },
  {
    to: { tab: 'ask', q: { q: 'imaging' } },
    target: 'ask-trace',
    cap: L('Questions in plain language', 'أسئلة باللغة اليومية'),
    title: L('Asked in Arabic, answered in a conversation', 'سؤال بالعربية وإجابة في محادثة'),
    body: L(
      'A question about imaging prices, asked in Arabic, is understood, matched to 2 tables, written as SQL and run on BigQuery; the answer follows with its chart and sources. Open “How this was answered” for each step and the SQL. This answer is played back from a script; other questions typed in the box are answered from the demo data in the browser.',
      'يُفهم سؤال بالعربية عن أسعار أجهزة التصوير، ويُطابق مع جدولين، ويُكتب استعلاماً بلغة SQL ويُنفَّذ على BigQuery، ثم تأتي الإجابة مع مخططها ومصادرها. افتح «كيف أُعدّت الإجابة» لترى كل خطوة واستعلام SQL. وهذه الإجابة مُعادة من نص معدّ مسبقاً، أما الأسئلة الأخرى التي تُكتب في المربع فيُجاب عنها من البيانات التجريبية في المتصفح.',
    ),
    tech: [{ name: 'Conversational Analytics API', state: 'simulated' }],
  },
  {
    to: { tab: 'networks', q: { ring: 'imaging' } },
    target: 'supplier-graph',
    cap: L('Graph analytics', 'تحليل الشبكات'),
    title: L('Three firms, one signatory', 'ثلاث شركات ومخوَّل واحد بالتوقيع'),
    body: L(
      'Six sources spell the bidder six ways; they are matched as one company. In the graph, one person signs for Lamassu, Nimrud and Ashur, which bid against each other on two earlier imaging tenders. A link on its own is not a finding.',
      'تكتب ستة مصادر اسم الشركة بست صيغ، وتُطابق كلها على أنها شركة واحدة. وفي الشبكة يوقّع شخص واحد عن لاماسو ونمرود وآشور، وقد تنافست في مناقصتي تصوير سابقتين. والصلة وحدها ليست مخالفة.',
    ),
    tech: [{ name: 'BigQuery Graph', state: 'prepared' }],
  },
  {
    to: { tab: 'agents' },
    target: 'agents-canvas',
    cap: L('Agents', 'الوكلاء'),
    title: L('Five agents, one assessment', 'خمسة وكلاء وتقييم واحد'),
    body: L(
      'A coordinator hands T-1162 to four agents, for the documents, prices, registry and graph, and a fifth drafts the assessment. Every tool call and source is in the execution trace. The draft recommends asking the committee to justify prices and clause 2.4 before signature. A person decides.',
      'يوزّع المنسّق المناقصة T-1162 على أربعة وكلاء للوثائق والأسعار والسجل والشبكة، ويُعدّ خامسٌ التقييم. وكل استدعاء أداة وكل مصدر مسجّل في مسار التنفيذ. وتوصي المسوّدة بالطلب من اللجنة تبرير الأسعار والفقرة 2.4 قبل التوقيع. والقرار لموظف.',
    ),
    tech: [{ name: 'Agent Development Kit', state: 'simulated' }],
  },
  {
    to: { tab: 'architecture' },
    target: 'arch-flow',
    cap: L('Architecture', 'البنية التقنية'),
    title: L('How it would run on Google Cloud', 'كيف تعمل على Google Cloud'),
    body: L(
      'Documents land in Cloud Storage and Gemini reads them. BigQuery holds the record, the Conversational Analytics API answers questions and agents run on Cloud Run. Access is checked at every step. Nothing in this demo calls a service yet.',
      'تصل الوثائق إلى Cloud Storage ويقرؤها Gemini، ويحفظ BigQuery السجل، وتجيب Conversational Analytics API عن الأسئلة، ويعمل الوكلاء على Cloud Run. وتُفحص الصلاحيات في كل خطوة. ولا يستدعي هذا العرض أي خدمة بعد.',
    ),
  },
];

/** What the agents prepared since 06:00, in the bell. */
export const INBOX: { id: string; title: string; note: string; to: Place }[] = [
  { id: 'review', title: L('Procurement assessment ready for approval', 'تقييم إجراءات تعاقد جاهز للموافقة'), note: L('PA-1162-01, MRI and CT for six hospitals · 5 agents', 'PA-1162-01، رنين ومفراس لستة مستشفيات · 5 وكلاء'), to: { tab: 'agents' } },
  { id: 'docs', title: L('Bid for T-1162 read', 'قراءة العطاء المقدَّم للمناقصة T-1162'), note: L('38 pages in Arabic and English · 2 fields for a person to confirm', '38 صفحة بالعربية والإنجليزية · حقلان بحاجة إلى تأكيد موظف'), to: { tab: 'documents', id: 'bid' } },
  { id: 'brief', title: L('Morning briefing ready for approval', 'موجز الصباح جاهز للموافقة'), note: L('Prepared by 4 agents at 06:40', 'أعدّه 4 وكلاء في 06:40'), to: { tab: 'overview' } },
  { id: 'forecast', title: L('Year-end forecast revised', 'تحديث تقدير نهاية السنة'), note: L('68% of the budget, from 70% last week', '68% من الموازنة، بعد 70% الأسبوع الماضي'), to: { tab: 'spending' } },
  { id: 'matching', title: L('1,120 new registrations matched', 'مطابقة 1,120 تسجيلاً جديداً'), note: L('14 need a person to confirm', '14 منها بحاجة إلى تأكيد موظف'), to: { tab: 'data', id: 'matching' } },
];
