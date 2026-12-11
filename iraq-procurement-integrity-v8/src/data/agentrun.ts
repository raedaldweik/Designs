/**
 * Synthetic. The scripted agent review of payment request PR-0418-06 on the Wasit sprinkler irrigation contract.
 *
 * A coordinator hands four checks to four agents. Each agent calls tools, the tools read sources, and the agent
 * returns a finding. The coordinator sets the findings side by side and drafts a briefing for a person to
 * approve. Nothing here is a live run: the times are seconds of a simulated run (00:00 to 00:47), and every
 * figure comes from story.ts (WASIT), foundation.ts (the certificate reading) or the project's scene track.
 * Confidence scores are illustrative.
 *
 * Interface strings are in the interface language (L). The briefing is shown in Arabic or English whichever
 * language the interface is in, so its text carries both (Bi).
 */
import { L, LANG } from '../lib/i18n';
import type { Query, Tab } from '../lib/route';
import { OFFICER } from '../lib/session';
import { DOC_FIELDS } from './foundation';
import { trackOf } from './projects';
import { projectById } from './spend';
import { WASIT } from './story';

/* ───────── figures, all read from the story ───────── */

const P = projectById(WASIT.project)!;
const TRACK = trackOf(P);
const NOV = TRACK.seen.length - 2;
const int = (n: number) => n.toLocaleString('en-US');
const trim = (v: number, d: number) => String(parseFloat(v.toFixed(d)));
const pct = (v: number) => `${Math.round(v * 100)}%`;
const field = (id: string) => DOC_FIELDS.find((f) => f.id === id)!;
const RECEIVED = field('received');
/** 10 Nov · 7 Dec, for labels that already say the year */
const short = (date: string) =>
  date
    .replace(/ 2026$/, '')
    .replace('تشرين الأول', 'ت1')
    .replace('تشرين الثاني', 'ت2')
    .replace('كانون الأول', 'ك1')
    .replace('كانون الثاني', 'ك2');
/** the contract number (WASIT reads it from the project, where it is optional) */
const CONTRACT = WASIT.contract ?? '';

export const FIG = {
  due: WASIT.request.amount, // IQD 900,000,000
  dueM: trim(WASIT.request.amount / 1e6, 0), // 900
  certBn: trim(WASIT.certificate.totalToDate / 1e9, 2), // 6.38
  paidBn: trim(WASIT.paid * WASIT.value, 2), // 6.58
  builtBn: trim(WASIT.seenBuilt * WASIT.value, 2), // 2.91
  gapBn: trim(WASIT.gap, 2), // 3.67
  gap1: trim(WASIT.gap, 1), // 3.7
  paid: pct(WASIT.paid),
  certified: pct(WASIT.certified),
  built: pct(WASIT.seenBuilt),
  builtNov: pct(TRACK.built[NOV]),
  seenNov: TRACK.seen[NOV], // 11
  seen: WASIT.unitsSeen, // 13
  units: WASIT.unitsInContract, // 40
  cert: WASIT.unitsCertified, // 33
  readConf: RECEIVED.conf, // 0.61
  read: RECEIVED.read, // وردنا 2/12
};

/* ───────── the run ───────── */

/** the run lasts 47 simulated seconds */
export const T_END = 47;
export type Span = readonly [number, number];
export type AgentId = 'doc' | 'img' | 'fin' | 'reg';
export const AGENT_IDS: AgentId[] = ['doc', 'img', 'fin', 'reg'];
export type SourceId = 'cert' | 'sceneNov' | 'sceneDec' | 'payments' | 'registry' | 'debar';
/** one line of a tool call's input or output: a parameter name and its value */
export type KV = { k: string; v: string };
export type Place = { tab: Tab; id?: string; sub?: string; q?: Query };

export type Tool = {
  id: string;
  agent: AgentId;
  /** the tool's name as the agent calls it */
  name: string;
  span: Span;
  reads: SourceId[];
  input: KV[];
  output: KV[];
  /** what the tool returned, short enough for its chip */
  result: string;
};

export type Agent = {
  id: AgentId;
  name: string;
  /** what the agent does, in a few words */
  role: string;
  /** the check the coordinator gave it */
  task: string;
  /** shown on the node before it starts */
  idle: string;
  span: Span;
  /** a pause while it waits for another agent's result */
  wait?: { span: Span; note: string; long: string };
  tools: Tool[];
  sources: SourceId[];
  /** the finding it returns */
  finding: string;
  /** the same, short enough for its node */
  short: string;
  /** illustrative; null where the finding is read from records, not estimated */
  conf: number | null;
  confNote: string;
};

export type Source = {
  id: SourceId;
  name: string;
  /** a label short enough for its card */
  short: string;
  kind: 'doc' | 'scene' | 'records';
  refs: KV[];
  link: { label: string; to: Place };
};

