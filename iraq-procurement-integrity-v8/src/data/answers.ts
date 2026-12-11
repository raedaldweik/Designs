import { AR, L } from '../lib/i18n';
import { fmtInt, fmtPct, iqd } from '../lib/format';
import { BUDGET, budgetOf, FORECAST_2027, MONTHLY, PROJECT_TOTALS, PROJECTS, SAVINGS, SPEND, STATUS_LABEL, type ProjectStatus } from './spend';
import { MINISTRIES, ministryById, TOTALS } from './ministries';
import { govById } from './governorates';
import { LINKS, NODES, RINGS, type LinkKind } from './network';
import { HERO_ID } from './tenders';
import { EXPOSURE, WASIT } from './story';
import type { Place } from './tour';

/**
 * Scripted. The questions the Ask page can answer in this build, each with its answer, chart, figures, sources
 * and the steps taken. Every figure is read from spend.ts or the older sample files, or derived from them as
 * noted beside it, so an answer agrees with the page it links to. Nothing here is generated at run time.
 */

export type AnswerId = 'stalled' | 'yearend' | 'paidahead' | 'exposure' | 'cash2027' | 'health' | 'schools' | 'savings' | 'singlebid' | 'suppliers' | 'matched';
export type GroupId = 'spending' | 'projects' | 'tenders' | 'suppliers';
export type Lang = 'en' | 'ar';

/* ───────────────────────── chart specifications ───────────────────────── */

export type BarRow = { key: string; label: string; value: number; value2?: number; to?: Place; tip?: [string, string][]; note?: string; hi?: boolean };
export type BarsSpec = {
  kind: 'bars';
  rows: BarRow[];
  /** the measure the bars show, and how its values are written */
  a: string;
  fmt: (v: number) => string;
  /** a second measure in its own column, on its own scale */
  b?: { label: string; fmt: (v: number) => string; /** in the readout, where the unit is not in view */ tip?: (v: number) => string };
  /** a reference drawn across every bar, such as a national figure */
  ref?: { v: number; label: string };
  max?: number;
  /** what choosing a row does, at the foot of its readout */
  hint?: string;
  /** a status row, kept apart from the measured rows */
  status?: string[];
};
export type TrendSpec = {
  kind: 'trend';
  months: string[];
  plan: number[];
  paid: number[];
  /** how far through December today is, 0–1 */
  today: number;
  /** forecast share paid by 31 December: low, likely, high */
  band: [number, number, number];
  paidLabel: string;
  compare?: { label: string; values: number[] };
};
export type CashSpec = { kind: 'cash'; months: string[]; scheduled: number[]; likely: number[]; low: number[]; high: number[] };
export type GapRow = { key: string; label: string; sub: string; paid: number; certified: number; built: number; status: ProjectStatus; to: Place };
export type GapSpec = { kind: 'gap'; rows: GapRow[] };
export type MapRow = { gov: string; label: string; delayed: number; stalled: number; note?: string };
export type MapSpec = { kind: 'map'; rows: MapRow[]; note: string };
export type MiniNode = { id: string; kind: 'company' | 'person' | 'address' | 'phone' | 'account'; label: string; sub?: string };
export type MiniGroup = { id: string; name: string; where: string; nodes: MiniNode[]; links: { s: string; t: string; kind: LinkKind }[]; tenders: number; awarded: number };
export type GraphSpec = { kind: 'graph'; groups: MiniGroup[] };
/** paid and seen built for ranked rows, with the two thresholds of the question drawn as guides */
export type DumbbellRow = { key: string; rank: number; label: string; title: string; sub: string; paid: number; built: number; gapBn: number; to?: Place };
export type DumbbellSpec = { kind: 'dumbbell'; rows: DumbbellRow[]; guides: [number, number] };
export type ChartSpec = BarsSpec | TrendSpec | CashSpec | GapSpec | MapSpec | GraphSpec | DumbbellSpec;

/** a headline figure in the strip at the top of an answer: a count or text, or an amount in IQD bn */
export type Figure = { label: string; value: string | { bn: number }; note?: string };

export type Answer = {
  id: AnswerId;
  group: GroupId;
  /** the question as it is asked in each language */
  q: Record<Lang, string>;
  /** a few words for the question, on its chip in the history */
  short: string;
  /** what the question was understood to ask, said back in the first step */
  intent: string;
  /** keywords in both languages and their weight; matched after letter variants are folded */
  keys: [string, number][];
  /** 2–3 sentences; key figures in **bold** */
  text: string;
  /** where the figures already say most of the text: the sentence the strip leads with instead, and a caution under it */
  lead?: string;
  caveat?: string;
  /** the headline figures, in the strip at the top of the answer */
  figures: Figure[];
  chart: { title: string; spec: ChartSpec; legend?: { label: string; color: string; dashed?: boolean; box?: boolean; dot?: boolean }[]; note?: string };
  /** `wide`: too many columns to sit beside the chart, so the chart panel switches between the chart and the table */
  table: { head: string[]; rows: string[][]; foot?: string[]; wide?: boolean };
  /** ids from SOURCES in spend.ts */
  sources: string[];
  /** what an answer used of a source, where it is narrower than the whole source */
  sourceNote?: Record<string, string>;
  /** what was done after the question was understood, in order; the access check closes the list */
  steps: string[];
  access?: string;
  links: { label: string; to: Place }[];
  next: AnswerId[];
};

/* ───────────────────────── helpers ───────────────────────── */

/** IQD 1.31 tn, kept on one line inside a sentence */
const m = (bn: number) => iqd(bn).replace(/ /g, '\u00A0');
const pct0 = (v: number) => fmtPct(v, 0);
const pct1 = (v: number) => fmtPct(v, 1);
const short = (id: string) => ministryById(id).short;
const n = fmtInt;
const MONTHS = MONTHLY.months;
const ALL_ACCESS = L('Checked that your role can see all 12 ministries: nothing was withheld.', 'التحقق من أن صلاحيتك تشمل الوزارات الـ12 كلها، فلم يُحجب شيء.');

/* ───────────────────────── 1. Stalled projects by ministry ───────────────────────── */

/**
 * Paid on stalled projects in 2026, by ministry. Derived: the ministry's 2026 payments shared across its projects
 * by count, at 0.7 of the average for a stalled project, because works stopped part way through the year and
 * the payments with them. Adds up to IQD 973.7 bn of the IQD 17.3 tn paid in 2026.
 */
const STALLED_DRAW = 0.7;
export const STALLED = BUDGET.map((b) => ({ id: b.id, projects: b.projects, stalled: b.stalled, paid: b.paid, onStalled: Math.round(((b.paid * b.stalled) / b.projects) * STALLED_DRAW * 10) / 10 })).sort(
  (a, b) => b.stalled - a.stalled || b.onStalled - a.onStalled,
);
/** the ministries named in the chart; the rest share a row */
const STALLED_SHOWN = 7;
const stalledPaid = Math.round(STALLED.reduce((a, s) => a + s.onStalled, 0) * 10) / 10;
const [s1, s2, s3] = STALLED;

const stalled: Answer = {
  id: 'stalled',
  group: 'projects',
  q: { en: 'Which ministries have the most stalled projects, and how much has been paid on them?', ar: 'ما الوزارات التي لديها أكثر المشاريع المتلكئة، وكم صُرف عليها؟' },
  short: L('Stalled projects by ministry', 'المتلكئة حسب الوزارة'),
  intent: L('stalled projects counted by ministry, with what was paid on them in 2026', 'عدد المشاريع المتلكئة حسب الوزارة، وما صُرف عليها في 2026'),
  keys: [['stall', 4], ['stopped', 2], ['no change', 2], ['not moving', 2], ['halted', 2], ['delay', 1], ['متلكي', 4], ['تلكو', 4], ['متوقف', 2], ['توقف', 2], ['متاخر', 1]],
  text: L(
    `**${PROJECT_TOTALS.stalled} projects** are stalled across the 12 ministries, with no visible change on site for 90 days or more. **${short(s1.id)} has the most, with ${s1.stalled}**, followed by ${short(s2.id)} with ${s2.stalled} and ${short(s3.id)} with ${s3.stalled}. **${m(stalledPaid)}** has been paid on these projects in 2026, ${pct1(stalledPaid / SPEND.paid)} of all payments this year.`,
    `يوجد **${PROJECT_TOTALS.stalled} مشروع متلكئ** في الوزارات الـ12، أي مشاريع لم يظهر في مواقعها أي تغيّر منذ 90 يوماً أو أكثر. **أكثرها في ${short(s1.id)} بـ${s1.stalled} مشروعاً**، تليها ${short(s2.id)} بـ${s2.stalled} مشروعاً ثم ${short(s3.id)} بـ${s3.stalled} مشروعاً. وصُرف على هذه المشاريع في 2026 **${m(stalledPaid)}**، أي ${pct1(stalledPaid / SPEND.paid)} من مجمل الصرف هذا العام.`,
  ),
  figures: [
    { label: L('Stalled projects', 'المشاريع المتلكئة'), value: n(PROJECT_TOTALS.stalled), note: L(`of ${n(PROJECT_TOTALS.active)} active, unchanged for 90 days or more`, `من ${n(PROJECT_TOTALS.active)} مشروع قائم، بلا تغيّر 90 يوماً أو أكثر`) },
    { label: L('Paid on them in 2026', 'المصروف عليها في 2026'), value: { bn: stalledPaid }, note: L(`${pct1(stalledPaid / SPEND.paid)} of all payments this year`, `${pct1(stalledPaid / SPEND.paid)} من مجمل الصرف هذا العام`) },
    { label: L('Most stalled', 'أكثرها تلكؤاً'), value: short(s1.id), note: L(`${s1.stalled} projects, then ${short(s2.id)} with ${s2.stalled}`, `${s1.stalled} مشروعاً، تليها ${short(s2.id)} بـ${s2.stalled}`) },
  ],
  chart: {
    title: L('Stalled projects and what was paid on them in 2026, by ministry', 'المشاريع المتلكئة وما صُرف عليها في 2026، حسب الوزارة'),
    spec: {
      kind: 'bars',
      a: L('Stalled projects', 'المشاريع المتلكئة'),
      fmt: n,
      b: { label: L('Paid on them in 2026, IQD bn', 'المصروف عليها في 2026، مليار د.ع'), fmt: (v) => v.toFixed(1), tip: iqd },
      hint: L('Select to open these projects', 'اختر لفتح هذه المشاريع'),
      rows: [
        ...STALLED.slice(0, STALLED_SHOWN).map((s) => ({
          key: s.id,
          label: short(s.id),
          value: s.stalled,
          value2: s.onStalled,
          to: { tab: 'projects' as const, q: { status: 'stalled', m: s.id } },
          tip: [
            [L('Of its active projects', 'من مشاريع الوزارة القائمة'), L(`${s.stalled} of ${n(s.projects)}, ${pct1(s.stalled / s.projects)}`, `${s.stalled} من ${n(s.projects)}، ${pct1(s.stalled / s.projects)}`)],
            [L('Share of its 2026 payments', 'نسبتها من صرف الوزارة في 2026'), pct1(s.onStalled / s.paid)],
          ] as [string, string][],
        })),
        {
          key: 'rest',
          label: L(`${STALLED.length - STALLED_SHOWN} other ministries`, `${STALLED.length - STALLED_SHOWN} وزارات أخرى`),
          value: STALLED.slice(STALLED_SHOWN).reduce((a, s) => a + s.stalled, 0),
          value2: Math.round(STALLED.slice(STALLED_SHOWN).reduce((a, s) => a + s.onStalled, 0) * 10) / 10,
          to: { tab: 'projects', q: { status: 'stalled' } },
          tip: STALLED.slice(STALLED_SHOWN).map((s) => [short(s.id), L(`${s.stalled} · ${iqd(s.onStalled)}`, `${s.stalled} · ${iqd(s.onStalled)}`)] as [string, string]),
        },
      ],
    },
  },
  table: {
    head: [L('Ministry', 'الوزارة'), L('Active projects', 'المشاريع القائمة'), L('Stalled', 'المتلكئة'), L('Share stalled', 'نسبة المتلكئة'), L('Paid on stalled, 2026', 'المصروف على المتلكئة، 2026')],
    rows: STALLED.map((s) => [short(s.id), n(s.projects), n(s.stalled), pct1(s.stalled / s.projects), iqd(s.onStalled)]),
    foot: [L('All 12 ministries', 'الوزارات الـ12'), n(PROJECT_TOTALS.active), n(PROJECT_TOTALS.stalled), pct1(PROJECT_TOTALS.stalled / PROJECT_TOTALS.active), iqd(stalledPaid)],
  },
  sources: ['plan', 'imagery', 'payments'],
  steps: [
    L('Looked in the investment project register, satellite imagery, and payment requests and releases.', 'البحث في سجل المشاريع الاستثمارية وصور الأقمار الصناعية ومعاملات الصرف والإطلاقات.'),
    L('Joined payments to projects on project number.', 'ربط معاملات الصرف بالمشاريع عن طريق رقم المشروع.'),
    L(`Counted projects with no visible change on site for 90 days or more, by ministry: ${PROJECT_TOTALS.stalled} in all.`, `عدّ المشاريع التي لم يظهر في مواقعها أي تغيّر منذ 90 يوماً أو أكثر، حسب الوزارة: ${PROJECT_TOTALS.stalled} مشروع في المجموع.`),
    L(`Added up what was paid on them in 2026: ${iqd(stalledPaid)}.`, `جمع ما صُرف عليها في 2026: ${iqd(stalledPaid)}.`),
  ],
  links: [
    { label: L('Open stalled projects', 'فتح المشاريع المتلكئة'), to: { tab: 'projects', q: { status: 'stalled' } } },
    { label: L('Open spending by ministry', 'فتح الصرف حسب الوزارة'), to: { tab: 'spending' } },
  ],
  next: ['schools', 'paidahead', 'health'],
};

