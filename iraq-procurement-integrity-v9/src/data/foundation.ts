import { L } from '../lib/i18n';
import { OFFICER } from '../lib/session';
import { GCP, RING, T1162 } from './imaging';

/**
 * Synthetic. The Data page: the platform's data in BigQuery, in project iq-ndap-demo, region me-central1 (Doha).
 * How records arrive and where they go (the lineage, followed with the T-1162 specification and bid), the
 * datasets and tables with their schemas, the price query and its prepared result, one company matched across
 * six sources, and who may see what. Row counts agree with the sources in spend.ts: 18,420 tenders, 1.24 million
 * pages, 88,400 registrations matched into 63,000 companies, 2.1 million contract price lines. Query statistics
 * and log entries are prepared in advance; nothing is run.
 */

/* ───────────────────────── datasets and tables ───────────────────────── */

export type DatasetId = 'procurement' | 'registry' | 'documents' | 'supplier_graph';
export const DATASET_IDS: DatasetId[] = ['procurement', 'registry', 'documents', 'supplier_graph'];
export const DATASET_NOTE: Record<DatasetId, string> = {
  procurement: L('Tenders, bids, contracts, price lines and payments', 'المناقصات والعطاءات والعقود وفقرات الأسعار والصرف'),
  registry: L('Companies, the spellings matched to them, and the people who sign', 'الشركات والصيغ المطابقة لأسمائها والمخوَّلون بالتوقيع'),
  documents: L('Every page read, and every field read from it with its page and line', 'كل صفحة مقروءة، وكل حقل قُرئ منها مع رقم الصفحة والسطر'),
  supplier_graph: L('Companies, people, phones and addresses, and the links between them', 'الشركات والأشخاص والهواتف والعناوين والصلات بينها'),
};

/** a policy tag in Knowledge Catalog, and the masking it brings */
export type PolicyTag = 'personal.name' | 'personal.phone' | 'personal.national_id' | 'financial.account';
export type Column = { name: string; type: string; mode?: 'REQUIRED' | 'REPEATED'; note: string; tag?: PolicyTag };
export type Table = { id: string; dataset: DatasetId; rows: number; size: string; note: string; partition?: string; cluster?: string; graph?: boolean; cols: Column[] };

const c = (name: string, type: string, note: string, more: Partial<Column> = {}): Column => ({ name, type, note, ...more });

