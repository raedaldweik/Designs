import { L } from './common.js';

// Global Watch: the seven-day window and the consolidated developments.

/** Seven days ending today. `vol` = report volume in the GDELT clusters. */
export const DAYS = [
  { short: L('الأحد 6', 'Sun 6'),     vol: 310 },
  { short: L('الإثنين 7', 'Mon 7'),   vol: 284 },
  { short: L('الثلاثاء 8', 'Tue 8'),  vol: 352 },
  { short: L('الأربعاء 9', 'Wed 9'),  vol: 298 },
  { short: L('الخميس 10', 'Thu 10'),  vol: 336 },
  { short: L('الجمعة 11', 'Fri 11'),  vol: 412 },
  { short: L('السبت 12', 'Sat 12'),   vol: 148, partial: true },
];
export const TODAY = 6;

/**
 * Developments are consolidated topics, not articles.
 * e: evidence present per discipline [OSINT, GEOINT, DATA].
 * seen: day index the topic joined the watchlist. settled: day index its verdict landed
 * (before that day it shows as unverified). caseId: opens an investigation in the Studio.
 * ask: the assistant topic for this development. brief: the daily brief that carries it.
 */
export const DEVELOPMENTS = [
  {
    id: 'fire', verdict: 'pending', seen: 6, caseId: 'a', ask: 'fire', brief: 'today',
    lngLat: [47.78, 30.51], e: [1, 1, 0], sources: 23,
    title: L('صورة حريق متداولة قرب البصرة', 'Fire image circulating near Basra'),
    place: L('البصرة', 'Basra'), time: L('07:40', '07:40'),
    summary: L(
      'صورة واسعة التداول تُقدَّم دليلاً على حريق جديد. لم يُتحقَّق بعدُ من تاريخ الصورة.',
      'A widely shared image is presented as proof of a new fire. The image’s date has not been checked yet.',
    ),
  },
  {
    id: 'marsh', verdict: 'pending', seen: 6, caseId: 'b', ask: 'seventyFive', brief: 'today',
    lngLat: [46.95, 30.78], e: [1, 1, 1], sources: 11,
    title: L('تراجع المياه السطحية في هور الحمّار', 'Surface-water decline in Al-Hammar Marshes'),
    place: L('ذي قار', 'Dhi Qar'), time: L('06:15', '06:15'),
    summary: L(
      'تقارير عامة تذكر تراجعاً بنسبة 75% في المياه السطحية. القياس عبر Earth Engine لم يُجرَ بعد.',
      'Public reporting cites a 75% fall in surface water. The Earth Engine measurement has not been run yet.',
    ),
  },
  {
    id: 'oil', verdict: 'supported', seen: 5, settled: 5, ask: 'oil', brief: 'today',
    lngLat: [48.47, 29.98], e: [1, 0, 1], sources: 8,
    title: L('صادرات النفط عبر الموانئ الجنوبية', 'Oil exports through the southern ports'),
    place: L('الفاو، البصرة', 'Al-Faw, Basra'), time: L('أمس', 'yesterday'),
    summary: L(
      'الرقم الشهري المتداول يطابق البيانات المنشورة رسمياً ضمن هامش 1%.',
      'The reported monthly figure matches officially published data to within 1%.',
    ),
  },
  {
    id: 'dust', verdict: 'supported', seen: 5, settled: 5, ask: 'dust', brief: 'today',
    lngLat: [40.28, 33.04], e: [1, 1, 0], sources: 17,
    title: L('عاصفة ترابية غربي الأنبار', 'Dust storm over western Anbar'),
    place: L('الرطبة، الأنبار', 'Ar-Rutbah, Anbar'), time: L('05:30', '05:30'),
    summary: L(
      'رصد الهباء الجوي بالأقمار الصناعية يسند التقارير عن عاصفة تتحرك شرقاً.',
      'Satellite aerosol observations support reports of a storm moving east.',
    ),
  },
  {
    id: 'wheat', verdict: 'inconclusive', seen: 4, settled: 5, ask: 'wheat', brief: 'today',
    lngLat: [43.13, 36.34], e: [1, 0, 1], sources: 6,
    title: L('ارتفاع أسعار القمح في أسواق نينوى', 'Wheat prices rising in Nineveh markets'),
    place: L('الموصل، نينوى', 'Mosul, Nineveh'), time: L('أمس', 'yesterday'),
    summary: L(
      'التقارير تشير إلى ارتفاع، لكن مؤشر الفاو الشهري لم يُحدَّث بعد.',
      'Reports point to a rise, but the monthly FAO index has not been updated yet.',
    ),
  },
  {
    id: 'tharthar', verdict: 'contradicted', seen: 4, settled: 5, ask: 'tharthar', brief: 'fri',
    lngLat: [43.3, 33.98], e: [1, 1, 0], sources: 9,
    title: L('ادعاء بانخفاض بحيرة الثرثار «إلى النصف»', 'Claim that Lake Tharthar has “halved”'),
    place: L('صلاح الدين', 'Salah ad-Din'), time: L('قبل يومين', '2 days ago'),
    summary: L(
      'مساحة البحيرة في صور الشهر نفسه مستقرة تقريباً عبر السنوات؛ القياس يناقض الادعاء.',
      'Same-month imagery shows the lake’s area roughly stable across years; the measurement contradicts the claim.',
    ),
  },
];

