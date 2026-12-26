import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  cleanupAuthFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { readConfig } from '../src/infrastructure/config.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { consultationSchema, type Consultation } from '@el-flaco/contracts';
import { ClinicalUseCases } from '../src/modules/clinical/use-cases.js';
import { ClinicalRepository } from '../src/modules/clinical/repository.js';
process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();
test('clínica: permisos por asignación, revisiones, publicación y documentos privados', async (ctx) => {
  const runtime = createAuthRuntime(config)!;
  const app = createApp({ auth: runtime, mode: 'test' });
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
      remoteAddress: `127.6.0.${n++}`,
    });
  }
  const owner = await fixtureAccount(),
    other = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    vetB = await fixtureVeterinarian(),
    admin = await fixtureAccount('administrator');
  const pet = await fixturePet(owner.id);
  const login = async (user: typeof owner) => {
    const r = await send('/auth/sign-in/email', '', {
      email: user.email,
      password: user.password,
      rememberMe: false,
    });
    assert.equal(r.statusCode, 200, r.body);
    const raw = r.headers['set-cookie'];
    return (Array.isArray(raw) ? raw : [raw ?? '']).map((x) => x.split(';')[0]).join('; ');
  };
  const a = await login(owner),
    b = await login(other),
    v = await login(vet),
    vB = await login(vetB),
    adm = await login(admin);
  const appointment = randomUUID();
  await testPool.query(
    `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,date_trunc('day',now())-interval '1 day'+interval '14 hours',date_trunc('day',now())-interval '1 day'+interval '15 hours','confirmed','Consulta clínica ficticia','normal')`,
    [appointment, 'QA-CLIN-' + appointment, owner.id, pet.id, vet.id],
  );
  let c: Consultation;
  try {
    await ctx.test('roles, origen y asignación deniegan acceso clínico ajeno', async () => {
      assert.equal((await send('/veterinarian/clinical/dashboard')).statusCode, 401);
      assert.equal((await send('/veterinarian/clinical/dashboard', adm)).statusCode, 403);
      assert.equal((await send('/veterinarian/clinical/patients/' + pet.id, vB)).statusCode, 404);
      assert.equal((await send('/veterinarian/clinical/patients/' + pet.id, v)).statusCode, 200);
      assert.equal(
        (
          await send('/veterinarian/clinical/appointments/' + appointment + '/start', vB, {
            appointmentVersion: 1,
          })
        ).statusCode,
        404,
      );
      const origin = await app.inject({
        url: '/api/v1/veterinarian/clinical/appointments/' + appointment + '/start',
        method: 'POST',
        headers: {
          cookie: v,
          origin: 'https://foreign.invalid',
          'content-type': 'application/json',
          'x-el-flaco-request': '1',
          'idempotency-key': randomUUID(),
        },
        payload: JSON.stringify({ appointmentVersion: 1 }),
      });
      assert.equal(origin.statusCode, 403);
    });
    await ctx.test('inicio único, idempotente y versión de agenda; calendario real', async () => {
      const key = randomUUID();
      const results = await Promise.all([
        send(
          '/veterinarian/clinical/appointments/' + appointment + '/start',
          v,
          { appointmentVersion: 1 },
          key,
        ),
        send(
          '/veterinarian/clinical/appointments/' + appointment + '/start',
          v,
          { appointmentVersion: 1 },
          key,
        ),
      ]);
      for (const r of results) assert.equal(r.statusCode, 200, r.body);
      c = consultationSchema.parse(results[0]!.json());
      assert.equal(results[1]!.json().id, c.id);
      assert.equal(
        (await testPool.query('SELECT status FROM agenda_appointment WHERE id=$1', [appointment]))
          .rows[0].status,
        'in_consultation',
      );
      assert.equal(
        (
          await send('/veterinarian/clinical/appointments/' + appointment + '/start', v, {
            appointmentVersion: 1,
          })
        ).statusCode,
        409,
      );
      const date = (
        await testPool.query(
          "SELECT to_char(starts_at AT TIME ZONE 'America/Managua','YYYY-MM-DD') date FROM agenda_appointment WHERE id=$1",
          [appointment],
        )
      ).rows[0].date;
      for (const view of ['day', 'week', 'month']) {
        const r = await send(`/veterinarian/clinical/calendar?date=${date}&view=${view}`, v);
        assert.equal(r.statusCode, 200, r.body);
        assert.ok(r.json().items.some((i: { id: string }) => i.id === appointment));
      }
    });
    await ctx.test(
      'borradores privados; finalización y corrección conservan revisiones',
      async () => {
        c.content.internalNotes = 'SECRETO INTERNO QA';
        c.content.treatment = 'Plan profesional de prueba';
        c.content.diagnoses = [
          {
            catalogId: '20000000-0000-4000-8000-000000000003',
            certainty: 'preliminary',
            detail: 'Descripción diagnóstica ficticia',
          },
        ];
        c.content.prescription = [
          {
            medication: 'Producto ficticio',
            dose: 'Dosis de prueba',
            route: 'Prueba',
            frequency: 'Prueba',
            duration: 'Prueba',
            quantity: 1,
            unit: 'unidad',
            instructions: 'Solo registro ficticio',
          },
        ];
        c.content.examRequests = [{ type: 'Examen ficticio', observations: 'Prueba' }];
        const today = (
          await testPool.query(
            "SELECT to_char(clock_timestamp() AT TIME ZONE 'America/Managua','YYYY-MM-DD') today",
          )
        ).rows[0].today;
        c.content.prevention = [
          {
            kind: 'vaccine',
            name: 'Aplicación ficticia',
            lot: 'QA-ONLY',
            appliedOn: today,
            nextDoseOn: today,
            observations: 'Prueba',
          },
        ];
        const saved = await send('/veterinarian/clinical/consultations/' + c.id + '/save', v, {
          version: c.version,
          content: c.content,
        });
        assert.equal(saved.statusCode, 200, saved.body);
        c = consultationSchema.parse(saved.json());
        assert.equal(
          (await send('/owner/clinical/pets/' + pet.id + '/history', a)).json().items.length,
          0,
        );
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/publish', v, {
              version: c.version,
              section: 'history',
            })
          ).statusCode,
          409,
        );
        const final = await send('/veterinarian/clinical/consultations/' + c.id + '/finalize', v, {
          version: c.version,
          content: c.content,
        });
        assert.equal(final.statusCode, 200, final.body);
        c = consultationSchema.parse(final.json());
        assert.ok(c.completedAt);
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/save', v, {
              version: c.version,
              content: c.content,
            })
          ).statusCode,
          409,
        );
        const oldVersion = c.version;
        c.content.recommendations = 'Recomendación corregida ficticia';
        const corrected = await send(
          '/veterinarian/clinical/consultations/' + c.id + '/correct',
          v,
          { version: c.version, content: c.content, reason: 'Corrección de prueba' },
        );
        assert.equal(corrected.statusCode, 200, corrected.body);
        c = consultationSchema.parse(corrected.json());
        assert.equal(c.version, oldVersion + 1);
        assert.equal(c.revisions.length, 4);
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int n FROM clinical_revision WHERE consultation_id=$1',
              [c.id],
            )
          ).rows[0].n,
          4,
        );
        await assert.rejects(
          testPool.query(
            "UPDATE clinical_revision SET reason='overwrite' WHERE consultation_id=$1",
            [c.id],
          ),
          /cannot be overwritten/,
        );
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/correct', v, {
              version: oldVersion,
              content: c.content,
              reason: 'Conflicto de prueba',
            })
          ).statusCode,
          409,
        );
      },
    );
    await ctx.test(
      'publicación por sección sin notas ni otros documentos; dueño y responsable',
      async () => {
        await testPool.query(
          "UPDATE owner_pet SET allergies='DECLARACIÓN POSTERIOR PRIVADA' WHERE id=$1",
          [pet.id],
        );
        const ownPast = await send('/veterinarian/clinical/patients/' + pet.id, v);
        assert.equal(ownPast.statusCode, 200, ownPast.body);
        assert.ok(!ownPast.body.includes('DECLARACIÓN POSTERIOR PRIVADA'));
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/publish', vB, {
              version: c.version,
              section: 'history',
            })
          ).statusCode,
          404,
        );
        const key = randomUUID();
        for (let i = 0; i < 2; i++)
          assert.equal(
            (
              await send(
                '/veterinarian/clinical/consultations/' + c.id + '/publish',
                v,
                { version: c.version, section: 'history' },
                key,
              )
            ).statusCode,
            200,
          );
        const read = await send('/owner/clinical/pets/' + pet.id + '/history', a);
        assert.equal(read.statusCode, 200, read.body);
        assert.equal(read.json().items.length, 1);
        assert.equal(read.json().items[0].petName, pet.name);
        assert.ok(!read.body.includes('SECRETO'));
        assert.ok(!read.body.includes('Producto ficticio'));
        assert.equal(
          (await send('/owner/clinical/pets/' + pet.id + '/prescriptions', a)).json().items.length,
          0,
        );
        assert.equal(
          (await send('/owner/clinical/pets/' + pet.id + '/history', b)).statusCode,
          404,
        );
        assert.equal(
          (await send('/veterinarian/clinical/consultations/' + c.id, v)).statusCode,
          200,
        );
        assert.equal(
          (await send('/veterinarian/clinical/consultations/' + c.id, vB)).statusCode,
          404,
        );
        const second = randomUUID();
        await testPool.query(
          `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,now()+interval '2 day',now()+interval '2 day 1 hour','confirmed','Cita asignada ficticia','normal')`,
          [second, 'QA-CLIN-' + second, owner.id, pet.id, vetB.id],
        );
        assert.equal(
          (await send('/veterinarian/clinical/consultations/' + c.id, vB)).statusCode,
          200,
        );
        const assigned = await send('/veterinarian/clinical/patients/' + pet.id, vB);
        assert.equal(assigned.statusCode, 200, assigned.body);
        assert.equal(assigned.json().patient.allergies, 'DECLARACIÓN POSTERIOR PRIVADA');
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/correct', vB, {
              version: c.version,
              content: c.content,
              reason: 'Intento ajeno',
            })
          ).statusCode,
          404,
        );
        await testPool.query("UPDATE agenda_appointment SET status='cancelled' WHERE id=$1", [
          second,
        ]);
        assert.equal(
          (await send('/veterinarian/clinical/consultations/' + c.id, vB)).statusCode,
          404,
        );
      },
    );
    await ctx.test('farmacia idempotente sin venta ni movimientos', async () => {
      for (let i = 0; i < 2; i++) {
        const r = await send('/veterinarian/clinical/consultations/' + c.id + '/pharmacy', v, {
          version: c.version,
        });
        assert.equal(r.statusCode, 200, r.body);
      }
      assert.equal(
        (
          await testPool.query(
            'SELECT count(*)::int n FROM clinical_pharmacy_request WHERE consultation_id=$1',
            [c.id],
          )
        ).rows[0].n,
        1,
      );
      const dash = await send('/veterinarian/clinical/dashboard', v);
      assert.equal(dash.json().consultations, 1);
      assert.equal(dash.json().uniquePatients, 1);
      assert.equal(dash.json().averageRating, null);
    });
    await ctx.test(
      'resultado posterior privado, validación binaria, publicación y descarga por dueño',
      async () => {
        const requestId = c.examRequests[0]!.id;
        const body = {
          version: c.version,
          examRequestId: requestId,
          performedOn: '2026-01-01',
          observations: 'Resultado ficticio',
          filename: 'resultado.pdf',
          contentType: 'application/pdf',
          data: Buffer.from('%PDF-1.4\nDocumento QA sin contenido clínico\n%%EOF').toString(
            'base64',
          ),
        };
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/results', v, {
              ...body,
              data: 'AAAA',
            })
          ).statusCode,
          400,
        );
        const upload = await send(
          '/veterinarian/clinical/consultations/' + c.id + '/results',
          v,
          body,
        );
        assert.equal(upload.statusCode, 200, upload.body);
        const resultId = upload.json().results[0].id;
        assert.equal(
          (await send('/owner/clinical/results/' + resultId + '/file', a)).statusCode,
          404,
        );
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/publish', v, {
              version: c.version,
              section: 'exams',
            })
          ).statusCode,
          200,
        );
        assert.equal(
          (await send('/owner/clinical/results/' + resultId + '/file', b)).statusCode,
          404,
        );
        const file = await send('/owner/clinical/results/' + resultId + '/file', a);
        assert.equal(file.statusCode, 200);
        assert.match(String(file.headers['content-disposition']), /attachment/);
        assert.match(String(file.headers['content-security-policy']), /sandbox/);
        assert.equal(
          (await send('/owner/clinical/pets/' + pet.id + '/exams', a)).json().items[0].results
            .length,
          1,
        );
        assert.equal(
          (await send('/veterinarian/clinical/consultations/' + c.id, v)).json().completedAt,
          c.completedAt,
        );
      },
    );
    await ctx.test(
      'prevención publicada genera un solo recordatorio y salida de correo',
      async () => {
        assert.equal(
          (
            await send('/veterinarian/clinical/consultations/' + c.id + '/publish', v, {
              version: c.version,
              section: 'vaccines',
            })
          ).statusCode,
          200,
        );
        const cases = new ClinicalUseCases(new ClinicalRepository(runtime.pool));
        const correction = await send(
          '/veterinarian/clinical/consultations/' + c.id + '/correct',
          v,
          {
            version: c.version,
            content: c.content,
            reason: 'Aclaración privada sin cambiar calendario publicado',
          },
        );
        assert.equal(correction.statusCode, 200, correction.body);
        c = consultationSchema.parse(correction.json());
        await cases.maintain();
        await cases.maintain();
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int n FROM clinical_reminder WHERE consultation_id=$1',
              [c.id],
            )
          ).rows[0].n,
          1,
        );
        const events = await testPool.query(
          "SELECT count(*)::int n FROM agenda_mail_outbox o JOIN agenda_event e ON e.id=o.event_id WHERE e.appointment_id=$1 AND e.action='prevention_reminder'",
          [appointment],
        );
        assert.equal(events.rows[0].n, 1);
      },
    );
    await ctx.test(
      'ausencia después del bloque, sin consulta nueva ni reserva remanente',
      async () => {
        const id = randomUUID();
        await testPool.query(
          `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,now()-interval '3 hour',now()-interval '2 hour','confirmed','Ausencia ficticia de QA','normal')`,
          [id, 'QA-ABS-' + id, owner.id, pet.id, vet.id],
        );
        const key = randomUUID();
        const r = await send(
          '/veterinarian/clinical/appointments/' + id + '/no-show',
          v,
          { appointmentVersion: 1, reason: 'No se presentó a la cita' },
          key,
        );
        assert.equal(r.statusCode, 200, r.body);
        assert.equal(
          (
            await send(
              '/veterinarian/clinical/appointments/' + id + '/no-show',
              v,
              { appointmentVersion: 1, reason: 'No se presentó a la cita' },
              key,
            )
          ).statusCode,
          200,
        );
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int n FROM clinical_consultation WHERE appointment_id=$1',
              [id],
            )
          ).rows[0].n,
          0,
        );
        assert.equal(
          (await testPool.query('SELECT status FROM agenda_appointment WHERE id=$1', [id])).rows[0]
            .status,
          'no_show',
        );
      },
    );
  } finally {
    await app.close();
    await cleanupAuthFixtures();
    await testPool.end();
  }
});
