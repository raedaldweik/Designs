import { arCount } from '../lib/format';
import { L } from '../lib/i18n';
import { CONTRACTS, PAY_ROWS } from './contracts';
import { INDICATORS } from './indicators';

/** How the platform would be built. Volumes are synthetic; the Google Cloud mapping is the proposed production path. */
export const PIPELINE: { n: string; name: string; what: string; metric: string; gcp: string }[] = [
  { n: '01', name: L('Ingest', 'الاستلام'), what: L('Notices, bids, awards, contracts and payments arrive from each ministry on their own cadence', 'الإعلانات والعطاءات والإحالات والعقود ومعاملات الصرف ترد من كل وزارة وفق وتيرتها'), metric: L('2.4 million records / 30 d', '2.4 مليون سجل / 30 يوماً'), gcp: 'Pub/Sub · Datastream · Cloud Storage' },
  { n: '02', name: L('Read', 'القراءة'), what: L('Scanned tender documents become structured clauses, bills of quantities and committee rosters', 'وثائق المناقصات الممسوحة ضوئياً تتحول إلى فقرات وجداول كميات وقوائم لجان منظَّمة'), metric: L('41,300 documents / 30 d', '41,300 وثيقة / 30 يوماً'), gcp: 'Document AI · Gemini' },
  { n: '03', name: L('Resolve', 'التوحيد'), what: L('Supplier names in Arabic and Latin script are matched to a single entity; Kurdish follows after evaluation', 'أسماء المجهّزين بالحرفين العربي واللاتيني تُوحَّد في سجل واحد لكل مجهّز، وتُضاف الكردية بعد التقييم'), metric: L('63,000 suppliers · 9,100 merged', '63,000 مجهّز · 9,100 مدموج'), gcp: L('BigQuery embeddings · Vector search · Custom matcher', 'BigQuery embeddings · Vector search · مطابِق خاص') },
  { n: '04', name: L('Link', 'الربط'), what: L('Owners, addresses, accounts, bids and awards joined into one graph', 'المالكون والعناوين والحسابات والعطاءات والإحالات في شبكة واحدة'), metric: L('1.9 million relationships', '1.9 مليون علاقة'), gcp: 'Spanner Graph · BigQuery Graph' },
  { n: '05', name: L('Score', 'التقييم'), what: L('Indicators from rules, statistics, models and graph patterns are combined into one explained score', 'مؤشرات من القواعد والإحصاء والنماذج وأنماط الشبكة تُجمع في درجة واحدة مفسَّرة'), metric: L('2,140 tenders scored / 30 d', '2,140 مناقصة مقيَّمة / 30 يوماً'), gcp: 'BigQuery ML · Contribution analysis' },
  { n: '06', name: L('Reason and act', 'التحليل والإجراء'), what: L('Agents assemble the case and draft the paperwork; an officer approves every action', 'الوكلاء الآليون يجمعون الملف ويصوغون المخاطبات، والموظف المختص يوافق على كل إجراء'), metric: L('6 agents · 14 tools', '6 وكلاء آليين · 14 أداة'), gcp: 'Gemini · Agent Development Kit · Agent Runtime' },
];

/** The payment sample, counted from the records the Contracts pages show, so the two can never disagree. */
const PAY_SCOPE = L(
  `${PAY_ROWS.length} sample payment requests and ${CONTRACTS.length} sample contracts, authored`,
  `${arCount(PAY_ROWS.length, 'معاملة صرف واحدة', 'معاملتا صرف', 'معاملات صرف', 'معاملة صرف')} و${arCount(CONTRACTS.length, 'عقد واحد', 'عقدان', 'عقود', 'عقداً')} في العيّنة، موضوعة يدوياً`,
);

