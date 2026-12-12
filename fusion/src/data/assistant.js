import { L } from './common';

// The digital assistant. Every topic builds its answer from the live state of
// the watch center (the two investigations and today's brief), so what it says
// follows what the analyst has done. An answer is a sequence of text runs and
// citation markers, a list of numbered sources, and links into the other pages.

const T = (ar, en) => ({ t: L(ar, en) });
const C = (n) => ({ c: n });

const OPEN_A = { label: L('افتح الحالة أ في استوديو الدمج', 'Open Case A in Fusion Studio'), to: { page: 'studio', caseId: 'a' } };
const OPEN_B = { label: L('افتح الحالة ب في استوديو الدمج', 'Open Case B in Fusion Studio'), to: { page: 'studio', caseId: 'b' } };
const OPEN_BRIEF = { label: L('افتح إحاطة اليوم', 'Open today’s brief'), to: { page: 'briefs', day: 'today' } };
const OPEN_WATCH = { label: L('افتح الرصد العام', 'Open Global Watch'), to: { page: 'watch', dev: null } };
const onMap = (dev) => ({ label: L('اعرضه على الخريطة', 'Show on the map'), to: { page: 'watch', dev } });

/** One line on where an investigation stands. */
function caseLine(id, s) {
  const st = s.cases[id].status;
  if (id === 'a') {
    if (st === 'confirmed') return L('صورة البصرة: مناقَضة، فالصورة منشورة منذ 9 آب 2023', 'Basra image: contradicted, the image dates from 9 August 2023');
    if (st === 'returned') return L('صورة البصرة: أُعيدت لطلب أدلة إضافية', 'Basra image: returned for more evidence');
    return L('صورة البصرة: الحكم المقترح «مناقَض» بانتظار اعتماد المحلِّل', 'Basra image: the proposed verdict, contradicted, awaits the analyst');
  }
  if (st === 'confirmed') return L('هور الحمّار: الاتجاه مدعوم والمقدار مبالَغ فيه (55% لا 75%)', 'Al-Hammar Marshes: direction supported, magnitude overstated (55%, not 75%)');
  if (st === 'returned') return L('هور الحمّار: أُعيد لطلب أدلة إضافية', 'Al-Hammar Marshes: returned for more evidence');
  return L('هور الحمّار: الحكم المقترح «الاتجاه مدعوم والمقدار مبالَغ فيه» بانتظار اعتماد المحلِّل', 'Al-Hammar Marshes: the proposed verdict, direction supported and magnitude overstated, awaits the analyst');
}

export const pendingCount = (s) => ['a', 'b'].filter((id) => s.cases[id].status !== 'confirmed').length;
/** Reviewed findings in today's brief: oil, dust and wheat always; the two cases once added. */
export const inBriefCount = (s) => 3 + ['a', 'b'].filter((id) => s.cases[id].inBrief).length;

const SRC = {
  fireCluster: L('تجميع GDELT: «حريق قرب البصرة»، 23 مصدراً، آخر تحديث 07:40', 'GDELT cluster: “fire near Basra”, 23 sources, updated 07:40'),
  fireOld: L('أقدم نشر موثَّق للصورة، نسخة مؤرشفة على الويب، 9 آب 2023', 'Earliest documented publication of the image, archived web copy, 9 August 2023'),
  firms: L('NASA FIRMS، محيط البصرة، آخر 7 أيام', 'NASA FIRMS, Basra area, last 7 days'),
  marshCluster: L('تجميع GDELT: «تراجع 75%»، 11 مصدراً، آخر تحديث 06:15', 'GDELT cluster: “down 75%”, 11 sources, updated 06:15'),
  modis: L('MODIS Terra، آب 2019 وآب 2026، NASA Worldview', 'MODIS Terra, August 2019 and August 2026, NASA Worldview'),
  ee: L('Earth Engine، مساحة المياه السطحية لشهر آب 2017–2026', 'Earth Engine, August surface-water area 2017–2026'),
  watchlist: L('قائمة المتابعة، 12 كانون الأول 2026، حتى 08:00', 'Watchlist, 12 December 2026, as of 08:00'),
  brief: L('الإحاطة الوطنية اليومية، 12 كانون الأول 2026', 'Daily National Brief, 12 December 2026'),
  caseA: L('استوديو الدمج، سجلّ الحالة أ', 'Fusion Studio, Case A record'),
  caseB: L('استوديو الدمج، سجلّ الحالة ب', 'Fusion Studio, Case B record'),
  registry: L('سجلّ مصادر البيانات', 'Data-source registry'),
};

