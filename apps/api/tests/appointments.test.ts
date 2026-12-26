import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { InjectOptions, Response } from 'light-my-request';
import {
  fixtureAccount,
  fixtureVeterinarian,
  cleanupAuthFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { readConfig } from '../src/infrastructure/config.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { OwnerRepository } from '../src/modules/owner/repository.js';
import { AgendaRepository } from '../src/modules/appointments/repository.js';
import { createAgendaDelivery } from '../src/modules/appointments/delivery.js';
import {
  bookingSchema,
  bookingCatalogSchema,
  bookingAvailabilitySchema,
  type Booking,
  type BookingInput,
} from '@el-flaco/contracts';
process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();
if (!config.DATABASE_URL || !new URL(config.DATABASE_URL).pathname.endsWith('_test'))
  throw new Error('Only isolated _test database.');
const serviceId = '10000000-0000-4000-8000-000000000001';
function futureDate(week: number) {
  const date = new Date(Date.now() + 7 * 86400000 + week * 7 * 86400000);
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
function cookies(response: Response) {
  const raw = response.headers['set-cookie'];
  return (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .map((value) => value.split(';')[0])
    .join('; ');
}
test('agenda persistida: autorización, reservas, propuestas, vencimientos y avisos', async (context) => {
  const runtime = createAuthRuntime(config)!;
  const app = createApp({ mode: 'test', auth: runtime });
  const repo = new AgendaRepository(runtime.pool, config);
  const owners = new OwnerRepository(runtime.pool);
  let ip = 1;
  const send = (
    url: string,
    method: InjectOptions['method'] = 'GET',
    body?: unknown,
    cookie = '',
    key = randomUUID(),
    headers: Record<string, string> = {},
  ) =>
    app.inject({
      url: '/api/v1' + url,
      method,
      headers: {
        origin: config.PUBLIC_ORIGIN,
        'x-el-flaco-request': '1',
        cookie,
        'idempotency-key': key,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
      remoteAddress: `127.5.${Math.floor(ip / 240)}.${(ip++ % 240) + 1}`,
    });
  const a = await fixtureAccount(),
    b = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    vetB = await fixtureVeterinarian(),
    cash = await fixtureAccount('cashier');
  const login = async (account: typeof a) => {
    const response = await send('/auth/sign-in/email', 'POST', {
      email: account.email,
      password: account.password,
      rememberMe: false,
    });
    assert.equal(response.statusCode, 200);
    return cookies(response);
  };
  const ownerCookie = await login(a),
    otherCookie = await login(b),
    vetCookie = await login(vet),
    vetBCookie = await login(vetB),
    cashCookie = await login(cash);
  async function pet(owner = a.id) {
    return owners.create(
      owner,
      {
        name: 'Mascota ficticia de agenda',
        species: 'dog',
        speciesOther: '',
        breed: 'Mestiza',
        sex: 'female',
        birthDate: '2022-01-01',
        approximateAgeMonths: null,
        color: 'Canela',
        markings: '',
        allergies: '',
        sterilized: 'unknown',
        observations: '',
      },
      randomUUID(),
    );
  }
  function input(petId: string, week: number, hour = 8, veterinarianId = vet.id): BookingInput {
    return {
      petId,
      serviceId,
      veterinarianId,
      date: futureDate(week),
      hour,
      reason: 'Consulta de prueba de agenda',
      observations: 'Solo datos ficticios',
      urgency: 'normal',
    };
  }
  async function create(week: number, hour = 8) {
    const animal = await pet();
    const response = await send(
      '/owner/appointments',
      'POST',
      input(animal.id, week, hour),
      ownerCookie,
    );
    assert.equal(response.statusCode, 201, response.body);
    return bookingSchema.parse(response.json());
  }
  async function action(
    item: Booking,
    action: Record<string, unknown>,
    staff = false,
    cookie = staff ? vetCookie : ownerCookie,
    key = randomUUID(),
  ) {
    return send(
      `/${staff ? 'veterinarian' : 'owner'}/appointments/${item.id}/actions`,
      'POST',
      { version: item.version, ...action },
      cookie,
      key,
    );
  }
  try {
    await context.test(
      'catálogo privado, roles, dueño y validación estricta de solicitud',
      async () => {
        const catalog = await send('/owner/booking-catalog', 'GET', undefined, ownerCookie);
        assert.equal(catalog.statusCode, 200);
        const data = bookingCatalogSchema.parse(catalog.json());
        // Administration may add services after phase 7. Verify the original six
        // demonstrations without assuming the editable catalog has only six rows.
        const original = data.services.filter((item) =>
          /^10000000-0000-4000-8000-00000000000[1-6]$/u.test(item.id),
        );
        assert.equal(original.length, 6);
        assert.ok(original.every((item) => item.demonstration && item.durationMinutes === 60));
        assert.ok(data.veterinarians.some((item) => item.id === vet.id));
        assert.equal(data.policy.pendingHours, 24);
        assert.equal((await send('/owner/booking-catalog')).statusCode, 401);
        assert.equal(
          (await send('/owner/appointments', 'GET', undefined, cashCookie)).statusCode,
          403,
        );
        assert.equal(
          (await send('/owner/appointments', 'GET', undefined, vetCookie)).statusCode,
          403,
        );
        const foreign = await pet(b.id);
        assert.equal(
          (await send('/owner/appointments', 'POST', input(foreign.id, 0), ownerCookie)).statusCode,
          404,
        );
        assert.equal(
          (
            await send(
              '/owner/appointments',
              'POST',
              { ...input(foreign.id, 0), ownerId: b.id },
              ownerCookie,
            )
          ).statusCode,
          400,
        );
        assert.equal(
          (
            await send(
              '/owner/appointments',
              'POST',
              input(foreign.id, 0),
              ownerCookie,
              randomUUID(),
              { origin: 'https://untrusted.invalid' },
            )
          ).statusCode,
          403,
        );
      },
    );
    await context.test(
      'misma clave concurrente crea una sola cita, reserva, auditoría y correo',
      async () => {
        const animal = await pet();
        const body = input(animal.id, 0);
        const key = randomUUID();
        const responses = await Promise.all([
          send('/owner/appointments', 'POST', body, ownerCookie, key),
          send('/owner/appointments', 'POST', body, ownerCookie, key),
        ]);
        assert.deepEqual(
          responses.map((r) => r.statusCode),
          [201, 201],
        );
        const booking = bookingSchema.parse(responses[0]!.json());
        assert.equal(booking.id, responses[1]!.json().id);
        assert.equal(booking.status, 'pending');
        assert.equal(booking.history.length, 1);
        assert.ok(booking.pendingUntil);
        const count = await testPool.query(
          'SELECT count(*)::int AS n FROM agenda_reservation WHERE appointment_id=$1',
          [booking.id],
        );
        assert.equal(count.rows[0].n, 1);
        const mail = await testPool.query(
          'SELECT count(*)::int AS n FROM agenda_mail_outbox m JOIN agenda_event e ON e.id=m.event_id WHERE e.appointment_id=$1',
          [booking.id],
        );
        assert.equal(mail.rows[0].n, 1);
        assert.equal(
          (
            await send(
              '/owner/appointments',
              'POST',
              { ...body, reason: 'Otro motivo de consulta' },
              ownerCookie,
              key,
            )
          ).statusCode,
          409,
        );
        assert.equal(
          (await send('/owner/appointments/' + booking.id, 'GET', undefined, otherCookie))
            .statusCode,
          404,
        );
        assert.equal(
          (await send('/veterinarian/appointments/' + booking.id, 'GET', undefined, vetBCookie))
            .statusCode,
          404,
        );
        assert.equal((await action(booking, { action: 'confirm' })).statusCode, 403);
      },
    );
    await context.test(
      'carreras de médico y mascota: un ganador; restricciones DB independientes',
      async () => {
        const animals = await Promise.all([pet(), pet()]);
        const sameVet = await Promise.all(
          animals.map((animal) =>
            send('/owner/appointments', 'POST', input(animal.id, 1), ownerCookie),
          ),
        );
        assert.deepEqual(sameVet.map((r) => r.statusCode).sort(), [201, 409]);
        const animal = await pet();
        const samePet = await Promise.all(
          [vet.id, vetB.id].map((vetId) =>
            send('/owner/appointments', 'POST', input(animal.id, 1, 9, vetId), ownerCookie),
          ),
        );
        assert.deepEqual(samePet.map((r) => r.statusCode).sort(), [201, 409]);
        const winner = bookingSchema.parse(sameVet.find((r) => r.statusCode === 201)!.json());
        await assert.rejects(
          testPool.query(
            `INSERT INTO agenda_reservation(appointment_id,kind,veterinarian_id,pet_id,starts_at,ends_at) SELECT appointment_id,'proposal',veterinarian_id,pet_id,starts_at,ends_at FROM agenda_reservation WHERE appointment_id=$1`,
            [winner.id],
          ),
          { code: '23505' },
        );
        await assert.rejects(
          testPool.query(
            `INSERT INTO agenda_reservation(appointment_id,kind,veterinarian_id,pet_id,starts_at,ends_at) SELECT appointment_id,'proposal',veterinarian_id,pet_id,starts_at+interval '30 minutes',ends_at+interval '30 minutes' FROM agenda_reservation WHERE appointment_id=$1`,
            [winner.id],
          ),
          { code: '23514' },
        );
      },
    );
    await context.test(
      'disponibilidad excluye fin de semana, almuerzo, ausencias, pasado y horizonte',
      async () => {
        const animal = await pet();
        const body = input(animal.id, 2);
        const query = (date: string) =>
          '/owner/availability?' +
          new URLSearchParams({ petId: animal.id, serviceId, veterinarianId: vet.id, date });
        await testPool.query(
          'INSERT INTO agenda_absence(id,veterinarian_id,starts_at,ends_at,reason) VALUES($1,$2,$3,$4,$5)',
          [
            randomUUID(),
            vet.id,
            body.date + 'T14:00:00Z',
            body.date + 'T15:00:00Z',
            'Ausencia ficticia',
          ],
        );
        const response = await send(query(body.date), 'GET', undefined, ownerCookie);
        assert.equal(response.statusCode, 200, response.body);
        const slots = bookingAvailabilitySchema.parse(response.json()).slots;
        assert.deepEqual(
          slots.map((s) => s.hour),
          [9, 10, 11, 13, 14, 15, 16],
        );
        const sunday = new Date(body.date + 'T12:00:00Z');
        sunday.setUTCDate(sunday.getUTCDate() - 1);
        assert.deepEqual(
          (
            await send(query(sunday.toISOString().slice(0, 10)), 'GET', undefined, ownerCookie)
          ).json().slots,
          [],
        );
        assert.deepEqual(
          (await send(query('2020-01-01'), 'GET', undefined, ownerCookie)).json().slots,
          [],
        );
        assert.deepEqual(
          (await send(query('0000-01-01'), 'GET', undefined, ownerCookie)).json().slots,
          [],
        );
        assert.equal(
          (await send('/owner/appointments', 'POST', { ...body, date: '0000-01-01' }, ownerCookie))
            .statusCode,
          409,
        );
        assert.deepEqual(
          (await send(query('2099-01-05'), 'GET', undefined, ownerCookie)).json().slots,
          [],
        );
        assert.equal(
          (await send('/owner/appointments', 'POST', { ...body, hour: 12 }, ownerCookie))
            .statusCode,
          409,
        );
        assert.equal(
          (await send('/owner/appointments', 'POST', { ...body, hour: 8 }, ownerCookie)).statusCode,
          409,
        );
      },
    );
    await context.test(
      'confirmar, cambiar y cancelar conserva código, exige reconfirmación e idempotencia',
      async () => {
        let item = await create(3);
        const code = item.code;
        const confirmed = await action(item, { action: 'confirm' }, true);
        assert.equal(confirmed.statusCode, 200, confirmed.body);
        item = confirmed.json();
        assert.equal(item.status, 'confirmed');
        const changed = await action(item, { action: 'reschedule', date: futureDate(3), hour: 9 });
        assert.equal(changed.statusCode, 200, changed.body);
        item = changed.json();
        assert.equal(item.status, 'pending');
        assert.equal(item.code, code);
        const stale = await action(
          { ...item, version: item.version - 1 },
          { action: 'cancel', reason: 'Cancelación ficticia' },
        );
        assert.equal(stale.statusCode, 409);
        const key = randomUUID();
        const cancel = { action: 'cancel', reason: 'Cancelación ficticia' };
        const results = await Promise.all([
          action(item, cancel, false, ownerCookie, key),
          action(item, cancel, false, ownerCookie, key),
        ]);
        assert.deepEqual(
          results.map((r) => r.statusCode),
          [200, 200],
        );
        assert.equal(results[0]!.json().status, 'cancelled');
        assert.equal(results[0]!.json().history.length, 4);
        const reserved = await testPool.query(
          'SELECT count(*)::int AS n FROM agenda_reservation WHERE appointment_id=$1',
          [item.id],
        );
        assert.equal(reserved.rows[0].n, 0);
        assert.equal(
          (await action(results[0]!.json(), { action: 'confirm' }, true)).statusCode,
          409,
        );
        const snapshot = await testPool.query(
          "SELECT snapshot FROM agenda_event WHERE appointment_id=$1 AND action='reschedule'",
          [item.id],
        );
        assert.equal(snapshot.rows[0].snapshot.status, 'pending');
        assert.ok(snapshot.rows[0].snapshot.startsAt);
      },
    );
    await context.test(
      'propuesta conserva ambos bloques y exige aceptación; rechazo restaura original',
      async () => {
        let item = await create(4);
        item = (await action(item, { action: 'confirm' }, true)).json();
        const original = item.startsAt;
        const proposal = await action(
          item,
          {
            action: 'propose',
            date: futureDate(4),
            hour: 9,
            reason: 'Cambio de horario de prueba',
          },
          true,
        );
        assert.equal(proposal.statusCode, 200, proposal.body);
        item = proposal.json();
        assert.equal(item.status, 'rescheduling_pending');
        assert.equal(item.startsAt, original);
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int AS n FROM agenda_reservation WHERE appointment_id=$1',
              [item.id],
            )
          ).rows[0].n,
          2,
        );
        assert.equal((await action(item, { action: 'accept_proposal' }, true)).statusCode, 403);
        const declined = await action(item, { action: 'decline_proposal' });
        assert.equal(declined.statusCode, 200, declined.body);
        item = declined.json();
        assert.equal(item.status, 'confirmed');
        assert.equal(item.startsAt, original);
        item = (
          await action(
            item,
            {
              action: 'propose',
              date: futureDate(4),
              hour: 10,
              reason: 'Nueva alternativa de prueba',
            },
            true,
          )
        ).json();
        const accepted = await action(item, { action: 'accept_proposal' });
        assert.equal(accepted.statusCode, 200, accepted.body);
        const final = bookingSchema.parse(accepted.json());
        assert.equal(final.status, 'confirmed');
        assert.equal(final.proposal, null);
        assert.notEqual(final.startsAt, original);
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int AS n FROM agenda_reservation WHERE appointment_id=$1',
              [item.id],
            )
          ).rows[0].n,
          1,
        );
      },
    );
    await context.test(
      'caducidad libera pendientes, restaura propuestas y admite recuperar un bloque vencido',
      async () => {
        const item = await create(5);
        await testPool.query(
          "UPDATE agenda_appointment SET pending_until=now()-interval '1 second' WHERE id=$1",
          [item.id],
        );
        const freshAnimal = await pet();
        const reclaimed = await send(
          '/owner/appointments',
          'POST',
          input(freshAnimal.id, 5),
          ownerCookie,
        );
        assert.equal(reclaimed.statusCode, 201, reclaimed.body);
        const expired = bookingSchema.parse(
          (await send('/owner/appointments/' + item.id, 'GET', undefined, ownerCookie)).json(),
        );
        assert.equal(expired.status, 'cancelled');
        assert.equal(expired.resolutionReason, 'Reserva temporal vencida');
        let proposed = bookingSchema.parse(reclaimed.json());
        proposed = (await action(proposed, { action: 'confirm' }, true)).json();
        const original = proposed.startsAt;
        proposed = (
          await action(
            proposed,
            {
              action: 'propose',
              date: futureDate(5),
              hour: 9,
              reason: 'Propuesta ficticia para vencer',
            },
            true,
          )
        ).json();
        await testPool.query(
          "UPDATE agenda_appointment SET proposal_until=now()-interval '1 second' WHERE id=$1",
          [proposed.id],
        );
        await repo.maintain();
        const restored = (
          await send('/owner/appointments/' + proposed.id, 'GET', undefined, ownerCookie)
        ).json();
        assert.equal(restored.status, 'confirmed');
        assert.equal(restored.startsAt, original);
        assert.equal(restored.proposal, null);
        assert.equal((await action(proposed, { action: 'accept_proposal' })).statusCode, 409);
      },
    );
    await context.test(
      'desactivar conserva la cita y permite confirmarla, pero bloquea nuevos horarios',
      async () => {
        let item = await create(6);
        const animal = await owners.getPet(a.id, item.petId);
        await owners.status(a.id, animal.id, { active: false, version: animal.version });
        const existing = await send(
          '/owner/appointments/' + item.id,
          'GET',
          undefined,
          ownerCookie,
        );
        assert.equal(existing.statusCode, 200);
        assert.equal(existing.json().status, 'pending');
        assert.equal(existing.json().petActive, false);
        const confirm = await action(item, { action: 'confirm' }, true);
        assert.equal(confirm.statusCode, 200, confirm.body);
        item = confirm.json();
        assert.equal(
          (await action(item, { action: 'reschedule', date: futureDate(6), hour: 9 })).statusCode,
          409,
        );
        assert.equal(
          (await send('/owner/appointments', 'POST', input(animal.id, 6, 10), ownerCookie))
            .statusCode,
          409,
        );
        assert.equal(
          (
            await action(item, {
              action: 'cancel',
              reason: 'Cancelación de prueba con mascota inactiva',
            })
          ).statusCode,
          200,
        );
      },
    );
    await context.test(
      'plazo de menos de 24 horas aplicado por servidor y rechazo con motivo',
      async () => {
        const item = await create(7);
        // Isolated fixture advances the appointment without changing the server clock.
        await testPool.query(
          "UPDATE agenda_appointment SET starts_at=now()+interval '23 hours',ends_at=now()+interval '24 hours',pending_until=now()+interval '2 hours' WHERE id=$1",
          [item.id],
        );
        const close = (
          await send('/owner/appointments/' + item.id, 'GET', undefined, ownerCookie)
        ).json();
        assert.equal(close.canChange, false);
        const cancel = await action(close, { action: 'cancel', reason: 'Intento fuera del plazo' });
        assert.equal(cancel.statusCode, 409);
        assert.equal(cancel.json().error.code, 'CHANGE_DEADLINE');
        const rejected = await action(
          close,
          { action: 'reject', reason: 'Solicitud rechazada como prueba' },
          true,
        );
        assert.equal(rejected.statusCode, 200, rejected.body);
        assert.equal(rejected.json().status, 'rejected');
        assert.equal(rejected.json().resolutionReason, 'Solicitud rechazada como prueba');
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int AS n FROM agenda_reservation WHERE appointment_id=$1',
              [item.id],
            )
          ).rows[0].n,
          0,
        );
      },
    );
    await context.test(
      'aceptar propuesta revalida ausencias sin perder la cita original',
      async () => {
        let item = await create(8);
        item = (await action(item, { action: 'confirm' }, true)).json();
        item = (
          await action(
            item,
            {
              action: 'propose',
              date: futureDate(8),
              hour: 9,
              reason: 'Cambio de prueba con ausencia posterior',
            },
            true,
          )
        ).json();
        await testPool.query(
          'INSERT INTO agenda_absence(id,veterinarian_id,starts_at,ends_at,reason) VALUES($1,$2,$3,$4,$5)',
          [
            randomUUID(),
            vet.id,
            item.proposal!.startsAt,
            item.proposal!.endsAt,
            'Ausencia posterior ficticia',
          ],
        );
        const result = await action(item, { action: 'accept_proposal' });
        assert.equal(result.statusCode, 409, result.body);
        const still = (
          await send('/owner/appointments/' + item.id, 'GET', undefined, ownerCookie)
        ).json();
        assert.equal(still.status, 'rescheduling_pending');
        assert.equal(still.startsAt, item.startsAt);
      },
    );
    await context.test(
      'propuesta pendiente conserva su plazo; vencimiento y cambio fallido no pierden reservas',
      async () => {
        let item = await create(10);
        const deadline = item.pendingUntil;
        item = (
          await action(
            item,
            {
              action: 'propose',
              date: futureDate(10),
              hour: 9,
              reason: 'Propuesta sobre solicitud pendiente',
            },
            true,
          )
        ).json();
        const declined = await action(item, { action: 'decline_proposal' });
        assert.equal(declined.statusCode, 200, declined.body);
        item = declined.json();
        assert.equal(item.status, 'pending');
        assert.equal(item.pendingUntil, deadline);
        item = (
          await action(
            item,
            {
              action: 'propose',
              date: futureDate(10),
              hour: 10,
              reason: 'Propuesta cuyo original va a vencer',
            },
            true,
          )
        ).json();
        await testPool.query(
          "UPDATE agenda_appointment SET pending_until=now()-interval '1 second' WHERE id=$1",
          [item.id],
        );
        await repo.maintain();
        const expired = (
          await send('/owner/appointments/' + item.id, 'GET', undefined, ownerCookie)
        ).json();
        assert.equal(expired.status, 'cancelled');
        assert.equal(expired.proposal, null);
        assert.equal(
          (
            await testPool.query(
              'SELECT count(*)::int AS n FROM agenda_reservation WHERE appointment_id=$1',
              [item.id],
            )
          ).rows[0].n,
          0,
        );
        const original = await create(10, 13);
        await create(10, 14);
        const failure = await action(original, {
          action: 'reschedule',
          date: futureDate(10),
          hour: 14,
        });
        assert.equal(failure.statusCode, 409);
        const preserved = (
          await send('/owner/appointments/' + original.id, 'GET', undefined, ownerCookie)
        ).json();
        assert.equal(preserved.version, original.version);
        assert.equal(preserved.startsAt, original.startsAt);
        const held = await testPool.query(
          'SELECT starts_at FROM agenda_reservation WHERE appointment_id=$1',
          [original.id],
        );
        assert.equal(held.rows[0].starts_at.toISOString(), original.startsAt);
      },
    );
    await context.test(
      'recordatorio y entrega local recuperable sin duplicar eventos ni archivos',
      async () => {
        let item = await create(9);
        item = (await action(item, { action: 'confirm' }, true)).json();
        await testPool.query(
          "UPDATE agenda_appointment SET starts_at=now()+interval '20 hours',ends_at=now()+interval '21 hours' WHERE id=$1",
          [item.id],
        );
        await repo.maintain();
        await repo.maintain();
        const events = await testPool.query(
          "SELECT id FROM agenda_event WHERE appointment_id=$1 AND action='reminder'",
          [item.id],
        );
        assert.equal(events.rowCount, 1);
        const deliver = createAgendaDelivery(runtime.pool, config);
        // Restrict selection to this fixture's due message; other pending fixture
        // messages remain queued and are cleaned with their appointments.
        await testPool.query(
          "UPDATE agenda_mail_outbox SET retry_at=now()+interval '1 hour' WHERE event_id IN (SELECT id FROM agenda_event WHERE appointment_id IN (SELECT id FROM agenda_appointment WHERE owner_id=$1))",
          [a.id],
        );
        const eventId = events.rows[0].id as string;
        await testPool.query('UPDATE agenda_mail_outbox SET retry_at=now() WHERE event_id=$1', [
          eventId,
        ]);
        await deliver();
        await deliver();
        const filename = `appointment-${eventId}.json`;
        const folder = resolve(config.MAIL_OUTBOX_DIR);
        assert.ok((await readdir(folder)).includes(filename));
        const message = JSON.parse(await readFile(resolve(folder, filename), 'utf8')) as {
          to: string;
          kind: string;
          text: string;
        };
        assert.equal(message.to, a.email);
        assert.equal(message.kind, 'appointment');
        assert.ok(!message.text.includes('Solo datos ficticios'));
        await testPool.query(
          'UPDATE agenda_mail_outbox SET delivered_at=NULL,retry_at=now() WHERE event_id=$1',
          [eventId],
        );
        await deliver();
        assert.equal((await readdir(folder)).filter((file) => file === filename).length, 1);
        assert.ok(
          (
            await testPool.query('SELECT delivered_at FROM agenda_mail_outbox WHERE event_id=$1', [
              eventId,
            ])
          ).rows[0].delivered_at,
        );
      },
    );
  } finally {
    await app.close();
    await cleanupAuthFixtures();
  }
});