/** how far along each production path is on Google Cloud, as read in December 2026 */
export const AVAIL = { ga: L('Available', 'متاح'), preview: L('Preview', 'معاينة'), custom: L('Custom build', 'بناء خاص') };
export const LEDGER: { cap: string; here: string; live: boolean; path: string; avail: keyof typeof AVAIL }[] = [
  { cap: L('Interface and workflows', 'الواجهة ومسارات العمل'), here: L('Navigation, selection, approvals, Arabic and English throughout', 'التنقل والاختيار والموافقات، بالعربية والإنجليزية كاملتين'), live: true, path: 'Cloud Run · Identity-Aware Proxy', avail: 'ga' },
  { cap: L('Map of Iraq', 'خريطة العراق'), here: L('Night-lights imagery with real governorate boundaries and rivers, projected in the browser', 'صور الأضواء الليلية مع حدود المحافظات والأنهار الحقيقية، تُسقَط داخل المتصفح'), live: true, path: 'BigQuery geospatial · Google Maps Platform', avail: 'ga' },
  { cap: L('Network layout', 'رسم الشبكة'), here: L('Force-directed layout computed in the browser from the sample graph', 'توزيع يُحسب داخل المتصفح من بيانات الشبكة النموذجية'), live: true, path: 'Spanner Graph', avail: 'ga' },
  { cap: L('Tender, award and payment feeds', 'بيانات المناقصات والإحالات ومعاملات الصرف'), here: L('Sample records written for the demonstration', 'سجلات نموذجية أُعدّت للعرض'), live: false, path: 'Pub/Sub · Datastream · BigQuery', avail: 'ga' },
  { cap: L('Document reading', 'قراءة الوثائق'), here: L('One scripted page and three scripted clauses', 'صفحة واحدة وثلاث فقرات معدّة مسبقاً'), live: false, path: 'Document AI · Gemini', avail: 'ga' },
  { cap: L('Entity resolution', 'توحيد أسماء الجهات'), here: L('Name variants are authored, not matched', 'تهجئات الأسماء مكتوبة يدوياً لا مطابَقة آلياً'), live: false, path: L('BigQuery vector search · custom matcher', 'BigQuery vector search · مطابِق خاص'), avail: 'custom' },
  { cap: L('Connected group detection', 'كشف المجموعات المرتبطة'), here: L('Groups are authored on the sample graph', 'المجموعات موضوعة يدوياً على الشبكة النموذجية'), live: false, path: 'Spanner Graph algorithms', avail: 'preview' },
  { cap: L('Risk scores and drivers', 'درجات الخطورة وأسبابها'), here: L('Authored figures, not model output', 'أرقام موضوعة يدوياً لا ناتج نماذج'), live: false, path: L('BigQuery ML, with its own explanations', 'BigQuery ML مع تفسيراته'), avail: 'ga' },
  { cap: L('Change analysis', 'تحليل التغيّر'), here: L('Authored breakdown of the sample figures', 'تفصيل موضوع يدوياً للأرقام النموذجية'), live: false, path: 'BigQuery contribution analysis', avail: 'ga' },
  { cap: L('Scenario simulation', 'محاكاة السيناريوهات'), here: L('Illustrative model computed in the browser', 'نموذج توضيحي يُحسب داخل المتصفح'), live: true, path: L('Custom model · Cloud Run', 'نموذج خاص · Cloud Run'), avail: 'custom' },
  { cap: L('Payment screening', 'تدقيق معاملات الصرف'), here: PAY_SCOPE, live: false, path: 'BigQuery · Earth Engine', avail: 'custom' },
  { cap: L('Indicator thresholds', 'عتبات المؤشرات'), here: L('Illustrative back-test curve computed in the browser', 'منحنى اختبار توضيحي يُحسب داخل المتصفح'), live: true, path: 'Dataform · BigQuery', avail: 'ga' },
  { cap: L('Printed weekly brief', 'الموجز الأسبوعي المطبوع'), here: L('Laid out in the browser and printed by it', 'يُنسَّق داخل المتصفح ويُطبع منه'), live: true, path: 'Gemini · Cloud Run', avail: 'ga' },
  { cap: L('Assistant and agents', 'المساعد والوكلاء الآليون'), here: L('Scripted answers and a scripted run', 'إجابات وتشغيل معدّان مسبقاً'), live: false, path: 'Gemini · Agent Development Kit · Agent Runtime', avail: 'ga' },
];

