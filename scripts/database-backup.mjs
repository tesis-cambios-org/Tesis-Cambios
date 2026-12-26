import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify, parseEnv } from 'node:util';
import { createRequire } from 'node:module';

const run = promisify(execFile);
const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { Client } = require('pg');
const argumentsList = process.argv.slice(2);
const command = argumentsList.shift();
function option(name) {
  const index = argumentsList.indexOf(name);
  if (index < 0 || !argumentsList[index + 1] || argumentsList[index + 1].startsWith('--'))
    throw new OperationError(`Falta ${name}. Consulta docs/OPERATIONS.md.`);
  return argumentsList[index + 1];
}
class OperationError extends Error {}
async function fingerprint(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return { bytes: (await stat(path)).size, sha256: hash.digest('hex') };
}
const identifier = (name) => `"${name.replaceAll('"', '""')}"`;
async function main() {
  if (!['backup', 'restore-new'].includes(command))
    throw new OperationError('Usa backup o restore-new. Consulta docs/OPERATIONS.md.');
  const settings = parseEnv(await readFile(resolve(option('--env')), 'utf8'));
  if (!settings.DATABASE_URL) throw new OperationError('El archivo elegido necesita DATABASE_URL.');
  const connection = new URL(settings.DATABASE_URL);
  if (!['postgresql:', 'postgres:'].includes(connection.protocol))
    throw new OperationError('La conexión debe ser PostgreSQL.');
  if (!connection.hostname || !connection.username || connection.pathname.length < 2)
    throw new OperationError('La conexión necesita servidor, usuario y base explícitos.');
  // libpq reads connection options from the child environment, never shell/argv.
  const environment = { ...process.env };
  for (const key of Object.keys(environment)) if (key.startsWith('PG')) delete environment[key];
  Object.assign(environment, {
    PGHOST: connection.hostname.replace(/^\[|\]$/g, ''),
    PGPORT: connection.port || '5432',
    PGUSER: decodeURIComponent(connection.username),
    PGPASSWORD: decodeURIComponent(connection.password),
    PGDATABASE: decodeURIComponent(connection.pathname.slice(1)),
    PGCONNECT_TIMEOUT: '15',
  });
  for (const [key, value] of connection.searchParams) {
    const supported = { sslmode: 'PGSSLMODE', sslrootcert: 'PGSSLROOTCERT' };
    if (!Object.hasOwn(supported, key))
      throw new OperationError('Parámetro de conexión no admitido por el respaldo.');
    environment[supported[key]] = value;
  }
  const binaries =
    process.env.PG_BIN ??
    (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '/usr/bin');
  const executable = (name) =>
    join(binaries, `${name}${process.platform === 'win32' ? '.exe' : ''}`);
  const directory = resolve(option('--directory'));
  const archive = join(directory, 'database.dump');
  const manifestPath = join(directory, 'manifest.json');
  const invoke = async (name, args) => {
    const result = await run(executable(name), args, { env: environment, windowsHide: true });
    // Treat warnings as an incomplete operation; never print potentially sensitive stderr.
    if (result.stderr.trim())
      throw new OperationError('PostgreSQL emitió advertencias; revisar en entorno privado.');
  };
  if (command === 'backup') {
    // Non-recursive mkdir refuses an existing directory; backups are never overwritten.
    await mkdir(directory, { mode: 0o700 });
    await invoke('pg_dump', ['--format=custom', '--no-password', '--file', archive]);
    await invoke('pg_restore', ['--list', archive]);
    const content = await fingerprint(archive);
    await writeFile(
      manifestPath,
      `${JSON.stringify({ format: 1, createdAt: new Date().toISOString(), ...content }, null, 2)}\n`,
      { flag: 'wx', mode: 0o600 },
    );
    console.log(
      'Respaldo completo y listado verificado. Conservar dump y manifest juntos en almacenamiento privado.',
    );
    return;
  }
  const database = option('--database');
  const owner = option('--owner');
  if (!/^el_flaco_restore_[a-z0-9_]{1,40}$/.test(database))
    throw new OperationError(
      'Destino permitido: el_flaco_restore_ seguido de letras minúsculas, números o _.',
    );
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const content = await fingerprint(archive);
  if (
    manifest.format !== 1 ||
    manifest.bytes !== content.bytes ||
    manifest.sha256 !== content.sha256
  )
    throw new OperationError('El respaldo no coincide con su manifiesto. No se creó el destino.');
  await invoke('pg_restore', ['--list', archive]);
  const admin = new Client({ connectionString: settings.DATABASE_URL });
  await admin.connect();
  try {
    const roles = await admin.query(
      'SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls,rolcanlogin FROM pg_roles WHERE rolname=$1',
      [owner],
    );
    const role = roles.rows[0];
    if (
      !role ||
      role.rolsuper ||
      role.rolcreatedb ||
      role.rolcreaterole ||
      role.rolreplication ||
      role.rolbypassrls ||
      !role.rolcanlogin
    )
      throw new OperationError(
        'El propietario debe ser un rol LOGIN existente sin privilegios administrativos.',
      );
    // CREATE DATABASE itself refuses an existing destination, including concurrent creation.
    await admin.query(
      `CREATE DATABASE ${identifier(database)} OWNER ${identifier(owner)} TEMPLATE template0`,
    );
    await admin.query(`REVOKE CONNECT ON DATABASE ${identifier(database)} FROM PUBLIC`);
  } finally {
    await admin.end();
  }
  environment.PGDATABASE = database;
  await invoke('pg_restore', [
    '--no-password',
    '--dbname',
    database,
    '--no-owner',
    '--no-privileges',
    '--single-transaction',
    '--exit-on-error',
    `--role=${owner}`,
    archive,
  ]);
  console.log(
    `Restauración completada en ${database}. No se cambió la conexión de la aplicación. Validar antes de usar.`,
  );
}
try {
  await main();
} catch (error) {
  // Driver/child errors can include credentials, SQL or clinical values: redact them.
  const safe =
    error instanceof OperationError
      ? error.message
      : 'Operación no completada. Revisar acceso, binarios y destino en un entorno privado; no se eliminó ninguna base.';
  console.error(safe);
  process.exitCode = 1;
}
