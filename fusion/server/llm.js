// One place that knows how to talk to the language models.
//
//   provider()      anthropic | gemini | none, fixed for the life of the process
//   activeModel()   the model serving traffic (resolved against what the key can see)
//   createChat()    a tool-calling conversation with the same surface on both providers
//
// Configuration, all through the environment (never in code):
//   LLM_PROVIDER      auto (default) | anthropic | gemini | none
//   ANTHROPIC_API_KEY Claude through the official Anthropic SDK
//   GEMINI_API_KEY    (or GOOGLE_API_KEY) Gemini through the generateContent REST API
//   MODEL             pin a model id; otherwise the first preferred model the key can see
//   MODEL_LABEL       what the interface shows as the model name
//   THINKING_LEVEL    LOW (default) | MEDIUM | HIGH
// Auto picks Anthropic when its key is present, else Gemini, else no model: the
// suggested questions then run as direct tool runs and free-form chat says so.

const env = process.env;
const ANTHROPIC_KEY = (env.ANTHROPIC_API_KEY || '').trim();
const GEMINI_KEY = (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '').trim();
const LLM_PROVIDER = (env.LLM_PROVIDER || 'auto').trim().toLowerCase();
const GEMINI_BASE = (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');

export const THINKING_LEVEL = (env.THINKING_LEVEL || 'LOW').trim().toUpperCase() || 'LOW';
const EFFORT = { LOW: 'low', MEDIUM: 'medium', HIGH: 'high' }[THINKING_LEVEL] || 'low';
export const HTTP_TIMEOUT_MS = Number(env.LLM_HTTP_TIMEOUT_MS || env.GEMINI_HTTP_TIMEOUT_MS || 45000);

export function provider() {
  if (LLM_PROVIDER === 'none') return 'none';
  if (LLM_PROVIDER === 'anthropic') return ANTHROPIC_KEY ? 'anthropic' : 'none';
  if (LLM_PROVIDER === 'gemini') return GEMINI_KEY ? 'gemini' : 'none';
  if (ANTHROPIC_KEY) return 'anthropic';
  return GEMINI_KEY ? 'gemini' : 'none';
}
export const PROVIDER = provider();
export const llmEnabled = () => PROVIDER !== 'none';

// Preference order per provider. Ids shift, so they are checked against what this key can see.
const ANTHROPIC_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.1-flash', 'gemini-2.5-flash'];
const PREFERRED = PROVIDER === 'anthropic' ? ANTHROPIC_MODELS : GEMINI_MODELS;
const PINNED = (env.MODEL || '').trim();

/** How the model was chosen; reported by /api/health so a wrong key shows up early. */
export const RESOLUTION = { model: null, source: null, visible: [], error: null, self_test: null };

// ─────────────────────────── errors ───────────────────────────

export class LlmError extends Error {
  constructor(message, { status = null, kind = 'other' } = {}) {
    super(message);
    this.name = 'LlmError';
    this.status = status;
    this.kind = kind; // capacity | missing | auth | other
  }
}
export class StallError extends Error {
  constructor(message) { super(message); this.name = 'StallError'; }
}

let Anthropic = null; // the SDK, loaded on first use
async function sdk() {
  if (!Anthropic) Anthropic = (await import('@anthropic-ai/sdk')).default;
  return Anthropic;
}
let client = null;
async function anthropicClient() {
  const A = await sdk();
  // The key is passed explicitly; the SDK retries 429 and 5xx itself.
  if (!client) client = new A({ apiKey: ANTHROPIC_KEY, timeout: HTTP_TIMEOUT_MS, maxRetries: 3 });
  return client;
}

/** Transient provider trouble: quota, overload, 5xx, a stall or a dropped connection. */
export function isCapacityError(e) {
  if (e instanceof StallError) return true;
  if (e instanceof LlmError) return e.kind === 'capacity';
  if (Anthropic && e instanceof Anthropic.APIError) {
    return e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError
      || e instanceof Anthropic.APIConnectionError || [429, 500, 502, 503, 504, 529].includes(e.status);
  }
  return e?.name === 'TimeoutError';
}
/** The model id itself is not served to this key. */
export function isModelMissing(e) {
  if (e instanceof LlmError) return e.kind === 'missing';
  return !!Anthropic && e instanceof Anthropic.NotFoundError;
}
export function describeError(e) {
  if (Anthropic && e instanceof Anthropic.AuthenticationError) return 'the model credentials were rejected';
  if (e instanceof LlmError && e.kind === 'auth') return 'the model credentials were rejected';
  return `${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 200)}`;
}

// ─────────────────────────── model resolution ───────────────────────────

async function geminiFetch(path, init = {}, signal) {
  return fetch(`${GEMINI_BASE}${path}`, {
    ...init, signal,
    headers: { 'x-goog-api-key': GEMINI_KEY, 'content-type': 'application/json', ...(init.headers || {}) },
  });
}
const versionKey = (name) => {
  const m = /gemini-(\d+)(?:\.(\d+))?/.exec(name);
  return m ? Number(m[1]) * 100 + Number(m[2] || 0) : 0;
};

async function resolveModel() {
  if (PINNED) { Object.assign(RESOLUTION, { model: PINNED, source: 'env MODEL (unverified pin)' }); return PINNED; }
  if (!llmEnabled()) { Object.assign(RESOLUTION, { model: null, source: 'no model credentials (direct tool runs)' }); return null; }
  try {
    if (PROVIDER === 'anthropic') {
      const c = await anthropicClient();
      const visible = [];
      for await (const m of c.models.list({ limit: 100 })) visible.push(m.id);
      RESOLUTION.visible = visible;
      const hit = PREFERRED.find((p) => visible.some((v) => v === p || v.startsWith(`${p}-`)));
      if (hit) { Object.assign(RESOLUTION, { model: hit, source: 'verified via models.list' }); return hit; }
      RESOLUTION.error = `none of ${PREFERRED.join(', ')} visible`;
    } else {
      const res = await geminiFetch('/v1beta/models?pageSize=200', {}, AbortSignal.timeout(20000));
      if (!res.ok) throw new LlmError(`models.list answered ${res.status}`, { status: res.status });
      const body = await res.json();
      const visible = (body.models || [])
        .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || '').split('/').pop()).filter((n) => n.startsWith('gemini'));
      RESOLUTION.visible = visible;
      const hit = PREFERRED.find((p) => visible.includes(p));
      if (hit) { Object.assign(RESOLUTION, { model: hit, source: 'verified via models.list' }); return hit; }
      const flash = visible.filter((n) => n.includes('flash') && !/lite|image|tts|live|audio|native|exp|thinking|8b/.test(n));
      if (flash.length) {
        const best = flash.sort((a, b) => versionKey(b) - versionKey(a) || Number(a.includes('preview')) - Number(b.includes('preview')) || a.length - b.length)[0];
        Object.assign(RESOLUTION, { model: best, source: 'newest visible Flash' });
        return best;
      }
      RESOLUTION.error = `none of ${PREFERRED.join(', ')} visible`;
    }
  } catch (e) {
    RESOLUTION.error = describeError(e);
  }
  const fallback = PROVIDER === 'anthropic' ? PREFERRED[0] : 'gemini-2.5-flash';
  Object.assign(RESOLUTION, { model: fallback, source: 'UNVERIFIED fallback, check the key' });
  return fallback;
}

