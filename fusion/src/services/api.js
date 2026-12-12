// The assistant's API (see /server): the suggested questions, and one chat turn
// streamed as newline-delimited JSON events.
const json = async (res) => {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
};

export const getScenarios = (lang) => fetch(`/api/scenarios?lang=${lang}`).then(json);

const STREAM_IDLE_MS = 75000; // last-resort client guard; the server watchdog fires first
const fail = (code, message) => Object.assign(new Error(message), { code });

/**
 * Stream a chat turn. The server answers NDJSON: {type:"step"...} events while the
 * agents work, {type:"delta"} as the answer is written, then one {type:"final"...}.
 * onEvent fires once per line.
 */
export async function streamChat({ message, sessionId, lang, scenarioId, state, history }, onEvent) {
  const ctrl = new AbortController();
  let idle = setTimeout(() => ctrl.abort(), STREAM_IDLE_MS);
  const touch = () => { clearTimeout(idle); idle = setTimeout(() => ctrl.abort(), STREAM_IDLE_MS); };
  let res;
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, session_id: sessionId, lang, scenario_id: scenarioId || null, state, history }),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(idle);
    throw e.name === 'AbortError' ? fail('idle', 'no response for 75 s') : e;
  }
  if (!res.ok || !res.body) {
    clearTimeout(idle);
    throw Object.assign(fail(res.status === 429 ? 'rate' : res.status === 503 ? 'busy' : 'http', `chat failed: ${res.status}`), { status: res.status });
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    let chunk;
    try { chunk = await reader.read(); } catch (e) {
      clearTimeout(idle);
      throw e.name === 'AbortError' ? fail('idle', 'the agent went silent for 75 s') : e;
    }
    const { done, value } = chunk;
    if (done) { clearTimeout(idle); break; }
    touch();
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      try { onEvent(JSON.parse(line)); } catch { /* skip a malformed line */ }
    }
  }
  if (buf.trim()) {
    try { onEvent(JSON.parse(buf)); } catch { /* ignore */ }
  }
}
