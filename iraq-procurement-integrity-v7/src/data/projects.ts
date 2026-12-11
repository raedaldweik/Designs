import { L } from '../lib/i18n';
import type { Severity } from '../lib/format';
import { GOV_PROJECTS, PROJECTS, type Project, type ProjectKind, type ProjectStatus } from './spend';
import { tenderById } from './tenders';

/**
 * Synthetic. What the Projects page adds to the shared figures in spend.ts: the dates of the six monthly scenes,
 * paid and certified shares at each of them, the length of each contract, and the links to a project's tender
 * and contractor. The last value of every series is the project's figure in spend.ts.
 */

/**
 * The six scenes, all weekdays: 8 Jul, 12 Aug, 9 Sep, 7 Oct, 10 Nov and 7 Dec 2026. They are the months spend.ts
 * labels Jul to Dec, and they align by index with each project's `scenes`. In Wasit, certificate 6 of 1 Dec falls
 * between the last two: the scene of 7 Dec is the first after it.
 */
export const SCENE_DATES = [
  { day: 8, month: 7, short: L('8 Jul', '8 تموز'), long: L('8 Jul 2026', '8 تموز 2026') },
  { day: 12, month: 8, short: L('12 Aug', '12 آب'), long: L('12 Aug 2026', '12 آب 2026') },
  { day: 9, month: 9, short: L('9 Sep', '9 أيلول'), long: L('9 Sep 2026', '9 أيلول 2026') },
  { day: 7, month: 10, short: L('7 Oct', '7 ت1'), long: L('7 Oct 2026', '7 تشرين الأول 2026') },
  { day: 10, month: 11, short: L('10 Nov', '10 ت2'), long: L('10 Nov 2026', '10 تشرين الثاني 2026') },
  { day: 7, month: 12, short: L('7 Dec', '7 ك1'), long: L('7 Dec 2026', '7 كانون الأول 2026') },
];

/**
 * Where a dated event sits between the scenes, as a fractional scene index: 1 Dec is 21 of the 27 days from the
 * scene of 10 Nov to the scene of 7 Dec, so 4.78.
 */
export const sceneAt = (month: number, day: number) => {
  const t = (m: number, d: number) => Date.UTC(2026, m - 1, d);
  const at = t(month, day);
  for (let i = 0; i < SCENE_DATES.length - 1; i++) {
    const a = t(SCENE_DATES[i].month, SCENE_DATES[i].day);
    const b = t(SCENE_DATES[i + 1].month, SCENE_DATES[i + 1].day);
    if (at >= a && at <= b) return i + (at - a) / (b - a);
  }
  return at < t(SCENE_DATES[0].month, SCENE_DATES[0].day) ? 0 : SCENE_DATES.length - 1;
};
/** Wasit's certificate 6 on the scene timeline: dated 1 Dec 2026, between the scenes of 10 Nov and 7 Dec */
export const CERT6 = { at: sceneAt(12, 1), short: L('1 Dec', '1 ك1') };

/**
 * What imagery of each kind of works cannot show, said under the scene. Wasit has its own words in story.ts.
 * A gap between payments and what is seen is a question for a site visit, never a finding.
 */
