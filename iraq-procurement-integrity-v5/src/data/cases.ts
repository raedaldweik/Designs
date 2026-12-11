import { L } from '../lib/i18n';
import { HERO, HERO_ID } from './tenders';

/** Synthetic. The agent run, approvals and case register are scripted for the demonstration. */
export const STAGES = [L('Detect', 'رصد'), L('Triage', 'فرز'), L('Review', 'مراجعة'), L('Refer', 'إحالة الملف'), L('Resolve', 'حسم')];
export const ACTIVE_STAGE = 2;

export const STAGE_COUNTS = [
  { stage: L('Awaiting triage', 'بانتظار الفرز'), n: 13 },
  { stage: L('In triage', 'قيد الفرز'), n: 41 },
  { stage: L('Under review', 'قيد المراجعة'), n: 58 },
  { stage: L('Referred', 'ملفات محالة'), n: 31 },
];
export const OPEN_CASES = STAGE_COUNTS.reduce((a, s) => a + s.n, 0); // 143
export const RESOLVED_YTD = 96;

const A = {
  coord: L('Case Coordinator', 'منسّق الملف'),
  sentinel: L('Sentinel', 'الراصد'),
  reader: L('Document Analyst', 'محلّل الوثائق'),
  price: L('Price Benchmarker', 'مقارِن الأسعار'),
  graph: L('Network Analyst', 'محلّل الشبكات'),
  writer: L('Case Writer', 'محرّر الملف'),
};

export type AgentKind = 'agent' | 'genai' | 'ml' | 'graph' | 'doc';
export const AGENTS: { id: string; name: string; role: string; state: string; tone: 'run' | 'idle' | 'wait' | 'watch'; tools: string[]; icon: string }[] = [
  { id: 'coord', name: A.coord, role: L('Plans the review and delegates to specialists', 'يضع خطة المراجعة ويوزّع المهام على المختصين'), state: L('Orchestrating', 'ينسّق'), tone: 'run', tools: ['playbook.load', 'delegate'], icon: 'workflow' },
  { id: 'sentinel', name: A.sentinel, role: L('Watches tender, award and payment events', 'يتابع وقائع المناقصات والإحالات ومعاملات الصرف'), state: L('Watching 212 tenders', 'يتابع 212 مناقصة'), tone: 'watch', tools: ['tenders.stream', 'score_tender'], icon: 'radar' },
  { id: 'reader', name: A.reader, role: L('Reads tender documents in Arabic, Kurdish and English', 'يقرأ وثائق المناقصات بالعربية والكردية والإنجليزية'), state: L('Idle', 'متوقف'), tone: 'idle', tools: ['docai.parse', 'extract_clauses'], icon: 'scan' },
  { id: 'price', name: A.price, role: L('Compares unit prices with comparable contracts', 'يقارن أسعار الوحدات بالعقود المماثلة'), state: L('Idle', 'متوقف'), tone: 'idle', tools: ['bq.comparables', 'price_model'], icon: 'scale' },
  { id: 'graph', name: A.graph, role: L('Resolves entities and traces links between bidders', 'يوحّد أسماء الجهات ويتتبّع الصلات بين المتنافسين'), state: L('Idle', 'متوقف'), tone: 'idle', tools: ['entity.resolve', 'graph.paths'], icon: 'network' },
  { id: 'writer', name: A.writer, role: L('Drafts memos and letters, Arabic first', 'يصوغ المذكرات والكتب الرسمية بالعربية أولاً'), state: L('Awaiting approval', 'بانتظار الموافقة'), tone: 'wait', tools: ['draft_memo', 'translate'], icon: 'pen' },
];

