/**
 * Synthetic. The scripted agent run that prepares procurement assessment PA-1162-01 on tender MOH-2026-T-1162.
 *
 * A coordinator built with the Agent Development Kit reads the tender record, plans, and calls four specialist
 * agents in parallel: a document agent (Gemini with Document AI), a price agent (BigQuery), a registry agent
 * (entity resolution) and a graph agent (BigQuery Graph). Two of them wait for another's result: the price agent
 * for the bid lines the document agent extracts, the graph agent for the company the registry agent resolves. The
 * coordinator hands their findings to a briefing writer (Gemini), which drafts the assessment with 14 citations
 * from 6 sources. A person decides.
 *
 * Nothing here is a live run. The times are seconds of a simulated run (00:00 to 01:18), laid out the way an ADK
 * trace is: the coordinator, then each agent, then its tool calls. Every figure is read from imaging.ts.
 * Interface strings are in the interface language (L); code (tool names, arguments, SQL) stays as written.
 */
import { L } from '../lib/i18n';
import type { Query, Tab } from '../lib/route';
import { ASSESSMENT, CLARIFICATION, GCP, LINES, MATCH_CONFIDENCE, MODELS, PRICE_BASIS, PRICE_SQL, RING, SPELLINGS, T1162 } from './imaging';

/* ───────── figures, all read from imaging.ts ───────── */

const bn = (v: number) => L(`IQD ${v.toFixed(1)} bn`, `${v.toFixed(1)} مليار د.ع`);
const unit = (v: number) => L(`${v.toFixed(2)} bn`, `${v.toFixed(2)} مليار`);
const line = (id: string) => LINES.find((x) => x.id === id)!;
const MRI = line('mri');
const CT = line('ct');
const SIGN = RING.signatory;
const [T0871, T0644] = RING.earlier;
/** registry no. of the bidder, as the registry spells it */
const REG_NO = '2015-B-04417';

/* ───────── types ───────── */

/** the run lasts 78 simulated seconds */
export const T_END = 78;
export type Span = readonly [number, number];
export type AgentId = 'coord' | 'doc' | 'price' | 'reg' | 'graph' | 'writer';
export const SPECIALISTS: AgentId[] = ['doc', 'price', 'reg', 'graph'];
/** agent: an agent run · tool: a function the agent calls · llm: a model call · wait: waiting for another agent's result */
export type Kind = 'agent' | 'tool' | 'llm' | 'wait';
export type SourceId = 'docs' | 'sheets' | 'contracts' | 'tender' | 'registry' | 'graph';
/** one line of a span's input or output; code values are shown as written, in both languages */
export type KV = { k: string; v: string; code?: boolean };
export type Place = { tab: Tab; id?: string; sub?: string; q?: Query };

export type TraceSpan = {
  id: string;
  parent: string | null;
  kind: Kind;
  agent: AgentId;
  /** the function, agent or model as the trace names it */
  name: string;
  /** the arguments, short, as code */
  args?: string;
  /** the product that does the work in this span */
  product?: string;
  span: Span;
  /** what came back, short enough for its row */
  result: string;
  /** what the canvas says while it runs */
  doing?: string;
  input: KV[];
  output: KV[];
  /** a query sent with the call, shown in full in the detail */
  sql?: string;
  /** rows that came back, where a table reads better than a list */
  table?: { cols: string[]; rows: string[][]; note?: string };
  /** the assessment's citations this span supplies */
  cites: number[];
};

export type Agent = {
  id: AgentId;
  /** the name the trace uses */
  code: string;
  name: string;
  /** what it does, in a few words; shown before it starts */
  role: string;
  /** the products that do its work */
  products: string[];
  span: Span;
  /** a pause while it waits for another agent's result */
  wait?: { span: Span; from: AgentId; what: string };
  /** what it returned, short enough for its card */
  short: string;
};

export type Source = { id: SourceId; name: string; where: string; product: string; note: string; link: { label: string; to: Place } };
export type Cite = { n: number; source: SourceId; at: string; span: string };

/* ───────── the agents ───────── */

export const AGENTS: Record<AgentId, Agent> = {
  coord: {
    id: 'coord',
    code: 'coordinator',
    name: L('Coordinator', 'المنسّق'),
    role: L('Plans the checks and hands on the findings', 'يخطط الفحوص ويسلّم النتائج'),
    products: ['Gemini'],
    span: [0, T_END - 0.2],
    short: L('Assessment ready for a person to decide', 'التقييم جاهز لقرار موظف'),
  },
  doc: {
    id: 'doc',
    code: 'document_agent',
    name: L('Document agent', 'وكيل الوثائق'),
    role: L('Reads clause 2.4, the minutes, the bid and the authorisation', 'يقرأ الفقرة 2.4 والمحضر والعطاء والتخويل'),
    products: ['Gemini', 'Document AI'],
    span: [4.6, 33.8],
    short: L('Only Model A meets clause 2.4', 'الطراز A وحده يستوفي الفقرة 2.4'),
  },
  price: {
    id: 'price',
    code: 'price_agent',
    name: L('Price agent', 'وكيل الأسعار'),
    role: L('Prices the bid lines against comparable contracts', 'يقارن بنود العطاء بالعقود المماثلة'),
    products: ['BigQuery'],
    span: [4.7, 26],
    wait: { span: [4.8, 18.8], from: 'doc', what: L('Waiting for the bid lines', 'بانتظار بنود العطاء') },
    short: L(`${T1162.abovePct}% above · ${bn(T1162.above)}`, `أعلى بـ${T1162.abovePct}% · ${bn(T1162.above)}`),
  },
  reg: {
    id: 'reg',
    code: 'registry_agent',
    name: L('Registry agent', 'وكيل سجل الشركات'),
    role: L(`Matches the bidder across ${SPELLINGS.length} spellings`, `يطابق اسم مقدّم العطاء في ${SPELLINGS.length} صيغ`),
    products: ['BigQuery'],
    span: [4.8, 15.6],
    short: L(`One company · signatory ${SIGN}`, `شركة واحدة · المخوّل ${SIGN}`),
  },
  graph: {
    id: 'graph',
    code: 'graph_agent',
    name: L('Graph agent', 'وكيل العلاقات'),
    role: L('Finds firms that share a signatory or a phone', 'يبحث عن شركات تشترك في المخوّل أو الهاتف'),
    products: ['BigQuery Graph'],
    span: [4.9, 30.6],
    wait: { span: [5, 15.8], from: 'reg', what: L('Waiting for the matched company', 'بانتظار الشركة المطابَقة') },
    short: L('2 linked firms · 2 earlier tenders', 'شركتان مرتبطتان · مناقصتان سابقتان'),
  },
  writer: {
    id: 'writer',
    code: 'briefing_writer',
    name: L('Briefing writer', 'وكيل الصياغة'),
    role: L('Drafts the Arabic assessment with citations', 'يصوغ التقييم بالعربية مع الإحالات'),
    products: ['Gemini'],
    span: [38.4, 74.4],
    short: L(`5 findings · ${ASSESSMENT.citations} citations`, `5 نتائج · ${ASSESSMENT.citations} إحالة`),
  },
};
export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

