// Explicit local recovery drill. Never changes dev/test data or application environments.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify, parseEnv } from 'node:util';
import { createRequire } from 'node:module';
const run = promisify(execFile);
const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { Client } = require('pg');
const root = resolve(import.meta.dirname, '..');
const suffix = randomBytes(6).toString('hex');
const directory = join(root, '.local', `recovery-${suffix}`);
const first = `el_flaco_restore_a_${suffix}`;
const second = `el_flaco_restore_b_${suffix}`;
const installation = `el_flaco_restore_install_${suffix}_test`;
const quote = (s) => `"${s.replaceAll('"', '""')}"`;
let stage = 'initialization';
async function main() {
  const credentials = JSON.parse(
    await readFile(
      join(process.env.LOCALAPPDATA, 'ElFlaco', 'postgres-18', 'credentials.json'),
      'utf8',
    ),
  );
  const local = (database, user, password) =>
    `postgresql://${user}:${password}@127.0.0.1:55432/${database}`;
  const adminUrl = local('postgres', 'el_flaco_local_admin', credentials.admin);
  const sourceUrl = parseEnv(await readFile(join(root, 'apps/api/.env.test'), 'utf8')).DATABASE_URL;
  // This drill only handles the known local instance and its separate test database.
  const source = new URL(sourceUrl);
  if (
    source.hostname !== '127.0.0.1' ||
    source.port !== '55432' ||
    source.pathname !== '/el_flaco_test' ||
    source.username !== 'el_flaco_test_app'
  )
    throw new Error('Local test connection required');
  const admin = new Client({ connectionString: adminUrl });
  stage = 'admin connection';
  await admin.connect();
  await mkdir(directory, { recursive: true });
  const adminFile = join(directory, 'admin.env');
  const firstFile = join(directory, 'source.env');
  await writeFile(adminFile, `DATABASE_URL=${adminUrl}\n`, { mode: 0o600, flag: 'wx' });
  const tool = async (args, expectedFailure = false) => {
    stage = `${args[0]} ${args.includes('--database') ? args[args.indexOf('--database') + 1] : args[args.indexOf('--directory') + 1].split(/[\\/]/).pop()}`;
    let failed = false;
    try {
      await run(process.execPath, [join(root, 'scripts/database-backup.mjs'), ...args], {
        windowsHide: true,
      });
    } catch {
      failed = true;
    }
    if (failed !== expectedFailure) throw new Error('Unexpected recovery tool result');
  };
  const restore = (archive, target, fail = false, owner = 'el_flaco_test_app') =>
    tool(
      [
        'restore-new',
        '--env',
        adminFile,
        '--directory',
        archive,
        '--database',
        target,
        '--owner',
        owner,
      ],
      fail,
    );
  const backup = (env, archive, fail = false) =>
    tool(['backup', '--env', env, '--directory', archive], fail);
  const originalArchive = join(directory, 'original');
  const archive = join(directory, 'fixture');
  const created = [];
  try {
    await backup(join(root, 'apps/api/.env.test'), originalArchive);
    await restore(originalArchive, first);
    created.push(first);
    const firstUrl = local(first, 'el_flaco_test_app', credentials.test);
    await writeFile(firstFile, `DATABASE_URL=${firstUrl}\n`, { mode: 0o600, flag: 'wx' });
    const connection = new Client({ connectionString: firstUrl });
    await connection.connect();
    try {
      await connection.query(
        'CREATE TABLE recovery_probe (id integer PRIMARY KEY, amount numeric(12,3) CHECK(amount>=0), payload bytea NOT NULL, document jsonb NOT NULL)',
      );
      await connection.query('INSERT INTO recovery_probe VALUES (1,0.250,$1,$2)', [
        Buffer.from([0, 1, 127, 128, 255]),
        { fictitious: true, message: 'Recovery fixture' },
      ]);
    } finally {
      await connection.end();
    }
    await backup(firstFile, archive);
    await backup(firstFile, archive, true); // Never overwrite.
    await restore(archive, second);
    created.push(second);
    await restore(archive, second, true); // Never replace a database.
    await restore(archive, 'el_flaco_dev', true); // Protected name.
    const privileged = `el_flaco_restore_privileged_${suffix}`;
    await restore(archive, privileged, true, 'el_flaco_local_admin');
    if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [privileged])).rowCount)
      throw new Error('Privileged owner created a target');
    const corrupt = join(directory, 'corrupt');
    await mkdir(corrupt);
    await copyFile(join(archive, 'manifest.json'), join(corrupt, 'manifest.json'));
    const altered = await readFile(join(archive, 'database.dump'));
    altered[altered.length - 1] ^= 1;
    await writeFile(join(corrupt, 'database.dump'), altered);
    const rejected = `el_flaco_restore_corrupt_${suffix}`;
    await restore(corrupt, rejected, true);
    if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [rejected])).rowCount)
      throw new Error('Corruption created a target');
    const fingerprint = async (database) => {
      const client = new Client({
        connectionString: local(database, 'el_flaco_test_app', credentials.test),
      });
      await client.connect();
      try {
        const tables = (
          await client.query(
            "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
          )
        ).rows;
        let rows = 0;
        const hash = createHash('sha256');
        for (const { tablename } of tables) {
          const values = await client.query(
            `SELECT md5(row_to_json(t)::text) AS hash FROM public.${quote(tablename)} t ORDER BY hash`,
          );
          rows += values.rowCount;
          hash.update(JSON.stringify([tablename, values.rows]));
        }
        const migrations = await client.query(
          'SELECT version,checksum FROM app_migrations ORDER BY version',
        );
        for (const migration of migrations.rows) {
          const sql = await readFile(join(root, 'apps/api/migrations', migration.version));
          if (createHash('sha256').update(sql).digest('hex') !== migration.checksum)
            throw new Error('Migration mismatch');
        }
        const constraints = (
          await client.query(
            "SELECT count(*)::int AS count FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public' AND c.convalidated",
          )
        ).rows[0].count;
        let blocked = 0;
        for (const sql of [
          "INSERT INTO recovery_probe VALUES(1,0,'x','{}')",
          "INSERT INTO recovery_probe VALUES(2,-1,'x','{}')",
        ]) {
          try {
            await client.query(sql);
          } catch (error) {
            if (['23505', '23514'].includes(error.code)) blocked++;
            else throw error;
          }
        }
        if (blocked !== 2) throw new Error('Constraints failed');
        return {
          tables: tables.length,
          rows,
          digest: hash.digest('hex'),
          migrations: migrations.rowCount,
          constraints,
        };
      } finally {
        await client.end();
      }
    };
    const before = await fingerprint(first);
    const after = await fingerprint(second);
    if (JSON.stringify(before) !== JSON.stringify(after) || after.migrations !== 14)
      throw new Error('Restore mismatch');
    stage = 'compiled API against restored database';
    const [{ createApp }, { readConfig }, { createAuthRuntime }] = await Promise.all([
      import('../apps/api/dist/app.js'),
      import('../apps/api/dist/infrastructure/config.js'),
      import('../apps/api/dist/modules/auth/auth.js'),
    ]);
    const runtime = createAuthRuntime(
      readConfig({
        NODE_ENV: 'test',
        DATABASE_URL: local(second, 'el_flaco_test_app', credentials.test),
        BETTER_AUTH_SECRET: randomBytes(48).toString('base64url'),
        PUBLIC_ORIGIN: 'http://127.0.0.1:4173',
        MAIL_TRANSPORT: 'file',
        MAIL_OUTBOX_DIR: directory,
      }),
    );
    const app = createApp({ mode: 'test', logger: false, auth: runtime });
    try {
      const health = await app.inject({ method: 'GET', url: '/api/v1/health' });
      const privateResponse = await app.inject({ method: 'GET', url: '/api/v1/owner/pets' });
      if (
        health.statusCode !== 200 ||
        health.json().dependencies.database !== 'ready' ||
        privateResponse.statusCode !== 401
      )
        throw new Error('Restored API smoke failed');
    } finally {
      await app.close();
    }
    stage = 'fresh database migrations';
    await admin.query(
      `CREATE DATABASE ${quote(installation)} OWNER el_flaco_test_app TEMPLATE template0`,
    );
    created.push(installation);
    await admin.query(`REVOKE CONNECT ON DATABASE ${quote(installation)} FROM PUBLIC`);
    const migrationEnvironment = {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: local(installation, 'el_flaco_test_app', credentials.test),
      BETTER_AUTH_SECRET: randomBytes(48).toString('base64url'),
      MAIL_TRANSPORT: 'file',
    };
    const migrate = () =>
      run(process.execPath, [join(root, 'apps/api/dist/cli/migrate.js')], {
        env: migrationEnvironment,
        windowsHide: true,
      });
    await migrate();
    const installed = new Client({ connectionString: migrationEnvironment.DATABASE_URL });
    await installed.connect();
    try {
      const initial = await installed.query(
        'SELECT version,checksum,applied_at FROM app_migrations ORDER BY version',
      );
      await migrate();
      const repeated = await installed.query(
        'SELECT version,checksum,applied_at FROM app_migrations ORDER BY version',
      );
      const users = await installed.query('SELECT count(*)::int AS count FROM auth_user');
      if (
        initial.rowCount !== 14 ||
        JSON.stringify(initial.rows) !== JSON.stringify(repeated.rows) ||
        users.rows[0].count !== 0
      )
        throw new Error('Fresh installation failed');
    } finally {
      await installed.end();
    }
    const result = {
      completedAt: new Date().toISOString(),
      source: 'local fictional test clone',
      ...after,
      matching: true,
      binaryJsonDecimal: true,
      compiledApiHealthAndUnauthorized: true,
      freshMigrationsAndRepeat: 14,
      freshAccounts: 0,
      rejected: [
        'existing backup directory',
        'existing database',
        'protected database name',
        'privileged owner before creation',
        'corrupt archive before creation',
      ],
      publicConnectRevoked: true,
    };
    for (const database of created) {
      const publicAccess = await admin.query(
        "SELECT has_database_privilege('public',$1,'CONNECT') AS allowed",
        [database],
      );
      if (publicAccess.rows[0].allowed) throw new Error('Public connect allowed');
    }
    await writeFile(join(directory, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result));
    // Only names generated in this invocation, after successful verification and closed clients.
    for (const database of created) {
      if (![first, second, installation].includes(database)) throw new Error('Cleanup guard');
      await admin.query(`DROP DATABASE ${quote(database)}`);
    }
    console.log('Temporary databases removed; private local archives retained.');
  } finally {
    await admin.end();
  }
}
try {
  await main();
} catch (error) {
  console.error(
    `Local recovery drill failed at ${stage}; code: ${error.code ?? 'verification'}. Dev/test connections unchanged.`,
  );
  process.exitCode = 1;
}