/* ───────────────────────── 2. Year-end forecast ───────────────────────── */

const paidShare = SPEND.paid / SPEND.allocated; // 60.3%
const unspent = SPEND.allocated * (1 - SPEND.yearEnd[1]);
/** December has run 9 of its 31 days */
const TODAY = 9 / 31;
const novPlan = MONTHLY.plan[10];

const yearend: Answer = {
  id: 'yearend',
  group: 'spending',
  q: { en: 'How much of the 2026 investment budget will be spent by 31 December?', ar: 'كم سيُصرف من الموازنة الاستثمارية لعام 2026 حتى 31 كانون الأول؟' },
  short: L('Spending by 31 December', 'الصرف حتى 31 ك1'),
  intent: L('the share of the 2026 investment budget forecast to be paid by 31 December', 'نسبة ما يُتوقع صرفه من الموازنة الاستثمارية لعام 2026 حتى 31 كانون الأول'),
  keys: [['year end', 4], ['year-end', 4], ['end of the year', 4], ['end of year', 4], ['31 december', 4], ['december', 2], ['execution', 2], ['will be spent', 3], ['spent by', 2], ['budget', 1], ['forecast', 1], ['نهايه السنه', 4], ['نهايه العام', 4], ['كانون الاول', 3], ['31 ك1', 3], ['تنفيذ', 2], ['سيصرف', 3], ['موازنه', 1], ['الموازنه', 1]],
  text: L(
    `The forecast is **about ${pct0(SPEND.yearEnd[1])}** of the ${m(SPEND.allocated)} investment budget by 31 December, within a range of ${pct0(SPEND.yearEnd[0])} to ${pct0(SPEND.yearEnd[2])}. **${pct1(paidShare)} has been paid** so far, against ${pct0(novPlan)} in the spending plan by the end of November. At the likely rate about **${m(unspent)}** will be left unspent at year end.`,
    `يُتوقع صرف **نحو ${pct0(SPEND.yearEnd[1])}** من الموازنة الاستثمارية البالغة ${m(SPEND.allocated)} حتى 31 كانون الأول، ضمن مدى بين ${pct0(SPEND.yearEnd[0])} و${pct0(SPEND.yearEnd[2])}. **صُرف حتى الآن ${pct1(paidShare)}**، مقابل ${pct0(novPlan)} في خطة الصرف حتى نهاية تشرين الثاني. وبالمعدّل المرجّح يبقى **نحو ${m(unspent)}** دون صرف في نهاية السنة.`,
  ),
  figures: [
    { label: L('Forecast paid by 31 Dec', 'المتوقع صرفه حتى 31 ك1'), value: pct0(SPEND.yearEnd[1]), note: L(`range ${pct0(SPEND.yearEnd[0])} to ${pct0(SPEND.yearEnd[2])}`, `المدى ${pct0(SPEND.yearEnd[0])} إلى ${pct0(SPEND.yearEnd[2])}`) },
    { label: L('Paid to date', 'المصروف حتى الآن'), value: pct1(paidShare), note: L(`against ${pct0(novPlan)} planned by the end of November`, `مقابل ${pct0(novPlan)} في الخطة حتى نهاية تشرين الثاني`) },
    { label: L('Left unspent at the likely rate', 'المتبقي دون صرف بالمعدّل المرجّح'), value: { bn: unspent }, note: L(`of ${iqd(SPEND.allocated)} allocated`, `من تخصيص ${iqd(SPEND.allocated)}`) },
  ],
  chart: {
    title: L('Share of the 2026 investment budget paid, by month, against plan', 'نسبة المصروف من الموازنة الاستثمارية لعام 2026 شهرياً مقارنة بالخطة'),
    spec: { kind: 'trend', months: MONTHS, plan: MONTHLY.plan, paid: MONTHLY.paid, today: TODAY, band: SPEND.yearEnd, paidLabel: L('Paid', 'المصروف') },
    legend: [
      { label: L('Spending plan', 'خطة الصرف'), color: 'var(--n-2)', dashed: true },
      { label: L('Paid', 'المصروف'), color: 'var(--gold)' },
      { label: L('Forecast to 31 Dec, with range', 'التوقع حتى 31 ك1 مع المدى'), color: 'var(--gold-hi)', dashed: true },
    ],
  },
  table: {
    head: [L('Month end', 'نهاية الشهر'), L('Plan', 'الخطة'), L('Paid', 'المصروف'), L('Behind plan', 'التأخر عن الخطة')],
    rows: [
      ...MONTHS.slice(0, 11).map((m, i) => [m, pct0(MONTHLY.plan[i]), pct0(MONTHLY.paid[i]), L(`${Math.round((MONTHLY.plan[i] - MONTHLY.paid[i]) * 100)} points`, `${Math.round((MONTHLY.plan[i] - MONTHLY.paid[i]) * 100)} نقطة`)]),
      [L('9 Dec, today', '9 ك1، اليوم'), '—', pct1(MONTHLY.paid[11]), '—'],
      [L('31 Dec, forecast', '31 ك1، متوقع'), pct0(MONTHLY.plan[11]), `${pct0(SPEND.yearEnd[1])} (${pct0(SPEND.yearEnd[0])}–${pct0(SPEND.yearEnd[2])})`, L(`${Math.round((1 - SPEND.yearEnd[1]) * 100)} points`, `${Math.round((1 - SPEND.yearEnd[1]) * 100)} نقطة`)],
    ],
  },
  sources: ['budget', 'payments', 'plan'],
  steps: [
    L('Looked in budget allocations and in payment requests and releases.', 'البحث في تخصيصات الموازنة ومعاملات الصرف والإطلاقات.'),
    L(`Added up payments by month against the allocation of ${iqd(SPEND.allocated)}.`, `جمع الصرف شهرياً مقابل التخصيص البالغ ${iqd(SPEND.allocated)}.`),
    L('Ran the spending forecast for each ministry to 31 December. It is trained on 6 years of payments.', 'تشغيل نموذج توقع الصرف لكل وزارة حتى 31 كانون الأول، وهو مدرَّب على صرف 6 سنوات.'),
    L(`Weighted the 12 forecasts by allocation: ${pct0(SPEND.yearEnd[1])} likely, ${pct0(SPEND.yearEnd[0])} to ${pct0(SPEND.yearEnd[2])}.`, `ترجيح توقعات الوزارات الـ12 حسب التخصيص: ${pct0(SPEND.yearEnd[1])} مرجّح، بين ${pct0(SPEND.yearEnd[0])} و${pct0(SPEND.yearEnd[2])}.`),
  ],
  links: [
    { label: L('Open the forecast', 'فتح التوقع'), to: { tab: 'spending', id: 'forecast' } },
    { label: L('Try a what-if', 'تجربة سيناريو افتراضي'), to: { tab: 'spending', id: 'whatif' } },
  ],
  next: ['cash2027', 'health', 'stalled'],
};

/* ───────────────────────── 3. Paid ahead of works ───────────────────────── */

const byGap = [...PROJECTS].sort((a, b) => b.paid - b.built - (a.paid - a.built));
const wasit = PROJECTS.find((p) => p.id === 'PRJ-WA-0418')!;
const silo = PROJECTS.find((p) => p.id === 'PRJ-QA-1304')!;

