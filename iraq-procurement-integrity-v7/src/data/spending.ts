import { L } from '../lib/i18n';
import { BUDGET, FORECAST_2027, MONTHLY, PROJECT_TOTALS, SPEND, type MinistryBudget } from './spend';

/**
 * Synthetic. What the Spending page derives from the shared figures in spend.ts: each ministry's spending through
 * the year, the forecast to 31 December, last year's record, the cash 2027 needs by ministry, and the what-if model.
 * Per-ministry figures add up to the national ones in spend.ts. Money in IQD billions.
 */

/** day of the year at each month end, Jan–Dec 2026 (not a leap year) */
export const MONTH_END = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
/** Wednesday 9 December 2026 */
export const TODAY = 343;
export const YEAR_END = 365;

export type Pt = [number, number];
/** a value on a polyline at x, or null outside it */
export function valueAt(pts: Pt[], x: number): number | null {
  if (!pts.length || x < pts[0][0] - 1e-9 || x > pts[pts.length - 1][0] + 1e-9) return null;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (x <= x1 + 1e-9) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
}

/** the spending plan agreed with the Ministry of Finance, cumulative, from 1 January */
export const PLAN: Pt[] = [[0, 0], ...MONTH_END.map((d, i): Pt => [d, MONTHLY.plan[i]])];
/** where the plan stands today: November's end and 9 of December's 31 days */
export const PLAN_TODAY = valueAt(PLAN, TODAY)!;

/** payments run faster as the year closes: the share of the rest of December paid by a day in it */
const RUSH = 1.35;
const rushAt = (day: number) => Math.pow(Math.max(0, Math.min(1, (day - TODAY) / (YEAR_END - TODAY))), RUSH);
/** the forecast days drawn and read out */
export const FORECAST_DAYS = [TODAY, 346, 350, 353, 357, 360, 365];

/**
 * Each ministry's year has its own shape: some pay early, some late. The tilt bends the national shape and is
 * weighted to zero across ministries, so the ministries' curves add up to the national curve at every month.
 */
const TILT: Record<string, number> = { moe: 0.15, moh: -0.2, mot: -0.25, moch: 0.1, motr: 0.3, moo: 0.25, mowr: -0.1, moc: 0.05, moed: -0.3, moim: -0.15, moa: 0.2, mohe: -0.2 };
const W = BUDGET.reduce((a, b) => a + b.paid, 0);
const TILT_MEAN = BUDGET.reduce((a, b) => a + b.paid * TILT[b.id], 0) / W;
const SHAPE = MONTHLY.paid.map((v) => v / MONTHLY.paid[11]);

/** 2025: the share paid at each month end, and the forecast this model made on 9 December 2025 */
const LAST_YEAR = [0.02, 0.04, 0.08, 0.13, 0.18, 0.24, 0.3, 0.36, 0.42, 0.47, 0.53, 0.668];
export const TRACK = {
  forecast: 0.65,
  outcome: 0.668,
  /** points between last year's forecast at this date and the outcome, by ministry */
  byMinistry: { moe: 1.4, moh: 2.6, mot: 3.1, moch: 2.2, motr: 1.1, moo: 0.9, mowr: 2.8, moc: 1.9, moed: 3.4, moim: 3.9, moa: 2.4, mohe: 3.0 } as Record<string, number>,
};

/** a ministry, or all of them, with everything the page shows for it */
export type Scope = {
  id: string | null;
  allocated: number;
  committed: number;
  paid: number;
  projects: number;
  delayed: number;
  stalled: number;
  paidAhead: number;
  paidShare: number;
  committedShare: number;
  /** share of the allocation forecast to be paid by 31 December: low, likely, high */
  yearEnd: [number, number, number];
  /** cumulative share paid at each month end, January to November, then on 9 December */
  months: number[];
  /** the same, as points by day of the year */
  paidPts: Pt[];
  /** the forecast from today to 31 December: low, likely and high */
  fc: { lo: Pt[]; mid: Pt[]; hi: Pt[] };
  /** 2025, the same months, and through December by day */
  last: Pt[];
  /** behind the plan today: points, and IQD bn */
  gapPts: number;
  gapIqd: number;
  /** cash needed January to June 2027, IQD bn */
  cash: { scheduled: number[]; likely: number[]; low: number[]; high: number[] };
};

