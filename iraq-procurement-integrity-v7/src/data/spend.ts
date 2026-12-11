import { L } from '../lib/i18n';
import { MINISTRIES } from './ministries';

/**
 * Synthetic. The shared figures of V6: the 2026 investment budget of the 12 ministries in the sample,
 * what has been committed and paid, the public projects it pays for and what imagery shows of them.
 * Every page reads its numbers from here, so a figure on one screen agrees with the same figure on another.
 * Money in IQD billions. The demonstration's clock is Wednesday 9 December 2026, 10:48 Baghdad.
 */

export type MinistryBudget = {
  id: string;
  allocated: number; // 2026 investment budget, IQD bn
  committed: number; // under signed contracts
  paid: number; // paid to date
  projects: number; // active investment projects
  delayed: number;
  stalled: number; // no visible change on site for 90 days or more
  paidAhead: number; // projects where payments run ahead of what imagery shows built
  /** share of the allocation forecast to be paid by 31 December: low, likely, high */
  yearEnd: [number, number, number];
};

// [id, allocated, committed share, paid share, projects, delayed, stalled, paid ahead, year-end likely]
const RAW: [string, number, number, number, number, number, number, number, number][] = [
  ['moe', 6200, 0.86, 0.64, 520, 141, 38, 22, 0.71],
  ['moh', 2400, 0.79, 0.52, 410, 118, 44, 19, 0.6],
  ['mot', 1650, 0.74, 0.47, 260, 77, 21, 14, 0.55],
  ['moch', 5300, 0.83, 0.58, 980, 276, 118, 61, 0.66],
  ['motr', 900, 0.9, 0.71, 140, 31, 9, 6, 0.79],
  ['moo', 5800, 0.92, 0.78, 330, 72, 14, 9, 0.85],
  ['mowr', 1900, 0.8, 0.55, 420, 133, 52, 27, 0.62],
  ['moc', 420, 0.84, 0.61, 90, 19, 4, 3, 0.69],
  ['moed', 2100, 0.71, 0.41, 610, 178, 71, 31, 0.49],
  ['moim', 380, 0.69, 0.38, 60, 17, 6, 2, 0.46],
  ['moa', 760, 0.77, 0.49, 190, 58, 13, 12, 0.57],
  ['mohe', 790, 0.73, 0.44, 170, 50, 10, 8, 0.52],
];

export const BUDGET: MinistryBudget[] = RAW.map(([id, allocated, c, p, projects, delayed, stalled, paidAhead, ye]) => ({
  id,
  allocated,
  committed: Math.round(allocated * c),
  paid: Math.round(allocated * p),
  projects,
  delayed,
  stalled,
  paidAhead,
  yearEnd: [Math.round((ye - 0.035) * 1000) / 1000, ye, Math.round((ye + 0.03) * 1000) / 1000],
}));
export const budgetOf = (id: string) => BUDGET.find((b) => b.id === id)!;

const sum = (f: (b: MinistryBudget) => number) => BUDGET.reduce((a, b) => a + f(b), 0);

/** The headline figures. */
export const SPEND = {
  year: 2026,
  allocated: sum((b) => b.allocated), // 28,600
  committed: sum((b) => b.committed),
  paid: sum((b) => b.paid),
  /** share of the allocation forecast to be paid by 31 December, weighted by allocation */
  yearEnd: [
    sum((b) => b.allocated * b.yearEnd[0]) / sum((b) => b.allocated),
    sum((b) => b.allocated * b.yearEnd[1]) / sum((b) => b.allocated),
    sum((b) => b.allocated * b.yearEnd[2]) / sum((b) => b.allocated),
  ] as [number, number, number],
  daysLeft: 22, // 9 Dec to 31 Dec
};