const paidahead: Answer = {
  id: 'paidahead',
  group: 'projects',
  q: { en: 'Which projects have been paid more than what is built?', ar: 'ما المشاريع التي صُرف عليها أكثر مما أُنجز فعلاً؟' },
  short: L('Paid ahead of works', 'الصرف قبل الإنجاز'),
  intent: L('projects where payments run ahead of the works measured on site', 'المشاريع التي يسبق فيها الصرفُ الإنجازَ المقيس في الموقع'),
  keys: [['paid more', 4], ['paid ahead', 4], ['ahead of', 2], ['than what is built', 4], ['than built', 4], ['built', 2], ['overpaid', 4], ['over-paid', 4], ['progress', 1], ['اكثر مما انجز', 4], ['يسبق', 3], ['يسبق الانجاز', 4], ['انجز', 2], ['الانجاز', 1], ['المنجز', 2]],
  text: L(
    `**${PROJECT_TOTALS.paidAhead} projects** have been paid ahead of what imagery and certificates show built, by **${m(PROJECT_TOTALS.paidAheadValue)}** in all. The widest gap is on the **Wasit irrigation pivots: ${pct0(wasit.paid)} paid, ${pct0(wasit.built)} seen built, by value**, in imagery of ${WASIT.sceneLatest}. The **Diwaniyah grain silo** follows, at ${pct0(silo.paid)} paid and ${pct0(silo.built)} seen built. Each gap is a question for a site visit, not a finding.`,
    `في **${PROJECT_TOTALS.paidAhead} مشروعاً** سبق الصرفُ ما تُظهره الصور وشهادات الإنجاز، بفارق إجمالي قدره **${m(PROJECT_TOTALS.paidAheadValue)}**. وأوسع فجوة في **منظومات الري بالرش في واسط: صُرف ${pct0(wasit.paid)} ويظهر منجزاً ${pct0(wasit.built)} بالقيمة** في صورة ${WASIT.sceneLatest}، يليها **سايلو الحبوب في الديوانية** بصرف ${pct0(silo.paid)} وإنجاز ظاهر ${pct0(silo.built)}. وكل فجوة سؤال تجيب عنه زيارة الموقع، وليست استنتاجاً.`,
  ),
  figures: [
    { label: L('Projects paid ahead of progress seen', 'مشاريع يسبق صرفها الإنجاز المرصود'), value: n(PROJECT_TOTALS.paidAhead), note: L(`of ${n(PROJECT_TOTALS.active)} active projects`, `من ${n(PROJECT_TOTALS.active)} مشروع قائم`) },
    { label: L('Paid beyond progress seen', 'المصروف زيادة على الإنجاز المرصود'), value: { bn: PROJECT_TOTALS.paidAheadValue }, note: L('a gap to verify, not a loss', 'فجوة تستوجب التحقق، وليست خسارة') },
    { label: L('Widest gap', 'أوسع فجوة'), value: L(`${Math.round((wasit.paid - wasit.built) * 100)} points`, `${Math.round((wasit.paid - wasit.built) * 100)} نقطة`), note: L(`Wasit irrigation: ${pct0(wasit.paid)} paid, ${pct0(wasit.built)} seen built, by value`, `ري واسط: صُرف ${pct0(wasit.paid)} وظهر منجزاً ${pct0(wasit.built)} بالقيمة`) },
  ],
  chart: {
    title: L('Share paid and share seen built, by value, featured projects', 'نسبة الصرف ونسبة الإنجاز الظاهر بالقيمة، المشاريع المختارة'),
    spec: {
      kind: 'gap',
      rows: byGap.map((p) => ({ key: p.id, label: p.title, sub: `${short(p.ministry)} · ${p.place}`, paid: p.paid, certified: p.certified, built: p.built, status: p.status, to: { tab: 'projects', id: p.id } })),
    },
    legend: [
      { label: L('Paid', 'المصروف'), color: 'var(--gold)', dot: true },
      { label: L('Seen built in imagery, by value', 'الإنجاز الظاهر في الصور، بالقيمة'), color: 'var(--text)', dot: true },
    ],
    note: L(`The chart shows the 10 featured projects, which have imagery for every month. A stalled project is counted as stalled even where payments run ahead of the works, so it is not among the ${PROJECT_TOTALS.paidAhead}.`, `يعرض الرسم المشاريع العشرة المختارة التي تتوفر لها صور كل شهر. ويُعدّ المشروع المتلكئ متلكئاً حتى إن سبق الصرفُ الإنجاز، فلا يدخل ضمن الـ${PROJECT_TOTALS.paidAhead}.`),
  },
  table: {
    wide: true,
    head: [L('Project', 'المشروع'), L('Ministry', 'الوزارة'), L('Paid', 'المصروف'), L('Certified', 'المصادَق عليه'), L('Seen built', 'الإنجاز الظاهر'), L('Gap', 'الفجوة'), L('Status', 'الحالة')],
    rows: byGap.map((p) => [p.title, short(p.ministry), pct0(p.paid), pct0(p.certified), pct0(p.built), L(`${Math.round((p.paid - p.built) * 100)} points`, `${Math.round((p.paid - p.built) * 100)} نقطة`), STATUS_LABEL[p.status]]),
  },
  sources: ['payments', 'docs', 'imagery', 'plan'],
  steps: [
    L('Looked in payment requests, completion certificates read from the contract documents, and satellite imagery.', 'البحث في معاملات الصرف وشهادات الإنجاز المقروءة من وثائق العقود وصور الأقمار الصناعية.'),
    L('Joined them on contract number and project number.', 'ربطها برقم العقد ورقم المشروع.'),
    L('Took the share seen built, by value, from the latest scene of each site, to 7 December, where a model counts pivots, floors, bins or kilometres.', 'أخذ نسبة الإنجاز الظاهر بالقيمة من أحدث صورة لكل موقع حتى 7 كانون الأول، إذ يحصي نموذج المنظومات أو الطوابق أو الخلايا أو الكيلومترات.'),
    L(`Kept projects where payments and certificates run well ahead of what imagery shows: ${PROJECT_TOTALS.paidAhead}, with ${iqd(PROJECT_TOTALS.paidAheadValue)} paid beyond the works.`, `الإبقاء على المشاريع التي يسبق فيها الصرف وشهاداتُ الإنجاز ما تُظهره الصور بفارق كبير: ${PROJECT_TOTALS.paidAhead} مشروعاً، صُرف فيها ${iqd(PROJECT_TOTALS.paidAheadValue)} زيادة على المنجز.`),
  ],
  links: [
    { label: L('Open these projects', 'فتح هذه المشاريع'), to: { tab: 'projects', q: { status: 'paidAhead' } } },
    { label: L('Open the Wasit project', 'فتح مشروع واسط'), to: { tab: 'projects', id: wasit.id } },
  ],
  next: ['exposure', 'stalled', 'schools'],
};

/* ───────────────────────── 3b. More than 60% paid, less than 40% seen built ───────────────────────── */

/**
 * The question the tour asks and the agents take up. The national figures are EXPOSURE in story.ts: 41 projects in
 * 11 governorates, IQD 468 bn paid beyond the progress seen. The table shows the 10 widest gaps in points; the two
 * featured projects are read from spend.ts, the other 8 are synthetic, each inside its governorate's count and gap
 * in EXPOSURE.byGov and its ministry's in EXPOSURE_BY_MIN. Gap in IQD = (paid − seen built) × contract value.
 * Every one of the 41 is more than 60% paid and less than 40% seen built, so every gap is above 20 points.
 */
export type ExposureRow = {
  rank: number;
  id: string;
  title: string;
  /** a few words, where the title does not fit */
  short: string;
  gov: string;
  ministry: string;
  /** contract value, IQD bn */
  value: number;
  /** shares of the value: paid, and seen built in imagery and certificates */
  paid: number;
  built: number;
  /** paid less seen built, in points and in IQD bn */
  pts: number;
  gapBn: number;
  lon: number;
  lat: number;
  /** one of the featured projects, with a page of its own */
  real: boolean;
  /** what is waiting on it, where something is */
  waiting?: string;
};

const featured = (id: string, short: string, waiting?: string) => {
  const p = PROJECTS.find((x) => x.id === id)!;
  return { id, title: p.title, short, gov: p.gov, ministry: p.ministry, value: p.value, paid: p.paid, built: p.built, lon: p.lon, lat: p.lat, real: true, waiting };
};
// [id, title, short, governorate, ministry, value IQD bn, paid, seen built, lon, lat]
const SYNTH: [string, string, string, string, string, number, number, number, number, number][] = [
  ['PRJ-BA-1182', L('Sewer network, Abu Al-Khasib', 'شبكة مجاري أبي الخصيب'), L('Abu Al-Khasib sewers', 'مجاري أبي الخصيب'), 'IQ.BA', 'moch', 58, 0.67, 0.37, 47.97, 30.46],
  ['PRJ-NI-0846', L('Al-Salam hospital extension, 200 beds, Mosul', 'توسعة مستشفى السلام 200 سرير، الموصل'), L('Al-Salam hospital, Mosul', 'مستشفى السلام، الموصل'), 'IQ.NI', 'moh', 46, 0.64, 0.35, 43.11, 36.38],
  ['PRJ-WA-0233', L('Drainage canal lining, Al-Hay', 'تبطين مبزل الحي'), L('Al-Hay drainage', 'مبزل الحي'), 'IQ.WA', 'mowr', 41, 0.65, 0.37, 46.04, 32.17],
  ['PRJ-BG-1415', L('Water main, Al-Rashid district, Baghdad', 'خط ماء رئيسي، قضاء الرشيد، بغداد'), L('Al-Rashid water main', 'خط ماء الرشيد'), 'IQ.BG', 'moch', 52, 0.63, 0.36, 44.34, 33.18],
  ['PRJ-DQ-0564', L('132 kV substation, Suq Al-Shuyukh', 'محطة تحويل 132 ك.ف، سوق الشيوخ'), L('Suq Al-Shuyukh substation', 'محطة سوق الشيوخ'), 'IQ.DQ', 'moe', 38, 0.64, 0.38, 46.47, 30.88],
  ['PRJ-MA-0391', L('Rural roads, Qalat Saleh', 'طرق ريفية، قلعة صالح'), L('Qalat Saleh roads', 'طرق قلعة صالح'), 'IQ.MA', 'moch', 27, 0.62, 0.37, 47.27, 31.51],
  ['PRJ-DI-0712', L('Irrigation pumping station, Khalis', 'محطة ضخ إروائية، الخالص'), L('Khalis pumping station', 'محطة ضخ الخالص'), 'IQ.DI', 'mowr', 23, 0.63, 0.39, 44.53, 33.81],
  ['PRJ-BB-0275', L('Primary health centres, 6 sites, Hillah', 'مراكز رعاية صحية أولية، 6 مواقع، الحلة'), L('Hillah health centres', 'مراكز صحية في الحلة'), 'IQ.BB', 'moh', 12, 0.61, 0.38, 44.42, 32.48],
];
const pts = (paid: number, built: number) => Math.round((paid - built) * 100);
export const EXPOSURE_ROWS: ExposureRow[] = [
  featured(WASIT.project, L('Wasit irrigation', 'ري واسط'), L(`Request ${WASIT.request.id} waiting for release`, `المعاملة ${WASIT.request.id} بانتظار الإطلاق`)),
  featured('PRJ-QA-1304', L('Diwaniyah grain silo', 'سايلو الديوانية')),
  ...SYNTH.map(([id, title, sh, gov, ministry, value, paid, built, lon, lat]) => ({ id, title, short: sh, gov, ministry, value, paid, built, lon, lat, real: false })),
]
  .map((r) => ({ ...r, pts: pts(r.paid, r.built), gapBn: Math.round((r.paid - r.built) * r.value * 100) / 100 }))
  .sort((a, b) => b.pts - a.pts)
  .map((r, i) => ({ ...r, rank: i + 1 }));
