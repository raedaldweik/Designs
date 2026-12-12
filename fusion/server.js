// Production server for FUSION: serves the built site from ./dist.
// No dependencies. Listens on 0.0.0.0:$PORT (Railway injects PORT).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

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

if (!existsSync(join(ROOT, 'index.html'))) {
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

const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }, 'Method not allowed');
    }
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/health') {
      const body = JSON.stringify({ status: 'ok', service: 'fusion', started: STARTED });
      return send(res, 200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }, body, req.method === 'HEAD');
    }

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
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