export const PROJECT_TOTALS = {
  active: sum((b) => b.projects), // 4,180
  delayed: sum((b) => b.delayed), // 1,170
  stalled: sum((b) => b.stalled), // 400
  onTrack: sum((b) => b.projects - b.delayed - b.stalled), // 2,610
  paidAhead: sum((b) => b.paidAhead), // 214
  /** paid beyond what imagery and certificates show built, across those 214 projects */
  paidAheadValue: 1310,
  /** projects whose works can be seen from above and were imaged this month */
  imaged: 3920,
  images: 47200, // scenes read in 2026
  /** projects due to finish in 2027, and how many are forecast to finish late */
  due2027: 1240,
  late2027: 470,
};

/** Value recovered or avoided in 2026: awards held or repriced, payments held until works were verified. */
export const SAVINGS = {
  total: 412,
  prices: 236, // repriced or re-tendered after a price check
  payments: 131, // payments held until imagery or a site visit confirmed the works
  duplicates: 45, // duplicate invoices stopped
};

/** National spending through 2026: cumulative share of the allocation paid at each month end; December to date. */
export const MONTHLY = {
  months: [L('Jan', 'ك2'), L('Feb', 'شباط'), L('Mar', 'آذار'), L('Apr', 'نيسان'), L('May', 'أيار'), L('Jun', 'حزيران'), L('Jul', 'تموز'), L('Aug', 'آب'), L('Sep', 'أيلول'), L('Oct', 'ت1'), L('Nov', 'ت2'), L('Dec', 'ك1')],
  paid: [0.02, 0.05, 0.09, 0.14, 0.2, 0.27, 0.34, 0.41, 0.47, 0.52, 0.57, 0.603],
  /** the spending plan agreed with the Ministry of Finance */
  plan: [0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.67, 0.76, 0.86, 1],
};

/** Payments due in the first half of 2027 under signed contracts, adjusted for the delays the model expects. IQD bn. */
export const FORECAST_2027 = {
  months: [L('Jan', 'ك2'), L('Feb', 'شباط'), L('Mar', 'آذار'), L('Apr', 'نيسان'), L('May', 'أيار'), L('Jun', 'حزيران')],
  /** as scheduled in the contracts */
  scheduled: [1980, 2140, 2460, 2390, 2520, 2880],
  /** what the model expects to fall due, with its range */
  likely: [1420, 1610, 1980, 2050, 2240, 2610],
  low: [1290, 1450, 1760, 1800, 1930, 2210],
  high: [1560, 1790, 2210, 2320, 2560, 3010],
};

export type ProjectStatus = 'onTrack' | 'delayed' | 'stalled' | 'paidAhead';
export const STATUS_LABEL: Record<ProjectStatus, string> = {
  onTrack: L('On track', 'ضمن الجدول'),
  delayed: L('Delayed', 'متأخر'),
  stalled: L('Stalled', 'متلكئ'),
  paidAhead: L('Paid ahead of progress seen', 'صرف يسبق الإنجاز المرصود'),
};

export type ProjectKind = 'pivots' | 'road' | 'water' | 'school' | 'hospital' | 'housing' | 'silo' | 'pumping' | 'substation' | 'bridge';

export type Project = {
  id: string;
  title: string;
  ministry: string;
  gov: string; // governorate id
  place: string;
  lon: number;
  lat: number;
  kind: ProjectKind;
  contractor: string;
  contractId?: string; // the V5 sample contract it continues, where there is one
  value: number; // current contract value, IQD bn
  elapsed: number; // share of the contract period passed
  paid: number; // share of value paid
  certified: number; // share certified by the resident engineer
  built: number; // share measured from imagery
  status: ProjectStatus;
  /** what the imagery shows, in a sentence */
  seen: string;
  /** the unit the imagery counts, the number seen and the number in the contract */
  measure: { unit: string; seen: number; of: number };
  /** monthly scenes, oldest first: label and the built share measured on it */
  scenes: { at: string; built: number }[];
  lastChange?: string; // stalled projects: the date of the last visible change
};

const S6 = [L('Jul', 'تموز'), L('Aug', 'آب'), L('Sep', 'أيلول'), L('Oct', 'ت1'), L('Nov', 'ت2'), L('Dec', 'ك1')];
const scenes = (built: number[]) => built.map((b, i) => ({ at: `${S6[i]} 2026`, built: b }));