/** the 31 not in the table */
export const EXPOSURE_REST = {
  n: EXPOSURE.projects - EXPOSURE_ROWS.length,
  gap: Math.round((EXPOSURE.gap - EXPOSURE_ROWS.reduce((a, r) => a + r.gapBn, 0)) * 10) / 10,
};
/** the 41 by ministry; adds up to 41 projects and IQD 468 bn, and holds the rows of the table */
export const EXPOSURE_BY_MIN: { ministry: string; n: number; gap: number }[] = [
  { ministry: 'moch', n: 12, gap: 158 },
  { ministry: 'mowr', n: 8, gap: 92 },
  { ministry: 'moe', n: 6, gap: 71 },
  { ministry: 'moh', n: 4, gap: 52 },
  { ministry: 'mot', n: 2, gap: 38 },
  { ministry: 'moa', n: 3, gap: 24 },
  { ministry: 'motr', n: 2, gap: 19 },
  { ministry: 'moed', n: 4, gap: 14 },
];
const xw = EXPOSURE_ROWS[0];
const xq = EXPOSURE_ROWS[1];
const bn1 = (v: number) => v.toFixed(1);
const [xg1, xg2] = EXPOSURE.byGov;

const exposure: Answer = {
  id: 'exposure',
  group: 'projects',
  q: {
    en: 'Which projects are more than 60% paid but less than 40% complete in imagery?',
    ar: 'ما المشاريع التي صُرف منها أكثر من 60% ولم يظهر من إنجازها في الصور سوى أقل من 40%؟',
  },
  short: L('Over 60% paid, under 40% seen', 'صرف فوق 60% وإنجاز دون 40%'),
  intent: L('projects more than 60% paid and less than 40% seen built, by value, ranked by the gap', 'المشاريع التي صُرف منها أكثر من 60% وظهر من إنجازها أقل من 40% بالقيمة، مرتّبة حسب الفجوة'),
  keys: [
    // the question as the tour first wrote it, word for word
    ['ما المشاريع التي صرف منها اكثر من 60 ولم يظهر من انجازها في الصور اقل من 40', 10],
    ['60', 4], ['40', 4], ['sixty', 4], ['forty', 4],
    ['more than 60', 3], ['over 60', 3], ['above 60', 3], ['60 paid', 3], ['paid more than 60', 3], ['paid over 60', 3],
    ['less than 40', 3], ['under 40', 3], ['below 40', 3], ['40 complete', 3], ['40 built', 3], ['40 seen', 3],
    ['complete in imagery', 3], ['in imagery', 1], ['exposure', 3],
    ['اكثر من 60', 3], ['فوق 60', 3], ['اقل من 40', 3], ['دون 40', 3], ['في الصور', 1], ['انجازها', 1],
  ],
  text: L(
    `**${EXPOSURE.projects} projects in ${EXPOSURE.governorates} governorates** are more than 60% paid but less than 40% seen built, by value, with **${m(EXPOSURE.gap)}** paid beyond the progress seen. Ranked by the gap, **Wasit irrigation is first: ${pct0(xw.paid)} paid, ${pct0(xw.built)} seen built, by value**, followed by the Diwaniyah grain silo at ${pct0(xq.paid)} and ${pct0(xq.built)}.`,
    `**${EXPOSURE.projects} مشروعاً في ${EXPOSURE.governorates} محافظة** صُرف منها أكثر من 60% ويظهر من إنجازها أقل من 40% بالقيمة، بمبلغ **${m(EXPOSURE.gap)}** مصروف زيادة على الإنجاز المرصود. وبترتيبها حسب الفجوة **يتصدّرها مشروع الري في واسط: صُرف ${pct0(xw.paid)} وظهر منجزاً ${pct0(xw.built)} بالقيمة**، يليه سايلو الحبوب في الديوانية بـ${pct0(xq.paid)} و${pct0(xq.built)}.`,
  ),
  lead: L(
    `Ranked by the gap, **Wasit irrigation is first: ${pct0(xw.paid)} paid, ${pct0(xw.built)} seen built, by value**.`,
    `يتصدّر الترتيب حسب الفجوة **مشروعُ الري في واسط: صُرف ${pct0(xw.paid)} وظهر منجزاً ${pct0(xw.built)} بالقيمة**.`,
  ),
  caveat: L(
    'Seen built is measured by value from imagery and certificates. A gap is a question for a site visit, not a finding.',
    'يُقاس الإنجاز الظاهر بالقيمة من الصور وشهادات الإنجاز. والفجوة سؤال تجيب عنه زيارة الموقع، وليست استنتاجاً.',
  ),
  figures: [
    { label: L('Projects', 'المشاريع'), value: n(EXPOSURE.projects), note: L('over 60% paid, under 40% seen built', 'صُرف فوق 60% وظهر دون 40%') },
    { label: L('Governorates', 'المحافظات'), value: n(EXPOSURE.governorates), note: L(`most in ${govById(xg1.gov)!.name} and ${govById(xg2.gov)!.name}`, `أكثرها في ${govById(xg1.gov)!.name} و${govById(xg2.gov)!.name}`) },
    { label: L('Paid beyond progress seen', 'المصروف زيادة على الإنجاز المرصود'), value: { bn: EXPOSURE.gap }, note: L('a gap to verify', 'فجوة تستوجب التحقق') },
    { label: L('All paid ahead of progress seen', 'جميع المشاريع التي يسبق صرفها الإنجاز'), value: n(PROJECT_TOTALS.paidAhead), note: L(`the ${EXPOSURE.projects} among them`, `ومنها الـ${EXPOSURE.projects}`) },
  ],
  chart: {
    title: L('Paid and seen built, by value', 'المصروف والإنجاز الظاهر، بالقيمة'),
    spec: {
      kind: 'dumbbell',
      guides: [EXPOSURE.builtUnder, EXPOSURE.paidOver],
      rows: EXPOSURE_ROWS.map((r) => ({
        key: r.id,
        rank: r.rank,
        label: r.short,
        title: r.title,
        sub: `${r.id} · ${govById(r.gov)!.name} · ${short(r.ministry)}`,
        paid: r.paid,
        built: r.built,
        gapBn: r.gapBn,
        to: r.real ? { tab: 'projects', id: r.id } : undefined,
      })),
    },
    legend: [
      { label: L('Paid', 'المصروف'), color: 'var(--gold)', dot: true },
      { label: L('Seen built', 'الإنجاز الظاهر'), color: 'var(--text)', dot: true },
    ],
  },
  table: {
    head: [L('Rank', 'الترتيب'), L('Project', 'المشروع'), L('Governorate', 'المحافظة'), L('Ministry', 'الوزارة'), L('Paid', 'المصروف'), L('Seen built', 'الإنجاز الظاهر'), L('Gap, points', 'الفجوة، نقطة'), L('Gap, IQD bn', 'الفجوة، مليار د.ع'), L('Status', 'الحالة')],
    rows: EXPOSURE_ROWS.map((r) => [n(r.rank), `${r.title} (${r.id})`, govById(r.gov)!.name, short(r.ministry), pct0(r.paid), pct0(r.built), n(r.pts), bn1(r.gapBn), STATUS_LABEL.paidAhead]),
    foot: [L(`and ${EXPOSURE_REST.n} more`, `و${EXPOSURE_REST.n} مشروعاً آخر`), '', '', '', '', '', '', bn1(EXPOSURE_REST.gap), ''],
  },
  sources: ['payments', 'docs', 'imagery', 'plan'],
  sourceNote: {
    payments: L('Payment requests', 'معاملات الصرف'),
    docs: L('Completion certificates', 'شهادات الإنجاز'),
    imagery: L(`Imagery of ${WASIT.sceneLatest}`, `صور ${WASIT.sceneLatest}`),
    plan: L('Project register', 'سجل المشاريع'),
  },
  steps: [
    L('Looked in payment requests and releases, completion certificates read from the contract documents, satellite imagery to 7 December and the investment project register.', 'البحث في معاملات الصرف والإطلاقات وشهادات الإنجاز المقروءة من وثائق العقود وصور الأقمار الصناعية حتى 7 كانون الأول وسجل المشاريع الاستثمارية.'),
    L('Joined them on contract number and project number.', 'ربطها برقم العقد ورقم المشروع.'),
    L('Measured the share seen built, by value, from the latest scene of each site and its certificates.', 'قياس نسبة الإنجاز الظاهر بالقيمة من أحدث صورة لكل موقع ومن شهادات إنجازه.'),
    L(`Kept projects more than 60% paid and less than 40% seen built: ${EXPOSURE.projects} in ${EXPOSURE.governorates} governorates, ${iqd(EXPOSURE.gap)} paid beyond the progress seen.`, `الإبقاء على المشاريع التي صُرف منها أكثر من 60% وظهر من إنجازها أقل من 40%: ${EXPOSURE.projects} مشروعاً في ${EXPOSURE.governorates} محافظة، صُرف فيها ${iqd(EXPOSURE.gap)} زيادة على الإنجاز المرصود.`),
    L('Ranked them by the gap in points between paid and seen built.', 'ترتيبها حسب الفجوة بالنقاط بين المصروف والإنجاز الظاهر.'),
  ],
  links: [
    { label: L('Open the Wasit project', 'فتح مشروع واسط'), to: { tab: 'projects', id: WASIT.project } },
    { label: L('Open projects paid ahead', 'فتح المشاريع التي يسبق صرفها الإنجاز'), to: { tab: 'projects', q: { status: 'paidAhead' } } },
  ],
  next: ['paidahead', 'stalled', 'cash2027'],
};

/* ───────────────────────── 4. Cash needed in 2027 ───────────────────────── */

const add = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const F = FORECAST_2027;
const cash = { scheduled: add(F.scheduled), likely: add(F.likely), low: add(F.low), high: add(F.high) };
const peak = F.likely.indexOf(Math.max(...F.likely));
const H1 = [L('January', 'كانون الثاني'), L('February', 'شباط'), L('March', 'آذار'), L('April', 'نيسان'), L('May', 'أيار'), L('June', 'حزيران')];
/** Short month names on the axis in English; full names in Arabic, where the short form of January (ك2) reads oddly on its own. */
const H1_AXIS = F.months.map((mo, i) => L(mo, H1[i]));