/* ───────── the sources the assessment cites ───────── */

export const SOURCES: Record<SourceId, Source> = {
  docs: {
    id: 'docs',
    name: L('Tender documents, T-1162', 'وثائق المناقصة T-1162'),
    where: `gs://${GCP.project}-tenders/${T1162.id}/`,
    product: 'Document AI',
    note: L('Specification, clarification minutes, bid and authorisation, scanned', 'دفتر المواصفات ومحضر الاستيضاحات والعطاء والتخويل، ممسوحة ضوئياً'),
    link: { label: L('Open the tender file', 'فتح ملف المناقصة'), to: { tab: 'tender', id: T1162.id, sub: 'doc' } },
  },
  sheets: {
    id: 'sheets',
    name: L('Datasheets, Models A to D', 'النشرات الفنية للطرز من A إلى D'),
    where: `gs://${GCP.project}-reference/datasheets/`,
    product: 'Document AI',
    note: L('Public PDFs, 16 pages', 'ملفات PDF عامة، 16 صفحة'),
    link: { label: L('Compare the datasheets', 'مقارنة النشرات الفنية'), to: { tab: 'documents', id: 'compare' } },
  },
  contracts: {
    id: 'contracts',
    name: L('Comparable contracts', 'العقود المماثلة'),
    where: `${GCP.project}.${GCP.datasets.procurement}.contract_lines`,
    product: 'BigQuery',
    note: L('9 supply contracts, 2024 to 2026, prices adjusted to Dec 2026', '9 عقود توريد من 2024 إلى 2026، بأسعار معدّلة إلى كانون الأول 2026'),
    link: { label: L('Open the bids', 'فتح العطاءات'), to: { tab: 'tender', id: T1162.id, sub: 'bids' } },
  },
  tender: {
    id: 'tender',
    name: L('Tender record', 'سجل المناقصة'),
    where: `${GCP.project}.${GCP.datasets.procurement}.tenders`,
    product: 'BigQuery',
    note: L('Bids, estimate and dates of MOH-2026-T-1162', 'العطاءات والكلفة التخمينية والتواريخ للمناقصة MOH-2026-T-1162'),
    link: { label: L('Open the tender file', 'فتح ملف المناقصة'), to: { tab: 'tender', id: T1162.id } },
  },
  registry: {
    id: 'registry',
    name: L('Company registry', 'سجل الشركات'),
    where: `${GCP.project}.${GCP.datasets.registry}.companies`,
    product: 'BigQuery',
    note: L('Registry, tax and customs names, matched', 'أسماء السجل والضرائب والكمارك، مطابَقة'),
    link: { label: L('Open the register', 'فتح السجل'), to: { tab: 'networks', id: 'register', q: { s: 'lam' } } },
  },
  graph: {
    id: 'graph',
    name: L('Supplier graph', 'شبكة المجهّزين'),
    where: `${GCP.project}.${GCP.datasets.graph}`,
    product: 'BigQuery Graph',
    note: L('Firms, people, phones, addresses and bids', 'الشركات والأشخاص والهواتف والعناوين والعطاءات'),
    link: { label: L('Open the graph', 'فتح الشبكة'), to: { tab: 'networks' } },
  },
};
export const SOURCE_IDS = Object.keys(SOURCES) as SourceId[];

/* ───────── the queries ───────── */

export { PRICE_SQL };
/** the five lines together: the bid against the median of the comparable contracts */
export const TOTALS_SQL = `-- All five lines of T-1162, as bid and at the median of comparable contracts
WITH items AS (
  SELECT item_code, quantity, unit_price_iqd
  FROM \`${GCP.project}.procurement.bid_lines\`
  WHERE tender_id = '${T1162.id}'
),
comparable AS (
  SELECT item_code,
         APPROX_QUANTILES(unit_price_iqd_adj, 2)[OFFSET(1)] AS median_price,
         ARRAY_AGG(DISTINCT contract_id)                     AS contract_ids
  FROM \`${GCP.project}.procurement.contract_lines\`
  WHERE item_code IN (SELECT item_code FROM items)
    AND award_date >= '2024-01-01'
    AND tender_id != '${T1162.id}'
  GROUP BY item_code
)
SELECT ROUND(SUM(i.quantity * i.unit_price_iqd) / 1e9, 1)  AS bid_bn,
       ROUND(SUM(i.quantity * c.median_price) / 1e9, 1)    AS median_bn,
       ROUND(100 * (SUM(i.quantity * i.unit_price_iqd)
                  / SUM(i.quantity * c.median_price) - 1))  AS pct_above,
       (SELECT COUNT(DISTINCT id)
        FROM comparable, UNNEST(contract_ids) AS id)        AS contracts
FROM items AS i
JOIN comparable AS c USING (item_code);`;

/** the graph query for firms linked to the bidder through a signatory, and the phone they share */
const SHARED_GQL = `-- Firms linked to the bidder through a signatory, and what else they share
GRAPH \`${GCP.project}.${GCP.datasets.graph}.suppliers\`
MATCH (b:Company {registry_no: '${REG_NO}'})<-[:SIGNS_FOR]-(p:Person)-[:SIGNS_FOR]->(f:Company)
OPTIONAL MATCH (f)-[:HAS_PHONE]->(ph:Phone)<-[:HAS_PHONE]-(g:Company)
RETURN f.name AS firm, p.initials AS signatory, ph.display AS phone, g.name AS phone_shared_with;`;

/** the graph query for the earlier tenders the linked firms bid on */
const EARLIER_GQL = `-- Earlier imaging tenders where the linked firms bid
GRAPH \`${GCP.project}.${GCP.datasets.graph}.suppliers\`
MATCH (f:Company)-[bid:BID_ON]->(t:Tender {category: 'imaging'})
WHERE f.name IN ('Lamassu', 'Nimrud', 'Ashur')
RETURN t.short_id AS tender, f.name AS firm, bid.result AS result
ORDER BY tender;`;