/** the request under review */
export const REQUEST = {
  span: [0, 2] as Span,
  id: WASIT.request.id,
  amount: L(`IQD ${FIG.dueM} m`, `${FIG.dueM} مليون د.ع`),
  project: WASIT.project,
  contract: CONTRACT,
  title: WASIT.title,
  contractor: WASIT.contractor,
  status: WASIT.request.status,
  ask: L(
    'Projects more than 60% paid and less than 40% seen built',
    'المشاريع التي صُرف منها أكثر من 60% ويظهر منجزاً منها أقل من 40%',
  ),
};

export const SOURCES: Record<SourceId, Source> = {
  cert: {
    id: 'cert',
    name: L('Certificate 6, scanned', 'شهادة الإنجاز 6، نسخة ممسوحة'),
    short: L('Certificate 6 · scan', 'الشهادة 6 · ممسوحة'),
    kind: 'doc',
    refs: [
      { k: L('Document', 'الوثيقة'), v: `${CONTRACT} · ${L('interim certificate 6', 'شهادة مرحلية 6')}` },
      { k: L('Dated', 'التاريخ'), v: WASIT.certificate.date },
      { k: L('Page', 'الصفحة'), v: L('1 of 1, scanned, Arabic', '1 من 1، ممسوحة، بالعربية') },
      { k: L('Period', 'المدة'), v: WASIT.certificate.period },
    ],
    link: { label: L('Open the reading', 'فتح القراءة'), to: { tab: 'data', id: 'reading' } },
  },
  sceneNov: {
    id: 'sceneNov',
    name: `${L('Scene of', 'صورة')} ${WASIT.scenePrevious}`,
    short: short(WASIT.scenePrevious),
    kind: 'scene',
    refs: [
      { k: L('Scene date', 'تاريخ الصورة'), v: WASIT.scenePrevious },
      { k: L('Resolution', 'الدقة'), v: WASIT.resolution },
      { k: L('Site', 'الموقع'), v: `${WASIT.project} · ${P.place}` },
      { k: L('Imagery', 'الصور'), v: L('Illustrative imagery', 'صورة توضيحية') },
    ],
    link: { label: L('Open the project', 'فتح المشروع'), to: { tab: 'projects', id: WASIT.project } },
  },
  sceneDec: {
    id: 'sceneDec',
    name: `${L('Scene of', 'صورة')} ${WASIT.sceneLatest}`,
    short: short(WASIT.sceneLatest),
    kind: 'scene',
    refs: [
      { k: L('Scene date', 'تاريخ الصورة'), v: WASIT.sceneLatest },
      { k: L('Resolution', 'الدقة'), v: WASIT.resolution },
      { k: L('Site', 'الموقع'), v: `${WASIT.project} · ${P.place}` },
      { k: L('Imagery', 'الصور'), v: L('Illustrative imagery', 'صورة توضيحية') },
    ],
    link: { label: L('Open the project', 'فتح المشروع'), to: { tab: 'projects', id: WASIT.project } },
  },
  payments: {
    id: 'payments',
    name: L('Payment requests and releases', 'معاملات الصرف والإطلاقات'),
    short: L('Payment requests', 'معاملات الصرف'),
    kind: 'records',
    refs: [
      { k: L('Contract', 'العقد'), v: CONTRACT },
      { k: L('Requests', 'المعاملات'), v: 'PR-0418-01 … PR-0418-06' },
      { k: L('Certificates', 'الشهادات'), v: L('1 to 6', 'من 1 إلى 6') },
      { k: L('Copied', 'آخر نسخ'), v: L('Daily, 06:00', 'يومياً، 06:00') },
    ],
    link: { label: L('Open the project', 'فتح المشروع'), to: { tab: 'projects', id: WASIT.project } },
  },
  registry: {
    id: 'registry',
    name: L('Company registry', 'سجل الشركات'),
    short: L('Registry', 'سجل الشركات'),
    kind: 'records',
    refs: [
      { k: L('Entry', 'القيد'), v: WASIT.contractor },
      { k: L('Holds', 'يتضمن'), v: L('Registration, owners, directors, address', 'التسجيل والمالكين والمدراء والعنوان') },
      { k: L('Copied', 'آخر نسخ'), v: L('Weekly', 'أسبوعياً') },
    ],
    link: { label: L('Open the sources', 'فتح المصادر'), to: { tab: 'data' } },
  },
  debar: {
    id: 'debar',
    name: L('Debarment and sanctions lists', 'قوائم الإقصاء والعقوبات'),
    short: L('Debarment', 'الإقصاء'),
    kind: 'records',
    refs: [
      { k: L('Lists', 'القوائم'), v: L('National and international', 'وطنية ودولية') },
      { k: L('Copied', 'آخر نسخ'), v: L('Daily', 'يومياً') },
    ],
    link: { label: L('Open the sources', 'فتح المصادر'), to: { tab: 'data' } },
  },
};
export const SOURCE_IDS = Object.keys(SOURCES) as SourceId[];

const tool = (t: Tool) => t;

