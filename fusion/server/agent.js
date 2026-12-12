// The live agent graph: a supervisor that routes to five specialists, each of which
// calls the tools in tools.js. Events stream out as they happen:
//
//   step   { status: call | done, agent, tool, detail, duration_ms }
//   delta  { text }     the supervisor's answer as it is written
//   clear  {}           text written before a tool call was a preamble, not the answer
//   reset  {}           the attempt was abandoned (model fallback); drop draft and steps
//   final  { answer, trace, charts, citations, actions, usage, model }
import { AGENTS, SUPERVISOR, SUPERVISOR_INSTRUCTION, SUPERVISOR_TOOLS, agentAsTool, declare, validateArgs } from './tools.js';
import * as llm from './llm.js';

const STALL_MS = Number(process.env.AGENT_STALL_SECONDS || 40) * 1000;
const DEADLINE_MS = Number(process.env.AGENT_TURN_DEADLINE_SECONDS || 150) * 1000;
const SUPERVISOR_TURNS = 8;
const SPECIALIST_TURNS = 6;
const ATTEMPTS = 3;

const clip = (s, n = 140) => { const x = String(s ?? '').replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n - 1)}…` : x; };
const summariseArgs = (args) => {
  if (typeof args?.spec_json === 'string') { try { return clip(JSON.parse(args.spec_json).title || 'chart', 120); } catch { /* shown as written */ } }
  return clip(Object.entries(args || {}).map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', '), 120);
};
const languageLine = (ctx) => `\n\nInterface language: ${ctx.ar ? 'Arabic' : 'English'}. Tool results are written in it.`;

/** A queue the agents push events into while the HTTP handler drains it. */
function channel() {
  const items = [];
  let wake = null;
  let closed = false;
  return {
    push(x) { items.push(x); wake?.(); },
    close() { closed = true; wake?.(); },
    async *drain() {
      for (;;) {
        while (items.length) yield items.shift();
        if (closed) return;
        await new Promise((r) => { wake = r; });
        wake = null;
      }
    },
  };
}

async function runTurn({ ctx, message, history, model, emit, touch, signal, t0 }) {
  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, llm_calls: 0, first_token_ms: null };
  const trace = [];
  const charts = [];
  const citations = [];
  const actions = [];
  const count = (u) => {
    usage.prompt_tokens += u.prompt; usage.completion_tokens += u.completion; usage.total_tokens += u.total; usage.llm_calls += 1;
  };
  const open = (agent, tool, detail) => {
    const entry = { agent, tool, args_summary: detail, result_summary: '', duration_ms: 0, t: performance.now() };
    trace.push(entry);
    emit({ type: 'step', status: 'call', agent, tool, detail });
    return entry;
  };
  const close = (entry, detail) => {
    entry.result_summary = detail;
    entry.duration_ms = Math.max(1, Math.round(performance.now() - entry.t));
    emit({ type: 'step', status: 'done', agent: entry.agent, tool: entry.tool, detail, duration_ms: entry.duration_ms });
  };

  /** Validate, run and record one tool call; the model gets the result or a clear error. */
  const callTool = (agent, tools, call) => {
    const reply = (result, isError = false) => ({ id: call.id, callId: call.callId, name: call.name, result, isError });
    const t = tools.find((x) => x.name === call.name);
    if (!t) return reply(`UNKNOWN_TOOL: "${call.name}" is not one of your tools.`, true);
    const bad = validateArgs(t, call.args);
    if (bad) return reply(`INVALID_ARGUMENTS: ${bad}. Call the tool again with corrected arguments.`, true);
    const entry = open(agent, t.name, summariseArgs(call.args));
    try {
      const out = t.run(ctx, call.args) || {};
      const { citations: cites, summary, chart, ...rest } = out;
      if (Array.isArray(cites)) citations.push(...cites);
      if (chart) charts.push(chart);
      if (t.name.startsWith('draft_') && out.ok) actions.push({ draft_id: out.draft_id, tool: t.name, status: out.status, label: out.label, target: out.target });
      close(entry, summary || (out.ok === false ? clip(out.error) : 'ok'));
      return reply(rest, out.ok === false);
    } catch (e) {
      close(entry, `error: ${clip(e.message, 100)}`);
      return reply(`TOOL_ERROR: ${clip(e.message, 200)}`, true);
    }
  };

  /** One specialist: its own instruction, its own tools, no chat memory. */
  const runSpecialist = async (name, request) => {
    const agent = AGENTS[name];
    const chat = llm.createChat({ model, system: agent.instruction + languageLine(ctx), tools: agent.tools.map(declare) });
    chat.pushUser(request);
    for (let i = 0; i < SPECIALIST_TURNS; i++) {
      const r = await chat.turn({ signal, onActivity: touch });
      count(r.usage);
      if (r.refusal) return 'The specialist could not take this request.';
      if (!r.calls.length) return r.text || 'No findings.';
      chat.pushToolResults(r.calls.map((c) => callTool(name, agent.tools, c)));
    }
    return 'The specialist used all its steps. Work from the tool results gathered so far.';
  };

  const delegate = async (call) => {
    const reply = (result, isError = false) => ({ id: call.id, callId: call.callId, name: call.name, result, isError });
    const request = call.args?.request;
    if (typeof request !== 'string' || !request.trim()) return reply('INVALID_ARGUMENTS: "request" must be a non-empty string.', true);
    const entry = open(SUPERVISOR, call.name, clip(request));
    try {
      const report = await runSpecialist(call.name, request);
      close(entry, clip(report));
      return reply({ report });
    } catch (e) {
      if (signal.aborted) throw e;
      close(entry, `error: ${clip(e.message, 100)}`);
      throw e;
    }
  };

  const supervisor = llm.createChat({
    model, system: SUPERVISOR_INSTRUCTION + languageLine(ctx),
    tools: [...Object.keys(AGENTS).map(agentAsTool), ...SUPERVISOR_TOOLS.map(declare)],
  });
  supervisor.pushHistory(history);
  supervisor.pushUser(message);

  let answer = '';
  for (let i = 0; i < SUPERVISOR_TURNS && !answer; i++) {
    let wrote = false;
    const r = await supervisor.turn({
      signal, onActivity: touch,
      onText: (text) => {
        if (usage.first_token_ms == null) usage.first_token_ms = Date.now() - t0;
        wrote = true;
        emit({ type: 'delta', text });
      },
    });
    count(r.usage);
    if (r.refusal) {
      answer = ctx.ar ? 'تعذّر على النموذج الإجابة عن هذا الطلب. أعد صياغة السؤال أو استخدم أحد الأسئلة المقترحة.'
        : 'The model declined this request. Rephrase the question, or use one of the suggested questions.';
      break;
    }
    if (!r.calls.length) { answer = r.text.trim(); break; }
    if (wrote) emit({ type: 'clear' });
    // Specialists run side by side; every result goes back in one message.
    const results = await Promise.all(r.calls.map((c) => (AGENTS[c.name] ? delegate(c) : callTool(SUPERVISOR, SUPERVISOR_TOOLS, c))));
    supervisor.pushToolResults(results);
  }
  if (!answer) throw new llm.LlmError('the agents finished without a written answer');

  const seen = new Set();
  return {
    type: 'final', answer,
    trace: trace.map(({ t, ...e }) => e),
    charts: charts.slice(0, 4),
    citations: citations.filter((c) => { const k = `${c.doc}|${c.page}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8),
    actions,
    usage: { ...usage, wall_ms: Date.now() - t0, thinking_level: llm.thinkingLabel(model) },
    model: llm.displayModel(model),
  };
}

