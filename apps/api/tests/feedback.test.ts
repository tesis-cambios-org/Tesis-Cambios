import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  clearRateFixtures,
  cleanupAuthFixtures,
} from '../../../tests/helpers/auth-fixtures.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { createApp } from '../src/app.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { readConfig } from '../src/infrastructure/config.js';
import { FeedbackUseCases } from '../src/modules/feedback/use-cases.js';
import { ClinicalUseCases } from '../src/modules/clinical/use-cases.js';
import { ClinicalRepository } from '../src/modules/clinical/repository.js';
import { ClinicalQueries } from '../src/modules/clinical/queries.js';
import { AdminRepository } from '../src/modules/administration/repository.js';
import { AdminCatalog } from '../src/modules/administration/catalog.js';
import { ReportingQueries } from '../src/modules/reporting/queries.js';
import { consultationSchema, reportQuerySchema } from '@el-flaco/contracts';
process.env.NODE_ENV = 'test';
loadEnvironment();
test(
  'opiniones, quejas y reportes clínicos: privacidad, auditoría y coherencia',
  { timeout: 240000 },
  async (ctx) => {
    const runtime = createAuthRuntime(readConfig())!,
      app = createApp({ auth: runtime, mode: 'test' });
    const admin = await fixtureAccount('administrator'),
      owner = await fixtureAccount(),
      foreign = await fixtureAccount(),
      vet = await fixtureVeterinarian(),
      cash = await fixtureAccount('cashier');
    const pet = await fixturePet(owner.id, 'MASCOTA-PRIVADA-' + randomUUID());
    const use = new FeedbackUseCases(runtime.pool),
      clinical = new ClinicalUseCases(new ClinicalRepository(runtime.pool)),
      repo = new AdminRepository(runtime.pool),
      catalog = new AdminCatalog(repo),
      reports = new ReportingQueries(repo);
    const today: string = (
      await runtime.pool.query(
        "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text d",
      )
    ).rows[0].d;
    const a = { id: owner.id, role: 'owner' as const },
      b = { id: foreign.id, role: 'owner' as const };
    try {
      const diagnosis = await catalog.save(admin.id, randomUUID(), undefined, {
        version: 0,
        reason: 'Diagnóstico ficticio QA',
        value: {
          kind: 'diagnoses',
          name: 'Enfermedad de prueba ' + randomUUID(),
          code: 'qa-' + randomUUID(),
          active: true,
          demonstration: true,
        },
      });
      const serviceId = '10000000-0000-4000-8000-000000000001';
      async function appointment(complete = true) {
        const id = randomUUID(),
          code = 'QA-OP-' + id;
        await runtime.pool.query(
          `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,$5,$6,now()-interval '3 hours',now()-interval '2 hours','confirmed','MOTIVO-PRIVADO-QA','normal')`,
          [id, code, owner.id, pet.id, serviceId, vet.id],
        );
        if (!complete) return { id, code, consultation: null };
        const started = consultationSchema.parse(await clinical.start(vet.id, id, 1, randomUUID()));
        const consultation = consultationSchema.parse(
          await clinical.save(
            vet.id,
            started.id,
            {
              version: started.version,
              content: {
                ...started.content,
                internalNotes: 'NOTAS-PRIVADAS-QA',
                diagnoses: [
                  {
                    catalogId: diagnosis.id,
                    certainty: 'definitive',
                    detail: 'DETALLE-PRIVADO-QA',
                  },
                ],
                prescription: [
                  {
                    medication: 'Medicamento recetado QA',
                    dose: 'DOSIS-PRIVADA-QA',
                    route: 'Tópica',
                    frequency: 'FRECUENCIA-PRIVADA-QA',
                    duration: 'DURACION-PRIVADA-QA',
                    quantity: 2,
                    unit: 'ml clínicos',
                    instructions: 'INSTRUCCIONES-PRIVADAS-QA',
                  },
                ],
                prevention: [
                  {
                    kind: 'vaccine',
                    name: 'Vacuna de prueba QA',
                    lot: 'LOTE-PRIVADO-QA',
                    appliedOn: today,
                    nextDoseOn: null,
                    observations: 'OBSERVACION-PRIVADA-QA',
                  },
                ],
                examRequests: [{ type: 'Examen de prueba QA', observations: 'EXAMEN-PRIVADO-QA' }],
              },
            },
            randomUUID(),
            true,
          ),
        );
        return { id, code, consultation };
      }
      const one = await appointment(),
        two = await appointment(),
        unfinished = await appointment(false);
      let reviewId = '';
      await ctx.test(
        'solo el dueño de una consulta completada puede valorar, con unicidad concurrente',
        async () => {
          const input = {
            kind: 'review' as const,
            appointmentCode: one.code,
            score: 4,
            body: 'Comentario QA para moderación',
          };
          await assert.rejects(use.create(foreign.id, randomUUID(), input), /no está disponible/u);
          await assert.rejects(
            use.create(owner.id, randomUUID(), { ...input, appointmentCode: unfinished.code }),
            /no está disponible/u,
          );
          const key = randomUUID(),
            [first, replay] = await Promise.all([
              use.create(owner.id, key, input),
              use.create(owner.id, key, input),
            ]);
          assert.equal(first.id, replay.id);
          reviewId = first.id;
          const result = await Promise.allSettled([
            use.create(owner.id, randomUUID(), input),
            use.create(owner.id, randomUUID(), input),
          ]);
          assert.ok(result.every((r) => r.status === 'rejected'));
          await assert.rejects(use.create(owner.id, key, { ...input, score: 1 }), /otro envío/u);
          assert.equal(
            (await use.published(1)).items.some((r) => r.comment === input.body),
            false,
          );
        },
      );
      await ctx.test(
        'aprobación explícita, promedios aprobados y ocultación conservan historia',
        async () => {
          const before = await use.published(1),
            total = before.total;
          const first = await use.act(admin.id, randomUUID(), reviewId, {
            version: 1,
            status: 'approved',
            message: 'Comentario revisado sin datos sensibles',
          });
          const second = await use.create(owner.id, randomUUID(), {
            kind: 'review',
            appointmentCode: two.code,
            score: 2,
            body: 'Segunda opinión QA',
          });
          await use.act(admin.id, randomUUID(), second.id, {
            version: second.version,
            status: 'approved',
            message: 'Aprobación QA',
          });
          assert.equal((await use.published(1)).total, total + 2);
          const dash = await new ClinicalQueries(new ClinicalRepository(runtime.pool)).dashboard(
            vet.id,
          );
          assert.equal(dash.averageRating, 3);
          assert.equal(dash.ratingsCount, 2);
          const published = (await use.published(1)).items.find(
            (r) => r.comment === 'Comentario QA para moderación',
          )!;
          assert.deepEqual(Object.keys(published).sort(), [
            'comment',
            'firstName',
            'score',
            'veterinarianName',
          ]);
          assert.equal(published.firstName, 'Ana');
          assert.equal(JSON.stringify(published).includes(owner.email), false);
          await use.act(admin.id, randomUUID(), first.id, {
            version: first.version,
            status: 'hidden',
            message: 'Retirada solicitada para prueba de moderación',
          });
          assert.equal(
            (await use.published(1)).items.some((r) => r.comment === published.comment),
            false,
          );
          assert.equal(
            (await new ClinicalQueries(new ClinicalRepository(runtime.pool)).dashboard(vet.id))
              .averageRating,
            2,
          );
          const history = await use.events(a, first.id, 1);
          assert.equal(history.total, 3);
          await assert.rejects(use.detail(b, first.id), /no está disponible/u);
          await assert.rejects(
            use.act(admin.id, randomUUID(), first.id, {
              version: 1,
              status: 'approved',
              message: 'Versión obsoleta',
            }),
            /registro cambió/u,
          );
        },
      );
      await ctx.test(
        'quejas privadas, respuestas idempotentes, resolución y reapertura auditadas',
        async () => {
          const complaint = await use.create(owner.id, randomUUID(), {
            kind: 'complaint',
            appointmentCode: one.code,
            title: 'Queja privada QA',
            body: 'Contenido privado de queja ficticia para seguimiento',
          });
          await assert.rejects(use.detail(b, complaint.id), /no está disponible/u);
          await assert.rejects(
            use.act(admin.id, randomUUID(), complaint.id, {
              version: 1,
              status: 'resolved',
              message: 'Salto inválido',
            }),
            /transición/u,
          );
          const key = randomUUID(),
            action = {
              version: 1,
              status: 'in_review' as const,
              message: 'Respuesta visible al propietario',
            };
          const [first, replay] = await Promise.all([
            use.act(admin.id, key, complaint.id, action),
            use.act(admin.id, key, complaint.id, action),
          ]);
          assert.equal(first.version, replay.version);
          assert.equal(first.version, 2);
          await use.act(admin.id, randomUUID(), complaint.id, {
            version: 2,
            status: 'resolved',
            message: 'Resolución conservada',
          });
          await use.act(admin.id, randomUUID(), complaint.id, {
            version: 3,
            status: 'in_review',
            message: 'Reapertura por nueva información',
          });
          const history = await use.events(a, complaint.id, 1);
          assert.equal(history.total, 4);
          assert.ok(history.items.some((r) => r.message === 'Resolución conservada'));
          assert.equal(
            (await use.published(1)).items.some((r) => r.comment.includes('queja ficticia')),
            false,
          );
          assert.ok(
            (
              await runtime.pool.query(
                'SELECT id FROM owner_notification WHERE owner_id=$1 AND href=$2',
                [owner.id, '/propietario/opiniones/' + complaint.id],
              )
            ).rowCount,
          );
        },
      );
      await ctx.test(
        'enfermedades, vacunas, recetas y exámenes agregados no duplican revisiones ni filtran notas',
        async () => {
          assert.ok(one.consultation);
          await clinical.save(
            vet.id,
            one.consultation.id,
            {
              version: one.consultation.version,
              reason: 'Corrección clínica ficticia de cantidad',
              content: {
                ...one.consultation.content,
                prescription: one.consultation.content.prescription.map((r) => ({
                  ...r,
                  quantity: 3,
                })),
              },
            },
            randomUUID(),
          );
          const q = reportQuerySchema.parse({
            kind: 'clinical',
            from: today,
            to: today,
            veterinarianId: vet.id,
          });
          const report = await reports.report(admin.id, q);
          assert.equal(report.sections[0]!.rows[0]![4], '2');
          assert.equal(report.sections[1]!.rows[0]![3], '2');
          assert.equal(report.sections[2]!.rows[0]![4], '5');
          assert.equal(report.sections[3]!.rows[0]![2], '2');
          for (const forbidden of [
            pet.name,
            owner.email,
            'NOTAS-PRIVADAS-QA',
            'DETALLE-PRIVADO-QA',
            'INSTRUCCIONES-PRIVADAS-QA',
            'LOTE-PRIVADO-QA',
            one.code,
          ])
            assert.equal(JSON.stringify(report).includes(forbidden), false, forbidden);
          const staff = await reports.report(admin.id, { ...q, kind: 'staff' });
          assert.equal(staff.sections[0]!.rows[0]![1], '2');
          assert.equal(staff.sections[0]!.rows[0]![2], '1');
          assert.equal(staff.sections[1]!.rows[0]![2], '2.00');
          const empty = await reports.report(admin.id, { ...q, species: 'cat' });
          assert.ok(empty.sections.every((s) => s.rows.length === 0));
        },
      );
      await ctx.test(
        'DB impide sobrescribir opinión/historial y desincronizar estado/auditoría',
        async () => {
          await assert.rejects(
            runtime.pool.query('UPDATE feedback_case SET body=$2 WHERE id=$1', [
              reviewId,
              'Texto sobrescrito',
            ]),
            /history cannot/u,
          );
          await assert.rejects(
            runtime.pool.query('UPDATE feedback_event SET message=$2 WHERE case_id=$1', [
              reviewId,
              'Reescritura',
            ]),
            /immutable|cannot/u,
          );
          await assert.rejects(
            runtime.pool.query(
              "UPDATE feedback_case SET version=version+1,status='approved' WHERE id=$1",
              [reviewId],
            ),
            /history cannot/u,
          );
          await assert.rejects(
            runtime.pool.query(
              "INSERT INTO feedback_event(id,case_id,actor_id,version,status,message) VALUES($1,$2,$3,4,'approved','Evento sin actualizar caso')",
              [randomUUID(), reviewId, admin.id],
            ),
            /audit must match/u,
          );
          await use.create(foreign.id, randomUUID(), {
            kind: 'complaint',
            appointmentCode: null,
            title: 'Queja sin cita',
            body: 'Queja ficticia sin mascotas o atenciones previas',
          });
          const client = await runtime.pool.connect();
          try {
            await assert.rejects(repo.noHistory(client, foreign.id), /rol no puede cambiar/u);
          } finally {
            client.release();
          }
        },
      );
      await ctx.test(
        'HTTP: roles, origen y acceso por registro protegen quejas y moderación',
        async () => {
          await clearRateFixtures();
          assert.equal((await app.inject('/api/v1/owner/feedback?kind=review')).statusCode, 401);
          for (const account of [foreign, vet, cash, owner, admin]) {
            const login = await app.inject({
              method: 'POST',
              url: '/api/v1/auth/sign-in/email',
              headers: { origin: readConfig().PUBLIC_ORIGIN, 'x-el-flaco-request': '1' },
              payload: { email: account.email, password: account.password, rememberMe: false },
            });
            assert.equal(login.statusCode, 200, login.body);
            const cookies = login.headers['set-cookie'],
              cookie = (Array.isArray(cookies) ? cookies : [cookies ?? ''])
                .map((s) => s.split(';')[0])
                .join('; ');
            const detail = await app.inject({
              url: '/api/v1/owner/feedback/' + reviewId,
              headers: { cookie },
            });
            assert.equal(
              detail.statusCode,
              account === owner ? 200 : account === foreign ? 404 : 403,
            );
            const mutate = await app.inject({
              method: 'POST',
              url: '/api/v1/administrator/feedback/' + reviewId,
              headers: {
                cookie,
                origin: 'https://invalid.example',
                'x-el-flaco-request': '1',
                'idempotency-key': randomUUID(),
              },
              payload: { version: 3, status: 'approved', message: 'Intento ajeno' },
            });
            assert.equal(mutate.statusCode, 403);
          }
        },
      );
    } finally {
      await app.close();
      await cleanupAuthFixtures();
    }
  },
);