export const TABLES: Table[] = [
  {
    id: 'tenders', dataset: 'procurement', rows: 18_420, size: '46 MB', partition: 'notice_date', cluster: 'ministry_id',
    note: L('One row a tender, from notice to award', 'صف لكل مناقصة، من الإعلان إلى الإحالة'),
    cols: [
      c('tender_id', 'STRING', L('Tender number, e.g. MOH-2026-T-1162', 'رقم المناقصة، مثل MOH-2026-T-1162'), { mode: 'REQUIRED' }),
      c('ministry_id', 'STRING', L('Buying ministry; the row access policies filter on it', 'الوزارة المشترية؛ وعليها تُبنى سياسات الوصول إلى الصفوف'), { mode: 'REQUIRED' }),
      c('title_ar', 'STRING', L('Title in Arabic', 'العنوان بالعربية')),
      c('title_en', 'STRING', L('Title in English', 'العنوان بالإنجليزية')),
      c('method', 'STRING', L('Open, limited or direct', 'عامة أو محدودة أو مباشرة')),
      c('notice_date', 'DATE', L('Date of the notice', 'تاريخ الإعلان')),
      c('estimate_iqd', 'NUMERIC', L('The ministry’s estimate', 'الكلفة التخمينية للوزارة')),
      c('bids_received', 'INT64', L('Bids opened', 'العطاءات المفتوحة')),
      c('status', 'STRING', L('Stage of the tender', 'مرحلة المناقصة')),
    ],
  },
  {
    id: 'bids', dataset: 'procurement', rows: 41_800, size: '9 MB', cluster: 'tender_id',
    note: L('One row a bid opened', 'صف لكل عطاء مفتوح'),
    cols: [
      c('tender_id', 'STRING', L('Tender', 'المناقصة'), { mode: 'REQUIRED' }),
      c('company_id', 'STRING', L('The bidder, resolved in registry.companies', 'مقدّم العطاء، كما طوبق في registry.companies'), { mode: 'REQUIRED' }),
      c('bid_total_iqd', 'NUMERIC', L('Total as read from the price schedule', 'المجموع كما قُرئ من جدول الأسعار')),
      c('opened_date', 'DATE', L('Date the bids were opened', 'تاريخ فتح العطاءات')),
      c('outcome', 'STRING', L('Recommended, awarded or not', 'موصى به أو محال أو غير ذلك')),
      c('source_doc_id', 'STRING', L('The bid document in documents.files', 'وثيقة العطاء في documents.files')),
    ],
  },
  {
    id: 'bid_lines', dataset: 'procurement', rows: 585_200, size: '98 MB', partition: 'opened_date', cluster: 'item_code, tender_id',
    note: L('Each line of each price schedule, as read from the bid', 'كل فقرة من جدول أسعار كل عطاء، كما قُرئت من العطاء'),
    cols: [
      c('tender_id', 'STRING', L('Tender', 'المناقصة'), { mode: 'REQUIRED' }),
      c('company_id', 'STRING', L('Bidder', 'مقدّم العطاء'), { mode: 'REQUIRED' }),
      c('line_no', 'INT64', L('Line on the schedule', 'رقم الفقرة في الجدول')),
      c('item_code', 'STRING', L('Item, e.g. MRI-1.5T', 'المادة، مثل MRI-1.5T')),
      c('description_ar', 'STRING', L('Item as printed, in Arabic', 'المادة كما طُبعت بالعربية')),
      c('quantity', 'NUMERIC', L('Quantity', 'الكمية')),
      c('unit_price_iqd', 'NUMERIC', L('Unit price as bid, IQD', 'سعر الوحدة في العطاء بالدينار')),
      c('source_doc_id', 'STRING', L('Document it was read from', 'الوثيقة التي قُرئ منها')),
      c('source_page', 'INT64', L('Page', 'الصفحة')),
      c('source_line', 'INT64', L('Line', 'السطر')),
      c('confidence', 'FLOAT64', L('How sure the reading is', 'درجة الثقة بالقراءة')),
      c('opened_date', 'DATE', L('Partition', 'التقسيم')),
    ],
  },
  {
    id: 'contracts', dataset: 'procurement', rows: 9_860, size: '3 MB', cluster: 'ministry_id',
    note: L('Signed contracts', 'العقود الموقّعة'),
    cols: [
      c('contract_id', 'STRING', L('Contract number', 'رقم العقد'), { mode: 'REQUIRED' }),
      c('tender_id', 'STRING', L('Tender it came from', 'المناقصة التي نتج عنها')),
      c('company_id', 'STRING', L('Contractor or supplier', 'المتعاقد أو المجهّز')),
      c('ministry_id', 'STRING', L('Buying ministry', 'الوزارة المشترية')),
      c('value_iqd', 'NUMERIC', L('Contract value', 'قيمة العقد')),
      c('signed_date', 'DATE', L('Date signed', 'تاريخ التوقيع')),
    ],
  },
  {
    id: 'contract_lines', dataset: 'procurement', rows: 2_104_800, size: '412 MB', partition: 'award_date (month)', cluster: 'item_code',
    note: L('Unit prices from the bills of quantities of signed contracts since 2023', 'أسعار الوحدات من جداول كميات العقود الموقّعة منذ 2023'),
    cols: [
      c('contract_id', 'STRING', L('Contract', 'العقد'), { mode: 'REQUIRED' }),
      c('tender_id', 'STRING', L('Tender', 'المناقصة')),
      c('item_code', 'STRING', L('Item, e.g. CT-128', 'المادة، مثل CT-128')),
      c('quantity', 'NUMERIC', L('Quantity', 'الكمية')),
      c('unit_price_iqd', 'NUMERIC', L('Unit price as contracted', 'سعر الوحدة في العقد')),
      c('unit_price_iqd_adj', 'NUMERIC', L('Unit price adjusted to Dec 2026 and to the same configuration', 'سعر الوحدة معدّلاً إلى كانون الأول 2026 وإلى المواصفات نفسها')),
      c('award_date', 'DATE', L('Date of award; the partition', 'تاريخ الإحالة؛ وعليه التقسيم')),
      c('buyer_id', 'STRING', L('Buying directorate', 'الدائرة المشترية')),
    ],
  },
  {
    id: 'payments', dataset: 'procurement', rows: 61_300, size: '14 MB', partition: 'requested_date',
    note: L('Payment requests and releases', 'معاملات الصرف والإطلاقات'),
    cols: [
      c('request_id', 'STRING', L('Payment request', 'معاملة الصرف'), { mode: 'REQUIRED' }),
      c('contract_id', 'STRING', L('Contract', 'العقد')),
      c('amount_iqd', 'NUMERIC', L('Amount requested', 'المبلغ المطلوب')),
      c('requested_date', 'DATE', L('Date requested', 'تاريخ الطلب')),
      c('released_date', 'DATE', L('Date released', 'تاريخ الإطلاق')),
      c('payee_account', 'STRING', L('Account paid into', 'الحساب المستفيد'), { tag: 'financial.account' }),
    ],
  },
  {
    id: 'registrations', dataset: 'registry', rows: 88_400, size: '31 MB',
    note: L('Registrations as the company registry holds them', 'التسجيلات كما يحفظها سجل الشركات'),
    cols: [
      c('registration_no', 'STRING', L('Registry number', 'رقم التسجيل'), { mode: 'REQUIRED' }),
      c('name_ar', 'STRING', L('Name in Arabic', 'الاسم بالعربية')),
      c('name_en', 'STRING', L('Name in Latin script', 'الاسم بالحروف اللاتينية')),
      c('registered_date', 'DATE', L('Date registered', 'تاريخ التسجيل')),
      c('address', 'STRING', L('Registered address', 'العنوان المسجّل')),
      c('phone', 'STRING', L('Registered phone', 'الهاتف المسجّل'), { tag: 'personal.phone' }),
    ],
  },
  {
    id: 'companies', dataset: 'registry', rows: 63_000, size: '18 MB', cluster: 'company_id',
    note: L('One row a company, after matching', 'صف لكل شركة بعد المطابقة'),
    cols: [
      c('company_id', 'STRING', L('One id across every source', 'معرّف واحد في كل المصادر'), { mode: 'REQUIRED' }),
      c('name_ar', 'STRING', L('Name in Arabic, as registered', 'الاسم بالعربية كما سُجّل')),
      c('name_en', 'STRING', L('Name in Latin script', 'الاسم بالحروف اللاتينية')),
      c('registry_no', 'STRING', L('Registry number', 'رقم التسجيل')),
      c('tax_no', 'STRING', L('Tax number', 'الرقم الضريبي')),
      c('city', 'STRING', L('City', 'المدينة')),
    ],
  },
  {
    id: 'company_aliases', dataset: 'registry', rows: 151_700, size: '22 MB', cluster: 'company_id',
    note: L('Every spelling of a company seen in any source, with what matched it', 'كل صيغة لاسم شركة وردت في أي مصدر، مع ما طابقها'),
    cols: [
      c('company_id', 'STRING', L('The company it was matched to', 'الشركة التي طوبقت معها'), { mode: 'REQUIRED' }),
      c('alias', 'STRING', L('The name as the source spells it', 'الاسم كما يكتبه المصدر')),
      c('source', 'STRING', L('Where it was seen', 'المصدر الذي ورد فيه')),
      c('matched_on', 'STRING', L('Identifiers shared with the registry record', 'المعرّفات المشتركة مع سجل الشركة'), { mode: 'REPEATED' }),
      c('score', 'FLOAT64', L('Match score', 'درجة المطابقة')),
      c('decided_by', 'STRING', L('Automatic, or the person who confirmed it', 'تلقائياً، أو الموظف الذي أكّدها')),
    ],
  },
  {
    id: 'people', dataset: 'registry', rows: 71_300, size: '12 MB',
    note: L('Owners, directors and signatories', 'المالكون والمدراء المفوّضون والمخوَّلون بالتوقيع'),
    cols: [
      c('person_id', 'STRING', L('Person', 'الشخص'), { mode: 'REQUIRED' }),
      c('name', 'STRING', L('Full name', 'الاسم الكامل'), { tag: 'personal.name' }),
      c('national_id', 'STRING', L('National ID number', 'رقم البطاقة الوطنية'), { tag: 'personal.national_id' }),
      c('phone', 'STRING', L('Phone', 'الهاتف'), { tag: 'personal.phone' }),
      c('company_id', 'STRING', L('Company', 'الشركة')),
      c('role', 'STRING', L('Owner, director or signatory', 'مالك أو مدير مفوّض أو مخوَّل بالتوقيع')),
    ],
  },
  {
    id: 'debarments', dataset: 'registry', rows: 2_940, size: '1 MB',
    note: L('Firms barred from public contracts', 'الشركات الممنوعة من العقود العامة'),
    cols: [
      c('company_id', 'STRING', L('Company, where matched', 'الشركة، إن طوبقت')),
      c('name_as_listed', 'STRING', L('Name as the list spells it', 'الاسم كما تكتبه القائمة')),
      c('list', 'STRING', L('National or international list', 'قائمة وطنية أو دولية')),
      c('from_date', 'DATE', L('Barred from', 'تاريخ بدء المنع')),
    ],
  },
  {
    id: 'files', dataset: 'documents', rows: 186_200, size: '64 MB',
    note: L('One row a document, with where its scan is kept', 'صف لكل وثيقة، مع مكان حفظ نسختها الممسوحة'),
    cols: [
      c('doc_id', 'STRING', L('Document', 'الوثيقة'), { mode: 'REQUIRED' }),
      c('tender_id', 'STRING', L('Tender or contract it belongs to', 'المناقصة أو العقد الذي تعود إليه')),
      c('kind', 'STRING', L('Specification, bid, minutes, report…', 'دفتر مواصفات، عطاء، محضر، تقرير…')),
      c('languages', 'STRING', L('Arabic, English or both', 'العربية أو الإنجليزية أو كلتاهما'), { mode: 'REPEATED' }),
      c('pages', 'INT64', L('Pages', 'عدد الصفحات')),
      c('gcs_uri', 'STRING', L('The scan in Cloud Storage', 'النسخة الممسوحة في Cloud Storage')),
    ],
  },
  {
    id: 'pages', dataset: 'documents', rows: 1_240_000, size: '27.4 GB', partition: 'read_at (day)', cluster: 'doc_id',
    note: L('Every page read: its text and its layout', 'كل صفحة مقروءة: نصها وتخطيطها'),
    cols: [
      c('doc_id', 'STRING', L('Document', 'الوثيقة'), { mode: 'REQUIRED' }),
      c('page_no', 'INT64', L('Page', 'الصفحة'), { mode: 'REQUIRED' }),
      c('text', 'STRING', L('Text as read, in reading order', 'النص كما قُرئ، بترتيب القراءة')),
      c('layout', 'JSON', L('Blocks, lines and tables found on the page', 'الكتل والأسطر والجداول التي وُجدت في الصفحة')),
      c('language', 'STRING', L('Language of the page', 'لغة الصفحة')),
      c('read_at', 'TIMESTAMP', L('When it was read', 'وقت القراءة')),
    ],
  },
  {
    id: 'fields', dataset: 'documents', rows: 8_912_000, size: '2.3 GB', partition: 'read_at (day)', cluster: 'doc_id',
    note: L('Every field read, with the page and lines it came from', 'كل حقل مقروء، مع الصفحة والأسطر التي جاء منها'),
    cols: [
      c('doc_id', 'STRING', L('Document', 'الوثيقة'), { mode: 'REQUIRED' }),
      c('page_no', 'INT64', L('Page', 'الصفحة')),
      c('line_from', 'INT64', L('First line', 'السطر الأول')),
      c('line_to', 'INT64', L('Last line', 'السطر الأخير')),
      c('field', 'STRING', L('Field in the schema', 'الحقل في المخطط')),
      c('value_text', 'STRING', L('As printed', 'كما طُبع')),
      c('value', 'JSON', L('Typed value', 'القيمة بنوعها')),
      c('confidence', 'FLOAT64', L('How sure the reading is', 'درجة الثقة بالقراءة')),
      c('review', 'STRING', L('“person” below 0.80', '«موظف» إذا كانت دون 0.80')),
      c('read_at', 'TIMESTAMP', L('Partition', 'التقسيم')),
    ],
  },
  {
    id: 'nodes', dataset: 'supplier_graph', rows: 214_900, size: '19 MB', graph: true,
    note: L('Companies, people, phones, addresses and tenders', 'الشركات والأشخاص والهواتف والعناوين والمناقصات'),
    cols: [
      c('node_id', 'STRING', L('Node', 'العقدة'), { mode: 'REQUIRED' }),
      c('kind', 'STRING', L('Company, person, phone, address or tender', 'شركة أو شخص أو هاتف أو عنوان أو مناقصة')),
      c('label', 'STRING', L('Name; people by initials', 'الاسم؛ والأشخاص بالأحرف الأولى')),
    ],
  },
  {
    id: 'edges', dataset: 'supplier_graph', rows: 486_300, size: '41 MB', graph: true,
    note: L('Who signs for whom, who shares a phone, who bid on what', 'من يوقّع عن من، ومن يشترك في هاتف، ومن تقدّم إلى أي مناقصة'),
    cols: [
      c('src', 'STRING', L('From', 'من'), { mode: 'REQUIRED' }),
      c('dst', 'STRING', L('To', 'إلى'), { mode: 'REQUIRED' }),
      c('kind', 'STRING', L('signs_for, shares_phone, bid_on, won', 'signs_for، shares_phone، bid_on، won')),
      c('source_table', 'STRING', L('Table the link was read from', 'الجدول الذي قُرئت منه الصلة')),
    ],
  },
];

