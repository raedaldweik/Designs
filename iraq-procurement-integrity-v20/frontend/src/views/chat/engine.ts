/**
 * The chat's answers. A question is answered in one of two ways:
 *  - a prepared answer, where the question is one of the eleven the demo scripts in full (data/answers.ts);
 *  - a computed answer, where the question asks for a measure the demo data holds, by ministry, governorate or
 *    month, for a ministry, a governorate or a tender, ranked, filtered or compared. The chart, the table, the SQL
 *    and the sentences are built here from the same synthetic data every other page reads.
 * Anything else gets a plain reply saying what can be asked. Nothing calls a service: the Conversational Analytics
 * API is simulated, and every computed figure comes from the data files in this build.
 */
import { ANSWERS, askedIn, foldText, isArabic, type Answer, type AnswerId, type BarRow, type BarsSpec, type ChartSpec, type Figure, type Lang } from '../../data/answers';
import { GOVERNORATES, govById } from '../../data/governorates';
import { GCP, T1162 } from '../../data/imaging';
import { indicatorById, PHASE_LABEL } from '../../data/indicators';
import { MINISTRIES, MONTHS, ministryById, TOTALS, FLAGGED_BY_MONTH } from '../../data/ministries';
import { BUDGET, budgetOf, GOV_PROJECTS, MONTHLY, PROJECT_TOTALS, SOURCES, SPEND } from '../../data/spend';
import { TENDERS, type Tender } from '../../data/tenders';
import type { Place } from '../../data/tour';
import { fmtInt, fmtPct, iqd, SEV_LABEL, sevOf } from '../../lib/format';
import { AR, L } from '../../lib/i18n';
import { AGENT, CITES, FOLLOW, HANDOFFS, JOB, QUERIES } from '../ask/imagingRun';

/* ───────────────────────── what a reply holds ───────────────────────── */

export type LineSeries = { key: string; label: string; values: number[]; color: string; dashed?: boolean };
/** values by month, January to December; December is to date where `partial` is set */
export type LineSpec = { kind: 'lines'; months: string[]; series: LineSeries[]; fmt: (v: number) => string; axis: (v: number) => string; min: number; max: number; partial?: boolean };
export type ChatChartSpec = ChartSpec | LineSpec;
export type ChatChart = { title: string; spec: ChatChartSpec; legend?: Answer['chart']['legend']; note?: string };
export type Cite = { n: number; name: string; note: string; table?: string };
export type Sql = { title: string; sql: string; rows: number; mb: number; s: number };
export type Follow = { text: string; lang: Lang; to?: Place; where?: string };
export type Action = { label: string; sub?: string; to: Place; primary?: boolean };

export type Reply = {
  kind: 'answer' | 'note';
  /** a prepared answer's id; computed answers have none */
  id?: AnswerId;
  /** the answer, with **bold** and [n] citations, in the interface language */
  text: string;
  /** the same answer in both languages, where the answer is given in the language it was asked in */
  say?: Record<Lang, string>;
  figures?: Figure[];
  chart?: ChatChart;
  table?: Answer['table'];
  /** show the table before the chart: the question asked for a table or a list */
  tableFirst?: boolean;
  /** the card's title while the table is shown, where the table is not the chart's data */
  tableTitle?: string;
  caveat?: string;
  sql: Sql[];
  /** the tables the data agent chose */
  tables: string[];
  /** what was done, in order, in the interface language */
  steps: string[];
  cites: Cite[];
  actions: Action[];
  follow: Follow[];
  /** for a live answer: which of the assistant's roles took each step */
  agents?: string[];
  /** set where a language model wrote the answer from the database, rather than this page */
  live?: { label: string; seconds: number; tools: number; rows: number; tokens: number; fallback: boolean };
};

/* ───────────────────────── formatting ───────────────────────── */

type Unit = 'iqd' | 'pct' | 'count' | 'index' | 'days' | 'avg';
const FMT: Record<Unit, (v: number) => string> = {
  iqd: (v) => iqd(v),
  pct: (v) => fmtPct(v, v < 0.1 ? 1 : v >= 0.995 ? 0 : 1),
  count: (v) => fmtInt(v),
  index: (v) => String(Math.round(v)),
  days: (v) => (AR ? `${Math.round(v)} يوماً` : `${Math.round(v)} days`),
  avg: (v) => v.toFixed(1),
};
/** shorter forms for a chart's value column */
const SHORT: Record<Unit, (v: number) => string> = {
  ...FMT,
  iqd: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}${AR ? ' ترليون' : ' tn'}` : `${Math.round(v).toLocaleString('en-US')}${AR ? ' مليار' : ' bn'}`),
  days: (v) => String(Math.round(v)),
};

const ord = (n: number) => (AR ? `${n}` : n % 10 === 1 && n % 100 !== 11 ? `${n}st` : n % 10 === 2 && n % 100 !== 12 ? `${n}nd` : n % 10 === 3 && n % 100 !== 13 ? `${n}rd` : `${n}th`);
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : AR ? `${xs.slice(0, -1).join('، ')} و${xs[xs.length - 1]}` : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** a stable number from a string, for the simulated job figures */
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const job = (seed: string, rows: number, base: number): Pick<Sql, 'rows' | 'mb' | 's'> => {
  const h = hash(seed);
  return { rows, mb: Math.round(base * (0.6 + (h % 50) / 100) * 10) / 10, s: Math.round((0.4 + (h % 9) / 10) * 10) / 10 };
};

/* ───────────────────────── the measures the data holds ───────────────────────── */

type Dim = 'ministry' | 'gov' | 'month';
type Measure = {
  id: string;
  /** a column heading */
  label: string;
  /** in a sentence: "has the highest {name}" */
  name: string;
  unit: Unit;
  /** typed words that ask for it, English stems and Arabic; folded before matching */
  keys: string[];
  /** measures this one replaces when both are read, as "paid share" replaces "paid" */
  beats?: string[];
  ministry?: (id: string) => number;
  gov?: (id: string) => number;
  /** the national figure, and whether it is the sum of the rows */
  national: number;
  sum?: boolean;
  /** where the figure is kept, and the SQL that computes it */
  table: string;
  govTable?: string;
  expr: string;
  alias: string;
  sources: string[];
  /** the end of the ranking that deserves attention first */
  attention: 'high' | 'low';
};

const M_BY = Object.fromEntries(MINISTRIES.map((m) => [m.id, m]));
const G_BY = Object.fromEntries(GOVERNORATES.map((g) => [g.id, g]));
const B = (id: string) => budgetOf(id);
const avgOf = (f: (id: string) => number) => MINISTRIES.reduce((a, m) => a + f(m.id), 0) / MINISTRIES.length;

const MEASURES: Measure[] = [
  {
    id: 'budget', label: L('Budget, 2026', 'الموازنة، 2026'), name: L('investment budget', 'الموازنة الاستثمارية'), unit: 'iqd',
    keys: ['budget', 'allocation', 'allocated', 'appropriation', 'ميزانيه', 'موازنه', 'مخصص', 'تخصيص'],
    ministry: (id) => B(id).allocated, national: SPEND.allocated, sum: true,
    table: 'finance.budget_lines', expr: 'SUM(allocated_iqd) / 1e9', alias: 'allocated_iqd_bn', sources: ['budget'], attention: 'high',
  },
  {
    id: 'paid', label: L('Paid to 9 Dec', 'المدفوع حتى 9 ك1'), name: L('amount paid this year', 'المبالغ المدفوعة هذا العام'), unit: 'iqd',
    keys: ['paid', 'spent', 'spend', 'payments', 'disburs', 'expenditure', 'مدفوع', 'صرف', 'انفاق', 'مصروف'],
    ministry: (id) => B(id).paid, national: SPEND.paid, sum: true,
    table: 'finance.budget_lines', expr: 'SUM(paid_iqd) / 1e9', alias: 'paid_iqd_bn', sources: ['budget', 'payments'], attention: 'high',
  },
  {
    id: 'paidShare', label: L('Share paid', 'نسبة الصرف'), name: L('share of its budget paid', 'نسبة الصرف من الموازنة'), unit: 'pct',
    keys: ['paid share', 'share paid', 'share of budget paid', 'execution', 'percent paid', '% paid', 'paid %', 'spending rate', 'نسبه الصرف', 'نسبه التنفيذ', 'تنفيذ الموازنه', 'نسبه المدفوع'],
    beats: ['paid', 'budget'],
    ministry: (id) => B(id).paid / B(id).allocated, national: SPEND.paid / SPEND.allocated,
    table: 'finance.budget_lines', expr: 'SAFE_DIVIDE(SUM(paid_iqd), SUM(allocated_iqd))', alias: 'paid_share', sources: ['budget', 'payments'], attention: 'low',
  },
  {
    id: 'committed', label: L('Committed', 'الملتزم به'), name: L('amount committed under signed contracts', 'المبالغ الملتزم بها بعقود موقّعة'), unit: 'iqd',
    keys: ['committed', 'commitment', 'ملتزم', 'التزامات'],
    ministry: (id) => B(id).committed, national: SPEND.committed, sum: true,
    table: 'finance.budget_lines', expr: 'SUM(committed_iqd) / 1e9', alias: 'committed_iqd_bn', sources: ['budget', 'tenders'], attention: 'high',
  },
  {
    id: 'yearEnd', label: L('Forecast, 31 Dec', 'المتوقع، 31 ك1'), name: L('forecast share paid by 31 December', 'نسبة الصرف المتوقعة في 31 كانون الأول'), unit: 'pct',
    keys: ['forecast', 'year end', 'year-end', 'end of the year', 'end of year', '31 december', 'december 31', 'by december', 'land', 'توقع', 'متوقع', 'نهايه السنه', 'نهايه العام'],
    beats: ['paid', 'paidShare', 'budget'],
    ministry: (id) => B(id).yearEnd[1], national: SPEND.yearEnd[1],
    table: 'finance.year_end_forecast', expr: 'AVG(likely_share)', alias: 'likely_share_31_dec', sources: ['budget', 'payments'], attention: 'low',
  },
  {
    id: 'projects', label: L('Active projects', 'المشاريع النشطة'), name: L('number of active projects', 'عدد المشاريع النشطة'), unit: 'count',
    keys: ['project', 'مشروع', 'مشاريع'],
    ministry: (id) => B(id).projects, gov: (id) => GOV_PROJECTS[id]?.projects ?? 0, national: PROJECT_TOTALS.active, sum: true,
    table: 'projects.progress', expr: 'COUNT(DISTINCT project_id)', alias: 'active_projects', sources: ['plan', 'imagery'], attention: 'high',
  },
  {
    id: 'delayed', label: L('Delayed projects', 'المشاريع المتأخرة'), name: L('number of delayed projects', 'عدد المشاريع المتأخرة'), unit: 'count',
    keys: ['delayed', 'late', 'behind schedule', 'متاخر', 'متاخره', 'متلكئ', 'متلكئه'], beats: ['projects'],
    ministry: (id) => B(id).delayed, gov: (id) => GOV_PROJECTS[id]?.delayed ?? 0, national: PROJECT_TOTALS.delayed, sum: true,
    table: 'projects.progress', expr: "COUNTIF(status = 'delayed')", alias: 'delayed_projects', sources: ['plan', 'imagery'], attention: 'high',
  },
  {
    id: 'stalled', label: L('Stalled projects', 'المشاريع المتوقفة'), name: L('number of stalled projects', 'عدد المشاريع المتوقفة'), unit: 'count',
    keys: ['stalled', 'stopped', 'halted', 'no progress', 'متوقف', 'متوقفه', 'المتوقفه'], beats: ['projects', 'delayed'],
    ministry: (id) => B(id).stalled, gov: (id) => GOV_PROJECTS[id]?.stalled ?? 0, national: PROJECT_TOTALS.stalled, sum: true,
    table: 'projects.progress', expr: "COUNTIF(status = 'stalled')", alias: 'stalled_projects', sources: ['plan', 'imagery'], attention: 'high',
  },
  {
    id: 'paidAhead', label: L('Paid ahead of progress', 'مدفوع قبل الإنجاز'), name: L('number of projects paid ahead of what imagery shows built', 'عدد المشاريع المدفوعة قبل ما تُظهره الصور من إنجاز'), unit: 'count',
    keys: ['paid ahead', 'ahead of progress', 'paid beyond', 'overpaid', 'payments ahead', 'قبل الانجاز', 'مدفوع مسبقا', 'سبقت', 'تسبق'], beats: ['projects', 'paid', 'paidShare'],
    ministry: (id) => B(id).paidAhead, gov: (id) => GOV_PROJECTS[id]?.paidAhead ?? 0, national: PROJECT_TOTALS.paidAhead, sum: true,
    table: 'projects.progress', expr: 'COUNTIF(paid_share - built_share > 0.1)', alias: 'paid_ahead_projects', sources: ['payments', 'imagery'], attention: 'high',
  },
  {
    id: 'value', label: L('Contract value', 'قيمة العقود'), name: L('contract value monitored in 2026', 'قيمة العقود المرصودة في 2026'), unit: 'iqd',
    keys: ['contract value', 'value of contracts', 'value of tenders', 'tender value', 'procurement value', 'contracts worth', 'قيمه العقود', 'قيمه المناقصات'], beats: ['tenders'],
    ministry: (id) => M_BY[id].value, gov: (id) => G_BY[id].value, national: TOTALS.value, sum: true,
    table: 'procurement.contracts', govTable: 'procurement.contracts', expr: 'SUM(value_iqd) / 1e9', alias: 'contract_value_iqd_bn', sources: ['tenders'], attention: 'high',
  },
  {
    id: 'tenders', label: L('Tenders, 2026', 'المناقصات، 2026'), name: L('number of tenders', 'عدد المناقصات'), unit: 'count',
    keys: ['tender', 'procurements', 'مناقص'],
    ministry: (id) => M_BY[id].tenders, national: TOTALS.tenders, sum: true,
    table: 'procurement.tenders', expr: 'COUNT(*)', alias: 'tenders', sources: ['tenders'], attention: 'high',
  },
  {
    id: 'flagged', label: L('Tenders with an indicator', 'مناقصات فيها مؤشر'), name: L('number of tenders with at least one indicator', 'عدد المناقصات التي فيها مؤشر واحد على الأقل'), unit: 'count',
    keys: ['flag', 'indicator', 'red flag', 'risky tender', 'مؤشر', 'مؤشرات', 'مؤشره'], beats: ['tenders'],
    ministry: (id) => M_BY[id].flagged, gov: (id) => G_BY[id].flagged, national: TOTALS.flagged, sum: true,
    table: 'procurement.tenders', govTable: 'procurement.tenders', expr: 'COUNTIF(indicator_count > 0)', alias: 'tenders_with_indicator', sources: ['tenders', 'prices'], attention: 'high',
  },
  {
    id: 'flaggedValue', label: L('Value with an indicator', 'قيمة ما فيه مؤشر'), name: L('value of tenders with an indicator', 'قيمة المناقصات التي فيها مؤشر'), unit: 'iqd',
    keys: ['flagged value', 'value flagged', 'value at risk', 'value with indicator', 'value of flagged', 'قيمه المؤشر', 'قيمه المناقصات المؤشره'], beats: ['flagged', 'value', 'tenders'],
    ministry: (id) => M_BY[id].flaggedValue, gov: (id) => G_BY[id].flaggedValue, national: TOTALS.flaggedValue, sum: true,
    table: 'procurement.tenders', govTable: 'procurement.tenders', expr: 'SUM(IF(indicator_count > 0, estimate_iqd, 0)) / 1e9', alias: 'value_with_indicator_iqd_bn', sources: ['tenders', 'prices'], attention: 'high',
  },
  {
    id: 'flaggedShare', label: L('Share of value with an indicator', 'نسبة القيمة التي فيها مؤشر'), name: L('share of contract value in tenders with an indicator', 'نسبة قيمة العقود في مناقصات فيها مؤشر'), unit: 'pct',
    keys: ['share flagged', 'flagged share', 'share of value flagged', 'proportion flagged', 'percent flagged', 'نسبه المؤشر', 'نسبه القيمه'], beats: ['flagged', 'flaggedValue', 'value', 'tenders'],
    ministry: (id) => M_BY[id].flaggedValue / M_BY[id].value, gov: (id) => G_BY[id].share, national: TOTALS.flaggedValue / TOTALS.value,
    table: 'procurement.tenders', govTable: 'procurement.tenders', expr: 'SAFE_DIVIDE(SUM(IF(indicator_count > 0, estimate_iqd, 0)), SUM(estimate_iqd))', alias: 'share_with_indicator', sources: ['tenders', 'prices'], attention: 'high',
  },
  {
    id: 'singleBid', label: L('Single-bid tenders', 'مناقصات بعطاء واحد'), name: L('share of competitive tenders with a single bid', 'نسبة المناقصات التنافسية التي تلقّت عطاءً واحداً'), unit: 'pct',
    keys: ['single bid', 'one bid', 'one bidder', 'sole bid', 'single bidder', 'only one bid', 'عطاء واحد', 'متقدم واحد', 'عطاءا واحدا'], beats: ['tenders', 'bidders'],
    ministry: (id) => M_BY[id].singleBid / 100, national: TOTALS.singleBid / 100,
    table: 'procurement.tenders', expr: "SAFE_DIVIDE(COUNTIF(bids_received = 1), COUNTIF(method = 'open'))", alias: 'single_bid_share', sources: ['tenders'], attention: 'high',
  },
  {
    id: 'bidders', label: L('Bidders a tender', 'المتقدمون للمناقصة'), name: L('average number of bidders a tender', 'متوسط عدد المتقدمين للمناقصة'), unit: 'avg',
    keys: ['bidders', 'competition', 'bids per tender', 'number of bids', 'متقدمين', 'المتقدمين', 'متنافسين', 'المنافسه', 'عدد العطاءات'], beats: ['tenders'],
    ministry: (id) => M_BY[id].avgBidders, national: TOTALS.avgBidders,
    table: 'procurement.bids', expr: 'COUNT(*) / COUNT(DISTINCT tender_id)', alias: 'bidders_per_tender', sources: ['tenders'], attention: 'low',
  },
  {
    id: 'days', label: L('Days to award', 'أيام حتى الإحالة'), name: L('median days from bid opening to award', 'الوسيط لعدد الأيام من فتح العطاءات حتى الإحالة'), unit: 'days',
    keys: ['days to award', 'time to award', 'award time', 'how long', 'how fast', 'slowest', 'fastest', 'مده الاحاله', 'ايام', 'اسرع', 'ابطا'], beats: ['tenders'],
    ministry: (id) => M_BY[id].daysToAward, national: TOTALS.daysToAward,
    table: 'procurement.tenders', expr: 'APPROX_QUANTILES(DATE_DIFF(award_date, opened_date, DAY), 2)[OFFSET(1)]', alias: 'median_days_to_award', sources: ['tenders'], attention: 'high',
  },
  {
    id: 'risk', label: L('Risk index', 'مؤشر المخاطر'), name: L('risk index', 'مؤشر المخاطر'), unit: 'index',
    keys: ['risk', 'riskiest', 'risky', 'مخاطر', 'خطوره', 'اخطر'],
    ministry: (id) => M_BY[id].risk, national: Math.round(avgOf((id) => M_BY[id].risk)),
    table: 'procurement.ministry_risk_index', expr: 'ANY_VALUE(risk_index)', alias: 'risk_index', sources: ['tenders', 'prices', 'registry'], attention: 'high',
  },
];
const measure = (id: string) => MEASURES.find((m) => m.id === id)!;

/* ───────────────────────── reading the question ───────────────────────── */

/** a keyword in folded text: Latin words must start at a word boundary, Arabic may carry a prefix such as ال or و */
const has = (t: string, k: string) => {
  const f = foldText(k);
  if (!f) return false;
  if (/^[a-z0-9%]/.test(f)) return new RegExp(`(^|[^a-z0-9])${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t);
  return t.includes(f);
};
const any = (t: string, ks: string[]) => ks.some((k) => has(t, k));

