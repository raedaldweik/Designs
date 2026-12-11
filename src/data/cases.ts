import { L } from '../lib/i18n';
import type { Ruling } from '../lib/session';
import { HERO, HERO_ID } from './tenders';

/** Synthetic. The agent run, approvals and case register are scripted for the demonstration. */
export const STAGES = [L('Detect', 'رصد'), L('Triage', 'فرز'), L('Review', 'مراجعة'), L('Refer', 'رفع الملف'), L('Resolve', 'حسم')];
export const ACTIVE_STAGE = 2;

export const STAGE_COUNTS = [
  { stage: L('Awaiting triage', 'بانتظار الفرز'), n: 13 },
  { stage: L('In triage', 'قيد الفرز'), n: 41 },
  { stage: L('Under review', 'قيد المراجعة'), n: 58 },
  { stage: L('Referred', 'مرفوعة إلى النزاهة'), n: 31 },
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
  { id: 'reader', name: A.reader, role: L('Reads tender documents in Arabic, Kurdish and English', 'يقرأ وثائق المناقصات بالعربية والكردية والإنجليزية'), state: L('Idle', 'غير نشط'), tone: 'idle', tools: ['docai.parse', 'extract_clauses'], icon: 'scan' },
  { id: 'price', name: A.price, role: L('Compares unit prices with comparable contracts', 'يقارن أسعار الوحدات بالعقود المماثلة'), state: L('Idle', 'غير نشط'), tone: 'idle', tools: ['bq.comparables', 'price_model'], icon: 'scale' },
  { id: 'graph', name: A.graph, role: L('Resolves entities and traces links between bidders', 'يوحّد أسماء الجهات ويتتبّع الصلات بين المتنافسين'), state: L('Idle', 'غير نشط'), tone: 'idle', tools: ['entity.resolve', 'graph.paths'], icon: 'network' },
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
  { t: 'T+00:14', agent: A.graph, kind: 'graph', title: L('Bidders are connected', 'المتنافسون مرتبطون'), body: L('The winner and the second bidder share a director and an address. Four firms have rotated five awards since March 2025; this would be the sixth.', 'الفائز وصاحب العطاء الثاني يشتركان في المدير المفوّض والعنوان. أربع شركات تناوبت على خمس إحالات منذ آذار 2025، وهذه ستكون السادسة.'), tools: ['entity.resolve', 'graph.paths'], facts: [{ k: L('Firms', 'الشركات'), v: '4' }, { k: L('Awards', 'الإحالات'), v: '5' }, { k: L('Awarded', 'قيمة الإحالات'), v: L('IQD 237 bn', '237 مليار د.ع') }] },
  { t: 'T+00:19', agent: A.coord, kind: 'agent', title: L('Score raised to 94', 'ارتفعت الدرجة إلى 94'), body: L('Six indicators from four independent methods agree. Three actions prepared for an officer.', 'ستة مؤشرات من أربع طرائق مستقلة تتفق. أُعدّت ثلاثة إجراءات لعرضها على الموظف المختص.'), tools: ['score_tender'] },
  { t: 'T+00:21', agent: A.writer, kind: 'genai', title: L('Memo drafted, Arabic first', 'صيغت المذكرة بالعربية أولاً'), body: L('Two pages for the contracts department with 14 exhibits attached. Nothing has been sent.', 'صفحتان موجّهتان إلى قسم العقود مع 14 مرفقاً. لم يُرسل شيء بعد.'), tools: ['draft_memo', 'translate'], needs: true },
];

