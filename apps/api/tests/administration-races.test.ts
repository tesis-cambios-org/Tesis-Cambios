import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';
import { consultationSchema } from '@el-flaco/contracts';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  cleanupAuthFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { readConfig } from '../src/infrastructure/config.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { AdminRepository, AdminError } from '../src/modules/administration/repository.js';
import { AdminAccounts } from '../src/modules/administration/accounts.js';
import { AgendaRepository } from '../src/modules/appointments/repository.js';
import { ClinicalUseCases } from '../src/modules/clinical/use-cases.js';
import { ClinicalRepository } from '../src/modules/clinical/repository.js';
process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();

test(
  'administración concurrente con reservas y publicaciones: sin interbloqueos',
  { timeout: 90000 },
  async (ctx) => {
    const pool = new Pool({
      connectionString: config.DATABASE_URL,
      max: 3,
      statement_timeout: 15000,
    });
    const admin = await fixtureAccount('administrator');
    async function waiting(pid: number) {
      for (let i = 0; i < 100; i++) {
        const state = (
          await pool.query<{ wait_event: string | null }>(
            'SELECT wait_event FROM pg_stat_activity WHERE pid=$1',
            [pid],
          )
        ).rows[0];
        if (state?.wait_event === 'advisory') return;
        await delay(20);
      }
      throw new Error('La operación no llegó a la cola del bloqueo de agenda.');
    }
    // Queue the real use cases in a controlled order. The second operation has
    // already locked its target account when the first acquires the agenda lock.
    async function race<A, B>(first: (p: Pool) => Promise<A>, second: (p: Pool) => Promise<B>) {
      const firstPool = new Pool({
          connectionString: config.DATABASE_URL,
          max: 1,
          statement_timeout: 15000,
        }),
        secondPool = new Pool({
          connectionString: config.DATABASE_URL,
          max: 1,
          statement_timeout: 15000,
        });
      const firstPid = (await firstPool.query<{ pid: number }>('SELECT pg_backend_pid() pid'))
          .rows[0]!.pid,
        secondPid = (await secondPool.query<{ pid: number }>('SELECT pg_backend_pid() pid'))
          .rows[0]!.pid;
      const holder = await pool.connect();
      let a: Promise<PromiseSettledResult<A>> | undefined,
        b: Promise<PromiseSettledResult<B>> | undefined;
      const observe = <T>(promise: Promise<T>): Promise<PromiseSettledResult<T>> =>
        promise.then(
          (value) => ({ status: 'fulfilled', value }),
          (reason) => ({ status: 'rejected', reason }),
        );
      try {
        await holder.query('BEGIN');
        await holder.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
        a = observe(first(firstPool));
        await waiting(firstPid);
        b = observe(second(secondPool));
        await waiting(secondPid);
        await holder.query('COMMIT');
        return await Promise.all([a, b]);
      } finally {
        await holder.query('ROLLBACK');
        holder.release();
        await Promise.all([a, b]);
        await firstPool.end();
        await secondPool.end();
      }
    }
    try {
      await ctx.test(
        'la reserva gana y el cambio incompatible se rechaza con conflicto, sin deadlock',
        async () => {
          const owner = await fixtureAccount(),
            vet = await fixtureVeterinarian(),
            pet = await fixturePet(owner.id);
          const accounts = new AdminAccounts(new AdminRepository(pool)),
            schedule = await accounts.getSchedule(admin.id, vet.id);
          const { veterinarianId, veterinarianName, veterinarianEmail, ...fields } = schedule;
          void veterinarianId;
          void veterinarianName;
          void veterinarianEmail;
          const date = (
            await pool.query(
              'SELECT (current_date+((8-extract(isodow FROM current_date)::int)%7)+7)::text AS local_day',
            )
          ).rows[0].local_day as string;
          const [booking, change] = await race(
            (p) =>
              new AgendaRepository(p, config).create(
                owner.id,
                {
                  petId: pet.id,
                  veterinarianId: vet.id,
                  serviceId: '10000000-0000-4000-8000-000000000001',
                  date,
                  hour: 8,
                  reason: 'Reserva concurrente ficticia',
                  observations: '',
                  urgency: 'normal',
                },
                randomUUID(),
              ),
            (p) =>
              new AdminAccounts(new AdminRepository(p)).saveSchedule(
                admin.id,
                randomUUID(),
                vet.id,
                { ...fields, enabled: false, reason: 'Cambio concurrente incompatible' },
              ),
          );
          assert.equal(
            booking.status,
            'fulfilled',
            booking.status === 'rejected' ? String(booking.reason) : '',
          );
          assert.equal(change.status, 'rejected');
          if (change.status === 'rejected') {
            assert.ok(change.reason instanceof AdminError, String(change.reason));
            assert.equal(change.reason.status, 409);
          }
          if (booking.status === 'fulfilled') {
            assert.equal(
              (
                await pool.query('SELECT enabled FROM agenda_veterinarian WHERE user_id=$1', [
                  vet.id,
                ])
              ).rows[0].enabled,
              true,
            );
            assert.equal(
              (
                await pool.query(
                  'SELECT count(*)::int n FROM agenda_reservation WHERE appointment_id=$1',
                  [booking.value.id],
                )
              ).rows[0].n,
              1,
            );
            await new AgendaRepository(pool, config).act(
              { id: owner.id, role: 'owner' },
              booking.value.id,
              {
                action: 'cancel',
                version: booking.value.version,
                reason: 'Cierre de prueba concurrente',
              },
              randomUUID(),
            );
          }
        },
      );
      await ctx.test(
        'publicar y desactivar al propietario se completan conservando documento y aviso',
        async () => {
          const owner = await fixtureAccount(),
            vet = await fixtureVeterinarian(),
            pet = await fixturePet(owner.id),
            appointment = randomUUID();
          await pool.query(
            `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,now()-interval '3 hour',now()-interval '2 hour','confirmed','Consulta ficticia para carrera de publicación','normal')`,
            [appointment, 'QA-RACE-' + appointment, owner.id, pet.id, vet.id],
          );
          const clinical = new ClinicalUseCases(new ClinicalRepository(pool));
          const draft = consultationSchema.parse(
            await clinical.start(vet.id, appointment, 1, randomUUID()),
          );
          const final = await clinical.save(
            vet.id,
            draft.id,
            {
              version: draft.version,
              content: {
                ...draft.content,
                diagnoses: [
                  {
                    catalogId: '20000000-0000-4000-8000-000000000001',
                    certainty: 'definitive',
                    detail: 'Diagnóstico ficticio de QA',
                  },
                ],
              },
            },
            randomUUID(),
            true,
          );
          const account = (
            await new AdminAccounts(new AdminRepository(pool)).list(admin.id, 'owners', {
              q: owner.email,
              page: 1,
              status: 'all',
            })
          ).items[0]!;
          const { id, email, verified, ...fields } = account;
          void id;
          void email;
          void verified;
          const [publication, deactivation] = await race(
            (p) =>
              new ClinicalUseCases(new ClinicalRepository(p)).publish(
                vet.id,
                final.id,
                { version: final.version, section: 'history' },
                randomUUID(),
              ),
            (p) =>
              new AdminAccounts(new AdminRepository(p)).save(admin.id, randomUUID(), owner.id, {
                ...fields,
                active: false,
                reason: 'Desactivación concurrente sin atenciones vigentes',
              }),
          );
          assert.equal(
            publication.status,
            'fulfilled',
            publication.status === 'rejected' ? String(publication.reason) : '',
          );
          assert.equal(
            deactivation.status,
            'fulfilled',
            deactivation.status === 'rejected' ? String(deactivation.reason) : '',
          );
          assert.equal(
            (
              await pool.query(
                'SELECT count(*)::int n FROM clinical_publication WHERE consultation_id=$1',
                [final.id],
              )
            ).rows[0].n,
            1,
          );
          assert.equal(
            (
              await pool.query(
                'SELECT count(*)::int n FROM owner_notification WHERE owner_id=$1 AND href=$2',
                [owner.id, `/propietario/mascotas/${pet.id}/registros/history`],
              )
            ).rows[0].n,
            1,
          );
          assert.equal(
            (await pool.query('SELECT active FROM auth_user WHERE id=$1', [owner.id])).rows[0]
              .active,
            false,
          );
        },
      );
    } finally {
      await pool.end();
      await cleanupAuthFixtures();
      await testPool.end();
    }
  },
);
