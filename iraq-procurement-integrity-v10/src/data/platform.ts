/**
 * The proposed platform on Google Cloud, for the Architecture page. Nothing here is connected: every service is
 * proposed, and the demo calls none of them. Product names follow the December 2026 check in V5's README.
 */
import { L } from '../lib/i18n';
import type { Tab } from '../lib/route';
import { GCP } from './imaging';

export type FlowId = 'ingest' | 'docs' | 'ask' | 'graph' | 'agents';
export type Node = { id: string; name: string; job: string; flows: FlowId[]; page?: { tab: Tab; id?: string; label: string }; product?: boolean };
export type Lane = { id: string; title: string; nodes: Node[] };

export const FLOWS: { id: FlowId; label: string; page: Tab }[] = [
  { id: 'docs', label: L('Reading a document', 'قراءة وثيقة'), page: 'documents' },
  { id: 'ask', label: L('Answering a question', 'الإجابة عن سؤال'), page: 'ask' },
  { id: 'agents', label: L('Running an assessment', 'إجراء تقييم'), page: 'agents' },
  { id: 'graph', label: L('Finding connections', 'كشف الصلات'), page: 'networks' },
  { id: 'ingest', label: L('Joining the records', 'توحيد السجلات'), page: 'data' },
];

export const LANES: Lane[] = [
  {
    id: 'sources',
    title: L('Sources', 'المصادر'),
    nodes: [
      { id: 'systems', name: L('Ministry systems', 'أنظمة الوزارات'), job: L('Tenders, contracts, payments, budget', 'المناقصات والعقود والصرف والموازنة'), flows: ['ingest'] },
      { id: 'scans', name: L('Tender documents', 'وثائق المناقصات'), job: L('Arabic scans: specifications, bids, reports', 'نسخ عربية ممسوحة: مواصفات وعطاءات وتقارير'), flows: ['docs'] },
      { id: 'registries', name: L('Registries', 'السجلات الرسمية'), job: L('Companies, tax, customs', 'الشركات والضرائب والكمارك'), flows: ['ingest', 'graph'] },
    ],
  },
  {
    id: 'land',
    title: L('Land', 'الاستلام'),
    nodes: [
      { id: 'datastream', name: 'Datastream', job: L('Copies changes from ministry databases', 'ينسخ التغييرات من قواعد بيانات الوزارات'), flows: ['ingest'], product: true },
      { id: 'gcs', name: 'Cloud Storage', job: L('Holds each scanned file as received', 'يحفظ كل ملف ممسوح كما ورد'), flows: ['docs'], product: true },
    ],
  },
  {
    id: 'read',
    title: L('Read and match', 'القراءة والمطابقة'),
    nodes: [
      { id: 'docai', name: 'Document AI', job: L('Text and layout from Arabic scans', 'النص والتخطيط من النسخ العربية'), flows: ['docs'], product: true },
      { id: 'gemini', name: 'Gemini', job: L('Fields with citations; compares specifications', 'حقول مع مواضعها، ومقارنة المواصفات'), flows: ['docs', 'ask', 'agents'], page: { tab: 'documents', label: L('Documents', 'الوثائق') }, product: true },
      { id: 'match', name: L('Entity resolution in BigQuery', 'مطابقة الكيانات في BigQuery'), job: L('One company, however it is spelled', 'شركة واحدة مهما اختلف رسم اسمها'), flows: ['ingest', 'graph'], page: { tab: 'data', id: 'matching', label: L('Data', 'البيانات') }, product: true },
    ],
  },
  {
    id: 'store',
    title: L('Store and govern', 'الحفظ والحوكمة'),
    nodes: [
      { id: 'bq', name: 'BigQuery', job: L(`Datasets ${GCP.datasets.procurement}, ${GCP.datasets.registry}, ${GCP.datasets.documents}`, `مجموعات البيانات ${GCP.datasets.procurement} و${GCP.datasets.registry} و${GCP.datasets.documents}`), flows: ['ingest', 'docs', 'ask', 'agents', 'graph'], page: { tab: 'data', id: 'tables', label: L('Data', 'البيانات') }, product: true },
      { id: 'bqgraph', name: 'BigQuery Graph', job: L('Companies, people and tenders as one graph', 'الشركات والأشخاص والمناقصات في شبكة واحدة'), flows: ['graph', 'agents'], page: { tab: 'networks', label: L('Suppliers', 'المجهّزون') }, product: true },
      { id: 'catalog', name: 'Knowledge Catalog', job: L('Lineage, quality checks, policy tags', 'مسار البيانات وفحوص الجودة ووسوم السياسات'), flows: ['ingest'], page: { tab: 'data', label: L('Data', 'البيانات') }, product: true },
    ],
  },
  {
    id: 'use',
    title: L('Use', 'الاستخدام'),
    nodes: [
      { id: 'ca', name: 'Conversational Analytics API', job: L('Questions in Arabic answered from the governed tables', 'أسئلة بالعربية يُجاب عنها من الجداول المحكومة'), flows: ['ask'], page: { tab: 'ask', label: L('Ask', 'اسأل') }, product: true },
      { id: 'adk', name: 'Agent Development Kit · Agent Runtime', job: L('Agents with tools; every step traced', 'وكلاء بأدوات محددة، وكل خطوة مسجّلة'), flows: ['agents'], page: { tab: 'agents', label: L('Agents', 'الوكلاء') }, product: true },
      { id: 'run', name: 'Cloud Run · Identity-Aware Proxy', job: L('This interface, behind sign-in', 'هذه الواجهة، بعد تسجيل الدخول'), flows: ['docs', 'ask', 'agents', 'graph', 'ingest'], product: true },
    ],
  },
];