const MINISTRY_KEYS: Record<string, string[]> = {
  moe: ['electricity', 'power', 'كهرباء'],
  moh: ['health', 'صحه'],
  mot: ['transport', 'نقل'],
  moch: ['construction', 'housing', 'municipalit', 'public works', 'اعمار', 'اسكان', 'بلديات'],
  motr: ['trade', 'تجاره'],
  moo: ['oil', 'نفط'],
  mowr: ['water resources', 'water', 'موارد مائيه', 'الموارد المائيه'],
  moc: ['communications', 'telecom', 'اتصالات'],
  moed: ['education', 'schools', 'تربيه'],
  moim: ['industry', 'minerals', 'صناعه', 'معادن'],
  moa: ['agricultur', 'farming', 'زراعه'],
  mohe: ['higher education', 'universit', 'scientific research', 'تعليم العالي', 'التعليم العالي', 'جامعات'],
};
const GOV_ALIAS: Record<string, string[]> = {
  'IQ.NI': ['mosul', 'ninawa', 'موصل'],
  'IQ.DQ': ['nasiriyah', 'nasiriya', 'thi qar', 'ناصريه'],
  'IQ.AN': ['ramadi', 'رمادي'],
  'IQ.BB': ['hillah', 'hilla', 'babylon', 'حله'],
  'IQ.SD': ['tikrit', 'salahuddin', 'salah al-din', 'salah ad din', 'تكريت'],
  'IQ.MA': ['amarah', 'misan', 'عماره'],
  'IQ.DI': ['baqubah', 'بعقوبه'],
  'IQ.WA': ['kut', 'كوت'],
  'IQ.QA': ['qadisiyyah', 'qadisiyah', 'diwaniyah', 'diwaniya', 'ديوانيه'],
  'IQ.MU': ['samawah', 'سماوه'],
  'IQ.AR': ['arbil', 'hawler', 'اربيل'],
  'IQ.SU': ['sulaimani', 'slemani', 'سليمانيه'],
  'IQ.BA': ['basrah', 'بصره'],
};

function ministriesIn(t: string): string[] {
  const out: string[] = [];
  // "higher education" is its own ministry: read it first, then look for education elsewhere in the question
  let rest = t;
  if (any(t, MINISTRY_KEYS.mohe)) {
    out.push('mohe');
    for (const k of MINISTRY_KEYS.mohe) rest = rest.split(foldText(k)).join(' ');
  }
  for (const [id, ks] of Object.entries(MINISTRY_KEYS)) if (id !== 'mohe' && any(rest, ks)) out.push(id);
  return out;
}
function govsIn(t: string): string[] {
  return GOVERNORATES.filter((g) => any(t, [g.en, g.ar, ...(GOV_ALIAS[g.id] ?? [])])).map((g) => g.id);
}

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, عشر: 10, عشره: 10 };
function topOf(t: string): number | null {
  const m = /(?:top|first|bottom|highest|lowest|largest|biggest|smallest|اعلى|اكثر|اقل|ادنى|اكبر|اول)\s+(\d{1,2}|[a-z]+|[ء-ي]+)/.exec(t) ?? /(\d{1,2})\s+(?:highest|lowest|largest|biggest|smallest|most|least|top|ministries|governorates|وزارات|محافظات)/.exec(t);
  if (!m) return null;
  const v = /^\d+$/.test(m[1]) ? Number(m[1]) : WORDS[m[1]];
  return v && v > 0 && v <= 20 ? v : null;
}
const ASC = ['lowest', 'least', 'smallest', 'bottom', 'fewest', 'fastest', 'اقل', 'ادنى', 'اصغر', 'اسرع'];

/** "above IQD 500 bn", "over 30%" */
function thresholdOf(t: string): { op: 'gt' | 'lt'; v: number; unit: 'pct' | 'bn' | 'n' } | null {
  const m = /(above|over|more than|greater than|at least|below|under|less than|اكثر من|فوق|اعلى من|اقل من|دون)\s+(?:iqd\s+)?(\d+(?:\.\d+)?)\s*(%|percent|bn|billion|tn|trillion|مليار|ترليون|بالمئه)?/.exec(t);
  if (!m) return null;
  const op = /below|under|less|اقل|دون/.test(m[1]) ? 'lt' : 'gt';
  const n = Number(m[2]);
  const u = m[3] ?? '';
  if (/%|percent|بالمئه/.test(u)) return { op, v: n / 100, unit: 'pct' };
  if (/tn|trillion|ترليون/.test(u)) return { op, v: n * 1000, unit: 'bn' };
  if (/bn|billion|مليار/.test(u)) return { op, v: n, unit: 'bn' };
  return { op, v: n, unit: 'n' };
}

type Parsed = {
  t: string;
  measures: Measure[];
  dim: Dim | null;
  ministries: string[];
  govs: string[];
  top: number | null;
  asc: boolean;
  threshold: ReturnType<typeof thresholdOf>;
  want: { line: boolean; table: boolean; pie: boolean; map: boolean };
  /** says how many, rather than which */
  count: boolean;
};

function parse(text: string): Parsed {
  const t = foldText(text);
  let found = MEASURES.filter((m) => any(t, m.keys));
  // "paid" with "share", "percent" or "rate" is the share paid
  if (found.some((m) => m.id === 'paid') && any(t, ['share', 'percent', '%', 'rate', 'proportion', 'نسبه'])) found.push(measure('paidShare'));
  if (found.some((m) => m.id === 'flagged') && any(t, ['share', 'percent', 'proportion', 'نسبه'])) found.push(measure('flaggedShare'));
  if (found.some((m) => m.id === 'flagged') && any(t, ['value', 'worth', 'قيمه'])) found.push(measure('flaggedValue'));
  const beaten = new Set(found.flatMap((m) => m.beats ?? []));
  found = [...new Set(found)].filter((m) => !beaten.has(m.id));
  const dim: Dim | null = any(t, ['by month', 'monthly', 'per month', 'each month', 'over time', 'trend', 'over the year', 'through the year', 'month by month', 'since january', 'line chart', 'شهري', 'حسب الشهر', 'الاشهر', 'خلال السنه', 'اتجاه', 'تطور', 'عبر الزمن'])
    ? 'month'
    : any(t, ['governorate', 'province', 'region', 'محافظه', 'محافظات', 'map', 'خريطه', 'خارطه'])
      ? 'gov'
      : any(t, ['ministry', 'ministries', 'وزاره', 'وزارات'])
        ? 'ministry'
        : null;
  return {
    t,
    measures: found,
    dim,
    ministries: ministriesIn(t),
    govs: govsIn(t),
    top: topOf(t),
    asc: any(t, ASC),
    threshold: thresholdOf(t),
    want: {
      line: any(t, ['line', 'trend', 'خط', 'اتجاه']),
      table: any(t, ['table', 'list', 'tabulate', 'جدول', 'قائمه']),
      pie: any(t, ['pie', 'donut', 'doughnut', 'دائري', 'كعكه']),
      map: any(t, ['map', 'خريطه', 'خارطه']),
    },
    count: any(t, ['how many', 'number of', 'count', 'كم عدد', 'عدد']),
  };
}