const active = { model: null, pending: null, switches: [] };
const RETURN_AFTER_MS = 10 * 60 * 1000; // a capacity fallback is temporary: go back to the first choice after this
export function activeModel() {
  const lastSwitch = active.switches[active.switches.length - 1];
  if (lastSwitch && Date.now() - lastSwitch.at > RETURN_AFTER_MS && RESOLUTION.model) {
    active.model = RESOLUTION.model;
    active.switches = [];
  }
  if (active.model) return Promise.resolve(active.model);
  if (!active.pending) active.pending = resolveModel().then((m) => { active.model = m; return m; });
  return active.pending;
}
/** Move down the preference list after a capacity error; null when nothing is left. */
export function switchModel(reason) {
  const cur = active.model;
  const burnt = new Set([cur, ...active.switches.flatMap((s) => [s.from, s.to])]);
  const order = PREFERRED.filter((m) => !RESOLUTION.visible.length || RESOLUTION.visible.some((v) => v === m || v.startsWith(`${m}-`)));
  const next = (order.length ? order : PREFERRED).find((m) => !burnt.has(m));
  if (!next) return null;
  active.switches.push({ from: cur, to: next, reason: String(reason).slice(0, 160), at: Date.now() });
  active.model = next;
  console.warn(`Model capacity error on ${cur}, switching to ${next}: ${String(reason).slice(0, 160)}`);
  return next;
}

