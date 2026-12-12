/**
 * Synthetic. How the lead answer is assembled, step by step: what the question was read as, the tables the data
 * agent chose, the SQL it wrote, the BigQuery jobs it ran, and what the answer cites. Figures come from
 * data/imaging.ts; the job statistics are part of the prepared run and are not measured now.
 */
import { COMPARABLES, GCP, LINES, PRICE_SQL, T1162 } from '../../data/imaging';
import type { AnswerId, Lang } from '../../data/answers';
import type { Place } from '../../data/tour';
import { L } from '../../lib/i18n';

export type StepId = 'understood' | 'tables' | 'sql' | 'run' | 'chart' | 'answer';
export const STEP_IDS: StepId[] = ['understood', 'tables', 'sql', 'run', 'chart', 'answer'];
/** how long each step takes in the playback, ms */
export const STEP_MS: number[] = [1150, 950, 1350, 1150, 850, 1050];

/* ───────────────────────── 1. the question, and what it was read as ───────────────────────── */

export type EntityId = 'tender' | 'mri' | 'ct' | 'comp' | 'measure';
/** the Arabic question in pieces, so the phrases the agent recognised can be marked where they stand */
export const Q_PARTS: { t: string; e?: EntityId }[] = [
  { t: 'كم تزيد', e: 'measure' },
  { t: ' أسعار ' },
  { t: 'أجهزة الرنين المغناطيسي', e: 'mri' },
  { t: ' و' },
  { t: 'المفراس', e: 'ct' },
  { t: ' في ' },
  { t: 'المناقصة T-1162', e: 'tender' },
  { t: ' على ' },
  { t: 'العقود المماثلة', e: 'comp' },
  { t: '؟' },
];

/** in the order they are recognised */
export const ENTITIES: { id: EntityId; phrase: string; gloss: string; code?: string; as: string }[] = [
  { id: 'tender', phrase: 'المناقصة T-1162', gloss: L('Tender', 'المناقصة'), code: `tender_id = '${T1162.id}'`, as: T1162.title },
  { id: 'mri', phrase: 'أجهزة الرنين المغناطيسي', gloss: L('MRI systems', 'أجهزة الرنين'), code: "item_code = 'MRI-1.5T'", as: LINES[0].item },
  { id: 'ct', phrase: 'المفراس', gloss: L('CT scanners', 'أجهزة المفراس'), code: "item_code = 'CT-128'", as: LINES[1].item },
  {
    id: 'comp',
    phrase: 'العقود المماثلة',
    gloss: L('Comparable contracts', 'العقود المماثلة'),
    as: L('Same items, awarded since 2024 in other tenders, prices adjusted to Dec 2026', 'المواد نفسها، أُحيلت منذ 2024 في مناقصات أخرى، والأسعار معدّلة إلى كانون الأول 2026'),
  },
  {
    id: 'measure',
    phrase: 'كم تزيد',
    gloss: L('How much higher', 'مقدار الزيادة'),
    as: L('The bid against the comparable median, in percent and in IQD', 'العطاء مقارنة بالسعر الوسيط، بالنسبة المئوية وبالدينار'),
  },
];

/* ───────────────────────── 2. the data agent and the tables it may use ───────────────────────── */

export const AGENT = {
  name: L('Procurement prices', 'أسعار التعاقد'),
  dataset: `${GCP.project}.${GCP.datasets.procurement}`,
  tables: [
    { name: 'procurement.tenders', holds: L('Notices, method, estimate, stage', 'الإعلان والأسلوب والكلفة التخمينية والمرحلة') },
    { name: 'procurement.bids', holds: L('One row for each bid received', 'صف لكل عطاء مستلَم') },
    { name: 'procurement.bid_lines', holds: L('Bid price schedules, line by line', 'جداول أسعار العطاءات، فقرةً فقرة'), used: L('the bid’s unit prices', 'أسعار الوحدات في العطاء') },
    { name: 'procurement.contract_lines', holds: L('Unit prices in awarded contracts, adjusted', 'أسعار الوحدات في العقود المُحالة، معدّلة'), used: L('comparable unit prices', 'أسعار الوحدات المماثلة') },
    { name: 'procurement.awards', holds: L('Awards and signed contracts', 'الإحالات والعقود الموقّعة') },
  ],
  access: L('Row-level security: your access as senior analyst, all 12 ministries.', 'أمان على مستوى الصفوف: بصلاحيتك محللاً أول، الوزارات الـ12 كلها.'),
  withheld: L('Row-level security applied your access: nothing was withheld from this answer.', 'طُبّق أمان الصفوف على صلاحيتك، فلم يُحجب شيء من هذه الإجابة.'),
};

/* ───────────────────────── 3. the SQL ───────────────────────── */

/** the same comparison for the other three lines of the price schedule */
const OTHER_SQL = PRICE_SQL.replace('-- Unit prices in T-1162 against comparable supply contracts', '-- The other three lines of the price schedule, by the same method').replace(
  "item_code IN ('MRI-1.5T', 'CT-128')",
  "item_code IN ('SITE-RF', 'INSTALL-TRAIN', 'MAINT-5Y')",
);

