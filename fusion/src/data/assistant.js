import { L } from './common';

// The Gemini assistant in this demo answers from a prepared set of questions.
// Each answer is a sequence of text runs and citation markers; `sources` are the
// numbered references. In production the same shape comes back from Gemini,
// grounded in the evidence store.

const T = (ar, en) => ({ t: L(ar, en) });
const C = (n) => ({ c: n });

export const QA = {
  changed: {
    q: L('ما الذي تغيّر منذ أمس؟', 'What changed since yesterday?'),
    keys: ['تغيّر', 'تغير', 'أمس', 'جديد', 'changed', 'yesterday', 'new'],
    trace: L('قارن قائمة المتابعة بين 11 و12 كانون الأول', 'compared the watchlist between 11 and 12 December'),
    a: [
      T('دخل تطوران جديدان قائمة المتابعة: صورة حريق متداولة قرب البصرة', 'Two new developments joined the watchlist: a fire image circulating near Basra'), C(1),
      T('، وادعاء بتراجع المياه السطحية في هور الحمّار بنسبة 75%', ', and a claim that surface water in Al-Hammar Marshes fell 75%'), C(2),
      T('. لم يُتحقَّق من أيٍّ منهما بعد. أحكام التطورات الأربعة الأخرى لم تتغيّر.', '. Neither has been verified yet. Verdicts on the other four developments are unchanged.'),
    ],
    sources: [
      L('تجميع GDELT: «حريق قرب البصرة»، 23 مصدراً، آخر تحديث 07:40', 'GDELT cluster: “fire near Basra”, 23 sources, updated 07:40'),
      L('تجميع GDELT: «تراجع 75%»، 11 مصدراً، آخر تحديث 06:15', 'GDELT cluster: “down 75%”, 11 sources, updated 06:15'),
    ],
  },
  feeds: {
    q: L('ما المصادر التي تغذّي قائمة المتابعة؟', 'Which sources feed the watchlist?'),
    keys: ['مصادر', 'تغذ', 'sources', 'feed', 'gdelt', 'data'],
    trace: L('قرأ سجلّ مصادر البيانات', 'read the data-source registry'),
    a: [
      T('ثلاثة أنواع من المصادر المفتوحة. ما يُنشر: تجميعات التقارير من GDELT في BigQuery والمنشورات الرسمية', 'Three kinds of open source. Reported: report clusters from GDELT in BigQuery and official publications'), C(1),
      T('. ما يُرصد: بيانات رصد الأرض مثل MODIS و NASA FIRMS عبر Earth Engine', '. Observed: Earth observation data such as MODIS and NASA FIRMS through Earth Engine'), C(2),
      T('. ما يُقاس: الإحصاءات العامة المنشورة', '. Measured: published public statistics'), C(3),
      T('. البحث على الويب يُستخدم عند الطلب فقط، لا كتغذية دائمة. لا تُرصد حسابات الأفراد ولا وسائل التواصل الاجتماعي.', '. Web search is used on demand only, never as a standing feed. Individuals and social media accounts are not monitored.'),
    ],
    sources: [
      L('سجلّ المصادر: GDELT في BigQuery، المنشورات الرسمية', 'Source registry: GDELT in BigQuery, official publications'),
      L('سجلّ المصادر: Earth Engine، NASA FIRMS', 'Source registry: Earth Engine, NASA FIRMS'),
      L('سجلّ المصادر: الإحصاءات العامة', 'Source registry: public statistics'),
    ],
  },
  hotspot: {
    q: L('لماذا لا يكفي غياب بؤرة حرارية لنفي الحريق؟', 'Why isn’t a missing hotspot enough to rule out the fire?'),
    keys: ['بؤرة', 'حرارية', 'غياب', 'حريق', 'hotspot', 'firms', 'fire', 'missing'],
    trace: L('استرجع أدلة الحالة أ: النشر الأسبق وسلسلة FIRMS', 'retrieved Case A evidence: earlier publication and the FIRMS series'),
    a: [
      T('لأن FIRMS يرصد قرب البصرة بؤراً يومية مصدرها مشاعل الغاز', 'Because FIRMS records daily hotspots near Basra from gas flares'), C(2),
      T('، والغيوم وتوقيت مرور القمر قد يحجبان حريقاً حقيقياً. ما يناقض الادعاء هو دليل إيجابي: نشر الصورة نفسها في 9 آب 2023', ', and cloud or overpass timing can hide a real fire. What contradicts the claim is positive evidence: the same image was published on 9 August 2023'), C(1),
      T('. وقوع حريق آخر أمس يبقى سؤالاً مفتوحاً.', '. Whether another fire happened yesterday stays an open question.'),
    ],
    sources: [
      L('أقدم نشر موثَّق للصورة، نسخة مؤرشفة على الويب', 'Earliest documented publication, archived web copy'),
      L('NASA FIRMS، محيط البصرة، آخر 7 أيام', 'NASA FIRMS, Basra area, last 7 days'),
    ],
  },
  seventyFive: {
    q: L('لماذا لا نعتمد نسبة 75% كما وردت؟', 'Why not accept the 75% figure as reported?'),
    keys: ['75', 'نسبة', 'الحمّار', 'الحمار', 'هور', 'مياه', 'marsh', 'hammar', 'water', 'figure', 'percent'],
    trace: L('استرجع أدلة الحالة ب: سلسلة Earth Engine وصور MODIS', 'retrieved Case B evidence: the Earth Engine series and the MODIS scenes'),
    a: [
      T('لأنها تقارن آب 2026 بآب 2019، وهي سنة فيضان استثنائية', 'Because it compares August 2026 with August 2019, an exceptional flood year'), C(2),
      T('. قياساً بوسيط آب 2017–2021 يبلغ التراجع 55%', '. Against the August 2017–2021 median the decline is 55%'), C(2),
      T('. الصور تسند الاتجاه', '. The imagery supports the direction'), C(1),
      T('، أما السبب فخارج ما يقيسه التحليل.', '; the cause is outside what the analysis measures.'),
    ],
    sources: [
      L('MODIS Terra، آب 2019 وآب 2026، NASA Worldview', 'MODIS Terra, August 2019 and August 2026, NASA Worldview'),
      L('Earth Engine، مساحة المياه السطحية لشهر آب 2017–2026', 'Earth Engine, August surface-water area 2017–2026'),
    ],
  },
  gap: {
    q: L('ما أهم فجوة استخبارية اليوم؟', 'What is today’s most important intelligence gap?'),
    keys: ['فجوة', 'فجوات', 'gap', 'unknown', 'unresolved'],
    trace: L('قرأ قسم الفجوات في إحاطة اليوم', 'read the gaps section of today’s brief'),
    a: [
      T('أهمها أن وقوع حريق فعلي قرب البصرة يوم 11 كانون الأول غير محسوم. الصورة المتداولة قديمة', 'The main one is that an actual fire near Basra on 11 December is unresolved. The circulating image is old'), C(2),
      T('، لكن ذلك لا يثبت ولا ينفي حريقاً آخر، والتقارير نفسها لا تقدّم دليلاً مستقلاً', ', but that neither proves nor rules out another fire, and the reports themselves offer no independent evidence'), C(1),
      T('.', '.'),
    ],
    sources: [
      L('تجميع GDELT، «حريق قرب البصرة»، 23 مصدراً', 'GDELT cluster, “fire near Basra”, 23 sources'),
      L('أقدم نشر موثَّق للصورة، 9 آب 2023', 'Earliest documented publication of the image, 9 August 2023'),
    ],
  },
  confidence: {
    q: L('لماذا ثقة الحكم على هور الحمّار متوسطة لا عالية؟', 'Why is the Al-Hammar judgment moderate confidence, not high?'),
    keys: ['ثقة', 'متوسطة', 'confidence', 'moderate', 'sure', 'certain'],
    trace: L('قرأ حدود الأدلة في الحالة ب', 'read the evidence limitations of Case B'),
    a: [
      T('القياس نفسه متين: مقارنة الشهر نفسه عبر عشر سنوات في Earth Engine', 'The measurement itself is sound: a same-month comparison across ten years in Earth Engine'), C(1),
      T('. لكن ثلاثة حدود تمنع الثقة العالية: دقة MODIS البالغة 250 متراً قد تُغفل المسطحات الصغيرة والمياه تحت النبات، والمقارنة لشهر آب وحده، والقياس يحدّد المساحة لا السبب', '. Three limits keep it from high confidence: MODIS’s 250 m resolution can miss small water bodies and water under vegetation, the comparison covers August only, and the measurement gives area, not cause'), C(2),
      T('.', '.'),
    ],
    sources: [
      L('Earth Engine، مساحة المياه السطحية لشهر آب 2017–2026', 'Earth Engine, August surface-water area 2017–2026'),
      L('حدود الأدلة المسجَّلة في تحقيق هور الحمّار', 'Evidence limitations recorded in the Al-Hammar investigation'),
    ],
  },
};

