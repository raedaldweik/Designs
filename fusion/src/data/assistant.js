// Text for the Digital Assistant page. The questions, answers and agent steps
// themselves come from the server (see /server); this is only the interface.
const L = (ar, en) => ({ ar, en });

export const AX = {
  recent: L('المحادثات الأخيرة', 'Recent conversations'),
  newChat: L('+ محادثة جديدة', '+ New conversation'),
  newTitle: L('محادثة جديدة', 'New conversation'),
  rename: L('إعادة تسمية', 'Rename'),
  remove: L('حذف', 'Delete'),
  chatOptions: L('خيارات المحادثة', 'Conversation options'),
  agentSystem: L('منظومة الوكلاء', 'Agent system'),
  liveNote: L(
    ['منظومة وكلاء حيّة · ', 'مشرف يستدعي الدوال', ' · خمسة وكلاء متخصصين'],
    ['Live multi-agent · ', 'function-calling supervisor', ' · five specialist agents'],
  ),
  directNote: L(
    'تشغيل مباشر للأدوات. المحادثة الحرّة تحتاج إلى بيانات اعتماد النموذج على الخادم',
    'Direct tool runs. Free-form chat needs the model credentials on the server',
  ),
  role: L('المحلِّل المناوب', 'Duty analyst'),
  welcome: L(
    'صباح الخير. اسأل عن أي تطور قيد المتابعة، أو عن الأدلة وراء حكم، أو عن إحاطة اليوم، أو شغّل أحد الأسئلة المقترحة أدناه. كل حكم يبقى مقترحاً إلى أن تعتمده في استوديو الدمج.',
    'Good morning. Ask about any development on watch, the evidence behind a verdict or today’s brief, or run one of the suggested questions below. Every verdict stays a proposal until you confirm it in Fusion Studio.',
  ),
  placeholder: L('اسأل عن الرصد: التطورات، الأدلة، الأحكام، الإحاطة', 'Ask about the watch: developments, evidence, verdicts, the brief'),
  send: L('إرسال', 'Send'),
  writing: L('يكتب…', 'writing…'),
  working: L('الوكلاء يعملون…', 'agents working…'),
  stepsSoFar: (n) => L(`خطوات الوكلاء حتى الآن: ${n}`, `${n} agent ${n === 1 ? 'step' : 'steps'} so far`),
  voiceLang: L('لغة الإدخال الصوتي (العربية / English)', 'Toggle voice language (English / العربية)'),
  speak: (name) => L(`تحدّث بدل الكتابة (${name})`, `Speak instead of typing (${name})`),
  noSpeech: L('التعرّف على الكلام غير مدعوم في هذا المتصفح. جرّب Chrome.', 'Speech recognition is not supported in this browser. Try Chrome.'),
  spokenOn: L('الإجابات المنطوقة: مفعّلة', 'Spoken answers: on'),
  spokenOff: L('الإجابات المنطوقة: متوقفة', 'Spoken answers: off'),

  // answers
  emptyAnswer: L('_(إجابة فارغة)_', '_(empty answer)_'),
  openCite: L('افتح المقطع المستشهد به', 'Open the cited passage'),
  draft: L('مسودة', 'Draft'),
  draftNote: L('بانتظار قرار المحلِّل. لم يُعتمد شيء.', 'queued for the analyst’s decision. Nothing has been confirmed.'),
  openTarget: { studio: L('افتح في استوديو الدمج', 'Open in Fusion Studio'), briefs: L('افتح الإحاطة', 'Open the brief'), watch: L('افتح على الخريطة', 'Open on the map') },
  trace: (n, a) => L(`مسار الوكلاء · الخطوات: ${n} · الوكلاء: ${a}`, `Agent trace · ${n} step${n !== 1 ? 's' : ''} · ${a} agent${a !== 1 ? 's' : ''}`),
  fullTraceTip: L('المسار الكامل: كل انتقال بين الوكلاء وكل استدعاء أداة وعدد الرموز', 'Full trace: every agent hop, tool call and token count'),
  fullTrace: L('المسار الكامل', 'Full trace'),
  tokens: (n) => L(`${n} رمز`, `${n} tokens`),
  llmCalls: (n) => L(`استدعاءات النموذج: ${n}`, `${n} LLM calls`),
  promptCompletion: (p, c) => L(`${p} مدخلات / ${c} مخرجات`, `${p} prompt / ${c} completion`),
  firstToken: (s) => L(`أول رمز ${s} ث`, `first token ${s} s`),
  wall: (s) => L(`${s} ث`, `${s} s`),
  wallLong: (s, f) => L(`المدة ${s} ث · أول رمز ${f}`, `${s} s wall · first token ${f}`),
  thinking: (l) => L(`تفكير ${l}`, `thinking ${l}`),
  toolSteps: (n) => L(`خطوات الأدوات: ${n}`, `${n} tool step${n !== 1 ? 's' : ''}`),
  question: L('السؤال', 'Question'),
  traceIn: L('المدخل', 'in'),
  traceOut: L('الناتج', 'out'),
  unknown: L('(غير معروف)', '(unknown)'),
  toolCalls: L('استدعاءات الأدوات: كل انتقال بين الوكلاء', 'Tool calls: every agent hop'),
  noCalls: L('لا استدعاءات أدوات مسجّلة لهذه الإجابة.', 'No tool calls recorded for this answer.'),
  passages: L('المصادر المسترجعة', 'Retrieved sources'),
  open: L('افتح ↗', 'open ↗'),
  passage: L('المقطع المسترجع', 'Retrieved passage'),
  noText: L('(لا نص)', '(no text)'),
  close: L('إغلاق', 'Close'),
  value: L('القيمة', 'Value'),
  chart: L('رسم بياني', 'Chart'),
  mapOpen: L('افتح على خريطة الرصد', 'Open on the watch map'),
  askAbout: (title) => L(`ماذا نعرف عن «${title}»، وما مدى متانة ما وراءه من أدلة؟`, `What do we know about “${title}”, and how solid is the evidence behind it?`),

  // errors
  errEmpty: L('انتهى البث دون إجابة. أعد المحاولة.', 'The stream ended without an answer. Try again.'),
  errNet: L('تعذّر الوصول إلى المساعد. تحقّق من الاتصال ثم أعد المحاولة.', 'Could not reach the assistant. Check the connection and try again.'),
  errHttp: (code) => L(`تعذّر إكمال الطلب (الرمز ${code}). أعد المحاولة.`, `The request could not be completed (code ${code}). Try again.`),
  errIdle: L('لا ردّ من الوكيل منذ 75 ثانية، وقد يكون النموذج مزدحماً. أعد المحاولة أو استخدم أحد الأسئلة المقترحة.', 'No response from the agent for 75 s; the model may be saturated. Try again or use a suggested question.'),
  errBusy: L('المساعد مشغول الآن. أعد المحاولة بعد لحظات.', 'The assistant is busy. Try again in a moment.'),
  errRate: L('أسئلة كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.', 'Too many questions in a short time. Wait a minute and try again.'),
};