/* ───────── the trace ───────── */

const sp = (x: TraceSpan) => x;
const words = (v: string[]) => v.join(L(', ', '، '));

export const SPANS: TraceSpan[] = [
  sp({
    id: 'coord',
    parent: null,
    kind: 'agent',
    agent: 'coord',
    name: 'coordinator',
    product: 'Gemini',
    span: AGENTS.coord.span,
    result: L('Assessment PA-1162-01 ready for a person to decide', 'التقييم PA-1162-01 جاهز لقرار موظف'),
    input: [
      { k: 'request', v: L(`Assess ${T1162.id} before signature on 15 Dec`, `تقييم المناقصة ${T1162.id} قبل التوقيع في 15 كانون الأول`) },
      { k: 'user', v: L('R. A., Senior analyst', 'ر. ع.، محلل أول') },
      { k: 'tools', v: 'get_tender, document_agent, price_agent, registry_agent, graph_agent, briefing_writer', code: true },
    ],
    output: [
      { k: 'artifact', v: `${ASSESSMENT.id}.json`, code: true },
      { k: 'status', v: L('For a person to decide', 'بانتظار قرار موظف') },
    ],
    cites: [],
  }),
  sp({
    id: 'c1',
    parent: 'coord',
    kind: 'tool',
    agent: 'coord',
    name: 'get_tender',
    args: `tender_id="${T1162.id}"`,
    product: 'BigQuery',
    span: [0.4, 2],
    result: L(`${T1162.bids} bid of ${T1162.registered} registered · ${bn(T1162.bid)} recommended · signature 15 Dec`, `عطاء واحد و${T1162.registered} مسجّلين · ${bn(T1162.bid)} موصى بها · التوقيع 15 ك1`),
    doing: L('Reading the tender record', 'يقرأ سجل المناقصة'),
    input: [
      { k: 'tender_id', v: T1162.id, code: true },
      { k: 'table', v: SOURCES.tender.where, code: true },
    ],
    output: [
      { k: 'bids_received', v: String(T1162.bids) },
      { k: 'suppliers_registered', v: String(T1162.registered) },
      { k: 'estimate', v: bn(T1162.estimate) },
      { k: 'recommended', v: `${bn(T1162.bid)} · ${T1162.bidderName}` },
      { k: 'recommended_on', v: T1162.dates.recommended },
      { k: 'objection_closes', v: T1162.dates.objectionCloses },
      { k: 'signature_planned', v: T1162.dates.signature },
    ],
    cites: [4, 5, 14],
  }),
  sp({
    id: 'c2',
    parent: 'coord',
    kind: 'llm',
    agent: 'coord',
    name: 'call_llm',
    args: 'model="gemini", step="plan"',
    product: 'Gemini',
    span: [2, 4.4],
    result: L('Plan: 4 checks in parallel, then the briefing writer', 'الخطة: 4 فحوص متوازية، ثم وكيل الصياغة'),
    doing: L('Planning 4 checks', 'يخطط 4 فحوص'),
    input: [
      { k: 'instruction', v: L('Check price, specification, bidder and connections; cite every figure; a person decides', 'افحص السعر والمواصفات ومقدّم العطاء والصلات؛ وأحِل كل رقم إلى مصدره؛ والقرار لموظف') },
      { k: 'tools', v: 'document_agent, price_agent, registry_agent, graph_agent, briefing_writer', code: true },
    ],
    output: [
      { k: 'calls', v: 'document_agent, price_agent, registry_agent, graph_agent', code: true },
      { k: 'then', v: 'briefing_writer', code: true },
    ],
    cites: [],
  }),

  /* the document agent */
  sp({
    id: 'doc',
    parent: 'coord',
    kind: 'agent',
    agent: 'doc',
    name: 'document_agent',
    product: 'Gemini',
    span: AGENTS.doc.span,
    result: L('Only Model A meets clause 2.4 · bid lines handed to the price agent', 'الطراز A وحده يستوفي الفقرة 2.4 · سُلّمت بنود العطاء إلى وكيل الأسعار'),
    input: [{ k: 'request', v: L('Read clause 2.4, the clarification minutes, the bid and the authorisation; compare Models A to D', 'اقرأ الفقرة 2.4 ومحضر الاستيضاحات والعطاء والتخويل، وقارن الطرز من A إلى D') }],
    output: [
      { k: 'clause_2_4', v: L('71 cm bore or more; coil connector built into the table', 'فتحة 71 سم فأكثر؛ موصل الملفات مدمج في الطاولة') },
      { k: 'meets_2_4', v: L('Model A only', 'الطراز A وحده') },
      { k: 'bid_lines', v: L(`5 lines, ${bn(T1162.bid)}`, `5 بنود، ${bn(T1162.bid)}`) },
      { k: 'state', v: 'bid_lines → price_agent', code: true },
    ],
    cites: [],
  }),
  sp({
    id: 'd1',
    parent: 'doc',
    kind: 'tool',
    agent: 'doc',
    name: 'read_document',
    args: 'doc="spec", pages=64, lang="ar"',
    product: 'Document AI',
    span: [4.8, 12.6],
    result: L('64 pages · clause 2.4 on p. 23: 71 cm bore, connector in the table', '64 صفحة · الفقرة 2.4 في ص 23: فتحة 71 سم وموصل في الطاولة'),
    doing: L('Specification, 64 pages', 'دفتر المواصفات، 64 صفحة'),
    input: [
      { k: 'document', v: L('Technical specification, volume 2', 'دفتر المواصفات الفنية، الجزء الثاني') },
      { k: 'uri', v: `${SOURCES.docs.where}spec-vol2.pdf`, code: true },
      { k: 'language', v: L('Arabic, scanned', 'العربية، ممسوح ضوئياً') },
    ],
    output: [
      { k: 'pages_read', v: L('64 of 64', '64 من 64') },
      { k: 'clause', v: L('2.4, p. 23', '2.4، ص 23') },
      { k: 'bore', v: L('71 cm or more', '71 سم فأكثر') },
      { k: 'coil_connector', v: L('Built into the table', 'مدمج في الطاولة') },
      { k: 'justification', v: L('Wide-bore access for larger patients and children', 'فتحة واسعة للمرضى ذوي الأوزان الكبيرة والأطفال') },
    ],
    cites: [6, 8],
  }),
  sp({
    id: 'd2',
    parent: 'doc',
    kind: 'tool',
    agent: 'doc',
    name: 'read_document',
    args: 'doc="bid", pages=38',
    product: 'Document AI',
    span: [12.6, 18.6],
    result: L(`Price schedule p. 5: 5 lines, ${bn(T1162.bid)} · written to bid_lines`, `جدول الأسعار ص 5: 5 بنود، ${bn(T1162.bid)} · كُتبت في bid_lines`),
    doing: L('Bid and price schedule', 'العطاء وجدول الأسعار'),
    input: [
      { k: 'document', v: L('Bid and price schedule, Lamassu', 'العطاء وجدول الأسعار، لاماسو') },
      { k: 'uri', v: `${SOURCES.docs.where}bid-lamassu.pdf`, code: true },
      { k: 'language', v: L('Arabic and English, scanned', 'العربية والإنجليزية، ممسوح ضوئياً') },
    ],
    output: [
      { k: 'price_schedule', v: L('p. 5', 'ص 5') },
      { k: 'lines', v: '5' },
      { k: 'total', v: bn(T1162.bid) },
      { k: 'written_to', v: `${GCP.datasets.procurement}.bid_lines · 5 rows`, code: true },
      { k: 'hand_off', v: 'price_agent', code: true },
    ],
    table: {
      cols: [L('Line', 'البند'), L('Qty', 'الكمية'), L('Unit, IQD bn', 'سعر الوحدة، مليار'), L('Total, IQD bn', 'المجموع، مليار')],
      rows: LINES.map((x) => [x.item, String(x.qty), x.unit.toFixed(2), x.total.toFixed(1)]),
    },
    cites: [1],
  }),
  sp({
    id: 'd3',
    parent: 'doc',
    kind: 'tool',
    agent: 'doc',
    name: 'read_document',
    args: 'doc="minutes", pages=4',
    product: 'Document AI',
    span: [18.6, 21.4],
    result: L('22 Oct: a 70 cm bore was asked for; clause 2.4 kept as written', '22 ت1: طُلب قبول فتحة 70 سم؛ وبقيت الفقرة 2.4 كما هي'),
    doing: L('Clarification minutes', 'محضر الاستيضاحات'),
    input: [
      { k: 'document', v: L('Clarification minutes', 'محضر الاستيضاحات') },
      { k: 'uri', v: `${SOURCES.docs.where}clarification-minutes.pdf`, code: true },
      { k: 'language', v: L('Arabic, scanned and signed', 'العربية، ممسوح وموقَّع') },
    ],
    output: [
      { k: 'date', v: T1162.dates.clarification },
      { k: 'page', v: '2' },
      { k: 'record', v: CLARIFICATION },
    ],
    cites: [9],
  }),
  sp({
    id: 'd4',
    parent: 'doc',
    kind: 'tool',
    agent: 'doc',
    name: 'read_document',
    args: 'doc="authorisation", pages=1',
    product: 'Document AI',
    span: [21.4, 23.2],
    result: L('Lamassu: sole distributor of Model A in Iraq', 'لاماسو: الموزّع الوحيد للطراز A في العراق'),
    doing: L('Manufacturer’s authorisation', 'تخويل الشركة المصنّعة'),
    input: [
      { k: 'document', v: L('Manufacturer’s authorisation, Model A', 'تخويل الشركة المصنّعة، الطراز A') },
      { k: 'uri', v: `${SOURCES.docs.where}authorisation-model-a.pdf`, code: true },
      { k: 'language', v: L('English, scanned and stamped', 'الإنجليزية، ممسوح ومختوم') },
    ],
    output: [
      { k: 'distributor', v: 'Lamasu Medical Sys.', code: true },
      { k: 'scope', v: L('Sole distributor in Iraq', 'الموزّع الوحيد في العراق') },
      { k: 'model', v: L('Model A', 'الطراز A') },
    ],
    cites: [10],
  }),
  sp({
    id: 'd5',
    parent: 'doc',
    kind: 'tool',
    agent: 'doc',
    name: 'compare_datasheets',
    args: 'models=["A","B","C","D"], clause="2.4"',
    product: 'Gemini',
    span: [23.4, 33.6],
    result: L('Only Model A meets 2.4 · Models B and C have a 70 cm bore', 'الطراز A وحده يستوفي 2.4 · فتحة الطرازين B وC بقطر 70 سم'),
    doing: L('Comparing Models A to D', 'يقارن الطرز من A إلى D'),
    input: [
      { k: 'datasheets', v: L('Models A to D, 16 pages', 'الطرز من A إلى D، 16 صفحة') },
      { k: 'requirements', v: L('Field, bore, coil, connector, cooling', 'المجال والفتحة والملف والموصل والتبريد') },
    ],
    output: [
      { k: 'meets_2_4', v: L('Model A', 'الطراز A') },
      { k: 'nearest', v: L('Models B and C, 1 cm short of the bore', 'الطرازان B وC، ينقصهما سنتيمتر واحد في الفتحة') },
    ],
    table: {
      cols: [L('Model', 'الطراز'), L('Bore', 'الفتحة'), L('Connector', 'الموصل'), L('Meets 2.4', 'يستوفي 2.4')],
      rows: MODELS.map((m) => [m.name, m.values.bore, m.values.connector, Object.values(m.meets).every(Boolean) ? L('Yes', 'نعم') : L('No', 'لا')]),
    },
    cites: [7],
  }),

  /* the price agent */
  sp({
    id: 'price',
    parent: 'coord',
    kind: 'agent',
    agent: 'price',
    name: 'price_agent',
    product: 'Gemini',
    span: AGENTS.price.span,
    result: L(
      `${T1162.abovePct}% above 9 comparable contracts · ${bn(T1162.above)}`,
      `أعلى بـ${T1162.abovePct}% من 9 عقود مماثلة · ${bn(T1162.above)}`,
    ),
    input: [{ k: 'request', v: L('Price the bid lines against comparable contracts since 2024', 'قارن بنود العطاء بالعقود المماثلة منذ 2024') }],
    output: [
      { k: 'bid', v: bn(T1162.bid) },
      { k: 'at_median', v: bn(T1162.comparable) },
      { k: 'above', v: L(`${T1162.abovePct}%, ${bn(T1162.above)}`, `${T1162.abovePct}%، ${bn(T1162.above)}`) },
      { k: 'above_estimate', v: `${T1162.aboveEstimatePct}%` },
    ],
    cites: [],
  }),
  sp({
    id: 'p0',
    parent: 'price',
    kind: 'wait',
    agent: 'price',
    name: 'wait_for',
    args: 'state["bid_lines"]',
    span: AGENTS.price.wait!.span,
    result: L('Bid lines received from the document agent', 'وصلت بنود العطاء من وكيل الوثائق'),
    doing: L('Waiting for the bid lines', 'بانتظار بنود العطاء'),
    input: [
      { k: 'key', v: 'state["bid_lines"]', code: true },
      { k: 'from', v: 'document_agent', code: true },
    ],
    output: [{ k: 'rows', v: '5' }],
    cites: [],
  }),
  sp({
    id: 'p1',
    parent: 'price',
    kind: 'tool',
    agent: 'price',
    name: 'execute_sql',
    args: `project_id="${GCP.project}", query=PRICE_SQL`,
    product: 'BigQuery',
    span: [19, 22.4],
    result: L(`MRI +${MRI.pct}% · CT +${CT.pct}% · median of ${MRI.n} contracts each`, `الرنين +${MRI.pct}% · المفراس +${CT.pct}% · وسيط ${MRI.n} عقود لكل منهما`),
    doing: L('Unit prices, MRI and CT', 'أسعار وحدات الرنين والمفراس'),
    input: [
      { k: 'project_id', v: GCP.project, code: true },
      { k: 'location', v: GCP.region, code: true },
    ],
    output: [{ k: 'rows', v: '2' }],
    sql: PRICE_SQL,
    table: {
      cols: ['item_code', 'quantity', 'bid_price', 'median_price', 'pct_above', 'contracts'],
      rows: [
        ['MRI-1.5T', String(MRI.qty), unit(MRI.unit), unit(MRI.median), String(MRI.pct), String(MRI.n)],
        ['CT-128', String(CT.qty), unit(CT.unit), unit(CT.median), String(CT.pct), String(CT.n)],
      ],
      note: L('Prices in IQD bn a unit', 'الأسعار بمليارات الدنانير للوحدة'),
    },
    cites: [3],
  }),
  sp({
    id: 'p2',
    parent: 'price',
    kind: 'tool',
    agent: 'price',
    name: 'execute_sql',
    args: `project_id="${GCP.project}", query=TOTALS_SQL`,
    product: 'BigQuery',
    span: [22.6, 25.8],
    result: L(
      `All 5 lines: ${bn(T1162.bid)} against ${bn(T1162.comparable)} at the median · 9 contracts`,
      `البنود الخمسة: ${bn(T1162.bid)} مقابل ${bn(T1162.comparable)} بالوسيط · 9 عقود`,
    ),
    doing: L('All 5 lines, at the median', 'البنود الخمسة بالوسيط'),
    input: [
      { k: 'project_id', v: GCP.project, code: true },
      { k: 'location', v: GCP.region, code: true },
    ],
    output: [{ k: 'rows', v: '1' }],
    sql: TOTALS_SQL,
    table: {
      cols: ['bid_bn', 'median_bn', 'pct_above', 'contracts'],
      rows: [[T1162.bid.toFixed(1), T1162.comparable.toFixed(1), String(T1162.abovePct), '9']],
      note: L(`Difference: ${bn(T1162.above)}`, `الفرق: ${bn(T1162.above)}`),
    },
    cites: [2],
  }),

  /* the registry agent */
  sp({
    id: 'reg',
    parent: 'coord',
    kind: 'agent',
    agent: 'reg',
    name: 'registry_agent',
    product: 'Gemini',
    span: AGENTS.reg.span,
    result: L(`${SPELLINGS.length} spellings, one company · signatory ${SIGN} · handed to the graph agent`, `${SPELLINGS.length} صيغ لشركة واحدة · المخوّل ${SIGN} · سُلّمت إلى وكيل العلاقات`),
    input: [{ k: 'request', v: L('Resolve the bidder across the registers and name its signatories', 'طابق مقدّم العطاء في السجلات وسمِّ المخوّلين بالتوقيع عنه') }],
    output: [
      { k: 'company', v: `${T1162.bidderName} · ${REG_NO}` },
      { k: 'signatory', v: SIGN },
      { k: 'state', v: 'company → graph_agent', code: true },
    ],
    cites: [],
  }),
  sp({
    id: 'r1',
    parent: 'reg',
    kind: 'tool',
    agent: 'reg',
    name: 'resolve_entity',
    args: `name="Lamassu Medical Systems", sources=${SPELLINGS.length}`,
    product: 'BigQuery',
    span: [5, 12.2],
    result: L(
      `${SPELLINGS.length} spellings → registry no. ${REG_NO} · match ${MATCH_CONFIDENCE.toFixed(2)}`,
      `${SPELLINGS.length} صيغ ← رقم التسجيل ${REG_NO} · المطابقة ${MATCH_CONFIDENCE.toFixed(2)}`,
    ),
    doing: L(`Matching ${SPELLINGS.length} spellings`, `يطابق ${SPELLINGS.length} صيغ`),
    input: [
      { k: 'name', v: 'Lamassu Medical Systems', code: true },
      { k: 'match_on', v: L('Registry and tax numbers, phone, address', 'رقما التسجيل والضريبة والهاتف والعنوان') },
    ],
    output: [
      { k: 'registry_no', v: REG_NO, code: true },
      { k: 'confidence', v: MATCH_CONFIDENCE.toFixed(2) },
      { k: 'spellings', v: String(SPELLINGS.length) },
    ],
    table: {
      cols: [L('Source', 'المصدر'), L('As written', 'كما ورد')],
      rows: SPELLINGS.map((x) => [x.source, x.text]),
    },
    cites: [],
  }),
  sp({
    id: 'r2',
    parent: 'reg',
    kind: 'tool',
    agent: 'reg',
    name: 'get_signatories',
    args: `registry_no="${REG_NO}"`,
    product: 'BigQuery',
    span: [12.4, 15.4],
    result: L(`Authorised signatory: ${SIGN}`, `المخوّل بالتوقيع: ${SIGN}`),
    doing: L('Reading the signatories', 'يقرأ المخوّلين بالتوقيع'),
    input: [
      { k: 'registry_no', v: REG_NO, code: true },
      { k: 'table', v: SOURCES.registry.where, code: true },
    ],
    output: [
      { k: 'signatories', v: SIGN },
      { k: 'hand_off', v: 'graph_agent', code: true },
    ],
    cites: [11],
  }),

  /* the graph agent */
  sp({
    id: 'graph',
    parent: 'coord',
    kind: 'agent',
    agent: 'graph',
    name: 'graph_agent',
    product: 'Gemini',
    span: AGENTS.graph.span,
    result: L('Nimrud and Ashur share the signatory and a phone · 2 earlier tenders', 'نمرود وآشور تشتركان في المخوّل وفي هاتف · مناقصتان سابقتان'),
    input: [{ k: 'request', v: L('Find firms that share a signatory or a phone with the bidder, and their earlier imaging tenders', 'ابحث عن الشركات التي تشترك مع مقدّم العطاء في المخوّل أو الهاتف، وعن مناقصات التصوير السابقة') }],
    output: RING.facts.map((v, i) => ({ k: `fact_${i + 1}`, v })),
    cites: [],
  }),
  sp({
    id: 'g0',
    parent: 'graph',
    kind: 'wait',
    agent: 'graph',
    name: 'wait_for',
    args: 'state["company"]',
    span: AGENTS.graph.wait!.span,
    result: L('Company received from the registry agent', 'وصلت الشركة من وكيل سجل الشركات'),
    doing: L('Waiting for the matched company', 'بانتظار الشركة المطابَقة'),
    input: [
      { k: 'key', v: 'state["company"]', code: true },
      { k: 'from', v: 'registry_agent', code: true },
    ],
    output: [{ k: 'company', v: REG_NO, code: true }],
    cites: [],
  }),
  sp({
    id: 'g1',
    parent: 'graph',
    kind: 'tool',
    agent: 'graph',
    name: 'graph_query',
    args: `start="${REG_NO}", hops=2`,
    product: 'BigQuery Graph',
    span: [16, 22.6],
    result: L(`${SIGN} also signs for Nimrud and Ashur · both list one phone`, `${SIGN} مخوّل أيضاً عن نمرود وآشور · وتسجّلان هاتفاً واحداً`),
    doing: L('Shared signatories and phones', 'المخوّلون والهواتف المشتركة'),
    input: [
      { k: 'graph', v: `${GCP.datasets.graph}.suppliers`, code: true },
      { k: 'start', v: REG_NO, code: true },
    ],
    output: [{ k: 'rows', v: '2' }],
    sql: SHARED_GQL,
    table: {
      cols: ['firm', 'signatory', 'phone', 'phone_shared_with'],
      rows: [
        [L('Nimrud', 'نمرود'), SIGN, RING.phone, L('Ashur', 'آشور')],
        [L('Ashur', 'آشور'), SIGN, RING.phone, L('Nimrud', 'نمرود')],
      ],
    },
    cites: [12],
  }),
  sp({
    id: 'g2',
    parent: 'graph',
    kind: 'tool',
    agent: 'graph',
    name: 'graph_query',
    args: 'firms=3, category="imaging"',
    product: 'BigQuery Graph',
    span: [22.8, 30.4],
    result: L(`${T0871.id} and ${T0644.id}: the three bid against each other · none of the two bid on T-1162`, `${T0871.id} و${T0644.id}: تنافست الشركات الثلاث · ولم تتقدّم الاثنتان للمناقصة T-1162`),
    doing: L('Earlier imaging tenders', 'مناقصات التصوير السابقة'),
    input: [
      { k: 'graph', v: `${GCP.datasets.graph}.suppliers`, code: true },
      { k: 'firms', v: words([L('Lamassu', 'لاماسو'), L('Nimrud', 'نمرود'), L('Ashur', 'آشور')]) },
    ],
    output: [{ k: 'tenders', v: '2' }],
    sql: EARLIER_GQL,
    table: {
      cols: ['tender', L('Won', 'فاز'), L('Also bid', 'تقدّم أيضاً')],
      rows: [
        [T0871.id, L('Nimrud', 'نمرود'), words([L('Lamassu', 'لاماسو'), L('Ashur', 'آشور')])],
        [T0644.id, L('Lamassu', 'لاماسو'), words([L('Ashur', 'آشور'), L('Nimrud', 'نمرود')])],
        ['T-1162', L('Lamassu, recommended', 'لاماسو، موصى بها'), L('no other bid', 'لا عطاء آخر')],
      ],
    },
    cites: [13],
  }),

  /* the coordinator again, then the writer */
  sp({
    id: 'c3',
    parent: 'coord',
    kind: 'llm',
    agent: 'coord',
    name: 'call_llm',
    args: 'model="gemini", step="review"',
    product: 'Gemini',
    span: [34, 38.2],
    result: L('4 findings in, none in conflict · handed to the briefing writer', '4 نتائج دون تعارض · سُلّمت إلى وكيل الصياغة'),
    doing: L('Reviewing 4 findings', 'يراجع 4 نتائج'),
    input: [{ k: 'findings', v: 'state["document"], state["price"], state["registry"], state["graph"]', code: true }],
    output: [
      { k: 'conflicts', v: '0' },
      { k: 'next', v: 'briefing_writer', code: true },
    ],
    cites: [],
  }),
  sp({
    id: 'writer',
    parent: 'coord',
    kind: 'agent',
    agent: 'writer',
    name: 'briefing_writer',
    product: 'Gemini',
    span: AGENTS.writer.span,
    result: L(`5 findings, ${ASSESSMENT.citations} citations from ${ASSESSMENT.sources} sources, 3 options`, `5 نتائج و${ASSESSMENT.citations} إحالة من ${ASSESSMENT.sources} مصادر و3 خيارات`),
    input: [{ k: 'request', v: L('Draft the assessment in Arabic with an English reading; cite every figure; offer options, not a decision', 'صُغ التقييم بالعربية مع قراءة إنجليزية؛ وأحِل كل رقم إلى مصدره؛ واعرض خيارات لا قراراً') }],
    output: [
      { k: 'artifact', v: `${ASSESSMENT.id}.json`, code: true },
      { k: 'findings', v: '5' },
      { k: 'citations', v: String(ASSESSMENT.citations) },
      { k: 'options', v: String(ASSESSMENT.options.length) },
    ],
    cites: [],
  }),
  sp({
    id: 'w1',
    parent: 'writer',
    kind: 'llm',
    agent: 'writer',
    name: 'call_llm',
    args: 'model="gemini", lang=["ar","en"]',
    product: 'Gemini',
    span: [38.6, 64.8],
    result: L(`Draft: 5 findings, ${ASSESSMENT.citations} citations, 3 options`, `المسودة: 5 نتائج و${ASSESSMENT.citations} إحالة و3 خيارات`),
    doing: L('Drafting in Arabic', 'يصوغ بالعربية'),
    input: [
      { k: 'findings', v: '4', code: true },
      { k: 'sources', v: String(ASSESSMENT.sources) },
      { k: 'language', v: L('Arabic, with an English reading', 'العربية، مع قراءة إنجليزية') },
    ],
    output: [
      { k: 'findings', v: '5' },
      { k: 'citations', v: String(ASSESSMENT.citations) },
      { k: 'options', v: String(ASSESSMENT.options.length) },
    ],
    cites: [],
  }),
  sp({
    id: 'w2',
    parent: 'writer',
    kind: 'tool',
    agent: 'writer',
    name: 'check_citations',
    args: `citations=${ASSESSMENT.citations}`,
    span: [65, 71.2],
    result: L(`${ASSESSMENT.citations} of ${ASSESSMENT.citations} resolve to a page or a row`, `${ASSESSMENT.citations} من ${ASSESSMENT.citations} تحيل إلى صفحة أو صف`),
    doing: L(`Checking ${ASSESSMENT.citations} citations`, `يتحقق من ${ASSESSMENT.citations} إحالة`),
    input: [{ k: 'citations', v: String(ASSESSMENT.citations) }],
    output: [
      { k: 'resolved', v: `${ASSESSMENT.citations} / ${ASSESSMENT.citations}` },
      { k: 'sources', v: String(ASSESSMENT.sources) },
    ],
    cites: [],
  }),
  sp({
    id: 'w3',
    parent: 'writer',
    kind: 'tool',
    agent: 'writer',
    name: 'save_artifact',
    args: `filename="${ASSESSMENT.id}.json"`,
    product: 'Agent Runtime',
    span: [71.4, 74.2],
    result: L('Saved, version 1', 'حُفظ، الإصدار 1'),
    doing: L('Saving the assessment', 'يحفظ التقييم'),
    input: [{ k: 'filename', v: `${ASSESSMENT.id}.json`, code: true }],
    output: [{ k: 'version', v: '1' }],
    cites: [],
  }),
  sp({
    id: 'c4',
    parent: 'coord',
    kind: 'llm',
    agent: 'coord',
    name: 'call_llm',
    args: 'model="gemini", step="close"',
    product: 'Gemini',
    span: [74.6, 77.6],
    result: L('Assessment ready for a person to decide', 'التقييم جاهز لقرار موظف'),
    doing: L('Closing the run', 'يختم التشغيل'),
    input: [{ k: 'artifact', v: `${ASSESSMENT.id}.json`, code: true }],
    output: [{ k: 'status', v: L('For a person to decide', 'بانتظار قرار موظف') }],
    cites: [],
  }),
];