export const AGENTS: Agent[] = [
  {
    id: 'doc',
    name: L('Document agent', 'وكيل الوثائق'),
    role: L('Reads scanned Arabic documents', 'يقرأ الوثائق العربية الممسوحة'),
    task: L(
      'Read certificate 6 and return the quantities, the amounts and anything a person should check.',
      'قراءة شهادة الإنجاز 6 وإرجاع الكميات والمبالغ وكل ما يستوجب تدقيق موظف.',
    ),
    idle: L('Certificate 6', 'شهادة الإنجاز 6'),
    span: [5.5, 20],
    tools: [
      tool({
        id: 'read_document',
        agent: 'doc',
        name: 'read_document',
        span: [5.5, 10],
        reads: ['cert'],
        input: [
          { k: 'document', v: L('Certificate 6, scanned', 'الشهادة 6، ممسوحة') },
          { k: 'pages', v: '1' },
          { k: 'language', v: L('Arabic', 'العربية') },
        ],
        output: [
          { k: 'pages_read', v: L('1 of 1', '1 من 1') },
          { k: 'table_lines', v: '4' },
          { k: 'handwriting', v: L('1 area', 'موضع واحد') },
        ],
        result: L('1 page', 'صفحة واحدة'),
      }),
      tool({
        id: 'extract_fields',
        agent: 'doc',
        name: 'extract_fields',
        span: [10, 16],
        reads: ['cert'],
        input: [{ k: 'fields', v: L('11, and the 4 table lines', '11 حقلاً وأسطر الجدول الأربعة') }],
        output: [
          { k: 'units_installed', v: L(`${FIG.cert} of ${FIG.units} pivot units`, `${FIG.cert} من ${FIG.units} منظومة محورية`) },
          { k: 'total_to_date', v: L(`IQD ${int(WASIT.certificate.totalToDate)}`, `${int(WASIT.certificate.totalToDate)} د.ع`) },
          { k: 'due', v: L(`IQD ${int(WASIT.certificate.due)}`, `${int(WASIT.certificate.due)} د.ع`) },
          { k: 'received', v: `«${FIG.read}» · ${pct(FIG.readConf)} · ${L('to a person', 'إلى موظف')}` },
        ],
        result: L('11 fields', '11 حقلاً'),
      }),
      tool({
        id: 'check_signatures',
        agent: 'doc',
        name: 'check_signatures',
        span: [16, 19],
        reads: ['cert'],
        input: [{ k: 'page', v: '1' }],
        output: [
          { k: 'signature', v: `${field('signature').read} · ${field('signature').norm}` },
          { k: 'stamp', v: `${field('stamp').read} · ${field('stamp').norm}` },
        ],
        result: L('2 present', 'موجودان'),
      }),
    ],
    sources: ['cert'],
    finding: L(
      `Certificate 6 (${WASIT.certificate.date}) lists ${FIG.cert} of ${FIG.units} pivot units as installed and IQD ${FIG.certBn} bn certified to date, with IQD ${FIG.dueM} m due. Signature and stamp are present. The handwritten received date «${FIG.read}» was read at ${pct(FIG.readConf)} and sent to a person to confirm.`,
      `تُدرج شهادة الإنجاز 6 (${WASIT.certificate.date}) ${FIG.cert} من ${FIG.units} منظومة محورية منصوبة، والمصدَّق لغاية تاريخه ${FIG.certBn} مليار د.ع، والمستحق بها ${FIG.dueM} مليون د.ع. التوقيع والختم موجودان. وقُرئ تاريخ الورود المكتوب بخط اليد «${FIG.read}» بثقة ${pct(FIG.readConf)} فأُحيل إلى موظف لتأكيده.`,
    ),
    short: L(`${FIG.cert} of ${FIG.units} units listed`, `${FIG.cert} من ${FIG.units} منظومة مدرجة`),
    conf: field('total').conf,
    confNote: L(
      `Printed fields. The handwritten date was read at ${pct(FIG.readConf)}.`,
      `للحقول المطبوعة. أمّا التاريخ المكتوب بخط اليد فقُرئ بثقة ${pct(FIG.readConf)}.`,
    ),
  },
  {
    id: 'img',
    name: L('Imagery agent', 'وكيل الصور'),
    role: L('Counts what can be seen from above', 'يعدّ ما يمكن رصده من الجو'),
    task: L(
      'Compare the two newest scenes of the site and say how much of the works can be seen.',
      'مقارنة أحدث صورتين للموقع وبيان ما يظهر من الأعمال.',
    ),
    idle: L('Scenes of the site', 'صور الموقع'),
    span: [6, 28],
    tools: [
      tool({
        id: 'fetch_scenes',
        agent: 'img',
        name: 'fetch_scenes',
        span: [6, 11],
        reads: ['sceneNov', 'sceneDec'],
        input: [
          { k: 'site', v: WASIT.project },
          { k: 'dates', v: `${WASIT.scenePrevious} · ${WASIT.sceneLatest}` },
          { k: 'resolution', v: WASIT.resolution },
        ],
        output: [
          { k: 'scenes', v: '2' },
          { k: 'cloud', v: '0% · 3%' },
        ],
        result: L('2 scenes', 'صورتان'),
      }),
      tool({
        id: 'count_pivots',
        agent: 'img',
        name: 'count_pivots',
        span: [11, 21],
        reads: ['sceneNov', 'sceneDec'],
        input: [
          { k: 'scenes', v: '2' },
          { k: 'units_in_contract', v: String(FIG.units) },
        ],
        output: [
          { k: short(WASIT.scenePrevious), v: L(`${FIG.seenNov} running`, `${FIG.seenNov} عاملة`) },
          { k: short(WASIT.sceneLatest), v: L(`${FIG.seen} running`, `${FIG.seen} عاملة`) },
        ],
        result: L(`${FIG.seen} running`, `${FIG.seen} عاملة`),
      }),
      tool({
        id: 'compare_scenes',
        agent: 'img',
        name: 'compare_scenes',
        span: [21, 27],
        reads: ['sceneNov', 'sceneDec'],
        input: [{ k: 'from', v: `${WASIT.scenePrevious} → ${WASIT.sceneLatest}` }],
        output: [
          { k: 'new_circles', v: String(FIG.seen - FIG.seenNov) },
          { k: 'seen_built', v: L(`${FIG.builtNov} → ${FIG.built}, by value`, `${FIG.builtNov} ← ${FIG.built}، بالقيمة`) },
        ],
        result: L(`${FIG.built} by value`, `${FIG.built} بالقيمة`),
      }),
    ],
    sources: ['sceneNov', 'sceneDec'],
    finding: L(
      `${FIG.seen} of ${FIG.units} pivot units are running in the scene of ${WASIT.sceneLatest}. The works that can be seen are ${FIG.built} of the contract, by value. An installed unit that is not running shows no circle, and buried pipes cannot be seen.`,
      `تظهر ${FIG.seen} من ${FIG.units} منظومة محورية عاملة في صورة ${WASIT.sceneLatest}، وما يظهر من الأعمال يعادل ${FIG.built} من العقد، بالقيمة. المنظومة المنصوبة غير العاملة لا تُظهر دائرة ري، والأنابيب المدفونة لا تُرى.`,
    ),
    short: L(`${FIG.seen} running · ${FIG.built} by value`, `${FIG.seen} عاملة · ${FIG.built} بالقيمة`),
    conf: 0.9,
    confNote: L('For the count of running units.', 'لعدد المنظومات العاملة.'),
  },
  {
    id: 'fin',
    name: L('Finance agent', 'وكيل المالية'),
    role: L('Reads payments and certificates', 'يقرأ الصرف وشهادات الإنجاز'),
    task: L(
      'Set what has been paid and certified against the contract, and the request waiting for release.',
      'بيان ما صُرف وما صُدِّق على العقد، والمعاملة التي بانتظار الإطلاق.',
    ),
    idle: L('Payments and certificates', 'الصرف والشهادات'),
    span: [6.5, 32],
    wait: { span: [13.5, 28.5], note: L('Waits for imagery', 'ينتظر نتيجة الصور'), long: L('Waiting for the imagery agent: the gap needs the share seen built.', 'بانتظار وكيل الصور: حساب الفجوة يحتاج نسبة المنجز المرئي.') },
    tools: [
      tool({
        id: 'query_payments',
        agent: 'fin',
        name: 'query_payments',
        span: [6.5, 10.5],
        reads: ['payments'],
        input: [{ k: 'contract', v: CONTRACT }],
        output: [
          { k: 'requests', v: '6' },
          { k: 'paid', v: L(`IQD ${FIG.paidBn} bn · ${FIG.paid} by value`, `${FIG.paidBn} مليار د.ع · ${FIG.paid} بالقيمة`) },
          { k: 'includes', v: L('advance not yet recovered', 'السلفة غير المستردة') },
          { k: WASIT.request.id, v: `${L(`IQD ${FIG.dueM} m`, `${FIG.dueM} مليون د.ع`)} · ${WASIT.request.status}` },
        ],
        result: `${FIG.paid} ${L('paid', 'مصروف')}`,
      }),
      tool({
        id: 'query_certificates',
        agent: 'fin',
        name: 'query_certificates',
        span: [10.5, 13.5],
        reads: ['payments'],
        input: [{ k: 'contract', v: CONTRACT }],
        output: [
          { k: 'certificates', v: L('1 to 6', 'من 1 إلى 6') },
          { k: 'certified', v: L(`IQD ${FIG.certBn} bn · ${FIG.certified} by value`, `${FIG.certBn} مليار د.ع · ${FIG.certified} بالقيمة`) },
        ],
        result: `${FIG.certified} ${L('certified', 'مصدَّق')}`,
      }),
      tool({
        id: 'compute_gap',
        agent: 'fin',
        name: 'compute_gap',
        span: [28.5, 31.5],
        reads: [],
        input: [
          { k: 'paid', v: L(`IQD ${FIG.paidBn} bn`, `${FIG.paidBn} مليار د.ع`) },
          { k: 'seen_built', v: L(`${FIG.built} by value, from the imagery agent`, `${FIG.built} بالقيمة، من وكيل الصور`) },
          { k: 'contract_value', v: L(`IQD ${WASIT.value} bn`, `${WASIT.value} مليار د.ع`) },
        ],
        output: [
          { k: 'seen_built', v: L(`IQD ${FIG.builtBn} bn`, `${FIG.builtBn} مليار د.ع`) },
          { k: 'paid_less_seen', v: L(`IQD ${FIG.gapBn} bn, about ${FIG.gap1}`, `${FIG.gapBn} مليار د.ع، نحو ${FIG.gap1}`) },
        ],
        result: L(`IQD ${FIG.gap1} bn`, `${FIG.gap1} مليار`),
      }),
    ],
    sources: ['payments'],
    finding: L(
      `${FIG.paid} of the contract has been paid, including the advance not yet recovered, and ${FIG.certified} certified, by value. Request ${WASIT.request.id} (IQD ${FIG.dueM} m) is waiting for release. Paid less what can be seen built: about IQD ${FIG.gap1} bn.`,
      `صُرف ${FIG.paid} من قيمة العقد، شاملاً السلفة غير المستردة، وصُدِّق ${FIG.certified}، بالقيمة. والمعاملة ${WASIT.request.id} (${FIG.dueM} مليون د.ع) بانتظار الإطلاق. والفرق بين المصروف والمنجز المرئي نحو ${FIG.gap1} مليار د.ع.`,
    ),
    short: L(`${FIG.paid} paid · gap IQD ${FIG.gap1} bn`, `${FIG.paid} مصروف · فجوة ${FIG.gap1} مليار`),
    conf: null,
    confNote: L('Read from the payment records; nothing is estimated.', 'مقروءة من سجلات الصرف، ولا تقدير فيها.'),
  },
  {
    id: 'reg',
    name: L('Registry agent', 'وكيل سجل الشركات'),
    role: L('Checks companies and their directors', 'يدقق الشركات ومدراءها'),
    task: L('Check the contractor in the company registry and the debarment lists.', 'تدقيق الشركة المتعاقدة في سجل الشركات وقوائم الإقصاء.'),
    idle: L('The contractor', 'الشركة المتعاقدة'),
    span: [7, 16],
    tools: [
      tool({
        id: 'match_company',
        agent: 'reg',
        name: 'match_company',
        span: [7, 12],
        reads: ['registry'],
        input: [{ k: 'name', v: 'شركة وادي الساقي للري' }],
        output: [
          { k: 'match', v: WASIT.contractor },
          { k: 'registered', v: L('yes', 'نعم') },
          { k: 'shared_directors', v: L('none found with the other bidders', 'لم يُعثر على مدراء مشتركين مع بقية مقدّمي العطاءات') },
        ],
        result: L('registered', 'مسجّلة'),
      }),
      tool({
        id: 'check_debarment',
        agent: 'reg',
        name: 'check_debarment',
        span: [12, 15.5],
        reads: ['debar'],
        input: [{ k: 'company', v: WASIT.contractor }],
        output: [
          { k: 'lists_checked', v: '2' },
          { k: 'listed', v: L('no', 'لا') },
        ],
        result: L('not listed', 'غير مدرجة'),
      }),
    ],
    sources: ['registry', 'debar'],
    finding: L(
      `${WASIT.contractor} is registered and is on no debarment list. No directors shared with the other bidders were found.`,
      `شركة ${WASIT.contractor} مسجّلة وغير مدرجة في أي من قوائم الإقصاء، ولم يُعثر على مدراء مشتركين مع بقية مقدّمي العطاءات.`,
    ),
    short: L('Registered · not debarred', 'مسجّلة · غير مقصاة'),
    conf: 0.97,
    confNote: L('For the name match against the registry.', 'لمطابقة الاسم مع سجل الشركات.'),
  },
];
export const agentById = (id: AgentId) => AGENTS.find((a) => a.id === id)!;
export const TOOLS: Tool[] = AGENTS.flatMap((a) => a.tools);
export const toolById = (id: string) => TOOLS.find((t) => t.id === id);

