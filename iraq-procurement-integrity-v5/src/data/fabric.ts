import { L } from '../lib/i18n';

/** How the platform would be built. Volumes are synthetic; the Google Cloud mapping is the proposed production path. */
export const PIPELINE: { n: string; name: string; what: string; metric: string; gcp: string }[] = [
  { n: '01', name: L('Ingest', 'الاستلام'), what: L('Notices, bids, awards, contracts and payments arrive from each ministry on their own cadence', 'الإعلانات والعطاءات والإحالات والعقود ومعاملات الصرف ترد من كل وزارة وفق وتيرتها'), metric: L('2.4M records / 30 d', '2.4 مليون سجل / 30 يوماً'), gcp: 'Pub/Sub · Datastream · Cloud Storage' },
  { n: '02', name: L('Read', 'القراءة'), what: L('Scanned tender documents become structured clauses, bills of quantities and committee rosters', 'وثائق المناقصات الممسوحة تتحول إلى فقرات وجداول كميات وقوائم لجان منظَّمة'), metric: L('41.3K documents / 30 d', '41.3 ألف وثيقة / 30 يوماً'), gcp: 'Document AI · Gemini' },
  { n: '03', name: L('Resolve', 'التوحيد'), what: L('Supplier names in Arabic and Latin script are matched to a single entity; Kurdish follows after evaluation', 'أسماء المجهّزين بالعربية واللاتينية تُطابَق على جهة واحدة، وتُضاف الكردية بعد التقييم'), metric: L('63K suppliers · 9.1K merged', '63 ألف مجهّز · 9.1 ألف مدموج'), gcp: 'BigQuery embeddings · Vector search · Custom matcher' },
  { n: '04', name: L('Link', 'الربط'), what: L('Owners, addresses, accounts, bids and awards joined into one graph', 'المالكون والعناوين والحسابات والعطاءات والإحالات في شبكة واحدة'), metric: L('1.9M relationships', '1.9 مليون علاقة'), gcp: 'Spanner Graph · BigQuery Graph' },
  { n: '05', name: L('Score', 'التقييم'), what: L('Indicators from rules, statistics, models and graph patterns are combined into one explained score', 'مؤشرات من القواعد والإحصاء والنماذج وأنماط الشبكة تُجمع في درجة واحدة مفسَّرة'), metric: L('2,140 tenders scored / 30 d', '2,140 مناقصة مقيَّمة / 30 يوماً'), gcp: 'BigQuery ML · Contribution analysis' },
  { n: '06', name: L('Reason and act', 'التحليل والإجراء'), what: L('Agents assemble the case and draft the paperwork; an officer approves every action', 'الوكلاء الآليون يجمعون الملف ويصوغون المخاطبات، والموظف المختص يوافق على كل إجراء'), metric: L('6 agents · 14 tools', '6 وكلاء · 14 أداة'), gcp: 'Gemini · Agent Development Kit · Agent Runtime' },
];

