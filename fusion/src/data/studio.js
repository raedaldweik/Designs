import { L } from './common.js';

// Fusion Studio: two investigations.
// Case A — a recycled image (fast). Case B — a measurable claim (slow).
// Evidence items carry `view` (the canvas view that shows them) and `detail`.
// Agent steps, graph nodes and timeline events point at evidence by number (`ev`).

// Keep a short left-to-right token (a band combination, a signed percentage) intact inside Arabic text.
const LTR = (s) => `\u2066${s}\u2069`;

const TAGS = {
  basis: { cls: 'tag-basis', label: L('أساس الحكم', 'Basis of verdict') },
  sup:   { cls: 'tag-sup',   label: L('دليل داعم', 'Supporting') },
  ctx:   { cls: 'tag-ctx',   label: L('سياق فقط', 'Context only') },
};

const DAY_LABELS = [
  L('الأحد 6', 'Sun 6'), L('الإثنين 7', 'Mon 7'), L('الثلاثاء 8', 'Tue 8'), L('الأربعاء 9', 'Wed 9'),
  L('الخميس 10', 'Thu 10'), L('الجمعة 11', 'Fri 11'), L('السبت 12', 'Sat 12'),
];

export const CASES = {
  a: {
    id: 'a', developmentId: 'fire',
    name: L('الحالة أ · صورة البصرة', 'Case A · Basra image'),
    short: L('الحالة أ', 'Case A'),
    question: L('هل تُظهر الصورة المتداولة حريقاً جديداً قرب البصرة؟', 'Does the circulating image show a new fire near Basra?'),
    evidence: [
      { n: 1, d: 'osint', tag: TAGS.sup,
        title: L('تجميع التقارير: «حريق قرب البصرة»', 'Report cluster: “fire near Basra”'),
        src: L('GDELT · 23 مصدراً · 12 كانون الأول', 'GDELT · 23 sources · 12 December'),
        view: 'timeline',
        detail: L('GDELT يجمع 23 تقريراً تنقل الادعاء نفسه في موضوع واحد. كثرة المصادر لا تعني تعدّد الأدلة: جميعها تستند إلى الصورة ذاتها.', 'GDELT groups 23 reports carrying the same claim into one topic. Many sources do not mean many pieces of evidence: they all rest on the same image.') },
      { n: 2, d: 'osint', tag: TAGS.basis,
        title: L('أقدم نشر موثَّق للصورة', 'Earliest documented publication of the image'),
        src: L('نسخة مؤرشفة على الويب · 9 آب 2023', 'Archived web copy · 9 August 2023'),
        view: 'imagery',
        detail: L('تتبّع عكسي للصورة يُظهر نسخة مؤرشفة منشورة في 9 آب 2023، مطابقة للصورة المتداولة بعد القصّ وإعادة الضغط.', 'A reverse image trace finds an archived copy published on 9 August 2023 that matches the circulating image after cropping and recompression.') },
      { n: 3, d: 'geoint', tag: TAGS.ctx,
        title: L('البؤر الحرارية في محيط البصرة', 'Thermal hotspots around Basra'),
        src: L('NASA FIRMS · آخر 7 أيام', 'NASA FIRMS · last 7 days'),
        view: 'quant',
        detail: L('بين 12 و15 بؤرة يومياً في محيط البصرة طوال الأسبوع، مصدرها مشاعل الغاز الدائمة. تُعرض للسياق ولا يُبنى عليها الحكم.', 'Between 12 and 15 hotspots a day around Basra all week, from permanent gas flares. Shown for context; the verdict does not rest on it.') },
    ],
    steps: [
      { who: L('وكيل المصادر', 'Source agent'), tool: 'bigquery.gdelt', text: L('جمع 23 تقريراً من GDELT', 'gathered 23 reports from GDELT'), at: '08:01', ev: 1 },
      { who: L('وكيل الصور', 'Imagery agent'), tool: 'vision.web_detection', text: L('تتبّع أقدم نشر للصورة', 'traced the image’s earliest publication'), at: '08:02', ev: 2, view: 'imagery' },
      { who: L('وكيل الرصد', 'Observation agent'), tool: 'firms.query', text: L('استعلم FIRMS لسبعة أيام', 'queried FIRMS for seven days'), at: '08:02', ev: 3, view: 'quant' },
      { who: L('Gemini', 'Gemini'), tool: 'gemini.draft', text: L('صاغ النتائج مع استشهاداتها', 'drafted findings with citations'), at: '08:03', findings: true },
    ],
    findings: [
      { text: L('الصورة المتداولة مطابقة لصورة نُشرت في 9 آب 2023، أي قبل ثلاث سنوات وأربعة أشهر.', 'The circulating image matches one published on 9 August 2023, three years and four months earlier.'), cites: [2] },
      { text: L('الادعاء بأنها توثّق حريقاً جديداً مناقَض بدليل إيجابي: نشرٌ موثَّق أسبق.', 'The claim that it documents a new fire is contradicted by positive evidence: a documented earlier publication.'), cites: [1, 2] },
      { text: L('وقوع حريق آخر قرب البصرة أمس يبقى سؤالاً مفتوحاً؛ FIRMS لا يحسمه.', 'Whether another fire occurred near Basra yesterday stays an open question; FIRMS cannot settle it.'), cites: [3] },
    ],
    limits: [
      L('غياب بؤرة حرارية جديدة لا يثبت عدم وقوع حريق: مشاعل الغاز الدائمة والغيوم وتوقيت مرور القمر تحدّ من الرصد.', 'A missing new hotspot does not prove there was no fire: permanent gas flares, cloud and overpass timing all limit detection.'),
      L('النشر الأسبق يثبت أن الصورة قديمة، ولا يثبت شيئاً عن أحداث اليوم.', 'The earlier publication proves the image is old; it proves nothing about today’s events.'),
      L('التتبّع يعتمد على ما هو مفهرس على الويب؛ قد توجد نسخ أقدم غير مفهرسة.', 'Tracing depends on what the web has indexed; older unindexed copies may exist.'),
    ],
    verdict: 'contradicted',
    parts: [
      { text: L('الصورة توثّق حريقاً جديداً', 'The image documents a new fire'), v: 'contradicted' },
      { text: L('وقع حريق قرب البصرة أمس', 'A fire occurred near Basra yesterday'), v: 'open' },
    ],
    imagery: {
      kind: 'match',
      note: L(
        'الحكم يقوم على دليل إيجابي: نشرٌ موثَّق أسبق للصورة. لا يقوم على غياب بؤرة حرارية، ولا يقول شيئاً عن وقوع حريق آخر.',
        'The verdict rests on positive evidence: a documented earlier publication of the image. It does not rest on a missing thermal hotspot, and it says nothing about whether another fire occurred.',
      ),
      left: {
        cite: 1,
        title: L('الصورة المتداولة', 'Circulating image'),
        k: L('تُتداول على أنها التُقطت', 'Shared as taken on'),
        v: L('11 كانون الأول 2026', '11 December 2026'),
        s: L('23 مصدراً ضمن تجميع GDELT', '23 sources in the GDELT cluster'),
      },
      right: {
        cite: 2,
        title: L('أقدم نشر موثَّق', 'Earliest documented publication'),
        k: L('نُشرت أول مرة في', 'First published on'),
        v: L('9 آب 2023', '9 August 2023'),
        s: L('نسخة مؤرشفة على الويب', 'Archived web copy'),
      },
      facts: [
        { k: L('المطابقة البصرية', 'Visual match'), v: L('الصورة نفسها بعد القصّ وإعادة الضغط', 'Same image after cropping and recompression') },
        { k: L('الفاصل الزمني', 'Time gap'), v: L('3 سنوات و4 أشهر', '3 years, 4 months') },
      ],
    },
    graph: {
      nodes: [
        { id: 'claim', x: 50, y: 12, kind: 'claim', k: L('الادعاء', 'Claim'), t: L('حريق جديد قرب البصرة', 'New fire near Basra') },
        { id: 'cl', x: 17, y: 45, kind: 'ev', ev: 1, k: L('ما يُنشر', 'Reported'), t: L('23 تقريراً · GDELT', '23 reports · GDELT') },
        { id: 'img', x: 50, y: 47, kind: 'ev', ev: 1, view: 'imagery', k: L('الدليل المقدَّم', 'Offered proof'), t: L('الصورة المتداولة', 'Circulating image') },
        { id: 'old', x: 50, y: 84, kind: 'basis', ev: 2, view: 'imagery', k: L('أساس الحكم', 'Basis of verdict'), t: L('أقدم نشر: 9 آب 2023', 'Earliest publication: 9 Aug 2023') },
        { id: 'place', x: 83, y: 26, kind: 'ev', map: 'fire', k: L('مكان', 'Place'), t: L('البصرة', 'Basra') },
        { id: 'firms', x: 83, y: 66, kind: 'ctx', ev: 3, view: 'quant', k: L('سياق فقط', 'Context only'), t: L('بؤر FIRMS · 7 أيام', 'FIRMS hotspots · 7 days') },
      ],
      edges: [
        { a: 'claim', b: 'cl', label: L('تنقله', 'carried by') },
        { a: 'claim', b: 'img', label: L('يستند إلى', 'relies on') },
        { a: 'img', b: 'old', label: L('مطابقة لـ', 'matches') },
        { a: 'claim', b: 'place', label: L('موقعه', 'located at') },
        { a: 'place', b: 'firms', label: L('رصد', 'observed by'), dashed: true },
      ],
    },
    events: [
      { d: L('9 آب 2023', '9 August 2023'), t: L('أقدم نشر موثَّق للصورة', 'Earliest documented publication of the image'), tone: 'brand', ev: 2,
        gap: L('3 سنوات و4 أشهر', '3 years, 4 months') },
      { d: L('11 كانون الأول · 22:10', '11 December · 22:10'), t: L('أول ظهور للصورة في موجة التداول الحالية', 'Image first appears in the current wave'), tone: 'ink', ev: 1 },
      { d: L('12 كانون الأول · 07:40', '12 December · 07:40'), t: L('23 مصدراً تنقل الادعاء', '23 sources carry the claim'), tone: 'ink', ev: 1 },
      { d: L('12 كانون الأول · 08:02', '12 December · 08:02'), t: L('تتبّع الصورة إلى نشرها الأسبق', 'Image traced to its earlier publication'), tone: 'brand', ev: 2 },
      { d: L('الآن', 'Now'), t: L('الحكم بانتظار المحلِّل', 'Verdict awaits the analyst'), tone: 'gold', final: true },
    ],
    chart: {
      title: L('رصدات FIRMS اليومية في محيط البصرة', 'Daily FIRMS detections around Basra'),
      sub: L('عدد البؤر الحرارية يومياً · 6 إلى 12 كانون الأول 2026', 'Thermal hotspots per day · 6 to 12 December 2026'),
      unit: L('بؤرة', 'hotspots'),
      xLabel: L('اليوم', 'Day'), yLabel: L('بؤر حرارية', 'Hotspots'),
      rows: [14, 12, 15, 13, 14, 12, 13].map((v, i) => ({ x: DAY_LABELS[i], v })),
      note: L(
        'العدد اليومي ثابت تقريباً لأن مصدره مشاعل الغاز الدائمة. لذلك لا يُستخدم وجود بؤرة أو غيابها أساساً للحكم.',
        'The daily count is nearly flat because it comes from permanent gas flares. That is why a hotspot’s presence or absence is not used as the basis of the verdict.',
      ),
      tiles: [
        { v: '12–15', t: L('بؤرة يومياً، كل يوم', 'hotspots a day, every day'), s: L('مصدرها مشاعل الغاز الدائمة في حقول الجنوب', 'From permanent gas flares in the southern fields'),
          focus: { hl: [], ref: { v: 13.3, label: L('المتوسط · نحو 13 يومياً', 'Average · about 13 a day') } } },
        { v: '0', t: L('وزنها في الحكم', 'weight in the verdict'), s: L('وجود بؤرة أو غيابها لا يحسم الادعاء', 'A hotspot’s presence or absence settles nothing') },
      ],
    },
    briefLine: L('صورة حريق قرب البصرة', 'Fire image near Basra'),
  },

  b: {
    id: 'b', developmentId: 'marsh',
    name: L('الحالة ب · هور الحمّار', 'Case B · Al-Hammar Marshes'),
    short: L('الحالة ب', 'Case B'),
    question: L('هل تراجعت المياه السطحية في هور الحمّار بنسبة 75%؟', 'Did surface water in Al-Hammar Marshes fall by 75%?'),
    evidence: [
      { n: 1, d: 'osint', tag: TAGS.sup,
        title: L('تجميع التقارير: «تراجع 75%»', 'Report cluster: “down 75%”'),
        src: L('GDELT · 11 مصدراً · 12 كانون الأول', 'GDELT · 11 sources · 12 December'),
        view: 'timeline',
        detail: L('11 تقريراً تذكر النسبة نفسها (75%) دون ذكر سنة المقارنة. أول تقرير يعود إلى 10 كانون الأول.', 'Eleven reports cite the same figure (75%) without naming the comparison year. The first dates from 10 December.') },
      { n: 2, d: 'geoint', tag: TAGS.sup,
        title: L('MODIS Terra · 17 آب 2019', 'MODIS Terra · 17 August 2019'),
        src: L('NASA Worldview · ألوان زائفة', 'NASA Worldview · false colour'),
        view: 'imagery',
        detail: L('مشهد بألوان زائفة: الماء المكشوف يظهر داكناً والنبات أخضر. آب 2019 كان ذروة فيضان.', 'A false-colour scene: open water appears dark and vegetation green. August 2019 was a flood peak.') },
      { n: 3, d: 'geoint', tag: TAGS.sup,
        title: L('MODIS Terra · 14 آب 2026', 'MODIS Terra · 14 August 2026'),
        src: L('NASA Worldview · ألوان زائفة', 'NASA Worldview · false colour'),
        view: 'imagery',
        detail: L('المشهد نفسه بعد سبع سنوات، في الشهر نفسه وبالإعدادات نفسها.', 'The same scene seven years later, in the same month and with the same settings.') },
      { n: 4, d: 'data', tag: TAGS.basis,
        title: L('مساحة المياه السطحية، آب 2017–2026', 'Surface-water area, August 2017–2026'),
        src: L('Earth Engine · مقارنة الشهر نفسه', 'Earth Engine · same-month comparison'),
        view: 'quant',
        detail: L('مساحة المياه السطحية لشهر آب في عشر سنوات متتالية، محسوبة في Earth Engine على النطاق نفسه. هذا هو الرقم الذي يُبنى عليه الحكم.', 'August surface-water area for ten consecutive years, computed in Earth Engine over the same footprint. This is the number the verdict rests on.') },
    ],
    steps: [
      { who: L('وكيل المصادر', 'Source agent'), tool: 'bigquery.gdelt', text: L('استخرج الادعاء (75%) من 11 تقريراً', 'extracted the claim (75%) from 11 reports'), at: '08:10', ev: 1 },
      { who: L('وكيل الرصد', 'Observation agent'), tool: 'earthengine.reduce', text: L('قاس مساحة المياه في Earth Engine', 'measured water area in Earth Engine'), at: '08:14', ev: 4, view: 'quant' },
      { who: L('وكيل البيانات', 'Data agent'), tool: 'bigquery.compare', text: L('قارن بالذروة وبالوسيط', 'compared against peak and median'), at: '08:15', ev: 4, view: 'quant' },
      { who: L('Gemini', 'Gemini'), tool: 'gemini.explain', text: L('فسّر القياس دون توليد أرقام', 'explained the measurement, generating no numbers'), at: '08:16', findings: true },
    ],
    findings: [
      { text: L('مساحة المياه في آب 2026 تبلغ 290 كم²، وهي الأدنى في السلسلة 2017–2026.', 'Water area in August 2026 is 290 km², the lowest in the 2017–2026 series.'), cites: [4] },
      { text: L('نسبة 75% تصحّ فقط قياساً بذروة فيضان 2019. قياساً بوسيط آب 2017–2021 يبلغ التراجع 55%.', 'The 75% figure holds only against the 2019 flood peak. Against the August 2017–2021 median the decline is 55%.'), cites: [1, 4] },
      { text: L('الصور تسند الاتجاه بصرياً. سبب التراجع خارج ما يقيسه هذا التحليل.', 'The imagery supports the direction visually. The cause of the decline is outside what this analysis measures.'), cites: [2, 3] },
    ],
    limits: [
      L('دقة MODIS 250 متراً: المسطحات الصغيرة والمياه تحت النبات قد لا تُحتسب.', 'MODIS resolution is 250 m: small water bodies and water under vegetation may be missed.'),
      L('المقارنة لشهر آب فقط؛ التقلّب الموسمي خارجها.', 'The comparison covers August only; seasonal variation is outside it.'),
      L('القياس يحدّد المساحة لا السبب.', 'The measurement gives the area, not the cause.'),
    ],
    verdict: 'direction',
    parts: [
      { text: L('الاتجاه: المياه تراجعت', 'Direction: water has declined'), v: 'supported' },
      { text: L('المقدار: بنسبة 75%', 'Magnitude: by 75%'), v: 'overstated' },
      { text: L('السبب', 'Cause'), v: 'unmeasured' },
    ],
    imagery: {
      kind: 'compare',
      note: L(
        'الشهر نفسه في عامين مختلفين. الصورتان تُظهران الاتجاه، لكن الرقم يأتي من قياس Earth Engine في تبويب التحليل الكمّي، لا من تقدير بصري.',
        'The same month in two different years. The images show the direction, but the number comes from the Earth Engine measurement in the quantitative view, not from a visual estimate.',
      ),
      before: { src: '/imagery/hammar-2019-08-17.jpg', date: L('17 آب 2019', '17 August 2019'), alt: L('هور الحمّار من القمر الصناعي، 17 آب 2019', 'Al-Hammar Marshes from satellite, 17 August 2019'), cite: 2 },
      after: { src: '/imagery/hammar-2026-08-14.jpg', date: L('14 آب 2026', '14 August 2026'), alt: L('هور الحمّار من القمر الصناعي، 14 آب 2026', 'Al-Hammar Marshes from satellite, 14 August 2026'), cite: 3 },
      legend: [
        { c: '#0d1b2a', label: L('ماء مكشوف', 'Open water') },
        { c: '#3f9a3c', label: L('نبات', 'Vegetation') },
        { c: '#d9b58c', label: L('أرض جافة', 'Dry ground') },
      ],
      credit: L(`MODIS Terra، ألوان زائفة ${LTR('7-2-1')} · NASA Worldview`, 'MODIS Terra, false colour 7-2-1 · NASA Worldview'),
      drag: L('حرّك للمقارنة بين العامين', 'Drag to compare the two years'),
    },
    graph: {
      nodes: [
        { id: 'claim', x: 50, y: 12, kind: 'claim', k: L('الادعاء', 'Claim'), t: L('المياه تراجعت 75%', 'Water fell 75%') },
        { id: 'cl', x: 16, y: 44, kind: 'ev', ev: 1, k: L('ما يُنشر', 'Reported'), t: L('11 تقريراً · GDELT', '11 reports · GDELT') },
        { id: 'place', x: 84, y: 24, kind: 'ev', map: 'marsh', k: L('مكان', 'Place'), t: L('هور الحمّار', 'Al-Hammar Marshes') },
        { id: 'modis', x: 84, y: 62, kind: 'ev', ev: 2, view: 'imagery', k: L('ما يُرصد', 'Observed'), t: L('MODIS · آب 2019 و2026', 'MODIS · Aug 2019 and 2026') },
        { id: 'ee', x: 50, y: 49, kind: 'basis', ev: 4, view: 'quant', k: L('أساس الحكم', 'Basis of verdict'), t: L('قياس Earth Engine', 'Earth Engine measurement') },
        { id: 'res', x: 50, y: 85, kind: 'out', view: 'quant', k: L('النتيجة', 'Result'), t: L(`${LTR('−55%')} عن الوسيط · ${LTR('−75%')} عن ذروة 2019`, '−55% vs median · −75% vs 2019 peak') },
      ],
      edges: [
        { a: 'claim', b: 'cl', label: L('تنقله', 'carried by') },
        { a: 'claim', b: 'place', label: L('موقعه', 'located at') },
        { a: 'claim', b: 'ee', label: L('يُختبر بـ', 'tested by') },
        { a: 'ee', b: 'res', label: L('يُنتج', 'yields') },
        { a: 'place', b: 'modis', label: L('رصد', 'observed by') },
        { a: 'modis', b: 'ee', label: L('يسنده بصرياً', 'visual support'), dashed: true },
      ],
    },
    events: [
      { d: L('آب 2019', 'August 2019'), t: L('ذروة الفيضان: أعلى مساحة مياه في السلسلة', 'Flood peak: largest water area in the series'), tone: 'brand', ev: 2 },
      { d: L('2021–2023', '2021–2023'), t: L('تراجع متواصل عاماً بعد عام', 'Year-on-year decline'), tone: 'ink', ev: 4 },
      { d: L('10 كانون الأول 2026', '10 December 2026'), t: L('أول تقرير يذكر نسبة 75%', 'First report to cite 75%'), tone: 'ink', ev: 1 },
      { d: L('12 كانون الأول · 06:15', '12 December · 06:15'), t: L('11 مصدراً تنقل الادعاء', '11 sources carry the claim'), tone: 'ink', ev: 1 },
      { d: L('12 كانون الأول · 08:14', '12 December · 08:14'), t: L('قياس Earth Engine لشهر آب عبر عشر سنوات', 'Earth Engine measures August across ten years'), tone: 'brand', ev: 4 },
    ],
    chart: {
      title: L('مساحة المياه السطحية في هور الحمّار، شهر آب', 'Surface-water area in Al-Hammar Marshes, August'),
      sub: L('كم² · مقارنة الشهر نفسه عبر السنوات · Earth Engine', 'km² · same-month comparison across years · Earth Engine'),
      unit: L('كم²', 'km²'),
      xLabel: L('السنة', 'Year'), yLabel: L('كم²', 'km²'),
      rows: [640, 410, 1160, 930, 650, 390, 310, 350, 320, 290].map((v, i) => ({ x: String(2017 + i), v, hl: i === 2 || i === 9 })),
      ref: { v: 650, label: L('وسيط آب 2017–2021 · 650 كم²', 'August median 2017–2021 · 650 km²') },
      note: L(
        'القياس من Earth Engine، والتفسير من Gemini. لا يولّد النموذج رقماً من صورتين.',
        'Earth Engine measures; Gemini explains. The model never produces a number from two pictures.',
      ),
      tiles: [
        { v: '−75%', t: L('قياساً بذروة 2019', 'against the 2019 peak'), s: L('الأساس الذي يستخدمه الادعاء: سنة فيضان استثنائية', 'The baseline the claim uses: an exceptional flood year'),
          focus: { hl: [2, 9], ref: { v: 1160, label: L('ذروة 2019 · 1,160 كم²', '2019 peak · 1,160 km²') } } },
        { v: '−55%', t: L('قياساً بوسيط آب 2017–2021', 'against the August 2017–2021 median'), s: L('أساس أعدل: الاتجاه مدعوم، والمقدار مبالَغ فيه', 'A fairer baseline: direction supported, magnitude overstated'),
          focus: { hl: [0, 1, 2, 3, 4, 9], ref: { v: 650, label: L('وسيط آب 2017–2021 · 650 كم²', 'August median 2017–2021 · 650 km²') } } },
      ],
    },
    briefLine: L('مياه هور الحمّار', 'Al-Hammar Marshes water'),
  },
};

