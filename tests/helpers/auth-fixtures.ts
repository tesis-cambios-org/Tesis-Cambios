import { readFile, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import type { Role } from '@el-flaco/contracts';
const require = createRequire(resolve('apps/api/package.json'));
const { Pool } = require('pg') as typeof import('pg');
const argon = require('@node-rs/argon2') as typeof import('@node-rs/argon2');
const settings = parseEnv(readFileSync(resolve('apps/api/.env.test'), 'utf8'));
if (!settings.DATABASE_URL || !new URL(settings.DATABASE_URL).pathname.endsWith('_test'))
  throw new Error('Las pruebas de navegador requieren una base _test aislada.');
const createTestPool = () => new Pool({ connectionString: settings.DATABASE_URL, max: 3 });
export let testPool = createTestPool();
export const fixturePassword = 'Una frase de prueba 2026!';
const fixtureIds: string[] = [];
export async function fixtureAccount(role: Role = 'owner') {
  const id = randomUUID();
  const email = `browser-${randomUUID()}@example.test`;
  const encoded = await argon.hash(fixturePassword, {
    algorithm: 2,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
  await testPool.query(
    'INSERT INTO auth_user(id,name,email,"emailVerified","firstName","lastName",phone,"birthDate",role,active,"termsVersion","termsAcceptedAt") VALUES($1,$2,$3,true,$4,$5,$6,$7,$8,true,$9,now())',
    [
      id,
      'Ana Prueba Navegador',
      email,
      'Ana',
      'Prueba Navegador',
      '88880000',
      '1990-01-01',
      role,
      'prototipo-2026-12-v1',
    ],
  );
  fixtureIds.push(id);
  await testPool.query(
    'INSERT INTO auth_account(id,"accountId","providerId","userId",password,"updatedAt") VALUES($1,$2,$3,$4,$5,now())',
    [randomUUID(), id, 'credential', id, encoded],
  );
  return { id, email, password: fixturePassword };
}
export function trackFixture(id: string) {
  fixtureIds.push(id);
}
export async function fixtureVeterinarian() {
  const user = await fixtureAccount('veterinarian');
  await testPool.query('INSERT INTO agenda_veterinarian(user_id) VALUES($1)', [user.id]);
  await testPool.query(
    'INSERT INTO agenda_vet_service(veterinarian_id,service_id) SELECT $1,id FROM agenda_service WHERE active',
    [user.id],
  );
  return user;
}
export async function fixturePet(ownerId: string, name = 'Canela de agenda') {
  const id = randomUUID();
  await testPool.query(
    `INSERT INTO owner_pet(id,owner_id,name,species,sex,birth_date,sterilized,request_key,request_hash) VALUES($1,$2,$3,'dog','female','2022-01-01','unknown',$4,'isolated-qa')`,
    [id, ownerId, name, randomUUID()],
  );
  return { id, name };
}
export async function emailMessage(email: string, kind: 'verification' | 'reset') {
  const folder = resolve(settings.MAIL_OUTBOX_DIR!);
  const files = await readdir(folder);
  const messages = await Promise.all(
    files
      .filter((file) => file.endsWith('.json'))
      .map(
        async (file) =>
          JSON.parse(await readFile(resolve(folder, file), 'utf8')) as {
            to: string;
            kind: string;
            url: string;
            createdAt: string;
          },
      ),
  );
  return messages
    .filter((item) => item.to === email && item.kind === kind)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
export async function clearRateFixtures() {
  await testPool.query('DELETE FROM auth_rate_limit');
  await testPool.query('DELETE FROM auth_request_budget');
}
export async function cleanupAuthFixtures() {
  const client = await testPool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-admin-v1'))");
    await client.query(
      'SELECT id FROM auth_user WHERE id=ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE',
      [fixtureIds],
    );
    await client.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");

    const createdCatalogs = await client.query<{ entity: string; entity_id: string }>(
      "SELECT entity,entity_id FROM admin_audit WHERE actor_id=ANY($1::uuid[]) AND action='create' AND entity IN ('services','diagnoses','specialties','categories','suppliers','products')",
      [fixtureIds],
    );
    const appointments = await client.query<{ id: string }>(
      'SELECT id FROM agenda_appointment WHERE owner_id=ANY($1::uuid[]) OR veterinarian_id=ANY($1::uuid[])',
      [fixtureIds],
    );
    const bookingIds = appointments.rows.map((item) => item.id);
    const feedbackIds = (
      await client.query<{ id: string }>(
        'SELECT id FROM feedback_case WHERE owner_id=ANY($1::uuid[]) OR veterinarian_id=ANY($1::uuid[])',
        [fixtureIds],
      )
    ).rows.map((r) => r.id);
    await client.query('DELETE FROM feedback_event WHERE case_id=ANY($1::uuid[])', [feedbackIds]);
    await client.query('DELETE FROM feedback_case WHERE id=ANY($1::uuid[])', [feedbackIds]);
    await client.query('DELETE FROM feedback_request WHERE actor_id=ANY($1::uuid[])', [fixtureIds]);
    const consults = await client.query<{ id: string }>(
      'SELECT id FROM clinical_consultation WHERE appointment_id=ANY($1::uuid[])',
      [bookingIds],
    );
    const consultIds = consults.rows.map((c) => c.id);
    const commercialSales = (
      await client.query<{ id: string }>(
        'SELECT id FROM commerce_sale WHERE cashier_id=ANY($1::uuid[]) OR owner_id=ANY($1::uuid[])',
        [fixtureIds],
      )
    ).rows.map((r) => r.id);
    for (const table of ['commerce_dispatch', 'commerce_void', 'commerce_payment', 'commerce_line'])
      await client.query(`DELETE FROM ${table} WHERE sale_id=ANY($1::uuid[])`, [commercialSales]);
    await client.query('DELETE FROM commerce_sale WHERE id=ANY($1::uuid[])', [commercialSales]);
    await client.query('DELETE FROM commerce_session WHERE cashier_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    const inventoryOps = (
      await client.query<{ id: string }>(
        'SELECT id FROM inventory_operation WHERE actor_id=ANY($1::uuid[]) OR consumption_id IN(SELECT id FROM inventory_consumption WHERE consultation_id=ANY($2::uuid[]))',
        [fixtureIds, consultIds],
      )
    ).rows.map((r) => r.id);
    await client.query('DELETE FROM inventory_request WHERE actor_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    await client.query('DELETE FROM inventory_movement WHERE operation_id=ANY($1::uuid[])', [
      inventoryOps,
    ]);
    await client.query(
      "DELETE FROM inventory_operation WHERE id=ANY($1::uuid[]) AND kind='reversal'",
      [inventoryOps],
    );
    await client.query('DELETE FROM inventory_operation WHERE id=ANY($1::uuid[])', [inventoryOps]);
    await client.query(
      'DELETE FROM inventory_consumption WHERE veterinarian_id=ANY($1::uuid[]) OR consultation_id=ANY($2::uuid[])',
      [fixtureIds, consultIds],
    );
    await client.query('DELETE FROM inventory_lot WHERE created_by=ANY($1::uuid[])', [fixtureIds]);
    await client.query('DELETE FROM clinical_reminder WHERE consultation_id=ANY($1::uuid[])', [
      consultIds,
    ]);
    await client.query('DELETE FROM clinical_request WHERE actor_id=ANY($1::uuid[])', [fixtureIds]);
    await client.query(
      'DELETE FROM clinical_exam_result WHERE exam_request_id IN(SELECT id FROM clinical_exam_request WHERE consultation_id=ANY($1::uuid[]))',
      [consultIds],
    );
    await client.query('DELETE FROM clinical_exam_request WHERE consultation_id=ANY($1::uuid[])', [
      consultIds,
    ]);
    await client.query(
      'DELETE FROM clinical_pharmacy_request WHERE consultation_id=ANY($1::uuid[])',
      [consultIds],
    );
    await client.query('DELETE FROM clinical_publication WHERE consultation_id=ANY($1::uuid[])', [
      consultIds,
    ]);
    await client.query('DELETE FROM clinical_revision WHERE consultation_id=ANY($1::uuid[])', [
      consultIds,
    ]);
    await client.query('DELETE FROM clinical_consultation WHERE id=ANY($1::uuid[])', [consultIds]);
    await client.query(
      'DELETE FROM agenda_mail_outbox WHERE event_id IN (SELECT id FROM agenda_event WHERE appointment_id=ANY($1::uuid[]))',
      [bookingIds],
    );
    await client.query('DELETE FROM agenda_request WHERE appointment_id=ANY($1::uuid[])', [
      bookingIds,
    ]);
    await client.query('DELETE FROM agenda_event WHERE appointment_id=ANY($1::uuid[])', [
      bookingIds,
    ]);
    await client.query('DELETE FROM agenda_reservation WHERE appointment_id=ANY($1::uuid[])', [
      bookingIds,
    ]);
    await client.query('DELETE FROM agenda_appointment WHERE id=ANY($1::uuid[])', [bookingIds]);
    await client.query('DELETE FROM agenda_absence WHERE veterinarian_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    await client.query('DELETE FROM agenda_vet_service WHERE veterinarian_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    await client.query('DELETE FROM admin_vet_specialty WHERE veterinarian_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    await client.query('DELETE FROM agenda_veterinarian WHERE user_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    await client.query('DELETE FROM owner_audit WHERE owner_id=ANY($1::uuid[])', [fixtureIds]);
    await client.query('DELETE FROM owner_notification WHERE owner_id=ANY($1::uuid[])', [
      fixtureIds,
    ]);
    await client.query('DELETE FROM owner_pet WHERE owner_id=ANY($1::uuid[])', [fixtureIds]);
    await client.query(
      'DELETE FROM admin_staff_invitation WHERE created_by=ANY($1::uuid[]) OR accepted_by=ANY($1::uuid[])',
      [fixtureIds],
    );
    await client.query('DELETE FROM admin_request WHERE actor_id=ANY($1::uuid[])', [fixtureIds]);
    await client.query('DELETE FROM admin_audit WHERE actor_id=ANY($1::uuid[])', [fixtureIds]);
    const createdIds = createdCatalogs.rows.map((r) => r.entity_id);
    await client.query('DELETE FROM admin_product WHERE id=ANY($1::uuid[])', [createdIds]);
    await client.query('DELETE FROM admin_catalog WHERE id=ANY($1::uuid[])', [createdIds]);
    await client.query('DELETE FROM agenda_service WHERE id=ANY($1::uuid[])', [
      createdCatalogs.rows.filter((r) => r.entity === 'services').map((r) => r.entity_id),
    ]);
    await client.query('DELETE FROM clinical_diagnosis_catalog WHERE id=ANY($1::uuid[])', [
      createdCatalogs.rows.filter((r) => r.entity === 'diagnoses').map((r) => r.entity_id),
    ]);
    await client.query('DELETE FROM auth_user WHERE id=ANY($1::uuid[])', [fixtureIds]);

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  await testPool.end();
  fixtureIds.length = 0;
  testPool = createTestPool();
}