const CONTRACTS_SQL = `-- The comparable contracts behind the medians
SELECT tender_id,
       ANY_VALUE(buyer_name)                                     AS buyer,
       EXTRACT(YEAR FROM MIN(award_date))                        AS year,
       MAX(IF(item_code = 'MRI-1.5T', unit_price_iqd_adj, NULL)) AS mri_price,
       MAX(IF(item_code = 'CT-128', unit_price_iqd_adj, NULL))   AS ct_price
FROM \`iq-ndap-demo.procurement.contract_lines\`
WHERE item_code IN ('MRI-1.5T', 'CT-128')
  AND award_date >= '2024-01-01'
  AND tender_id != 'MOH-2026-T-1162'
GROUP BY tender_id
ORDER BY tender_id;`;

/** three queries, one BigQuery job each; the first is the price query on the Data page, with the same job figures */
export const QUERIES = [
  { id: 'q1', title: L('MRI, CT', 'الرنين والمفراس'), sql: PRICE_SQL, rows: 2, mb: 18.6, s: 0.9 },
  { id: 'q2', title: L('Other lines', 'بقية الفقرات'), sql: OTHER_SQL, rows: 3, mb: 18.6, s: 0.8 },
  { id: 'q3', title: L('Contracts', 'العقود'), sql: CONTRACTS_SQL, rows: COMPARABLES.length, mb: 4.2, s: 0.6 },
];
export const JOB = {
  rows: QUERIES.reduce((a, q) => a + q.rows, 0),
  mb: Math.round(QUERIES.reduce((a, q) => a + q.mb, 0) * 10) / 10,
  s: Math.round(QUERIES.reduce((a, q) => a + q.s, 0) * 10) / 10,
  where: `${GCP.region}, ${GCP.regionName}`,
  project: GCP.project,
};
/** what the first query returns: item_code, quantity, bid price, median, % above, contracts */
export const Q1_ROWS = LINES.slice(0, 2).map((l) => ({ code: l.id === 'mri' ? 'MRI-1.5T' : 'CT-128', qty: l.qty, bid: l.unit, median: l.median, pct: l.pct, n: l.n }));

/* ───────────────────────── 6. what the answer cites ───────────────────────── */

export const CITES = [
  {
    n: 1,
    table: 'procurement.bid_lines',
    title: L('Bid and price schedule, Lamassu Medical Systems', 'العطاء وجدول الأسعار، لاماسو للأنظمة الطبية'),
    note: L(`${LINES.length} lines, read from the scanned bid of 38 pages`, `${LINES.length} فقرات، مقروءة من العطاء الممسوح ضوئياً في 38 صفحة`),
  },
  {
    n: 2,
    table: 'procurement.contract_lines',
    title: L(`${COMPARABLES.length} comparable supply contracts, 2024 to 2026`, `${COMPARABLES.length} عقود توريد مماثلة، من 2024 إلى 2026`),
    note: L('Adjusted to December 2026 and to the same configuration', 'معدّلة إلى كانون الأول 2026 وإلى المواصفات نفسها'),
  },
];

/* ───────────────────────── what to do next ───────────────────────── */

/** questions that follow on; most are answered here, one is answered on another page */
export const FOLLOW: { lang: Lang; text: string; id?: AnswerId; to?: Place; where?: string }[] = [
  { lang: 'ar', text: 'هل يستوفي طراز آخر الفقرة 2.4؟', to: { tab: 'documents', id: 'compare' }, where: L('Answered in Documents', 'الإجابة في الوثائق') },
  { lang: 'ar', text: 'أي الوزارات تتلقى عطاءً واحداً في الغالب؟', id: 'singlebid' },
  { lang: 'en', text: 'Which bidders share directors or addresses?', id: 'suppliers' },
  { lang: 'en', text: 'How much have price checks saved in 2026?', id: 'savings' },
];

/** the pages that take the answer further */
export const HANDOFFS: { label: string; sub: string; to: Place; primary?: boolean }[] = [
  { label: L('Start an agent review', 'بدء مراجعة بالوكلاء'), sub: L('Agents prepare assessment PA-1162-01', 'يُعدّ الوكلاء التقييم PA-1162-01'), to: { tab: 'agents' }, primary: true },
  { label: L('Read clause 2.4', 'قراءة الفقرة 2.4'), sub: L('The specification against Models A to D', 'المواصفات مقارنة بالطرز من A إلى D'), to: { tab: 'documents', id: 'compare' } },
  { label: L('Open the tender file', 'فتح ملف المناقصة'), sub: L('Bids, prices and the committee report', 'العطاءات والأسعار وتقرير اللجنة'), to: { tab: 'tender', id: T1162.id, sub: 'bids' } },
  { label: L('See the suppliers', 'عرض المجهّزين'), sub: L('Firms linked to the bidder, for review', 'شركات مرتبطة بمقدّم العطاء، للمراجعة'), to: { tab: 'networks', q: { ring: 'imaging' } } },
];
