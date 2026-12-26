import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appointmentSlot,
  appointmentIntervalsOverlap,
  availableAppointmentSlots,
  ownerChangeWithinDeadline,
  temporaryHoldDeadline,
} from '../src/modules/appointments/scheduling.js';

test('agenda: fechas locales válidas, cambio de año y jornada documental', () => {
  assert.equal(
    appointmentSlot('2026-12-31', 16).startsAt.toISOString(),
    '2026-12-31T22:00:00.000Z',
  );
  assert.equal(appointmentSlot('2027-01-01', 8).endsAt.toISOString(), '2027-01-01T15:00:00.000Z');
  assert.equal(appointmentSlot('2028-02-29', 8).startsAt.toISOString(), '2028-02-29T14:00:00.000Z');
  for (const invalid of ['2027-02-29', '2026-02-30', '2026-13-01', '26-12-01', '2026-1-01'])
    assert.throws(() => appointmentSlot(invalid, 8), RangeError);
  for (const invalid of [7, 17, 8.5, NaN, Infinity])
    assert.throws(() => appointmentSlot('2026-12-14', invalid), RangeError);
});

test('agenda: plazo de cambio incluye exactamente 24 horas, con precisión de milisegundo', () => {
  const startsAt = appointmentSlot('2026-12-14', 8).startsAt;
  const boundary = startsAt.getTime() - 24 * 60 * 60_000;
  assert.equal(ownerChangeWithinDeadline(startsAt, new Date(boundary)), true);
  assert.equal(ownerChangeWithinDeadline(startsAt, new Date(boundary - 1)), true);
  assert.equal(ownerChangeWithinDeadline(startsAt, new Date(boundary + 1)), false);
  assert.equal(ownerChangeWithinDeadline(startsAt, startsAt), false);
  assert.throws(() => ownerChangeWithinDeadline(startsAt, new Date(NaN)), RangeError);
});

test('agenda: bloques contiguos, solapamiento parcial y ausencias de varios días', () => {
  const first = appointmentSlot('2026-12-14', 8);
  const second = appointmentSlot('2026-12-14', 9);
  assert.equal(appointmentIntervalsOverlap(first, second), false);
  assert.equal(appointmentIntervalsOverlap(first, first), true);
  assert.equal(
    appointmentIntervalsOverlap(first, {
      startsAt: new Date('2026-12-14T14:59:59.999Z'),
      endsAt: second.endsAt,
    }),
    true,
  );
  assert.equal(
    appointmentIntervalsOverlap(first, {
      startsAt: new Date('2026-12-13T00:00:00Z'),
      endsAt: new Date('2026-12-16T00:00:00Z'),
    }),
    true,
  );
  assert.throws(
    () => appointmentIntervalsOverlap(first, { startsAt: first.startsAt, endsAt: first.startsAt }),
    RangeError,
  );
});

test('agenda: disponibilidad exige días y descansos explícitos, excluye ocupación y pasado', () => {
  const date = '2026-12-14'; // Monday; this is fixture policy, not a clinic schedule.
  const now = new Date('2026-12-14T14:00:00Z');
  const policy = { workingDays: [1], breaks: [{ fromMinute: 12 * 60, toMinute: 13 * 60 }] };
  const slots = availableAppointmentSlots(date, policy, [appointmentSlot(date, 10)], now);
  assert.deepEqual(
    slots.map((slot) => slot.startsAt.toISOString()),
    [9, 11, 13, 14, 15, 16].map((hour) => `2026-12-14T${hour + 6}:00:00.000Z`),
  );
  assert.deepEqual(availableAppointmentSlots('2026-12-15', policy, [], now), []);
  assert.deepEqual(availableAppointmentSlots(date, { workingDays: [], breaks: [] }, [], now), []);
  assert.equal(
    availableAppointmentSlots(date, { workingDays: [1], breaks: [] }, [], now).length,
    8,
  );
  assert.deepEqual(
    availableAppointmentSlots(
      date,
      policy,
      [{ startsAt: new Date('2026-12-13T00:00:00Z'), endsAt: new Date('2026-12-16T00:00:00Z') }],
      now,
    ),
    [],
  );
});

test('agenda: descansos parciales bloquean el bloque completo y configuración inválida falla', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  assert.equal(
    availableAppointmentSlots(
      '2026-12-14',
      { workingDays: [1], breaks: [{ fromMinute: 8 * 60 + 30, toMinute: 9 * 60 + 30 }] },
      [],
      now,
    ).length,
    7,
  );
  for (const policy of [
    { workingDays: [7], breaks: [] },
    { workingDays: [1], breaks: [{ fromMinute: 720, toMinute: 720 }] },
    { workingDays: [1], breaks: [{ fromMinute: -1, toMinute: 20 }] },
    { workingDays: [1], breaks: [{ fromMinute: 1439, toMinute: 1441 }] },
  ])
    assert.throws(() => availableAppointmentSlots('2026-12-14', policy, [], now), RangeError);
});

test('agenda: reserva temporal solo con duración explícita y nunca después del inicio', () => {
  const startsAt = appointmentSlot('2026-12-14', 8).startsAt;
  const now = new Date('2026-12-14T12:00:00Z');
  assert.equal(temporaryHoldDeadline(startsAt, now, 30).toISOString(), '2026-12-14T12:30:00.000Z');
  assert.equal(temporaryHoldDeadline(startsAt, now, 1440).getTime(), startsAt.getTime());
  assert.throws(() => temporaryHoldDeadline(startsAt, startsAt, 30), RangeError);
  for (const invalid of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER])
    assert.throws(() => temporaryHoldDeadline(startsAt, now, invalid), RangeError);
});