/* ───────────────────────── the SQL ───────────────────────── */

const fq = (table: string) => `\`${GCP.project}.${table}\``;
function sqlFor(m: Measure, dim: Dim, opts: { ids?: string[]; asc?: boolean; limit?: number | null; second?: Measure }): string {
  const table = dim === 'gov' ? (m.govTable ?? m.table) : m.table;
  const key = dim === 'gov' ? 'governorate' : 'ministry';
  const second = opts.second ? `,\n       ${opts.second.expr} AS ${opts.second.alias}` : '';
  const where = [dim === 'month' ? "period >= '2026-01-01'" : 'fiscal_year = 2026', ...(opts.ids?.length ? [`${key}_id IN (${opts.ids.map((i) => `'${dim === 'gov' ? i : i.toUpperCase()}'`).join(', ')})`] : [])];
  if (dim === 'month')
    return `-- ${m.label}, by month\nSELECT FORMAT_DATE('%b', DATE_TRUNC(period, MONTH)) AS month${opts.ids?.length ? `,\n       ${key}_id` : ''},\n       ${m.expr} AS ${m.alias}\nFROM ${fq(table)}\nWHERE ${where.join('\n  AND ')}\nGROUP BY month${opts.ids?.length ? `, ${key}_id` : ''}, DATE_TRUNC(period, MONTH)\nORDER BY DATE_TRUNC(period, MONTH);`;
  return `-- ${m.label}${opts.second ? ` · ${opts.second.label}` : ''}, by ${key}\nSELECT r.${key}_name,\n       ${m.expr} AS ${m.alias}${second}\nFROM ${fq(table)} AS t\nJOIN ${fq(`reference.${key === 'ministry' ? 'ministries' : 'governorates'}`)} AS r USING (${key}_id)\nWHERE ${where.join('\n  AND ')}\nGROUP BY r.${key}_name\nORDER BY ${m.alias} ${opts.asc ? 'ASC' : 'DESC'}${opts.limit ? `\nLIMIT ${opts.limit}` : ''};`;
}
const TABLE_MB: Record<string, number> = { 'finance.budget_lines': 6.2, 'finance.year_end_forecast': 1.4, 'projects.progress': 11.8, 'procurement.contracts': 3, 'procurement.tenders': 9.4, 'procurement.bids': 4.1, 'procurement.ministry_risk_index': 0.6 };

/* ───────────────────────── pieces every reply shares ───────────────────────── */

const ACCESS = L('Checked your access as senior analyst: all 12 ministries, nothing withheld.', 'التحقق من صلاحيتك محللاً أول: الوزارات الـ12 كلها، ولم يُحجب شيء.');
const askedStep = (lang: Lang, intent: string) =>
  L(`Read the question, asked in ${lang === 'ar' ? 'Arabic' : 'English'}, as: ${intent}.`, `قراءة السؤال، المطروح ${lang === 'ar' ? 'بالعربية' : 'بالإنجليزية'}، على أنه: ${intent}.`);
const chosenStep = (tables: string[]) => L(`Chose ${tables.length === 1 ? 'one table' : `${tables.length} tables`}: ${listOf(tables)}.`, `اختيار ${tables.length === 1 ? 'جدول واحد' : `${tables.length} جداول`}: ${listOf(tables)}.`);
const ranStep = (q: Sql[]) => {
  const rows = q.reduce((a, x) => a + x.rows, 0);
  const mb = Math.round(q.reduce((a, x) => a + x.mb, 0) * 10) / 10;
  const s = Math.round(q.reduce((a, x) => a + x.s, 0) * 10) / 10;
  return L(`Wrote the SQL and ran it in BigQuery, ${GCP.region}: ${rows} ${rows === 1 ? 'row' : 'rows'}, ${mb} MB, ${s} s.`, `كتابة SQL وتشغيله في BigQuery، ${GCP.region}: ${rows} صفاً، ${mb} م.ب، ${s} ث.`);
};
const drewStep = (what: string) => L(`Drew ${what}.`, `رسم ${what}.`);

function citesOf(ids: string[], notes?: Record<string, string>): Cite[] {
  return ids
    .map((id) => SOURCES.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s, i) => ({ n: i + 1, name: notes?.[s.id] ?? s.name, note: `${notes?.[s.id] ? s.name : s.records} · ${s.refreshed}` }));
}
const cites1 = (ids: string[]) => ids.map((_, i) => `[${i + 1}]`).join('');

const DIM_NAME: Record<Exclude<Dim, 'month'>, { one: string; many: string; all: (n: number) => string }> = {
  ministry: { one: L('ministry', 'وزارة'), many: L('ministries', 'وزارات'), all: (n) => L(`all ${n} ministries`, `الوزارات الـ${n}`) },
  gov: { one: L('governorate', 'محافظة'), many: L('governorates', 'محافظات'), all: (n) => L(`all ${n} governorates`, `المحافظات الـ${n}`) },
};
const nameOf = (dim: Exclude<Dim, 'month'>, id: string) => (dim === 'ministry' ? ministryById(id).short : govById(id)!.name);
const toOf = (dim: Exclude<Dim, 'month'>, id: string): Place | undefined => (dim === 'ministry' ? { tab: 'tender', q: { min: id } } : { tab: 'tender', q: { gov: id } });

/* ───────────────────────── a measure, ranked ───────────────────────── */

function ranked(p: Parsed, lang: Lang, m: Measure, dim: Exclude<Dim, 'month'>, second?: Measure): Reply {
  const get = (id: string) => (dim === 'ministry' ? m.ministry : m.gov)!(id);
  const ids = dim === 'ministry' ? MINISTRIES.map((x) => x.id) : GOVERNORATES.map((x) => x.id);
  const only = dim === 'ministry' ? p.ministries : p.govs;
  const pick = only.length >= 2 ? only : ids;
  let rows = pick.map((id) => ({ id, v: get(id) }));
  const asc = p.asc;
  rows.sort((a, b) => (asc ? a.v - b.v : b.v - a.v));
  const all = rows.length;
  let thrNote = '';
  if (p.threshold) {
    const th = p.threshold;
    const v = m.unit === 'pct' && th.unit !== 'pct' ? th.v / 100 : th.v;
    const kept = rows.filter((r) => (th.op === 'gt' ? r.v > v : r.v < v));
    thrNote = L(
      ` ${kept.length} of ${all} ${DIM_NAME[dim].many} are ${th.op === 'gt' ? 'above' : 'below'} ${FMT[m.unit](v)}.`,
      ` ${kept.length} من ${all} ${DIM_NAME[dim].many} ${th.op === 'gt' ? 'فوق' : 'دون'} ${FMT[m.unit](v)}.`,
    );
    if (kept.length) rows = kept;
  }
  if (p.top) rows = rows.slice(0, p.top);
  const one = only.length === 1 && !p.top && !p.threshold ? only[0] : null;
  const f = FMT[m.unit];
  const label = (id: string) => nameOf(dim, id);

  // the sentences
  const [r0, r1, r2] = rows;
  const last = rows[rows.length - 1];
  const nat = m.sum ? rows.reduce((a, r) => a + r.v, 0) : m.national;
  let text: string;
  if (one) {
    const order = ids.map((id) => ({ id, v: get(id) })).sort((a, b) => b.v - a.v);
    const rank = order.findIndex((r) => r.id === one) + 1;
    const v = get(one);
    text = L(
      `**${label(one)}**: the ${m.name} is **${f(v)}**${cites1(m.sources)}, ${ord(rank)} highest of ${DIM_NAME[dim].all(ids.length)}. ${m.sum ? `All ${ids.length} together come to ${f(m.national)}.` : `The figure across ${DIM_NAME[dim].all(ids.length)} is ${f(m.national)}.`}`,
      `**${label(one)}**: ${m.name} **${f(v)}**${cites1(m.sources)}، في المرتبة ${rank} من ${ids.length} ${DIM_NAME[dim].many} من الأعلى. ${m.sum ? `ومجموع ${DIM_NAME[dim].all(ids.length)} ${f(m.national)}.` : `والرقم على مستوى ${DIM_NAME[dim].all(ids.length)} ${f(m.national)}.`}`,
    );
  } else {
    const hiW = asc ? L('lowest', 'الأدنى') : L('highest', 'الأعلى');
    const loW = asc ? L('highest', 'الأعلى') : L('lowest', 'الأدنى');
    text = L(
      `**${label(r0.id)}** has the ${hiW} ${m.name}: **${f(r0.v)}**${cites1(m.sources)}${r1 ? `, followed by ${label(r1.id)} (${f(r1.v)})` : ''}${r2 ? ` and ${label(r2.id)} (${f(r2.v)})` : ''}.${rows.length > 3 ? ` ${label(last.id)} has the ${loW}, at ${f(last.v)}.` : ''}${m.sum ? ` Together the ${rows.length} come to **${f(nat)}**${rows.length < ids.length ? ` of ${f(m.national)} across ${DIM_NAME[dim].all(ids.length)}` : ''}.` : ` The figure across ${DIM_NAME[dim].all(ids.length)} is **${f(m.national)}**.`}${thrNote}`,
      `**${label(r0.id)}** ${hiW} في ${m.name}: **${f(r0.v)}**${cites1(m.sources)}${r1 ? `، تليها ${label(r1.id)} (${f(r1.v)})` : ''}${r2 ? ` ثم ${label(r2.id)} (${f(r2.v)})` : ''}.${rows.length > 3 ? ` و${loW} ${label(last.id)} (${f(last.v)}).` : ''}${m.sum ? ` ومجموعها **${f(nat)}**${rows.length < ids.length ? ` من ${f(m.national)} على مستوى ${DIM_NAME[dim].all(ids.length)}` : ''}.` : ` والرقم على مستوى ${DIM_NAME[dim].all(ids.length)} **${f(m.national)}**.`}${thrNote}`,
    );
  }
  if (second) {
    const g2 = (id: string) => (dim === 'ministry' ? second.ministry : second.gov)!(id);
    const top2 = [...rows].sort((a, b) => g2(b.id) - g2(a.id))[0];
    text += L(` On ${second.label.toLowerCase()}, ${label(top2.id)} leads with ${FMT[second.unit](g2(top2.id))}.`, ` وفي ${second.label}، تتقدّم ${label(top2.id)} بـ${FMT[second.unit](g2(top2.id))}.`);
  }

  // the chart: ranked bars, the national figure across them where it is not a sum
  const shown = one ? ids.map((id) => ({ id, v: get(id) })).sort((a, b) => b.v - a.v) : rows;
  const g2 = second ? (id: string) => (dim === 'ministry' ? second.ministry : second.gov)!(id) : null;
  const spec: BarsSpec = {
    kind: 'bars',
    a: m.label,
    fmt: SHORT[m.unit],
    rows: shown.map((r): BarRow => ({
      key: r.id,
      label: label(r.id),
      value: r.v,
      value2: g2 ? g2(r.id) : undefined,
      hi: r.id === one,
      to: toOf(dim, r.id),
      tip: [[m.label, f(r.v)]],
    })),
    b: second ? { label: second.label, fmt: SHORT[second.unit], tip: FMT[second.unit] } : undefined,
    ref: m.sum ? undefined : { v: m.national, label: dim === 'ministry' ? L('All ministries', 'كل الوزارات') : L('All governorates', 'كل المحافظات') },
    max: m.unit === 'pct' ? Math.max(...shown.map((r) => r.v), m.national) * 1.05 : undefined,
    hint: L('Select to open its tenders', 'اختر لفتح مناقصاتها'),
  };
  const title = `${m.label}${second ? ` · ${second.label}` : ''}, ${dim === 'ministry' ? L('by ministry', 'حسب الوزارة') : L('by governorate', 'حسب المحافظة')}${p.top ? L(`, top ${p.top}`, `، أعلى ${p.top}`) : ''}`;
  const table: Answer['table'] = {
    head: [dim === 'ministry' ? L('Ministry', 'الوزارة') : L('Governorate', 'المحافظة'), m.label, ...(second ? [second.label] : []), L('Rank', 'الترتيب')],
    rows: shown.map((r, i) => [label(r.id), f(r.v), ...(g2 ? [FMT[second!.unit](g2(r.id))] : []), String(i + 1)]),
    foot: [m.sum ? L('Total', 'المجموع') : L('All', 'الكل'), f(m.sum ? nat : m.national), ...(second ? [FMT[second.unit](second.national)] : []), ''],
  };
  const sql: Sql = { title: m.label, sql: sqlFor(m, dim, { ids: only.length >= 2 ? only : undefined, asc, limit: p.top, second }), ...job(p.t, table.rows.length, TABLE_MB[dim === 'gov' ? (m.govTable ?? m.table) : m.table] ?? 4) };
  const tables = [...new Set([dim === 'gov' ? (m.govTable ?? m.table) : m.table, ...(second ? [second.table] : []), `reference.${dim === 'ministry' ? 'ministries' : 'governorates'}`])];
  const pieNote = p.want.pie ? L('Shown as bars: shares of twelve or more compare more clearly side by side than as slices.', 'معروضة أعمدةً: مقارنة اثنتي عشرة حصة أو أكثر أوضح جنباً إلى جنب منها شرائحَ.') : undefined;
  const mapNote = p.want.map && dim === 'gov' ? L('Shown as bars to rank the governorates; the Overview has the map.', 'معروضة أعمدةً لترتيب المحافظات، والخريطة في النظرة العامة.') : undefined;
  return {
    kind: 'answer',
    text,
    figures: one
      ? undefined
      : [
          { label: m.sum ? L('Total', 'المجموع') : dim === 'ministry' ? L('All ministries', 'كل الوزارات') : L('All governorates', 'كل المحافظات'), value: m.unit === 'iqd' ? { bn: m.sum ? nat : m.national } : f(m.sum ? nat : m.national) },
          { label: asc ? L('Lowest', 'الأدنى') : L('Highest', 'الأعلى'), value: m.unit === 'iqd' ? { bn: r0.v } : f(r0.v), note: label(r0.id) },
          ...(rows.length > 2 ? [{ label: asc ? L('Highest shown', 'الأعلى بين المعروض') : L('Lowest shown', 'الأدنى بين المعروض'), value: m.unit === 'iqd' ? { bn: last.v } : f(last.v), note: label(last.id) } as Figure] : []),
        ],
    chart: { title, spec, note: pieNote ?? mapNote },
    table,
    tableFirst: p.want.table,
    sql: [sql],
    tables,
    steps: [
      askedStep(lang, L(`${m.name}${second ? ` and ${second.name}` : ''}, ${dim === 'ministry' ? 'by ministry' : 'by governorate'}${one ? `, for ${label(one)}` : only.length >= 2 ? `, for ${listOf(only.map(label))}` : ''}`, `${m.name}${second ? ` و${second.name}` : ''}، ${dim === 'ministry' ? 'حسب الوزارة' : 'حسب المحافظة'}${one ? `، لـ${label(one)}` : only.length >= 2 ? `، لـ${listOf(only.map(label))}` : ''}`)),
      chosenStep(tables),
      ranStep([sql]),
      drewStep(L(`${shown.length} bars, ranked${spec.ref ? ', with the national figure across them' : ''}`, `${shown.length} عموداً مرتبة${spec.ref ? '، مع الرقم الوطني' : ''}`)),
      ACCESS,
    ],
    cites: citesOf(m.sources),
    actions: m.sources.includes('budget') ? [{ label: L('Open Spending', 'فتح الصرف'), to: { tab: 'spending' } }] : m.sources.includes('plan') || m.sources.includes('imagery') ? [{ label: L('Open Projects', 'فتح المشاريع'), to: { tab: 'projects' } }] : [{ label: L('Open Tenders', 'فتح المناقصات'), to: { tab: 'tender' } }],
    follow: followFor(m, dim, lang),
  };
}