export type Step = {
  t: string;
  agent: string;
  kind: AgentKind;
  title: string;
  body: string;
  tools: string[];
  facts?: { k: string; v: string }[];
  needs?: boolean;
};
export const STEPS: Step[] = [
  { t: 'T+00:00', agent: A.sentinel, kind: 'agent', title: L('Award recommendation received', 'وردت توصية بالإحالة'), body: L(`${HERO_ID}, IQD 186.4 bn, dated 6 Dec and received in today's feed. Already at 71 on tender-stage indicators; rescored with the award data.`, `${HERO_ID}، بقيمة 186.4 مليار د.ع، مؤرّخة في 6 كانون الأول ووردت في بيانات اليوم. كانت الدرجة 71 بمؤشرات مرحلة الإعلان، وأُعيد احتسابها ببيانات الإحالة.`), tools: ['tenders.stream', 'score_tender'] },
  { t: 'T+00:02', agent: A.coord, kind: 'agent', title: L(`Case ${HERO.caseId} opened`, `فُتح الملف ${HERO.caseId}`), body: L('Loaded the pre-signature playbook. Four tasks delegated; the objection period sets the deadline.', 'حُمّل دليل إجراءات ما قبل التوقيع. وُزّعت أربع مهام، والموعد النهائي هو انتهاء مدة الاعتراض.'), tools: ['playbook.load', 'delegate'] },
  { t: 'T+00:06', agent: A.reader, kind: 'genai', title: L('214 pages read, three clauses raised', 'قُرئت 214 صفحة وأُشّرت ثلاث فقرات'), body: L('Clauses 4.2.3 and 4.2.4 admit a single model and a single laboratory. Clause 4.2.5 gives nine days to bid.', 'الفقرتان 4.2.3 و4.2.4 لا تقبلان إلا طرازاً واحداً ومختبراً واحداً. والفقرة 4.2.5 تمنح تسعة أيام للتقديم.'), tools: ['docai.parse', 'extract_clauses'], facts: [{ k: L('Pages', 'الصفحات'), v: '214' }, { k: L('Language', 'اللغة'), v: L('Arabic', 'العربية') }, { k: L('Clause match', 'تطابق الفقرات'), v: '96%' }] },
  { t: 'T+00:09', agent: A.price, kind: 'ml', title: L('Price 31% above benchmark', 'السعر أعلى من المرجعي بنسبة 31%'), body: L('Twelve comparable substations since 2023. The two losing bids track the winner line by line.', 'اثنتا عشرة محطة مماثلة منذ 2023. والعطاءان الخاسران يتبعان العطاء الفائز فقرةً بفقرة.'), tools: ['bq.comparables', 'price_model'], facts: [{ k: L('Comparables', 'عقود مماثلة'), v: '12' }, { k: L('Line items', 'الفقرات'), v: '212' }, { k: L('Correlation', 'الارتباط'), v: '0.998' }] },
  { t: 'T+00:14', agent: A.graph, kind: 'graph', title: L('Bidders are connected', 'المتنافسون مرتبطون'), body: L('The winner and the second bidder share a director and an address. Four firms have rotated six awards since March 2025.', 'الفائز وصاحب العطاء الثاني يشتركان في المدير المفوّض والعنوان. أربع شركات تناوبت على ست إحالات منذ آذار 2025.'), tools: ['entity.resolve', 'graph.paths'], facts: [{ k: L('Firms', 'الشركات'), v: '4' }, { k: L('Awards', 'الإحالات'), v: '6' }, { k: L('Value', 'القيمة'), v: L('IQD 423 bn', '423 مليار د.ع') }] },
  { t: 'T+00:19', agent: A.coord, kind: 'agent', title: L('Score raised to 94', 'ارتفعت الدرجة إلى 94'), body: L('Six indicators from four independent methods agree. Three actions prepared for an officer.', 'ستة مؤشرات من أربع طرائق مستقلة تتفق. أُعدّت ثلاثة إجراءات لعرضها على الموظف المختص.'), tools: ['score_tender'] },
  { t: 'T+00:21', agent: A.writer, kind: 'genai', title: L('Memo drafted, Arabic first', 'صيغت المذكرة بالعربية أولاً'), body: L('Two pages for the contracts department with 14 exhibits attached. Nothing has been sent.', 'صفحتان موجّهتان إلى قسم العقود مع 14 مرفقاً. لم يُرسل شيء بعد.'), tools: ['draft_memo', 'translate'], needs: true },
];

export type Approval = {
  id: string;
  title: string;
  by: string;
  summary: string;
  options?: { k: string; name: string; detail: string; fit: number; rec?: boolean }[];
  effect: string;
  cta: string;
  /** the drafted letter, always in Arabic because that is the language it would be sent in */
  ar?: string;
};
export const APPROVALS: Approval[] = [
  {
    id: 'pause',
    title: L('Hold the signature', 'التريّث في التوقيع'),
    by: A.coord,
    summary: L('The contract is due for signature on 13 Dec. A hold keeps every option open while the review runs.', 'موعد توقيع العقد 13 كانون الأول. التريّث يُبقي كل الخيارات متاحة إلى أن تكتمل المراجعة.'),
    options: [
      { k: L('A', 'أ'), name: L('Hold for 10 working days', 'التريّث 10 أيام عمل'), detail: L('Review completes before any commitment · no cost to the ministry', 'تكتمل المراجعة قبل أي التزام · بلا كلفة على الوزارة'), fit: 91, rec: true },
      { k: L('B', 'ب'), name: L('Cancel and re-tender', 'الإلغاء وإعادة الإعلان'), detail: L('Removes the tailored clauses · adds about 60 days', 'تُحذف الفقرات المقيِّدة · يضيف نحو 60 يوماً'), fit: 63 },
      { k: L('C', 'ج'), name: L('Proceed with monitoring', 'المضي مع المتابعة'), detail: L('Signature goes ahead · payment milestones watched', 'يمضي التوقيع · تُتابع مراحل الصرف'), fit: 34 },
    ],
    effect: L('Notifies the contracts department and records the hold in the tender file', 'يُبلَّغ قسم العقود ويُثبَّت التريّث في ملف المناقصة'),
    cta: L('Approve hold', 'الموافقة على التريّث'),
  },
  {
    id: 'clarify',
    title: L('Ask the tender committee to explain', 'استيضاح لجنة تحليل وتقييم العطاءات'),
    by: A.writer,
    summary: L('Three questions: why one model is required, why nine days were given, and how 214 pages were evaluated in one day.', 'ثلاثة أسئلة: لماذا اشتُرط طراز واحد، ولماذا مُنحت تسعة أيام، وكيف حُلّلت 214 صفحة في يوم واحد.'),
    ar: 'يُرجى بيان مبررات حصر المواصفة الفنية بطراز واحد، وتحديد مدة تقديم العطاءات بتسعة أيام.',
    effect: L('Sends the letter through the ministry correspondence system', 'يُرسل الكتاب عبر نظام المراسلات في الوزارة'),
    cta: L('Approve letter', 'الموافقة على الكتاب'),
  },
  {
    id: 'refer',
    title: L('Refer the network findings', 'إحالة نتائج تحليل الشبكة'),
    by: A.graph,
    summary: L('A package of 14 exhibits on four connected firms and six awards, for the oversight body to assess.', 'ملف من 14 مرفقاً عن أربع شركات مرتبطة وست إحالات، يُعرض على الجهة الرقابية للنظر فيه.'),
    effect: L('Creates a sealed referral with a full evidence trail', 'يُنشأ ملف مختوم مع سجل كامل بالأدلة'),
    cta: L('Approve referral', 'الموافقة على إحالة النتائج'),
  },
];