/** how far along each production path is on Google Cloud, as read in December 2026 */
export const AVAIL = { ga: L('Available', 'متاح'), preview: L('Preview', 'معاينة'), custom: L('Custom build', 'بناء خاص') };
export const LEDGER: { cap: string; here: string; live: boolean; path: string; avail: keyof typeof AVAIL }[] = [
  { cap: L('Interface and workflows', 'الواجهة ومسارات العمل'), here: L('Navigation, selection, approvals, Arabic and English throughout', 'التنقل والاختيار والموافقات، بالعربية والإنجليزية كاملتين'), live: true, path: 'Cloud Run · Identity-Aware Proxy', avail: 'ga' },
  { cap: L('Map of Iraq', 'خريطة العراق'), here: L('Night-lights imagery with real governorate boundaries and rivers, projected in the browser', 'صور الأضواء الليلية مع حدود المحافظات والأنهار الحقيقية، تُسقَط داخل المتصفح'), live: true, path: 'BigQuery geospatial · Google Maps Platform', avail: 'ga' },
  { cap: L('Network layout', 'رسم الشبكة'), here: L('Force-directed layout computed live from the sample graph', 'توزيع يُحسب مباشرة من بيانات الشبكة النموذجية'), live: true, path: 'Spanner Graph', avail: 'ga' },
  { cap: L('Tender, award and payment feeds', 'بيانات المناقصات والإحالات ومعاملات الصرف'), here: L('Sample records written for the demonstration', 'سجلات نموذجية أُعدّت للعرض'), live: false, path: 'Pub/Sub · Datastream · BigQuery', avail: 'ga' },
  { cap: L('Document reading', 'قراءة الوثائق'), here: L('One scripted page and three scripted clauses', 'صفحة واحدة وثلاث فقرات معدّة مسبقاً'), live: false, path: 'Document AI · Gemini', avail: 'ga' },
  { cap: L('Entity resolution', 'توحيد أسماء الجهات'), here: L('Name variants are authored, not matched', 'تهجئات الأسماء مكتوبة يدوياً لا مطابَقة آلياً'), live: false, path: 'BigQuery vector search · custom matcher', avail: 'custom' },
  { cap: L('Connected group detection', 'كشف المجموعات المرتبطة'), here: L('Groups are authored on the sample graph', 'المجموعات موضوعة يدوياً على الشبكة النموذجية'), live: false, path: 'Spanner Graph algorithms', avail: 'preview' },
  { cap: L('Risk scores and drivers', 'درجات الخطورة وأسبابها'), here: L('Authored figures, not model output', 'أرقام موضوعة يدوياً لا ناتج نماذج'), live: false, path: 'BigQuery ML, with its own explanations', avail: 'ga' },
  { cap: L('Change analysis', 'تحليل التغيّر'), here: L('Authored breakdown of the sample figures', 'تفصيل موضوع يدوياً للأرقام النموذجية'), live: false, path: 'BigQuery contribution analysis', avail: 'ga' },
  { cap: L('Scenario simulation', 'محاكاة السيناريوهات'), here: L('Illustrative model computed live in the browser', 'نموذج توضيحي يُحسب مباشرة داخل المتصفح'), live: true, path: 'Custom model · Cloud Run', avail: 'custom' },
  { cap: L('Payment screening', 'تدقيق معاملات الصرف'), here: L('Nine sample requests and four sample contracts, authored', 'تسع معاملات وأربعة عقود نموذجية موضوعة يدوياً'), live: false, path: 'BigQuery · Earth Engine', avail: 'custom' },
  { cap: L('Indicator thresholds', 'عتبات المؤشرات'), here: L('Illustrative back-test curve computed live in the browser', 'منحنى اختبار توضيحي يُحسب مباشرة داخل المتصفح'), live: true, path: 'Dataform · BigQuery', avail: 'ga' },
  { cap: L('Printed weekly brief', 'الموجز الأسبوعي المطبوع'), here: L('Laid out in the browser and printed by it', 'يُنسَّق داخل المتصفح ويُطبع منه'), live: true, path: 'Gemini · Cloud Run', avail: 'ga' },
  { cap: L('Assistant and agents', 'المساعد والوكلاء الآليون'), here: L('Scripted answers and a scripted run', 'إجابات وتشغيل معدّان مسبقاً'), live: false, path: 'Gemini · Agent Development Kit · Agent Runtime', avail: 'ga' },
];