// Ordered from the most specific topic to the most general: on a tie the
// earlier one wins.
export const TOPICS = {
  tharthar: {
    q: L('ماذا عن ادعاء بحيرة الثرثار؟', 'What about the Lake Tharthar claim?'),
    keys: ['الثرثار', 'بحيرة', 'tharthar', 'lake', 'halved', 'النصف'],
    build: () => ({
      trace: L('استرجع ملف بحيرة الثرثار من قائمة المتابعة', 'retrieved the Lake Tharthar file from the watchlist'),
      a: [
        T('تسعة مصادر نقلت ادعاءً بأن بحيرة الثرثار انخفضت «إلى النصف»', 'Nine sources carried a claim that Lake Tharthar has “halved”'), C(1),
        T('. صور الشهر نفسه عبر السنوات تُظهر مساحة البحيرة مستقرة تقريباً', '. Same-month imagery across years shows the lake’s area roughly stable'), C(2),
        T('، فالقياس يناقض الادعاء. اعتُمد الحكم يوم الجمعة 11 كانون الأول وورد في إحاطة ذلك اليوم.', ', so the measurement contradicts the claim. The verdict was confirmed on Friday 11 December and appears in that day’s brief.'),
      ],
      sources: [
        L('تجميع GDELT: «بحيرة الثرثار إلى النصف»، 9 مصادر، 10 كانون الأول 2026', 'GDELT cluster: “Lake Tharthar halved”, 9 sources, 10 December 2026'),
        L('MODIS Terra، بحيرة الثرثار، مشاهد الشهر نفسه 2019–2026، NASA Worldview', 'MODIS Terra, Lake Tharthar, same-month scenes 2019–2026, NASA Worldview'),
      ],
      actions: [onMap('tharthar'), { label: L('افتح إحاطة الجمعة', 'Open Friday’s brief'), to: { page: 'briefs', day: 'fri' } }],
    }),
  },
  wheat: {
    q: L('لماذا الحكم على أسعار القمح غير حاسم؟', 'Why is the wheat-price verdict inconclusive?'),
    keys: ['قمح', 'أسعار', 'نينوى', 'الموصل', 'حبوب', 'wheat', 'price', 'prices', 'nineveh', 'mosul', 'fao', 'grain'],
    build: () => ({
      trace: L('استرجع ملف أسعار القمح من قائمة المتابعة', 'retrieved the wheat-price file from the watchlist'),
      a: [
        T('ستة مصادر تتحدث عن ارتفاع أسعار القمح في أسواق نينوى', 'Six sources report rising wheat prices in Nineveh markets'), C(1),
        T('، لكن الجانب المقيس غائب: مؤشر الفاو لأسعار الحبوب لهذا الشهر لم يصدر بعد', ', but the measured side is missing: this month’s FAO cereal price index has not been published yet'), C(2),
        T('. يبقى الحكم غير حاسم إلى حين صدوره.', '. The verdict stays inconclusive until it is.'),
      ],
      sources: [
        L('تجميع GDELT: أسعار القمح في نينوى، 6 مصادر، 11 كانون الأول 2026', 'GDELT cluster: wheat prices in Nineveh, 6 sources, 11 December 2026'),
        L('مؤشر الفاو لأسعار الحبوب: آخر إصدار تشرين الثاني 2026', 'FAO cereal price index: latest release November 2026'),
      ],
      actions: [onMap('wheat'), OPEN_BRIEF],
    }),
  },
  dust: {
    q: L('ماذا نعرف عن العاصفة الترابية؟', 'What do we know about the dust storm?'),
    keys: ['عاصفة', 'ترابية', 'غبار', 'الأنبار', 'الرطبة', 'dust', 'storm', 'anbar', 'rutbah'],
    build: () => ({
      trace: L('استرجع ملف العاصفة الترابية من قائمة المتابعة', 'retrieved the dust-storm file from the watchlist'),
      a: [
        T('عاصفة ترابية غربي الأنبار قرب الرطبة تتحرك شرقاً. سبعة عشر مصدراً تنقلها', 'A dust storm over western Anbar, near Ar-Rutbah, is moving east. Seventeen sources report it'), C(1),
        T('، ورصد الهباء الجوي بالأقمار الصناعية يسند التقارير', ', and satellite aerosol observations support the reports'), C(2),
        T('. الحكم: مدعوم، وهي ضمن «تطورات أخرى» في إحاطة اليوم.', '. Verdict: supported. It appears under other developments in today’s brief.'),
      ],
      sources: [
        L('تجميع GDELT: عاصفة ترابية في الأنبار، 17 مصدراً، آخر تحديث 05:30', 'GDELT cluster: dust storm in Anbar, 17 sources, updated 05:30'),
        L('رصد الهباء الجوي بالأقمار الصناعية، 12 كانون الأول 2026', 'Satellite aerosol observations, 12 December 2026'),
      ],
      actions: [onMap('dust'), OPEN_BRIEF],
    }),
  },
  oil: {
    q: L('هل أرقام صادرات النفط مؤكَّدة؟', 'Are the oil export figures confirmed?'),
    keys: ['نفط', 'النفط', 'صادرات', 'موانئ', 'oil', 'export', 'exports', 'ports'],
    build: () => ({
      trace: L('قارن الرقم المتداول بالبيانات المنشورة رسمياً', 'compared the reported figure with the officially published data'),
      a: [
        T('نعم. الرقم الشهري المتداول لصادرات النفط عبر الموانئ الجنوبية', 'Yes. The reported monthly figure for oil exports through the southern ports'), C(1),
        T(' يطابق البيانات المنشورة رسمياً ضمن هامش 1%', ' matches the officially published data to within 1%'), C(2),
        T('. الحكم: مدعوم بثقة عالية، وهو من الأحكام الرئيسية في إحاطة اليوم.', '. Verdict: supported, with high confidence. It is one of the key judgments in today’s brief.'),
      ],
      sources: [
        L('تجميع GDELT: صادرات النفط عبر الموانئ الجنوبية، 8 مصادر', 'GDELT cluster: oil exports through the southern ports, 8 sources'),
        L('بيانات الصادرات النفطية المنشورة رسمياً، تشرين الثاني 2026', 'Officially published oil export data, November 2026'),
      ],
      actions: [onMap('oil'), OPEN_BRIEF],
    }),
  },
  hotspot: {
    q: L('لماذا لا يكفي غياب بؤرة حرارية لنفي الحريق؟', 'Why isn’t a missing hotspot enough to rule out the fire?'),
    keys: ['بؤرة', 'حرارية', 'غياب', 'ينفي', 'لنفي', 'hotspot', 'thermal', 'missing', 'rule out'],
    build: () => ({
      trace: L('استرجع أدلة الحالة أ: النشر الأسبق وسلسلة FIRMS', 'retrieved Case A evidence: the earlier publication and the FIRMS series'),
      a: [
        T('لأن FIRMS يرصد قرب البصرة بؤراً يومية مصدرها مشاعل الغاز', 'Because FIRMS records daily hotspots near Basra from gas flares'), C(2),
        T('، والغيوم وتوقيت مرور القمر قد يحجبان حريقاً حقيقياً. ما يناقض الادعاء هو دليل إيجابي: نشر الصورة نفسها في 9 آب 2023', ', and cloud or overpass timing can hide a real fire. What contradicts the claim is positive evidence: the same image was published on 9 August 2023'), C(1),
        T('. وقوع حريق آخر أمس يبقى سؤالاً مفتوحاً.', '. Whether another fire happened yesterday stays an open question.'),
      ],
      sources: [SRC.fireOld, SRC.firms],
      actions: [OPEN_A],
    }),
  },
  fire: {
    q: L('هل وقع حريق قرب البصرة؟', 'Was there a fire near Basra?'),
    keys: ['حريق', 'البصرة', 'صورة', 'الصورة', 'قديمة', 'fire', 'basra', 'image', 'photo', 'picture', 'recycled'],
    build: (s) => ({
      trace: L('استرجع أدلة الحالة أ من استوديو الدمج', 'retrieved the Case A evidence from Fusion Studio'),
      a: [
        T('الصورة المقدَّمة دليلاً قديمة: نُشرت أول مرة في 9 آب 2023', 'The image offered as proof is old: it was first published on 9 August 2023'), C(2),
        T('، أي قبل ثلاث سنوات وأربعة أشهر من تداولها يوم 11 كانون الأول', ', three years and four months before it circulated on 11 December'), C(1),
        T('. هذا يناقض الادعاء بأنها توثّق حريقاً جديداً. أما وقوع حريق آخر أمس فيبقى سؤالاً مفتوحاً: FIRMS يسجّل البؤر اليومية المعتادة لمشاعل الغاز فقط، وهذا لا يحسم شيئاً', '. That contradicts the claim that it documents a new fire. Whether a separate fire happened yesterday stays open: FIRMS shows only the usual daily gas-flare hotspots, which settles nothing'), C(3),
        T(`. ${caseLine('a', s).ar}.`, `. ${caseLine('a', s).en}.`),
      ],
      sources: [SRC.fireCluster, SRC.fireOld, SRC.firms],
      actions: [OPEN_A, onMap('fire')],
    }),
  },
  confidence: {
    q: L('لماذا ثقة الحكم على هور الحمّار متوسطة لا عالية؟', 'Why is the Al-Hammar judgment moderate confidence, not high?'),
    keys: ['ثقة', 'متوسطة', 'confidence', 'moderate', 'certain', 'sure'],
    build: () => ({
      trace: L('قرأ حدود الأدلة في الحالة ب', 'read the evidence limitations of Case B'),
      a: [
        T('القياس نفسه متين: مقارنة الشهر نفسه عبر عشر سنوات في Earth Engine', 'The measurement itself is sound: a same-month comparison across ten years in Earth Engine'), C(1),
        T('. لكن ثلاثة حدود تمنع الثقة العالية: دقة MODIS البالغة 250 متراً قد تُغفل المسطحات الصغيرة والمياه تحت النبات، والمقارنة لشهر آب وحده، والقياس يحدّد المساحة لا السبب', '. Three limits keep it from high confidence: MODIS’s 250 m resolution can miss small water bodies and water under vegetation, the comparison covers August only, and the measurement gives area, not cause'), C(2),
        T('.', '.'),
      ],
      sources: [SRC.ee, L('حدود الأدلة المسجَّلة في تحقيق هور الحمّار', 'Evidence limitations recorded in the Al-Hammar investigation')],
      actions: [OPEN_B],
    }),
  },
  seventyFive: {
    q: L('لماذا لا نعتمد نسبة 75% كما وردت؟', 'Why not accept the 75% figure as reported?'),
    keys: ['75', '55', 'نسبة', 'الحمّار', 'هور', 'مياه', 'أهوار', 'marsh', 'marshes', 'hammar', 'water', 'percent'],
    build: (s) => ({
      trace: L('استرجع أدلة الحالة ب: سلسلة Earth Engine وصور MODIS', 'retrieved Case B evidence: the Earth Engine series and the MODIS scenes'),
      a: [
        T('لأنها تقارن آب 2026 بآب 2019، وهي سنة فيضان استثنائية', 'Because it compares August 2026 with August 2019, an exceptional flood year'), C(2),
        T('. قياساً بوسيط آب 2017–2021 يبلغ التراجع 55%', '. Against the August 2017–2021 median the decline is 55%'), C(2),
        T('. الصور تسند الاتجاه', '. The imagery supports the direction'), C(1),
        T(`، أما السبب فخارج ما يقيسه التحليل. ${caseLine('b', s).ar}.`, `; the cause is outside what the analysis measures. ${caseLine('b', s).en}.`),
      ],
      sources: [SRC.modis, SRC.ee],
      actions: [OPEN_B, onMap('marsh')],
    }),
  },
  gap: {
    q: L('ما أهم فجوة استخبارية اليوم؟', 'What is today’s most important intelligence gap?'),
    keys: ['فجوة', 'فجوات', 'مجهول', 'gap', 'gaps', 'unknown', 'unresolved'],
    build: () => ({
      trace: L('قرأ قسم الفجوات في إحاطة اليوم', 'read the gaps section of today’s brief'),
      a: [
        T('أهمها أن وقوع حريق فعلي قرب البصرة يوم 11 كانون الأول غير محسوم. الصورة المتداولة قديمة', 'The main one is that an actual fire near Basra on 11 December is unresolved. The circulating image is old'), C(2),
        T('، لكن ذلك لا يثبت ولا ينفي حريقاً آخر، والتقارير نفسها لا تقدّم دليلاً مستقلاً', ', but that neither proves nor rules out another fire, and the reports themselves offer no independent evidence'), C(1),
        T('. تليها فجوتان: سبب تراجع مياه هور الحمّار، ومؤشر الفاو الشهري الذي لم يصدر بعد.', '. Two more follow: the cause of the Al-Hammar decline, and the monthly FAO index, which has not been published yet.'),
      ],
      sources: [SRC.fireCluster, SRC.fireOld],
      actions: [OPEN_BRIEF, OPEN_A],
    }),
  },
  srcGdelt: {
    q: L('ماذا يقدّم GDELT للمركز؟', 'What does GDELT contribute?'),
    keys: ['gdelt', 'تجميعات', 'clusters'],
    build: () => ({
      trace: L('قرأ سجلّ مصادر البيانات: GDELT في BigQuery', 'read the data-source registry: GDELT in BigQuery'),
      a: [
        T('GDELT في BigQuery هو مصدر «ما يُنشر». يجمع التقارير التي تنقل الادعاء نفسه في موضوع واحد، فتظهر في قائمة المتابعة تطورات موحَّدة لا مقالات متفرقة', 'GDELT in BigQuery is the “reported” source. It groups reports that carry the same claim into one topic, so the watchlist shows consolidated developments, not scattered articles'), C(1),
        T('. اليوم: 23 مصدراً عن صورة حريق البصرة', '. Today: 23 sources on the Basra fire image'), C(2),
        T('، و11 مصدراً عن ادعاء هور الحمّار', ', and 11 on the Al-Hammar claim'), C(3),
        T('. كثرة المصادر لا تعني تعدّد الأدلة.', '. Many sources do not mean many pieces of evidence.'),
      ],
      sources: [SRC.registry, SRC.fireCluster, SRC.marshCluster],
      actions: [OPEN_WATCH],
    }),
  },
  srcEE: {
    q: L('ماذا يقيس Earth Engine؟', 'What does Earth Engine measure?'),
    keys: ['earth engine', 'إيرث', 'قياس', 'يقيس', 'measure', 'measures', 'measurement', 'modis', 'satellite', 'أقمار'],
    build: () => ({
      trace: L('قرأ سجلّ القياسات في Earth Engine', 'read the Earth Engine measurement record'),
      a: [
        T('Earth Engine هو الذي يقيس. في تحقيق هور الحمّار حسب مساحة المياه السطحية لشهر آب في عشر سنوات متتالية على النطاق نفسه: 290 كم² في 2026، مقابل 1,160 كم² في ذروة 2019 ووسيط 650 كم² للأعوام 2017–2021', 'Earth Engine does the measuring. For the Al-Hammar investigation it computed August surface-water area for ten consecutive years over the same footprint: 290 km² in 2026, against 1,160 km² at the 2019 peak and a 2017–2021 median of 650 km²'), C(1),
        T('. Gemini يفسّر القياس ويشرحه، ولا يولّد رقماً من صورتين', '. Gemini interprets and explains the measurement; it never produces a number from two pictures'), C(2),
        T('.', '.'),
      ],
      sources: [SRC.ee, SRC.caseB],
      actions: [OPEN_B],
    }),
  },
  srcFirms: {
    q: L('ماذا تُظهر بيانات NASA FIRMS؟', 'What does NASA FIRMS show?'),
    keys: ['firms', 'nasa', 'ناسا', 'مشاعل', 'flares', 'flare'],
    build: () => ({
      trace: L('استعلم NASA FIRMS عن آخر سبعة أيام', 'queried NASA FIRMS for the last seven days'),
      a: [
        T('NASA FIRMS يرصد البؤر الحرارية. في محيط البصرة يسجّل بين 12 و15 بؤرة يومياً طوال الأسبوع، مصدرها مشاعل الغاز الدائمة في حقول الجنوب', 'NASA FIRMS records thermal hotspots. Around Basra it shows between 12 and 15 a day all week, from the permanent gas flares in the southern fields'), C(1),
        T('. لذلك تُعرض هذه البيانات للسياق فقط: وجود بؤرة أو غيابها لا يثبت حريقاً ولا ينفيه', '. That is why this data is shown for context only: a hotspot’s presence or absence neither proves nor rules out a fire'), C(2),
        T('.', '.'),
      ],
      sources: [SRC.firms, SRC.caseA],
      actions: [OPEN_A, OPEN_WATCH],
    }),
  },
  srcOfficial: {
    q: L('ما دور المنشورات الرسمية والإحصاءات العامة؟', 'What do official publications and public statistics add?'),
    keys: ['رسمية', 'الرسمية', 'إحصاءات', 'إحصائيات', 'منشورات', 'official', 'statistics', 'publications', 'published'],
    build: () => ({
      trace: L('قرأ سجلّ مصادر البيانات: المنشورات الرسمية والإحصاءات العامة', 'read the data-source registry: official publications and public statistics'),
      a: [
        T('هي مصدر «ما يُقاس». اليوم طابقت رقم صادرات النفط المتداول ضمن هامش 1%', 'They are the “measured” source. Today they matched the reported oil export figure to within 1%'), C(1),
        T('. وغياب مؤشر الفاو الشهري هو سبب بقاء الحكم على أسعار القمح غير حاسم', '. And the missing monthly FAO index is why the wheat-price verdict stays inconclusive'), C(2),
        T('.', '.'),
      ],
      sources: [
        L('بيانات الصادرات النفطية المنشورة رسمياً، تشرين الثاني 2026', 'Officially published oil export data, November 2026'),
        L('مؤشر الفاو لأسعار الحبوب: آخر إصدار تشرين الثاني 2026', 'FAO cereal price index: latest release November 2026'),
      ],
      actions: [onMap('oil'), onMap('wheat')],
    }),
  },
  scope: {
    q: L('هل يرصد المركز الأفراد أو وسائل التواصل الاجتماعي؟', 'Does the center monitor individuals or social media?'),
    keys: ['تواصل', 'اجتماعي', 'أفراد', 'الأفراد', 'أشخاص', 'حسابات', 'خصوصية', 'social', 'media', 'individual', 'individuals', 'people', 'person', 'privacy', 'twitter', 'facebook', 'sentiment'],
    build: () => ({
      trace: L('قرأ نطاق عمل المركز وسجلّ المصادر', 'read the center’s scope and the source registry'),
      a: [
        T('لا. المركز يعمل على مصادر مفتوحة منشورة فقط: تجميعات التقارير، ورصد الأرض، والإحصاءات العامة', 'No. The center works from open, published sources only: report clusters, Earth observation and public statistics'), C(1),
        T('. لا يرصد الأفراد ولا حسابات التواصل الاجتماعي، ولا يحلّل الشبكات الشخصية، ولا يقيس التوجهات السياسية. والشبكة المعرفية تربط الادعاءات والأماكن والبيانات والوثائق، لا الأشخاص', '. It does not monitor individuals or social media accounts, does not analyse personal networks and does not measure political sentiment. The knowledge graph links claims, places, datasets and documents, never people'), C(2),
        T('.', '.'),
      ],
      sources: [SRC.registry, L('استوديو الدمج، الشبكة المعرفية', 'Fusion Studio, knowledge graph')],
      actions: [],
    }),
  },
  stack: {
    q: L('على ماذا بُنيت المنصة؟', 'What is the platform built on?'),
    keys: ['منصة', 'المنصة', 'تقنية', 'تقنيات', 'بُنيت', 'google', 'cloud', 'built', 'stack', 'architecture', 'technology', 'gemini', 'adk', 'bigquery'],
    build: () => ({
      trace: L('قرأ وصف بنية المنصة', 'read the platform architecture note'),
      a: [
        T('على Google Cloud. تجميعات GDELT محفوظة في BigQuery، والشبكة المعرفية في BigQuery Graph', 'On Google Cloud. BigQuery holds the GDELT clusters and BigQuery Graph holds the knowledge graph'), C(1),
        T('. الرصد والقياس من Earth Engine و NASA FIRMS', '. Earth Engine and NASA FIRMS supply the observations and measurements'), C(1),
        T('. التفسير والصياغة يتولاهما Gemini ووكلاء ADK، والقرار دائماً للمحلِّل', '. Gemini and the ADK agents do the interpretation and drafting, and the decision always stays with the analyst'), C(2),
        T('.', '.'),
      ],
      sources: [SRC.registry, L('استوديو الدمج، نشاط الوكلاء', 'Fusion Studio, agent activity')],
      actions: [],
    }),
  },
  brief: {
    q: L('ماذا تتضمن إحاطة اليوم؟', 'What is in today’s brief?'),
    keys: ['إحاطة', 'الإحاطة', 'أحكام', 'معتمدة', 'اعتماد', 'brief', 'briefing', 'judgment', 'judgments', 'approved', 'approval'],
    build: (s) => {
      const a = s.cases.a.inBrief;
      const b = s.cases.b.inBrief;
      const out = [
        T(
          s.briefApproved ? 'إحاطة اليوم معتمدة منذ 08:40' : 'إحاطة اليوم مسودة بانتظار اعتماد رئيس المناوبة',
          s.briefApproved ? 'Today’s brief was approved at 08:40' : 'Today’s brief is a draft awaiting the shift lead’s approval',
        ), C(1),
        T('. أحكامها الرئيسية: ', '. Its key judgments: '),
      ];
      if (a) out.push(T('الصورة المتداولة قرب البصرة قديمة (مناقَض)؛ ', 'the image circulating near Basra is old (contradicted); '));
      if (b) out.push(T('مياه هور الحمّار تراجعت لكن نسبة 75% مبالَغ فيها (الاتجاه مدعوم)؛ ', 'Al-Hammar water has declined but the 75% figure is overstated (direction supported); '));
      out.push(T('صادرات النفط الجنوبية مطابقة للأرقام الرسمية (مدعوم)', 'southern oil exports match the official figures (supported)'));
      out.push(T('. وضمن التطورات الأخرى: العاصفة الترابية غربي الأنبار وأسعار القمح في نينوى', '. Other developments: the dust storm over western Anbar and wheat prices in Nineveh'));
      const waiting = [
        !a && L('صورة حريق البصرة', 'the Basra fire image'),
        !b && L('ادعاء هور الحمّار', 'the Al-Hammar claim'),
      ].filter(Boolean);
      if (waiting.length) {
        out.push(T(
          `. خارج الإحاطة إلى حين اعتماد الحكم في الاستوديو: ${waiting.map((w) => w.ar).join('، و')}`,
          `. Outside the brief until a verdict is confirmed in the Studio: ${waiting.map((w) => w.en).join(' and ')}`,
        ), C(2));
      }
      out.push(T('.', '.'));
      return {
        trace: L('قرأ إحاطة اليوم وحالة التحقيقين', 'read today’s brief and the state of both investigations'),
        a: out,
        sources: [SRC.brief, L('استوديو الدمج، سجلّ التحقيقين', 'Fusion Studio, record of both investigations')].slice(0, waiting.length ? 2 : 1),
        actions: [OPEN_BRIEF, ...(a ? [] : [OPEN_A]), ...(b ? [] : [OPEN_B])],
      };
    },
  },
  status: {
    q: L('أين وصل التحقيقان؟', 'Where do the two investigations stand?'),
    keys: ['تحقيق', 'التحقيق', 'تحقيقات', 'التحقيقان', 'الحالة', 'حالة', 'حكم', 'investigation', 'investigations', 'case', 'cases', 'status', 'stand', 'verdict'],
    build: (s) => ({
      trace: L('قرأ سجلّ الحالتين في استوديو الدمج', 'read the record of both cases in Fusion Studio'),
      a: [
        T(caseLine('a', s).ar, caseLine('a', s).en), C(1),
        T(s.cases.a.inBrief ? '، وأُضيفت إلى إحاطة اليوم. ' : '. ', s.cases.a.inBrief ? ', and it is in today’s brief. ' : '. '),
        T(caseLine('b', s).ar, caseLine('b', s).en), C(2),
        T(s.cases.b.inBrief ? '، وأُضيف إلى إحاطة اليوم.' : '.', s.cases.b.inBrief ? ', and it is in today’s brief.' : '.'),
      ],
      sources: [SRC.caseA, SRC.caseB],
      actions: [OPEN_A, OPEN_B],
    }),
  },
  changed: {
    q: L('ما الذي تغيّر منذ أمس؟', 'What changed since yesterday?'),
    keys: ['تغيّر', 'أمس', 'جديد', 'الجديد', 'changed', 'yesterday', 'new', 'since'],
    build: (s) => {
      const tail = pendingCount(s) === 2
        ? L('لم يُعتمد حكم أيٍّ منهما بعد', 'Neither has a confirmed verdict yet')
        : L(`${caseLine('a', s).ar}؛ ${caseLine('b', s).ar}`, `${caseLine('a', s).en}; ${caseLine('b', s).en}`);
      return {
        trace: L('قارن قائمة المتابعة بين 11 و12 كانون الأول', 'compared the watchlist between 11 and 12 December'),
        a: [
          T('دخل تطوران جديدان قائمة المتابعة: صورة حريق متداولة قرب البصرة', 'Two new developments joined the watchlist: a fire image circulating near Basra'), C(1),
          T('، وادعاء بتراجع المياه السطحية في هور الحمّار بنسبة 75%', ', and a claim that surface water in Al-Hammar Marshes fell 75%'), C(2),
          T(`. ${tail.ar}. أحكام التطورات الأربعة الأخرى لم تتغيّر.`, `. ${tail.en}. Verdicts on the other four developments are unchanged.`),
        ],
        sources: [SRC.fireCluster, SRC.marshCluster],
        actions: [OPEN_WATCH, OPEN_A, OPEN_B],
      };
    },
  },
  summary: {
    q: L('لخّص لي وضع هذا الصباح', 'Summarise this morning for me'),
    keys: ['ملخص', 'لخّص', 'الصباح', 'موجز', 'الوضع', 'تطورات', 'كم', 'summary', 'summarise', 'summarize', 'overview', 'morning', 'situation', 'developments', 'how many'],
    build: (s) => {
      const n = pendingCount(s);
      const k = inBriefCount(s);
      return {
        trace: L('قرأ قائمة المتابعة وإحاطة اليوم', 'read the watchlist and today’s brief'),
        a: [
          T('ستة تطورات قيد المتابعة، اثنان منها جديدان منذ أمس: صورة حريق متداولة قرب البصرة وادعاء بتراجع مياه هور الحمّار', 'Six developments are on watch, two of them new since yesterday: a fire image circulating near Basra and a claimed fall in Al-Hammar Marshes water'), C(1),
          T(
            n === 0 ? '. جميع التطورات لها حكم معتمد الآن' : n === 1 ? '. تطور واحد ما زال بانتظار حكم المحلِّل' : '. كلاهما بانتظار حكم المحلِّل',
            n === 0 ? '. Every development now has a confirmed verdict' : n === 1 ? '. One is still awaiting the analyst’s verdict' : '. Both await the analyst’s verdict',
          ),
          T(
            `. إحاطة اليوم ${s.briefApproved ? 'معتمدة' : 'مسودة'} وتضم ${k} نتائج مراجَعة`,
            `. Today’s brief is ${s.briefApproved ? 'approved' : 'a draft'} and carries ${k} reviewed findings`,
          ), C(2),
          T('.', '.'),
        ],
        sources: [SRC.watchlist, SRC.brief],
        actions: [OPEN_WATCH, OPEN_BRIEF],
      };
    },
  },
  feeds: {
    q: L('ما المصادر التي تغذّي قائمة المتابعة؟', 'Which sources feed the watchlist?'),
    keys: ['مصادر', 'المصادر', 'تغذّي', 'sources', 'feed', 'feeds', 'data come'],
    build: () => ({
      trace: L('قرأ سجلّ مصادر البيانات', 'read the data-source registry'),
      a: [
        T('ثلاثة أنواع من المصادر المفتوحة. ما يُنشر: تجميعات التقارير من GDELT في BigQuery والمنشورات الرسمية', 'Three kinds of open source. Reported: report clusters from GDELT in BigQuery and official publications'), C(1),
        T('. ما يُرصد: بيانات رصد الأرض مثل MODIS و NASA FIRMS عبر Earth Engine', '. Observed: Earth observation data such as MODIS and NASA FIRMS through Earth Engine'), C(2),
        T('. ما يُقاس: الإحصاءات العامة المنشورة', '. Measured: published public statistics'), C(3),
        T('. البحث على الويب يُستخدم عند الطلب فقط، لا كتغذية دائمة.', '. Web search is used on demand only, never as a standing feed.'),
      ],
      sources: [
        L('سجلّ المصادر: GDELT في BigQuery، المنشورات الرسمية', 'Source registry: GDELT in BigQuery, official publications'),
        L('سجلّ المصادر: Earth Engine، NASA FIRMS', 'Source registry: Earth Engine, NASA FIRMS'),
        L('سجلّ المصادر: الإحصاءات العامة', 'Source registry: public statistics'),
      ],
      actions: [OPEN_WATCH],
    }),
  },
  how: {
    q: L('كيف يجري التحقق من ادعاء؟', 'How is a claim verified?'),
    keys: ['كيف', 'التحقق', 'طريقة', 'منهج', 'how', 'verify', 'verified', 'verification', 'method', 'works'],
    build: () => ({
      trace: L('قرأ قواعد التحقق في استوديو الدمج', 'read the verification rules in Fusion Studio'),
      a: [
        T('يُختبر كل ادعاء بثلاثة أنواع من الأدلة: ما يُنشر، وما يُرصد، وما يُقاس', 'Every claim is tested against three kinds of evidence: what is reported, what can be observed and what is measured'), C(1),
        T('. والحكم واحد من ثلاثة: مدعوم، أو غير حاسم، أو مناقَض. Earth Engine يقيس و Gemini يفسّر ويشرح، ولا يولّد النموذج رقماً من صورتين', '. The verdict is one of three: supported, inconclusive or contradicted. Earth Engine does the measuring and Gemini interprets and explains; the model never produces a number from two pictures'), C(2),
        T('. Gemini يقترح والمحلِّل يعتمد، ولا تدخل الإحاطةَ إلا نتيجةٌ اعتُمد حكمها', '. Gemini proposes and the analyst confirms, and only a finding with a confirmed verdict enters the brief'), C(3),
        T('.', '.'),
      ],
      sources: [
        L('استوديو الدمج، مكتبة الأدلة وقواعد الحكم', 'Fusion Studio, evidence library and verdict rules'),
        SRC.ee,
        L('الإحاطات، مسار الاعتماد البشري', 'Briefings, human approval workflow'),
      ],
      actions: [OPEN_A, OPEN_B],
    }),
  },
  hello: {
    q: L('مرحباً', 'Hello'),
    keys: ['مرحبا', 'السلام', 'صباح الخير', 'أهلا', 'hello', ' hi ', 'hey', 'good morning'],
    plain: true,
    build: () => ({
      a: [T(
        'صباح الخير. أنا متصل بقائمة المتابعة، وبالتحقيقين في استوديو الدمج، وبإحاطة اليوم، وبكل مصادر البيانات. بماذا أبدأ؟',
        'Good morning. I am connected to the watchlist, both investigations in Fusion Studio, today’s brief and every data source. Where shall I start?',
      )],
      sources: [], actions: [],
    }),
  },
  thanks: {
    q: L('شكراً', 'Thank you'),
    keys: ['شكرا', 'thanks', 'thank you'],
    plain: true,
    build: () => ({
      a: [T('على الرحب والسعة. أنا هنا متى احتجت.', 'You’re welcome. I’m here whenever you need me.')],
      sources: [], actions: [],
    }),
  },
};