export type Follow = { label: string; when: string };
export type Approval = {
  id: string;
  title: string;
  by: string;
  summary: string;
  options?: {
    id: string; k: string; name: string; detail: string; fit: number; rec?: boolean;
    /** what approving this option sets in motion, shown before the officer confirms */
    effect: string;
    /** the note drafted for the record when this option is chosen; empty where the officer must give the reason */
    note: string;
    /** true where the option is taken in place of the proposed action, so the record carries the option's name */
    instead?: boolean;
    done: string; next: Follow[];
  }[];
  effect: string;
  cta: string;
  /** the note drafted for the record; the officer may rewrite it before approving */
  note: string;
  /** what the approval set in motion, as the record states it afterwards */
  done: string;
  /** what follows the approval, each with its date */
  next: Follow[];
  /** what withdrawing an approval of this action does, as the record states it */
  undone: string;
  /** the drafted letter, always in Arabic because that is the language it would be sent in */
  ar?: string;
  /** the same letter in English, for a reader who does not read Arabic */
  en?: string;
};
const D = { d14: L('14 Dec 2026', '14 كانون الأول 2026'), d16: L('16 Dec 2026', '16 كانون الأول 2026'), d23: L('23 Dec 2026', '23 كانون الأول 2026') };
export const APPROVALS: Approval[] = [
  {
    id: 'pause',
    title: L('Hold the signature', 'التريّث في التوقيع'),
    by: A.coord,
    summary: L('The contract is due for signature on 14 Dec. A hold keeps every option open while the review runs.', 'موعد توقيع العقد 14 كانون الأول. التريّث يُبقي كل الخيارات متاحة إلى أن تكتمل المراجعة.'),
    options: [
      {
        id: 'hold', k: L('A', 'أ'), name: L('Hold for 10 working days', 'التريّث 10 أيام عمل'), detail: L('Review completes before any commitment · no cost to the ministry', 'تكتمل المراجعة قبل أي التزام · بلا كلفة على الوزارة'), fit: 91, rec: true,
        effect: L('Notifies the contracts department and records the hold in the tender file', 'يُبلَّغ قسم العقود ويُثبَّت التريّث في ملف المناقصة'),
        note: L('Six indicators from four methods on an award of IQD 186.4 bn. The review cannot be completed before the planned signature.', 'ستة مؤشرات من أربع طرائق على إحالة بقيمة 186.4 مليار د.ع. لا يمكن إكمال المراجعة قبل موعد التوقيع.'),
        done: L('Signature held for 10 working days. Contracts department notified and the hold recorded in the tender file.', 'أُوقف التوقيع 10 أيام عمل. أُبلغ قسم العقود وثُبّت التريّث في ملف المناقصة.'),
        next: [{ label: L('Hold ends', 'ينتهي التريّث'), when: D.d23 }],
      },
      {
        id: 'cancel', k: L('B', 'ب'), name: L('Cancel and re-tender', 'الإلغاء وإعادة الإعلان'), detail: L('Removes the tailored clauses · adds about 60 days', 'تُحذف الفقرات المقيِّدة · يضيف نحو 60 يوماً'), fit: 63, instead: true,
        effect: L('Sends the recommendation to cancel and re-tender to the ministry and notifies the contracts department', 'تُرسل إلى الوزارة توصية بالإلغاء وإعادة الإعلان ويُبلَّغ قسم العقود'),
        note: L('Clauses 4.2.3 and 4.2.4 admit one model and one laboratory. A new tender without them reopens the competition.', 'الفقرتان 4.2.3 و4.2.4 لا تقبلان إلا طرازاً واحداً ومختبراً واحداً. إعادة الإعلان من دونهما تعيد فتح المنافسة.'),
        done: L('Cancellation and re-tender recommended to the ministry. Contracts department notified.', 'أُوصي للوزارة بالإلغاء وإعادة الإعلان. أُبلغ قسم العقود.'),
        next: [{ label: L('Ministry decision due', 'موعد قرار الوزارة'), when: D.d16 }],
      },
      {
        id: 'proceed', k: L('C', 'ج'), name: L('Proceed with monitoring', 'المضي مع المتابعة'), detail: L('Signature goes ahead · payment milestones watched', 'يمضي التوقيع · تُتابع مراحل الصرف'), fit: 34, instead: true,
        effect: L('Lets the signature go ahead on 14 Dec and places the payment milestones under monitoring', 'يمضي التوقيع في 14 كانون الأول وتوضع مراحل الصرف تحت المتابعة'),
        note: '',
        done: L('Signature proceeds. Payment milestones placed under monitoring.', 'يمضي التوقيع. وُضعت مراحل الصرف تحت المتابعة.'),
        next: [{ label: L('Signature planned', 'موعد التوقيع'), when: D.d14 }],
      },
    ],
    effect: L('Notifies the contracts department and records the decision in the tender file', 'يُبلَّغ قسم العقود ويُثبَّت القرار في ملف المناقصة'),
    cta: L('Approve hold', 'الموافقة على التريّث'),
    note: L('Six indicators from four methods on an award of IQD 186.4 bn. The review cannot be completed before the planned signature.', 'ستة مؤشرات من أربع طرائق على إحالة بقيمة 186.4 مليار د.ع. لا يمكن إكمال المراجعة قبل موعد التوقيع.'),
    done: L('Contracts department notified. Decision recorded in the tender file.', 'أُبلغ قسم العقود وثُبّت القرار في ملف المناقصة.'),
    next: [],
    undone: L('Contracts department notified that the decision is withdrawn. The signature date stands as planned until a new decision is taken.', 'أُبلغ قسم العقود بسحب القرار. يبقى موعد التوقيع كما هو إلى أن يُتخذ قرار جديد.'),
  },
  {
    id: 'clarify',
    title: L('Ask the tender committee to explain', 'استيضاح لجنة تحليل وتقييم العطاءات'),
    by: A.writer,
    summary: L('Three questions: why one model is required, why nine days were given, and how the bids were evaluated in one day.', 'ثلاثة أسئلة: لماذا اشتُرط طراز واحد، ولماذا مُنحت تسعة أيام، وكيف حُلّلت العطاءات في يوم واحد.'),
    ar: 'يُرجى بيان مبررات حصر المواصفة الفنية بطراز واحد، وتحديد مدة تقديم العطاءات بتسعة أيام، وإنجاز تحليل العطاءات في يوم واحد.',
    en: 'Please state the grounds for limiting the technical specification to one model, for setting the bid submission period at nine days, and for completing the bid evaluation in one day.',
    effect: L('Sends the letter through the ministry correspondence system', 'يُرسل الكتاب عبر نظام المراسلات في الوزارة'),
    cta: L('Approve letter', 'الموافقة على الكتاب'),
    note: L('The committee has not explained the single-model clause, the nine-day window or the one-day evaluation.', 'لم تبيّن اللجنة مبررات فقرة الطراز الواحد ولا مدة الأيام التسعة ولا التحليل في يوم واحد.'),
    done: L('Letter sent to the tender committee through the ministry correspondence system.', 'أُرسل الكتاب إلى لجنة تحليل وتقييم العطاءات عبر نظام المراسلات في الوزارة.'),
    next: [{ label: L('Reply due', 'موعد الجواب'), when: D.d16 }],
    undone: L('A letter already sent cannot be recalled. A notice of withdrawal was sent to the tender committee through the correspondence system.', 'الكتاب المُرسل لا يُستردّ. أُرسل إشعار بسحبه إلى لجنة تحليل وتقييم العطاءات عبر نظام المراسلات.'),
  },
  {
    id: 'refer',
    title: L('Refer the network findings', 'رفع نتائج تحليل الشبكة إلى هيئة النزاهة'),
    by: A.graph,
    summary: L('A package of 14 exhibits on four connected firms, five awards and this recommendation, for the Commission of Integrity to assess.', 'ملف من 14 مرفقاً عن أربع شركات مرتبطة وخمس إحالات وهذه التوصية، يُعرض على هيئة النزاهة الاتحادية للنظر فيه.'),
    effect: L('Creates a sealed referral with a full evidence trail and sends it to the head of oversight for signature', 'يُنشأ ملف مختوم مع سجل كامل بالأدلة ويُرفع إلى رئيس جهة الرقابة للتوقيع'),
    cta: L('Approve referral', 'الموافقة على الرفع إلى هيئة النزاهة'),
    note: L('Two bidders share a director and an address, and four firms have rotated five awards, with a sixth now recommended. These are matters for the Commission of Integrity to assess.', 'مقدّما عطاء يشتركان في المدير المفوّض والعنوان، وأربع شركات تناوبت على خمس إحالات والسادسة موصى بها الآن. هذه مسائل تنظر فيها هيئة النزاهة الاتحادية.'),
    done: L('Sealed referral with 14 exhibits sent to the head of oversight for signature. It goes to the Commission of Integrity once signed.', 'رُفع الملف المختوم مع 14 مرفقاً إلى رئيس جهة الرقابة للتوقيع، ويُرسل إلى هيئة النزاهة الاتحادية بعد توقيعه.'),
    next: [
      { label: L('Signature by the head of oversight', 'توقيع رئيس جهة الرقابة'), when: L('Awaited', 'بالانتظار') },
      { label: L('Sent to the Commission of Integrity', 'الإرسال إلى هيئة النزاهة الاتحادية'), when: L('After signature', 'بعد التوقيع') },
    ],
    undone: L('Referral recalled from the head of oversight before signature. Nothing was sent to the Commission of Integrity.', 'استُرجع الملف المختوم من رئيس جهة الرقابة قبل التوقيع. لم يُرسل شيء إلى هيئة النزاهة الاتحادية.'),
  },
];

