import { L } from '../lib/i18n';
import type { Place } from './tour';
import { HERO_ID } from './tenders';

/**
 * The morning briefing. Four agents check what came in overnight and draft one line each worth reading,
 * each with its sources and a way in. A person reads it, takes out what should not go, and approves it;
 * nothing is sent before that. Synthetic.
 */
export type AgentId = 'spending' | 'imagery' | 'tenders' | 'registry';

export const AGENTS: { id: AgentId; name: string; did: string; ran: string }[] = [
  { id: 'spending', name: L('Spending agent', 'وكيل الإنفاق'), did: L('Checked 96,400 budget lines and 1,840 new payments', 'فحص 96,400 سطر موازنة و1,840 دفعة جديدة'), ran: '05:10–05:42' },
  { id: 'imagery', name: L('Imagery agent', 'وكيل الصور'), did: L('Read 412 new scenes over 388 project sites', 'قرأ 412 صورة جديدة لـ 388 موقع مشروع'), ran: '05:00–06:21' },
  { id: 'tenders', name: L('Tender agent', 'وكيل المناقصات'), did: L('Checked 37 new awards against 2.1 million price lines', 'فحص 37 إحالة جديدة مقابل 2.1 مليون فقرة سعرية'), ran: '05:15–06:02' },
  { id: 'registry', name: L('Registry agent', 'وكيل السجلات'), did: L('Matched 1,120 new company registrations', 'طابق 1,120 تسجيلاً جديداً للشركات'), ran: '05:05–06:30' },
];

/** head and short are the item as one row of the Overview: a headline and one line under it; text is the item in full */
export type BriefItem = { id: string; agent: AgentId; head: string; short: string; text: string; sources: string[]; to: Place; open: string };

/** the source names are SOURCES ids in spend.ts */
export const BRIEF_ITEMS: BriefItem[] = [
  {
    id: 'wasit',
    head: L('Payment review ready for approval', 'مراجعة دفعة جاهزة للموافقة'),
    short: L('Wasit: 70% paid, 31% seen built, by value.', 'ري واسط: صُرف 70%، والمنجز المرئي 31% بالقيمة.'),
    agent: 'imagery',
    text: L(
      'Sprinkler irrigation in Wasit: the certificate of 1 December lists 33 pivot units, imagery of 7 December shows 13 running. By value, 70% is paid and 31% seen built. Agents reviewed request PR-0418-06 and suggest a site visit before it is released.',
      'الري بالرش في واسط: تذكر شهادة الإنجاز المؤرخة 1 كانون الأول 33 منظومة محورية، وتُظهر صورة 7 كانون الأول 13 منظومة عاملة. وبالقيمة، صُرف 70% ويظهر منجزاً 31%. راجع الوكلاء المعاملة PR-0418-06 ويقترحون زيارة الموقع قبل إطلاقها.',
    ),
    sources: ['imagery', 'payments', 'docs'],
    to: { tab: 'agents', q: { run: 'wasit' } },
    open: L('Agent review', 'مراجعة الوكلاء'),
  },
  {
    id: 'forecast',
    head: L('Year-end forecast revised to 68%', 'تعديل تقدير نهاية السنة إلى 68%'),
    short: L('From 70% last week; two ministries slowed.', 'بعد 70% الأسبوع الماضي، مع تباطؤ وزارتين.'),
    agent: 'spending',
    text: L(
      'Year-end forecast revised to 68% of the budget, from 70% last week. Education and Construction and Housing slowed in November.',
      'تعديل تقدير نهاية السنة إلى 68% من الموازنة بعد 70% الأسبوع الماضي، إذ تباطأ الصرف في وزارتي التربية والإعمار والإسكان خلال تشرين الثاني.',
    ),
    sources: ['budget', 'payments'],
    to: { tab: 'spending' },
    open: L('Forecast', 'التقدير'),
  },
  {
    id: 'stalled',
    head: L('3 projects stopped this week', 'توقف 3 مشاريع هذا الأسبوع'),
    short: L('Al-Gharraf, Dhi Qar: no change since 3 Sep.', 'الغرّاف، ذي قار: لا تغيّر منذ 3 أيلول.'),
    agent: 'imagery',
    text: L(
      '3 projects stopped this week. The Al-Gharraf pumping station in Dhi Qar has shown no change on site since 3 September.',
      'توقفت 3 مشاريع هذا الأسبوع، منها محطة ضخ الغرّاف في ذي قار التي لم يظهر في موقعها أي تغيّر منذ 3 أيلول.',
    ),
    sources: ['imagery', 'plan'],
    to: { tab: 'projects', id: 'PRJ-DQ-0217' },
    open: L('Project', 'المشروع'),
  },
  {
    id: 'prices',
    head: L('Basra North price 31% above similar', 'سعر شمال البصرة أعلى بـ31% من المماثل'),
    short: L('Against 12 comparable substations.', 'مقارنةً بـ12 محطة مماثلة.'),
    agent: 'tenders',
    text: L(
      'Basra North substations: the recommended price is 31% above 12 comparable substations. For review before signature on 14 Dec.',
      'محطات شمال البصرة الثانوية: السعر الموصى به أعلى بنسبة 31% من 12 محطة مماثلة، للمراجعة قبل التوقيع في 14 كانون الأول.',
    ),
    sources: ['tenders', 'prices'],
    to: { tab: 'tender', id: HERO_ID, sub: 'bids' },
    open: L('Prices', 'الأسعار'),
  },
  {
    id: 'matching',
    head: L('14 company matches need a person', '14 مطابقة شركات بحاجة إلى موظف'),
    short: L('Of 1,120 new registrations matched overnight.', 'من 1,120 تسجيلاً جديداً طوبقت خلال الليل.'),
    agent: 'registry',
    text: L('1,120 new company registrations matched to existing companies. 14 need a person to confirm.', 'طوبق 1,120 تسجيلاً جديداً مع شركات قائمة، و14 منها بحاجة إلى تأكيد موظف.'),
    sources: ['registry'],
    to: { tab: 'data', id: 'matching' },
    open: L('Matches', 'المطابقات'),
  },
];