const K = {
  proc: L('Procurement', 'التعاقدات'), docs: L('Documents', 'الوثائق'), ent: L('Entities', 'الجهات'), fin: L('Finance', 'المالية'), field: L('Field', 'الميدان'), market: L('Market', 'السوق'),
};
const C = {
  stream: L('Streaming', 'لحظي'), daily: L('Daily', 'يومي'), weekly: L('Weekly', 'أسبوعي'), monthly: L('Monthly', 'شهري'),
};
const EACH = L('Each ministry', 'كل وزارة');
export const SOURCES: { name: string; kind: string; cadence: string; owner: string; n: string }[] = [
  { name: L('Tender notices and bid records', 'إعلانات المناقصات وسجلات العطاءات'), kind: K.proc, cadence: C.stream, owner: EACH, n: L('18.4K tenders', '18.4 ألف مناقصة') },
  { name: L('Contract registers and amendments', 'سجلات العقود وملاحقها'), kind: K.proc, cadence: C.daily, owner: EACH, n: L('31.2K contracts', '31.2 ألف عقد') },
  { name: L('Tender documents and evaluation reports', 'وثائق المناقصات ومحاضر التحليل'), kind: K.docs, cadence: L('On publication', 'عند النشر'), owner: EACH, n: L('41.3K / 30 d', '41.3 ألف / 30 يوماً') },
  { name: L('Tender committee rosters', 'أوامر تشكيل اللجان'), kind: K.docs, cadence: L('On formation', 'عند التشكيل'), owner: EACH, n: L('2.9K committees', '2.9 ألف لجنة') },
  { name: L('Company registry', 'سجل الشركات'), kind: K.ent, cadence: C.daily, owner: L('Companies registrar', 'دائرة تسجيل الشركات'), n: L('63K suppliers', '63 ألف مجهّز') },
  { name: L('Debarred and suspended suppliers', 'الشركات المدرجة في القائمة السوداء والمعلّقة'), kind: K.ent, cadence: L('On change', 'عند التغيير'), owner: L('Planning', 'التخطيط'), n: L('412 entities', '412 جهة') },
  { name: L('Tax clearance', 'براءة الذمة الضريبية'), kind: K.ent, cadence: C.daily, owner: L('Tax authority', 'الهيئة العامة للضرائب'), n: L('58K files', '58 ألف ملف') },
  { name: L('Treasury payments', 'مدفوعات الخزينة'), kind: K.fin, cadence: C.daily, owner: L('Finance', 'المالية'), n: L('1.1M payments', '1.1 مليون معاملة صرف') },
  { name: L('Investment budget allocations', 'تخصيصات الموازنة الاستثمارية'), kind: K.fin, cadence: C.monthly, owner: L('Planning', 'التخطيط'), n: L('6.8K projects', '6.8 ألف مشروع') },
  { name: L('Customs declarations', 'التصاريح الكمركية'), kind: K.fin, cadence: C.daily, owner: L('Customs', 'الهيئة العامة للكمارك'), n: L('340K lines', '340 ألف فقرة') },
  { name: L('Satellite imagery of project sites', 'صور فضائية لمواقع المشاريع'), kind: K.field, cadence: C.monthly, owner: 'Earth Engine', n: L('1.2K sites', '1.2 ألف موقع') },
  { name: L('Reference prices and indices', 'الأسعار والمؤشرات المرجعية'), kind: K.market, cadence: C.weekly, owner: L('Public sources', 'مصادر علنية'), n: L('9.4K items', '9.4 ألف مادة') },
];