const cash2027: Answer = {
  id: 'cash2027',
  group: 'spending',
  q: { en: 'How much cash will contracts need in the first half of 2027?', ar: 'كم ستحتاج العقود من سيولة في النصف الأول من 2027؟' },
  short: L('Cash for early 2027', 'سيولة مطلع 2027'),
  intent: L('payments falling due under signed contracts from January to June 2027', 'المبالغ المستحقة بموجب العقود الموقّعة من كانون الثاني إلى حزيران 2027'),
  keys: [['2027', 3], ['cash', 4], ['liquidity', 4], ['first half', 3], ['fall due', 3], ['next year', 2], ['سيوله', 4], ['النصف الاول', 3], ['مستحق', 2], ['العام المقبل', 2], ['السنه القادمه', 2]],
  text: L(
    `Signed contracts schedule **${m(cash.scheduled)}** of payments from January to June 2027. The forecast is **about ${m(cash.likely)}**, between ${m(cash.low)} and ${m(cash.high)}, because works on delayed projects will reach their payment stages later than the contracts say. **${H1[peak]} is the heaviest month**, at about ${m(F.likely[peak])}.`,
    `تُجدول العقود الموقّعة **${m(cash.scheduled)}** من الدفعات بين كانون الثاني وحزيران 2027. والمتوقع **نحو ${m(cash.likely)}**، بين ${m(cash.low)} و${m(cash.high)}، لأن الأعمال في المشاريع المتأخرة ستبلغ مراحل الدفع بعد مواعيدها في العقود. **و${H1[peak]} أثقل الأشهر** بنحو ${m(F.likely[peak])}.`,
  ),
  figures: [
    { label: L('Scheduled, January to June', 'المجدول، كانون الثاني إلى حزيران'), value: { bn: cash.scheduled }, note: L('under signed contracts', 'بموجب العقود الموقّعة') },
    { label: L('Likely', 'المرجّح'), value: { bn: cash.likely }, note: L(`range ${iqd(cash.low)} to ${iqd(cash.high)}`, `المدى ${iqd(cash.low)} إلى ${iqd(cash.high)}`) },
    { label: L('Heaviest month', 'أثقل الأشهر'), value: H1[peak], note: L(`about ${iqd(F.likely[peak])}`, `نحو ${iqd(F.likely[peak])}`) },
  ],
  chart: {
    title: L('Contract payments due, January to June 2027, IQD bn', 'دفعات العقود المستحقة، كانون الثاني إلى حزيران 2027، مليار د.ع'),
    spec: { kind: 'cash', months: H1_AXIS, scheduled: F.scheduled, likely: F.likely, low: F.low, high: F.high },
    legend: [
      { label: L('Scheduled in the contracts', 'المجدول في العقود'), color: 'var(--n-1)', box: true },
      { label: L('Likely, with range', 'المرجّح مع المدى'), color: 'var(--gold)', box: true },
    ],
  },
  table: {
    wide: true,
    head: [L('Month', 'الشهر'), L('Scheduled', 'المجدول'), L('Likely', 'المرجّح'), L('Low', 'الأدنى'), L('High', 'الأعلى')],
    rows: H1_AXIS.map((m, i) => [`${m} 2027`, iqd(F.scheduled[i]), iqd(F.likely[i]), iqd(F.low[i]), iqd(F.high[i])]),
    foot: [L('January to June', 'كانون الثاني إلى حزيران'), iqd(cash.scheduled), iqd(cash.likely), iqd(cash.low), iqd(cash.high)],
  },
  sources: ['docs', 'payments', 'plan', 'imagery'],
  steps: [
    L('Read the payment schedule of every signed contract from the contract documents and the payment system.', 'قراءة جدول الدفعات لكل عقد موقّع من وثائق العقود ونظام الصرف.'),
    L('Moved each payment by the delay forecast for its project, from the progress seen in imagery and certificates.', 'تأجيل كل دفعة بمقدار التأخير المتوقع لمشروعها، بحسب الإنجاز الظاهر في الصور وشهادات الإنجاز.'),
    L(`Added up by month, with the model’s range: ${iqd(cash.likely)} likely against ${iqd(cash.scheduled)} scheduled.`, `الجمع حسب الشهر مع مدى النموذج: ${iqd(cash.likely)} مرجّحاً مقابل ${iqd(cash.scheduled)} مجدولاً.`),
  ],
  links: [{ label: L('Open the 2027 forecast', 'فتح توقع 2027'), to: { tab: 'spending', id: 'forecast' } }],
  next: ['yearend', 'stalled', 'health'],
};

/* ───────────────────────── 5. Ministry of Health against plan ───────────────────────── */

const moh = budgetOf('moh');
/** Derived: the national monthly shape, scaled to the ministry's share paid to date. */
const mohMonthly = MONTHLY.paid.map((v) => Math.round(((v * (moh.paid / moh.allocated)) / paidShare) * 1000) / 1000);

const health: Answer = {
  id: 'health',
  group: 'spending',
  q: { en: 'How is the Ministry of Health spending its budget compared with plan?', ar: 'كيف تصرف وزارة الصحة موازنتها مقارنة بالخطة؟' },
  short: L('Health against plan', 'الصحة مقارنة بالخطة'),
  intent: L('Ministry of Health payments in 2026 against its spending plan', 'صرف وزارة الصحة في 2026 مقارنة بخطة الصرف'),
  keys: [['health', 5], ['hospital', 2], ['moh', 4], ['صحه', 5], ['مستشفي', 2]],
  text: L(
    `The Ministry of Health has paid **${m(moh.paid)}, ${pct0(moh.paid / moh.allocated)}** of its ${m(moh.allocated)} investment budget, against ${pct0(novPlan)} planned by the end of November. **${m(moh.committed)}** is committed under signed contracts. The forecast for 31 December is **about ${pct0(moh.yearEnd[1])}** (${pct0(moh.yearEnd[0])} to ${pct0(moh.yearEnd[2])}), below the national ${pct0(SPEND.yearEnd[1])}.`,
    `صرفت وزارة الصحة **${m(moh.paid)}، أي ${pct0(moh.paid / moh.allocated)}** من موازنتها الاستثمارية البالغة ${m(moh.allocated)}، مقابل ${pct0(novPlan)} في الخطة حتى نهاية تشرين الثاني. **والمُلتزَم به ${m(moh.committed)}** بموجب عقود موقّعة. ويُتوقع أن يبلغ الصرف **نحو ${pct0(moh.yearEnd[1])}** في 31 كانون الأول (بين ${pct0(moh.yearEnd[0])} و${pct0(moh.yearEnd[2])})، دون المعدّل الوطني البالغ ${pct0(SPEND.yearEnd[1])}.`,
  ),
  figures: [
    { label: L('Paid to date', 'المصروف حتى الآن'), value: { bn: moh.paid }, note: L(`${pct0(moh.paid / moh.allocated)} of ${iqd(moh.allocated)}`, `${pct0(moh.paid / moh.allocated)} من ${iqd(moh.allocated)}`) },
    { label: L('Committed under contracts', 'المُلتزَم به بعقود'), value: { bn: moh.committed }, note: L(`${pct0(moh.committed / moh.allocated)} of the allocation`, `${pct0(moh.committed / moh.allocated)} من التخصيص`) },
    { label: L('Forecast for 31 Dec', 'التوقع في 31 ك1'), value: pct0(moh.yearEnd[1]), note: L(`against ${pct0(SPEND.yearEnd[1])} for all ministries`, `مقابل ${pct0(SPEND.yearEnd[1])} لكل الوزارات`) },
  ],
  chart: {
    title: L('Ministry of Health: share of its 2026 investment budget paid, against plan', 'وزارة الصحة: نسبة المصروف من موازنتها الاستثمارية لعام 2026 مقارنة بالخطة'),
    spec: { kind: 'trend', months: MONTHS, plan: MONTHLY.plan, paid: mohMonthly, today: TODAY, band: moh.yearEnd, paidLabel: L('Health, paid', 'الصحة، المصروف'), compare: { label: L('All ministries, paid', 'كل الوزارات، المصروف'), values: MONTHLY.paid } },
    legend: [
      { label: L('Spending plan', 'خطة الصرف'), color: 'var(--n-2)', dashed: true },
      { label: L('Health, paid', 'الصحة، المصروف'), color: 'var(--gold)' },
      { label: L('All ministries, paid', 'كل الوزارات، المصروف'), color: 'var(--n-2)' },
      { label: L('Forecast to 31 Dec', 'التوقع حتى 31 ك1'), color: 'var(--gold-hi)', dashed: true },
    ],
  },
  table: {
    head: [L('Month end', 'نهاية الشهر'), L('Plan', 'الخطة'), L('Health, paid', 'الصحة، المصروف'), L('All ministries, paid', 'كل الوزارات، المصروف')],
    rows: [
      ...MONTHS.slice(0, 11).map((m, i) => [m, pct0(MONTHLY.plan[i]), pct1(mohMonthly[i]), pct0(MONTHLY.paid[i])]),
      [L('9 Dec, today', '9 ك1، اليوم'), '—', pct1(mohMonthly[11]), pct1(MONTHLY.paid[11])],
      [L('31 Dec, forecast', '31 ك1، متوقع'), pct0(1), `${pct0(moh.yearEnd[1])} (${pct0(moh.yearEnd[0])}–${pct0(moh.yearEnd[2])})`, `${pct0(SPEND.yearEnd[1])}`],
    ],
  },
  sources: ['budget', 'payments', 'plan'],
  steps: [
    L('Looked in budget allocations, payment releases and the project register for the Ministry of Health.', 'البحث في التخصيصات والإطلاقات وسجل المشاريع لوزارة الصحة.'),
    L(`Added up its payments by month against its allocation of ${iqd(moh.allocated)}.`, `جمع صرفها شهرياً مقابل تخصيصها البالغ ${iqd(moh.allocated)}.`),
    L('Set them beside the spending plan agreed with the Ministry of Finance and beside all 12 ministries.', 'وضعه بجانب خطة الصرف المتفق عليها مع وزارة المالية وبجانب الوزارات الـ12 كلها.'),
    L(`Read the ministry’s year-end forecast: ${pct0(moh.yearEnd[1])} likely.`, `قراءة توقع نهاية السنة للوزارة: ${pct0(moh.yearEnd[1])} مرجّحاً.`),
  ],
  links: [
    { label: L('Open Health in Spending', 'فتح الصحة في الصرف'), to: { tab: 'spending', q: { m: 'moh' } } },
    { label: L('Open Health projects', 'فتح مشاريع الصحة'), to: { tab: 'projects', q: { m: 'moh' } } },
  ],
  next: ['yearend', 'stalled', 'cash2027'],
};

/* ───────────────────────── 6. Schools by governorate ───────────────────────── */

