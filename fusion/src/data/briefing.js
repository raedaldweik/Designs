import { L } from './common.js';

// The Daily National Brief. It is assembled only from findings whose verdict an
// analyst has confirmed. Judgments tied to a Studio case appear once that case
// has been confirmed and added; until then the brief says so plainly.
// `caseId` links an item to its investigation, `dev` to its place on the map.

export const SOURCES = {
  fireCluster: L('تجميع GDELT، «حريق قرب البصرة»، 23 مصدراً، 12 كانون الأول 2026', 'GDELT cluster, “fire near Basra”, 23 sources, 12 December 2026'),
  fireOld: L('أقدم نشر موثَّق للصورة، نسخة مؤرشفة على الويب، 9 آب 2023', 'Earliest documented publication of the image, archived web copy, 9 August 2023'),
  marshCluster: L('تجميع GDELT، «تراجع 75%»، 11 مصدراً، 12 كانون الأول 2026', 'GDELT cluster, “down 75%”, 11 sources, 12 December 2026'),
  marshEE: L('Earth Engine، مساحة المياه السطحية لشهر آب 2017–2026، مقارنة الشهر نفسه', 'Earth Engine, August surface-water area 2017–2026, same-month comparison'),
  oil: L('بيانات الصادرات النفطية المنشورة رسمياً، تشرين الثاني 2026', 'Officially published oil export data, November 2026'),
  dust: L('رصد الهباء الجوي بالأقمار الصناعية، 12 كانون الأول 2026', 'Satellite aerosol observations, 12 December 2026'),
  wheat: L('تجميع GDELT، أسعار القمح في نينوى، 6 مصادر، 11 كانون الأول 2026', 'GDELT cluster, wheat prices in Nineveh, 6 sources, 11 December 2026'),
  wheatEarly: L('تجميع GDELT، أسعار القمح في نينوى، 4 مصادر، 10 كانون الأول 2026', 'GDELT cluster, wheat prices in Nineveh, 4 sources, 10 December 2026'),
  tharCluster: L('تجميع GDELT، «بحيرة الثرثار إلى النصف»، 9 مصادر، 10 كانون الأول 2026', 'GDELT cluster, “Lake Tharthar halved”, 9 sources, 10 December 2026'),
  tharImg: L('MODIS Terra، بحيرة الثرثار، مشاهد الشهر نفسه 2019–2026، NASA Worldview', 'MODIS Terra, Lake Tharthar, same-month scenes 2019–2026, NASA Worldview'),
};

export const CONFIDENCE = {
  high: { label: L('ثقة عالية', 'High confidence'), bars: 3 },
  moderate: { label: L('ثقة متوسطة', 'Moderate confidence'), bars: 2 },
};

export const JUDGMENTS = [
  {
    id: 'fire', caseId: 'a', dev: 'fire', verdict: 'contradicted', conf: 'high',
    text: L(
      'الصورة المتداولة بوصفها حريقاً جديداً قرب البصرة قديمة: نُشرت أول مرة في 9 آب 2023.',
      'The image circulating as a new fire near Basra is old: it was first published on 9 August 2023.',
    ),
    cites: ['fireCluster', 'fireOld'],
    awaiting: L('صورة الحريق المتداولة قرب البصرة', 'The fire image circulating near Basra'),
  },
  {
    id: 'marsh', caseId: 'b', dev: 'marsh', verdict: 'direction', conf: 'moderate',
    text: L(
      'المياه السطحية في هور الحمّار تراجعت فعلاً، لكن نسبة 75% المتداولة مبالَغ فيها: التراجع 55% قياساً بوسيط آب 2017–2021.',
      'Surface water in Al-Hammar Marshes has declined, but the reported 75% is overstated: the decline is 55% against the August 2017–2021 median.',
    ),
    cites: ['marshCluster', 'marshEE'],
    awaiting: L('ادعاء تراجع مياه هور الحمّار بنسبة 75%', 'The claimed 75% fall in Al-Hammar Marshes water'),
  },
  {
    id: 'oil', dev: 'oil', verdict: 'supported', conf: 'high',
    text: L(
      'صادرات النفط عبر الموانئ الجنوبية مطابقة للأرقام المنشورة رسمياً ضمن هامش 1%.',
      'Oil exports through the southern ports match officially published figures to within 1%.',
    ),
    cites: ['oil'],
  },
];