/** the coordinator: plans, delegates, waits, reconciles and drafts */
export const COORD = {
  name: L('Coordinator', 'المنسّق'),
  role: L('Plans the review and reconciles the findings', 'يخطط المراجعة ويطابق النتائج'),
  task: L(
    `Check payment request ${WASIT.request.id} (IQD ${FIG.dueM} m) on the Wasit sprinkler irrigation contract before release.`,
    `تدقيق معاملة الصرف ${WASIT.request.id} (${FIG.dueM} مليون د.ع) على عقد منظومات الري بالرش في واسط قبل إطلاقها.`,
  ),
  acts: [
    { span: [0, 2] as Span, label: L('Reading the request', 'قراءة المعاملة') },
    { span: [2, 5.5] as Span, label: L('Planning 4 checks', 'تخطيط 4 فحوص') },
    { span: [5.5, 33] as Span, label: L('Waiting for the agents', 'بانتظار الوكلاء') },
    { span: [33, 40] as Span, label: L('Reconciling the findings', 'مطابقة النتائج') },
    { span: [40, T_END] as Span, label: L('Drafting the briefing', 'صياغة الموجز') },
  ],
  done: L('Briefing ready for approval', 'الموجز جاهز للموافقة'),
  then: L(
    'Set the findings side by side, mark where they agree and where they differ, and draft a briefing. A person approves it before anything is sent.',
    'وضع النتائج جنباً إلى جنب، وبيان مواضع الاتفاق والاختلاف، وصياغة موجز. ولا يُرسل شيء قبل موافقة موظف.',
  ),
};
/** when the coordinator hands each agent its check */
export const DELEGATE: Span = [4, 6];
export const RECON: Span = [33, 40];
export const BRIEF: Span = [40, T_END];
/** the imagery result handed to the finance agent */
export const HANDOFF: Span = [28, 28.5];