/** Build the answer for a topic from a snapshot of the app state. */
export function answerFor(id, snap) {
  const topic = TOPICS[id];
  return topic ? { plain: !!topic.plain, ...topic.build(snap) } : null;
}

/** Which questions to suggest, by where the analyst is. */
export const SUGGESTIONS = {
  watch: ['summary', 'changed', 'fire', 'feeds'],
  'studio:a': ['hotspot', 'fire', 'status'],
  'studio:b': ['seventyFive', 'confidence', 'srcEE'],
  briefs: ['brief', 'gap', 'confidence'],
  assistant: ['status', 'oil', 'confidence', 'feeds', 'tharthar'],
};

/** Starting points on the assistant page, grouped by what they draw on. */
export const STARTERS = [
  { group: L('قائمة المتابعة', 'Watchlist'), icon: 'globe', ids: ['summary', 'changed'] },
  { group: L('التحقيقات', 'Investigations'), icon: 'scope', ids: ['fire', 'seventyFive'] },
  { group: L('الإحاطة', 'Brief'), icon: 'file', ids: ['brief', 'gap'] },
  { group: L('المنهج والمصادر', 'Method and sources'), icon: 'layers', ids: ['how', 'scope'] },
];

/** Data sources the assistant is connected to; choosing one asks about it. */
export const CONNECTED_SOURCES = [
  { id: 'srcGdelt', name: L('GDELT · BigQuery', 'GDELT · BigQuery'), role: L('ما يُنشر', 'Reported'), icon: 'doc' },
  { id: 'srcEE', name: L('Earth Engine', 'Earth Engine'), role: L('ما يُرصد ويُقاس', 'Observed and measured'), icon: 'scope' },
  { id: 'srcFirms', name: L('NASA FIRMS', 'NASA FIRMS'), role: L('البؤر الحرارية', 'Thermal hotspots'), icon: 'target' },
  { id: 'srcOfficial', name: L('المنشورات الرسمية والإحصاءات', 'Official publications and statistics'), role: L('ما يُقاس', 'Measured'), icon: 'bars' },
];