/** The sample projects shown in full. The first is the one the tour opens. */
export const PROJECTS: Project[] = [
  {
    id: 'PRJ-WA-0418', title: L('Sprinkler irrigation systems, Wasit', 'منظومات الري بالرش، واسط'), ministry: 'moa', gov: 'IQ.WA', place: L('Kut', 'الكوت'), lon: 45.95, lat: 32.38,
    kind: 'pivots', contractor: L('Wadi Al-Saqi Irrigation', 'وادي الساقي للري'), contractId: 'MOA-2026-C-0418',
    value: 9.4, elapsed: 0.83, paid: 0.7, certified: 0.68, built: 0.31, status: 'paidAhead',
    seen: L('13 centre-pivot units seen running on 7 December; the certificate of 1 December lists 33 as installed', 'تظهر 13 منظومة ري محوري عاملة في صورة 7 كانون الأول، وتذكر شهادة الإنجاز المؤرخة 1 كانون الأول نصب 33'),
    measure: { unit: L('pivot units', 'منظومة محورية'), seen: 13, of: 40 },
    scenes: scenes([0.04, 0.09, 0.16, 0.22, 0.27, 0.31]),
  },
  {
    id: 'PRJ-NI-0731', title: L('Mosul to Duhok highway, Section 3', 'طريق الموصل – دهوك، المقطع الثالث'), ministry: 'moch', gov: 'IQ.NI', place: L('Mosul', 'الموصل'), lon: 43.05, lat: 36.55,
    kind: 'road', contractor: L('Qantara Al-Shamal Roads', 'قنطرة الشمال للطرق'), contractId: 'MOCH-2025-C-0731',
    value: 97.5, elapsed: 0.88, paid: 0.6, certified: 0.57, built: 0.49, status: 'delayed',
    seen: L('23.5 of 48 km surfaced; the bridge approach at km 31 has not moved since September', 'رُصف 23.5 كم من 48 كم، ولم يتقدّم مدخل الجسر عند الكيلومتر 31 منذ أيلول'),
    measure: { unit: L('km surfaced', 'كم مرصوف'), seen: 23.5, of: 48 },
    scenes: scenes([0.31, 0.36, 0.41, 0.45, 0.47, 0.49]),
  },
  {
    id: 'PRJ-BA-2207', title: L('School, 24 classrooms, Zubair', 'مدرسة 24 صفاً، الزبير'), ministry: 'moed', gov: 'IQ.BA', place: L('Zubair', 'الزبير'), lon: 47.7, lat: 30.39,
    kind: 'school', contractor: L('Dar Al-Faw General Contracting', 'دار الفاو للمقاولات العامة'),
    value: 3.8, elapsed: 0.71, paid: 0.45, certified: 0.4, built: 0.12, status: 'stalled',
    seen: L('Foundations and ground-floor columns only; no change on site since 18 August', 'أسس وأعمدة الطابق الأرضي فقط، ولا تغيّر في الموقع منذ 18 آب'),
    measure: { unit: L('floors framed', 'طوابق مُنشأة'), seen: 0, of: 2 },
    scenes: scenes([0.09, 0.11, 0.12, 0.12, 0.12, 0.12]),
    lastChange: L('18 Aug 2026', '18 آب 2026'),
  },
  {
    id: 'PRJ-NI-0612', title: L('Teaching hospital, 400 beds, Mosul', 'مستشفى تعليمي 400 سرير، الموصل'), ministry: 'moh', gov: 'IQ.NI', place: L('Mosul', 'الموصل'), lon: 43.16, lat: 36.36,
    kind: 'hospital', contractor: L('Nasim Al-Najaf Engineering', 'نسيم النجف للهندسة'),
    value: 212.0, elapsed: 0.55, paid: 0.52, certified: 0.55, built: 0.54, status: 'onTrack',
    seen: L('Main block roofed; outpatient wing at the third floor', 'سُقّفت الكتلة الرئيسة، وبلغ جناح العيادات الخارجية الطابق الثالث'),
    measure: { unit: L('blocks roofed', 'كتل مسقّفة'), seen: 3, of: 5 },
    scenes: scenes([0.38, 0.42, 0.45, 0.48, 0.51, 0.54]),
  },
  {
    id: 'PRJ-MA-1127', title: L('Compact water treatment units, Maysan', 'وحدات تصفية ماء مدمجة، ميسان'), ministry: 'mowr', gov: 'IQ.MA', place: L('Amarah', 'العمارة'), lon: 47.2, lat: 31.88,
    kind: 'water', contractor: L('Hor Al-Janoub Water Works', 'هور الجنوب لأعمال الماء'), contractId: 'MOWR-2026-C-1127',
    value: 84.0, elapsed: 0.75, paid: 0.4, certified: 0.58, built: 0.55, status: 'delayed',
    seen: L('22 of 40 units installed on their slabs; 6 slabs still empty', 'نُصبت 22 وحدة من 40 على قواعدها، وما زالت 6 قواعد فارغة'),
    measure: { unit: L('units installed', 'وحدة منصوبة'), seen: 22, of: 40 },
    scenes: scenes([0.33, 0.38, 0.43, 0.48, 0.52, 0.55]),
  },
  {
    id: 'PRJ-BG-0950', title: L('Housing complex, 1,200 homes, Baghdad', 'مجمّع سكني 1,200 وحدة، بغداد'), ministry: 'moch', gov: 'IQ.BG', place: L('Baghdad', 'بغداد'), lon: 44.52, lat: 33.25,
    kind: 'housing', contractor: L('Jisr Kirkuk Contracting', 'جسر كركوك للمقاولات'),
    value: 146.0, elapsed: 0.4, paid: 0.38, certified: 0.41, built: 0.43, status: 'onTrack',
    seen: L('26 of 60 blocks at roof level', 'بلغت 26 من 60 عمارة مستوى السقف'),
    measure: { unit: L('blocks at roof level', 'عمارة بمستوى السقف'), seen: 26, of: 60 },
    scenes: scenes([0.18, 0.23, 0.28, 0.33, 0.38, 0.43]),
  },
  {
    id: 'PRJ-QA-1304', title: L('Grain silo rehabilitation, Diwaniyah', 'تأهيل سايلو الحبوب، الديوانية'), ministry: 'motr', gov: 'IQ.QA', place: L('Diwaniyah', 'الديوانية'), lon: 44.95, lat: 32.0,
    kind: 'silo', contractor: L('Sanabil Babil Milling', 'سنابل بابل للمطاحن'),
    value: 18.6, elapsed: 0.64, paid: 0.62, certified: 0.6, built: 0.3, status: 'paidAhead',
    seen: L('Roof replaced on 4 of 12 bins; conveyor gallery not started', 'استُبدل سقف 4 من 12 خلية، ولم يبدأ العمل في ممر النواقل'),
    measure: { unit: L('bins re-roofed', 'خلية بسقف جديد'), seen: 4, of: 12 },
    scenes: scenes([0.12, 0.17, 0.21, 0.25, 0.28, 0.3]),
  },
  {
    id: 'PRJ-DQ-0217', title: L('Al-Gharraf pumping station, Dhi Qar', 'محطة ضخ الغرّاف، ذي قار'), ministry: 'mowr', gov: 'IQ.DQ', place: L('Al-Gharraf', 'الغرّاف'), lon: 46.15, lat: 31.25,
    kind: 'pumping', contractor: L('Sumer Canal Engineering', 'سومر لهندسة القنوات'),
    value: 22.4, elapsed: 0.68, paid: 0.33, certified: 0.3, built: 0.18, status: 'stalled',
    seen: L('Intake channel dug; pump house unroofed and unchanged since 3 September', 'حُفرت قناة السحب، وبقي مبنى المضخات بلا سقف ولم يتغيّر منذ 3 أيلول'),
    measure: { unit: L('pump bays built', 'حجرات مضخات منشأة'), seen: 2, of: 6 },
    scenes: scenes([0.11, 0.15, 0.18, 0.18, 0.18, 0.18]),
    lastChange: L('3 Sep 2026', '3 أيلول 2026'),
  },
  {
    id: 'PRJ-DI-0389', title: L('33 kV substations, Diyala', 'محطات ثانوية 33 ك.ف، ديالى'), ministry: 'moe', gov: 'IQ.DI', place: L('Baqubah', 'بعقوبة'), lon: 44.66, lat: 33.72,
    kind: 'substation', contractor: L('Hamrin Power Works', 'حمرين لأعمال الطاقة'),
    value: 31.2, elapsed: 0.6, paid: 0.57, certified: 0.6, built: 0.58, status: 'onTrack',
    seen: L('5 of 8 substation yards fenced with transformers on plinths', 'سُيّجت 5 من 8 ساحات محطات ونُصبت المحوّلات على قواعدها'),
    measure: { unit: L('yards energised or ready', 'ساحات جاهزة'), seen: 5, of: 8 },
    scenes: scenes([0.3, 0.37, 0.43, 0.48, 0.53, 0.58]),
  },
  {
    id: 'PRJ-MU-0520', title: L('Euphrates bridge, Samawah', 'جسر الفرات، السماوة'), ministry: 'moch', gov: 'IQ.MU', place: L('Samawah', 'السماوة'), lon: 45.3, lat: 31.32,
    kind: 'bridge', contractor: L('Tall Al-Lahm Contracting', 'تل اللحم للمقاولات'),
    value: 61.0, elapsed: 0.3, paid: 0.27, certified: 0.29, built: 0.29, status: 'onTrack',
    seen: L('7 of 12 piers above water; deck not started', 'ارتفعت 7 من 12 دعامة فوق الماء، ولم يبدأ صب البلاطة'),
    measure: { unit: L('piers above water', 'دعامة فوق الماء'), seen: 7, of: 12 },
    scenes: scenes([0.08, 0.13, 0.17, 0.21, 0.25, 0.29]),
  },
];
export const projectById = (id: string) => PROJECTS.find((p) => p.id === id);
export const TOUR_PROJECT = PROJECTS[0].id;