/* ───────────────────────── a measure over the year ───────────────────────── */

const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const MONTH_LABELS = MONTHS;

function monthly(p: Parsed, lang: Lang, m: Measure): Reply | null {
  const cites = citesOf(m.sources);
  if (m.id === 'paidShare' || m.id === 'paid' || m.id === 'budget' || m.id === 'yearEnd') {
    const share = SPEND.paid / SPEND.allocated;
    const ms = p.ministries.slice(0, 3);
    const series: LineSeries[] = [
      ...ms.map((id, i) => {
        const b = budgetOf(id);
        return { key: id, label: ministryById(id).short, values: MONTHLY.paid.map((v) => Math.round(((v * (b.paid / b.allocated)) / share) * 1000) / 1000), color: SERIES[i] };
      }),
      { key: 'all', label: ms.length ? L('All ministries', 'كل الوزارات') : L('Paid', 'المدفوع'), values: MONTHLY.paid, color: ms.length ? 'var(--n-2)' : 'var(--gold)' },
      { key: 'plan', label: L('Spending plan', 'خطة الصرف'), values: MONTHLY.plan, color: 'var(--n-1)', dashed: true },
    ];
    const lead = series[0];
    const text = L(
      `${ms.length ? `**${lead.label}** has paid **${fmtPct(lead.values[11], 1)}** of its budget by 9 December, against ${fmtPct(MONTHLY.paid[11], 1)} across all ministries` : `By 9 December **${fmtPct(MONTHLY.paid[11], 1)}** of the 2026 investment budget had been paid`}${cites1(m.sources)}. The plan agreed with the Ministry of Finance has ${fmtPct(MONTHLY.plan[10], 0)} paid by the end of November and all of it by 31 December. Payments ran about ${Math.round((MONTHLY.plan[5] - MONTHLY.paid[5]) * 100)} points behind the plan by June and ${Math.round((MONTHLY.plan[10] - MONTHLY.paid[10]) * 100)} points behind by November.`,
      `${ms.length ? `دفعت **${lead.label}** **${fmtPct(lead.values[11], 1)}** من موازنتها حتى 9 كانون الأول، مقابل ${fmtPct(MONTHLY.paid[11], 1)} لكل الوزارات` : `حتى 9 كانون الأول دُفع **${fmtPct(MONTHLY.paid[11], 1)}** من الموازنة الاستثمارية لعام 2026`}${cites1(m.sources)}. وتقضي الخطة المتفق عليها مع وزارة المالية بصرف ${fmtPct(MONTHLY.plan[10], 0)} بنهاية تشرين الثاني والمبلغ كله في 31 كانون الأول. وتأخر الصرف عن الخطة نحو ${Math.round((MONTHLY.plan[5] - MONTHLY.paid[5]) * 100)} نقطة في حزيران و${Math.round((MONTHLY.plan[10] - MONTHLY.paid[10]) * 100)} نقطة في تشرين الثاني.`,
    );
    const pm = measure('paidShare');
    const sql: Sql = { title: pm.label, sql: sqlFor(pm, 'month', { ids: ms }), ...job(p.t, 12 * (ms.length + 1), 6.2) };
    return {
      kind: 'answer',
      text,
      figures: [
        { label: L('Paid to 9 Dec', 'المدفوع حتى 9 ك1'), value: fmtPct(ms.length ? lead.values[11] : MONTHLY.paid[11], 1), note: ms.length ? lead.label : L('all ministries', 'كل الوزارات') },
        { label: L('Plan for 30 Nov', 'الخطة في 30 ت2'), value: fmtPct(MONTHLY.plan[10], 0) },
        { label: L('Forecast, 31 Dec', 'المتوقع، 31 ك1'), value: fmtPct(ms.length ? budgetOf(ms[0]).yearEnd[1] : SPEND.yearEnd[1], 0), note: L('likely', 'الأرجح') },
      ],
      chart: {
        title: L('Share of the budget paid, by month, 2026', 'نسبة الصرف من الموازنة، حسب الشهر، 2026'),
        spec: { kind: 'lines', months: MONTH_LABELS, series, fmt: (v) => fmtPct(v, 1), axis: (v) => fmtPct(v, 0), min: 0, max: 1, partial: true },
        legend: series.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })),
        note: L('December is to 9 December.', 'كانون الأول حتى 9 منه.'),
      },
      table: {
        head: [L('Month', 'الشهر'), ...series.map((s) => s.label)],
        rows: MONTH_LABELS.map((mo, i) => [mo, ...series.map((s) => fmtPct(s.values[i], 1))]),
      },
      tableFirst: p.want.table,
      sql: [sql],
      tables: ['finance.budget_lines'],
      steps: [askedStep(lang, L(`the share of the budget paid, month by month${ms.length ? `, for ${listOf(ms.map((id) => ministryById(id).short))}` : ''}`, `نسبة الصرف من الموازنة شهراً بشهر${ms.length ? `، لـ${listOf(ms.map((id) => ministryById(id).short))}` : ''}`)), chosenStep(['finance.budget_lines']), ranStep([sql]), drewStep(L(`${series.length} lines over the year`, `${series.length} خطوط على مدى السنة`)), ACCESS],
      cites,
      actions: [{ label: L('Open Spending', 'فتح الصرف'), to: { tab: 'spending' } }],
      follow: followFor(m, 'month', lang),
    };
  }
  if (m.id === 'risk') {
    const ms = (p.ministries.length ? p.ministries : [...MINISTRIES].sort((a, b) => b.risk - a.risk).map((x) => x.id)).slice(0, 3);
    const avg = MONTH_LABELS.map((_, i) => Math.round(MINISTRIES.reduce((a, x) => a + x.trend[i], 0) / MINISTRIES.length));
    const series: LineSeries[] = [
      ...ms.map((id, i) => ({ key: id, label: ministryById(id).short, values: ministryById(id).trend, color: SERIES[i] })),
      { key: 'avg', label: L('Average, 12 ministries', 'المتوسط، 12 وزارة'), values: avg, color: 'var(--n-2)', dashed: true },
    ];
    const lo = Math.min(...series.flatMap((s) => s.values));
    const hi = Math.max(...series.flatMap((s) => s.values));
    const moves = ms.map((id) => {
      const tr0 = ministryById(id).trend;
      return { id, from: tr0[0], to: tr0[11] };
    });
    const text = L(
      `${moves.map((x, i) => (i ? `**${ministryById(x.id).short}** from ${x.from} to **${x.to}**` : `**${ministryById(x.id).short}** moved from ${x.from} in January to **${x.to}** in December`)).join(moves.length === 2 ? ', and ' : ', ')}${cites1(m.sources)}. The average across the 12 ministries went from ${avg[0]} to ${avg[11]}. The index combines the indicators on each ministry’s tenders; a higher index means more to review, not wrongdoing.`,
      `${moves.map((x, i) => (i ? `و**${ministryById(x.id).short}** من ${x.from} إلى **${x.to}**` : `انتقل مؤشر **${ministryById(x.id).short}** من ${x.from} في كانون الثاني إلى **${x.to}** في كانون الأول`)).join('، ')}${cites1(m.sources)}. وانتقل المتوسط للوزارات الـ12 من ${avg[0]} إلى ${avg[11]}. ويجمع المؤشر ما يظهر في مناقصات كل وزارة من مؤشرات؛ وارتفاعه يعني أموراً أكثر للمراجعة، لا مخالفة.`,
    );
    const sql: Sql = { title: m.label, sql: sqlFor(m, 'month', { ids: ms }), ...job(p.t, 12 * (ms.length + 1), 0.6) };
    return {
      kind: 'answer',
      text,
      chart: {
        title: L('Risk index by month, 2026', 'مؤشر المخاطر حسب الشهر، 2026'),
        spec: { kind: 'lines', months: MONTH_LABELS, series, fmt: (v) => String(v), axis: (v) => String(Math.round(v)), min: Math.max(0, Math.floor((lo - 5) / 10) * 10), max: Math.min(100, Math.ceil((hi + 5) / 10) * 10) },
        legend: series.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })),
        note: L('0 to 100. A higher index means more to review.', 'من 0 إلى 100. وارتفاع المؤشر يعني أموراً أكثر للمراجعة.'),
      },
      table: { head: [L('Month', 'الشهر'), ...series.map((s) => s.label)], rows: MONTH_LABELS.map((mo, i) => [mo, ...series.map((s) => String(s.values[i]))]) },
      tableFirst: p.want.table,
      sql: [sql],
      tables: [m.table],
      steps: [askedStep(lang, L(`the risk index month by month for ${listOf(ms.map((id) => ministryById(id).short))}`, `مؤشر المخاطر شهراً بشهر لـ${listOf(ms.map((id) => ministryById(id).short))}`)), chosenStep([m.table]), ranStep([sql]), drewStep(L(`${series.length} lines over the year`, `${series.length} خطوط على مدى السنة`)), ACCESS],
      cites,
      actions: [{ label: L('Open Tenders', 'فتح المناقصات'), to: { tab: 'tender' } }],
      follow: followFor(m, 'month', lang),
    };
  }
  if (m.id === 'flagged' || m.id === 'flaggedValue' || m.id === 'flaggedShare') {
    const vals = FLAGGED_BY_MONTH.map((r) => r.reduce((a, b) => a + b, 0));
    const series: LineSeries[] = [{ key: 'v', label: L('Value with an indicator', 'قيمة ما فيه مؤشر'), values: vals, color: 'var(--gold)' }];
    const peak = vals.slice(0, 11).indexOf(Math.max(...vals.slice(0, 11)));
    const text = L(
      `The value of tenders with at least one indicator rose from **${iqd(vals[0])}** in January to **${iqd(vals[10])}** in November${cites1(m.sources)}, the highest month so far being ${MONTH_LABELS[peak]}. December to the 9th stands at ${iqd(vals[11])}. In all, ${iqd(TOTALS.flaggedValue)} of the ${iqd(TOTALS.value)} monitored this year carries an indicator.`,
      `ارتفعت قيمة المناقصات التي فيها مؤشر واحد على الأقل من **${iqd(vals[0])}** في كانون الثاني إلى **${iqd(vals[10])}** في تشرين الثاني${cites1(m.sources)}، وأعلى شهر حتى الآن ${MONTH_LABELS[peak]}. وبلغت في كانون الأول حتى 9 منه ${iqd(vals[11])}. وفي المجموع يحمل ${iqd(TOTALS.flaggedValue)} من أصل ${iqd(TOTALS.value)} مرصودة هذا العام مؤشراً.`,
    );
    const fm = measure('flaggedValue');
    const sql: Sql = { title: fm.label, sql: sqlFor(fm, 'month', {}), ...job(p.t, 12, 9.4) };
    return {
      kind: 'answer',
      text,
      chart: {
        title: L('Value of tenders with an indicator, by month, 2026', 'قيمة المناقصات التي فيها مؤشر، حسب الشهر، 2026'),
        spec: { kind: 'lines', months: MONTH_LABELS, series, fmt: (v) => iqd(v), axis: (v) => SHORT.iqd(v), min: 0, max: Math.ceil((Math.max(...vals) * 1.15) / 100) * 100, partial: true },
        note: L('December is to 9 December. Monthly figures are national: the demo data does not split them by ministry.', 'كانون الأول حتى 9 منه. والأرقام الشهرية وطنية: لا تقسّمها البيانات التجريبية حسب الوزارة.'),
      },
      table: { head: [L('Month', 'الشهر'), series[0].label], rows: MONTH_LABELS.map((mo, i) => [mo, iqd(vals[i])]), foot: [L('2026 to date', '2026 حتى الآن'), iqd(TOTALS.flaggedValue)] },
      tableFirst: p.want.table,
      sql: [sql],
      tables: ['procurement.tenders'],
      steps: [askedStep(lang, L('the value of tenders with an indicator, month by month', 'قيمة المناقصات التي فيها مؤشر شهراً بشهر')), chosenStep(['procurement.tenders']), ranStep([sql]), drewStep(L('one line over the year', 'خطاً واحداً على مدى السنة')), ACCESS],
      cites,
      actions: [{ label: L('Open Tenders', 'فتح المناقصات'), to: { tab: 'tender' } }],
      follow: followFor(m, 'month', lang),
    };
  }
  return null;
}