/** Run one question through the live agents, with a stall watchdog and model fallback. */
export async function* streamChat({ ctx, message, history = [], signal: outer }) {
  const t0 = Date.now();
  for (let attempt = 0; ; attempt++) {
    const model = await llm.activeModel();
    const ch = channel();
    const ac = new AbortController();
    const onOuter = () => ac.abort(new Error('the client went away'));
    outer?.addEventListener('abort', onOuter, { once: true });
    const started = Date.now();
    let last = started;
    const touch = () => { last = Date.now(); };
    const watchdog = setInterval(() => {
      const now = Date.now();
      if (now - started > DEADLINE_MS) ac.abort(new llm.LlmError(`the turn took longer than ${DEADLINE_MS / 1000} s`));
      else if (now - last > STALL_MS) ac.abort(new llm.StallError(`no response from ${model} for ${STALL_MS / 1000} s`));
    }, 1000);

    let failure = null;
    runTurn({ ctx, message, history, model, emit: (ev) => { touch(); ch.push(ev); }, touch, signal: ac.signal, t0 })
      .then((final) => ch.push(final), (e) => { failure = ac.signal.aborted ? ac.signal.reason ?? e : e; })
      .finally(() => ch.close());
    try {
      for await (const ev of ch.drain()) yield ev;
    } finally {
      clearInterval(watchdog);
      outer?.removeEventListener('abort', onOuter);
      if (!ac.signal.aborted) ac.abort(new Error('finished'));
    }
    if (!failure || outer?.aborted) return;

    const why = llm.describeError(failure);
    if (attempt < ATTEMPTS - 1 && (llm.isCapacityError(failure) || llm.isModelMissing(failure))) {
      const next = llm.switchModel(why);
      if (next) {
        yield { type: 'reset' };
        yield { type: 'step', status: 'done', agent: 'system', tool: 'model_fallback',
          detail: ctx.ar ? `${model} غير متاح الآن؛ إعادة المحاولة على ${next}` : `${model} is unavailable right now; retrying on ${next}` };
        continue;
      }
    }
    throw failure;
  }
}