/* ───────── reconciliation ───────── */

export type Mark = 'gap' | 'agree' | 'person' | 'clear';
export type Side = { by: AgentId; text: string; long: string };
export type Claim = {
  id: string;
  label: string;
  /** the label on the canvas, where the row is narrow */
  short?: string;
  a: Side;
  b?: Side;
  mark: Mark;
  /** what the mark means here */
  result: string;
  note: string;
  /** when both sides are in */
  ready: number;
  /** when the coordinator marks it */
  at: number;
  /** the four claims the canvas shows; the inspector shows all six */
  canvas: boolean;
};

export const CLAIMS: Claim[] = [
  {
    id: 'units',
    label: L(`Pivot units, of ${FIG.units}`, `المنظومات المحورية، من ${FIG.units}`),
    a: { by: 'doc', text: L(`${FIG.cert} installed`, `${FIG.cert} منصوبة`), long: L(`Certificate 6: ${FIG.cert} of ${FIG.units} installed`, `الشهادة 6: ${FIG.cert} من ${FIG.units} منصوبة`) },
    b: { by: 'img', text: L(`${FIG.seen} running`, `${FIG.seen} عاملة`), long: L(`Imagery of ${short(WASIT.sceneLatest)}: ${FIG.seen} of ${FIG.units} running`, `صورة ${short(WASIT.sceneLatest)}: ${FIG.seen} من ${FIG.units} عاملة`) },
    mark: 'gap',
    result: L(`${FIG.cert - FIG.seen} units listed and not seen running`, `${FIG.cert - FIG.seen} منظومة مدرجة لا تظهر عاملة`),
    note: L('An installed unit that is not running shows no irrigated circle.', 'المنظومة المنصوبة غير العاملة لا تُظهر دائرة ري.'),
    ready: 28,
    at: 34.5,
    canvas: true,
  },
  {
    id: 'value',
    label: L('Share of the contract, by value', 'نسبة العقد، بالقيمة'),
    short: L('Share, by value', 'النسبة، بالقيمة'),
    a: { by: 'fin', text: L(`${FIG.paid} paid`, `${FIG.paid} مصروف`), long: L(`Payments: ${FIG.paid} paid, ${FIG.certified} certified`, `الصرف: ${FIG.paid} مصروف، ${FIG.certified} مصدَّق`) },
    b: { by: 'img', text: L(`${FIG.built} seen built`, `${FIG.built} منجز مرئي`), long: L(`Imagery: ${FIG.built} seen built`, `الصور: ${FIG.built} منجز مرئي`) },
    mark: 'gap',
    result: L(`About IQD ${FIG.gap1} bn to verify`, `نحو ${FIG.gap1} مليار د.ع للتحقق`),
    note: L('Buried pipework cannot be seen from above, so part of the gap may be built.', 'الأنابيب المدفونة لا تُرى من الجو، فقد يكون جزء من الفجوة منجزاً.'),
    ready: 32,
    at: 36,
    canvas: true,
  },
  {
    id: 'paidcert',
    label: L('Paid and certified', 'المصروف والمصدَّق'),
    a: { by: 'fin', text: L(`${FIG.paid} paid`, `${FIG.paid} مصروف`), long: L(`Payments: ${FIG.paid} paid`, `الصرف: ${FIG.paid} مصروف`) },
    b: { by: 'fin', text: L(`${FIG.certified} certified`, `${FIG.certified} مصدَّق`), long: L(`Certificates 1 to 6: ${FIG.certified} certified`, `الشهادات 1 إلى 6: ${FIG.certified} مصدَّق`) },
    mark: 'agree',
    result: L('Consistent', 'متّسق'),
    note: L('Paid includes the advance not yet recovered.', 'يشمل المصروف السلفة غير المستردة.'),
    ready: 13.5,
    at: 37,
    canvas: false,
  },
  {
    id: 'checks',
    label: L('Certificate checks', 'تدقيق الشهادة'),
    a: { by: 'doc', text: L('Signed and stamped', 'موقّعة ومختومة'), long: L('Signature and stamp present', 'التوقيع والختم موجودان') },
    b: { by: 'reg', text: L('Contractor found', 'المتعاقد موجود'), long: L('Contract and contractor found in the registers', 'العقد والمتعاقد موجودان في السجلات') },
    mark: 'agree',
    result: L('Consistent', 'متّسق'),
    note: L('The contract number and the contractor on the certificate match the registers.', 'رقم العقد والمتعاقد في الشهادة مطابقان للسجلات.'),
    ready: 20,
    at: 37.5,
    canvas: false,
  },
  {
    id: 'date',
    label: L('Received date', 'تاريخ الورود'),
    a: { by: 'doc', text: L(`Handwritten, read at ${pct(FIG.readConf)}`, `بخط اليد، قُرئ بثقة ${pct(FIG.readConf)}`), long: L(`Handwritten «${FIG.read}», read at ${pct(FIG.readConf)}`, `بخط اليد «${FIG.read}»، قُرئ بثقة ${pct(FIG.readConf)}`) },
    mark: 'person',
    result: L('Sent to a person', 'أُحيل إلى موظف'),
    note: L('2 Dec or 7 Dec. A person confirms it from the page.', '2 أو 7 كانون الأول، ويؤكده موظف من الصفحة.'),
    ready: 20,
    at: 38.5,
    canvas: true,
  },
  {
    id: 'reg',
    label: L('Contractor', 'المتعاقد'),
    a: { by: 'reg', text: L('Registered, not debarred', 'مسجّلة وغير مقصاة'), long: L('Registered and on no debarment list', 'مسجّلة وغير مدرجة في قوائم الإقصاء') },
    b: { by: 'reg', text: L('No shared directors', 'لا مدراء مشتركين'), long: L('No directors shared with the other bidders found', 'لم يُعثر على مدراء مشتركين مع بقية مقدّمي العطاءات') },
    mark: 'clear',
    result: L('Nothing adverse found', 'لم يُعثر على ما يستوجب الملاحظة'),
    note: L('The registry check finds nothing for review.', 'لم يُظهر تدقيق السجل ما يستوجب المراجعة.'),
    ready: 16,
    at: 39,
    canvas: true,
  },
];