export const VIEWS = [
  { id: 'imagery', label: L('مقارنة الصور', 'Imagery comparison'), icon: 'image' },
  { id: 'graph', label: L('الشبكة المعرفية', 'Knowledge graph'), icon: 'graph' },
  { id: 'timeline', label: L('الخط الزمني', 'Timeline'), icon: 'timeline' },
  { id: 'quant', label: L('التحليل الكمّي', 'Quantitative analysis'), icon: 'bars' },
];

export const STUDIO_TEXT = {
  question: L('السؤال الاستخباري', 'Intelligence question'),
  caseLabel: L('الحالة', 'Case'),
  library: L('مكتبة الأدلة', 'Evidence library'),
  noMeasured: L('لا أدلة مقيسة لهذا السؤال.', 'No measured evidence for this question.'),
  agents: L('نشاط الوكلاء', 'Agent activity'),
  canvas: L('لوحة التحليل', 'Analysis canvas'),
  canvasSub: L('لوحة واحدة، أربع زوايا للدليل نفسه', 'One canvas, four views of the same evidence'),
  viewLabel: L('طريقة العرض', 'View'),
  findings: L('النتائج', 'Findings'),
  limits: L('حدود الأدلة', 'Evidence limitations'),
  verdict: L('حكم المحلِّل', 'Analyst verdict'),
  proposes: L('اقتراح Gemini، والقرار للمحلِّل', 'Gemini proposes, the analyst decides'),
  proposed: L('الحكم المقترح', 'Proposed verdict'),
  confirm: L('اعتماد الحكم', 'Confirm verdict'),
  moreEvidence: L('طلب أدلة إضافية', 'Request more evidence'),
  addToBrief: L('أضف إلى الإحاطة', 'Add to briefing'),
  confirmed: L('اعتمده المحلِّل المناوب · 08:21', 'Confirmed by the duty analyst · 08:21'),
  returned: L('أُعيد لطلب أدلة إضافية؛ لا يدخل الإحاطة قبل اعتماد حكمه.', 'Returned for more evidence; it stays out of the brief until a verdict is confirmed.'),
  reopen: L('إعادة فتح', 'Reopen'),
  added: L('أُضيف إلى إحاطة اليوم', 'Added to today’s brief'),
  openBrief: L('افتح الإحاطة', 'Open the brief'),
  analyst: L('المحلِّل', 'Analyst'),
  awaiting: L('بانتظار الحكم', 'verdict pending'),
  analystDone: L('اعتمد الحكم', 'confirmed the verdict'),
  analystReturned: L('طلب أدلة إضافية', 'requested more evidence'),
  graphNote: L(
    'الشبكة تربط الادعاء بمصادره وأماكنه وأدلته. الخط المتقطع يعني «سياق فقط». لا أفراد ولا حسابات شخصية في هذه الشبكة.',
    'The graph links the claim to its sources, places and evidence. A dashed line means “context only”. No individuals or personal accounts appear in this graph.',
  ),
  timelineNote: L('الأحداث مرتّبة زمنياً؛ المسافات ليست بمقياس زمني.', 'Events are in time order; spacing is not to scale.'),
  showTable: L('جدول', 'Table'),
  showChart: L('رسم', 'Chart'),
  citesEvidence: L('الدليل رقم', 'Evidence item'),
  showInCanvas: L('اعرضه في اللوحة', 'Show in the canvas'),
  showOnMap: L('اعرضه على الخريطة', 'Show on the map'),
  graphHint: L('اختر عنصراً لترى روابطه.', 'Select a node to see its links.'),
  links: L('الروابط', 'Links'),
  focusHint: L('اختر بطاقة لتغيير أساس المقارنة في الرسم.', 'Select a tile to change the baseline shown in the chart.'),
  goVerdict: L('انتقل إلى الحكم', 'Go to the verdict'),
  goFindings: L('انتقل إلى النتائج', 'Go to the findings'),
  earlier: L('الأقدم', 'Earliest'),
  later: L('الأحدث', 'Latest'),
};