export const CAVEAT: Record<ProjectKind, string> = {
  pivots: L(
    'A pivot that is installed but not running shows no irrigated circle, and buried pipework cannot be seen from above. Verify on site.',
    'المنظومة المحورية المنصوبة غير العاملة لا تُظهر دائرة ري، والأنابيب المدفونة لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
  water: L(
    'Pipework between the units is buried, and the pumps and filters inside them cannot be seen from above. Verify on site.',
    'الأنابيب الواصلة بين الوحدات مدفونة، والمضخات والمرشحات داخلها لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
  pumping: L(
    'Pumps, valves and pipework inside the pump house cannot be seen from above; only the structure can. Verify on site.',
    'المضخات والصمامات والأنابيب داخل مبنى المضخات لا تُرى من الجو، وإنما يُرى المبنى وحده. ويُتحقق من ذلك في الموقع.',
  ),
  substation: L(
    'Buried cables and the equipment inside the control rooms cannot be seen from above. Verify on site.',
    'الكابلات المدفونة والمعدات داخل غرف السيطرة لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
  silo: L(
    'Conveyors, machinery and repairs inside the bins cannot be seen from above; only the roofs can. Verify on site.',
    'النواقل والمكائن والإصلاحات داخل الخلايا لا تُرى من الجو، وإنما تُرى السقوف وحدها. ويُتحقق من ذلك في الموقع.',
  ),
  school: L(
    'Works inside the building, such as services and finishes, cannot be seen from above. Verify on site.',
    'الأعمال داخل المبنى، كالخدمات والإنهاءات، لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
  hospital: L(
    'Works inside the buildings, such as services, medical gases and finishes, cannot be seen from above. Verify on site.',
    'الأعمال داخل المباني، كالخدمات والغازات الطبية والإنهاءات، لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
  housing: L(
    'Works inside the blocks, such as services and finishes, cannot be seen from above. Verify on site.',
    'الأعمال داخل العمارات، كالخدمات والإنهاءات، لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
  road: L(
    'Drainage and the layers under the surface cannot be seen from above once they are covered. Verify on site.',
    'أعمال التصريف وطبقات الطريق تحت السطح لا تُرى من الجو بعد تغطيتها. ويُتحقق من ذلك في الموقع.',
  ),
  bridge: L(
    'Piles and foundations under the water cannot be seen from above. Verify on site.',
    'الركائز والأسس تحت الماء لا تُرى من الجو. ويُتحقق من ذلك في الموقع.',
  ),
};

/** status shown with the severity colours: stalled is the most serious, on track the least */
export const STATUS_SEV: Record<ProjectStatus, Severity> = { stalled: 'critical', paidAhead: 'high', delayed: 'medium', onTrack: 'low' };
export const STATUS_ORDER: ProjectStatus[] = ['stalled', 'paidAhead', 'delayed', 'onTrack'];

type Extra = {
  /** share of value paid at each scene date, 8 Jul to 7 Dec; the last is the project's figure in spend.ts */
  paid: number[];
  certified: number[];
  /** contract period in months */
  months: number;
  /** units certified as complete in the latest certificate, where it differs from the share certified */
  certifiedUnits?: number;
  /** the contractor in the supplier register, where the sample has it */
  supplier?: string;
};

const EXTRA: Record<string, Extra> = {
  // Wasit: certified 58% on 10 Nov (certificates 1 to 5, foundation.ts CERT_BEFORE), 68% on 7 Dec after certificate 6
  // of 1 Dec (IQD 900 m due, request PR-0418-06 not yet released). Paid 70% on 7 Dec includes the advance not yet recovered.
  'PRJ-WA-0418': { paid: [0.32, 0.41, 0.5, 0.58, 0.64, 0.7], certified: [0.3, 0.37, 0.44, 0.51, 0.58, 0.68], months: 18, certifiedUnits: 33 },
  'PRJ-NI-0731': { paid: [0.42, 0.46, 0.5, 0.54, 0.57, 0.6], certified: [0.39, 0.43, 0.47, 0.51, 0.54, 0.57], months: 30 },
  'PRJ-BA-2207': { paid: [0.3, 0.36, 0.45, 0.45, 0.45, 0.45], certified: [0.25, 0.32, 0.4, 0.4, 0.4, 0.4], months: 18 },
  'PRJ-NI-0612': { paid: [0.37, 0.4, 0.43, 0.46, 0.49, 0.52], certified: [0.39, 0.42, 0.46, 0.49, 0.52, 0.55], months: 36 },
  'PRJ-MA-1127': { paid: [0.26, 0.29, 0.32, 0.35, 0.37, 0.4], certified: [0.36, 0.41, 0.46, 0.5, 0.54, 0.58], months: 24 },
  'PRJ-BG-0950': { paid: [0.17, 0.21, 0.26, 0.3, 0.34, 0.38], certified: [0.18, 0.23, 0.28, 0.32, 0.37, 0.41], months: 36 },
  'PRJ-QA-1304': { paid: [0.34, 0.41, 0.47, 0.53, 0.58, 0.62], certified: [0.32, 0.39, 0.45, 0.51, 0.56, 0.6], months: 18, supplier: 'san' },
  'PRJ-DQ-0217': { paid: [0.2, 0.25, 0.3, 0.33, 0.33, 0.33], certified: [0.18, 0.23, 0.28, 0.3, 0.3, 0.3], months: 24, supplier: 'sumer' },
  'PRJ-DI-0389': { paid: [0.31, 0.36, 0.42, 0.47, 0.52, 0.57], certified: [0.33, 0.39, 0.45, 0.5, 0.55, 0.6], months: 24 },
  'PRJ-MU-0520': { paid: [0.1, 0.14, 0.18, 0.21, 0.24, 0.27], certified: [0.1, 0.14, 0.18, 0.22, 0.26, 0.29], months: 36, supplier: 'tall' },
};

/** a quantity counted in a whole number of units, or in kilometres to one decimal */
const decimal = (p: Project) => p.kind === 'road';
const round = (p: Project, v: number) => (decimal(p) ? Math.round(v * 10) / 10 : Math.round(v));

export type Track = {
  paid: number[];
  certified: number[];
  built: number[];
  /** share of the contract period passed at each scene date */
  elapsed: number[];
  /** units seen in each scene */
  seen: number[];
  /** units certified by each scene date */
  certUnits: number[];
  months: number;
};

/** Everything the page plots for one project, scene by scene. */
export function trackOf(p: Project): Track {
  const x = EXTRA[p.id];
  const built = p.scenes.map((s) => s.built);
  const step = 1 / x.months;
  const certFinal = x.certifiedUnits ?? round(p, (p.measure.seen * p.certified) / Math.max(p.built, 0.01));
  return {
    paid: x.paid,
    certified: x.certified,
    built,
    elapsed: built.map((_, i) => Math.max(0, p.elapsed - (built.length - 1 - i) * step)),
    seen: built.map((b) => round(p, (p.measure.seen * b) / Math.max(p.built, 0.01))),
    certUnits: x.certified.map((c) => round(p, (certFinal * c) / x.certified[x.certified.length - 1])),
    months: x.months,
  };
}

/** IQD bn paid beyond what imagery shows built; negative where works run ahead of payments */
export const paidBeyond = (p: Project) => (p.paid - p.built) * p.value;

/** the sample tender the project was let under, where it is in the sample */
export const tenderOf = (p: Project) => (p.contractId && tenderById(p.contractId) ? p.contractId : null);
export const supplierOf = (p: Project) => EXTRA[p.id]?.supplier ?? null;

/** the featured projects numbered as on the map */
export const numberOf = (id: string) => PROJECTS.findIndex((p) => p.id === id) + 1;

/**
 * The map's shading: the share of each governorate's projects that are delayed or stalled, from GOV_PROJECTS, in
 * four classes. The class edges are chosen so each class holds governorates.
 */
export const LATE_EDGES = [0.33, 0.37, 0.41];
export const lateShare = (gov: string) => {
  const g = GOV_PROJECTS[gov];
  return g ? (g.delayed + g.stalled) / g.projects : 0;
};
export const lateClass = (share: number) => LATE_EDGES.filter((e) => share >= e).length;
/** 0–1 per governorate for the map: the middle of each class */
export const LATE_VALUES: Record<string, number> = Object.fromEntries(Object.keys(GOV_PROJECTS).map((id) => [id, (lateClass(lateShare(id)) + 0.5) / 4]));