/* ───────────────────────── one ministry, one governorate, one tender ───────────────────────── */

function ministryProfile(p: Parsed, lang: Lang, id: string): Reply {
  const mi = ministryById(id);
  const b = budgetOf(id);
  const order = [...MINISTRIES].sort((a, c) => c.risk - a.risk);
  const rank = order.findIndex((x) => x.id === id) + 1;
  const avg = MONTH_LABELS.map((_, i) => Math.round(MINISTRIES.reduce((a, x) => a + x.trend[i], 0) / MINISTRIES.length));
  const paidShare = b.paid / b.allocated;
  const natShare = SPEND.paid / SPEND.allocated;
  const text = L(
    `**${mi.name}** has a 2026 investment budget of **${iqd(b.allocated)}** and has paid **${fmtPct(paidShare, 1)}** of it by 9 December, against ${fmtPct(natShare, 1)} across all ministries; it is forecast to reach ${fmtPct(b.yearEnd[1], 0)} by 31 December [1]. Of its **${fmtInt(mi.tenders)} tenders** this year, ${fmtInt(mi.flagged)} show at least one indicator, worth ${iqd(mi.flaggedValue)} [2]. ${mi.singleBid}% of its competitive tenders drew a single bid (${TOTALS.singleBid.toFixed(0)}% nationally), and its risk index is **${mi.risk}**, ${ord(rank)} of 12. It has ${fmtInt(b.projects)} active projects: ${fmtInt(b.delayed)} delayed and ${fmtInt(b.stalled)} stalled.`,
    `**${mi.name}**: موازنتها الاستثمارية لعام 2026 **${iqd(b.allocated)}**، دفعت منها **${fmtPct(paidShare, 1)}** حتى 9 كانون الأول مقابل ${fmtPct(natShare, 1)} لكل الوزارات، ويُتوقع أن تبلغ ${fmtPct(b.yearEnd[1], 0)} في 31 كانون الأول [1]. ومن **${fmtInt(mi.tenders)} مناقصة** لها هذا العام، في ${fmtInt(mi.flagged)} منها مؤشر واحد على الأقل، بقيمة ${iqd(mi.flaggedValue)} [2]. وتلقّت ${mi.singleBid}% من مناقصاتها التنافسية عطاءً واحداً (${TOTALS.singleBid.toFixed(0)}% على المستوى الوطني)، ومؤشر مخاطرها **${mi.risk}**، في المرتبة ${rank} من 12. ولها ${fmtInt(b.projects)} مشروعاً نشطاً: ${fmtInt(b.delayed)} متأخراً و${fmtInt(b.stalled)} متوقفاً.`,
  );
  const series: LineSeries[] = [
    { key: id, label: mi.short, values: mi.trend, color: 'var(--s1)' },
    { key: 'avg', label: L('Average, 12 ministries', 'المتوسط، 12 وزارة'), values: avg, color: 'var(--n-2)', dashed: true },
  ];
  const vals = [...mi.trend, ...avg];
  const rows: [string, string, string][] = [
    [measure('budget').label, iqd(b.allocated), iqd(SPEND.allocated)],
    [measure('paidShare').label, fmtPct(paidShare, 1), fmtPct(natShare, 1)],
    [measure('yearEnd').label, fmtPct(b.yearEnd[1], 0), fmtPct(SPEND.yearEnd[1], 0)],
    [measure('tenders').label, fmtInt(mi.tenders), fmtInt(TOTALS.tenders)],
    [measure('flagged').label, fmtInt(mi.flagged), fmtInt(TOTALS.flagged)],
    [measure('singleBid').label, `${mi.singleBid}%`, `${TOTALS.singleBid.toFixed(0)}%`],
    [measure('bidders').label, mi.avgBidders.toFixed(1), TOTALS.avgBidders.toFixed(1)],
    [measure('days').label, String(mi.daysToAward), String(TOTALS.daysToAward)],
    [measure('risk').label, String(mi.risk), String(measure('risk').national)],
  ];
  const sql: Sql = {
    title: mi.short,
    sql: `-- ${mi.short}: budget, tenders and indicators, 2026\nSELECT b.allocated_iqd / 1e9 AS allocated_iqd_bn,\n       SAFE_DIVIDE(b.paid_iqd, b.allocated_iqd) AS paid_share,\n       f.likely_share AS likely_share_31_dec,\n       t.tenders, t.with_indicator, t.single_bid_share, t.bidders_per_tender,\n       r.risk_index\nFROM ${fq('finance.budget_lines')} AS b\nJOIN ${fq('finance.year_end_forecast')} AS f USING (ministry_id)\nJOIN ${fq('procurement.v_ministry_tenders_2026')} AS t USING (ministry_id)\nJOIN ${fq('procurement.ministry_risk_index')} AS r USING (ministry_id)\nWHERE ministry_id = '${id.toUpperCase()}' AND b.fiscal_year = 2026;`,
    ...job(p.t, 1, 14.6),
  };
  const tables = ['finance.budget_lines', 'finance.year_end_forecast', 'procurement.tenders', 'procurement.ministry_risk_index'];
  return {
    kind: 'answer',
    text,
    figures: [
      { label: measure('budget').label, value: { bn: b.allocated } },
      { label: measure('paidShare').label, value: fmtPct(paidShare, 1), note: L(`${fmtPct(natShare, 1)} nationally`, `${fmtPct(natShare, 1)} وطنياً`) },
      { label: measure('flagged').label, value: fmtInt(mi.flagged), note: L(`of ${fmtInt(mi.tenders)} tenders`, `من ${fmtInt(mi.tenders)} مناقصة`) },
      { label: measure('risk').label, value: String(mi.risk), note: L(`${ord(rank)} of 12`, `المرتبة ${rank} من 12`) },
    ],
    chart: {
      title: L(`Risk index by month, ${mi.short} and the average`, `مؤشر المخاطر حسب الشهر، ${mi.short} والمتوسط`),
      spec: { kind: 'lines', months: MONTH_LABELS, series, fmt: (v) => String(v), axis: (v) => String(Math.round(v)), min: Math.max(0, Math.floor((Math.min(...vals) - 5) / 10) * 10), max: Math.min(100, Math.ceil((Math.max(...vals) + 5) / 10) * 10) },
      legend: series.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })),
    },
    table: { head: [L('Measure', 'المقياس'), mi.short, L('All ministries', 'كل الوزارات')], rows },
    tableTitle: L(`${mi.short} against all ministries, 2026`, `${mi.short} مقارنة بكل الوزارات، 2026`),
    tableFirst: p.want.table,
    sql: [sql],
    tables,
    steps: [askedStep(lang, L(`a summary of ${mi.name}: budget, tenders, indicators and risk`, `ملخص ${mi.name}: الموازنة والمناقصات والمؤشرات والمخاطر`)), chosenStep(tables), ranStep([sql]), drewStep(L('its risk index over the year against the average', 'مؤشر مخاطرها على مدى السنة مقابل المتوسط')), ACCESS],
    cites: citesOf(['budget', 'tenders']),
    actions: [
      { label: L('Open its tenders', 'فتح مناقصاتها'), to: { tab: 'tender', q: { min: id } }, primary: true },
      { label: L('Open Spending', 'فتح الصرف'), to: { tab: 'spending' } },
    ],
    follow: [
      { text: L(`Show ${mi.short}'s paid share by month`, `اعرض نسبة صرف ${mi.short} حسب الشهر`), lang: UI },
      { text: L(`Compare ${mi.short} and ${ministryById(id === 'moed' ? 'moh' : 'moed').short}`, `قارن ${mi.short} و${ministryById(id === 'moed' ? 'moh' : 'moed').short}`), lang: UI },
      { text: L('Which ministries most often receive a single bid?', 'أي الوزارات تتلقى عطاءً واحداً في الغالب؟'), lang: UI },
    ],
  };
}

