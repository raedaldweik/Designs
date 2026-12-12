// Production server for FUSION: serves the built site from ./dist and the
// assistant's API (see ./server). Listens on 0.0.0.0:$PORT (Railway injects PORT).
//   GET  /api/health      liveness, plus which model (if any) is behind the assistant
//   GET  /api/scenarios   the suggested questions
//   POST /api/chat        one question in, a stream of newline-delimited JSON events out
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chat, scenariosPayload } from './server/chat.js';
import * as llm from './server/llm.js';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const PORT = Number(process.env.PORT) || 8080;
const STARTED = new Date().toISOString();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.md']);
const gzCache = new Map(); // path → { mtimeMs, body }

// "node server.js --api" serves the API alone, for "npm run dev" (Vite proxies /api to it).
const API_ONLY = process.argv.includes('--api');
if (!API_ONLY && !existsSync(join(ROOT, 'index.html'))) {
  console.error('dist/index.html not found. Run "npm run build" first.');
  process.exit(1);
}

function send(res, status, headers, body, head) {
  res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...headers });
  res.end(head ? undefined : body);
}

async function serveFile(req, res, file, status = 200) {
  const info = await stat(file);
  const ext = extname(file).toLowerCase();
  const headers = {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    // Vite fingerprints everything under /assets, so it can be cached for good.
    'Cache-Control': file.includes(`${sep}assets${sep}`)
      ? 'public, max-age=31536000, immutable'
      : ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    'Last-Modified': info.mtime.toUTCString(),
  };
  let body = await readFile(file);
  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    let hit = gzCache.get(file);
    if (!hit || hit.mtimeMs !== info.mtimeMs) {
      hit = { mtimeMs: info.mtimeMs, body: gzipSync(body) };
      gzCache.set(file, hit);
    }
    body = hit.body;
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  headers['Content-Length'] = body.length;
  send(res, status, headers, body, req.method === 'HEAD');
}

const json = (res, status, data, head) => send(res, status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }, JSON.stringify(data), head);

// The chat endpoint can spend model tokens, so it is rationed per client.
const WINDOW_MS = 60_000;
const PER_WINDOW = Number(process.env.CHAT_RATE_PER_MINUTE || 30);
const MAX_ACTIVE = Number(process.env.CHAT_MAX_CONCURRENT || 12);
const hits = new Map(); // client → timestamps
let active = 0;
function allow(req) {
  const who = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(who) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_WINDOW) { hits.set(who, recent); return false; }
  recent.push(now);
  hits.set(who, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return true;
}

function readJson(req, limit = 64 * 1024) {
  return new Promise((done, fail) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { fail(Object.assign(new Error('Request body too large'), { status: 413 })); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      try { done(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { fail(Object.assign(new Error('Body is not valid JSON'), { status: 400 })); }
    });
    req.on('error', fail);
  });
}

async function handleChat(req, res) {
  let body;
  try { body = await readJson(req); } catch (e) { return json(res, e.status || 400, { error: e.message }); }
  if (!body || typeof body.message !== 'string' || !body.message.trim()) return json(res, 400, { error: 'message is required' });
  if (body.message.length > 4000) return json(res, 413, { error: 'message is too long' });
  if (!allow(req)) return json(res, 429, { error: 'Too many questions in a short time. Wait a minute and try again.' });
  if (active >= MAX_ACTIVE) return json(res, 503, { error: 'The assistant is busy. Try again in a moment.' });

  active += 1;
  const gone = new AbortController();
  res.on('close', () => { if (!res.writableEnded) gone.abort(); });
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff',
  });
  try {
    for await (const ev of chat(body, gone.signal)) {
      if (gone.signal.aborted) break;
      res.write(`${JSON.stringify(ev)}\n`);
    }
  } catch (err) {
    console.error(err);
    if (!gone.signal.aborted) res.write(`${JSON.stringify({ type: 'final', answer: 'The assistant hit an unexpected error. Try again.', trace: [], charts: [], citations: [], actions: [], usage: null, model: null, error: true })}\n`);
  } finally {
    active -= 1;
    res.end();
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/api/chat') return await handleChat(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, { Allow: url.pathname === '/api/chat' ? 'POST' : 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }, 'Method not allowed');
    }
    const head = req.method === 'HEAD';
    if (url.pathname === '/api/health') return json(res, 200, { status: 'ok', service: 'fusion', started: STARTED, assistant: llm.llmInfo() }, head);
    if (url.pathname === '/api/scenarios') return json(res, 200, scenariosPayload(url.searchParams.get('lang')), head);
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Not found' }, head);
    if (API_ONLY) return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'API only. The site is served by Vite in development.', head);

    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch { rel = '/'; }
    const file = normalize(join(ROOT, rel));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) {
      return send(res, 403, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Forbidden');
    }
    const info = await stat(file).catch(() => null);
    if (info?.isFile()) return await serveFile(req, res, file);

    // A missing asset is a real 404; any other path is the single-page app.
    if (extname(rel)) return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Not found');
    return await serveFile(req, res, join(ROOT, 'index.html'));
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Server error');
    else res.end();
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`FUSION listening on http://0.0.0.0:${PORT}`));

// Resolve the model and prove the key works once, in the deploy log. Never blocks startup.
if (llm.llmEnabled()) {
  llm.activeModel()
    .then((model) => { console.log(`Assistant: ${llm.PROVIDER} · ${model} (${llm.RESOLUTION.source})`); return llm.selfTest(); })
    .then((t) => console.log(t.ok ? `Assistant self-test passed on ${t.model} in ${t.ms} ms` : `Assistant self-test FAILED: ${t.error || 'empty reply'}`))
    .catch((e) => console.error(`Assistant self-test error: ${llm.describeError(e)}`));
} else {
  console.log('Assistant: no model credentials; suggested questions run as direct tool runs.');
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
