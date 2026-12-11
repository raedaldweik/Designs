import { L } from '../lib/i18n';
import { HERO_ID } from './tenders';

/** Scripted. The assistant in this build replays authored answers; nothing is generated. */
export type Cite = {
  label: string;
  to: { kind: 'tender'; id: string; tab?: string } | { kind: 'network' } | { kind: 'worklist'; scope: Record<string, string> } | { kind: 'case'; id: string } | { kind: 'contract'; id: string } | { kind: 'request'; id: string };
};
export type Turn = { q: string; /** asked and answered in the other language */ other?: boolean; a: { lead: string; points?: string[]; close?: string }; cites: Cite[] };
const file = (id: string, label: string = id, tab?: string): Cite => ({ label, to: { kind: 'tender', id, tab } });

export const TURNS: Record<string, Turn> = {
  pause: {
    q: L('Which awards should be paused this week?', 'ما الإحالات التي ينبغي التريّث فيها هذا الأسبوع؟'),
    a: {
      lead: L('23 high-risk awards are recommended but not yet signed, with a total value of IQD 612 bn. The three highest-priority awards:', 'هناك 23 إحالة عالية الخطورة موصى بها ولم تُوقَّع بعد، قيمتها الإجمالية 612 مليار د.ع. أعلاها أولوية ثلاث:'),
      points: [
        L('**Basra North substations**, IQD 186.4 bn, score 94. The specification admits one model and two rival bidders share a director. The objection period closes in three days.', '**محطات شمال البصرة**، 186.4 مليار د.ع، الدرجة 94. المواصفة لا تقبل إلا طرازاً واحداً، ومتنافسان يشتركان في مدير مفوّض. مدة الاعتراض تنتهي بعد ثلاثة أيام.'),
        L('**MRI and CT systems**, IQD 64.2 bn, score 88. Unit prices are 42% above comparable contracts and only one bid was received.', '**أجهزة الرنين والمفراس**، 64.2 مليار د.ع، الدرجة 88. أسعار الوحدات أعلى بنسبة 42% من العقود المماثلة، ولم يُستلم سوى عطاء واحد.'),
        L('**Pipeline corrosion inspection**, IQD 22.1 bn, score 71. The only bid was logged 3 h 40 min after the closing time.', '**خدمات فحص تآكل الأنابيب**، 22.1 مليار د.ع، الدرجة 71. العطاء الوحيد سُجّل بعد موعد الغلق بثلاث ساعات و40 دقيقة.'),
      ],
    },
    cites: [file(HERO_ID), file('MOH-2026-T-1162'), file('MOO-2026-T-0553')],
  },
  why: {
    q: L('Why is the Basra substation tender scored 94?', 'لماذا حصلت مناقصة محطات البصرة على الدرجة 94؟'),
    a: {
      lead: L('Six indicators were raised by four detection methods:', 'ستة مؤشرات صدرت عن أربع طرائق كشف:'),
      points: [
        L('**Document.** Clauses 4.2.3 and 4.2.4 require one model and one laboratory.', '**الوثيقة.** الفقرتان 4.2.3 و4.2.4 تشترطان طرازاً واحداً ومختبراً واحداً.'),
        L('**Network.** The winner and the second bidder share a director and an address.', '**الشبكة.** الفائز وصاحب العطاء الثاني يشتركان في المدير المفوّض والعنوان.'),
        L('**Pricing.** The losing bids track the winner across 212 lines; the price is 31% over benchmark.', '**التسعير.** العطاءان الخاسران يتبعان الفائز في 212 فقرة، والسعر أعلى من المرجعي بنسبة 31%.'),
        L('**Timeline.** Nine days to bid and one day to evaluate; the winner was registered five months earlier.', '**التوقيتات.** تسعة أيام للتقديم ويوم واحد للتحليل، والشركة الفائزة سُجّلت قبل خمسة أشهر.'),
      ],
    },
    cites: [file(HERO_ID), file(HERO_ID, L('Clause 4.2.3', 'الفقرة 4.2.3'), 'doc'), { label: L('Group · Southern substations', 'مجموعة · محطات الجنوب'), to: { kind: 'network' } }],
  },
  /** the same question in the other language, to show that the assistant answers in the language it is asked in */
  other: {
    q: L('ما أبرز المخاطر في عقود وزارة الكهرباء هذا الشهر؟', 'What are the main risks in Ministry of Electricity contracts this month?'),
    other: true,
    a: {
      lead: L('رُصدت هذا الشهر 29 مناقصة لوزارة الكهرباء عليها مؤشر واحد على الأقل، وأبرزها:', '29 Ministry of Electricity tenders carry at least one indicator this month. The main ones:'),
      points: [
        L('**محطات شمال البصرة** بقيمة 186.4 مليار دينار ودرجة خطورة 94: مواصفة فنية تنطبق على طراز واحد، ومتنافسان يشتركان في مدير مفوّض.', '**Basra North substations**, IQD 186.4 bn, score 94: a specification that fits one model, and two rival bidders who share a director.'),
        L('**نمط تناوب** بين أربع شركات فازت بخمس إحالات في البصرة وميسان وذي قار منذ آذار 2025، وهذه ستكون السادسة.', '**A rotation pattern** among four firms that have won five awards in Basra, Maysan and Dhi Qar since March 2025; this would be the sixth.'),
        L('**مدد تقديم قصيرة**: 14 مناقصة أُعطيت أقل من نصف المدة المعتادة.', '**Short submission windows**: 14 tenders allowed less than half the usual time.'),
      ],
      close: L('هذه مؤشرات تستدعي المراجعة وليست استنتاجات.', 'These are indicators for review and do not establish wrongdoing.'),
    },
    cites: [file(HERO_ID), { label: L('Electricity · flagged tenders', 'الكهرباء · مناقصات عليها مؤشرات'), to: { kind: 'worklist', scope: { min: 'moe' } } }],
  },
};
/** The closing line of the first answer follows what the officer has decided in this session. */
export const PAUSE_CLOSE = {
  open: L('These are indicators for review. A hold on the first is drafted and waits for your decision.', 'هذه مؤشرات تستدعي المراجعة. التريّث في الأولى مُعدّ وبانتظار قرارك.'),
  held: L('These are indicators for review. The hold on the first was approved in this session and runs to 23 Dec 2026.', 'هذه مؤشرات تستدعي المراجعة. التريّث في الأولى أُقرّ في هذه الجلسة ويستمر حتى 23 كانون الأول 2026.'),
  decided: L('These are indicators for review. A decision on the first was recorded in this session.', 'هذه مؤشرات تستدعي المراجعة. سُجّل قرار بشأن الأولى في هذه الجلسة.'),
};
export const SUGGESTIONS: { id: keyof typeof TURNS; label: string; other?: boolean }[] = [
  { id: 'pause', label: L('Awards to pause this week', 'إحالات يُتريَّث فيها هذا الأسبوع') },
  { id: 'why', label: L('Why is T-0417 scored 94?', 'لماذا حصلت T-0417 على الدرجة 94؟') },
  { id: 'other', label: L('مخاطر عقود الكهرباء', 'Electricity contract risks'), other: true },
];

/** What the assistant can be asked in this build. Shown when a typed question has no scripted answer. */
export const FALLBACK = {
  lead: L(
    'This demonstration replays prepared answers, so it has none for that question. With live data the assistant would answer it from the tender files, supplier records and cases, and cite each one.',
    'هذا العرض يعيد إجابات مُعدّة مسبقاً، ولا إجابة لديه عن هذا السؤال. مع البيانات الحية يجيب المساعد من ملفات المناقصات وسجلات المجهّزين والملفات، ويذكر مصدر كل معلومة.',
  ),
  close: L('The questions below are answered in this build. A reference or a company name typed here finds its record.', 'الأسئلة أدناه لها إجابات في هذه النسخة. وكتابة رقم مرجع أو اسم شركة هنا تعرض سجلّه.'),
};