/** What an approved decision recorded and set in motion: the option's own wording where one was chosen. */
export function outcomeOf(a: Approval, option?: string): { name?: string; k?: string; done: string; next: Follow[] } {
  const o = a.options?.find((x) => x.id === option);
  return o ? { name: o.name, k: o.k, done: o.done, next: o.next } : { done: a.done, next: a.next };
}
/**
 * The name a decision carries once it is taken. An option chosen in place of the proposed action is
 * recorded under its own name, so "Proceed with monitoring" never appears as an approved hold.
 */
export function decidedTitle(a: Approval, r?: { verdict: string; option?: string } | null): string {
  if (!r || r.verdict !== 'approved') return a.title;
  const o = a.options?.find((x) => x.id === r.option);
  if (!o) return a.title;
  return o.instead ? o.name : `${a.title} · ${o.name}`;
}
/** The run began when the award recommendation arrived, 38 minutes before the demonstration's clock starts. */
export const RUN_LEAD_MIN = 38;
/** Minutes into the run for a step marked T+00:MM. */
export const stepMinute = (t: string) => Number(t.slice(-2));

const ST = {
  await: L('Awaiting triage', 'بانتظار الفرز'),
  review: L('Under review', 'قيد المراجعة'),
  triage: L('In triage', 'قيد الفرز'),
  referred: L('Referred', 'رُفع إلى النزاهة'),
  /** approved by the officer and waiting for the head of oversight to sign */
  signing: L('Referral awaiting signature', 'الرفع إلى النزاهة بانتظار التوقيع'),
};
const days = (n: number) => (n === 1 ? L('1 day', 'يوم واحد') : n === 2 ? L('2 days', 'يومان') : L(`${n} days`, n <= 10 ? `${n} أيام` : `${n} يوماً`));
const OPEN = L('Open', 'مفتوح');
export const CASE_STAGE = ST;
export const REGISTER: { id: string; tender: string; title: string; ministry: string; stage: string; referred?: boolean; owner: string; age: number; value: number; score: number; due: string; urgent?: boolean }[] = [
  { id: 'IQ-2026-0417', tender: 'MOE-2026-T-0417', title: L('132 kV GIS substations, Basra North', 'محطات ثانوية غازية 132 ك.ف، شمال البصرة'), ministry: 'moe', stage: ST.review, owner: L('R. A.', 'ر. ع.'), age: 3, value: 186.4, score: 94, due: days(4), urgent: true },
  { id: 'IQ-2026-0409', tender: 'MOH-2026-T-1162', title: L('MRI and CT systems, teaching hospitals', 'أجهزة رنين ومفراس، المستشفيات التعليمية'), ministry: 'moh', stage: ST.triage, owner: L('S. M.', 'س. م.'), age: 6, value: 64.2, score: 88, due: days(1), urgent: true },
  { id: 'IQ-2026-0377', tender: 'MOCH-2025-C-0731', title: L('Mosul to Duhok highway, Section 3', 'طريق الموصل – دهوك، المقطع الثالث'), ministry: 'moch', stage: ST.review, owner: L('H. K.', 'ح. ك.'), age: 19, value: 97.5, score: 86, due: OPEN },
  { id: 'IQ-2026-0362', tender: 'MOT-2026-D-0214', title: L('Umm Qasr maintenance dredging', 'حفر وصيانة قناة أم قصر'), ministry: 'mot', stage: ST.referred, referred: true, owner: L('R. A.', 'ر. ع.'), age: 27, value: 41.0, score: 81, due: L('With the Commission', 'لدى هيئة النزاهة') },
  { id: 'IQ-2026-0358', tender: 'MOED-2026-P-2209', title: L('School furniture, 14 directorates', 'أثاث مدرسي، 14 مديرية'), ministry: 'moed', stage: ST.review, owner: L('Z. F.', 'ز. ف.'), age: 31, value: 12.8, score: 79, due: days(8) },
  { id: 'IQ-2026-0341', tender: 'MOWR-2026-T-0388', title: L('Pumping stations, Dhi Qar', 'محطات الضخ، ذي قار'), ministry: 'mowr', stage: ST.triage, owner: L('S. M.', 'س. م.'), age: 8, value: 28.3, score: 77, due: days(11) },
  { id: 'IQ-2026-0339', tender: 'MOTR-2026-T-0096', title: L('Flour milling and transport', 'طحن ونقل الطحين'), ministry: 'motr', stage: ST.triage, owner: L('H. K.', 'ح. ك.'), age: 12, value: 33.6, score: 74, due: days(9) },
];
export const caseByTender = (tenderId: string) => REGISTER.find((c) => c.tender === tenderId);