const fcPts = (p: number, ye: number): Pt[] => FORECAST_DAYS.map((d): Pt => [d, p + (ye - p) * rushAt(d)]);
const lastPts = (scale: number): Pt[] => {
  const v = LAST_YEAR.map((x) => Math.min(1, x * scale));
  const nov = v[10];
  const dec = v[11];
  // through December by day, so last year's year-end rush shows on the same days as this year's
  const days = [338, 343, 346, 350, 353, 357, 360, 365].map((d): Pt => [d, nov + (dec - nov) * Math.pow((d - 334) / 31, RUSH + 0.25)]);
  return [[0, 0], ...MONTH_END.slice(0, 11).map((d, i): Pt => [d, v[i]]), ...days];
};

/** the committed share of each ministry decides its part of 2027's cash; delays on site push its likely part down */
const COMMITTED = BUDGET.reduce((a, b) => a + b.committed, 0);
const onTrackShare = (b: MinistryBudget) => 1 - (b.delayed + b.stalled) / b.projects;
const ADJ_NORM = BUDGET.reduce((a, b) => a + (b.committed / COMMITTED) * onTrackShare(b), 0);

function make(b: MinistryBudget | null): Scope {
  const n = b === null;
  const allocated = n ? SPEND.allocated : b.allocated;
  const committed = n ? SPEND.committed : b.committed;
  const paid = n ? SPEND.paid : b.paid;
  const paidShare = paid / allocated;
  const months = n
    ? MONTHLY.paid.slice(0, 11).concat(paidShare)
    : SHAPE.map((s) => {
        const k = TILT[b.id] - TILT_MEAN;
        return paidShare * (s + k * s * (1 - s));
      });
  const yearEnd = (n ? SPEND.yearEnd : b.yearEnd) as [number, number, number];
  const paidPts: Pt[] = [[0, 0], ...MONTH_END.slice(0, 11).map((d, i): Pt => [d, months[i]]), [TODAY, months[11]]];
  const share = n ? 1 : b.committed / COMMITTED;
  const adj = n ? 1 : onTrackShare(b) / ADJ_NORM;
  const part = (xs: number[], f: number) => xs.map((x) => Math.round(x * share * f));
  return {
    id: n ? null : b.id,
    allocated,
    committed,
    paid,
    projects: n ? PROJECT_TOTALS.active : b.projects,
    delayed: n ? PROJECT_TOTALS.delayed : b.delayed,
    stalled: n ? PROJECT_TOTALS.stalled : b.stalled,
    paidAhead: n ? PROJECT_TOTALS.paidAhead : b.paidAhead,
    paidShare,
    committedShare: committed / allocated,
    yearEnd,
    months,
    paidPts,
    fc: { lo: fcPts(paidShare, yearEnd[0]), mid: fcPts(paidShare, yearEnd[1]), hi: fcPts(paidShare, yearEnd[2]) },
    last: lastPts(n ? 1 : yearEnd[1] / SPEND.yearEnd[1]),
    gapPts: PLAN_TODAY - paidShare,
    gapIqd: (PLAN_TODAY - paidShare) * allocated,
    cash: {
      scheduled: part(FORECAST_2027.scheduled, 1),
      likely: part(FORECAST_2027.likely, adj),
      low: part(FORECAST_2027.low, adj),
      high: part(FORECAST_2027.high, adj),
    },
  };
}