const K = {
  proc: L('Procurement', 'التعاقدات'), docs: L('Documents', 'الوثائق'), ent: L('Entities', 'الجهات'), fin: L('Finance', 'وزارة المالية'), field: L('Field', 'الميدان'), market: L('Market', 'السوق'),
};
const C = {
  stream: L('Streaming', 'لحظي'), daily: L('Daily', 'يومي'), weekly: L('Weekly', 'أسبوعي'), monthly: L('Monthly', 'شهري'),
};
const EACH = L('Each ministry', 'كل وزارة');
export const SOURCES: { name: string; kind: string; cadence: string; owner: string; n: string }[] = [
  { name: L('Tender notices and bid records', 'إعلانات المناقصات وسجلات العطاءات'), kind: K.proc, cadence: C.stream, owner: EACH, n: L('18,400 tenders', '18,400 مناقصة') },
  { name: L('Contract registers and amendments', 'سجلات العقود وملاحقها'), kind: K.proc, cadence: C.daily, owner: EACH, n: L('31,200 contracts', '31,200 عقد') },
  { name: L('Tender documents and evaluation reports', 'وثائق المناقصات ومحاضر التحليل'), kind: K.docs, cadence: L('On publication', 'عند النشر'), owner: EACH, n: L('41,300 / 30 d', '41,300 / 30 يوماً') },
  { name: L('Tender committee rosters', 'أوامر تشكيل اللجان'), kind: K.docs, cadence: L('On formation', 'عند التشكيل'), owner: EACH, n: L('2,900 committees', '2,900 لجنة') },
  { name: L('Company registry', 'سجل الشركات'), kind: K.ent, cadence: C.daily, owner: L('Companies registrar', 'دائرة تسجيل الشركات'), n: L('63,000 suppliers', '63,000 مجهّز') },
  { name: L('Debarred and suspended suppliers', 'الشركات المدرجة في القائمة السوداء والمعلَّقة أنشطتها'), kind: K.ent, cadence: L('On change', 'عند التغيير'), owner: L('Planning', 'وزارة التخطيط'), n: L('412 entities', '412 جهة') },
  { name: L('Tax clearance', 'براءة الذمة الضريبية'), kind: K.ent, cadence: C.daily, owner: L('Tax authority', 'الهيئة العامة للضرائب'), n: L('58,000 files', '58,000 ملف') },
  { name: L('Treasury payments', 'مدفوعات الخزينة'), kind: K.fin, cadence: C.daily, owner: L('Finance', 'وزارة المالية'), n: L('1.1 million payments', '1.1 مليون معاملة صرف') },
  { name: L('Investment budget allocations', 'تخصيصات الموازنة الاستثمارية'), kind: K.fin, cadence: C.monthly, owner: L('Planning', 'وزارة التخطيط'), n: L('6,800 projects', '6,800 مشروع') },
  { name: L('Customs declarations', 'التصاريح الكمركية'), kind: K.fin, cadence: C.daily, owner: L('Customs', 'الهيئة العامة للكمارك'), n: L('340,000 lines', '340,000 فقرة') },
  { name: L('Satellite imagery of project sites', 'صور فضائية لمواقع المشاريع'), kind: K.field, cadence: C.monthly, owner: L('Public satellite programmes', 'برامج الأقمار الصناعية العلنية'), n: L('1,200 sites', '1,200 موقع') },
  { name: L('Reference prices and indices', 'الأسعار والمؤشرات المرجعية'), kind: K.market, cadence: C.weekly, owner: L('Public sources', 'مصادر علنية'), n: L('9,400 items', '9,400 مادة') },
];