const prettyModel = (name) => String(name || '').replace('-preview', '').split('-')
  .map((w) => (/^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
/** What the interface shows for the model behind the agents. MODEL_LABEL overrides it. */
export function displayModel(name = active.model) {
  const label = (env.MODEL_LABEL || '').trim();
  if (label) return label;
  if (PROVIDER === 'gemini' && name) return prettyModel(name);
  return 'live agent graph';
}
export const thinkingLabel = (model) => (PROVIDER === 'gemini' ? THINKING_LEVEL : supportsEffort(model) ? EFFORT : 'off');

// ─────────────────────────── Gemini (generateContent, REST) ───────────────────────────

function geminiGeneration(model) {
  // Gemini 3 and later think at a level; 2.5 takes a budget, and 0 turns thinking off.
  if (/^gemini-(?:[3-9]|\d\d)/.test(model)) return { thinkingConfig: { thinkingLevel: THINKING_LEVEL } };
  if (model.includes('2.5')) return { thinkingConfig: { thinkingBudget: 0 } };
  return undefined;
}
const geminiDeclaration = (t) => ({
  name: t.name, description: t.description,
  ...(Object.keys(t.params).length ? { parameters: { type: 'object', properties: t.params, required: t.required } } : {}),
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function geminiFailure(status, text) {
  let message = text.slice(0, 300);
  try { message = JSON.parse(text).error?.message?.slice(0, 300) || message; } catch { /* not JSON */ }
  const kind = [429, 500, 502, 503, 504].includes(status) ? 'capacity' : status === 404 ? 'missing' : [401, 403].includes(status) ? 'auth' : 'other';
  return new LlmError(`Gemini answered ${status}: ${message}`, { status, kind });
}

class GeminiChat {
  constructor({ model, system, tools }) {
    this.model = model; this.system = system; this.tools = tools; this.contents = [];
  }
  pushUser(text) { this.contents.push({ role: 'user', parts: [{ text }] }); }
  pushHistory(turns) {
    for (const t of turns) this.contents.push({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] });
  }
  pushToolResults(results) {
    this.contents.push({
      role: 'user',
      parts: results.map((r) => ({
        functionResponse: {
          ...(r.callId ? { id: r.callId } : {}), name: r.name,
          response: r.isError ? { error: r.result } : typeof r.result === 'object' && r.result !== null ? r.result : { result: r.result },
        },
      })),
    });
  }

  async turn({ onText, onActivity, signal } = {}) {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: this.system }] },
      contents: this.contents,
      ...(this.tools.length ? { tools: [{ functionDeclarations: this.tools.map(geminiDeclaration) }] } : {}),
      ...(geminiGeneration(this.model) ? { generationConfig: geminiGeneration(this.model) } : {}),
    });
    // An idle timer rather than a total one: a long answer may stream past the limit.
    const ac = new AbortController();
    const onAbort = () => ac.abort(signal.reason);
    signal?.addEventListener('abort', onAbort, { once: true });
    let idle;
    const touch = () => { clearTimeout(idle); idle = setTimeout(() => ac.abort(new LlmError('the model stopped responding', { kind: 'capacity' })), HTTP_TIMEOUT_MS); };
    try {
      let res;
      for (let attempt = 0; ; attempt++) {
        touch();
        try {
          res = await geminiFetch(`/v1beta/models/${encodeURIComponent(this.model)}:streamGenerateContent?alt=sse`, { method: 'POST', body }, ac.signal);
        } catch (e) {
          if (signal?.aborted) throw signal.reason ?? e;
          if (e instanceof LlmError) throw e;
          if (attempt >= 2) throw new LlmError(`could not reach the model: ${e.message}`, { kind: 'capacity' });
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        if (res.ok) break;
        const failure = geminiFailure(res.status, await res.text().catch(() => ''));
        if (failure.kind !== 'capacity' || attempt >= 2) throw failure;
        await sleep(1000 * 2 ** attempt + Math.random() * 300);
      }

      const parts = [];
      let text = '';
      let usage = {};
      let finish = null;
      const take = (chunk) => {
        if (chunk.error) throw geminiFailure(chunk.error.code || 500, JSON.stringify(chunk));
        if (chunk.promptFeedback?.blockReason) throw new LlmError(`the request was blocked (${chunk.promptFeedback.blockReason})`);
        if (chunk.usageMetadata) usage = chunk.usageMetadata;
        const cand = chunk.candidates?.[0];
        if (!cand) return;
        if (cand.finishReason) finish = cand.finishReason;
        for (const part of cand.content?.parts || []) {
          if (typeof part.text === 'string' && !part.thought && part.text) { text += part.text; onText?.(part.text); }
          // Parts go back to the model exactly as they came (a thought signature must stay on
          // its part), so only plain neighbouring text is joined.
          const last = parts[parts.length - 1];
          const plain = (p) => p && typeof p.text === 'string' && !p.thought && !p.thoughtSignature && Object.keys(p).length === 1;
          if (plain(part) && plain(last)) last.text += part.text;
          else parts.push(part);
        }
      };
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read().catch((e) => { throw ac.signal.aborted ? ac.signal.reason ?? e : new LlmError(`the model stream broke: ${e.message}`, { kind: 'capacity' }); });
        if (done) break;
        touch();
        onActivity?.();
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();
        for (const line of lines) if (line.startsWith('data:')) { const d = line.slice(5).trim(); if (d && d !== '[DONE]') take(JSON.parse(d)); }
      }
      if (buf.startsWith('data:') && buf.slice(5).trim()) take(JSON.parse(buf.slice(5).trim()));

      if (finish && !['STOP', 'MAX_TOKENS'].includes(finish) && !parts.some((p) => p.functionCall)) {
        throw new LlmError(`the model stopped early (${finish})`);
      }
      if (parts.length) this.contents.push({ role: 'model', parts });
      const calls = parts.filter((p) => p.functionCall).map((p, i) => ({
        id: p.functionCall.id || `${p.functionCall.name}#${i}`, callId: p.functionCall.id || null,
        name: p.functionCall.name, args: p.functionCall.args || {},
      }));
      return {
        text, calls, refusal: null,
        usage: {
          prompt: usage.promptTokenCount || 0,
          completion: (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0),
          total: usage.totalTokenCount || 0,
        },
      };
    } finally {
      clearTimeout(idle);
      signal?.removeEventListener('abort', onAbort);
    }
  }
}