function compareMinistries(p: Parsed, lang: Lang, ids: string[]): Reply {
  const ms = ids.slice(0, 4).map((id) => ministryById(id));
  const rows: string[][] = [
    [measure('budget').label, ...ms.map((m) => iqd(budgetOf(m.id).allocated))],
    [measure('paidShare').label, ...ms.map((m) => fmtPct(budgetOf(m.id).paid / budgetOf(m.id).allocated, 1))],
    [measure('yearEnd').label, ...ms.map((m) => fmtPct(budgetOf(m.id).yearEnd[1], 0))],
    [measure('tenders').label, ...ms.map((m) => fmtInt(m.tenders))],
    [measure('flagged').label, ...ms.map((m) => fmtInt(m.flagged))],
    [measure('singleBid').label, ...ms.map((m) => `${m.singleBid}%`)],
    [measure('bidders').label, ...ms.map((m) => m.avgBidders.toFixed(1))],
    [measure('days').label, ...ms.map((m) => String(m.daysToAward))],
    [measure('stalled').label, ...ms.map((m) => fmtInt(budgetOf(m.id).stalled))],
    [measure('risk').label, ...ms.map((m) => String(m.risk))],
  ];
  const [a, b] = ms;
  const pa = budgetOf(a.id).paid / budgetOf(a.id).allocated;
  const pb = budgetOf(b.id).paid / budgetOf(b.id).allocated;
  const text = L(
    `**${a.short}** has paid ${fmtPct(pa, 1)} of its budget and **${b.short}** ${fmtPct(pb, 1)} [1]. ${a.singleBid > b.singleBid ? a.short : b.short} sees more single-bid tenders (${Math.max(a.singleBid, b.singleBid)}% against ${Math.min(a.singleBid, b.singleBid)}%), and ${a.risk > b.risk ? a.short : b.short} has the higher risk index (${Math.max(a.risk, b.risk)} against ${Math.min(a.risk, b.risk)}) [2].${ms.length > 2 ? ` The table has all ${ms.length} side by side.` : ''} A higher index means more to review, not wrongdoing.`,
    `دفعت **${a.short}** ${fmtPct(pa, 1)} من موازنتها و**${b.short}** ${fmtPct(pb, 1)} [1]. والمناقصات بعطاء واحد أكثر في ${a.singleBid > b.singleBid ? a.short : b.short} (${Math.max(a.singleBid, b.singleBid)}% مقابل ${Math.min(a.singleBid, b.singleBid)}%)، ومؤشر المخاطر أعلى في ${a.risk > b.risk ? a.short : b.short} (${Math.max(a.risk, b.risk)} مقابل ${Math.min(a.risk, b.risk)}) [2].${ms.length > 2 ? ` والجدول يضع الوزارات الـ${ms.length} جنباً إلى جنب.` : ''} وارتفاع المؤشر يعني أموراً أكثر للمراجعة، لا مخالفة.`,
  );
  const series: LineSeries[] = ms.map((m, i) => ({ key: m.id, label: m.short, values: m.trend, color: SERIES[i] }));
  const vals = series.flatMap((s) => s.values);
  const sql: Sql = {
    title: L('Side by side', 'جنباً إلى جنب'),
    sql: `-- ${ms.map((m) => m.short).join(', ')}, side by side, 2026\nSELECT ministry_id, allocated_iqd_bn, paid_share, likely_share_31_dec,\n       tenders, with_indicator, single_bid_share, bidders_per_tender,\n       median_days_to_award, stalled_projects, risk_index\nFROM ${fq('reporting.v_ministry_profile_2026')}\nWHERE ministry_id IN (${ms.map((m) => `'${m.id.toUpperCase()}'`).join(', ')});`,
    ...job(p.t, ms.length, 2.2),
  };
  return {
    kind: 'answer',
    text,
    chart: {
      title: L('Risk index by month, 2026', 'مؤشر المخاطر حسب الشهر، 2026'),
      spec: { kind: 'lines', months: MONTH_LABELS, series, fmt: (v) => String(v), axis: (v) => String(Math.round(v)), min: Math.max(0, Math.floor((Math.min(...vals) - 5) / 10) * 10), max: Math.min(100, Math.ceil((Math.max(...vals) + 5) / 10) * 10) },
      legend: series.map((s) => ({ label: s.label, color: s.color })),
    },
    table: { head: [L('Measure', 'المقياس'), ...ms.map((m) => m.short)], rows },
    tableTitle: L(`${listOf(ms.map((m) => m.short))}, side by side, 2026`, `${listOf(ms.map((m) => m.short))} جنباً إلى جنب، 2026`),
    tableFirst: true,
    sql: [sql],
    tables: ['reporting.v_ministry_profile_2026'],
    steps: [askedStep(lang, L(`${listOf(ms.map((m) => m.short))}, side by side`, `${listOf(ms.map((m) => m.short))} جنباً إلى جنب`)), chosenStep(['reporting.v_ministry_profile_2026']), ranStep([sql]), drewStep(L('a table of ten measures and the risk index over the year', 'جدولاً بعشرة مقاييس ومؤشر المخاطر على مدى السنة')), ACCESS],
    cites: citesOf(['budget', 'tenders']),
    actions: [{ label: L('Open Tenders', 'فتح المناقصات'), to: { tab: 'tender' } }],
    follow: [
      { text: L(`Paid share by month for ${listOf(ms.slice(0, 2).map((m) => m.short))}`, `نسبة الصرف حسب الشهر لـ${listOf(ms.slice(0, 2).map((m) => m.short))}`), lang: UI },
      { text: L('Rank all ministries by risk index', 'رتّب كل الوزارات حسب مؤشر المخاطر'), lang: UI },
      { text: L('Which bidders share directors or addresses?', 'أي المتقدمين يشتركون في مدراء أو عناوين؟'), lang: UI },
    ],
  };
}

function govProfile(p: Parsed, lang: Lang, id: string): Reply {
  const g = govById(id)!;
  const gp = GOV_PROJECTS[id];
  const order = [...GOVERNORATES].sort((a, b) => b.share - a.share);
  const rank = order.findIndex((x) => x.id === id) + 1;
  const text = L(
    `**${g.name}**: contracts worth **${iqd(g.value)}** in 2026, of which **${iqd(g.flaggedValue)}** (${fmtPct(g.share, 1)}) are in tenders with at least one indicator [1], ${ord(rank)} of 18 governorates by that share. The most frequent indicator there is ${g.top.toLowerCase()}. It has **${fmtInt(gp.projects)} active projects**: ${fmtInt(gp.delayed)} delayed, ${fmtInt(gp.stalled)} stalled and ${fmtInt(gp.paidAhead)} paid ahead of what imagery shows built [2].`,
    `**${g.name}**: عقود بقيمة **${iqd(g.value)}** في 2026، منها **${iqd(g.flaggedValue)}** (${fmtPct(g.share, 1)}) في مناقصات فيها مؤشر واحد على الأقل [1]، في المرتبة ${rank} من 18 محافظة بهذه النسبة. وأكثر المؤشرات تكراراً فيها: ${g.top}. ولها **${fmtInt(gp.projects)} مشروعاً نشطاً**: ${fmtInt(gp.delayed)} متأخراً و${fmtInt(gp.stalled)} متوقفاً و${fmtInt(gp.paidAhead)} مدفوعاً قبل ما تُظهره الصور من إنجاز [2].`,
  );
  const fs = measure('flaggedShare');
  const spec: BarsSpec = {
    kind: 'bars',
    a: fs.label,
    fmt: SHORT.pct,
    rows: order.map((x) => ({ key: x.id, label: x.name, value: x.share, hi: x.id === id, to: { tab: 'tender', q: { gov: x.id } }, tip: [[fs.label, FMT.pct(x.share)]] as [string, string][] })),
    ref: { v: fs.national, label: L('All governorates', 'كل المحافظات') },
    hint: L('Select to open its tenders', 'اختر لفتح مناقصاتها'),
  };
  const sql: Sql = {
    title: g.name,
    sql: `-- ${g.en}: contracts, indicators and projects, 2026\nSELECT SUM(t.estimate_iqd) / 1e9 AS contract_value_iqd_bn,\n       SUM(IF(t.indicator_count > 0, t.estimate_iqd, 0)) / 1e9 AS value_with_indicator_iqd_bn,\n       (SELECT COUNT(*) FROM ${fq('projects.progress')} WHERE governorate_id = '${id}') AS active_projects\nFROM ${fq('procurement.tenders')} AS t\nWHERE t.governorate_id = '${id}' AND t.fiscal_year = 2026;`,
    ...job(p.t, 1, 21.2),
  };
  return {
    kind: 'answer',
    text,
    figures: [
      { label: measure('value').label, value: { bn: g.value } },
      { label: fs.label, value: fmtPct(g.share, 1), note: L(`${ord(rank)} of 18`, `المرتبة ${rank} من 18`) },
      { label: measure('projects').label, value: fmtInt(gp.projects) },
      { label: L('Delayed or stalled', 'متأخرة أو متوقفة'), value: fmtInt(gp.delayed + gp.stalled) },
    ],
    chart: { title: L(`${fs.label}, by governorate`, `${fs.label}، حسب المحافظة`), spec },
    tableTitle: L(`${g.name} in figures, 2026`, `${g.name} بالأرقام، 2026`),
    table: {
      head: [L('Measure', 'المقياس'), g.name],
      rows: [
        [measure('value').label, iqd(g.value)],
        [measure('flaggedValue').label, iqd(g.flaggedValue)],
        [fs.label, fmtPct(g.share, 1)],
        [measure('projects').label, fmtInt(gp.projects)],
        [measure('delayed').label, fmtInt(gp.delayed)],
        [measure('stalled').label, fmtInt(gp.stalled)],
        [measure('paidAhead').label, fmtInt(gp.paidAhead)],
      ],
    },
    tableFirst: p.want.table,
    sql: [sql],
    tables: ['procurement.tenders', 'projects.progress'],
    steps: [askedStep(lang, L(`a summary of ${g.name}: contracts, indicators and projects`, `ملخص ${g.name}: العقود والمؤشرات والمشاريع`)), chosenStep(['procurement.tenders', 'projects.progress']), ranStep([sql]), drewStep(L('18 governorates by the share of value with an indicator', '18 محافظة حسب نسبة القيمة التي فيها مؤشر')), ACCESS],
    cites: citesOf(['tenders', 'imagery']),
    actions: [{ label: L('Open its tenders', 'فتح مناقصاتها'), to: { tab: 'tender', q: { gov: id } }, primary: true }, { label: L('Open Projects', 'فتح المشاريع'), to: { tab: 'projects' } }],
    follow: [
      { text: L('Stalled projects by governorate', 'المشاريع المتوقفة حسب المحافظة'), lang: UI },
      { text: L('Top 5 governorates by value with an indicator', 'أعلى 5 محافظات في قيمة ما فيه مؤشر'), lang: UI },
      { text: L('Which projects are paid ahead of what is built?', 'أي المشاريع دُفع لها أكثر مما أُنجز؟'), lang: UI },
    ],
  };
}

function tenderList(p: Parsed, lang: Lang): Reply {
  const by: 'value' | 'score' | 'price' = any(p.t, ['risk', 'score', 'riskiest', 'مخاطر', 'درجه']) ? 'score' : any(p.t, ['price', 'overpriced', 'expensive', 'اسعار', 'سعر']) ? 'price' : 'value';
  let list = TENDERS.filter((t) => (!p.ministries.length || p.ministries.includes(t.ministry)) && (!p.govs.length || p.govs.includes(t.gov)));
  if (p.threshold && by === 'value') list = list.filter((t) => (p.threshold!.op === 'gt' ? t.value > p.threshold!.v : t.value < p.threshold!.v));
  const get = (t: Tender) => (by === 'value' ? t.value : by === 'score' ? t.score : t.price);
  list.sort((a, b) => (p.asc ? get(a) - get(b) : get(b) - get(a)));
  if (p.top) list = list.slice(0, p.top);
  const labelBy = by === 'value' ? L('Value', 'القيمة') : by === 'score' ? L('Score', 'الدرجة') : L('Price against similar purchases', 'السعر مقارنة بمشتريات مماثلة');
  const fmt = by === 'value' ? (v: number) => iqd(v) : by === 'score' ? (v: number) => String(v) : (v: number) => `${v}`;
  const where = [...p.ministries.map((id) => ministryById(id).short), ...p.govs.map((id) => govById(id)!.name)];
  if (!list.length) {
    return note(
      L(
        `None of the ${TENDERS.length} tenders on the priority worklist matches ${where.length ? listOf(where) : 'that'}. The worklist holds the tenders with the highest scores this week; the other ${fmtInt(TOTALS.tenders - TENDERS.length)} of 2026 are counted in the figures by ministry.`,
        `لا تطابق أيٌّ من المناقصات الـ${TENDERS.length} في قائمة الأولويات ${where.length ? listOf(where) : 'ذلك'}. تضم القائمة المناقصات ذات الدرجات الأعلى هذا الأسبوع، أما بقية مناقصات 2026 (${fmtInt(TOTALS.tenders - TENDERS.length)}) فتُحسب في الأرقام حسب الوزارة.`,
      ),
      lang,
    );
  }
  const [t0] = list;
  const text = L(
    `${where.length ? `For ${listOf(where)}, ` : ''}${list.length === 1 ? 'one tender' : `${list.length} tenders`} on the priority worklist${p.top ? '' : ' match'}. ${by === 'score' ? 'The highest score' : by === 'price' ? 'The furthest above similar purchases' : 'The largest'} is **${t0.id}**, ${t0.title} (${ministryById(t0.ministry).short}, ${t0.place}): **${by === 'value' ? iqd(t0.value) : by === 'score' ? `${t0.score} of 100` : `${t0.price}, where 100 is the median of similar purchases`}** [1]. ${t0.lead}. Scores point to what deserves review first; they do not establish wrongdoing.`,
    `${where.length ? `في ${listOf(where)}، ` : ''}${list.length === 1 ? 'مناقصة واحدة' : `${list.length} مناقصات`} في قائمة الأولويات. ${by === 'score' ? 'أعلاها درجةً' : by === 'price' ? 'أبعدها عن أسعار المشتريات المماثلة' : 'أكبرها'} **${t0.id}**، ${t0.title} (${ministryById(t0.ministry).short}، ${t0.place}): **${by === 'value' ? iqd(t0.value) : by === 'score' ? `${t0.score} من 100` : `${t0.price}، و100 هو وسيط المشتريات المماثلة`}** [1]. ${t0.lead}. والدرجات تدل على ما يستحق المراجعة أولاً ولا تثبت مخالفة.`,
  );
  const spec: BarsSpec = {
    kind: 'bars',
    a: labelBy,
    fmt: by === 'value' ? SHORT.iqd : (v) => String(v),
    rows: list.map((t) => ({ key: t.id, label: t.title, value: get(t), to: { tab: 'tender', id: t.id }, tip: [[L('Tender', 'المناقصة'), t.id], [L('Ministry', 'الوزارة'), ministryById(t.ministry).short], [L('Stage', 'المرحلة'), t.stage]] as [string, string][] })),
    ref: by === 'price' ? { v: 100, label: L('Median of similar purchases', 'وسيط المشتريات المماثلة') } : undefined,
    max: by === 'score' ? 100 : undefined,
    hint: L('Select to open the tender file', 'اختر لفتح ملف المناقصة'),
  };
  const sql: Sql = {
    title: L('Worklist', 'قائمة الأولويات'),
    sql: `-- Tenders on the priority worklist${where.length ? `, ${where.join(', ')}` : ''}\nSELECT tender_id, title, ministry_id, governorate_id,\n       estimate_iqd / 1e9 AS value_iqd_bn, score, price_index, stage\nFROM ${fq('procurement.v_priority_worklist')}\nWHERE week = DATE '2026-12-06'${p.ministries.length ? `\n  AND ministry_id IN (${p.ministries.map((i) => `'${i.toUpperCase()}'`).join(', ')})` : ''}${p.govs.length ? `\n  AND governorate_id IN (${p.govs.map((i) => `'${i}'`).join(', ')})` : ''}\nORDER BY ${by === 'value' ? 'value_iqd_bn' : by === 'score' ? 'score' : 'price_index'} ${p.asc ? 'ASC' : 'DESC'}${p.top ? `\nLIMIT ${p.top}` : ''};`,
    ...job(p.t, list.length, 3.8),
  };
  return {
    kind: 'answer',
    text,
    chart: { title: L(`Tenders on the worklist, by ${by === 'value' ? 'value' : by === 'score' ? 'score' : 'price against similar purchases'}`, `مناقصات قائمة الأولويات حسب ${by === 'value' ? 'القيمة' : by === 'score' ? 'الدرجة' : 'السعر مقارنة بالمشتريات المماثلة'}`), spec },
    table: {
      head: [L('Tender', 'المناقصة'), L('Title', 'العنوان'), L('Ministry', 'الوزارة'), L('Value', 'القيمة'), L('Score', 'الدرجة'), L('Stage', 'المرحلة')],
      rows: list.map((t) => [t.id, t.title, ministryById(t.ministry).short, iqd(t.value), String(t.score), t.stage]),
      wide: true,
    },
    tableFirst: p.want.table,
    sql: [sql],
    tables: ['procurement.v_priority_worklist'],
    steps: [askedStep(lang, L(`the tenders on the priority worklist${where.length ? ` for ${listOf(where)}` : ''}, by ${by === 'value' ? 'value' : by === 'score' ? 'score' : 'price'}`, `مناقصات قائمة الأولويات${where.length ? ` في ${listOf(where)}` : ''} حسب ${by === 'value' ? 'القيمة' : by === 'score' ? 'الدرجة' : 'السعر'}`)), chosenStep(['procurement.v_priority_worklist']), ranStep([sql]), drewStep(L(`${list.length} bars, ranked`, `${list.length} أعمدة مرتبة`)), ACCESS],
    cites: citesOf(['tenders']),
    actions: [{ label: L(`Open ${t0.id}`, `فتح ${t0.id}`), to: { tab: 'tender', id: t0.id }, primary: true }, { label: L('Open Tenders', 'فتح المناقصات'), to: { tab: 'tender' } }],
    follow: [
      { text: L('Which tenders have the highest scores?', 'أي المناقصات درجاتها الأعلى؟'), lang: UI },
      { text: L('Tenders with an indicator, by ministry', 'المناقصات التي فيها مؤشر حسب الوزارة'), lang: UI },
      { text: L('How much have price checks saved in 2026?', 'كم وفّر تدقيق الأسعار في 2026؟'), lang: UI },
    ],
    caveat: L(`The worklist holds the ${TENDERS.length} tenders with the highest scores this week, not every tender of 2026.`, `تضم قائمة الأولويات المناقصات الـ${TENDERS.length} ذات الدرجات الأعلى هذا الأسبوع، لا كل مناقصات 2026.`),
  };
}