/** Recurring thermal hotspots: gas flaring at the southern and northern fields (NASA FIRMS). */
export const HOTSPOTS = [
  { name: L('حقل الرميلة', 'Rumaila field'),        lngLat: [47.32, 30.42] },
  { name: L('حقل غرب القرنة', 'West Qurna field'),  lngLat: [47.3, 30.98] },
  { name: L('حقل الزبير', 'Zubair field'),          lngLat: [47.62, 30.24] },
  { name: L('حقل مجنون', 'Majnoon field'),          lngLat: [47.62, 31.07] },
  { name: L('حقل الحلفاية', 'Halfaya field'),       lngLat: [47.42, 31.62] },
  { name: L('حقول كركوك', 'Kirkuk fields'),         lngLat: [44.33, 35.53] },
];

/** Footprint of the MODIS scenes used in Case B (real bounding box of the imagery). */
export const HAMMAR_AOI = [46.1, 30.35, 47.9, 31.35];

/** Labels used only by the offline fallback basemap (the live basemap brings its own). */
export const FALLBACK_LABELS = [
  { name: L('بغداد', 'Baghdad'), lngLat: [44.36, 33.31] },
  { name: L('الموصل', 'Mosul'), lngLat: [43.13, 36.34] },
  { name: L('أربيل', 'Erbil'), lngLat: [44.01, 36.19] },
  { name: L('كركوك', 'Kirkuk'), lngLat: [44.39, 35.47] },
  { name: L('الرمادي', 'Ramadi'), lngLat: [43.3, 33.42] },
  { name: L('النجف', 'Najaf'), lngLat: [44.31, 32.0] },
  { name: L('الناصرية', 'Nasiriyah'), lngLat: [46.26, 31.04] },
  { name: L('البصرة', 'Basra'), lngLat: [47.78, 30.51] },
  { name: L('سوريا', 'Syria'), lngLat: [38.6, 35.0], country: true },
  { name: L('تركيا', 'Türkiye'), lngLat: [41.0, 38.3], country: true },
  { name: L('إيران', 'Iran'), lngLat: [49.6, 33.6], country: true },
  { name: L('السعودية', 'Saudi Arabia'), lngLat: [42.5, 28.4], country: true },
  { name: L('الأردن', 'Jordan'), lngLat: [37.2, 31.3], country: true },
];

