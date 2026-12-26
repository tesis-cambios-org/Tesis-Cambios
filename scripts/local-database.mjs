import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';

const run = promisify(execFile);
const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { Client } = require('pg');
const workspace = resolve(import.meta.dirname, '..');
const directory = resolve(
  process.env.LOCALAPPDATA ?? join(workspace, '.local'),
  'ElFlaco',
  'postgres-18',
);
const binaries = process.env.PG_BIN ?? 'C:/Program Files/PostgreSQL/18/bin';
const port = 55432;
await mkdir(directory, { recursive: true });
const settingsFile = join(directory, 'credentials.json');
let credentials;
try {
  credentials = JSON.parse(await readFile(settingsFile, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  credentials = {
    admin: randomBytes(32).toString('hex'),
    dev: randomBytes(32).toString('hex'),
    test: randomBytes(32).toString('hex'),
    secret: randomBytes(48).toString('base64url'),
  };
  await writeFile(settingsFile, JSON.stringify(credentials), { mode: 0o600, flag: 'wx' });
}
const data = join(directory, 'data');
if (!credentials.testSecret) {
  credentials.testSecret = randomBytes(48).toString('base64url');
  await writeFile(settingsFile, JSON.stringify(credentials), { mode: 0o600 });
}
const executable = (name) => join(binaries, `${name}.exe`);
let initialized = true;
try {
  await access(join(data, 'PG_VERSION'));
} catch {
  initialized = false;
}
if (!initialized) {
  const passwordFile = join(directory, 'init-password');
  await writeFile(passwordFile, credentials.admin, { mode: 0o600 });
  await run(
    executable('initdb'),
    [
      '-D',
      data,
      '-U',
      'el_flaco_local_admin',
      `--pwfile=${passwordFile}`,
      '--auth=scram-sha-256',
      '--encoding=UTF8',
      '--locale=C',
    ],
    { windowsHide: true },
  );
}
if (process.argv.includes('--stop')) {
  await run(executable('pg_ctl'), ['-D', data, 'stop', '-m', 'fast', '-w'], { windowsHide: true });
  console.log('Instancia local de El Flaco detenida. Datos conservados.');
  process.exit(0);
}
try {
  await run(executable('pg_ctl'), ['-D', data, 'status'], { windowsHide: true });
} catch {
  // A detached Node child can still share Windows console control events with
  // its grandchildren. Start PostgreSQL in its own hidden console instead.
  await run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(workspace, 'scripts', 'start-local-postgres.ps1'),
      '-PgCtl',
      executable('pg_ctl'),
      '-DataDirectory',
      data,
      '-LogFile',
      join(directory, 'server.log'),
      '-Port',
      String(port),
    ],
    { windowsHide: true },
  );
  let ready = false;
  // Recovery/fsync after an interrupted Windows session can exceed 60 seconds.
  // Keep polling without reinitializing or deleting the existing data directory.
  for (let attempt = 0; attempt < 300; attempt++) {
    try {
      await run(executable('pg_isready'), ['-h', '127.0.0.1', '-p', String(port)], {
        windowsHide: true,
      });
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  if (!ready) throw new Error('PostgreSQL no inició. Revisar el registro local del servidor.');
}
const admin = new Client({
  host: '127.0.0.1',
  port,
  user: 'el_flaco_local_admin',
  password: credentials.admin,
  database: 'postgres',
});
await admin.connect();
try {
  for (const mode of ['dev', 'test']) {
    const name = `el_flaco_${mode}`;
    const role = `el_flaco_${mode}_app`;
    if (!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount)
      await admin.query(
        `CREATE ROLE ${role} LOGIN PASSWORD '${credentials[mode]}' NOSUPERUSER NOCREATEDB NOCREATEROLE`,
      );
    if (!(await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [name])).rowCount)
      await admin.query(`CREATE DATABASE ${name} OWNER ${role}`);
    await admin.query(`REVOKE CONNECT ON DATABASE ${name} FROM PUBLIC`);
    const connection = `postgresql://${role}:${credentials[mode]}@127.0.0.1:${port}/${name}`;
    const file = join(workspace, 'apps', 'api', mode === 'dev' ? '.env' : '.env.test');
    try {
      await access(file);
      if (mode === 'test') {
        const existing = await readFile(file, 'utf8');
        const previous = `BETTER_AUTH_SECRET=${credentials.secret}`;
        if (existing.includes(previous))
          await writeFile(
            file,
            existing.replace(previous, `BETTER_AUTH_SECRET=${credentials.testSecret}`),
            { mode: 0o600 },
          );
      }
      console.log(`${mode}: entorno existente conservado.`);
    } catch {
      await writeFile(
        file,
        `NODE_ENV=${mode === 'dev' ? 'development' : 'test'}\nDATABASE_URL=${connection}\nBETTER_AUTH_SECRET=${mode === 'test' ? credentials.testSecret : credentials.secret}\nPUBLIC_ORIGIN=http://127.0.0.1:${mode === 'dev' ? '5173' : '4173'}\nMAIL_TRANSPORT=file\nMAIL_OUTBOX_DIR=${join(workspace, '.local', mode === 'dev' ? 'mail' : 'test-mail').replaceAll('\\', '/')}\n`,
        { mode: 0o600, flag: 'wx' },
      );
    }
  }
} finally {
  await admin.end();
}
console.log(
  `PostgreSQL propio disponible en 127.0.0.1:${port}. Desarrollo/pruebas aislados; credenciales sin mostrar.`,
);
console.log(`Datos locales: ${data}`);
