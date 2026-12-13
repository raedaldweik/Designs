// Exports the curated demo content in both languages to ../backend/data/seed.json (read by the data generator).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'seed-'));
execFileSync('npx', ['vite', 'build', '--ssr', 'tools/seed-export.ts', '--outDir', join(dir, 'build'), '--emptyOutDir'], { stdio: 'inherit' });
const out = {};
for (const lang of ['en', 'ar']) {
  const f = join(dir, `${lang}.json`);
  execFileSync('node', [join(dir, 'build', 'seed-export.js'), f], { stdio: 'inherit', env: { ...process.env, SEED_LANG: lang } });
  const d = JSON.parse(readFileSync(f, 'utf8'));
  delete d.tenders.PRICE_LINES;
  delete d.tenders.PRICE_FAR;
  out[lang] = d;
}
writeFileSync(new URL('../../backend/data/seed.json', import.meta.url), JSON.stringify(out));
console.log('seed.json written');