/** Which questions to suggest, by where the analyst is. */
export const SUGGESTIONS = {
  watch: ['changed', 'feeds', 'hotspot', 'seventyFive'],
  'studio:a': ['hotspot', 'feeds', 'gap'],
  'studio:b': ['seventyFive', 'confidence', 'feeds'],
  briefs: ['gap', 'confidence', 'changed'],
};

export const ASSISTANT_TEXT = {
  title: L('Gemini', 'Gemini'),
  sub: L('كل إجابة موثّقة بمصادرها', 'Every answer cites its sources'),
  hello: L(
    'صباح الخير. أجيب عن قائمة المتابعة والتحقيقات وإحاطة اليوم، ومع كل إجابة مصادرها.',
    'Good morning. I answer questions about the watchlist, the investigations and today’s brief, and every answer comes with its sources.',
  ),
  placeholder: {
    watch: L('اسأل عن قائمة المتابعة…', 'Ask about the watchlist…'),
    studio: L('اسأل عن هذا التحقيق…', 'Ask about this investigation…'),
    briefs: L('اسأل عن هذه الإحاطة…', 'Ask about this brief…'),
  },
  send: L('إرسال', 'Send'),
  full: L('ملء الشاشة', 'Full screen'),
  dock: L('تصغير', 'Dock'),
  suggested: L('أسئلة مقترحة', 'Suggested questions'),
  fallback: L(
    'في هذا العرض التجريبي أجيب من مجموعة أسئلة معدّة سلفاً، ولم أجد بينها ما يطابق سؤالك. في النظام الفعلي يجيب Gemini من مخزن الأدلة مع الاستشهادات. جرّب أحد الأسئلة المقترحة.',
    'In this demo I answer from a prepared set of questions, and none of them matches yours. In the live system Gemini answers from the evidence store, with citations. Try one of the suggested questions.',
  ),
  thinking: L('يبحث في مخزن الأدلة…', 'Searching the evidence store…'),
};

/** Match free text to a prepared question (very small keyword matcher). */
export function matchQuestion(text) {
  const s = text.toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const [id, qa] of Object.entries(QA)) {
    const score = qa.keys.reduce((n, k) => n + (s.includes(k.toLowerCase()) ? 1 : 0), 0);
    if (score > bestScore) { best = id; bestScore = score; }
  }
  return best;
}