/** across every lane */
export const GUARDS: { name: string; job: string }[] = [
  { name: 'IAM', job: L('Roles by group, least privilege', 'أدوار حسب المجموعات، بأقل صلاحية لازمة') },
  { name: 'VPC Service Controls', job: L('A perimeter around the data services', 'محيط أمني حول خدمات البيانات') },
  { name: 'Cloud KMS', job: L('Encryption keys held by the government', 'مفاتيح تشفير تحتفظ بها الحكومة') },
  { name: 'Cloud Audit Logs', job: L('Every query, reading and approval logged', 'تسجيل كل استعلام وقراءة وموافقة') },
];

/** The three services the client asked to see working, and where each is shown. */
export const MOMENTS: { product: string; what: string; tab: Tab; id?: string; page: string }[] = [
  { product: 'Gemini', what: L('Reads clause 2.4 in Arabic and compares it with four datasheets', 'يقرأ الفقرة 2.4 بالعربية ويقارنها بأربع نشرات فنية'), tab: 'documents', id: 'compare', page: L('Documents', 'الوثائق') },
  { product: 'BigQuery', what: L('Prices the bid against 9 comparable contracts in one query', 'يقارن أسعار العطاء بـ9 عقود مماثلة في استعلام واحد'), tab: 'data', id: 'tables', page: L('Data', 'البيانات') },
  { product: 'Agent Development Kit', what: L('Five agents compile assessment PA-1162-01, step by step', 'خمسة وكلاء يعدّون التقييم PA-1162-01 خطوة بخطوة'), tab: 'agents', page: L('Agents', 'الوكلاء') },
  { product: 'Conversational Analytics API', what: L('Answers a question asked in Arabic, with its SQL', 'يجيب عن سؤال بالعربية ويعرض استعلامه'), tab: 'ask', page: L('Ask', 'اسأل') },
  { product: 'BigQuery Graph', what: L('Finds the firms that share a signatory', 'يكشف الشركات التي تشترك في مخوَّل بالتوقيع'), tab: 'networks', page: L('Suppliers', 'المجهّزون') },
];