// ─────────────────────────── Claude (Anthropic SDK, Messages API) ───────────────────────────

// Effort is the depth control on current Claude models; older ones reject the field.
const supportsEffort = (m) => /^claude-(?:fable|mythos)|^claude-(?:opus|sonnet|haiku)-5|^claude-opus-4-[5-9]|^claude-sonnet-4-[6-9]/.test(m || '');
// Models whose safety classifiers can decline a request and that accept a server-side fallback.
const supportsFallback = (m) => /^claude-(?:opus-5(?:-5)?|sonnet-5-5|fable-5-[12])$/.test(m || '');

class AnthropicChat {
  constructor({ model, system, tools }) {
    this.model = model; this.system = system; this.messages = [];
    this.tools = tools.map((t) => ({
      name: t.name, description: t.description,
      input_schema: { type: 'object', properties: t.params, required: t.required },
      eager_input_streaming: true, // inputs stream as written; agent.js validates them before running a tool
    }));
  }
  pushUser(text) { this.messages.push({ role: 'user', content: text }); }
  pushHistory(turns) { for (const t of turns) this.messages.push({ role: t.role, content: t.text }); }
  pushToolResults(results) {
    this.messages.push({
      role: 'user',
      content: results.map((r) => ({
        type: 'tool_result', tool_use_id: r.id,
        content: typeof r.result === 'string' ? r.result : JSON.stringify(r.result),
        ...(r.isError ? { is_error: true } : {}),
      })),
    });
  }