export const NATIONAL = make(null);
const BY_ID = Object.fromEntries(BUDGET.map((b) => [b.id, make(b)])) as Record<string, Scope>;
export const SCOPES = BUDGET.map((b) => BY_ID[b.id]);
export const isMinistry = (id: string | undefined | null): id is string => !!id && id in BY_ID;
export const scopeOf = (id: string | null | undefined) => (isMinistry(id) ? BY_ID[id] : NATIONAL);
export const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** paid in each month, as a share of the allocation; December is paid to date, with the rest forecast */
export function monthlyPaid(s: Scope) {
  const inc = s.months.map((v, i) => v - (i ? s.months[i - 1] : 0));
  const lastInc = LAST_YEAR.map((v, i) => v - (i ? LAST_YEAR[i - 1] : 0)).map((v) => v * (s.id ? s.yearEnd[1] / SPEND.yearEnd[1] : 1));
  return { inc, last: lastInc, rest: [s.yearEnd[0] - s.paidShare, s.yearEnd[1] - s.paidShare, s.yearEnd[2] - s.paidShare] as [number, number, number] };
}

/** Why a ministry is behind its plan, from its own figures: each against the national rate, the most telling first. */
export type Reason = { key: 'sites' | 'contract' | 'unpaid'; ratio: number };
export function reasonsOf(s: Scope): Reason[] {
  const N = NATIONAL;
  const late = (s.delayed + s.stalled) / s.projects;
  const nLate = (N.delayed + N.stalled) / N.projects;
  const unpaid = (s.committed - s.paid) / s.allocated;
  const nUnpaid = (N.committed - N.paid) / N.allocated;
  const r: Reason[] = [
    { key: 'sites', ratio: late / nLate },
    { key: 'contract', ratio: (1 - s.committedShare) / (1 - N.committedShare) },
    { key: 'unpaid', ratio: unpaid / nUnpaid },
  ];
  return r.sort((a, b) => b.ratio - a.ratio);
}

/** what the forecast is built from, and how much each moves it */
export const DRIVERS = [
  { id: 'pattern', weight: 0.38, short: L('Payment patterns, last 6 years', 'أنماط الصرف، آخر 6 سنوات'), label: L('Payment patterns of the last 6 years', 'أنماط الصرف في السنوات الست الماضية'), note: L('How each ministry has paid through the year since 2020, December included', 'كيف صرفت كل وزارة على مدار السنة منذ 2020، بما فيه كانون الأول') },
  { id: 'schedule', weight: 0.29, short: L('Contract payment schedules', 'جداول الدفع في العقود'), label: L('Contract payment schedules', 'جداول الدفع في العقود'), note: L('Instalments due under 3,180 signed contracts, by date', 'الدفعات المستحقة بموجب 3,180 عقداً موقّعاً، حسب التاريخ') },
  { id: 'imagery', weight: 0.19, short: L('Delays measured from imagery', 'التأخر مقيساً من الصور'), label: L('Project delays measured from imagery', 'تأخر المشاريع مقيساً من الصور'), note: L('Progress counted on 3,920 sites imaged this month', 'الإنجاز محسوباً في 3,920 موقعاً صُوّرت هذا الشهر') },
  { id: 'certs', weight: 0.14, short: L('Certificates waiting for payment', 'شهادات تنتظر الصرف'), label: L('Certificates waiting for payment', 'شهادات إنجاز تنتظر الصرف'), note: L('IQD 940 bn certified and unpaid for more than 30 days', '940 مليار د.ع مصادَق عليها ولم تُصرف منذ أكثر من 30 يوماً') },
];

/* ───────────────────────── What-if ───────────────────────── */

/** certificates signed by the resident engineer and waiting more than 30 days for payment, IQD bn */
export const CERTS_WAITING = 940;
/** moving allocation: from the 4 ministries forecast to spend the least of theirs, to the 4 forecast to spend the most */
const byYearEnd = [...BUDGET].sort((a, b) => a.yearEnd[1] - b.yearEnd[1]);
export const SLOW = byYearEnd.slice(0, 4).map((b) => b.id);
export const FAST = byYearEnd.slice(-4).reverse().map((b) => b.id);
export const SLOW_ALLOCATED = sumOf(byYearEnd.slice(0, 4).map((b) => b.allocated));
export const MOVE_MAX = 20;