/** the moments a step forward or back lands on */
export const STEPS: { t: number; label: string }[] = [
  { t: 0, label: L('Request received', 'استلام المعاملة') },
  { t: 2, label: L('Coordinator plans 4 checks', 'المنسّق يخطط 4 فحوص') },
  { t: 5.5, label: L('4 agents at work', '4 وكلاء يعملون') },
  { t: 16, label: L('Registry agent returns', 'وكيل سجل الشركات يعيد نتيجته') },
  { t: 20, label: L('Document agent returns', 'وكيل الوثائق يعيد نتيجته') },
  { t: 28, label: L('Imagery agent returns', 'وكيل الصور يعيد نتيجته') },
  { t: 32, label: L('Finance agent returns', 'وكيل المالية يعيد نتيجته') },
  { t: 33, label: L('Coordinator reconciles', 'المنسّق يطابق النتائج') },
  { t: 40, label: L('Coordinator drafts the briefing', 'المنسّق يصوغ الموجز') },
  { t: T_END, label: L('Briefing ready for approval', 'الموجز جاهز للموافقة') },
];

/* ───────── the briefing, in both languages ───────── */

export type MemoLang = 'ar' | 'en';
export type Bi = Record<MemoLang, string>;
/** a story string comes in the interface language; its other language is written here to match it */
const story = (ui: string, en: string, ar: string): Bi => (LANG === 'ar' ? { en, ar: ui } : { en: ui, ar });