const moed = budgetOf('moed');
/**
 * Derived: the Ministry of Education's 178 delayed and 71 stalled projects spread across the 15 governorates it
 * builds schools in, roughly by population. The columns add up to the figures in spend.ts.
 */
const SCHOOL_ROWS: [string, number, number][] = [
  ['IQ.BG', 31, 10], ['IQ.NI', 24, 12], ['IQ.BA', 22, 11], ['IQ.DQ', 15, 7], ['IQ.AN', 13, 6], ['IQ.SD', 10, 5], ['IQ.DI', 9, 4], ['IQ.BB', 10, 3],
  ['IQ.TS', 8, 3], ['IQ.MA', 8, 3], ['IQ.NA', 7, 2], ['IQ.WA', 6, 2], ['IQ.KA', 6, 1], ['IQ.QA', 5, 1], ['IQ.MU', 4, 1],
];
const zubair = PROJECTS.find((p) => p.id === 'PRJ-BA-2207')!;
export const SCHOOLS: MapRow[] = SCHOOL_ROWS.map(([gov, delayed, stalled]) => ({
  gov,
  label: govById(gov)!.name,
  delayed,
  stalled,
  note: gov === 'IQ.BA' ? L('Includes the Zubair school, stalled since 18 Aug', 'منها مدرسة الزبير، متلكئة منذ 18 آب') : undefined,
})).sort((a, b) => b.delayed + b.stalled - (a.delayed + a.stalled));
const behind = moed.delayed + moed.stalled;
const [g1, g2, g3] = SCHOOLS;
const tot = (r: MapRow) => r.delayed + r.stalled;

const schools: Answer = {
  id: 'schools',
  group: 'projects',
  q: { en: 'Where are school projects delayed?', ar: 'أين تتأخر مشاريع المدارس؟' },
  short: L('Delayed schools', 'المدارس المتأخرة'),
  intent: L('Ministry of Education school projects that are delayed or stalled, by governorate', 'مشاريع المدارس التابعة لوزارة التربية المتأخرة أو المتلكئة، حسب المحافظة'),
  keys: [['school', 5], ['education', 3], ['classroom', 3], ['مدارس', 5], ['مدرسه', 5], ['تربيه', 3], ['صفوف', 2], ['صفا', 1]],
  text: L(
    `**${behind} of the ${n(moed.projects)}** Ministry of Education school projects are behind schedule: ${moed.delayed} delayed and ${moed.stalled} stalled. **${g1.label} (${tot(g1)}), ${g2.label} (${tot(g2)}) and ${g3.label} (${tot(g3)})** have the most. In Basra, the 24-classroom school in Zubair has not changed on site **since 18 August**, with ${pct0(zubair.paid)} paid and ${pct0(zubair.built)} built.`,
    `**${behind} مشروعاً من أصل ${n(moed.projects)}** من مشاريع المدارس في وزارة التربية متأخرة عن جدولها: ${moed.delayed} متأخراً و${moed.stalled} متلكئاً. **أكثرها في ${g1.label} (${tot(g1)}) و${g2.label} (${tot(g2)}) و${g3.label} (${tot(g3)})**. وفي البصرة لم يتغيّر موقع مدرسة الزبير ذات الـ24 صفاً **منذ 18 آب**، وقد صُرف ${pct0(zubair.paid)} من قيمتها وأُنجز ${pct0(zubair.built)}.`,
  ),
  figures: [
    { label: L('School projects behind schedule', 'مشاريع مدارس متأخرة عن جدولها'), value: n(behind), note: L(`of ${n(moed.projects)} for the Ministry of Education`, `من ${n(moed.projects)} لوزارة التربية`) },
    { label: L('Delayed and stalled', 'متأخرة ومتلكئة'), value: `${moed.delayed} · ${moed.stalled}`, note: L('stalled: no change on site for 90 days or more', 'المتلكئة: بلا تغيّر في الموقع 90 يوماً أو أكثر') },
    { label: L('Most behind', 'أكثرها تأخراً'), value: g1.label, note: L(`${tot(g1)} projects, then ${g2.label} with ${tot(g2)}`, `${tot(g1)} مشروعاً، تليها ${g2.label} بـ${tot(g2)}`) },
  ],
  chart: {
    title: L('School projects behind schedule, by governorate', 'مشاريع المدارس المتأخرة عن جدولها، حسب المحافظة'),
    spec: { kind: 'map', rows: SCHOOLS, note: L('Schools in the Kurdistan Region are built under its own ministry and are not in this data.', 'تُبنى مدارس إقليم كردستان عبر وزارة الإقليم، فلا تشملها هذه البيانات.') },
    legend: [
      { label: L('Delayed', 'متأخر'), color: 'var(--n-2)', box: true },
      { label: L('Stalled', 'متلكئ'), color: 'var(--gold)', box: true },
    ],
  },
  table: {
    head: [L('Governorate', 'المحافظة'), L('Delayed', 'متأخرة'), L('Stalled', 'متلكئة'), L('Behind in all', 'المتأخرة كلها')],
    rows: SCHOOLS.map((r) => [r.label, n(r.delayed), n(r.stalled), n(tot(r))]),
    foot: [L('15 governorates', '15 محافظة'), n(moed.delayed), n(moed.stalled), n(behind)],
  },
  sources: ['plan', 'imagery', 'payments'],
  steps: [
    L('Looked in the investment project register for Ministry of Education school projects, and in satellite imagery of their sites.', 'البحث في سجل المشاريع الاستثمارية عن مشاريع المدارس في وزارة التربية، وفي صور الأقمار الصناعية لمواقعها.'),
    L('Compared each project’s progress seen in imagery with its plan: delayed when behind, stalled when unchanged for 90 days or more.', 'مقارنة إنجاز كل مشروع الظاهر في الصور بخطته: متأخر إذا تخلّف عنها، ومتلكئ إذا لم يتغيّر 90 يوماً أو أكثر.'),
    L(`Counted them by governorate: ${behind} of ${n(moed.projects)} behind.`, `عدّها حسب المحافظة: ${behind} من ${n(moed.projects)} متأخرة.`),
  ],
  links: [
    { label: L('Open the Zubair school', 'فتح مدرسة الزبير'), to: { tab: 'projects', id: zubair.id } },
    { label: L('Open delayed school projects', 'فتح مشاريع المدارس المتأخرة'), to: { tab: 'projects', q: { status: 'delayed', m: 'moed' } } },
  ],
  next: ['stalled', 'paidahead', 'health'],
};

/* ───────────────────────── 7. Savings ───────────────────────── */

const savings: Answer = {
  id: 'savings',
  group: 'tenders',
  q: { en: 'How much have price and payment checks saved in 2026?', ar: 'كم وفّرت مراجعة الأسعار والدفعات في 2026؟' },
  short: L('Savings in 2026', 'الوفورات في 2026'),
  intent: L('value recovered or avoided in 2026 by price checks, payment holds and duplicate invoices stopped', 'القيمة المستردّة أو المتجنَّبة في 2026 بمراجعة الأسعار وإيقاف الدفعات والفواتير المكرّرة'),
  keys: [['saved', 4], ['saving', 4], ['recovered', 4], ['avoided', 3], ['price check', 3], ['value for money', 3], ['وفر', 4], ['توفير', 4], ['استرد', 4], ['مراجعه الاسعار', 3]],
  text: L(
    `**${m(SAVINGS.total)}** was recovered or avoided in 2026. **${m(SAVINGS.prices)}** came from awards repriced or re-tendered after a price check against similar purchases. Payments held until the works were confirmed saved ${m(SAVINGS.payments)}, and stopping duplicate invoices saved ${m(SAVINGS.duplicates)}.`,
    `استُردّ أو تُجنّب صرف **${m(SAVINGS.total)}** في 2026، منها **${m(SAVINGS.prices)}** من إحالات أُعيد تسعيرها أو طرحها بعد مقارنة أسعارها بمشتريات مماثلة. ووفّر إيقاف الدفعات حتى تأكّد الإنجاز ${m(SAVINGS.payments)}، وإيقاف الفواتير المكرّرة ${m(SAVINGS.duplicates)}.`,
  ),
  figures: [
    { label: L('Recovered or avoided in 2026', 'المستردّ أو المتجنَّب في 2026'), value: { bn: SAVINGS.total } },
    { label: L('From price checks', 'من مراجعة الأسعار'), value: { bn: SAVINGS.prices }, note: L(`${pct0(SAVINGS.prices / SAVINGS.total)} of the total`, `${pct0(SAVINGS.prices / SAVINGS.total)} من المجموع`) },
    { label: L('Payments held until works confirmed', 'دفعات أُوقفت حتى تأكّد الإنجاز'), value: { bn: SAVINGS.payments }, note: L(`and ${iqd(SAVINGS.duplicates)} in duplicate invoices stopped`, `و${iqd(SAVINGS.duplicates)} فواتير مكرّرة أُوقفت`) },
  ],
  chart: {
    title: L('Value recovered or avoided in 2026, by check, IQD bn', 'القيمة المستردّة أو المتجنَّبة في 2026 حسب نوع المراجعة، مليار د.ع'),
    spec: {
      kind: 'bars',
      a: L('IQD bn', 'مليار د.ع'),
      fmt: n,
      rows: [
        { key: 'prices', label: L('Awards repriced or re-tendered', 'إحالات أُعيد تسعيرها أو طرحها'), value: SAVINGS.prices, to: { tab: 'tender', id: HERO_ID, sub: 'bids' }, tip: [[L('Share of the total', 'النسبة من المجموع'), pct0(SAVINGS.prices / SAVINGS.total)]] },
        { key: 'payments', label: L('Payments held until works confirmed', 'دفعات أُوقفت حتى تأكّد الإنجاز'), value: SAVINGS.payments, to: { tab: 'projects', q: { status: 'paidAhead' } }, tip: [[L('Share of the total', 'النسبة من المجموع'), pct0(SAVINGS.payments / SAVINGS.total)]] },
        { key: 'duplicates', label: L('Duplicate invoices stopped', 'فواتير مكرّرة أُوقفت'), value: SAVINGS.duplicates, tip: [[L('Share of the total', 'النسبة من المجموع'), pct0(SAVINGS.duplicates / SAVINGS.total)]] },
      ],
      hint: L('Select to open an example', 'اختر لفتح مثال'),
    },
  },
  table: {
    head: [L('Check', 'نوع المراجعة'), L('Value', 'القيمة'), L('Share', 'النسبة')],
    rows: [
      [L('Awards repriced or re-tendered after a price check', 'إحالات أُعيد تسعيرها أو طرحها بعد مقارنة الأسعار'), iqd(SAVINGS.prices), pct0(SAVINGS.prices / SAVINGS.total)],
      [L('Payments held until imagery or a site visit confirmed the works', 'دفعات أُوقفت حتى أكّدت الصور أو الزيارة الميدانية الإنجاز'), iqd(SAVINGS.payments), pct0(SAVINGS.payments / SAVINGS.total)],
      [L('Duplicate invoices stopped', 'فواتير مكرّرة أُوقفت'), iqd(SAVINGS.duplicates), pct0(SAVINGS.duplicates / SAVINGS.total)],
    ],
    foot: [L('2026 to date', '2026 حتى الآن'), iqd(SAVINGS.total), '100%'],
  },
  sources: ['prices', 'tenders', 'payments', 'imagery'],
  steps: [
    L('Looked in tender awards, contract price lines, payment requests and satellite imagery.', 'البحث في الإحالات وفقرات أسعار العقود ومعاملات الصرف وصور الأقمار الصناعية.'),
    L('Added up the difference on awards repriced or re-tendered after a price check.', 'جمع الفرق في الإحالات التي أُعيد تسعيرها أو طرحها بعد مقارنة الأسعار.'),
    L('Added up payments held until the works were confirmed, and duplicate invoices stopped.', 'جمع الدفعات الموقوفة حتى تأكّد الإنجاز، والفواتير المكرّرة الموقوفة.'),
  ],
  links: [
    { label: L('Open a price check', 'فتح مثال على مقارنة الأسعار'), to: { tab: 'tender', id: HERO_ID, sub: 'bids' } },
    { label: L('Open tenders', 'فتح المناقصات'), to: { tab: 'tender' } },
  ],
  next: ['singlebid', 'paidahead', 'suppliers'],
};

