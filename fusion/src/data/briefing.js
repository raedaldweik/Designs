import { L } from './common';

// The Daily National Brief. It is assembled only from findings whose verdict an
// analyst has confirmed. Judgments tied to a Studio case appear once that case
// has been confirmed and added; until then the brief says so plainly.

export const SOURCES = {
  fireCluster: L('تجميع GDELT، «حريق قرب البصرة»، 23 مصدراً، 12 كانون الأول 2026', 'GDELT cluster, “fire near Basra”, 23 sources, 12 December 2026'),
  fireOld: L('أقدم نشر موثَّق للصورة، نسخة مؤرشفة على الويب، 9 آب 2023', 'Earliest documented publication of the image, archived web copy, 9 August 2023'),
  marshCluster: L('تجميع GDELT، «تراجع 75%»، 11 مصدراً، 12 كانون الأول 2026', 'GDELT cluster, “down 75%”, 11 sources, 12 December 2026'),
  marshEE: L('Earth Engine، مساحة المياه السطحية لشهر آب 2017–2026، مقارنة الشهر نفسه', 'Earth Engine, August surface-water area 2017–2026, same-month comparison'),
  oil: L('بيانات الصادرات النفطية المنشورة رسمياً، تشرين الثاني 2026', 'Officially published oil export data, November 2026'),
  dust: L('رصد الهباء الجوي بالأقمار الصناعية، 12 كانون الأول 2026', 'Satellite aerosol observations, 12 December 2026'),
  wheat: L('تجميع GDELT، أسعار القمح في نينوى، 6 مصادر، 11 كانون الأول 2026', 'GDELT cluster, wheat prices in Nineveh, 6 sources, 11 December 2026'),
};

export const CONFIDENCE = {
  high: { label: L('ثقة عالية', 'High confidence'), bars: 3 },
  moderate: { label: L('ثقة متوسطة', 'Moderate confidence'), bars: 2 },
};

export const JUDGMENTS = [
  {
    id: 'fire', caseId: 'a', verdict: 'contradicted', conf: 'high',
    text: L(
      'الصورة المتداولة بوصفها حريقاً جديداً قرب البصرة قديمة: نُشرت أول مرة في 9 آب 2023.',
      'The image circulating as a new fire near Basra is old: it was first published on 9 August 2023.',
    ),
    cites: ['fireCluster', 'fireOld'],
    awaiting: L('صورة الحريق المتداولة قرب البصرة', 'The fire image circulating near Basra'),
  },
  {
    id: 'marsh', caseId: 'b', verdict: 'direction', conf: 'moderate',
    text: L(
      'المياه السطحية في هور الحمّار تراجعت فعلاً، لكن نسبة 75% المتداولة مبالَغ فيها: التراجع 55% قياساً بوسيط آب 2017–2021.',
      'Surface water in Al-Hammar Marshes has declined, but the reported 75% is overstated: the decline is 55% against the August 2017–2021 median.',
    ),
    cites: ['marshCluster', 'marshEE'],
    awaiting: L('ادعاء تراجع مياه هور الحمّار بنسبة 75%', 'The claimed 75% fall in Al-Hammar Marshes water'),
  },
  {
    id: 'oil', verdict: 'supported', conf: 'high',
    text: L(
      'صادرات النفط عبر الموانئ الجنوبية مطابقة للأرقام المنشورة رسمياً ضمن هامش 1%.',
      'Oil exports through the southern ports match officially published figures to within 1%.',
    ),
    cites: ['oil'],
  },
];

export const OTHER = [
  {
    id: 'dust', verdict: 'supported',
    place: L('الأنبار.', 'Anbar.'),
    text: L(
      'عاصفة ترابية غربي المحافظة تتحرك شرقاً، ويسند التقاريرَ رصدُ الهباء الجوي بالأقمار الصناعية.',
      'A dust storm in the west of the governorate is moving east; satellite aerosol observations support the reports.',
    ),
    cites: ['dust'],
  },
  {
    id: 'wheat', verdict: 'inconclusive',
    place: L('نينوى.', 'Nineveh.'),
    text: L(
      'تقارير عن ارتفاع أسعار القمح في الأسواق. الحكم غير حاسم إلى حين صدور مؤشر الفاو الشهري.',
      'Reports of rising wheat prices in the markets. The verdict stays inconclusive until the monthly FAO index is published.',
    ),
    cites: ['wheat'],
  },
];

export const GAPS = [
  {
    caseId: 'a',
    text: L(
      'هل وقع حريق فعلي قرب البصرة يوم 11 كانون الأول؟ لا دليل إيجابياً في أي اتجاه.',
      'Did an actual fire occur near Basra on 11 December? There is no positive evidence either way.',
    ),
    pending: L(
      'صورة الحريق المتداولة قرب البصرة لم يُتحقَّق منها بعد.',
      'The fire image circulating near Basra has not been verified yet.',
    ),
  },
  {
    caseId: 'b',
    text: L(
      'سبب تراجع مياه هور الحمّار غير محدَّد؛ القياس يحدّد المساحة فقط.',
      'The cause of the decline in Al-Hammar Marshes is undetermined; the measurement gives area only.',
    ),
    pending: L(
      'نسبة التراجع المتداولة لمياه هور الحمّار (75%) لم تُقَس بعد.',
      'The reported 75% fall in Al-Hammar Marshes water has not been measured yet.',
    ),
  },
  {
    text: L(
      'مؤشر الفاو لأسعار الحبوب لهذا الشهر لم يصدر بعد.',
      'This month’s FAO cereal price index has not been published yet.',
    ),
  },
];