export const spanById = (id: string) => SPANS.find((s) => s.id === id)!;
export const childrenOf = (id: string) => SPANS.filter((s) => s.parent === id);
export const depthOf = (s: TraceSpan): number => (s.parent ? 1 + depthOf(spanById(s.parent)) : 0);
/** the spans in trace order: each parent before its children, children by start */
export const ORDER: TraceSpan[] = (() => {
  const out: TraceSpan[] = [];
  const walk = (s: TraceSpan) => {
    out.push(s);
    childrenOf(s.id)
      .sort((a, b) => a.span[0] - b.span[0])
      .forEach(walk);
  };
  SPANS.filter((s) => !s.parent).forEach(walk);
  return out;
})();
export const TOOL_SPANS = SPANS.filter((s) => s.kind === 'tool');
/** the tools an agent calls, by name, in the order it first calls them */
export function toolsOf(a: AgentId) {
  const names: string[] = [];
  SPANS.filter((s) => s.agent === a && s.kind === 'tool').forEach((s) => !names.includes(s.name) && names.push(s.name));
  return names.map((name) => ({ name, spans: SPANS.filter((s) => s.agent === a && s.kind === 'tool' && s.name === name) }));
}

/** when the findings flow to the writer: the coordinator hands them on after its review */
export const HAND_TO_WRITER: Span = [38.2, 39.2];
/** the hand-offs between specialists */
export const HANDOFFS: { from: AgentId; to: AgentId; at: Span; label: string }[] = [
  { from: 'doc', to: 'price', at: [18.2, 19], label: L('bid lines · 5 rows', 'بنود العطاء · 5 صفوف') },
  { from: 'reg', to: 'graph', at: [15.4, 16], label: L(`Lamassu · ${SIGN}`, `لاماسو · ${SIGN}`) },
];