/**
 * What moved in the week of 6 December, against the week before. Synthetic. The Overview and the weekly
 * brief both read these, and add what the officer does during the session.
 */
export const WEEK_MOVES = { flagged: [37, 29], cases: [5, 4], awardsHeld: [2, 1], paymentsHeld: [3, 3], referred: [1, 0] } as const;

/** How long a case spends at each step, for the pipeline strip. Synthetic. */
export const PIPELINE_DAYS = [2, 6, 14, 31];
export const MEDIAN_DAYS_TO_RESOLVE = 38;

/**
 * Where the Basra award stands once the officer has ruled on the signature. Every screen that names the
 * tender's stage reads it from here, so none of them can disagree.
 */
export function heroStanding(rulings: Partial<Record<string, Ruling>>): { held: boolean; stage: string | null; at: number | null } {
  const r = rulings.pause;
  if (r?.verdict !== 'approved') return { held: false, stage: null, at: null };
  const stage = r.option === 'hold' ? L('Signature on hold', 'جرى التريّث في التوقيع') : r.option === 'cancel' ? L('Cancellation recommended', 'أُوصي بالإلغاء') : L('Award recommended · monitored', 'أُوصي بالإحالة · تحت المتابعة');
  return { held: r.option === 'hold', stage, at: r.at };
}