/* ───────────────────────── 8. Single bids by ministry ───────────────────────── */

const SINGLE = [...MINISTRIES].sort((a, b) => b.singleBid - a.singleBid);
const singleAll = TOTALS.singleBid / 100;
const lowest = SINGLE[SINGLE.length - 1];

const singlebid: Answer = {
  id: 'singlebid',
  group: 'tenders',
  q: { en: 'Which ministries most often receive only one bid?', ar: 'ما الوزارات التي يتقدّم لمناقصاتها عطاء واحد في أغلب الأحيان؟' },
  short: L('Single bids by ministry', 'العطاء الواحد حسب الوزارة'),
  intent: L('the share of competitive tenders that drew a single bid in 2026, by ministry', 'نسبة المناقصات التنافسية التي تلقّت عطاءً واحداً في 2026، حسب الوزارة'),
  keys: [['single bid', 5], ['one bid', 5], ['only one', 3], ['competition', 3], ['bidders', 1], ['عطاء واحد', 5], ['عطاءا واحدا', 5], ['منافسه', 3], ['تنافس', 2]],
  text: L(
    `In 2026, **${pct0(singleAll)} of competitive tenders** drew a single bid. **${SINGLE[0].short} (${SINGLE[0].singleBid}%)** and **${SINGLE[1].short} (${SINGLE[1].singleBid}%)** have the highest shares, and ${lowest.short} the lowest at ${lowest.singleBid}%. A single bid is an indicator for review, not a finding.`,
    `في 2026 تلقّت **${pct0(singleAll)} من المناقصات التنافسية** عطاءً واحداً. وأعلى النسب في **${SINGLE[0].short} (${SINGLE[0].singleBid}%)** و**${SINGLE[1].short} (${SINGLE[1].singleBid}%)**، وأدناها في ${lowest.short} بنسبة ${lowest.singleBid}%. والعطاء الواحد مؤشر للمراجعة وليس مخالفة.`,
  ),
  figures: [
    { label: L('Tenders with a single bid', 'مناقصات بعطاء واحد'), value: pct0(singleAll), note: L(`of ${n(TOTALS.tenders)} competitive tenders in 2026`, `من ${n(TOTALS.tenders)} مناقصة تنافسية في 2026`) },
    { label: L('Highest', 'الأعلى'), value: SINGLE[0].short, note: `${SINGLE[0].singleBid}%` },
    { label: L('Lowest', 'الأدنى'), value: lowest.short, note: `${lowest.singleBid}%` },
  ],
  chart: {
    title: L('Share of competitive tenders with a single bid, 2026, by ministry', 'نسبة المناقصات التنافسية ذات العطاء الواحد، 2026، حسب الوزارة'),
    spec: {
      kind: 'bars',
      a: L('Single bid', 'عطاء واحد'),
      fmt: (v) => `${v}%`,
      max: 40,
      ref: { v: Math.round(TOTALS.singleBid), label: L('All ministries', 'كل الوزارات') },
      hint: L('Select to open its tenders', 'اختر لفتح مناقصاتها'),
      rows: SINGLE.map((m) => ({
        key: m.id,
        label: m.short,
        value: m.singleBid,
        to: { tab: 'tender', q: { min: m.id } },
        tip: [
          [L('Tenders in 2026', 'المناقصات في 2026'), n(m.tenders)],
          [L('Average bidders', 'متوسط مقدّمي العطاءات'), m.avgBidders.toFixed(1)],
        ],
      })),
    },
  },
  table: {
    head: [L('Ministry', 'الوزارة'), L('Tenders', 'المناقصات'), L('Single bid', 'عطاء واحد'), L('Average bidders', 'متوسط مقدّمي العطاءات')],
    rows: SINGLE.map((m) => [m.short, n(m.tenders), `${m.singleBid}%`, m.avgBidders.toFixed(1)]),
    foot: [L('All 12 ministries', 'الوزارات الـ12'), n(TOTALS.tenders), pct0(singleAll), TOTALS.avgBidders.toFixed(1)],
  },
  sources: ['tenders'],
  steps: [
    L(`Looked in tender announcements and awards: ${n(TOTALS.tenders)} tenders in 2026.`, `البحث في إعلانات المناقصات والإحالات: ${n(TOTALS.tenders)} مناقصة في 2026.`),
    L('Left out single-source purchases, where one bid is expected.', 'استبعاد الشراء من مصدر واحد، إذ يُتوقع فيه عطاء واحد.'),
    L('Counted, for each ministry, the tenders that drew one bid.', 'عدّ المناقصات التي تلقّت عطاءً واحداً لكل وزارة.'),
  ],
  links: [{ label: L('Open in Tenders', 'فتح في المناقصات'), to: { tab: 'tender' } }],
  next: ['savings', 'suppliers'],
};

/* ───────────────────────── 9. Bidders that share people or addresses ───────────────────────── */

const SHARED: LinkKind[] = ['director', 'owner', 'address', 'phone', 'account'];
const GRAPH_RINGS = RINGS.filter((r) => r.id !== 'milling');
export const SUPPLIER_GROUPS: MiniGroup[] = GRAPH_RINGS.map((r) => {
  const own = NODES.filter((x) => x.ring === r.id && x.kind !== 'tender');
  const ids = new Set(own.map((x) => x.id));
  const links = LINKS.filter((l) => SHARED.includes(l.kind) && ids.has(l.s) && ids.has(l.t));
  return {
    id: r.id,
    name: r.name,
    where: r.where,
    nodes: own.map((x) => ({ id: x.id, kind: x.kind as MiniNode['kind'], label: x.kind === 'company' ? (x.short ?? x.label) : x.label, sub: x.kind === 'company' ? x.label : x.sub })),
    links,
    tenders: r.tenders,
    awarded: r.awarded,
  };
});
const groupFirms = GRAPH_RINGS.reduce((a, r) => a + r.firms, 0);
const groupTenders = GRAPH_RINGS.reduce((a, r) => a + r.tenders, 0);
const SHARED_LABEL: Record<string, [string, string, string]> = {
  // in a sentence (English), in a list, in Arabic
  director: ['a director', 'director', 'مدير مفوّض'],
  owner: ['an owner', 'owner', 'مالك'],
  address: ['an address', 'address', 'عنوان'],
  phone: ['a phone number', 'phone', 'رقم هاتف'],
  account: ['a payee account', 'account', 'حساب مستفيد'],
};
const kindsOf = (g: MiniGroup) => SHARED.filter((k) => g.links.some((l) => l.kind === k));
/** "a director, an owner and an address" · «مدير مفوّض ومالك وعنوان»: what a group's firms share */
export function sharedSentence(g: MiniGroup): string {
  const k = kindsOf(g);
  if (AR) return k.map((x) => SHARED_LABEL[x][2]).join(' و');
  const w = k.map((x) => SHARED_LABEL[x][0]);
  return w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : (w[0] ?? '');
}
/** "director, owner, address" · «مدير مفوّض، مالك، عنوان», for a table cell */
export function sharedList(g: MiniGroup): string {
  return kindsOf(g)
    .map((x) => (AR ? SHARED_LABEL[x][2] : SHARED_LABEL[x][1]))
    .join(AR ? '، ' : ', ');
}