export const TOTAL_ROWS = TABLES.reduce((a, t) => a + t.rows, 0); // 14,238,120
export const tableById = (id: string) => TABLES.find((t) => t.id === id);

/** the query in imaging.ts, as it ran: the result and the job, prepared in advance */
export const PRICE_RESULT = [
  { item_code: 'MRI-1.5T', quantity: 6, bid_price: 5.9, median_price: 4.05, pct_above: 46, contracts: 7 },
  { item_code: 'CT-128', quantity: 6, bid_price: 2.85, median_price: 2.05, pct_above: 39, contracts: 7 },
];
export const PRICE_JOB = {
  id: 'bquxjob_6c1e2f04_19a3f7b2c51',
  by: L('Agents’ service account, for PA-1162-01', 'حساب خدمة الوكلاء، للتقييم PA-1162-01'),
  at: L('Today 06:12:08', 'اليوم 06:12:08'),
  location: GCP.region,
  processed: '18.6 MB',
  billed: '20 MB',
  duration: L('0.9 s', '0.9 ثانية'),
  slot: L('4.1 s', '4.1 ثانية'),
  partitions: L('36 of 48 partitions read', 'قُرئ 36 تقسيماً من 48'),
};
/** the tables the price query reads */
export const QUERY_TABLES = ['bid_lines', 'contract_lines'];