const NEXT: Bi[] = [
  story(WASIT.next[0], 'Visit the site before request PR-0418-06 is released', 'زيارة الموقع قبل إطلاق المعاملة PR-0418-06'),
  story(WASIT.next[1], 'Order a 50 cm scene to count units installed but not yet running', 'طلب صورة بدقة 50 سم لعدّ المنظومات المنصوبة غير العاملة'),
  story(WASIT.next[2], 'Ask the resident engineer for the commissioning record of the 33 units', 'طلب سجل تشغيل المنظومات الـ33 من المهندس المقيم'),
];
const CAVEAT = story(
  WASIT.caveat,
  'A pivot that is installed but not yet running shows no irrigated circle, and buried pipework cannot be seen from above. The gap is a question for a site visit, not a finding.',
  'المنظومة المنصوبة غير العاملة لا تُظهر دائرة ري، والأنابيب المدفونة لا تُرى من الجو. لذا فالفجوة سؤال تجيب عنه زيارة الموقع، وليست استنتاجاً.',
);
const WHO = story(`${OFFICER.name}, ${OFFICER.role}`, 'R. A., Senior analyst', 'ر. ع.، محلل أول');
const CERT_DATE = story(WASIT.certificate.date, '1 Dec 2026', '1 كانون الأول 2026');
const SCENE_DATE = story(WASIT.sceneLatest, '7 Dec 2026', '7 كانون الأول 2026');
const CONTRACTOR = story(WASIT.contractor, 'Wadi Al-Saqi Irrigation', 'وادي الساقي للري');
const id = WASIT.request.id;

