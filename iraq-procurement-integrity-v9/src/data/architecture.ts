/**
 * How each page could be built on Google Cloud. Shown only in the "How it's built" drawer, the one place in the
 * demo that names products. Nothing here is connected: every service is proposed. What the demo itself does
 * (interface built, data synthetic, model outputs and agent runs scripted) is stated separately.
 * Product names follow the December 2026 check in the V5 README.
 */
import { L } from '../lib/i18n';
import type { Section } from '../lib/route';

export type LayerId = 'sources' | 'data' | 'ai' | 'app';
export type Service = { name: string; job: string; /** maturity or a caveat */ note?: string };
export type Arch = { demo: string; layers: Partial<Record<LayerId, Service[]>>; note?: string };

export const LAYER_LABEL: Record<LayerId, string> = {
  sources: L('Sources', 'المصادر'),
  data: L('Data', 'البيانات'),
  ai: L('Models and agents', 'النماذج والوكلاء'),
  app: L('Access and interface', 'الوصول والواجهة'),
};
export const LAYERS: LayerId[] = ['sources', 'data', 'ai', 'app'];

const RUN: Service = { name: 'Cloud Run', job: L('Serves this interface', 'تشغيل هذه الواجهة') };
const IAP: Service = { name: 'Identity-Aware Proxy · IAM', job: L('Sign-in, and what each role may see', 'تسجيل الدخول وصلاحيات الاطلاع لكل دور') };
const BQ_SEC: Service = {
  name: 'BigQuery row- and column-level security',
  job: L('Each answer keeps to what the person asking may see', 'تلتزم كل إجابة بما يحق للسائل الاطلاع عليه'),
};
const AUDIT: Service = { name: 'Cloud Audit Logs', job: L('Every query and approval logged', 'تسجيل كل استعلام وكل موافقة') };