export const MODELS: { name: string; job: string; method: string; gcp: string; metric: string; value: string }[] = [
  { name: L('Price benchmark', 'السعر المرجعي'), job: L('Expected unit price for a scope, place and year', 'سعر الوحدة المتوقع بحسب نطاق العمل والمكان والسنة'), method: L('Boosted trees', 'أشجار معزَّزة'), gcp: 'BigQuery ML', metric: L('Median error', 'الخطأ الوسيط'), value: '6.8%' },
  { name: L('Bid pattern', 'نمط العطاءات'), job: L('Separates independent bids from coordinated ones', 'يميّز العطاءات المستقلة من المنسَّقة'), method: L('Classifier', 'مصنِّف'), gcp: 'BigQuery ML', metric: L('Precision at 100', 'الدقة عند أول 100'), value: '0.84' },
  { name: L('Entity match', 'مطابقة الأسماء'), job: L('Same supplier across scripts and spellings', 'المجهّز نفسه على اختلاف الحروف والتهجئات'), method: L('Embeddings', 'تمثيلات متّجهية'), gcp: 'BigQuery vector search', metric: 'F1', value: '0.93' },
  { name: L('Clause reader', 'قارئ الفقرات'), job: L('Finds restrictive clauses in tender documents', 'يجد الفقرات المقيِّدة في وثائق المناقصات'), method: 'Gemini', gcp: 'Gemini Enterprise Agent Platform', metric: L('Reviewer agreement', 'توافق المراجعين'), value: '91%' },
  { name: L('Group detection', 'كشف المجموعات'), job: L('Groups of firms that bid together and win in turn', 'مجموعات شركات تتقدّم معاً وتفوز بالتناوب'), method: L('Community detection', 'كشف المجموعات'), gcp: L('Spanner Graph algorithms (Preview)', 'Spanner Graph algorithms (معاينة)'), metric: L('Groups confirmed', 'مجموعات مؤكَّدة'), value: L('7 of 9', '7 من 9') },
  { name: L('Site progress', 'تقدّم العمل في المواقع'), job: L('Built progress from imagery against payments', 'نسبة الإنجاز من الصور الفضائية مقابل المصروف'), method: L('Change detection', 'كشف التغيّر'), gcp: L('Earth Engine, custom analysis', 'Earth Engine، تحليل خاص'), metric: L('Sites covered', 'مواقع مشمولة'), value: L('1,200', '1,200') },
];

/**
 * Where it could run. Google Cloud has no region in Iraq, so residency is a design decision, not a default.
 * Availability as read from Google's location pages in December 2026; to be confirmed with Google before design.
 */
export const HOSTING: { name: string; where: string; runs: string; limit: string }[] = [
  {
    name: L('Regional cloud', 'سحابة إقليمية'),
    where: L('Doha region under the Qatar Data Boundary, with encryption keys held outside Google', 'منطقة الدوحة ضمن حدود بيانات قطر، ومفاتيح التشفير محفوظة خارج Google'),
    runs: 'BigQuery · Spanner Graph · Cloud Run · Cloud KMS',
    limit: L('Gemini and Document AI are not served from Middle East regions; document reading and drafting would be processed in the EU', 'لا يُقدَّم Gemini ولا Document AI من مناطق الشرق الأوسط، فتُعالَج قراءة الوثائق والصياغة في الاتحاد الأوروبي'),
  },
  {
    name: L('In-country', 'داخل العراق'),
    where: L('Google Distributed Cloud in a data centre inside Iraq, connected or air-gapped', 'Google Distributed Cloud في مركز بيانات داخل العراق، متصلاً بالشبكة أو معزولاً عنها'),
    runs: 'Gemini · OCR · Translation · Embeddings · AlloyDB Omni',
    limit: L('BigQuery and Spanner Graph are not offered there; PostgreSQL takes their place and the analytics are rebuilt on it', 'لا يتوفر فيه BigQuery ولا Spanner Graph، فيحلّ PostgreSQL محلهما ويُعاد بناء التحليلات عليه'),
  },
];