/**
 * The same project counts by governorate. Each column adds up to its total in PROJECT_TOTALS: 4,180 active,
 * 1,170 delayed, 400 stalled, 214 paid ahead of works.
 */
export type GovProjects = { projects: number; delayed: number; stalled: number; paidAhead: number };
// [governorate id, projects, delayed, stalled, paid ahead]
const GOV_RAW: [string, number, number, number, number][] = [
  ['IQ.BG', 620, 160, 44, 26],
  ['IQ.BA', 470, 138, 52, 24],
  ['IQ.NI', 430, 128, 48, 22],
  ['IQ.DQ', 300, 92, 38, 18],
  ['IQ.AN', 260, 70, 22, 12],
  ['IQ.TS', 190, 52, 16, 9],
  ['IQ.NA', 190, 48, 14, 8],
  ['IQ.KA', 150, 36, 9, 6],
  ['IQ.BB', 260, 74, 24, 13],
  ['IQ.SD', 210, 60, 21, 11],
  ['IQ.MA', 190, 58, 26, 14],
  ['IQ.DI', 200, 56, 19, 10],
  ['IQ.WA', 170, 50, 17, 12],
  ['IQ.QA', 160, 46, 15, 9],
  ['IQ.MU', 120, 38, 16, 8],
  ['IQ.AR', 90, 22, 7, 4],
  ['IQ.SU', 90, 22, 6, 4],
  ['IQ.DA', 80, 20, 6, 4],
];
export const GOV_PROJECTS: Record<string, GovProjects> = Object.fromEntries(GOV_RAW.map(([id, projects, delayed, stalled, paidAhead]) => [id, { projects, delayed, stalled, paidAhead }]));