export const ARCH: Partial<Record<Section, Arch>> = {
  overview: {
    demo: L('Map, figures and briefing drawn from synthetic data.', 'الخريطة والأرقام والموجز مبنية على بيانات تجريبية.'),
    layers: {
      sources: [{ name: 'Datastream · Pub/Sub', job: L('Copies from the ministries’ budget, tender, contract and payment systems', 'نسخ من أنظمة الموازنة والمناقصات والعقود والصرف في الوزارات') }],
      data: [
        { name: 'BigQuery', job: L('The joined tables and the national figures', 'الجداول الموحّدة والأرقام الوطنية') },
        { name: L('Geospatial analytics in BigQuery', 'التحليلات الجغرافية في BigQuery'), job: L('Governorate layer and project points', 'طبقة المحافظات ومواقع المشاريع') },
      ],
      ai: [{ name: 'Agent Development Kit · Agent Runtime', job: L('Agents that draft the morning briefing overnight', 'وكلاء يعدّون موجز الصباح ليلاً') }],
      app: [RUN, IAP],
    },
  },
  spending: {
    demo: L('The forecast, its range and the levers are computed in the page from fixed synthetic coefficients.', 'يُحسب التقدير ومداه والمتغيرات داخل الصفحة من معاملات تجريبية ثابتة.'),
    layers: {
      sources: [{ name: 'Datastream', job: L('Payments and commitments from the financial management system', 'الصرف والالتزامات من نظام الإدارة المالية') }],
      data: [{ name: 'BigQuery', job: L('Six years of payments by ministry and month', 'صرف 6 سنوات حسب الوزارة والشهر') }],
      ai: [
        { name: 'AI.FORECAST · BigQuery ML ARIMA_PLUS', job: L('Year-end forecast with a range, per ministry', 'تقدير نهاية السنة مع مداه لكل وزارة') },
        { name: L('What-if service on Cloud Run', 'خدمة المحاكاة على Cloud Run'), job: L('Re-runs the forecast when a lever moves', 'يعيد حساب التقدير عند تحريك أحد المتغيرات'), note: L('Custom build', 'بناء مخصص') },
      ],
      app: [RUN, IAP],
    },
  },
  projects: {
    demo: L('Scenes are drawn in the browser; counts and dates are synthetic.', 'تُرسم الصور في المتصفح، والأعداد والتواريخ تجريبية.'),
    layers: {
      sources: [
        { name: 'Sentinel-2', job: L('Scenes every 5 days at 10 m: pivots, roads, earthworks', 'صور كل 5 أيام بدقة 10 م: المنظومات المحورية والطرق والأعمال الترابية') },
        { name: L('Commercial imagery, about 50 cm', 'صور تجارية بدقة نحو 50 سم'), job: L('Buildings and individual units', 'المباني والوحدات المنفردة'), note: L('Bought separately', 'تُشترى بشكل منفصل') },
      ],
      data: [
        { name: 'Earth Engine', job: L('Scenes and change over time for each site', 'الصور والتغيّر عبر الزمن لكل موقع') },
        { name: 'BigQuery', job: L('Payments and certificates beside what is seen', 'الصرف والشهادات بجانب ما يظهر في الصور') },
      ],
      ai: [{ name: L('Detection model on Gemini Enterprise Agent Platform', 'نموذج رصد على Gemini Enterprise Agent Platform'), job: L('Counts what is built, trained for each kind of works', 'يحصي ما أُنجز، ويُدرَّب لكل نوع من الأعمال'), note: L('Custom build', 'بناء مخصص') }],
      app: [RUN, IAP],
    },
  },
  tender: {
    demo: L('Price lines, benchmarks and indicators are synthetic.', 'الفقرات السعرية والأسعار المرجعية والمؤشرات تجريبية.'),
    layers: {
      sources: [{ name: 'Datastream', job: L('Tender and contract registers of the 12 ministries', 'سجلات المناقصات والعقود في الوزارات الـ12') }],
      data: [{ name: 'BigQuery', job: L('2.1 million past price lines, adjusted for region and date', '2.1 مليون فقرة سعرية سابقة معدّلة حسب المنطقة والتاريخ') }],
      ai: [{ name: L('Text embeddings · vector search in BigQuery', 'تضمين النصوص · البحث المتجهي في BigQuery'), job: L('Matches each new line to similar past purchases, in Arabic and English', 'يطابق كل فقرة جديدة بمشتريات سابقة مماثلة، بالعربية والإنجليزية') }],
      app: [RUN, IAP],
    },
  },
  networks: {
    demo: L('Companies, people and links are fictional.', 'الشركات والأشخاص والصلات وهمية.'),
    layers: {
      sources: [{ name: 'Datastream', job: L('Company registry and bidder lists', 'سجل الشركات وقوائم المتقدمين') }],
      data: [{ name: 'Spanner Graph · BigQuery Graph', job: L('Companies, people, addresses and accounts as one graph', 'الشركات والأشخاص والعناوين والحسابات في شبكة واحدة') }],
      ai: [{ name: L('Spanner Graph algorithms', 'خوارزميات Spanner Graph'), job: L('Finds connected groups of bidders', 'يكشف مجموعات المتقدمين المترابطة'), note: L('Preview', 'إصدار تجريبي') }],
      app: [RUN, IAP],
    },
  },
  ask: {
    demo: L('Answers are prepared in advance and matched to the question; no model is called.', 'الإجابات معدّة مسبقاً وتُطابق مع السؤال، ولا يُستدعى أي نموذج.'),
    layers: {
      data: [{ name: 'BigQuery', job: L('Runs the query over the governed tables', 'تنفيذ الاستعلام على الجداول الخاضعة للحوكمة') }, BQ_SEC],
      ai: [{ name: L('Gemini on Gemini Enterprise Agent Platform', 'Gemini على Gemini Enterprise Agent Platform'), job: L('Reads the question in Arabic or English, writes the query and cites its sources', 'يفهم السؤال بالعربية أو الإنجليزية، ويكتب الاستعلام ويذكر مصادره') }],
      app: [RUN, IAP, AUDIT],
    },
  },
  agents: {
    demo: L('The run is scripted: the steps, tool calls and briefing are written in advance on synthetic data.', 'التشغيل محاكاة: الخطوات واستدعاءات الأدوات والموجز معدّة مسبقاً على بيانات تجريبية.'),
    layers: {
      sources: [{ name: L('Document AI · Earth Engine · BigQuery', 'Document AI · Earth Engine · BigQuery'), job: L('The tools the agents call: documents, scenes, payments, the registry', 'الأدوات التي يستدعيها الوكلاء: الوثائق والصور والصرف والسجل') }],
      ai: [
        { name: 'Agent Development Kit', job: L('The coordinator and the 4 specialist agents', 'المنسّق والوكلاء المختصون الأربعة') },
        { name: 'Agent Runtime', job: L('Runs the agents and keeps the trace shown on the canvas', 'يشغّل الوكلاء ويحفظ مسار التشغيل المعروض') },
        { name: 'Gemini', job: L('Reads, compares and drafts the briefing in Arabic', 'يقرأ ويقارن ويعدّ الموجز بالعربية') },
      ],
      app: [{ name: L('Tool confirmation', 'تأكيد الأداة'), job: L('Sending waits for a person to approve', 'لا يُرسل شيء قبل موافقة موظف') }, AUDIT, IAP],
    },
  },
  data: {
    demo: L('Records, readings and matches are synthetic; the flow is animated in the page.', 'السجلات والقراءات والمطابقات تجريبية، والتدفق متحرك داخل الصفحة.'),
    layers: {
      sources: [
        { name: 'Datastream · Pub/Sub', job: L('A copy of each ministry system on a schedule; the source stays with its owner', 'نسخة من نظام كل وزارة وفق جدول، ويبقى المصدر لدى مالكه') },
        { name: 'Cloud Storage', job: L('Scanned certificates, invoices and contracts', 'شهادات الإنجاز والفواتير والعقود الممسوحة') },
      ],
      data: [
        { name: 'BigQuery · Dataform', job: L('The joins on budget line, tender, contract and company', 'الربط بباب الصرف والمناقصة والعقد والشركة') },
        { name: 'Knowledge Catalog', job: L('Quality checks, lineage and freshness', 'فحوص الجودة وتتبّع المصدر وحداثة البيانات') },
      ],
      ai: [
        { name: 'Document AI · Gemini', job: L('Reads Arabic print and handwriting into fields', 'يقرأ العربية المطبوعة والمكتوبة بخط اليد إلى حقول'), note: L('Arabic accuracy to be tested', 'دقة العربية بحاجة إلى اختبار') },
        { name: L('Embeddings · vector search in BigQuery', 'التضمين · البحث المتجهي في BigQuery'), job: L('Proposes which records are the same company', 'يقترح السجلات التي تعود إلى الشركة نفسها') },
      ],
      app: [{ name: 'Cloud KMS', job: L('Encryption keys held by the government', 'مفاتيح تشفير تحتفظ بها الحكومة') }, IAP],
    },
  },
};

export const RESIDENCY = L(
  'There is no Google Cloud region in Iraq. Hosting would use the Doha region or Google Distributed Cloud in a data centre inside Iraq; which one is for the ministries to decide.',
  'لا توجد منطقة Google Cloud في العراق. ويمكن الاستضافة في منطقة الدوحة أو عبر Google Distributed Cloud في مركز بيانات داخل العراق، والقرار في ذلك للوزارات.',
);
