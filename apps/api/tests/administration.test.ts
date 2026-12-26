import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  cleanupAuthFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { readConfig } from '../src/infrastructure/config.js';
import {
  catalogRecordSchema,
  adminAccountSchema,
  adminScheduleSchema,
  type CatalogRecord,
  type CatalogInput,
} from '@el-flaco/contracts';
import { AdminRepository } from '../src/modules/administration/repository.js';
import { bootstrapAdministrator } from '../src/modules/administration/invitations.js';
import { ClinicalUseCases } from '../src/modules/clinical/use-cases.js';
import { ClinicalRepository } from '../src/modules/clinical/repository.js';
process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();

test('administración: catálogos, cuentas, agenda protegida e incorporación verificada', async (ctx) => {
  const runtime = createAuthRuntime(config)!,
    app = createApp({ auth: runtime, mode: 'test', logger: { level: 'error' } });
  let n = 1;
  async function send(path: string, cookie = '', body?: unknown, key = randomUUID()) {
    return app.inject({
      url: '/api/v1' + path,
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        cookie,
        origin: config.PUBLIC_ORIGIN,
        'x-el-flaco-request': '1',
        'idempotency-key': key,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
      remoteAddress: `127.7.${Math.floor(n / 240)}.${(n++ % 240) + 1}`,
    });
  }
  const admin = await fixtureAccount('administrator'),
    owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    cashier = await fixtureAccount('cashier'),
    candidate = await fixtureAccount();
  const pet = await fixturePet(owner.id, 'Mascota administrativa de QA');
  const login = async (user: typeof admin) => {
    const r = await send('/auth/sign-in/email', '', {
      email: user.email,
      password: user.password,
      rememberMe: false,
    });
    assert.equal(r.statusCode, 200, r.body);
    const raw = r.headers['set-cookie'];
    return (Array.isArray(raw) ? raw : [raw ?? '']).map((x) => x.split(';')[0]).join('; ');
  };
  const a = await login(admin),
    o = await login(owner),
    v = await login(vet),
    cash = await login(cashier);
  const stem = 'qa-' + randomUUID();
  const values: Partial<Record<CatalogInput['kind'], CatalogRecord>> = {};
  const create = async (value: CatalogInput, key = randomUUID()) => {
    const r = await send(
      '/administrator/catalog',
      a,
      { version: 0, reason: 'Catálogo aislado de QA', value },
      key,
    );
    assert.equal(r.statusCode, 200, r.body);
    return catalogRecordSchema.parse(r.json());
  };
  const save = async (item: CatalogRecord, patch: Record<string, unknown>, key = randomUUID()) =>
    send(
      '/administrator/catalog/' + item.id,
      a,
      {
        version: item.version,
        reason: 'Cambio autorizado de QA',
        value: { ...item.value, ...patch },
      },
      key,
    );
  try {
    await ctx.test('cuatro roles, origen, claves, cuerpo estricto y límite clínico', async () => {
      assert.equal((await send('/administrator/pets')).statusCode, 401);
      for (const cookie of [o, v, cash])
        assert.equal((await send('/administrator/pets', cookie)).statusCode, 403);
      assert.equal((await send('/veterinarian/clinical/dashboard', a)).statusCode, 403);
      const r = await app.inject({
        url: '/api/v1/administrator/catalog',
        method: 'POST',
        headers: { cookie: a, origin: 'https://foreign.invalid', 'x-el-flaco-request': '1' },
        payload: {},
      });
      assert.equal(r.statusCode, 403);
      assert.equal(
        (
          await send('/administrator/catalog', a, {
            version: 0,
            reason: 'Prueba',
            value: {
              kind: 'services',
              code: 'invalid',
              name: 'Prueba',
              active: true,
              demonstration: true,
              price: '1.234',
            },
          })
        ).statusCode,
        400,
      );
      assert.equal((await send('/administrator/pets?ownerId=' + owner.id, a)).statusCode, 400);
      assert.equal((await send('/administrator/pets', a)).statusCode, 200);
    });
    await ctx.test(
      'seis catálogos y alta concurrente idempotente con un solo registro/auditoría',
      async () => {
        const value: CatalogInput = {
            kind: 'categories',
            code: stem + '-cat',
            name: 'Categoría ficticia ' + stem,
            active: true,
            demonstration: true,
          },
          key = randomUUID();
        const results = await Promise.all([create(value, key), create(value, key)]);
        assert.equal(results[0]!.id, results[1]!.id);
        values.categories = results[0];
        assert.equal(
          (
            await testPool.query('SELECT count(*)::int n FROM admin_audit WHERE entity_id=$1', [
              results[0]!.id,
            ])
          ).rows[0].n,
          1,
        );
        values.suppliers = await create({
          kind: 'suppliers',
          code: stem + '-supplier',
          name: 'Proveedor ficticio',
          active: true,
          demonstration: true,
          email: '',
          phone: '',
          address: '',
        });
        values.specialties = await create({
          kind: 'specialties',
          code: stem + '-spec',
          name: 'Especialidad de prueba',
          active: true,
          demonstration: true,
        });
        values.diagnoses = await create({
          kind: 'diagnoses',
          code: stem + '-diagnosis',
          name: 'Clasificación local de prueba',
          active: true,
          demonstration: true,
        });
        values.services = await create({
          kind: 'services',
          code: stem + '-service',
          name: 'Servicio de prueba',
          active: true,
          demonstration: true,
          price: null,
        });
        values.products = await create({
          kind: 'products',
          code: stem + '-product',
          name: 'Producto ficticio',
          active: true,
          demonstration: true,
          categoryId: values.categories!.id,
          supplierId: values.suppliers!.id,
          unit: 'tableta',
          purchasePrice: null,
          salePrice: '12.50',
          minimumStock: 3,
          expiryWarningDays: 30,
          perishable: true,
        });
        assert.equal(
          values.products.value.kind === 'products' && values.products.value.salePrice,
          '12.50',
        );
        assert.equal(
          (await send('/administrator/catalog', a, { version: 0, reason: 'Duplicado', value }))
            .statusCode,
          409,
        );
        for (const kind of Object.keys(values)) {
          const list = await send('/administrator/catalog/' + kind, a);
          assert.equal(list.statusCode, 200, list.body);
          assert.ok(
            list
              .json()
              .items.some((x: { id: string }) => x.id === values[kind as CatalogInput['kind']]!.id),
          );
        }
      },
    );
    await ctx.test(
      'ediciones concurrentes y claves reutilizadas no sobrescriben cambios',
      async () => {
        const item = values.services!;
        const r = await Promise.all([
          save(item, { price: '120.50' }),
          save(item, { price: '130.00' }),
        ]);
        assert.deepEqual(r.map((x) => x.statusCode).sort(), [200, 409]);
        values.services = catalogRecordSchema.parse(r.find((x) => x.statusCode === 200)!.json());
        assert.equal((await save(item, { price: '99.00' })).statusCode, 409);
        const key = randomUUID(),
          changed = await save(values.services!, { name: 'Servicio con nuevo nombre' }, key);
        assert.equal(changed.statusCode, 200, changed.body);
        assert.equal(
          (await save(values.services!, { name: 'Otro contenido' }, key)).statusCode,
          409,
        );
        values.services = catalogRecordSchema.parse(changed.json());
        assert.equal(
          (
            await app.inject({
              url: '/api/v1/administrator/catalog/' + item.id,
              method: 'DELETE',
              headers: { cookie: a },
            })
          ).statusCode,
          404,
        );
      },
    );
    await ctx.test(
      'referencias por tipo y unidad estable; inactivos conservan vínculos previos',
      async () => {
        assert.equal((await save(values.products!, { unit: 'frasco' })).statusCode, 409);
        assert.equal(
          (await save(values.products!, { categoryId: values.suppliers!.id })).statusCode,
          404,
        );
        const inactive = await save(values.categories!, { active: false });
        assert.equal(inactive.statusCode, 200, inactive.body);
        values.categories = catalogRecordSchema.parse(inactive.json());
        const r = await save(values.products!, { minimumStock: 5 });
        assert.equal(r.statusCode, 200, r.body);
        values.products = catalogRecordSchema.parse(r.json());
        assert.equal(
          (
            await send('/administrator/catalog', a, {
              version: 0,
              reason: 'Referencia inactiva',
              value: { ...values.products.value, code: stem + '-second' },
            })
          ).statusCode,
          409,
        );
      },
    );
    await ctx.test(
      'directorio mínimo, rol con historia bloqueado y retiro de sesiones',
      async () => {
        const list = await send('/administrator/accounts/owners?q=' + owner.email, a);
        assert.equal(list.statusCode, 200, list.body);
        const account = adminAccountSchema.parse(list.json().items[0]);
        assert.equal('password' in list.json().items[0], false);
        const body = { ...account, reason: 'Prueba de cambio de rol' };
        const { id: ignoredId, email: ignoredEmail, verified: ignoredVerified, ...input } = body;
        void ignoredId;
        void ignoredEmail;
        void ignoredVerified;
        assert.equal(
          (await send('/administrator/accounts/' + owner.id, a, { ...input, role: 'cashier' }))
            .statusCode,
          409,
        );
        const own = adminAccountSchema.parse(
          (await send('/administrator/accounts/staff?q=' + admin.email, a)).json().items[0],
        );
        assert.equal(
          (
            await send('/administrator/accounts/' + admin.id, a, {
              version: own.version,
              firstName: own.firstName,
              lastName: own.lastName,
              phone: own.phone,
              birthDate: own.birthDate,
              role: own.role,
              active: false,
              reason: 'Prueba de autoprotección',
            })
          ).statusCode,
          409,
        );
        const target = adminAccountSchema.parse(
          (await send('/administrator/accounts/staff?q=' + cashier.email, a)).json().items[0],
        );
        const r = await send('/administrator/accounts/' + cashier.id, a, {
          version: target.version,
          firstName: target.firstName,
          lastName: target.lastName,
          phone: target.phone,
          birthDate: target.birthDate,
          role: target.role,
          active: false,
          reason: 'Desactivación de cuenta de QA',
        });
        assert.equal(r.statusCode, 200, r.body);
        assert.equal((await send('/session', cash)).json().status, 'anonymous');
        assert.equal(
          (
            await testPool.query('SELECT count(*)::int n FROM auth_session WHERE "userId"=$1', [
              cashier.id,
            ])
          ).rows[0].n,
          0,
        );
      },
    );
    await ctx.test(
      'horarios protegen original y propuesta; no desactivan personal ni servicio con atención vigente',
      async () => {
        const schedule = adminScheduleSchema.parse(
          (await send('/administrator/schedules/' + vet.id, a)).json(),
        );
        const serviceId = values.services!.id;
        const initial = {
          ...schedule,
          serviceIds: [...schedule.serviceIds, serviceId],
          specialtyIds: [values.specialties!.id],
        };
        const { veterinarianId, veterinarianName, veterinarianEmail, ...fields } = initial;
        void veterinarianName;
        void veterinarianEmail;
        void veterinarianId;
        const first = await send('/administrator/schedules/' + vet.id, a, {
          ...fields,
          reason: 'Asignaciones de prueba',
        });
        assert.equal(first.statusCode, 200, first.body);
        const current = adminScheduleSchema.parse(first.json()),
          appointment = randomUUID();
        const start = (
          await testPool.query(
            "SELECT ((current_date+((8-extract(isodow FROM current_date)::int)%7)+7)::text||'T14:00:00-06:00')::timestamptz start",
          )
        ).rows[0].start as Date;
        const end = new Date(start.getTime() + 3600000),
          proposal = new Date(end.getTime() + 3600000),
          proposalEnd = new Date(proposal.getTime() + 3600000);
        await testPool.query(
          `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency,original_status,proposal_start,proposal_end,proposal_until,proposal_reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'rescheduling_pending','Atención ficticia de QA','normal','confirmed',$9,$10,$7,'Propuesta ficticia')`,
          [
            appointment,
            'QA-ADMIN-' + appointment,
            owner.id,
            pet.id,
            serviceId,
            vet.id,
            start,
            end,
            proposal,
            proposalEnd,
          ],
        );
        for (const [kind, s, e] of [
          ['original', start, end],
          ['proposal', proposal, proposalEnd],
        ] as const)
          await testPool.query(
            'INSERT INTO agenda_reservation(appointment_id,kind,veterinarian_id,pet_id,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6)',
            [appointment, kind, vet.id, pet.id, s, e],
          );
        const {
          veterinarianId: unused,
          veterinarianName: unusedName,
          veterinarianEmail: unusedEmail,
          ...currentFields
        } = current;
        void unusedName;
        void unusedEmail;
        void unused;
        for (const patch of [
          { enabled: false },
          { serviceIds: [] },
          { workingDays: [] },
          { breaks: [{ fromMinute: 840, toMinute: 900 }] },
          {
            absences: [
              {
                id: randomUUID(),
                startsAt: proposal.toISOString(),
                endsAt: proposalEnd.toISOString(),
                reason: 'Ausencia incompatible',
              },
            ],
          },
        ])
          assert.equal(
            (
              await send('/administrator/schedules/' + vet.id, a, {
                ...currentFields,
                ...patch,
                reason: 'Cambio incompatible de QA',
              })
            ).statusCode,
            409,
          );
        assert.equal((await save(values.services!, { active: false })).statusCode, 409);
        const account = adminAccountSchema.parse(
          (await send('/administrator/accounts/staff?q=' + vet.email, a)).json().items[0],
        );
        const { id: uid, email: mail, verified, ...accountInput } = account;
        void uid;
        void mail;
        void verified;
        assert.equal(
          (
            await send('/administrator/accounts/' + vet.id, a, {
              ...accountInput,
              active: false,
              reason: 'Desactivación incompatible',
            })
          ).statusCode,
          409,
        );
        const safe = await send('/administrator/schedules/' + vet.id, a, {
          ...currentFields,
          workingDays: [0, 1, 2, 3, 4, 5],
          reason: 'Ampliación sin afectar reservas',
        });
        assert.equal(safe.statusCode, 200, safe.body);
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int n FROM agenda_reservation WHERE appointment_id=$1',
              [appointment],
            )
          ).rows[0].n,
          2,
        );
        await testPool.query('DELETE FROM agenda_reservation WHERE appointment_id=$1', [
          appointment,
        ]);
        await testPool.query(
          "UPDATE agenda_appointment SET status='cancelled',proposal_start=NULL,proposal_end=NULL,proposal_until=NULL,proposal_reason=NULL,original_status=NULL WHERE id=$1",
          [appointment],
        );
      },
    );
    await ctx.test(
      'alta administrativa de mascota ligada a propietario verificado, idempotente y sin antecedentes inventados',
      async () => {
        const body = {
            ownerId: owner.id,
            name: 'Alta administrativa de QA',
            species: 'cat',
            speciesOther: '',
            breed: '',
            sex: 'unknown',
            birthDate: null,
            approximateAgeMonths: 24,
            color: '',
            reason: 'Registro solicitado por propietario ficticio',
          },
          key = randomUUID();
        const results = await Promise.all([
          send('/administrator/pets', a, body, key),
          send('/administrator/pets', a, body, key),
        ]);
        for (const r of results) assert.equal(r.statusCode, 200, r.body);
        assert.equal(results[0]!.json().id, results[1]!.json().id);
        const row = (
          await testPool.query(
            'SELECT owner_id,allergies,observations,sterilized,age_as_of FROM owner_pet WHERE id=$1',
            [results[0]!.json().id],
          )
        ).rows[0];
        assert.equal(row.owner_id, owner.id);
        assert.equal(row.allergies, '');
        assert.equal(row.observations, '');
        assert.equal(row.sterilized, 'unknown');
        assert.ok(row.age_as_of);
        assert.equal(
          (await send('/administrator/pets', a, { ...body, ownerId: vet.id })).statusCode,
          409,
        );
        assert.equal(
          (await send('/administrator/pets', a, { ...body, birthDate: '2022-01-01' })).statusCode,
          400,
        );
      },
    );
    await ctx.test('gestión de mascota conserva citas y oculta antecedentes clínicos', async () => {
      await testPool.query(
        "UPDATE owner_pet SET allergies='PRIVADO ALERGIA',observations='PRIVADO OBSERVACIONES' WHERE id=$1",
        [pet.id],
      );
      const list = await send('/administrator/pets?q=' + pet.name, a);
      assert.equal(list.statusCode, 200, list.body);
      assert.ok(!list.body.includes('PRIVADO'));
      const row = list.json().items[0];
      const r = await send('/administrator/pets/' + pet.id, a, {
        version: row.version,
        name: 'Identificación corregida',
        breed: 'Prueba',
        sex: 'female',
        color: 'Marrón',
        active: false,
        reason: 'Corrección administrativa de identificación',
      });
      assert.equal(r.statusCode, 200, r.body);
      const actual = (
        await testPool.query('SELECT owner_id,allergies,active FROM owner_pet WHERE id=$1', [
          pet.id,
        ])
      ).rows[0];
      assert.equal(actual.owner_id, owner.id);
      assert.equal(actual.allergies, 'PRIVADO ALERGIA');
      assert.equal(actual.active, false);
      assert.equal(
        (
          await send('/administrator/pets/' + pet.id, a, {
            version: row.version,
            name: 'Otro nombre',
            breed: '',
            sex: 'unknown',
            color: '',
            active: true,
            reason: 'Edición obsoleta',
          })
        ).statusCode,
        409,
      );
    });
    await ctx.test(
      'invitación requiere correo verificado coincidente, es revocable y se acepta una sola vez',
      async () => {
        const email = 'invited-' + randomUUID() + '@example.test';
        const invitation = await send('/administrator/invitations', a, {
          email,
          role: 'veterinarian',
          reason: 'Alta autorizada de QA',
        });
        assert.equal(invitation.statusCode, 200, invitation.body);
        const id = invitation.json().id;
        assert.equal(
          (await send('/owner/staff-invitations/' + id + '/accept', o, { accept: true }))
            .statusCode,
          404,
        );
        await testPool.query('UPDATE auth_user SET email=$2 WHERE id=$1', [candidate.id, email]);
        const cookie = await login({ ...candidate, email });
        assert.equal((await send('/owner/staff-invitations', cookie)).json().items[0].id, id);
        const accepted = await send('/owner/staff-invitations/' + id + '/accept', cookie, {
          accept: true,
        });
        assert.equal(accepted.statusCode, 200, accepted.body);
        assert.equal((await send('/session', cookie)).json().status, 'anonymous');
        const row = (
          await testPool.query(
            'SELECT u.role,v.enabled FROM auth_user u JOIN agenda_veterinarian v ON v.user_id=u.id WHERE u.id=$1',
            [candidate.id],
          )
        ).rows[0];
        assert.equal(row.role, 'veterinarian');
        assert.equal(row.enabled, false);
        assert.equal(
          (await send('/owner/staff-invitations/' + id + '/accept', cookie, { accept: true }))
            .statusCode,
          401,
        );
        const revoked = await send('/administrator/invitations', a, {
          email: 'revoke-' + randomUUID() + '@example.test',
          role: 'cashier',
          reason: 'Invitación revocable',
        });
        assert.equal(revoked.statusCode, 200, revoked.body);
        assert.equal(
          (
            await send('/administrator/invitations/' + revoked.json().id + '/revoke', a, {
              reason: 'Revocación expresa',
            })
          ).statusCode,
          200,
        );
      },
    );
    await ctx.test(
      'catálogos inactivos conservan correcciones y avisos publicados tras desactivar al autor',
      async () => {
        const appointment = randomUUID(),
          service = values.services!,
          diagnosis = values.diagnoses!;
        await testPool.query(
          `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,$5,$6,now()-interval '3 hour',now()-interval '2 hour','confirmed','Consulta ficticia para conservar referencias','normal')`,
          [appointment, 'QA-HIST-' + appointment, owner.id, pet.id, service.id, vet.id],
        );
        const started = await send(
          '/veterinarian/clinical/appointments/' + appointment + '/start',
          v,
          { appointmentVersion: 1 },
        );
        assert.equal(started.statusCode, 200, started.body);
        let consult = started.json();
        const today = (
          await testPool.query(
            "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text today",
          )
        ).rows[0].today as string;
        const content = {
          ...consult.content,
          diagnoses: [
            { catalogId: diagnosis.id, certainty: 'definitive', detail: 'Detalle de QA' },
          ],
          procedures: [{ serviceId: service.id, quantity: 1, observations: '' }],
          prevention: [
            {
              kind: 'vaccine',
              name: 'Prueba ficticia',
              lot: 'QA',
              appliedOn: today,
              nextDoseOn: today,
              observations: '',
            },
          ],
        };
        const finalized = await send(
          '/veterinarian/clinical/consultations/' + consult.id + '/finalize',
          v,
          { version: consult.version, content },
        );
        assert.equal(finalized.statusCode, 200, finalized.body);
        consult = finalized.json();
        const pub = await send(
          '/veterinarian/clinical/consultations/' + consult.id + '/publish',
          v,
          { version: consult.version, section: 'vaccines' },
        );
        assert.equal(pub.statusCode, 200, pub.body);
        assert.equal((await save(service, { active: false })).statusCode, 200);
        assert.equal((await save(diagnosis, { active: false })).statusCode, 200);
        const corrected = await send(
          '/veterinarian/clinical/consultations/' + consult.id + '/correct',
          v,
          {
            version: consult.version,
            reason: 'Corrección sin cambiar referencias históricas',
            content: {
              ...consult.content,
              recommendations: 'Recomendación corregida',
              diagnoses: consult.content.diagnoses.map((d: Record<string, unknown>) => ({
                ...d,
                name: 'ETIQUETA INYECTADA',
              })),
            },
          },
        );
        assert.equal(corrected.statusCode, 200, corrected.body);
        consult = corrected.json();
        assert.equal(consult.content.diagnoses[0].name, diagnosis.value.name);
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + consult.id + '/correct', v, {
              version: consult.version,
              reason: 'Intento de cambiar diagnóstico inactivo',
              content: {
                ...consult.content,
                diagnoses: consult.content.diagnoses.map((d: Record<string, unknown>) => ({
                  ...d,
                  detail: 'Otro detalle',
                })),
              },
            })
          ).statusCode,
          400,
        );
        const account = adminAccountSchema.parse(
          (await send('/administrator/accounts/staff?q=' + vet.email, a)).json().items[0],
        );
        const { id: uid, email: mail, verified, ...input } = account;
        void uid;
        void mail;
        void verified;
        const off = await send('/administrator/accounts/' + vet.id, a, {
          ...input,
          active: false,
          reason: 'Salida de personal sin atenciones vigentes',
        });
        assert.equal(off.statusCode, 200, off.body);
        const worker = new ClinicalUseCases(new ClinicalRepository(runtime.pool));
        await worker.maintain();
        await worker.maintain();
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int n FROM clinical_reminder WHERE consultation_id=$1',
              [consult.id],
            )
          ).rows[0].n,
          1,
        );
        assert.equal(
          (await send('/owner/clinical/pets/' + pet.id + '/vaccines', o)).statusCode,
          200,
        );
      },
    );
    await ctx.test(
      'bootstrap inicial real en esquema transaccional aislado y revocación de sesión',
      async () => {
        const c = await runtime.pool.connect(),
          schema = 'qa_bootstrap_' + randomUUID().replaceAll('-', '');
        try {
          await c.query('BEGIN');
          await c.query(`CREATE SCHEMA ${schema}`);
          await c.query(`SET LOCAL search_path TO ${schema}`);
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
          ])
            await c.query(await readFile(resolve('apps/api/migrations', name), 'utf8'));
          const id = randomUUID();
          await c.query(
            `INSERT INTO auth_user(id,name,email,"emailVerified","firstName","lastName",phone,"birthDate",role,active,"termsVersion") VALUES($1,'Instalación QA','bootstrap@example.test',true,'Instalación','QA','88880000','1990-01-01','owner',true,'prototipo-2026-12-v1')`,
            [id],
          );
          await c.query(
            'INSERT INTO auth_session(id,"userId",token,"expiresAt","updatedAt") VALUES($1,$2,$3,now()+interval \'1 hour\',now())',
            [randomUUID(), id, randomUUID()],
          );
          const repo = new AdminRepository(runtime.pool);
          await bootstrapAdministrator(c, 'bootstrap@example.test', repo);
          assert.equal(
            (await c.query('SELECT role FROM auth_user WHERE id=$1', [id])).rows[0].role,
            'administrator',
          );
          assert.equal((await c.query('SELECT count(*)::int n FROM auth_session')).rows[0].n, 0);
          assert.equal(
            (await c.query("SELECT count(*)::int n FROM admin_audit WHERE action='bootstrap'"))
              .rows[0].n,
            1,
          );
          await assert.rejects(
            () => bootstrapAdministrator(c, 'bootstrap@example.test', repo),
            /Ya existe/,
          );
        } finally {
          await c.query('ROLLBACK');
          c.release();
        }
      },
    );
    await ctx.test(
      'bootstrap no se repite cuando ya existe administrador; auditoría paginada sin secretos',
      async () => {
        const c = await runtime.pool.connect();
        try {
          await c.query('BEGIN');
          await assert.rejects(
            () => bootstrapAdministrator(c, owner.email, new AdminRepository(runtime.pool)),
            /Ya existe/,
          );
          await c.query('ROLLBACK');
        } finally {
          c.release();
        }
        const audit = await send('/administrator/audit', a);
        assert.equal(audit.statusCode, 200, audit.body);
        assert.ok(audit.json().total >= 10);
        assert.ok(audit.json().items.length <= 20);
        assert.ok(!audit.body.includes('before_data'));
        assert.ok(!audit.body.includes('password'));
      },
    );
  } finally {
    await app.close();
    await cleanupAuthFixtures();
    await testPool.end();
  }
});