/** Where each rule of use can be seen at work in the demonstration. */
export type RuleLink = 'worklist' | 'decisions' | 'file' | 'audit';
export const GUARDRAILS: { title: string; text: string; go: RuleLink; action: string }[] = [
  { title: L('Review-only indicators', 'مؤشرات لأغراض المراجعة'), text: L('An indicator opens a review. Conclusions are reached by an officer.', 'المؤشر يفتح مراجعة، والاستنتاج يعود إلى الموظف المختص.'), go: 'worklist', action: L('Tenders under review', 'المناقصات قيد المراجعة') },
  { title: L('Officer approval', 'موافقة الموظف المختص'), text: L('Agents read, compare and draft. Letters, holds and referrals require approval by a named officer.', 'الوكلاء الآليون يقرأون ويقارنون ويصوغون. الكتب والتريّث والرفع إلى هيئة النزاهة تتطلب موافقة موظف مسمّى.'), go: 'decisions', action: L('Decisions on the Basra North case', 'قرارات ملف شمال البصرة') },
  { title: L('Source traceability', 'الإسناد إلى المصدر'), text: L('Scores list their drivers. Answers cite the tender, clause or record they are based on.', 'الدرجات تُعرض مع أسبابها، والإجابات تذكر المناقصة أو الفقرة أو السجل الذي استندت إليه.'), go: 'file', action: L('Drivers and sources on a tender file', 'الأسباب والمصادر في ملف مناقصة') },
  { title: L('Audit trail', 'سجل التدقيق'), text: L('Every view, query and decision is logged.', 'كل اطلاع واستعلام وقرار يُدوَّن في سجل التدقيق.'), go: 'audit', action: L('Audit trail of the Basra North case', 'سجل التدقيق لملف شمال البصرة') },
];

/**
 * Which record types each ministry sends, and in what state. Synthetic; this is the first thing a data owner asks.
 * A ministry supplies six record types itself. Payments come from the Treasury and are matched to its contracts,
 * so they are shown beside the six and kept out of the coverage figure.
 */
export type FeedState = 'ok' | 'late' | 'part' | 'none';
export const FEED_KEYS = ['notices', 'bids', 'documents', 'committees', 'contracts', 'amendments'] as const;
export type RecordType = (typeof FEED_KEYS)[number] | 'payments';
export const FEEDS = [L('Notices', 'الإعلانات'), L('Bids', 'العطاءات'), L('Documents', 'الوثائق'), L('Committees', 'اللجان'), L('Contracts', 'العقود'), L('Amendments', 'الملاحق')];
export const PAY_FEED = L('Payments', 'معاملات الصرف');
export const FEED_STATE: Record<FeedState, string> = {
  ok: L('Up to date', 'محدَّث'), late: L('Delayed', 'متأخر'), part: L('Partial', 'جزئي'), none: L('Not connected', 'غير مربوط'),
};
export const FEED_NOTE: Record<FeedState, string> = {
  ok: L('Arriving on schedule and complete', 'يرد في موعده وكاملاً'),
  late: L('Complete, but arriving behind schedule', 'كامل، لكنه يرد متأخراً عن موعده'),
  part: L('Some directorates or periods are missing', 'بعض الدوائر أو المدد غير مشمولة'),
  none: L('No feed yet; indicators that need it do not run', 'لا ربط بعد، والمؤشرات التي تعتمد عليه لا تعمل'),
};
const WEIGHT: Record<FeedState, number> = { ok: 1, late: 0.85, part: 0.5, none: 0 };
const o = 'ok', l = 'late', p = 'part', x = 'none';
export const COVERAGE: { ministry: string; feeds: FeedState[]; pay: FeedState; lastMins: number }[] = [
  { ministry: 'moo', feeds: [o, o, o, o, o, o], pay: o, lastMins: 8 },
  { ministry: 'moe', feeds: [o, o, o, o, o, l], pay: o, lastMins: 12 },
  { ministry: 'moh', feeds: [o, o, o, l, o, o], pay: o, lastMins: 35 },
  { ministry: 'mot', feeds: [o, o, p, o, o, l], pay: o, lastMins: 180 },
  { ministry: 'mohe', feeds: [o, o, o, o, l, p], pay: l, lastMins: 1500 },
  { ministry: 'mowr', feeds: [o, o, p, o, o, p], pay: o, lastMins: 240 },
  { ministry: 'moch', feeds: [o, o, o, p, l, p], pay: o, lastMins: 1440 },
  { ministry: 'motr', feeds: [o, o, l, o, o, x], pay: l, lastMins: 95 },
  { ministry: 'moed', feeds: [o, o, p, p, l, x], pay: p, lastMins: 4320 },
  { ministry: 'moc', feeds: [o, l, p, x, o, p], pay: o, lastMins: 2880 },
  { ministry: 'moa', feeds: [o, o, l, x, p, x], pay: l, lastMins: 5760 },
  { ministry: 'moim', feeds: [o, p, p, x, o, x], pay: x, lastMins: 7200 },
];
export const coverageOf = (feeds: FeedState[]) => feeds.reduce((a, f) => a + WEIGHT[f], 0) / feeds.length;
export const COVERAGE_OVERALL = COVERAGE.reduce((a, c) => a + coverageOf(c.feeds), 0) / COVERAGE.length;
/** Below this share a ministry's scores are read as a lower bound and are not ranked against other ministries. */
export const COVERAGE_FLOOR = 0.7;

