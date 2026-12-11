/**
 * Synthetic. The one storyline V7 follows across every page: the sprinkler irrigation contract in Wasit.
 * Every page that tells part of it reads these figures, so the certificate, the imagery, the payments, the
 * answer in Ask and the agent review all say the same thing.
 *
 * The figures that are shares of the contract are by VALUE. The certificate also bills pipework, pumps and
 * concrete bases, so "33 of 40 units" (82%) and "68% certified" are both true: 68% is the value of all the
 * certified works. Likewise 13 units seen running and 31% seen built: 31% is the value of what the imagery
 * can confirm. Say "by value" wherever a share sits next to a unit count.
 *
 * What the imagery shows is a question, not a finding. A pivot that is installed but not yet running shows no
 * irrigated circle, and buried pipework cannot be seen from above. The gap is for a person to verify on site.
 */
import { L } from '../lib/i18n';
import { projectById } from './spend';
import { CERT_DUE, CERT_TOTAL } from './foundation';

const p = projectById('PRJ-WA-0418')!;

export const WASIT = {
  project: p.id, // PRJ-WA-0418
  contract: p.contractId, // MOA-2026-C-0418
  title: p.title,
  contractor: p.contractor, // Wadi Al-Saqi Irrigation
  ministry: p.ministry, // moa
  gov: p.gov, // IQ.WA
  value: p.value, // IQD bn, 9.4
  months: 18,
  elapsed: p.elapsed, // 0.83

  /** by value */
  paid: p.paid, // 0.70 · IQD 6.58 bn, includes the part of the advance not yet recovered
  certified: p.certified, // 0.68 · IQD 6.38 bn, certificates 1 to 6
  seenBuilt: p.built, // 0.31 · IQD 2.91 bn
  /** paid less seen built, IQD bn: 3.67, shown as IQD 3.7 bn. A gap to verify, not a loss. */
  gap: Math.round((p.paid - p.built) * p.value * 100) / 100,

  /** units */
  unitsInContract: 40,
  unitsCertified: 33,
  unitsSeen: 13,

  certificate: {
    no: 6,
    date: L('1 Dec 2026', '1 كانون الأول 2026'), // a Tuesday
    period: L('November 2026', 'تشرين الثاني 2026'),
    totalToDate: CERT_TOTAL, // IQD 6,380,060,000
    due: CERT_DUE, // IQD 900,000,000
    /** the handwritten receipt date the reading could not settle: 2 Dec (61%) or 7 Dec (33%) */
    received: L('2 Dec 2026, to be confirmed by a person', '2 كانون الأول 2026، بانتظار تأكيد موظف'),
  },
  /** the payment request raised on certificate 6 */
  request: { id: 'PR-0418-06', amount: CERT_DUE, status: L('Waiting for release', 'بانتظار الإطلاق') },
  /** the scenes: the newest is after the certificate */
  sceneLatest: L('7 Dec 2026', '7 كانون الأول 2026'), // a Monday
  scenePrevious: L('10 Nov 2026', '10 تشرين الثاني 2026'),
  sceneFirst: L('8 Jul 2026', '8 تموز 2026'),
  resolution: L('10 m', '10 م'),

  /** what the review suggests; a person decides */
  next: [
    L('Visit the site before request PR-0418-06 is released', 'زيارة الموقع قبل إطلاق المعاملة PR-0418-06'),
    L('Order a 50 cm scene to count units installed but not yet running', 'طلب صورة بدقة 50 سم لعدّ المنظومات المنصوبة غير العاملة'),
    L('Ask the resident engineer for the commissioning record of the 33 units', 'طلب سجل تشغيل المنظومات الـ33 من المهندس المقيم'),
  ],
  caveat: L(
    'A pivot that is installed but not yet running shows no irrigated circle, and buried pipework cannot be seen from above. The gap is a question for a site visit, not a finding.',
    'المنظومة المنصوبة غير العاملة لا تُظهر دائرة ري، والأنابيب المدفونة لا تُرى من الجو. لذا فالفجوة سؤال تجيب عنه زيارة الموقع، وليست استنتاجاً.',
  ),
};

/**
 * The question asked in Ask and handed to the agents: projects more than 60% paid and less than 40% seen built.
 * Nationally: 41 projects in 11 governorates, IQD 468 bn paid beyond what imagery can confirm. These 41 are a
 * subset of the 214 paid ahead of progress seen (spend.ts PROJECT_TOTALS: IQD 1.31 tn).
 * Two of the 10 featured projects qualify: Wasit irrigation (70% paid, 31% seen built: 39 points, IQD 3.7 bn)
 * and PRJ-QA-1304 (62% paid, 30% seen: 32 points, IQD 6.0 bn). Rank by the gap in points, so Wasit leads;
 * show the IQD gap as its own column.
 */
export const EXPOSURE = {
  paidOver: 0.6,
  builtUnder: 0.4,
  projects: 41,
  governorates: 11,
  gap: 468, // IQD bn
  /** by governorate; adds up to 41 projects and IQD 468 bn */
  byGov: [
    { gov: 'IQ.WA', n: 6, gap: 71 },
    { gov: 'IQ.BA', n: 6, gap: 64 },
    { gov: 'IQ.NI', n: 5, gap: 62 },
    { gov: 'IQ.QA', n: 4, gap: 49 },
    { gov: 'IQ.BG', n: 4, gap: 47 },
    { gov: 'IQ.DQ', n: 4, gap: 43 },
    { gov: 'IQ.MA', n: 3, gap: 36 },
    { gov: 'IQ.DI', n: 3, gap: 33 },
    { gov: 'IQ.BB', n: 2, gap: 26 },
    { gov: 'IQ.MU', n: 2, gap: 21 },
    { gov: 'IQ.SD', n: 2, gap: 16 },
  ],
};