/* ───────────────────────── lineage ───────────────────────── */

export type StageId = 'sources' | 'storage' | 'reading' | 'warehouse' | 'serving' | 'app';
export const STAGE_IDS: StageId[] = ['sources', 'storage', 'reading', 'warehouse', 'serving', 'app'];
export type NodeId =
  | 'src-tenders' | 'src-docs' | 'src-registry' | 'src-prices' | 'src-more'
  | 'gcs-scans' | 'gcs-exports'
  | 'docai' | 'gemini'
  | 'bq-procurement' | 'bq-registry' | 'bq-documents' | 'bq-graph'
  | 'caapi' | 'adk' | 'views'
  | 'app-tenders' | 'app-suppliers' | 'app-documents' | 'app-ask' | 'app-agents';

export type LineageCard = { stage: StageId; product?: string; state?: 'prepared' | 'simulated' | 'proposed'; note?: string; rows: { id: NodeId; label: string; sub?: string; mono?: boolean }[] };

const dsRows = (d: DatasetId) => {
  const ts = TABLES.filter((t) => t.dataset === d);
  const n = ts.reduce((a, t) => a + t.rows, 0);
  const rows = n >= 1e6 ? L(`${(n / 1e6).toFixed(1)} M rows`, `${(n / 1e6).toFixed(1)} مليون صف`) : L(`${Math.round(n / 1e3)} K rows`, `${Math.round(n / 1e3)} ألف صف`);
  return L(`${ts.length} tables · ${rows}`, `${ts.length === 2 ? 'جدولان' : `${ts.length} جداول`} · ${rows}`);
};

