// Starts the FastAPI engine (port 8000) and the Next.js app (port 3000) together.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const procs = [];

function start(name, cmd, args, cwd, color) {
  const p = spawn(cmd, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream) =>
    stream.on('data', (d) =>
      String(d)
        .split('\n')
        .filter(Boolean)
        .forEach((line) => console.log(tag + line)),
    );
  pipe(p.stdout);
  pipe(p.stderr);
  p.on('exit', (code) => {
    console.log(`${tag}exited with code ${code}`);
    stop();
  });
  procs.push(p);
}

function stop() {
  for (const p of procs) if (!p.killed) p.kill('SIGTERM');
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

start('engine', 'python3', ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--no-access-log'], join(root, 'backend'), 35);
start('web', 'npx', ['next', 'dev', '-p', '3000'], root, 36);
console.log('Ooredoo Data Protection → http://localhost:3000  (engine: http://localhost:8000/api/health)');