export type MemoLine = { at: number; text: Bi };
export const MEMO = {
  head: {
    at: 40.4,
    to: { en: 'The Director General', ar: 'السيد المدير العام المحترم' } as Bi,
    from: WHO,
    date: { en: '9 Dec 2026', ar: '9 كانون الأول 2026' } as Bi,
    subject: {
      en: `Payment request ${id}, Wasit sprinkler irrigation project`,
      ar: `المعاملة ${id} – مشروع منظومات الري بالرش في محافظة واسط`,
    } as Bi,
  },
  greeting: { at: 41, text: { en: '', ar: 'تحية طيبة...' } } as MemoLine,
  intro: {
    at: 41.3,
    text: {
      en: `Payment request ${id} for IQD ${FIG.dueM} m, raised on interim certificate 6 of ${CERT_DATE.en}, is waiting for release. We checked it against the imagery, the payment records and the company registry:`,
      ar: `وردت المعاملة ${id} بمبلغ (${FIG.dueM}) مليون دينار، المستندة إلى شهادة الإنجاز المرحلية رقم (6) المؤرخة في ${CERT_DATE.ar}، وهي بانتظار الإطلاق. وبعد تدقيقها مقابل الصور الفضائية وسجلات الصرف وسجل الشركات، نبيّن ما يأتي:`,
    },
  } as MemoLine,
  facts: [
    {
      at: 42,
      text: {
        en: `The certificate lists ${FIG.cert} of ${FIG.units} pivot units as installed. Imagery of ${SCENE_DATE.en} shows ${FIG.seen} running.`,
        ar: `تذكر الشهادة نصب (${FIG.cert}) منظومة ري محوري من أصل (${FIG.units})، في حين تُظهر صورة ${SCENE_DATE.ar} تشغيل (${FIG.seen}) منظومة.`,
      },
    },
    {
      at: 42.8,
      text: {
        en: `${FIG.paid} of the contract value has been paid, including the advance not yet recovered, and ${FIG.certified} certified. ${FIG.built} of the works can be seen built, by value: about IQD ${FIG.gap1} bn less than paid.`,
        ar: `بلغ المصروف ${FIG.paid} من قيمة العقد (شاملاً السلفة غير المستردة) والمصدَّق ${FIG.certified}، في حين يظهر في الصور ${FIG.built} من الأعمال، بالقيمة، أي بفارق يقارب ${FIG.gap1} مليار دينار عن المصروف.`,
      },
    },
    {
      at: 43.5,
      text: {
        en: `The contractor, ${CONTRACTOR.en}, is registered and on no debarment list. No directors shared with the other bidders were found.`,
        ar: `الشركة المتعاقدة (${CONTRACTOR.ar}) مسجّلة وغير مدرجة في قوائم الإقصاء، ولم يُعثر على مدراء مشتركين مع بقية مقدّمي العطاءات.`,
      },
    },
    {
      at: 44.1,
      text: {
        en: 'The handwritten received date could not be read with confidence and has gone to a person to confirm.',
        ar: 'لم يُقرأ تاريخ الورود المدوّن بخط اليد بثقة كافية، وأُحيل إلى موظف لتأكيده.',
      },
    },
  ] as MemoLine[],
  caveat: { at: 44.8, text: CAVEAT } as MemoLine,
  rec: {
    at: 45.5,
    text: {
      en: `We recommend holding request ${id} until a site visit, and:`,
      ar: `نوصي بتأجيل إطلاق المعاملة ${id} لحين إجراء زيارة ميدانية، واتخاذ ما يأتي:`,
    },
  } as MemoLine,
  next: NEXT.map((text, i) => ({ at: 46 + i * 0.25, text })) as MemoLine[],
  close: {
    at: 46.8,
    text: { en: 'For your review and direction.', ar: 'للتفضل بالاطلاع والإيعاز بما ترونه مناسباً... مع التقدير.' },
  } as MemoLine,
  labels: {
    to: { en: 'To', ar: 'إلى' } as Bi,
    from: { en: 'From', ar: 'من' } as Bi,
    date: { en: 'Date', ar: 'التاريخ' } as Bi,
    subject: { en: 'Subject', ar: 'الموضوع' } as Bi,
    gap: { en: 'To verify, not a finding', ar: 'فجوة تستوجب التحقق، وليست استنتاجاً' } as Bi,
    rec: { en: 'Recommendation', ar: 'التوصية' } as Bi,
    draft: { en: 'Draft prepared by the coordinator agent from the findings of 4 agents', ar: 'مسودة أعدّها المنسّق من نتائج 4 وكلاء' } as Bi,
  },
};