export const LINEAGE: LineageCard[] = [
  {
    stage: 'sources',
    rows: [
      { id: 'src-tenders', label: L('Tender announcements and awards', 'إعلانات المناقصات والإحالات'), sub: L('18,420 tenders · hourly', '18,420 مناقصة · كل ساعة') },
      { id: 'src-docs', label: L('Tender and contract documents', 'وثائق المناقصات والعقود'), sub: L('1.24 M pages · as filed', '1.24 مليون صفحة · عند الإيداع') },
      { id: 'src-registry', label: L('Company registry', 'سجل الشركات'), sub: L('88,400 registrations · weekly', '88,400 تسجيل · أسبوعياً') },
      { id: 'src-prices', label: L('Contract price lines', 'فقرات أسعار العقود'), sub: L('2.1 M lines · as filed', '2.1 مليون فقرة · عند الإيداع') },
      { id: 'src-more', label: L('6 more systems', '6 أنظمة أخرى'), sub: L('Budget, projects, payments and more', 'الموازنة والمشاريع والصرف وغيرها') },
    ],
  },
  {
    stage: 'storage', product: 'Cloud Storage', state: 'proposed', note: L('A copy of each source, in me-central1', 'نسخة من كل مصدر في me-central1'),
    rows: [
      { id: 'gcs-scans', label: L('Scans', 'النسخ الممسوحة'), sub: '…-landing/scans', mono: true },
      { id: 'gcs-exports', label: L('System exports', 'مستخرجات الأنظمة'), sub: '…-landing/exports', mono: true },
    ],
  },
  {
    stage: 'reading', product: 'Document AI', state: 'prepared',
    rows: [{ id: 'docai', label: L('OCR and layout', 'التعرّف الضوئي والتخطيط'), sub: L('Lines, tables, handwriting', 'الأسطر والجداول والكتابة اليدوية') }],
  },
  {
    stage: 'reading', product: 'Gemini', state: 'prepared',
    rows: [{ id: 'gemini', label: L('Extraction and comparison', 'الاستخراج والمقارنة'), sub: L('Fields with page and line', 'حقول مع الصفحة والسطر') }],
  },
  {
    stage: 'warehouse', product: 'BigQuery', state: 'prepared', note: `${GCP.project} · ${GCP.region}`,
    rows: DATASET_IDS.map((d) => ({ id: `bq-${d === 'supplier_graph' ? 'graph' : d}` as NodeId, label: d, sub: dsRows(d), mono: true })),
  },
  {
    stage: 'serving', product: 'Conversational Analytics API', state: 'prepared',
    rows: [{ id: 'caapi', label: L('Questions in Arabic and English', 'أسئلة بالعربية والإنجليزية') }],
  },
  {
    stage: 'serving', product: 'ADK', state: 'simulated',
    rows: [{ id: 'adk', label: L('Agents that cite their sources', 'وكلاء يستشهدون بمصادرهم') }],
  },
  {
    stage: 'serving', product: 'BigQuery', state: 'prepared',
    rows: [{ id: 'views', label: L('Authorised views for the pages', 'عروض مخوَّلة للصفحات') }],
  },
  {
    stage: 'app', product: 'Cloud Run', state: 'proposed',
    rows: [
      { id: 'app-tenders', label: L('Tenders', 'المناقصات') },
      { id: 'app-suppliers', label: L('Suppliers', 'المجهّزون') },
      { id: 'app-documents', label: L('Documents', 'الوثائق') },
      { id: 'app-ask', label: L('Ask', 'اسأل') },
      { id: 'app-agents', label: L('Agents', 'الوكلاء') },
    ],
  },
];

/** the links drawn faintly between the stages */
export const LINKS: [NodeId, NodeId][] = [
  ['src-tenders', 'gcs-exports'], ['src-registry', 'gcs-exports'], ['src-prices', 'gcs-exports'], ['src-more', 'gcs-exports'], ['src-docs', 'gcs-scans'],
  ['gcs-scans', 'docai'], ['docai', 'gemini'], ['gcs-exports', 'bq-procurement'], ['gcs-exports', 'bq-registry'],
  ['gemini', 'bq-documents'], ['gemini', 'bq-procurement'],
  ['bq-procurement', 'caapi'], ['bq-documents', 'caapi'], ['bq-registry', 'caapi'],
  ['bq-procurement', 'adk'], ['bq-documents', 'adk'], ['bq-graph', 'adk'],
  ['bq-procurement', 'views'], ['bq-documents', 'views'], ['bq-graph', 'views'],
  ['caapi', 'app-ask'], ['adk', 'app-agents'], ['views', 'app-tenders'], ['views', 'app-suppliers'], ['views', 'app-documents'],
];