export const OTHER = [
  {
    id: 'dust', dev: 'dust', verdict: 'supported',
    place: L('الأنبار.', 'Anbar.'),
    text: L(
      'عاصفة ترابية غربي المحافظة تتحرك شرقاً، ويسند التقاريرَ رصدُ الهباء الجوي بالأقمار الصناعية.',
      'A dust storm in the west of the governorate is moving east; satellite aerosol observations support the reports.',
    ),
    cites: ['dust'],
  },
  {
    id: 'wheat', dev: 'wheat', verdict: 'inconclusive',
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

const COVERS = (ar, en) => L(`${ar} · تغطي 24 ساعة حتى 08:00 بتوقيت بغداد`, `${en} · covers the 24 hours to 08:00 Baghdad time`);

/**
 * The daily briefs, newest first. Today's is live: it follows the Studio and waits
 * for approval. Earlier ones are approved and closed.
 */
export const BRIEFS = {
  today: {
    id: 'today', live: true, at: '08:40',
    day: L('السبت 12 كانون الأول', 'Saturday 12 December'),
    date: L('12 كانون الأول 2026', '12 December 2026'),
    sub: COVERS('السبت 12 كانون الأول 2026', 'Saturday 12 December 2026'),
    judgments: JUDGMENTS, other: OTHER, gaps: GAPS, included: INCLUDED,
  },
  fri: {
    id: 'fri', at: '08:35',
    day: L('الجمعة 11 كانون الأول', 'Friday 11 December'),
    date: L('11 كانون الأول 2026', '11 December 2026'),
    sub: COVERS('الجمعة 11 كانون الأول 2026', 'Friday 11 December 2026'),
    judgments: [
      {
        id: 'tharthar', dev: 'tharthar', verdict: 'contradicted', conf: 'high',
        text: L(
          'الادعاء بأن بحيرة الثرثار انخفضت «إلى النصف» لا يصمد: مساحة البحيرة في مشاهد الشهر نفسه مستقرة تقريباً عبر السنوات.',
          'The claim that Lake Tharthar has “halved” does not hold: the lake’s area in same-month scenes is roughly stable across years.',
        ),
        cites: ['tharCluster', 'tharImg'],
      },
    ],
    other: [
      {
        id: 'wheat', dev: 'wheat', verdict: 'inconclusive',
        place: L('نينوى.', 'Nineveh.'),
        text: L(
          'تقارير أولى عن ارتفاع أسعار القمح في أسواق الموصل. الحكم غير حاسم: لا بيانات مقيسة بعد.',
          'First reports of rising wheat prices in Mosul markets. The verdict is inconclusive: no measured data yet.',
        ),
        cites: ['wheatEarly'],
      },
    ],
    gaps: [
      { text: L('مصدر رقم «النصف» في ادعاء بحيرة الثرثار غير معروف.', 'The origin of the “halved” figure in the Lake Tharthar claim is unknown.') },
      { text: L('مؤشر الفاو لأسعار الحبوب لهذا الشهر لم يصدر بعد.', 'This month’s FAO cereal price index has not been published yet.') },
    ],
    included: [
      { id: 'tharthar', label: L('ادعاء بحيرة الثرثار', 'Lake Tharthar claim'), verdict: 'contradicted' },
      { id: 'wheat', label: L('أسعار القمح في نينوى', 'Wheat prices in Nineveh'), verdict: 'inconclusive' },
    ],
  },
  thu: {
    id: 'thu', at: '08:32',
    day: L('الخميس 10 كانون الأول', 'Thursday 10 December'),
    date: L('10 كانون الأول 2026', '10 December 2026'),
    sub: COVERS('الخميس 10 كانون الأول 2026', 'Thursday 10 December 2026'),
    judgments: [], other: [], included: [],
    empty: L(
      'لم يُعتمد أي حكم خلال هذه الفترة. موضوعان انضمّا إلى قائمة المتابعة وهما قيد التحقق: ادعاء بحيرة الثرثار، وأسعار القمح في نينوى.',
      'No verdict was confirmed in this period. Two topics joined the watchlist and are being verified: the Lake Tharthar claim and wheat prices in Nineveh.',
    ),
    gaps: [
      { text: L('هل تغيّرت مساحة بحيرة الثرثار فعلاً؟ المقارنة بمشاهد الشهر نفسه جارية.', 'Has Lake Tharthar’s area actually changed? The same-month comparison is under way.') },
      { text: L('اتجاه أسعار القمح في نينوى: لا بيانات مقيسة بعد.', 'The direction of wheat prices in Nineveh: no measured data yet.') },
    ],
  },
  wed: {
    id: 'wed', at: '08:31',
    day: L('الأربعاء 9 كانون الأول', 'Wednesday 9 December'),
    date: L('9 كانون الأول 2026', '9 December 2026'),
    sub: COVERS('الأربعاء 9 كانون الأول 2026', 'Wednesday 9 December 2026'),
    judgments: [], other: [], included: [], gaps: [],
    empty: L('لا تطورات قيد المتابعة خلال هذه الفترة.', 'No developments were on watch in this period.'),
  },
};
export const BRIEF_ORDER = ['today', 'fri', 'thu', 'wed'];

export const BRIEF_TEXT = {
  dailyBriefs: L('الإحاطات اليومية', 'Daily briefs'),
  earlier: L('إحاطات سابقة', 'Earlier briefs'),
  approved: L('معتمدة', 'Approved'),
  draft: L('مسودة', 'Draft'),
  included: L('نتائج مراجَعة مُدرجة', 'Reviewed findings included'),
  includedNote: L('لا تدخل الإحاطةَ إلا نتيجةٌ اعتمد محلِّلٌ حكمها في الاستوديو.', 'Only findings whose verdict an analyst confirmed in the Studio enter the brief.'),
  awaitingVerdict: L('بانتظار حكم المحلِّل', 'Awaiting analyst verdict'),
  title: L('الإحاطة الوطنية اليومية', 'Daily National Brief'),
  keyJudgments: L('الأحكام الرئيسية', 'Key judgments'),
  other: L('تطورات أخرى', 'Other developments'),
  gaps: L('الفجوات الاستخبارية', 'Intelligence gaps'),
  sources: L('المصادر', 'Sources'),
  awaitingLine: L('لم تدخل الإحاطة بعد: بانتظار اعتماد الحكم في استوديو الدمج.', 'Not in the brief yet: awaiting a confirmed verdict in Fusion Studio.'),
  openStudio: L('افتح التحقيق', 'Open the investigation'),
  footerLeft: L('ولّدها Gemini من نتائج مراجَعة · كل حكم موثّق بمصادره', 'Generated by Gemini from reviewed findings · every judgment is cited'),
  stampDraft: L('مسودة بانتظار الاعتماد', 'Draft awaiting approval'),
  stampOk: L('معتمدة · {at}', 'Approved · {at}'),
  approval: L('الاعتماد البشري', 'Human approval'),
  step1: L('ولّدها Gemini من {n} نتائج مراجَعة', 'Generated by Gemini from {n} reviewed findings'),
  step1None: L('ولّدها Gemini: لا نتائج مراجَعة في هذه الفترة', 'Generated by Gemini: no reviewed findings in this period'),
  step1Sub: L('08:30 · عربي وإنجليزي من النتائج نفسها', '08:30 · Arabic and English from the same findings'),
  step2: L('راجعها المحلِّل المناوب', 'Reviewed by the duty analyst'),
  step2Sub: L('08:34 · التعديلات محفوظة في السجل', '08:34 · edits kept in the log'),
  step3: L('اعتماد رئيس المناوبة', 'Approval by the shift lead'),
  step3Wait: L('بانتظار القرار', 'Awaiting decision'),
  step3Done: L('{at} · اعتُمدت للنشر', '{at} · approved for release'),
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
  showOnMap: L('اعرضه على الخريطة', 'Show on the map'),
  noneIncluded: L('لا نتائج مراجَعة في هذه الإحاطة.', 'No reviewed findings in this brief.'),
  noneOther: L('لا تطورات أخرى في هذه الفترة.', 'No other developments in this period.'),
  noneGaps: L('لا فجوات مسجّلة في هذه الفترة.', 'No gaps recorded for this period.'),
  noneSources: L('لا مصادر: لا أحكام في هذه الإحاطة.', 'No sources: this brief carries no judgments.'),
  closed: L('إحاطة معتمدة ومغلقة.', 'This brief is approved and closed.'),
  backToday: L('العودة إلى إحاطة اليوم', 'Back to today’s brief'),
  goToSource: L('المصدر رقم', 'Source'),
  citedIn: L('مواضع الاستشهاد بهذا المصدر', 'Where this source is cited'),
  showInBrief: L('اعرضه في الإحاطة', 'Show in the brief'),
};