function tenderOne(p: Parsed, lang: Lang, t: Tender): Reply {
  const sev = SEV_LABEL[sevOf(t.score)];
  const flags = t.flags.map((f) => indicatorById(f)).filter(Boolean);
  const text = L(
    `**${t.id}**, ${t.title}, is a ${ministryById(t.ministry).short} tender in ${t.place}, worth **${iqd(t.value)}** [1]. Its score is **${t.score} of 100** (${sev.toLowerCase()}): ${t.lead.charAt(0).toLowerCase()}${t.lead.slice(1)}. ${flags.length} indicators are raised, the strongest first: ${listOf(flags.map((f) => f.name.toLowerCase()))}. It is at the stage “${t.stage}”. An indicator is a reason to review, not a finding.`,
    `**${t.id}**، ${t.title}، مناقصة لـ${ministryById(t.ministry).short} في ${t.place} بقيمة **${iqd(t.value)}** [1]. درجتها **${t.score} من 100** (${sev}): ${t.lead}. وفيها ${flags.length} مؤشرات، أقواها أولاً: ${listOf(flags.map((f) => f.name))}. ومرحلتها «${t.stage}». والمؤشر سبب للمراجعة لا نتيجة.`,
  );
  const sql: Sql = {
    title: t.id,
    sql: `-- ${t.id}: the tender and its indicators\nSELECT t.tender_id, t.title, t.estimate_iqd / 1e9 AS value_iqd_bn, t.stage,\n       s.score, ARRAY_AGG(i.indicator_id ORDER BY i.strength DESC) AS indicators\nFROM ${fq('procurement.tenders')} AS t\nJOIN ${fq('procurement.tender_scores')} AS s USING (tender_id)\nJOIN ${fq('procurement.tender_indicators')} AS i USING (tender_id)\nWHERE t.tender_id = '${t.id}'\nGROUP BY 1, 2, 3, 4, 5;`,
    ...job(p.t, 1, 9.4),
  };
  return {
    kind: 'answer',
    text,
    figures: [
      { label: L('Value', 'القيمة'), value: { bn: t.value } },
      { label: L('Score', 'الدرجة'), value: `${t.score}`, note: sev },
      { label: L('Price against similar purchases', 'السعر مقارنة بمشتريات مماثلة'), value: `${t.price}`, note: L('100 is their median', '100 هو الوسيط') },
      { label: L('Indicators', 'المؤشرات'), value: String(flags.length) },
    ],
    table: { head: [L('Indicator', 'المؤشر'), L('Stage of the process', 'مرحلة الإجراء')], rows: flags.map((f) => [f.name, PHASE_LABEL[f.phase]]) },
    tableTitle: L(`Indicators raised on ${t.id}, strongest first`, `المؤشرات في ${t.id}، أقواها أولاً`),
    tableFirst: true,
    sql: [sql],
    tables: ['procurement.tenders', 'procurement.tender_scores', 'procurement.tender_indicators'],
    steps: [askedStep(lang, L(`tender ${t.id}`, `المناقصة ${t.id}`)), chosenStep(['procurement.tenders', 'procurement.tender_scores', 'procurement.tender_indicators']), ranStep([sql]), drewStep(L('a table of its indicators', 'جدولاً بمؤشراتها')), ACCESS],
    cites: citesOf(['tenders']),
    actions: [{ label: L('Open the tender file', 'فتح ملف المناقصة'), to: { tab: 'tender', id: t.id }, primary: true }],
    follow: [
      { text: L('Which tenders have the highest scores?', 'أي المناقصات درجاتها الأعلى؟'), lang: UI },
      { text: L(`Tell me about the ${ministryById(t.ministry).short} ministry`, `حدّثني عن وزارة ${ministryById(t.ministry).short}`), lang: UI },
    ],
  };
}

/* ───────────────────────── prepared answers ───────────────────────── */

/** SQL for the prepared answers other than T-1162, which has its own three queries */
const PREPARED_SQL: Partial<Record<AnswerId, { table: string[]; sql: string; base: number }>> = {
  yearend: { table: ['finance.budget_lines', 'finance.year_end_forecast'], base: 7.6, sql: `-- Where spending lands by 31 December\nSELECT SAFE_DIVIDE(SUM(b.paid_iqd), SUM(b.allocated_iqd)) AS paid_share,\n       SUM(f.low_share * b.allocated_iqd) / SUM(b.allocated_iqd) AS low,\n       SUM(f.likely_share * b.allocated_iqd) / SUM(b.allocated_iqd) AS likely,\n       SUM(f.high_share * b.allocated_iqd) / SUM(b.allocated_iqd) AS high\nFROM ${fq('finance.budget_lines')} AS b\nJOIN ${fq('finance.year_end_forecast')} AS f USING (ministry_id)\nWHERE b.fiscal_year = 2026;` },
  cash2027: { table: ['finance.payment_schedule', 'finance.cash_forecast_2027'], base: 12.4, sql: `-- Payments due January to June 2027\nSELECT month, SUM(scheduled_iqd) / 1e9 AS scheduled_iqd_bn,\n       SUM(likely_iqd) / 1e9 AS likely_iqd_bn, SUM(low_iqd) / 1e9 AS low, SUM(high_iqd) / 1e9 AS high\nFROM ${fq('finance.cash_forecast_2027')}\nGROUP BY month ORDER BY month;` },
  health: { table: ['finance.budget_lines'], base: 6.2, sql: `-- Ministry of Health against all ministries, by month\nSELECT FORMAT_DATE('%b', period) AS month,\n       SAFE_DIVIDE(SUM(IF(ministry_id = 'MOH', paid_iqd, 0)), SUM(IF(ministry_id = 'MOH', allocated_iqd, 0))) AS health,\n       SAFE_DIVIDE(SUM(paid_iqd), SUM(allocated_iqd)) AS all_ministries\nFROM ${fq('finance.budget_lines')}\nWHERE fiscal_year = 2026\nGROUP BY period ORDER BY period;` },
  stalled: { table: ['projects.progress', 'finance.budget_lines'], base: 18.0, sql: `-- Paid on stalled projects, by ministry\nSELECT ministry_id, COUNTIF(status = 'stalled') AS stalled,\n       SUM(IF(status = 'stalled', paid_2026_iqd, 0)) / 1e9 AS paid_on_stalled_iqd_bn\nFROM ${fq('projects.progress')}\nGROUP BY ministry_id ORDER BY paid_on_stalled_iqd_bn DESC;` },
  paidahead: { table: ['projects.progress', 'procurement.payments'], base: 25.8, sql: `-- Projects paid ahead of what imagery shows built\nSELECT project_id, title, paid_share, certified_share, built_share,\n       (paid_share - built_share) * value_iqd / 1e9 AS paid_beyond_iqd_bn\nFROM ${fq('projects.progress')}\nWHERE paid_share - built_share > 0.1\nORDER BY paid_beyond_iqd_bn DESC;` },
  schools: { table: ['projects.progress', 'reference.governorates'], base: 11.8, sql: `-- School projects delayed or stalled, by governorate\nSELECT g.governorate_name, COUNTIF(p.status = 'delayed') AS delayed,\n       COUNTIF(p.status = 'stalled') AS stalled\nFROM ${fq('projects.progress')} AS p\nJOIN ${fq('reference.governorates')} AS g USING (governorate_id)\nWHERE p.kind = 'school'\nGROUP BY g.governorate_name ORDER BY delayed + stalled DESC;` },
  savings: { table: ['procurement.reviews', 'procurement.payments'], base: 3.4, sql: `-- Value recovered or avoided after review, 2026\nSELECT outcome, SUM(value_iqd) / 1e9 AS value_iqd_bn, COUNT(*) AS cases\nFROM ${fq('procurement.reviews')}\nWHERE decided_on >= '2026-01-01'\nGROUP BY outcome ORDER BY value_iqd_bn DESC;` },
  singlebid: { table: ['procurement.tenders', 'procurement.bids'], base: 13.5, sql: `-- Share of competitive tenders with one bid, by ministry\nSELECT t.ministry_id,\n       SAFE_DIVIDE(COUNTIF(b.n = 1), COUNT(*)) AS single_bid_share\nFROM ${fq('procurement.tenders')} AS t\nJOIN (SELECT tender_id, COUNT(*) AS n FROM ${fq('procurement.bids')} GROUP BY tender_id) AS b USING (tender_id)\nWHERE t.method = 'open' AND t.fiscal_year = 2026\nGROUP BY t.ministry_id ORDER BY single_bid_share DESC;` },
  suppliers: { table: ['supplier_graph.nodes', 'supplier_graph.edges'], base: 60.0, sql: `-- Bidders that share a director, address, phone or account\nGRAPH supplier_graph.procurement\nMATCH (a:Company)-[:DIRECTOR|ADDRESS|PHONE|ACCOUNT]->(x)<-[:DIRECTOR|ADDRESS|PHONE|ACCOUNT]-(b:Company)\nWHERE a.company_id < b.company_id\n  AND EXISTS { (a)-[:BID]->(t:Tender)<-[:BID]-(b) }\nRETURN a.name, b.name, LABELS(x)[0] AS shared, COUNT(t) AS tenders_together;` },
  matched: { table: ['registry.registrations', 'registry.companies'], base: 31.0, sql: `-- Company records matched this week, by the evidence that decided it\nSELECT decided_on_field, COUNT(*) AS records\nFROM ${fq('registry.registrations')}\nWHERE matched_at >= '2026-12-06'\nGROUP BY decided_on_field ORDER BY records DESC;` },
};