export type TraceId = 'spec' | 'bid';
export type TraceStep = { stage: StageId; text: string; code?: string; link?: { label: string; tab: 'documents' | 'data' | 'tender' | 'ask' | 'agents'; id?: string; sub?: string } };
export const TRACES: Record<TraceId, { label: string; path: [NodeId, NodeId][]; steps: TraceStep[] }> = {
  spec: {
    label: L('Follow the specification', 'تتبّع دفتر المواصفات'),
    path: [['src-docs', 'gcs-scans'], ['gcs-scans', 'docai'], ['docai', 'gemini'], ['gemini', 'bq-documents'], ['bq-documents', 'views'], ['views', 'app-documents'], ['bq-documents', 'adk'], ['adk', 'app-agents'], ['bq-documents', 'caapi'], ['caapi', 'app-ask']],
    steps: [
      { stage: 'sources', text: L('Specification, volume 2: scanned, 64 pages, filed 12 Oct', 'دفتر المواصفات، الجزء الثاني: ممسوح، 64 صفحة، أُودع في 12 تشرين الأول') },
      { stage: 'storage', text: L('Kept as filed', 'محفوظ كما أُودع'), code: 'spec-vol2.pdf' },
      { stage: 'reading', text: L('Clause 2.4 on page 23 read into 7 fields, each with its lines', 'قراءة الفقرة 2.4 في الصفحة 23 إلى 7 حقول، لكل منها أسطره'), link: { label: L('See the page', 'عرض الصفحة'), tab: 'documents', id: 'spec' } },
      { stage: 'warehouse', text: L('7 rows, with page and line', '7 صفوف، مع الصفحة والسطر'), code: 'documents.fields' },
      { stage: 'serving', text: L('Set against the four datasheets; cited in PA-1162-01', 'مقارنتها بالنشرات الفنية الأربع؛ ويُستشهد بها في PA-1162-01') },
      { stage: 'app', text: L('Only Model A meets clause 2.4', 'لا يستوفي الفقرة 2.4 إلا الطراز A'), link: { label: L('Open the comparison', 'فتح المقارنة'), tab: 'documents', id: 'compare' } },
    ],
  },
  bid: {
    label: L('Follow the bid', 'تتبّع العطاء'),
    path: [['src-docs', 'gcs-scans'], ['gcs-scans', 'docai'], ['docai', 'gemini'], ['gemini', 'bq-procurement'], ['bq-procurement', 'views'], ['views', 'app-tenders'], ['bq-procurement', 'caapi'], ['caapi', 'app-ask'], ['bq-procurement', 'adk'], ['adk', 'app-agents']],
    steps: [
      { stage: 'sources', text: L('Bid, Lamassu: scanned, 38 pages, opened 2 Nov', 'عطاء لاماسو: ممسوح، 38 صفحة، فُتح في 2 تشرين الثاني') },
      { stage: 'storage', text: L('Kept as filed', 'محفوظ كما أُودع'), code: 'bid-lamassu.pdf' },
      { stage: 'reading', text: L('The price table on page 31 read into 5 lines; the total checked', 'قراءة جدول الأسعار في الصفحة 31 إلى 5 فقرات، مع تدقيق المجموع'), link: { label: L('See the page', 'عرض الصفحة'), tab: 'documents', id: 'bid' } },
      { stage: 'warehouse', text: L('5 rows, joined to 2.1 M contract lines', '5 صفوف تُربط بـ2.1 مليون فقرة عقود'), code: 'procurement.bid_lines', link: { label: L('See the query', 'عرض الاستعلام'), tab: 'data', id: 'tables' } },
      { stage: 'serving', text: L('Ask and the price agent read the same rows and the same query', 'يقرأ «اسأل» ووكيل الأسعار الصفوف نفسها والاستعلام نفسه') },
      { stage: 'app', text: L('MRI +46%, CT +39%; the bid 42% above comparable contracts', 'الرنين +46% والمفراس +39%؛ والعطاء أعلى من العقود المماثلة بنسبة 42%'), link: { label: L('Open the tender file', 'فتح ملف المناقصة'), tab: 'tender', id: T1162.id } },
    ],
  },
};

/* ───────────────────────── record matching ───────────────────────── */

export type MatchKey = 'reg' | 'tax' | 'addr' | 'phone';
export const MATCH_KEYS: { id: MatchKey; label: string; value: string }[] = [
  { id: 'reg', label: L('Registry number', 'رقم التسجيل'), value: '2015-B-04417' },
  { id: 'tax', label: L('Tax number', 'الرقم الضريبي'), value: '••• 3318' },
  { id: 'addr', label: L('Address', 'العنوان'), value: L('Karrada, Baghdad', 'الكرادة، بغداد') },
  { id: 'phone', label: L('Phone', 'الهاتف'), value: RING.phone },
];
/** for each spelling in SPELLINGS, in order: the identifiers it carries, the name once normalised, and how alike it reads */
export const SPELL_MATCH: { keys: MatchKey[]; norm: string; sim: number }[] = [
  { keys: ['reg', 'tax', 'addr', 'phone'], norm: 'لاماسو انظمه طبيه', sim: 1 },
  { keys: ['tax'], norm: 'lamassu medical systems', sim: 0.98 },
  { keys: ['reg'], norm: 'lamassu medical systems', sim: 0.98 },
  { keys: ['tax', 'addr'], norm: 'لاماسو انظمه طبيه', sim: 1 },
  { keys: ['addr', 'phone'], norm: 'lamasu medical systems', sim: 0.93 },
  { keys: ['tax'], norm: 'lammasu medical', sim: 0.86 },
];
export const COMPANY_ID = 'CO-2015-B-04417';
export const MATCH_WEEK = { matched: 1_120, toPerson: 14, registrations: 88_400, companies: 63_000 };
/** scores at or above merge on their own; between, a person confirms; below, the records stay apart */
export const MERGE_AT = 0.95;
export const PERSON_FROM = 0.8;

/* ───────────────────────── access and audit ───────────────────────── */