/** The record type each indicator is calculated from. With no feed of that type the indicator does not run. */
const NEEDS: Record<string, RecordType> = {
  split: 'contracts', spec: 'documents', rush: 'contracts', window: 'notices', single: 'bids', direct: 'documents',
  cover: 'bids', rotation: 'bids', late: 'bids', lowball: 'bids', withdraw: 'bids',
  price: 'contracts', linked: 'bids', coi: 'committees', debar: 'contracts', newco: 'contracts', concentration: 'contracts', sanction: 'contracts',
  amend: 'amendments', extend: 'amendments', prepay: 'payments', dupinv: 'payments', acct: 'payments', staff: 'payments',
};
export const recordNeeded = (indicator: string) => NEEDS[indicator];
export const recordLabel = (r: RecordType) => (r === 'payments' ? PAY_FEED : FEEDS[FEED_KEYS.indexOf(r)]);
/** What the gaps cost one ministry: the indicators that do not run, and those that run on part of its records. */
export function gapsOf(ministry: string): { off: string[]; part: string[]; missing: RecordType[]; partial: RecordType[] } {
  const c = COVERAGE.find((r) => r.ministry === ministry)!;
  const state = (r: RecordType) => (r === 'payments' ? c.pay : c.feeds[FEED_KEYS.indexOf(r)]);
  const types: RecordType[] = [...FEED_KEYS, 'payments'];
  return {
    off: INDICATORS.filter((i) => state(NEEDS[i.id]) === 'none').map((i) => i.id),
    part: INDICATORS.filter((i) => state(NEEDS[i.id]) === 'part').map((i) => i.id),
    missing: types.filter((r) => state(r) === 'none'),
    partial: types.filter((r) => state(r) === 'part'),
  };
}

/**
 * Roles and what each may do. Illustrative: accounts and permissions are set with the oversight body at deployment.
 * A cell is true, false, or a short phrase where the permission is limited in scope.
 */