const ST = { review: L('Under review', 'قيد المراجعة'), triage: L('In triage', 'قيد الفرز'), referred: L('Referred', 'أُحيل الملف') };
const days = (n: number) => L(`${n} days`, n <= 10 ? `${n} أيام` : `${n} يوماً`);
const OPEN = L('Open', 'مفتوح');
export const REGISTER: { id: string; tender: string; title: string; ministry: string; stage: string; referred?: boolean; owner: string; age: number; value: number; score: number; due: string; urgent?: boolean }[] = [
  { id: 'IQ-2026-0417', tender: 'MOE-2026-T-0417', title: L('132 kV GIS substations, Basra North', 'محطات غازية 132 ك.ف، شمال البصرة'), ministry: 'moe', stage: ST.review, owner: L('R. A.', 'ر. ع.'), age: 3, value: 186.4, score: 94, due: days(3), urgent: true },
  { id: 'IQ-2026-0409', tender: 'MOH-2026-T-1162', title: L('MRI and CT systems, teaching hospitals', 'أجهزة رنين ومفراس، المستشفيات التعليمية'), ministry: 'moh', stage: ST.triage, owner: L('S. M.', 'س. م.'), age: 5, value: 64.2, score: 88, due: days(6), urgent: true },
  { id: 'IQ-2026-0377', tender: 'MOCH-2025-C-0731', title: L('Mosul to Duhok highway, Section 3', 'طريق الموصل – دهوك، المقطع الثالث'), ministry: 'moch', stage: ST.review, owner: L('H. K.', 'ح. ك.'), age: 19, value: 97.5, score: 86, due: OPEN },
  { id: 'IQ-2026-0362', tender: 'MOT-2026-D-0214', title: L('Umm Qasr maintenance dredging', 'حفر وصيانة قناة أم قصر'), ministry: 'mot', stage: ST.referred, referred: true, owner: L('R. A.', 'ر. ع.'), age: 27, value: 41.0, score: 81, due: L('With oversight body', 'لدى الجهة الرقابية') },
  { id: 'IQ-2026-0358', tender: 'MOED-2026-P-2209', title: L('School furniture, 14 directorates', 'أثاث مدرسي، 14 مديرية'), ministry: 'moed', stage: ST.review, owner: L('Z. F.', 'ز. ف.'), age: 31, value: 12.8, score: 79, due: OPEN },
  { id: 'IQ-2026-0341', tender: 'MOWR-2026-T-0388', title: L('Pumping stations, Dhi Qar', 'محطات الضخ، ذي قار'), ministry: 'mowr', stage: ST.triage, owner: L('S. M.', 'س. م.'), age: 8, value: 28.3, score: 77, due: days(11) },
  { id: 'IQ-2026-0339', tender: 'MOTR-2026-T-0096', title: L('Flour milling and transport', 'طحن ونقل الطحين'), ministry: 'motr', stage: ST.triage, owner: L('H. K.', 'ح. ك.'), age: 12, value: 33.6, score: 74, due: days(9) },
];
export const caseByTender = (tenderId: string) => REGISTER.find((c) => c.tender === tenderId);

/** How long a case spends at each step, for the pipeline strip. Synthetic. */
export const PIPELINE_DAYS = [2, 6, 14, 31];
export const MEDIAN_DAYS_TO_RESOLVE = 38;