/** Who may see what. Row-level security by ministry, personal data masked by policy tags. */
export const ROLES: { role: string; group: string; sees: string; may: string; mayNot: string }[] = [
  {
    role: L('Ministry procurement officer', 'موظف التعاقدات في الوزارة'),
    group: 'grp-procurement-<ministry>',
    sees: L('Own ministry’s tenders and documents', 'مناقصات وزارته ووثائقها'),
    may: L('Ask, read documents, start an assessment', 'السؤال وقراءة الوثائق وبدء تقييم'),
    mayNot: L('See other ministries or unmasked personal data', 'الاطلاع على الوزارات الأخرى أو على البيانات الشخصية دون حجب'),
  },
  {
    role: L('Integrity analyst', 'محلل النزاهة'),
    group: 'grp-integrity-analysts',
    sees: L('All ministries; personal data masked', 'جميع الوزارات، مع حجب البيانات الشخصية'),
    may: L('Run agents, prepare assessments', 'تشغيل الوكلاء وإعداد التقييمات'),
    mayNot: L('Approve an assessment or change source data', 'إقرار تقييم أو تعديل بيانات المصدر'),
  },
  {
    role: L('Reviewing officer', 'الموظف المراجِع'),
    group: 'grp-reviewers',
    sees: L('Assessments and their sources', 'التقييمات ومصادرها'),
    may: L('Approve or return an assessment; unmask a name with a reason', 'إقرار التقييم أو إعادته، وكشف اسم مع ذكر السبب'),
    mayNot: L('Edit an assessment after approval', 'تعديل التقييم بعد إقراره'),
  },
  {
    role: L('Auditor', 'المدقق'),
    group: 'grp-audit',
    sees: L('Everything, read-only, and the audit logs', 'كل شيء للقراءة فقط، وسجلات التدقيق'),
    may: L('Trace any figure to its query and source', 'تتبّع أي رقم إلى استعلامه ومصدره'),
    mayNot: L('Run agents or change anything', 'تشغيل الوكلاء أو تعديل أي شيء'),
  },
  {
    role: L('Platform engineer', 'مهندس المنصة'),
    group: 'grp-platform',
    sees: L('Infrastructure and logs, no data', 'البنية التحتية والسجلات، دون البيانات'),
    may: L('Deploy through the pipeline', 'النشر عبر مسار النشر المعتمد'),
    mayNot: L('Query the datasets', 'الاستعلام من مجموعات البيانات'),
  },
];

/** How a question stays inside what the asker may see. */
export const ACCESS_STEPS: string[] = [
  L('The officer signs in through Identity-Aware Proxy with the government’s identity provider.', 'يسجّل الموظف دخوله عبر Identity-Aware Proxy باستخدام مزوّد الهوية الحكومي.'),
  L('Ask and the agents query BigQuery as the officer, so row-level security keeps each answer to the officer’s ministries.', 'يستعلم «اسأل» والوكلاء من BigQuery بهوية الموظف نفسه، فتقصر سياسات الصفوف كل إجابة على وزاراته.'),
  L('Policy tags mask national IDs, phones and accounts; a reviewer can unmask one with a recorded reason.', 'تحجب وسوم السياسات أرقام الهوية والهواتف والحسابات، ويمكن للمراجِع كشف أحدها مع تسجيل السبب.'),
  L('Agents use only the tools they are given and cannot send anything; a person approves every output.', 'لا يستخدم الوكلاء إلا الأدوات الممنوحة لهم ولا يرسلون شيئاً، ويقرّ موظف كل ما يُخرجونه.'),
  L('Every query, reading and approval is written to Cloud Audit Logs.', 'يُسجَّل كل استعلام وقراءة وموافقة في Cloud Audit Logs.'),
];