export const WATCH_TEXT = {
  watchlist: L('قائمة المتابعة', 'Watchlist'),
  watchlistSub: L('مواضيع موحَّدة، لا مقالات', 'Consolidated topics, not articles'),
  none: L('لا تطورات تطابق المرشّح الحالي.', 'No developments match the current filter.'),
  noneThatDay: L('لا تطورات قيد المتابعة في ذلك اليوم.', 'No developments were on watch that day.'),
  clearFilters: L('إزالة المرشّحات', 'Clear filters'),
  backToday: L('العودة إلى اليوم', 'Back to today'),
  filterBy: L('تصفية حسب', 'Filter by'),
  showAll: L('عرض الكل', 'Show all'),
  newOnly: L('الجديدة فقط', 'New only'),
  periodSummary: L('ملخّص الفترة', 'Period summary'),
  last24: L('آخر 24 ساعة', 'Last 24 hours'),
  asOf: L('حتى نهاية', 'As of the end of'),
  summaryToday: L(
    'صباح هادئ. ستة تطورات قيد المتابعة، اثنان منها جديدان منذ أمس وينتظران التحقق: صورة حريق متداولة قرب البصرة، وادعاء بتراجع مياه هور الحمّار.',
    'A quiet morning. Six developments are on watch; two are new since yesterday and await verification: a fire image circulating near Basra, and a claimed fall in Al-Hammar Marshes water.',
  ),
  summaryPast: L(
    'عرض تاريخي: التطورات التي كانت قيد المتابعة في ذلك اليوم، بحالة التحقق التي كانت عليها.',
    'Historical view: the developments that were on watch that day, with the verification status they had then.',
  ),
  statDevs: L('تطورات', 'developments'),
  statNew: L('جديدة منذ أمس', 'new since yesterday'),
  statNewPast: L('جديدة ذلك اليوم', 'new that day'),
  statPending: L('بانتظار التحقق', 'awaiting verification'),
  evidence: L('الأدلة', 'Evidence'),
  evidenceFilter: L('مرشّح الأدلة', 'Evidence filter'),
  layers: L('الطبقات', 'Layers'),
  layerFirms: L('بؤر حرارية · FIRMS', 'Thermal hotspots · FIRMS'),
  layerWater: L('المسطحات المائية', 'Surface water'),
  layerGovs: L('حدود المحافظات', 'Governorate boundaries'),
  layerNames: L('أسماء الأماكن', 'Place names'),
  verification: L('حالة التحقق', 'Verification'),
  timeline: L('الخط الزمني · حجم التقارير', 'Timeline · report volume'),
  pickDay: L('اختر يوماً', 'Pick a day'),
  december: L('كانون الأول', 'December'),
  upTo: L('حتى 08:00', 'up to 08:00'),
  reports: L('تقريراً', 'reports'),
  sourcesN: L('مصدراً', 'sources'),
  investigate: L('حقِّق في استوديو الدمج', 'Investigate in Fusion Studio'),
  continueStudio: L('تابِع التحقيق في الاستوديو', 'Continue in Fusion Studio'),
  inBrief: L('مُدرج في إحاطة اليوم', 'In today’s brief'),
  inFriBrief: L('في إحاطة الجمعة 11 كانون الأول', 'In the Friday 11 December brief'),
  openBrief: L('افتح الإحاطة', 'Open the brief'),
  askAbout: L('اسأل المساعد عن هذا التطور', 'Ask the assistant about this'),
  hotspotTip: L('بؤرة حرارية متكررة (مشاعل غاز)', 'Recurring thermal hotspot (gas flares)'),
  aoiTip: L('نطاق صور MODIS المستخدمة في التحقيق', 'Footprint of the MODIS scenes used in the investigation'),
  recenter: L('إعادة تمركز الخريطة', 'Recenter the map'),
  mapLabel: L('خريطة العراق: التطورات قيد المتابعة', 'Map of Iraq: developments on watch'),
  offline: L('خريطة أساس محلية (تعذّر تحميل البلاطات)', 'Local basemap (tiles unavailable)'),
};