export type RoleId = 'minister' | 'planning' | 'analyst' | 'auditor' | 'agents';
export type Role = { id: RoleId; name: string; principal: string; iam: string[]; rows: string; personal: string; you?: boolean };
export const ROLES: Role[] = [
  { id: 'analyst', name: L('Analysts', 'المحللون'), principal: 'group:analysts@ndap.example', iam: ['roles/bigquery.dataViewer', 'roles/bigquery.jobUser', 'roles/bigquerydatapolicy.maskedReader'], rows: L('All ministries', 'كل الوزارات'), personal: L('Initials and last digits', 'الأحرف الأولى وآخر الأرقام'), you: true },
  { id: 'planning', name: L('Planning unit, Ministry of Health', 'قسم التخطيط، وزارة الصحة'), principal: 'group:planning-moh@ndap.example', iam: ['roles/bigquery.dataViewer', 'roles/bigquery.jobUser', 'roles/bigquerydatapolicy.maskedReader'], rows: L('Ministry of Health only', 'وزارة الصحة فقط'), personal: L('Initials and last digits; no accounts', 'الأحرف الأولى وآخر الأرقام؛ دون الحسابات') },
  { id: 'auditor', name: L('Auditors', 'المدققون'), principal: 'group:auditors@ndap.example', iam: ['roles/bigquery.dataViewer', 'roles/bigquerydatapolicy.maskedReader', 'roles/logging.privateLogViewer'], rows: L('All ministries, and the log', 'كل الوزارات، والسجل'), personal: L('Initials and last digits', 'الأحرف الأولى وآخر الأرقام') },
  { id: 'agents', name: L('Agents, service account', 'الوكلاء، حساب خدمة'), principal: 'agents@iq-ndap-demo.iam.gserviceaccount.com', iam: ['roles/bigquery.dataViewer', 'roles/bigquery.jobUser', 'roles/bigquerydatapolicy.maskedReader'], rows: L('All ministries, read only', 'كل الوزارات، قراءة فقط'), personal: L('Initials and last digits; no accounts', 'الأحرف الأولى وآخر الأرقام؛ دون الحسابات') },
  { id: 'minister', name: L('Minister’s office', 'مكتب الوزير'), principal: 'group:ministers-office@ndap.example', iam: ['roles/bigquery.dataViewer'], rows: L('National totals only', 'المجاميع الوطنية فقط'), personal: L('None', 'لا شيء') },
];

/** award parties, as BigQuery returns them before any policy: the preview masks and filters them per role */
export const PARTIES: { tender: string; ministry: 'moh' | 'moe' | 'mohe'; ministryName: string; supplier: string; signatory: string; phone: string; account: string }[] = [
  { tender: T1162.short, ministry: 'moh', ministryName: L('Health', 'الصحة'), supplier: T1162.bidderName, signatory: RING.signatory, phone: '1180', account: '3307' },
  { tender: 'T-0644', ministry: 'moh', ministryName: L('Health', 'الصحة'), supplier: T1162.bidderName, signatory: RING.signatory, phone: '1180', account: '3307' },
  { tender: 'T-0871', ministry: 'moh', ministryName: L('Health', 'الصحة'), supplier: L('Nimrud Scientific Supplies', 'نمرود للتجهيزات العلمية'), signatory: RING.signatory, phone: '1180', account: '5521' },
  { tender: 'T-0417', ministry: 'moe', ministryName: L('Electricity', 'الكهرباء'), supplier: L('Zaqurah Power Engineering', 'زقورة لهندسة الطاقة'), signatory: L('H. J. A.', 'ح. ج. ع.'), phone: '2093', account: '7710' },
  { tender: 'T-0127', ministry: 'mohe', ministryName: L('Higher Education', 'التعليم العالي'), supplier: L('Dar Al-Kufa Construction', 'دار الكوفة للمقاولات'), signatory: L('A. K. M.', 'ع. ك. م.'), phone: '6408', account: '1942' },
];

export const POLICY_TAGS: { tag: PolicyTag; rule: string; cols: string }[] = [
  { tag: 'personal.name', rule: L('Initials only', 'الأحرف الأولى فقط'), cols: 'registry.people.name' },
  { tag: 'personal.phone', rule: L('Last four digits', 'آخر أربعة أرقام'), cols: 'registry.people.phone' },
  { tag: 'financial.account', rule: L('Last four digits', 'آخر أربعة أرقام'), cols: 'procurement.payments.payee_account' },
  { tag: 'personal.national_id', rule: L('Nullified', 'تُستبدل بقيمة فارغة'), cols: 'registry.people.national_id' },
];

export const ROW_POLICY_SQL = `-- One policy for each of the 12 ministries
CREATE ROW ACCESS POLICY ministry_health
ON \`iq-ndap-demo.procurement.tenders\`
GRANT TO ('group:planning-moh@ndap.example')
FILTER USING (ministry_id = 'moh');`;

export const PARTIES_SQL = `SELECT tender_id, ministry, supplier,
       signatory, phone, payee_account
FROM \`iq-ndap-demo.procurement.v_award_parties\`
LIMIT 5;`;