/** Findings shown in the "included" list, in brief order. */
export const INCLUDED = [
  { id: 'fire', caseId: 'a', label: L('صورة حريق قرب البصرة', 'Fire image near Basra'), verdict: 'contradicted' },
  { id: 'marsh', caseId: 'b', label: L('مياه هور الحمّار', 'Al-Hammar Marshes water'), verdict: 'direction' },
  { id: 'oil', label: L('صادرات النفط الجنوبية', 'Southern oil exports'), verdict: 'supported' },
  { id: 'dust', label: L('عاصفة ترابية غربي الأنبار', 'Dust storm, western Anbar'), verdict: 'supported' },
  { id: 'wheat', label: L('أسعار القمح في نينوى', 'Wheat prices in Nineveh'), verdict: 'inconclusive' },
];

export const PAST_BRIEFS = [
  L('الجمعة 11 كانون الأول', 'Friday 11 December'),
  L('الخميس 10 كانون الأول', 'Thursday 10 December'),
  L('الأربعاء 9 كانون الأول', 'Wednesday 9 December'),
];

export const BRIEF_TEXT = {
  dailyBriefs: L('الإحاطات اليومية', 'Daily briefs'),
  today: L('السبت 12 كانون الأول', 'Saturday 12 December'),
  earlier: L('إحاطات سابقة', 'Earlier briefs'),
  approved: L('معتمدة', 'Approved'),
  draft: L('مسودة', 'Draft'),
  included: L('نتائج مراجَعة مُدرجة', 'Reviewed findings included'),
  includedNote: L('لا تدخل الإحاطةَ إلا نتيجةٌ اعتمد محلِّلٌ حكمها في الاستوديو.', 'Only findings whose verdict an analyst confirmed in the Studio enter the brief.'),
  awaitingVerdict: L('بانتظار حكم المحلِّل', 'Awaiting analyst verdict'),
  kicker: L('مركز الرصد الوطني · غير مصنّف', 'National Watch Center · Unclassified'),
  title: L('الإحاطة الوطنية اليومية', 'Daily National Brief'),
  sub: L('السبت 12 كانون الأول 2026 · تغطي 24 ساعة حتى 08:00 بتوقيت بغداد', 'Saturday 12 December 2026 · covers the 24 hours to 08:00 Baghdad time'),
  keyJudgments: L('الأحكام الرئيسية', 'Key judgments'),
  other: L('تطورات أخرى', 'Other developments'),
  gaps: L('الفجوات الاستخبارية', 'Intelligence gaps'),
  sources: L('المصادر', 'Sources'),
  awaitingLine: L('لم تدخل الإحاطة بعد: بانتظار اعتماد الحكم في استوديو الدمج.', 'Not in the brief yet: awaiting a confirmed verdict in Fusion Studio.'),
  openStudio: L('افتح التحقيق', 'Open the investigation'),
  footerLeft: L('ولّدها Gemini من نتائج مراجَعة · كل حكم موثّق بمصادره', 'Generated by Gemini from reviewed findings · every judgment is cited'),
  footerRight: L('بيانات محاكاة لأغراض العرض', 'Simulated data for demonstration'),
  stampDraft: L('مسودة بانتظار الاعتماد', 'Draft awaiting approval'),
  stampOk: L('معتمدة · 08:40', 'Approved · 08:40'),
  approval: L('الاعتماد البشري', 'Human approval'),
  step1: L('ولّدها Gemini من {n} نتائج مراجَعة', 'Generated by Gemini from {n} reviewed findings'),
  step1Sub: L('08:30 · عربي وإنجليزي من النتائج نفسها', '08:30 · Arabic and English from the same findings'),
  step2: L('راجعها المحلِّل المناوب', 'Reviewed by the duty analyst'),
  step2Sub: L('08:34 · التعديلات محفوظة في السجل', '08:34 · edits kept in the log'),
  step3: L('اعتماد رئيس المناوبة', 'Approval by the shift lead'),
  step3Wait: L('بانتظار القرار', 'Awaiting decision'),
  step3Done: L('08:40 · اعتُمدت للنشر', '08:40 · approved for release'),
  approve: L('اعتماد الإحاطة', 'Approve the brief'),
  withdraw: L('سحب الاعتماد', 'Withdraw approval'),
  pendingNote: L('تطورات لم يُعتمد حكمها بعد لن تظهر في النسخة المعتمدة.', 'Developments without a confirmed verdict will not appear in the approved copy.'),
  export: L('تصدير PDF', 'Export PDF'),
  exportNoteDraft: L('قبل الاعتماد يُصدَّر الملف بعلامة «مسودة».', 'Before approval the file exports marked “Draft”.'),
  exportNoteOk: L('النسخة المصدَّرة تحمل ختم الاعتماد وقائمة المصادر كاملة.', 'The exported copy carries the approval stamp and the full source list.'),
  briefLang: L('لغة الإحاطة', 'Brief language'),
  briefLangNote: L('النسختان تُولَّدان من النتائج نفسها، والاستشهادات متطابقة.', 'Both versions are generated from the same findings, with identical citations.'),
  arabic: L('العربية', 'Arabic'),
  english: L('English', 'English'),
};
