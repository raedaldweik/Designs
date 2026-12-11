import { L } from '../lib/i18n';
import { BUDGET, FORECAST_2027, MONTHLY, PROJECT_TOTALS, SPEND, type MinistryBudget } from './spend';

/**
 * Synthetic. What the Spending page derives from the shared figures in spend.ts: each ministry's spending through
 * the year, the forecast to 31 December with its range, last year's record, the cash 2027 needs, and the what-if
 * model that bends the forecast. Per-ministry figures add up to the national ones in spend.ts. Money in IQD billions.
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
export const rushAt = (day: number) => Math.pow(Math.max(0, Math.min(1, (day - TODAY) / (YEAR_END - TODAY))), RUSH);
/** every day from today to 31 December, so the forecast is drawn as a smooth curve */
export const FAN_DAYS = Array.from({ length: YEAR_END - TODAY + 1 }, (_, i) => TODAY + i);
/** the path from the share paid today to a share at 31 December */
export const fanPath = (paid: number, yearEnd: number, days: number[] = FAN_DAYS): Pt[] => days.map((d): Pt => [d, paid + (yearEnd - paid) * rushAt(d)]);

/**
 * Each ministry's year has its own shape: some pay early, some late. The tilt bends the national shape and is
 * weighted to zero across ministries, so the ministries' curves add up to the national curve at every month.
 */
const TILT: Record<string, number> = { moe: 0.15, moh: -0.2, mot: -0.25, moch: 0.1, motr: 0.3, moo: 0.25, mowr: -0.1, moc: 0.05, moed: -0.3, moim: -0.15, moa: 0.2, mohe: -0.2 };
const W = BUDGET.reduce((a, b) => a + b.paid, 0);
const TILT_MEAN = BUDGET.reduce((a, b) => a + b.paid * TILT[b.id], 0) / W;
const SHAPE = MONTHLY.paid.map((v) => v / MONTHLY.paid[11]);

/** 2025: the share paid at each month end */
const LAST_YEAR = [0.02, 0.04, 0.08, 0.13, 0.18, 0.24, 0.3, 0.36, 0.42, 0.47, 0.53, 0.668];
/**
 * Illustrative: how far last year's forecast, made on 9 December 2025, landed from the outcome. Shown for the demo,
 * marked as illustrative wherever it appears.
 */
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
  /** 2025, the same months, and through December by day */
  last: Pt[];
  /** behind the plan today: points, and IQD bn */
  gapPts: number;
  gapIqd: number;
  /** cash needed January to June 2027, IQD bn */
  cash: { scheduled: number[]; likely: number[]; low: number[]; high: number[] };
};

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

/** Illustrative: what the forecast is built from, and how much each moves it */
export const DRIVERS = [
  { id: 'pattern', weight: 0.38, label: L('Payment patterns of the last 6 years', 'أنماط الصرف في السنوات الست الماضية') },
  { id: 'schedule', weight: 0.29, label: L('Contract payment schedules', 'جداول الدفع في العقود') },
  { id: 'imagery', weight: 0.19, label: L('Project delays measured from imagery', 'تأخر المشاريع مقيساً من الصور') },
  { id: 'certs', weight: 0.14, label: L('Certificates waiting for payment', 'شهادات إنجاز تنتظر الصرف') },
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
  /** December payments to the 214 projects held until imagery or a site visit confirms the works */
  holdDec: 290,
  /** January–June 2027 payments to them that are not expected to be verified by June */
  holdH1: 380,
  /** per stalled project re-tendered or closed: payments to the old contractor stopped, less the new advance */
  stalledCash: 0.3,
  /** per stalled project: advances and retentions recovered */
  stalledProtect: 0.35,
  /** of allocation moved, the share the receiving ministries pay by 31 December against certificates already waiting */
  moveAbsorb: 0.4,
  /** of that, the share that would otherwise be paid January to June 2027 */
  moveCash: 0.7,
};

/** how each lever's change to 2027 cash falls across January to June */
const SPREAD = {
  certs: [0.45, 0.3, 0.15, 0.1, 0, 0],
  hold: [1, 1, 1, 1, 1, 1].map((x) => x / 6),
  stalled: [1, 1, 1, 1, 1, 1].map((x) => x / 6),
  move: [0.4, 0.3, 0.2, 0.1, 0, 0],
};