/** the assumptions, each one figure, so the arithmetic can be shown in full */
export const COEF = {
  /** of certificates paid now, the share that would otherwise fall due January to June 2027 */
  certsCash: 0.9,
  /** projects due in 2027 kept on time when every waiting certificate is paid: crews stay on site */
  certsOnTime: 55,
  /** December payments to the 214 projects held until imagery or a site visit confirms the works */
  holdDec: 290,
  /** January–June 2027 payments to them that are not expected to be verified by June */
  holdH1: 380,
  /** per stalled project re-tendered or closed: payments to the old contractor stopped, less the new advance */
  stalledCash: 0.3,
  /** per stalled project: advances and retentions recovered */
  stalledProtect: 0.35,
  /** of the stalled projects, 40% are due in 2027; re-tendered quickly, 3 in 10 of those finish on time */
  stalledOnTime: 0.12,
  /** of allocation moved, the share the receiving ministries pay by 31 December against certificates already waiting */
  moveAbsorb: 0.4,
  /** of that, the share that would otherwise be paid January to June 2027 */
  moveCash: 0.7,
  /** projects kept on time per IQD bn moved */
  moveOnTime: 0.012,
};

/** how each lever's change to 2027 cash falls across January to June */
const SPREAD = {
  certs: [0.45, 0.3, 0.15, 0.1, 0, 0],
  hold: [1, 1, 1, 1, 1, 1].map((x) => x / 6),
  stalled: [1, 1, 1, 1, 1, 1].map((x) => x / 6),
  move: [0.4, 0.3, 0.2, 0.1, 0, 0],
};

export type Scenario = { certs: number; hold: boolean; stalled: number; move: number };
export const BASE: Scenario = { certs: 0, hold: false, stalled: 0, move: 0 };
export type Lever = keyof Scenario;
export type Effect = { exec: number; cash: number; onTime: number; protect: number };

export const BASE_OUT = {
  /** IQD bn paid by 31 December, likely */
  paid: SPEND.yearEnd[1] * SPEND.allocated,
  cash: FORECAST_2027.likely,
  onTime: PROJECT_TOTALS.due2027 - PROJECT_TOTALS.late2027,
  protect: 0,
};

/** each lever's effect: IQD bn paid this year, IQD bn of 2027 cash, projects on time, IQD bn protected */
export function effects(s: Scenario): Record<Lever, Effect> {
  const certs = (CERTS_WAITING * s.certs) / 100;
  const moved = (SLOW_ALLOCATED * s.move) / 100;
  return {
    certs: { exec: certs, cash: -certs * COEF.certsCash, onTime: Math.round((COEF.certsOnTime * s.certs) / 100), protect: 0 },
    hold: s.hold ? { exec: -COEF.holdDec, cash: -COEF.holdH1, onTime: 0, protect: COEF.holdDec + COEF.holdH1 } : { exec: 0, cash: 0, onTime: 0, protect: 0 },
    stalled: { exec: 0, cash: -s.stalled * COEF.stalledCash, onTime: Math.round(s.stalled * COEF.stalledOnTime), protect: s.stalled * COEF.stalledProtect },
    move: { exec: moved * COEF.moveAbsorb, cash: -moved * COEF.moveAbsorb * COEF.moveCash, onTime: Math.round(moved * COEF.moveOnTime), protect: 0 },
  };
}

export function simulate(s: Scenario) {
  const e = effects(s);
  const levers = Object.keys(e) as Lever[];
  const total = (k: keyof Effect) => sumOf(levers.map((l) => e[l][k]));
  const cash = BASE_OUT.cash.map((v, i) => Math.round(v + sumOf(levers.map((l) => e[l].cash * SPREAD[l][i]))));
  const paid = BASE_OUT.paid + total('exec');
  const shift = total('exec') / SPEND.allocated;
  return {
    effects: e,
    paid,
    exec: paid / SPEND.allocated,
    execRange: [SPEND.yearEnd[0] + shift, SPEND.yearEnd[2] + shift] as [number, number],
    fc: fcPts(NATIONAL.paidShare, SPEND.yearEnd[1] + shift),
    cash,
    onTime: BASE_OUT.onTime + total('onTime'),
    protect: total('protect'),
  };
}
export type Outcome = ReturnType<typeof simulate>;
export const BASE_RESULT = simulate(BASE);