/* ───────── the citations ───────── */

export const CITES: Cite[] = [
  { n: 1, source: 'docs', at: L('Bid, price schedule, p. 5', 'العطاء، جدول الأسعار، ص 5'), span: 'd2' },
  { n: 2, source: 'contracts', at: L('All 5 lines against 9 contracts', 'البنود الخمسة مقابل 9 عقود'), span: 'p2' },
  { n: 3, source: 'contracts', at: L('MRI and CT unit prices, 7 contracts each', 'أسعار وحدات الرنين والمفراس، 7 عقود لكل منهما'), span: 'p1' },
  { n: 4, source: 'tender', at: L(`Ministry estimate, ${bn(T1162.estimate)}`, `الكلفة التخمينية للوزارة، ${bn(T1162.estimate)}`), span: 'c1' },
  { n: 5, source: 'tender', at: L('Bids received 1, suppliers registered 7', 'العطاءات الواردة 1، المجهّزون المسجّلون 7'), span: 'c1' },
  { n: 6, source: 'docs', at: L('Specification, clause 2.4, p. 23', 'دفتر المواصفات، الفقرة 2.4، ص 23'), span: 'd1' },
  { n: 7, source: 'sheets', at: L('Models A to D: bore and coil connector', 'الطرز من A إلى D: الفتحة وموصل الملفات'), span: 'd5' },
  { n: 8, source: 'docs', at: L('Specification, justification of clause 2.4, p. 23', 'دفتر المواصفات، مسوّغ الفقرة 2.4، ص 23'), span: 'd1' },
  { n: 9, source: 'docs', at: L('Clarification minutes, 22 Oct, p. 2', 'محضر الاستيضاحات، 22 ت1، ص 2'), span: 'd3' },
  { n: 10, source: 'docs', at: L('Manufacturer’s authorisation, p. 1', 'تخويل الشركة المصنّعة، ص 1'), span: 'd4' },
  { n: 11, source: 'registry', at: L(`Entry ${REG_NO}: ${SPELLINGS.length} spellings, signatory ${SIGN}`, `القيد ${REG_NO}: ${SPELLINGS.length} صيغ، المخوّل ${SIGN}`), span: 'r2' },
  { n: 12, source: 'graph', at: L('Shared signatory and phone', 'المخوّل والهاتف المشتركان'), span: 'g1' },
  { n: 13, source: 'graph', at: L(`Bids on ${T0871.id} and ${T0644.id}`, `العطاءات في ${T0871.id} و${T0644.id}`), span: 'g2' },
  { n: 14, source: 'tender', at: L('Recommended 3 Dec, signature planned 15 Dec', 'التوصية 3 ك1، والتوقيع مقرر 15 ك1'), span: 'c1' },
];
export const citeByN = (n: number) => CITES.find((c) => c.n === n)!;
/** when check_citations confirms each citation */
export const citeCheckedAt = (n: number) => spanById('w2').span[0] + ((n - 0.5) * (spanById('w2').span[1] - spanById('w2').span[0])) / CITES.length;