/**
 * The levers. certs: share of the waiting certificates released, 0–100. hold: payments running ahead of works held
 * until verified. stalled: share of the stalled projects re-tendered or closed, 0–100. move: share of the slowest
 * ministries' allocation moved to the fastest, 0–20.
 */
export type Scenario = { certs: number; hold: boolean; stalled: number; move: number };
export const BASE: Scenario = { certs: 0, hold: false, stalled: 0, move: 0 };
export type Lever = keyof Scenario;
export const sameScenario = (a: Scenario, b: Scenario) => a.certs === b.certs && a.hold === b.hold && a.stalled === b.stalled && a.move === b.move;

/** the certificates waiting are spread across ministries by what each has under contract and not yet paid */
const UNPAID = BUDGET.reduce((a, b) => a + b.committed - b.paid, 0);

/** what each lever works on in a scope: all ministries, or one ministry's part */
export function leverBase(s: Scope) {
  const n = s.id === null;
  const k = n ? 1 : (s.committed - s.paid) / UNPAID;
  const h = n ? 1 : s.paidAhead / PROJECT_TOTALS.paidAhead;
  return {
    certs: CERTS_WAITING * k,
    holdDec: COEF.holdDec * h,
    holdH1: COEF.holdH1 * h,
    stalled: s.stalled,
    /** moving allocation is between ministries, so it works on all of them together */
    move: n ? SLOW_ALLOCATED : 0,
  };
}

/** each lever's effect: IQD bn paid by 31 December, IQD bn of cash January to June 2027, IQD bn protected */
export type Effect = { exec: number; cash: number; protect: number };

export function effects(s: Scope, x: Scenario): Record<Lever, Effect> {
  const b = leverBase(s);
  const certs = (b.certs * x.certs) / 100;
  const stalled = Math.round((b.stalled * x.stalled) / 100);
  const moved = (b.move * x.move) / 100;
  return {
    certs: { exec: certs, cash: -certs * COEF.certsCash, protect: 0 },
    hold: x.hold ? { exec: -b.holdDec, cash: -b.holdH1, protect: b.holdDec + b.holdH1 } : { exec: 0, cash: 0, protect: 0 },
    stalled: { exec: 0, cash: -stalled * COEF.stalledCash, protect: stalled * COEF.stalledProtect },
    move: { exec: moved * COEF.moveAbsorb, cash: -moved * COEF.moveAbsorb * COEF.moveCash, protect: 0 },
  };
}

/** The forecast for a scope under a scenario: the year end with its range, and the cash 2027 needs. */
export function project(s: Scope, x: Scenario) {
  const e = effects(s, x);
  const levers = Object.keys(e) as Lever[];
  const total = (k: keyof Effect) => sumOf(levers.map((l) => e[l][k]));
  const exec = total('exec');
  const shift = exec / s.allocated;
  const cap = (v: number) => Math.min(1, Math.max(s.paidShare, v));
  const delta = s.cash.likely.map((_, i) => sumOf(levers.map((l) => e[l].cash * SPREAD[l][i])));
  const cash = s.cash.likely.map((v, i) => Math.max(0, Math.round(v + delta[i])));
  return {
    effects: e,
    /** IQD bn paid by 31 December, likely */
    paid: s.yearEnd[1] * s.allocated + exec,
    /** share of the allocation paid by 31 December: low, likely, high */
    yearEnd: [cap(s.yearEnd[0] + shift), cap(s.yearEnd[1] + shift), cap(s.yearEnd[2] + shift)] as [number, number, number],
    cash,
    cashLow: s.cash.low.map((v, i) => Math.max(0, Math.round(v + delta[i]))),
    cashHigh: s.cash.high.map((v, i) => Math.max(0, Math.round(v + delta[i]))),
    cashTotal: sumOf(cash),
    protect: total('protect'),
  };
}
export type Outcome = ReturnType<typeof project>;

/** the furthest the levers can move a scope's year end, down and up, so a scale can be fixed before they move */
export function reach(s: Scope): [number, number] {
  const b = leverBase(s);
  const down = -b.holdDec / s.allocated;
  const up = (b.certs + b.move * (MOVE_MAX / 100) * COEF.moveAbsorb) / s.allocated;
  return [s.yearEnd[0] + down, Math.min(1, s.yearEnd[2] + up)];
}
