import { readFile, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { getMigrations } from 'better-auth/db/migration';
import { loadEnvironment } from '../infrastructure/environment.js';
import { readConfig } from '../infrastructure/config.js';
import { createAuthRuntime } from '../modules/auth/auth.js';

if (process.argv.includes('--test')) process.env.NODE_ENV = 'test';
loadEnvironment();
const runtime = createAuthRuntime(readConfig());
if (!runtime) throw new Error('Configura DATABASE_URL y BETTER_AUTH_SECRET antes de migrar.');
const base = fileURLToPath(new URL('../../migrations/', import.meta.url));
const connection = await runtime.pool.connect();
try {
  await connection.query("SELECT pg_advisory_lock(hashtext('el-flaco-schema-migrations'))");
  await connection.query(
    'CREATE TABLE IF NOT EXISTS app_migrations(version text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())',
  );
  const generated = `${base}001_auth_core.sql`;
  if (process.argv.includes('--generate')) {
    try {
      await access(generated);
      throw new Error('La migración 001 ya existe; no se sobrescribe.');
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    }
    const plan = await getMigrations(runtime.auth.options);
    await writeFile(generated, `${await plan.compileMigrations()}\n`, { flag: 'wx' });
  }
  for (const name of [
    '001_auth_core.sql',
    '002_auth_guards.sql',
    '003_auth_access_revocation.sql',
    '004_owner_portal.sql',
    '005_appointments.sql',
    '006_appointment_event_snapshot.sql',
    '007_clinical.sql',
    '008_clinical_reminders.sql',
    '009_administration.sql',
    '010_inventory.sql',
    '011_commerce.sql',
    '012_commerce_payment_integrity.sql',
    '013_feedback.sql',
    '014_public_content.sql',
  ]) {
    const sql = await readFile(`${base}${name}`, 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const existing = await connection.query<{ checksum: string }>(
      'SELECT checksum FROM app_migrations WHERE version=$1',
      [name],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].checksum !== checksum)
        throw new Error(`La migración aplicada ${name} cambió. Crea otra versión.`);
      continue;
    }
    await connection.query('BEGIN');
    try {
      await connection.query(sql);
      await connection.query('INSERT INTO app_migrations(version,checksum) VALUES($1,$2)', [
        name,
        checksum,
      ]);
      await connection.query('COMMIT');
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    }
    console.log(`Aplicada ${name}`);
  }
  console.log(
    `Esquema de autenticación listo (${process.env.NODE_ENV === 'test' ? 'pruebas' : 'desarrollo'}).`,
  );
} finally {
  await connection.query("SELECT pg_advisory_unlock(hashtext('el-flaco-schema-migrations'))");
  connection.release();
  await runtime.pool.end();
}