/** The agents behind the assistant: chip colour and label. Colours avoid the verdict palette. */
export const AGENTS = {
  fusion_supervisor: { bg: 'rgba(31,75,143,0.10)', fg: '#12305f', label: L('المشرف', 'supervisor') },
  osint_agent: { bg: 'rgba(184,133,46,0.15)', fg: '#7a5618', label: L('ما يُنشر · OSINT', 'OSINT · reported') },
  geoint_agent: { bg: 'rgba(15,95,102,0.11)', fg: '#0f5f66', label: L('ما يُرصد · GEOINT', 'GEOINT · observed') },
  data_agent: { bg: 'rgba(74,58,167,0.11)', fg: '#4a3aa7', label: L('ما يُقاس · بيانات', 'data · measured') },
  verification_agent: { bg: 'rgba(122,42,102,0.10)', fg: '#7a2a66', label: L('التحقق', 'verification') },
  briefing_agent: { bg: 'rgba(138,106,78,0.15)', fg: '#5c3f2a', label: L('الإحاطة', 'briefing') },
  system: { bg: 'rgba(100,116,139,0.12)', fg: '#475569', label: L('النظام', 'system') },
};
export const AGENT_ORDER = ['fusion_supervisor', 'osint_agent', 'geoint_agent', 'data_agent', 'verification_agent', 'briefing_agent'];