export type RoleId = 'duty' | 'head' | 'ministry' | 'auditor' | 'committee';
export const ROLES: { id: RoleId; name: string; who: string }[] = [
  { id: 'duty', name: L('Duty officer', 'الموظف المناوب'), who: L('Works the queue, decides cases and approves referrals', 'يتابع قائمة العمل ويبتّ في الملفات ويوافق على رفعها إلى هيئة النزاهة') },
  { id: 'head', name: L('Head of oversight', 'رئيس جهة الرقابة'), who: L('Directs the officers and signs referrals to the Commission of Integrity', 'يدير الموظفين ويوقّع رفع الملفات إلى هيئة النزاهة الاتحادية') },
  { id: 'ministry', name: L('Ministry user', 'مستخدم الوزارة'), who: L('Answers queries on its own tenders', 'يجيب عن الاستيضاحات الخاصة بمناقصات وزارته') },
  { id: 'auditor', name: L('Auditor', 'المدقّق'), who: L('Reads everything and changes nothing', 'يطّلع على كل شيء ولا يغيّر شيئاً') },
  { id: 'committee', name: L('Methodology committee', 'لجنة المنهجية'), who: L('Owns the indicators and thresholds', 'مسؤولة عن المؤشرات والعتبات') },
];
const ALL = L('All ministries', 'كل الوزارات');
export const PERMISSIONS: { cap: string; grants: (boolean | string)[] }[] = [
  { cap: L('Sees tenders and contracts of', 'يطّلع على مناقصات وعقود'), grants: [ALL, ALL, L('Own ministry only', 'وزارته فقط'), ALL, L('Indicator statistics only', 'إحصاءات المؤشرات فقط')] },
  { cap: L('Approves holds and letters to ministries', 'يوافق على التريّث ومخاطبة الوزارات'), grants: [true, true, false, false, false] },
  { cap: L('Approves a referral', 'يوافق على رفع الملف إلى هيئة النزاهة'), grants: [true, false, false, false, false] },
  { cap: L('Signs a referral and sends it to the Commission of Integrity', 'يوقّع رفع الملف ويرسله إلى هيئة النزاهة الاتحادية'), grants: [false, true, false, false, false] },
  { cap: L('Holds a payment', 'يقرّر التريّث بصرف معاملة'), grants: [true, true, false, false, false] },
  { cap: L('Proposes a threshold change', 'يقترح تغيير عتبة'), grants: [true, true, false, false, false] },
  { cap: L('Approves a threshold change', 'يصادق على تغيير عتبة'), grants: [false, false, false, false, true] },
  { cap: L('Reads the audit log', 'يطّلع على سجل التدقيق'), grants: [L('Own cases', 'ملفاته فقط'), true, false, true, L('Threshold changes', 'تغييرات العتبات')] },
];
/** Who sits on the committee that owns the thresholds. */
export const COMMITTEE = L('A chair named by the oversight body, two senior auditors, a legal adviser and the lead analyst. It takes no part in case work.', 'رئيس تسمّيه جهة الرقابة، ومدقّقان أقدمان، ومستشار قانوني، وكبير المحلّلين. ولا تشارك في العمل على الملفات.');
export const ROLE_RULES: string[] = [
  L('A referral is approved by the duty officer and signed by the head of oversight. Only then is it sent to the Commission of Integrity.', 'يوافق الموظف المناوب على رفع الملف، ويوقّعه رئيس جهة الرقابة، وبعدها فقط يُرسَل إلى هيئة النزاهة الاتحادية.'),
  L('Nobody approves their own proposal.', 'لا يصادق أحد على مقترح قدّمه بنفسه.'),
  L('An auditor reads every record and every log entry and can change none of them.', 'المدقّق يطّلع على كل سجل وكل قيد في سجل التدقيق ولا يستطيع تغيير أيٍّ منها.'),
  L('Illustrative. Accounts, roles and committee membership are set with the oversight body at deployment.', 'توضيحي. تُحدَّد الحسابات والأدوار وعضوية اللجنة مع جهة الرقابة عند التشغيل.'),
];

