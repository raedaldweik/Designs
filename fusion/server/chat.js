// What happens to one chat request. Same rules as the reference assistant:
//   1. a suggested question with no model on the server (or FORCE_SCENARIOS) is a direct tool run;
//   2. free-form text with no model runs the nearest direct tool run, or says what is needed;
//   3. otherwise the live agents answer; if they fail, the same tools run directly.
import { listScenarios, getRunner } from './scenarios.js';
import { makeCtx } from './store.js';
import * as llm from './llm.js';
import { streamChat } from './agent.js';

const FORCE_SCENARIOS = /^(1|true|yes|on)$/i.test(process.env.FORCE_SCENARIOS || '');

export const scenariosPayload = (lang) => ({
  scenarios: listScenarios(lang),
  llm_enabled: llm.llmEnabled(),
  model: llm.llmEnabled() ? llm.displayModel() : null,
});

// Free-form text → the closest direct tool run. Specific topics first, the overview last.
const ROUTES = [
  ['case_a', /basra|fire|image|photo|البصره|البصرة|حريق|صوره|صورة/i],
  ['case_b', /marsh|hammar|surface.?water|75|الحمار|هور|الاهوار|المياه السطحيه|المياه السطحية/i],
  ['dev:oil', /\boil\b|export|النفط|صادرات/i],
  ['dev:dust', /dust|storm|anbar|غبار|عاصفه|عاصفة|ترابيه|ترابية|الانبار/i],
  ['dev:wheat', /wheat|nineveh|price|القمح|نينوى|اسعار/i],
  ['dev:tharthar', /tharthar|lake|الثرثار|بحيره|بحيرة/i],
  ['brief_today', /brief|احاط/i],
  ['verification', /verif|gap|status|pending|await|تحقق|فجو|بانتظار/i],
  ['sources', /source|method|scope|limit|مصادر|منهج|نطاق|حدود/i],
  ['watch_picture', /watch|picture|morning|\bnew\b|today|overview|summary|development|الرصد|الصباح|جديد|اليوم|ملخص|تطورات/i],
];
// Arabic is matched without diacritics and with the hamza forms folded.
const fold = (s) => String(s).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا');
function nearest(message, lang) {
  const text = fold(message);
  const id = ROUTES.find(([, re]) => re.test(text))?.[0];
  if (!id) return null;
  const label = id.startsWith('dev:') ? null : listScenarios(lang).find((s) => s.id === id)?.label;
  return { id, label, runner: getRunner(id) };
}

const plain = (ctx, answer) => ({ type: 'final', answer, trace: [], charts: [], citations: [], actions: [], usage: null, model: null });
const NO_MODEL = {
  ar: '**الأسئلة الحرّة تحتاج إلى إعداد بيانات اعتماد النموذج اللغوي على الخادم.** الأسئلة المقترحة أدناه تعمل كاملةً من دونها. لتفعيل المحادثة الحرّة، أضف بيانات اعتماد النموذج إلى بيئة الخادم (انظر ملف README) ثم أعد التشغيل.',
  en: '**Free-form questions need the language-model credentials configured on the server.** The suggested questions below run in full without them. To enable free-form chat, add the model credentials to the server environment (see the README) and restart.',
};

/** Run the nearest direct tool run and say that this is what it is. */
async function* direct(ctx, near, why) {
  yield { type: 'step', status: 'done', agent: 'system', tool: 'fallback', detail: why };
  for await (const ev of near.runner(ctx)) {
    if (ev.type === 'final' && near.label) {
      const note = ctx.ar ? `*أقرب تشغيل مباشر للأدوات: ${near.label}*` : `*Closest direct tool run: ${near.label}*`;
      yield { ...ev, answer: `${note}\n\n${ev.answer}` };
    } else yield ev;
  }
}

function cleanHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const turns = [];
  for (const m of raw.slice(-12)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.text !== 'string' || !m.text.trim()) continue;
    const text = m.text.trim().slice(0, 6000);
    const last = turns[turns.length - 1];
    if (last?.role === m.role) last.text += `\n\n${text}`;
    else turns.push({ role: m.role, text });
  }
  while (turns.length && turns[0].role !== 'user') turns.shift();
  return turns;
}

export async function* chat(body, signal) {
  const lang = body.lang === 'en' ? 'en' : 'ar';
  const ctx = makeCtx(lang, body.state);
  const message = String(body.message).trim();
  const scripted = getRunner(body.scenario_id);

  if (scripted && (!llm.llmEnabled() || FORCE_SCENARIOS)) { yield* scripted(ctx); return; }
  if (!llm.llmEnabled()) {
    const near = nearest(message, lang);
    if (near) yield* direct(ctx, near, ctx.ar ? 'لا نموذج لغوي على الخادم؛ تشغيل أقرب أدوات مباشرة' : 'no language model on the server; running the closest tools directly');
    else yield plain(ctx, NO_MODEL[lang]);
    return;
  }

  try {
    yield* streamChat({ ctx, message, history: cleanHistory(body.history), signal });
  } catch (e) {
    if (signal?.aborted) return;
    const reason = llm.describeError(e);
    console.error(`live agent failed: ${reason}`);
    const near = scripted ? { runner: scripted, label: null } : nearest(message, lang);
    yield { type: 'reset' };
    if (near) {
      yield* direct(ctx, near, ctx.ar ? 'الوكيل الحي غير متاح؛ تشغيل الأدوات نفسها مباشرة' : `live agent unavailable (${e?.name || 'error'}); running the same tools directly`);
    } else {
      yield plain(ctx, ctx.ar
        ? `تعذّر على الوكيل الحي إكمال الطلب: \`${reason}\`. أعد المحاولة، أو استخدم أحد الأسئلة المقترحة.`
        : `The live agent hit an error: \`${reason}\`. Try again, or use a suggested question.`);
    }
  }
}