/* ───────── the assessment ───────── */

/** a finding: its text carries citations as [n], drawn as chips */
export type Finding = { id: string; title: string; text: string; at: number };

export const FINDINGS: Finding[] = [
  {
    id: 'price',
    title: L('Price', 'السعر'),
    text: L(
      `The one bid, ${bn(T1162.bid)} [1], is ${T1162.abovePct}% above the median unit prices of 9 comparable contracts: ${bn(T1162.above)} more [2]. MRI is ${MRI.pct}% above and CT ${CT.pct}% [3]. The ministry’s estimate was ${bn(T1162.estimate)} [4].`,
      `يزيد العطاء الوحيد البالغ ${bn(T1162.bid)} [1] بنسبة ${T1162.abovePct}% على وسيط أسعار الوحدة في 9 عقود مماثلة، أي بفارق ${bn(T1162.above)} [2]. والزيادة ${MRI.pct}% في أجهزة الرنين و${CT.pct}% في أجهزة المفراس [3]. وكانت الكلفة التخمينية للوزارة ${bn(T1162.estimate)} [4].`,
    ),
    at: 41.5,
  },
  {
    id: 'bids',
    title: L('One bid', 'عطاء واحد'),
    text: L(
      `Only ${T1162.bidderName} bid; ${T1162.registered} suppliers are registered [5].`,
      `لم يتقدّم إلا ${T1162.bidderName}، مع أن عدد المجهّزين المسجّلين ${T1162.registered} [5].`,
    ),
    at: 46,
  },
  {
    id: 'spec',
    title: L('Clause 2.4', 'الفقرة 2.4'),
    text: L(
      'It asks for a 71 cm bore and a coil connector in the table [6]. Of Models A to D only Model A meets it; B and C have a 70 cm bore [7], which also gives the wide-bore access the specification asks for [8]. A request to accept 70 cm was declined on 22 Oct [9]. Lamassu is Model A’s sole distributor in Iraq [10].',
      'تشترط فتحة بقطر 71 سم وموصل ملفات مدمجاً في الطاولة [6]. ولا يستوفيها من الطرز A إلى D إلا الطراز A، وفتحة الطرازين B وC بقطر 70 سم [7]، وهي توفر أيضاً الفتحة الواسعة التي يسوّغ بها الدفتر هذا الشرط [8]. ورُفض في 22 تشرين الأول طلبُ قبول فتحة 70 سم [9]. ولاماسو هي الموزّع الوحيد للطراز A في العراق [10].',
    ),
    at: 50.5,
  },
  {
    id: 'links',
    title: L('Shared signatory and phone', 'مخوّل وهاتف مشتركان'),
    text: L(
      `${SIGN} signs for Lamassu [11] and for Nimrud and Ashur, which list the same phone [12]. The three bid against each other on the two earlier imaging tenders; Nimrud and Ashur did not bid on T-1162 [13]. ${RING.note}`,
      `${SIGN} مخوّل بالتوقيع عن لاماسو [11] وعن نمرود وآشور اللتين تسجّلان رقم الهاتف نفسه [12]. وتنافست الشركات الثلاث في مناقصتي التصوير السابقتين، ولم تتقدّم نمرود وآشور بعطاء في المناقصة T-1162 [13]. ${RING.note}`,
    ),
    at: 56,
  },
  {
    id: 'timing',
    title: L('Signature on 15 Dec', 'التوقيع في 15 كانون الأول'),
    text: L(
      `Award was recommended on 3 Dec and the objection period closes tomorrow, 10 Dec. Signature is planned in ${T1162.daysToSignature} days [14].`,
      `صدرت التوصية بالإحالة في 3 كانون الأول وتنتهي مدة الاعتراض غداً في 10 كانون الأول، والتوقيع مقرر بعد ${T1162.daysToSignature} أيام [14].`,
    ),
    at: 60.5,
  },
];
/** when the head, the caveat and the options of the draft appear */
export const DRAFT_AT = { head: 39, caveat: 62.5, options: 63.8 };
export const CAVEAT = L('Indicators are for review; a person decides.', 'المؤشرات للمراجعة، والقرار لموظف مختص.');
export { PRICE_BASIS };
export const OPTIONS = ASSESSMENT.options;

