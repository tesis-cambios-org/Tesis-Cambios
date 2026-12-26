import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { parseEnv } from 'node:util';
import { spawn } from 'node:child_process';
const root = resolve(import.meta.dirname, '..');
const settings = parseEnv(await readFile(join(root, '.local/prototype/api.env'), 'utf8'));
const api = spawn(process.execPath, [join(root, 'apps/api/dist/server.js')], {
  env: { ...process.env, ...settings },
  stdio: 'inherit',
  windowsHide: true,
});
const web = spawn(
  process.execPath,
  [
    join(root, 'node_modules/vite/bin/vite.js'),
    'preview',
    '--host',
    '127.0.0.1',
    '--port',
    '5180',
    '--strictPort',
  ],
  {
    cwd: join(root, 'apps/web'),
    env: { ...process.env, API_PROXY_TARGET: 'http://127.0.0.1:3002' },
    stdio: 'inherit',
    windowsHide: true,
  },
);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  api.kill();
  web.kill();
  process.exitCode = code;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop());
api.once('exit', (code) => stop(code ?? 1));
web.once('exit', (code) => stop(code ?? 1));
api.once('error', () => stop(1));
web.once('error', () => stop(1));