/** The text every hold, letter and referral rests on. Articles are deliberately left to the legal department. */
export const LEGAL = {
  heading: L('Legal basis', 'السند القانوني'),
  title: L('Instructions for the Implementation of Public Contracts No. 1 of 2025', 'تعليمات تنفيذ العقود العامة رقم (1) لسنة 2025'),
  issuer: L('Issued by the Ministry of Planning', 'صادرة عن وزارة التخطيط'),
  points: [
    L('The procurement terms used on screen follow the wording of the Instructions.', 'مصطلحات التعاقد المستخدمة على الشاشة تتبع صياغة التعليمات.'),
    L('The article relied on for each kind of action (a hold on signature, a letter to a ministry, a referral, a hold on payment) is set with the legal department at deployment and printed on the document that action issues.', 'المادة التي يستند إليها كل نوع من الإجراءات (التريّث بالتوقيع، مخاطبة الوزارة، الرفع إلى هيئة النزاهة، التريّث بالصرف) تُحدَّد مع الدائرة القانونية عند التشغيل وتُثبَّت في الكتاب الصادر بذلك الإجراء.'),
    L('No article numbers are shown in this demonstration.', 'لا تُعرض أرقام مواد في هذا العرض التجريبي.'),
  ],
};

/**
 * A sample of the access log: who opened or exported the records of one tender on one day. Initials only.
 * Every view, export and decision is logged in the same way.
 *
 * The day agrees with the case's audit trail (cases.ts, run start RUN_LEAD_MIN before the 10:48 clock): the award
 * recommendation and its evaluation report arrive at 10:10, the case opens at 10:12 and the price comparison is done
 * at 10:19. Every entry is at or before 10:48 and after the record it opens exists.
 */
export const ACCESS_LOG: { tender: string; day: string; rows: { at: string; who: string; role: RoleId; act: 'view' | 'export'; what: string }[] } = {
  tender: 'MOE-2026-T-0417',
  day: L('9 Dec 2026', '9 كانون الأول 2026'),
  rows: [
    // the tender was already on the worklist at 71 on tender-stage indicators
    { at: '08:12', who: L('R. A.', 'ر. ع.'), role: 'duty', act: 'view', what: L('Tender file', 'ملف المناقصة') },
    { at: '10:14', who: L('R. A.', 'ر. ع.'), role: 'duty', act: 'export', what: L('Evaluation report, PDF', 'محضر التحليل، PDF') },
    { at: '10:22', who: L('H. M.', 'ح. م.'), role: 'head', act: 'view', what: L('Case summary', 'خلاصة الملف') },
    { at: '10:27', who: L('S. K.', 'س. ك.'), role: 'ministry', act: 'view', what: L('Award recommendation on its tender', 'التوصية بالإحالة على مناقصة وزارته') },
    { at: '10:36', who: L('A. N.', 'ع. ن.'), role: 'auditor', act: 'view', what: L('Audit log of the case', 'سجل التدقيق للملف') },
    { at: '10:44', who: L('R. A.', 'ر. ع.'), role: 'duty', act: 'export', what: L('Bid comparison, spreadsheet', 'جدول مقارنة العطاءات') },
  ],
};
export const ACCESS_ACT = { view: L('Viewed', 'اطّلاع'), export: L('Exported', 'تصدير') };
/** How long the log is kept and who may delete it. Illustrative defaults, set with the oversight body at deployment. */
export const RETENTION: { k: string; v: string }[] = [
  { k: L('Kept for', 'مدة الحفظ'), v: L('10 years after the case is closed', '10 سنوات بعد غلق الملف') },
  { k: L('Who may delete', 'من يملك الحذف'), v: L('No one before the period ends. After it, the head of oversight, countersigned by an auditor.', 'لا أحد قبل انتهاء المدة. وبعدها رئيس جهة الرقابة بتوقيع مدقّق معه.') },
  { k: L('Entries', 'القيود'), v: L('Cannot be edited by anyone, the auditor included.', 'لا يملك أحد تعديلها، ولا المدقّق.') },
];