/* ───────── the moments a step forward or back lands on ───────── */

export const STEPS: { t: number; label: string }[] = [
  { t: 0, label: L('Coordinator reads the tender record', 'المنسّق يقرأ سجل المناقصة') },
  { t: 2, label: L('Coordinator plans 4 checks', 'المنسّق يخطط 4 فحوص') },
  { t: 4.6, label: L('4 agents at work', '4 وكلاء يعملون') },
  { t: 15.6, label: L('Registry agent hands on the company', 'وكيل سجل الشركات يسلّم الشركة') },
  { t: 18.6, label: L('Document agent hands on the bid lines', 'وكيل الوثائق يسلّم بنود العطاء') },
  { t: 26, label: L('Price agent returns', 'وكيل الأسعار يعيد نتيجته') },
  { t: 30.6, label: L('Graph agent returns', 'وكيل العلاقات يعيد نتيجته') },
  { t: 34, label: L('Coordinator reviews 4 findings', 'المنسّق يراجع 4 نتائج') },
  { t: 38.4, label: L('Briefing writer drafts the assessment', 'وكيل الصياغة يصوغ التقييم') },
  { t: 65, label: L('Briefing writer checks the citations', 'وكيل الصياغة يتحقق من الإحالات') },
  { t: T_END, label: L('Assessment ready for a person to decide', 'التقييم جاهز لقرار موظف') },
];