/** Where it runs. */
export const DEPLOY: { title: string; text: string }[] = [
  {
    title: L('Region', 'المنطقة'),
    text: L(
      `Data and the interface in ${GCP.region} (Doha), the nearest Google Cloud region; there is none in Iraq.`,
      `البيانات والواجهة في ${GCP.region} (الدوحة)، وهي أقرب منطقة لـGoogle Cloud، إذ لا توجد منطقة في العراق.`,
    ),
  },
  {
    title: L('Model processing', 'معالجة النماذج'),
    text: L(
      'Gemini and Document AI are not served from a Middle East region at the time of writing; documents would be processed on EU endpoints and not stored there. To be confirmed with Google.',
      'لا تُقدَّم Gemini وDocument AI من منطقة في الشرق الأوسط حتى تاريخ إعداد هذا العرض، فتُعالج الوثائق عبر نقاط أوروبية دون أن تُحفظ فيها. ويلزم التأكد من ذلك مع Google.',
    ),
  },
  {
    title: L('In-country option', 'خيار داخل العراق'),
    text: L(
      'Google Distributed Cloud in a data centre in Iraq, connected or air-gapped. Gemini runs there; BigQuery does not, so the analytics would move to AlloyDB Omni.',
      'Google Distributed Cloud في مركز بيانات داخل العراق، متصلاً أو معزولاً. تعمل Gemini فيه، أما BigQuery فلا، فتنتقل التحليلات إلى AlloyDB Omni.',
    ),
  },
  {
    title: L('Environments', 'البيئات'),
    text: L(
      'Separate projects for development, test and production; infrastructure as code; releases through Cloud Build to Cloud Run.',
      'مشاريع منفصلة للتطوير والاختبار والإنتاج، والبنية التحتية معرّفة برمجياً، والإصدارات عبر Cloud Build إلى Cloud Run.',
    ),
  },
];

/** What changes between this demo and a government service. */
export const PRODUCTION: { title: string; text: string }[] = [
  { title: L('Real connections', 'ربط فعلي'), text: L('Agreements with each data owner, then Datastream from each ministry system.', 'اتفاقات مع كل جهة مالكة للبيانات، ثم ربط Datastream بكل نظام وزاري.') },
  { title: L('Residency decision', 'قرار مكان البيانات'), text: L('Doha region or in-country, and where documents may be read by a model.', 'منطقة الدوحة أم داخل العراق، وأين يجوز أن يقرأ النموذج الوثائق.') },
  { title: L('Accuracy on real documents', 'الدقة على وثائق حقيقية'), text: L('A test set of real Arabic files, a threshold to accept, and review queues below it.', 'مجموعة اختبار من ملفات عربية حقيقية، وعتبة قبول، وقوائم مراجعة لما دونها.') },
  { title: L('Identity', 'الهوية'), text: L('Sign-in through the government’s identity provider, with groups mapped to roles.', 'الدخول عبر مزوّد الهوية الحكومي، وربط المجموعات بالأدوار.') },
  { title: L('Model and agent governance', 'حوكمة النماذج والوكلاء'), text: L('Evaluation sets, versioned instructions, tool permissions, a person on every output.', 'مجموعات تقييم، وتعليمات بإصدارات موثّقة، وصلاحيات للأدوات، وموظف يقرّ كل مُخرَج.') },
  { title: L('Security accreditation', 'الاعتماد الأمني'), text: L('Penetration testing, log retention, key custody and incident response agreed.', 'اختبار الاختراق، ومدة حفظ السجلات، وحيازة المفاتيح، والاستجابة للحوادث.') },
  { title: L('Contracting', 'التعاقد'), text: L('Whether Google contracts with an Iraqi public body directly or through a partner.', 'هل تتعاقد Google مع الجهة العراقية مباشرة أم عبر شريك.') },
  { title: L('Operations and cost', 'التشغيل والكلفة'), text: L('Service levels, support, query reservations and budgets per ministry.', 'مستويات الخدمة والدعم وحجوزات الاستعلام وميزانية لكل وزارة.') },
];

/** What this demo actually does. */
export const DEMO_STATE: { state: 'built' | 'prepared' | 'simulated'; text: string }[] = [
  { state: 'built', text: L('The interface, its interactions and charts, in Arabic and English, working offline.', 'الواجهة وتفاعلاتها ورسومها البيانية، بالعربية والإنجليزية، وتعمل دون اتصال.') },
  { state: 'prepared', text: L('Document readings, query results and graph matches, computed in advance from synthetic data.', 'قراءات الوثائق ونتائج الاستعلامات ومطابقات الشبكة، محسوبة مسبقاً من بيانات تجريبية.') },
  { state: 'simulated', text: L('The agent run and the assembly of answers in Ask, played back from a script.', 'تشغيل الوكلاء وتجميع الإجابات في «اسأل»، معروضان وفق سيناريو معدّ.') },
];