export function fromAnswer(a: Answer, lang: Lang): Reply {
  const lead = a.id === 'imaging';
  const prep = PREPARED_SQL[a.id];
  const steps = [askedStep(lang, a.intent), ...a.steps, a.access ?? ACCESS];
  if (lead) {
    return {
      kind: 'answer',
      id: a.id,
      text: a.say?.[UI] ?? a.text,
      say: a.say,
      figures: a.figures,
      chart: { title: a.chart.title, spec: a.chart.spec, legend: a.chart.legend, note: a.chart.note },
      table: a.table,
      caveat: a.caveat,
      sql: QUERIES.map((q) => ({ title: q.title, sql: q.sql, rows: q.rows, mb: q.mb, s: q.s })),
      tables: AGENT.tables.filter((t) => t.used).map((t) => t.name),
      steps: [
        askedStep(lang, a.intent),
        L(`Data agent “${AGENT.name}” chose 2 of its 5 tables: procurement.bid_lines and procurement.contract_lines.`, `اختار وكيل البيانات «${AGENT.name}» جدولين من جداوله الخمسة: procurement.bid_lines وprocurement.contract_lines.`),
        L(`Wrote 3 queries and ran them in BigQuery, ${JOB.where}: ${JOB.rows} rows, ${JOB.mb} MB, ${JOB.s} s.`, `كتابة 3 استعلامات وتشغيلها في BigQuery، ${JOB.where}: ${JOB.rows} صفاً، ${JOB.mb} م.ب، ${JOB.s} ث.`),
        ...a.steps.slice(3),
        AGENT.withheld,
      ],
      cites: CITES.map((c) => ({ n: c.n, name: c.title, note: c.note, table: c.table })),
      actions: HANDOFFS.map((h) => ({ label: h.label, sub: h.sub, to: h.to, primary: h.primary })),
      follow: FOLLOW.map((f) => ({ text: f.text, lang: f.lang, to: f.to, where: f.where })),
    };
  }
  const sql: Sql[] = prep ? [{ title: a.short, sql: prep.sql, ...job(a.id, a.table.rows.length, prep.base) }] : [];
  return {
    kind: 'answer',
    id: a.id,
    text: a.say?.[UI] ?? a.text,
    say: a.say,
    figures: a.figures,
    chart: { title: a.chart.title, spec: a.chart.spec, legend: a.chart.legend, note: a.chart.note },
    table: a.table,
    caveat: a.caveat,
    sql,
    tables: prep?.table ?? [],
    steps: prep ? [steps[0], chosenStep(prep.table), ranStep(sql), ...steps.slice(1)] : steps,
    cites: citesOf(a.sources, a.sourceNote),
    actions: a.links.map((l, i) => ({ label: l.label, to: l.to, primary: i === 0 })),
    follow: a.next.map((id) => {
      const n = ANSWERS.find((x) => x.id === id)!;
      const l = askedIn(id);
      return { text: n.q[l], lang: l };
    }),
  };
}

/* ───────────────────────── replies that are not answers ───────────────────────── */

const UI: Lang = AR ? 'ar' : 'en';

export const STARTERS: Follow[] = [
  { text: L('Chart the share of the budget paid by ministry', 'ارسم نسبة الصرف من الموازنة حسب الوزارة'), lang: UI },
  { text: L('Top 5 governorates by value with an indicator', 'أعلى 5 محافظات في قيمة ما فيه مؤشر'), lang: UI },
  { text: L('Risk index trend for Health and Education', 'اتجاه مؤشر المخاطر للصحة والتربية'), lang: UI },
  { text: L('Compare Electricity and Oil', 'قارن الكهرباء والنفط'), lang: UI },
  { text: L('Which tenders have the highest scores?', 'أي المناقصات درجاتها الأعلى؟'), lang: UI },
  { text: L('Tell me about Basra', 'حدّثني عن البصرة'), lang: UI },
];

function note(text: string, lang: Lang, follow: Follow[] = STARTERS.slice(0, 4)): Reply {
  return { kind: 'note', text, sql: [], tables: [], steps: [askedStep(lang, L('a question outside the data', 'سؤالاً خارج البيانات'))], cites: [], actions: [], follow };
}

const HELP = L(
  'I answer from the platform’s data: the 2026 investment budget and its payments, tenders and their indicators, suppliers and the links between them, and projects measured from satellite imagery. Ask for a figure, a ranking, a comparison or a trend, by ministry, governorate or month, and I will chart it, show the table and the SQL, and say where each figure comes from.',
  'أجيب من بيانات المنصة: الموازنة الاستثمارية لعام 2026 ومدفوعاتها، والمناقصات ومؤشراتها، والمجهّزون والروابط بينهم، والمشاريع المقيسة من صور الأقمار الصناعية. اطلب رقماً أو ترتيباً أو مقارنة أو اتجاهاً، حسب الوزارة أو المحافظة أو الشهر، فأرسمه وأعرض الجدول واستعلام SQL ومصدر كل رقم.',
);

/* ───────────────────────── the answer to a question ───────────────────────── */

/** the prepared question closest to what was typed, with its score */
function prepared(t: string): { id: AnswerId; score: number } | null {
  for (const a of ANSWERS) if (foldText(a.q.en) === t || foldText(a.q.ar) === t) return { id: a.id, score: 99 };
  let best: { id: AnswerId; score: number } | null = null;
  for (const a of ANSWERS) {
    const score = a.keys.reduce((s, [k, w]) => (t.includes(foldText(k)) ? s + w : s), 0);
    if (score > (best?.score ?? 0)) best = { id: a.id, score };
  }
  return best && best.score >= 3 ? best : null;
}

export function respond(text: string): Reply {
  const lang: Lang = isArabic(text) ? 'ar' : 'en';
  const p = parse(text);
  const t = p.t;

  if (!t) return note(HELP, lang);
  if (/^(hi|hello|hey|salam|good (morning|afternoon|evening)|مرحبا|اهلا|السلام عليكم|صباح الخير|مساء الخير)\b/.test(t) && t.split(' ').length <= 4)
    return note(L(`Good morning. ${HELP}`, `صباح الخير. ${HELP}`), lang);
  if (any(t, ['what can you', 'help', 'how do i', 'what do you', 'ماذا تستطيع', 'مساعده', 'ماذا يمكنك']) && !p.measures.length) return note(HELP, lang);
  if (any(t, ['corrupt', 'fraud', 'guilty', 'steal', 'bribe', 'criminal', 'فساد', 'فاسد', 'رشوه', 'سرقه', 'مجرم', 'احتيال']))
    return note(
      L(
        'The platform does not decide who is corrupt, and neither do I. It finds tenders, payments and supplier links whose indicators deserve a review, and shows the evidence for each. Whether anything was wrong is for the committee, the auditor or the inspector general to establish. I can show you where the indicators are concentrated.',
        'لا تحدّد المنصة من هو فاسد، ولا أفعل ذلك أنا. إنها تجد المناقصات والمدفوعات وروابط المجهّزين التي تستحق مؤشراتها المراجعة، وتعرض دليل كل منها. أما ثبوت المخالفة فمن شأن اللجنة أو ديوان الرقابة المالية أو المفتش العام. أستطيع أن أريك أين تتركز المؤشرات.',
      ),
      lang,
      [
        { text: L('Tenders with an indicator, by ministry', 'المناقصات التي فيها مؤشر حسب الوزارة'), lang: UI },
        { text: L('Top 5 governorates by value with an indicator', 'أعلى 5 محافظات في قيمة ما فيه مؤشر'), lang: UI },
        { text: L('Which tenders have the highest scores?', 'أي المناقصات درجاتها الأعلى؟'), lang: UI },
      ],
    );

  // a tender named by its number
  // the first four-digit number that is not a year (so MOE-2026-T-0417 reads as 0417)
  const num = [...t.matchAll(/(?<!\d)(\d{4})(?!\d)/g)].map((m) => m[1]).find((n) => !/^20(2[4-7])$/.test(n));
  if (num) {
    if (num === T1162.id.slice(-4)) return fromAnswer(ANSWERS.find((a) => a.id === 'imaging')!, lang);
    const hit = TENDERS.find((x) => x.id.endsWith(num));
    if (hit) return tenderOne(p, lang, hit);
  }

  const prep = prepared(t);
  const explicit = !!p.dim || !!p.top || !!p.threshold || p.want.line || p.want.table || p.want.pie || p.ministries.length > 0 || p.govs.length > 0;
  if (prep && (prep.score >= 99 || !explicit || !p.measures.length)) {
    // a prepared answer, unless the question names a place or a breakdown the prepared answer does not have
    if (prep.score >= 6 || !(p.ministries.length || p.govs.length) || !explicit) return fromAnswer(ANSWERS.find((a) => a.id === prep.id)!, lang);
  }

  // tenders as a list
  const tenderWords = any(t, ['tender', 'مناقص']);
  const listish = any(t, ['which tender', 'largest tender', 'biggest tender', 'top tender', 'highest score', 'riskiest tender', 'tenders above', 'tenders over', 'tenders in', 'list tender', 'list the tender', 'show tender', 'show me tender', 'tenders for', 'اي المناقصات', 'اكبر المناقصات', 'المناقصات في', 'درجاتها الاعلى', 'قائمه المناقصات']);
  if (tenderWords && (listish || ((p.ministries.length || p.govs.length) && !p.count && p.measures.every((m) => m.id === 'tenders'))) && p.dim !== 'ministry' && p.dim !== 'gov' && p.dim !== 'month')
    return tenderList(p, lang);

  const [m1, m2] = p.measures;
  if (m1) {
    if (p.dim === 'month' || (p.want.line && !p.dim)) {
      const r = monthly(p, lang, m1);
      if (r) return r;
      const fallback = ranked(p, lang, m1, m1.ministry ? 'ministry' : 'gov');
      fallback.text = L(`Monthly figures for this are not in the demo data, so here it is by ${m1.ministry ? 'ministry' : 'governorate'}. `, `الأرقام الشهرية لهذا غير موجودة في البيانات التجريبية، فإليك ${m1.ministry ? 'حسب الوزارة' : 'حسب المحافظة'}. `) + fallback.text;
      return fallback;
    }
    let dim: Exclude<Dim, 'month'> = p.dim === 'gov' || (!p.dim && p.govs.length && !p.ministries.length) ? 'gov' : 'ministry';
    if (dim === 'gov' && !m1.gov) {
      const r = ranked(p, lang, m1, 'ministry');
      r.text = L('That figure is kept by ministry, not by governorate, so here it is by ministry. ', 'هذا الرقم محفوظ حسب الوزارة لا حسب المحافظة، فإليك حسب الوزارة. ') + r.text;
      return r;
    }
    if (dim === 'ministry' && !m1.ministry) dim = 'gov';
    const second = m2 && (dim === 'ministry' ? m2.ministry : m2.gov) && m2.id !== m1.id ? m2 : undefined;
    return ranked(p, lang, m1, dim, second);
  }

  // a place with no measure: a summary, or a comparison
  if (p.ministries.length >= 2) return compareMinistries(p, lang, p.ministries);
  if (p.ministries.length === 1) return ministryProfile(p, lang, p.ministries[0]);
  if (p.govs.length >= 1) return govProfile(p, lang, p.govs[0]);
  if (prep) return fromAnswer(ANSWERS.find((a) => a.id === prep.id)!, lang);
  if (tenderWords) return tenderList(p, lang);

  return note(
    L(
      `I couldn’t match that to the platform’s data. ${HELP}`,
      `لم أجد ما يطابق ذلك في بيانات المنصة. ${HELP}`,
    ),
    lang,
  );
}

/** what to ask after an answer about a measure */
function followFor(m: Measure, dim: Dim, _lang: Lang): Follow[] {
  const out: Follow[] = [];
  if (dim !== 'gov' && m.gov) out.push({ text: L(`${m.label} by governorate`, `${m.label} حسب المحافظة`), lang: UI });
  if (dim !== 'ministry' && m.ministry) out.push({ text: L(`${m.label} by ministry`, `${m.label} حسب الوزارة`), lang: UI });
  const related: Record<string, string> = {
    budget: 'paidShare', paid: 'yearEnd', paidShare: 'yearEnd', committed: 'paidShare', yearEnd: 'paidShare', projects: 'stalled', delayed: 'stalled', stalled: 'paidAhead', paidAhead: 'stalled',
    value: 'flaggedShare', tenders: 'singleBid', flagged: 'flaggedShare', flaggedValue: 'flaggedShare', flaggedShare: 'singleBid', singleBid: 'bidders', bidders: 'singleBid', days: 'singleBid', risk: 'singleBid',
  };
  const r = measure(related[m.id] ?? 'risk');
  out.push({ text: L(`${r.label} by ministry`, `${r.label} حسب الوزارة`), lang: UI });
  if (dim !== 'month' && (m.id === 'paidShare' || m.id === 'risk' || m.id === 'flagged' || m.id === 'flaggedValue')) out.push({ text: L(`${m.label} by month`, `${m.label} حسب الشهر`), lang: UI });
  if (out.length < 3) out.push({ text: L('Where will spending land by 31 December?', 'أين سيستقر الصرف في 31 كانون الأول؟'), lang: UI });
  return out.slice(0, 3);
}