export const ministryName = (id: string) => MINISTRIES.find((m) => m.id === id)?.short ?? id;

/** Where the data comes from: one line per source, with what it holds and how fresh it is. */
export type Source = { id: string; name: string; holds: string; records: string; refreshed: string; kind: 'system' | 'documents' | 'imagery' | 'registry' | 'bank' };
export const SOURCES: Source[] = [
  { id: 'budget', name: L('Federal budget and allocations', 'الموازنة الاتحادية والتخصيصات'), holds: L('Allocations, transfers and releases by ministry and project', 'التخصيصات والمناقلات والإطلاقات حسب الوزارة والمشروع'), records: '96,400', refreshed: L('Daily, 06:00', 'يومياً، 06:00'), kind: 'system' },
  { id: 'plan', name: L('Investment project register', 'سجل المشاريع الاستثمارية'), holds: L('Every project with its plan, budget line and completion date', 'كل مشروع بخطته وباب صرفه وموعد إنجازه'), records: '4,180', refreshed: L('Weekly', 'أسبوعياً'), kind: 'system' },
  { id: 'tenders', name: L('Tender announcements and awards', 'إعلانات المناقصات والإحالات'), holds: L('Notices, bid openings, evaluations and awards from 12 ministries', 'الإعلانات وفتح العطاءات والتحليل والإحالات من 12 وزارة'), records: '18,420', refreshed: L('Hourly', 'كل ساعة'), kind: 'system' },
  { id: 'docs', name: L('Tender and contract documents', 'وثائق المناقصات والعقود'), holds: L('Scanned and digital Arabic documents: specifications, contracts, certificates, invoices', 'وثائق عربية ممسوحة ورقمية: مواصفات وعقود وشهادات إنجاز وفواتير'), records: L('1.24 million pages', '1.24 مليون صفحة'), refreshed: L('As filed', 'عند الإيداع'), kind: 'documents' },
  { id: 'payments', name: L('Payment requests and releases', 'معاملات الصرف والإطلاقات'), holds: L('Every request, certificate and release against a contract', 'كل معاملة وشهادة إنجاز وإطلاق على عقد'), records: '61,300', refreshed: L('Daily, 06:00', 'يومياً، 06:00'), kind: 'system' },
  { id: 'registry', name: L('Company registry', 'سجل الشركات'), holds: L('Registrations, owners, directors and addresses', 'التسجيل والمالكون والمدراء المفوّضون والعناوين'), records: '88,400', refreshed: L('Weekly', 'أسبوعياً'), kind: 'registry' },
  { id: 'debar', name: L('Debarment and sanctions lists', 'قوائم الإقصاء والعقوبات'), holds: L('Firms barred from public contracts, national and international', 'الشركات الممنوعة من العقود العامة، وطنياً ودولياً'), records: '2,940', refreshed: L('Daily', 'يومياً'), kind: 'registry' },
  { id: 'bank', name: L('Payee bank accounts', 'حسابات المستفيدين المصرفية'), holds: L('Accounts named on payment requests and when they were opened', 'الحسابات المسمّاة في معاملات الصرف وتواريخ فتحها'), records: '22,700', refreshed: L('On each request', 'مع كل معاملة'), kind: 'bank' },
  { id: 'imagery', name: L('Satellite imagery', 'صور الأقمار الصناعية'), holds: L('Monthly scenes over every project site that can be seen from above', 'صور شهرية لكل موقع مشروع يمكن رصده من الجو'), records: L('47,200 scenes', '47,200 صورة'), refreshed: L('Every 5 days', 'كل 5 أيام'), kind: 'imagery' },
  { id: 'prices', name: L('Contract price lines', 'فقرات أسعار العقود'), holds: L('Unit prices from bills of quantities since 2023', 'أسعار الوحدات من جداول الكميات منذ 2023'), records: '2.1 M', refreshed: L('As filed', 'عند الإيداع'), kind: 'documents' },
];