/** this morning's entries in Cloud Audit Logs, before the demo clock (10:48) */
export type AuditEntry = { t: string; who: string; whoNote?: string; method: string; resource: string; note: string; denied?: boolean };
export const AUDIT: AuditEntry[] = [
  { t: '10:33:47', who: L('Minister’s office', 'مكتب الوزير'), method: 'jobservice.insert', resource: 'procurement.v_award_parties', note: L('Denied: no row access; aggregate views only', 'مرفوض: لا وصول إلى الصفوف؛ العروض الإجمالية فقط'), denied: true },
  { t: '10:21:03', who: L('Auditors', 'المدققون'), method: 'logging.entries.list', resource: 'cloudaudit.googleapis.com', note: L('214 entries read', 'قراءة 214 قيداً') },
  { t: '09:47:55', who: `${OFFICER.name}`, whoNote: L('you', 'أنت'), method: 'jobservice.insert', resource: 'registry.people', note: L('3 columns masked by policy tags', 'إخفاء 3 أعمدة وفق وسوم السياسة') },
  { t: '09:15:12', who: L('Planning unit, Health', 'قسم التخطيط، الصحة'), method: 'jobservice.insert', resource: 'procurement.tenders', note: L('Row policy ministry_health: 1,412 rows', 'سياسة الصفوف ministry_health: 1,412 صفاً') },
  { t: '08:52:40', who: `${OFFICER.name}`, whoNote: L('you, through Ask', 'أنت، عبر «اسأل»'), method: 'jobservice.insert', resource: 'procurement.bid_lines', note: L('Conversational Analytics API · 2 rows', 'Conversational Analytics API · صفّان') },
  { t: '06:12:08', who: L('Agents', 'الوكلاء'), method: 'jobservice.insert', resource: 'procurement.contract_lines', note: L('Price query for PA-1162-01 · 18.6 MB', 'استعلام الأسعار للتقييم PA-1162-01 · 18.6 ميغابايت') },
  { t: '06:04:31', who: L('Loader', 'أداة التحميل'), method: 'tabledata.insertAll', resource: 'procurement.bid_lines', note: L('+5 rows from the T-1162 bid', '+5 صفوف من عطاء المناقصة T-1162') },
  { t: '06:04:31', who: L('Loader', 'أداة التحميل'), method: 'tabledata.insertAll', resource: 'documents.fields', note: L('+17 rows; 2 for a person to confirm', '+17 صفاً؛ اثنان منها بحاجة إلى تأكيد موظف') },
  { t: '06:00:14', who: L('Loader', 'أداة التحميل'), method: 'jobservice.insert', resource: 'registry.registrations', note: L('+1,120 rows loaded', 'تحميل 1,120 صفاً') },
];

/* ───────────────────────── retained for the old storyline ───────────────────────── */

/**
 * Kept only because data/story.ts and data/agentrun.ts still import them; no page of the Data or Documents area
 * shows them. Remove with those files.
 */
export type BoxId = 'contract' | 'project' | 'contractor' | 'certno' | 'date' | 'period' | 'items' | 'item-0' | 'item-1' | 'item-2' | 'item-3' | 'total' | 'due' | 'received' | 'signature' | 'stamp';
export type CertLine = { desc: string; gloss: string; unit: string; qty: number; price: number; conf: number };
export const CERT_LINES: CertLine[] = [
  { desc: 'منظومة ري محوري', gloss: L('Centre-pivot irrigation unit', 'منظومة ري محوري'), unit: 'عدد', qty: 33, price: 158_000_000, conf: 0.99 },
  { desc: 'خط ناقل رئيسي PVC قطر 315 ملم', gloss: L('Main PVC line, 315 mm', 'خط ناقل رئيسي 315 ملم'), unit: 'م.ط', qty: 10_150, price: 42_000, conf: 0.97 },
  { desc: 'مضخة غاطسة مع لوحة سيطرة', gloss: L('Submersible pump with control panel', 'مضخة غاطسة مع لوحة سيطرة'), unit: 'عدد', qty: 31, price: 21_500_000, conf: 0.98 },
  { desc: 'قواعد خرسانية للمنظومات', gloss: L('Concrete bases', 'قواعد خرسانية'), unit: 'م³', qty: 396, price: 185_000, conf: 0.96 },
];
export const CERT_TOTAL = CERT_LINES.reduce((a, l) => a + l.qty * l.price, 0); // 6,380,060,000
export const CERT_DUE = 900_000_000;
export type DocField = { id: BoxId; label: string; read: string; norm?: string; conf: number; hand?: boolean };
export const DOC_FIELDS: DocField[] = [
  { id: 'total', label: L('Total to date', 'المجموع لغاية تاريخه'), read: '6,380,060,000', norm: L('IQD 6.38 bn · 68% of the contract', '6.38 مليار د.ع · 68% من العقد'), conf: 0.98 },
  { id: 'received', label: L('Received by accounts, handwritten', 'تاريخ الورود، بخط اليد'), read: 'وردنا 2/12', norm: L('2 Dec 2026, or 7 Dec', '2 كانون الأول 2026، أو 7 كانون الأول'), conf: 0.61, hand: true },
  { id: 'signature', label: L('Signature', 'التوقيع'), read: L('Present', 'موجود'), norm: L('Resident engineer M. T.', 'المهندس المقيم م. ت.'), conf: 0.99 },
  { id: 'stamp', label: L('Stamp', 'الختم'), read: L('Present', 'موجود'), norm: L('Wasit Agriculture Directorate', 'مديرية زراعة واسط'), conf: 0.96 },
];