  async turn({ onText, onActivity, signal } = {}) {
    const A = await sdk();
    const c = await anthropicClient();
    const params = {
      model: this.model, max_tokens: 64000, system: this.system, messages: this.messages,
      ...(this.tools.length ? { tools: this.tools } : {}),
      ...(supportsEffort(this.model) ? { output_config: { effort: EFFORT } } : {}),
    };
    let message;
    for (let jsonRetries = 0; ; ) {
      // A classifier decline is re-run server-side on the model Anthropic recommends for it.
      const stream = supportsFallback(this.model)
        ? c.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
        : c.messages.stream(params, { signal });
      if (onText) stream.on('text', (delta) => onText(delta));
      if (onActivity) stream.on('streamEvent', () => onActivity());
      try {
        message = await stream.finalMessage();
        break;
      } catch (err) {
        // API errors go up as they are; an unparseable tool input or a dropped stream is re-issued.
        if (err instanceof A.APIError || signal?.aborted || jsonRetries++ >= 2) throw err;
      }
    }
    const usage = {
      prompt: (message.usage?.input_tokens || 0) + (message.usage?.cache_read_input_tokens || 0) + (message.usage?.cache_creation_input_tokens || 0),
      completion: message.usage?.output_tokens || 0,
    };
    usage.total = usage.prompt + usage.completion;
    if (message.stop_reason === 'refusal') {
      return { text: '', calls: [], refusal: message.stop_details || { category: null }, usage };
    }
    const toolUses = message.content.filter((b) => b.type === 'tool_use');
    if (message.stop_reason === 'max_tokens' && toolUses.length) throw new LlmError('a tool input was cut off at the output limit');
    this.messages.push({ role: 'assistant', content: message.content }); // whole content, thinking blocks included
    return {
      text: message.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim(),
      calls: toolUses.map((b) => ({ id: b.id, callId: b.id, name: b.name, args: b.input })),
      refusal: null, usage,
    };
  }
}

export function createChat(opts) {
  return PROVIDER === 'anthropic' ? new AnthropicChat(opts) : new GeminiChat(opts);
}

/** One real generation, so the deploy log proves that the key and the model work. */
export async function selfTest() {
  if (!llmEnabled()) return (RESOLUTION.self_test = { ok: false, skipped: 'no model credentials' });
  const tried = [];
  for (;;) {
    const model = await activeModel();
    const t0 = Date.now();
    try {
      const chat = createChat({ model, system: 'You are a health check.', tools: [] });
      chat.pushUser('Reply with the single word OK.');
      const r = await chat.turn({ signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
      return (RESOLUTION.self_test = { ok: !!r.text.trim(), model, ms: Date.now() - t0, tried: tried.length ? tried : undefined });
    } catch (e) {
      const error = describeError(e);
      tried.push({ model, error });
      if ((isCapacityError(e) || isModelMissing(e)) && switchModel(error)) continue;
      return (RESOLUTION.self_test = { ok: false, model, error, ms: Date.now() - t0, tried });
    }
  }
}

export const llmInfo = () => ({
  provider: PROVIDER, enabled: llmEnabled(), model: active.model, label: llmEnabled() ? displayModel() : null,
  source: RESOLUTION.source, error: RESOLUTION.error, self_test: RESOLUTION.self_test, switches: active.switches.length,
});