const suppliers: Answer = {
  id: 'suppliers',
  group: 'suppliers',
  q: { en: 'Which bidders share directors or addresses with other bidders?', ar: 'ما الشركات المتنافسة التي تشترك مع غيرها في المدراء أو العناوين؟' },
  short: L('Bidders that share people', 'شركات تشترك في أشخاص'),
  intent: L('companies bidding on the same tenders that share a director, an owner or an address', 'الشركات المتقدّمة للمناقصات نفسها التي تشترك في مدير مفوّض أو مالك أو عنوان'),
  keys: [['director', 4], ['address', 4], ['owner', 2], ['bidders', 2], ['connected', 3], ['linked', 3], ['related', 2], ['network', 2], ['share', 1], ['مدراء', 4], ['مدير', 4], ['عنوان', 4], ['عناوين', 4], ['مالك', 2], ['مرتبط', 3], ['صلات', 3], ['شبكه', 2], ['تشترك', 2], ['المتنافسه', 2]],
  text: L(
    `The company graph shows **${GRAPH_RINGS.length} groups** where firms that bid against each other share a director, an owner or an address: **${groupFirms} companies on ${groupTenders} tenders**. The largest is the ${GRAPH_RINGS[0].name.toLowerCase()} group, ${GRAPH_RINGS[0].firms} firms that share ${sharedSentence(SUPPLIER_GROUPS[0])}. These links are shown for review; **a link on its own is not a finding**.`,
    `تُظهر شبكة الشركات **${GRAPH_RINGS.length} مجموعات** تتنافس شركاتها في المناقصات نفسها وتشترك في مدير مفوّض أو مالك أو عنوان: **${groupFirms} شركة في ${groupTenders} مناقصة**. أكبرها مجموعة ${GRAPH_RINGS[0].name}، ${GRAPH_RINGS[0].firms} شركات تشترك في ${sharedSentence(SUPPLIER_GROUPS[0])}. تُعرض هذه الصلات للمراجعة، **والصلة وحدها ليست مخالفة**.`,
  ),
  figures: [
    { label: L('Groups of linked bidders', 'مجموعات شركات مترابطة'), value: n(GRAPH_RINGS.length), note: L('shown for review, not findings', 'تُعرض للمراجعة، وليست مخالفات') },
    { label: L('Companies', 'الشركات'), value: n(groupFirms), note: L(`on ${groupTenders} tenders`, `في ${groupTenders} مناقصة`) },
    { label: L('Awarded or recommended', 'المُحال أو الموصى بإحالته'), value: { bn: GRAPH_RINGS.reduce((a, r) => a + r.awarded, 0) } },
  ],
  chart: {
    title: L('Bidders and what they share, by group', 'مقدّمو العطاءات وما يشتركون فيه، حسب المجموعة'),
    spec: { kind: 'graph', groups: SUPPLIER_GROUPS },
    legend: [
      { label: L('Company', 'شركة'), color: 'var(--n-2)', dot: true },
      { label: L('Person, address, phone or account they share', 'شخص أو عنوان أو هاتف أو حساب مشترك'), color: 'var(--gold)', dot: true },
    ],
    note: L('Shown for review. A link on its own is not a finding. People are shown by their initials.', 'تُعرض للمراجعة، والصلة وحدها ليست مخالفة. ويُشار إلى الأشخاص بالأحرف الأولى من أسمائهم.'),
  },
  table: {
    wide: true,
    head: [L('Group', 'المجموعة'), L('Where', 'المكان'), L('Companies', 'الشركات'), L('What they share', 'ما يشتركون فيه'), L('Tenders', 'المناقصات'), L('Awarded or recommended', 'المُحال أو الموصى بإحالته')],
    rows: GRAPH_RINGS.map((r, i) => [r.name, r.where, n(r.firms), sharedList(SUPPLIER_GROUPS[i]), n(r.tenders), iqd(r.awarded)]),
    foot: [L(`${GRAPH_RINGS.length} groups`, `${GRAPH_RINGS.length} مجموعات`), '', n(groupFirms), '', n(groupTenders), iqd(GRAPH_RINGS.reduce((a, r) => a + r.awarded, 0))],
  },
  sources: ['registry', 'tenders', 'bank'],
  steps: [
    L('Looked in the company registry, tender bids and payee bank accounts.', 'البحث في سجل الشركات والعطاءات المقدّمة وحسابات المستفيدين المصرفية.'),
    L('Matched each company’s records across ministries, in Arabic and in English.', 'مطابقة سجلات كل شركة بين الوزارات، بالعربية والإنجليزية.'),
    L('Built one graph of companies, owners, directors, addresses, phones and accounts.', 'بناء شبكة واحدة من الشركات والمالكين والمدراء والعناوين والهواتف والحسابات.'),
    L(`Kept companies that bid on the same tender and share one of these: ${groupFirms} companies in ${GRAPH_RINGS.length} groups.`, `الإبقاء على الشركات التي تقدّمت للمناقصة نفسها وتشترك في أحدها: ${groupFirms} شركة في ${GRAPH_RINGS.length} مجموعات.`),
  ],
  access: L('Checked that your role may see directors and addresses. People are shown by their initials.', 'التحقق من أن صلاحيتك تسمح بالاطلاع على المدراء والعناوين، ويُشار إلى الأشخاص بالأحرف الأولى.'),
  links: [
    { label: L('Open in Suppliers', 'فتح في الموردين'), to: { tab: 'networks' } },
    { label: L('Open the supplier register', 'فتح سجل الموردين'), to: { tab: 'networks', id: 'register' } },
  ],
  next: ['matched', 'singlebid', 'paidahead'],
};

/* ───────────────────────── 10. Records matched this week ───────────────────────── */

/** Synthetic: the week's matching run, Sunday 6 to Wednesday 9 December. It agrees with the morning's inbox. */
export const MATCHED = { total: 1120, waiting: 14, by: [702, 248, 112, 44] };
const MATCH_ON = [
  L('Registration number', 'رقم التسجيل'),
  L('Name and directors', 'الاسم والمدراء'),
  L('Address and phone', 'العنوان والهاتف'),
  L('Bank account', 'الحساب المصرفي'),
];

const matched: Answer = {
  id: 'matched',
  group: 'suppliers',
  q: { en: 'How many company records were matched this week?', ar: 'كم سجلاً للشركات طوبق هذا الأسبوع؟' },
  short: L('Records matched this week', 'المطابقة هذا الأسبوع'),
  intent: L('company registrations matched to known companies since Sunday 6 December', 'تسجيلات الشركات التي طوبقت مع شركات معروفة منذ الأحد 6 كانون الأول'),
  keys: [['matched', 4], ['matching', 3], ['company records', 4], ['records', 1], ['registrations', 3], ['duplicate compan', 3], ['this week', 1], ['طوبق', 4], ['مطابقه', 4], ['سجلات الشركات', 4], ['سجلا للشركات', 4], ['تسجيلات', 3], ['هذا الاسبوع', 1]],
  text: L(
    `**${n(MATCHED.total)} company records** were matched this week, from Sunday 6 December to today. **${n(MATCHED.total - MATCHED.waiting)} were merged automatically** on registration number, directors, address or bank account, each with its evidence. **${MATCHED.waiting} are waiting for a person** to confirm, because their evidence points two ways.`,
    `طوبق هذا الأسبوع **${n(MATCHED.total)} سجلاً** للشركات، من الأحد 6 كانون الأول حتى اليوم. **دُمج ${n(MATCHED.total - MATCHED.waiting)} منها تلقائياً** برقم التسجيل أو المدراء أو العنوان أو الحساب المصرفي، مع دليل كل دمج. **و${MATCHED.waiting} سجلاً بانتظار تأكيد موظف** لأن أدلتها متعارضة.`,
  ),
  figures: [
    { label: L('Company records matched', 'سجلات شركات طوبقت'), value: n(MATCHED.total), note: L('Sunday 6 December to today', 'من الأحد 6 كانون الأول حتى اليوم') },
    { label: L('Merged automatically', 'دُمجت تلقائياً'), value: n(MATCHED.total - MATCHED.waiting), note: L('each with its evidence', 'مع دليل كل دمج') },
    { label: L('Waiting for a person', 'بانتظار موظف'), value: n(MATCHED.waiting), note: L('their evidence points two ways', 'أدلتها متعارضة') },
  ],
  chart: {
    title: L('Company records matched this week, by the evidence that decided the match', 'سجلات الشركات المطابَقة هذا الأسبوع، حسب الدليل الذي حسم المطابقة'),
    spec: {
      kind: 'bars',
      a: L('Records', 'السجلات'),
      fmt: n,
      hint: L('Select to open record matching', 'اختر لفتح مطابقة السجلات'),
      rows: MATCHED.by.map((v, i) => ({ key: `m${i}`, label: MATCH_ON[i], value: v, to: { tab: 'data', id: 'matching' }, tip: [[L('Share of the week', 'النسبة من الأسبوع'), pct1(v / MATCHED.total)]] as [string, string][] })),
      status: [L(`${MATCHED.waiting} waiting for a person to confirm`, `${MATCHED.waiting} سجلاً بانتظار تأكيد موظف`)],
    },
  },
  table: {
    head: [L('Matched on', 'المطابقة على'), L('Records', 'السجلات'), L('Share', 'النسبة')],
    rows: [...MATCHED.by.map((v, i) => [MATCH_ON[i], n(v), pct1(v / MATCHED.total)]), [L('Waiting for a person', 'بانتظار موظف'), n(MATCHED.waiting), pct1(MATCHED.waiting / MATCHED.total)]],
    foot: [L('This week', 'هذا الأسبوع'), n(MATCHED.total), '100%'],
  },
  sources: ['registry', 'tenders', 'bank'],
  steps: [
    L('Looked in the company registry, tender bids and payee bank accounts for registrations new this week.', 'البحث في سجل الشركات والعطاءات وحسابات المستفيدين عن التسجيلات الجديدة هذا الأسبوع.'),
    L('Compared each with known companies on registration number, name, directors, address and account, in Arabic and in English.', 'مقارنة كل منها بالشركات المعروفة برقم التسجيل والاسم والمدراء والعنوان والحساب، بالعربية والإنجليزية.'),
    L(`Counted merges by the evidence that decided them, and the ${MATCHED.waiting} sent to a person.`, `عدّ عمليات الدمج حسب الدليل الذي حسمها، و${MATCHED.waiting} سجلاً أُحيلت إلى موظف.`),
  ],
  links: [{ label: L('Open record matching', 'فتح مطابقة السجلات'), to: { tab: 'data', id: 'matching' } }],
  next: ['suppliers', 'singlebid'],
};

/* ───────────────────────── the set ───────────────────────── */

export const ANSWERS: Answer[] = [yearend, cash2027, health, exposure, stalled, paidahead, schools, savings, singlebid, suppliers, matched];
export const answerById = (id: string | undefined | null) => ANSWERS.find((a) => a.id === id) ?? null;
export const ALL_ACCESS_STEP = ALL_ACCESS;

export const GROUPS: { id: GroupId; label: string }[] = [
  { id: 'spending', label: L('Spending', 'الصرف') },
  { id: 'projects', label: L('Projects', 'المشاريع') },
  { id: 'tenders', label: L('Tenders', 'المناقصات') },
  { id: 'suppliers', label: L('Suppliers', 'الموردون') },
];

/**
 * Which suggestions are shown in the other language, to show that both work. The question the tour asks (more than
 * 60% paid, less than 40% seen built) and the stalled-projects question are asked in Arabic in both interfaces.
 */
const OTHER: Record<Lang, AnswerId[]> = { en: ['stalled', 'cash2027', 'schools'], ar: ['yearend', 'suppliers'] };
const UI: Lang = AR ? 'ar' : 'en';
/** the language a suggestion is asked in */
export const askedIn = (id: AnswerId): Lang => (id === 'exposure' || id === 'stalled' ? 'ar' : OTHER[UI].includes(id) ? (UI === 'en' ? 'ar' : 'en') : UI);

/* ───────────────────────── matching what is typed ───────────────────────── */

/** Folds letter variants and case so that typed text meets the keywords: أ إ آ → ا, ة → ه, ى → ي, no diacritics. */
export function foldText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export const isArabic = (s: string) => /[؀-ۿ]/.test(s);

/** The scripted question closest to what was typed, or null when no question is close enough. */
export function matchQuestion(text: string): AnswerId | null {
  const t = foldText(text);
  if (!t) return null;
  // a question typed exactly as suggested
  for (const a of ANSWERS) if (foldText(a.q.en) === t || foldText(a.q.ar) === t) return a.id;
  let best: { id: AnswerId; score: number } | null = null;
  for (const a of ANSWERS) {
    const score = a.keys.reduce((s, [k, w]) => (t.includes(foldText(k)) ? s + w : s), 0);
    if (score > (best?.score ?? 0)) best = { id: a.id, score };
  }
  return best && best.score >= 3 ? best.id : null;
}