export const ASSISTANT_TEXT = {
  title: L('المساعد الرقمي', 'Digital Assistant'),
  actor: 'Gemini',
  sub: L('يعمل بـ Gemini · كل إجابة موثّقة بمصادرها', 'Powered by Gemini · every answer cites its sources'),
  hello: L(
    'صباح الخير. أجيب عن قائمة المتابعة والتحقيقات وإحاطة اليوم، ومع كل إجابة مصادرها.',
    'Good morning. I answer questions about the watchlist, the investigations and today’s brief, and every answer comes with its sources.',
  ),
  placeholder: {
    watch: L('اسأل عن قائمة المتابعة…', 'Ask about the watchlist…'),
    studio: L('اسأل عن هذا التحقيق…', 'Ask about this investigation…'),
    briefs: L('اسأل عن هذه الإحاطة…', 'Ask about this brief…'),
    assistant: L('اسأل عن أي شيء في مركز الرصد…', 'Ask anything about the watch center…'),
  },
  send: L('إرسال', 'Send'),
  openPage: L('افتح صفحة المساعد', 'Open the assistant page'),
  suggested: L('أسئلة مقترحة', 'Suggested questions'),
  showSource: L('أظهر المصدر', 'Show source'),
  fallback: L(
    'لم أجد لهذا السؤال جواباً في المصادر المتصلة. أستطيع الإجابة عن قائمة المتابعة، والتحقيقين في استوديو الدمج، وإحاطة اليوم، ومصادر البيانات. جرّب أحد الأسئلة المقترحة.',
    'I could not find an answer to that in the connected sources. I can answer about the watchlist, the two investigations in Fusion Studio, today’s brief and the data sources. Try one of the suggested questions.',
  ),
  thinking: L('يبحث في المصادر المتصلة…', 'Searching the connected sources…'),
  // Assistant page
  pageTitle: L('بماذا أساعدك هذا الصباح؟', 'How can I help this morning?'),
  pageSub: L(
    'متصل بقائمة المتابعة، وبالتحقيقين في استوديو الدمج، وبإحاطة اليوم، وبكل مصادر البيانات.',
    'Connected to the watchlist, both investigations in Fusion Studio, today’s brief and every data source.',
  ),
  connected: L('متصل بـ', 'Connected to'),
  modules: L('صفحات المركز', 'Watch center'),
  dataSources: L('مصادر البيانات', 'Data sources'),
  live: L('متصل', 'Connected'),
  newChat: L('محادثة جديدة', 'New conversation'),
  watchStat: L('6 تطورات · {p} بانتظار التحقق', '6 developments · {p} awaiting verification'),
  caseA: L('الحالة أ', 'Case A'),
  caseB: L('الحالة ب', 'Case B'),
  stOpen: L('بانتظار الحكم', 'awaiting verdict'),
  stConfirmed: L('حكم معتمد', 'verdict confirmed'),
  stReturned: L('أُعيدت للأدلة', 'returned for evidence'),
  briefDraft: L('إحاطة اليوم: مسودة · {k} نتائج', 'Today’s brief: draft · {k} findings'),
  briefOk: L('إحاطة اليوم: معتمدة · {k} نتائج', 'Today’s brief: approved · {k} findings'),
};

// ── Matching free text to a topic ────────────────────────────────────────────
// Arabic is normalised first (diacritics, tatweel and letter variants) so that
// a question matches however it is typed.
const norm = (s) =>
  s.toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[؟?!.,،:;"“”«»]/g, ' ');

const INDEX = Object.entries(TOPICS).map(([id, topic]) => [id, topic.keys.map(norm)]);

/** The topic whose keywords best match the text, or null when none do. */
export function matchQuestion(text) {
  const s = ` ${norm(text)} `;
  let best = null;
  let bestScore = 0;
  for (const [id, keys] of INDEX) {
    const score = keys.reduce((n, k) => n + (s.includes(k) ? 1 : 0), 0);
    if (score > bestScore) { best = id; bestScore = score; }
  }
  return best;
}