export const MODELS: { name: string; job: string; method: string; gcp: string; metric: string; value: string }[] = [
  { name: L('Price benchmark', 'السعر المرجعي'), job: L('Expected unit price for a scope, place and year', 'سعر الوحدة المتوقع بحسب نطاق العمل والمكان والسنة'), method: L('Boosted trees', 'أشجار معزَّزة'), gcp: 'BigQuery ML', metric: L('Median error', 'الخطأ الوسيط'), value: '6.8%' },
  { name: L('Bid pattern', 'نمط العطاءات'), job: L('Separates independent bids from coordinated ones', 'يميّز العطاءات المستقلة من المنسَّقة'), method: L('Classifier', 'مصنِّف'), gcp: 'BigQuery ML', metric: L('Precision at 100', 'الدقة عند أول 100'), value: '0.84' },
  { name: L('Entity match', 'مطابقة الجهات'), job: L('Same supplier across scripts and spellings', 'المجهّز نفسه على اختلاف الخطوط والتهجئات'), method: L('Embeddings', 'تمثيلات متجهة'), gcp: 'BigQuery vector search', metric: 'F1', value: '0.93' },
  { name: L('Clause reader', 'قارئ الفقرات'), job: L('Finds restrictive clauses in tender documents', 'يجد الفقرات المقيِّدة في وثائق المناقصات'), method: 'Gemini', gcp: 'Gemini Enterprise Agent Platform', metric: L('Reviewer agreement', 'توافق المراجعين'), value: '91%' },
  { name: L('Group detection', 'كشف المجموعات'), job: L('Groups of firms that bid together and win in turn', 'مجموعات شركات تتقدّم معاً وتفوز بالتناوب'), method: L('Community detection', 'كشف المجموعات'), gcp: L('Spanner Graph algorithms (Preview)', 'Spanner Graph algorithms (معاينة)'), metric: L('Groups confirmed', 'مجموعات مؤكَّدة'), value: L('7 of 9', '7 من 9') },
  { name: L('Site progress', 'تقدّم المواقع'), job: L('Built progress from imagery against payments', 'نسبة الإنجاز من الصور الفضائية مقابل المصروف'), method: L('Change detection', 'كشف التغيّر'), gcp: L('Earth Engine, custom analysis', 'Earth Engine، تحليل خاص'), metric: L('Sites covered', 'مواقع مشمولة'), value: L('1.2K', '1.2 ألف') },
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

export const GUARDRAILS: { title: string; text: string }[] = [
  { title: L('Review-only indicators', 'مؤشرات لأغراض المراجعة'), text: L('An indicator opens a review. Conclusions are reached by an officer.', 'المؤشر يفتح مراجعة، والاستنتاج يعود إلى الموظف المختص.') },
  { title: L('Officer approval', 'موافقة الموظف المختص'), text: L('Agents read, compare and draft. Letters, holds and referrals require approval by a named officer.', 'الوكلاء الآليون يقرأون ويقارنون ويصوغون. الكتب والتريّث وإحالة الملفات تتطلب موافقة موظف مسمّى.') },
  { title: L('Source traceability', 'الإسناد إلى المصدر'), text: L('Scores list their drivers. Answers cite the tender, clause or record they are based on.', 'الدرجات تُعرض مع أسبابها، والإجابات تذكر المناقصة أو الفقرة أو السجل الذي استندت إليه.') },
  { title: L('Audit trail', 'سجل التدقيق'), text: L('Every view, query and decision is logged.', 'كل اطلاع واستعلام وقرار يُدوَّن في سجل التدقيق.') },
];

/** Which record types each ministry sends, and in what state. Synthetic; this is the first thing a data owner asks. */
export type FeedState = 'ok' | 'late' | 'part' | 'none';
export const FEEDS = [L('Notices', 'الإعلانات'), L('Bids', 'العطاءات'), L('Documents', 'الوثائق'), L('Committees', 'اللجان'), L('Contracts', 'العقود'), L('Amendments', 'الملاحق')];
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
export const COVERAGE: { ministry: string; feeds: FeedState[]; lastMins: number }[] = [
  { ministry: 'moo', feeds: [o, o, o, o, o, o], lastMins: 8 },
  { ministry: 'moe', feeds: [o, o, o, o, o, l], lastMins: 12 },
  { ministry: 'moh', feeds: [o, o, o, l, o, o], lastMins: 35 },
  { ministry: 'mot', feeds: [o, o, p, o, o, l], lastMins: 180 },
  { ministry: 'mohe', feeds: [o, o, o, o, l, p], lastMins: 1500 },
  { ministry: 'mowr', feeds: [o, o, p, o, o, p], lastMins: 240 },
  { ministry: 'moch', feeds: [o, o, o, p, l, p], lastMins: 1440 },
  { ministry: 'motr', feeds: [o, o, l, o, o, x], lastMins: 95 },
  { ministry: 'moed', feeds: [o, o, p, p, l, x], lastMins: 4320 },
  { ministry: 'moc', feeds: [o, l, o, x, o, x], lastMins: 2880 },
  { ministry: 'moa', feeds: [o, o, l, x, p, x], lastMins: 5760 },
  { ministry: 'moim', feeds: [o, p, p, x, o, x], lastMins: 7200 },
];
export const coverageOf = (feeds: FeedState[]) => feeds.reduce((a, f) => a + WEIGHT[f], 0) / feeds.length;
export const COVERAGE_OVERALL = COVERAGE.reduce((a, c) => a + coverageOf(c.feeds), 0) / COVERAGE.length;
