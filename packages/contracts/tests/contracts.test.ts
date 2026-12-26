import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roleSchema, urgencySchema, demonstrationFormSchema, healthSchema } from '../src/index.js';

test('el contrato conserva cuatro roles y cuatro urgencias', () => {
  assert.equal(roleSchema.options.length, 4);
  assert.equal(roleSchema.safeParse('pharmacist').success, false);
  assert.deepEqual(urgencySchema.options, ['low', 'normal', 'high', 'emergency']);
});

test('los formularios de referencia rechazan vacío y especie desconocida', () => {
  assert.equal(
    demonstrationFormSchema.safeParse({ petName: '  ', species: 'invalid' }).success,
    false,
  );
  assert.deepEqual(demonstrationFormSchema.parse({ petName: '  Copo  ', species: 'rabbit' }), {
    petName: 'Copo',
    species: 'rabbit',
  });
});

test('el contrato de salud no permite afirmar conexión PostgreSQL inexistente', () => {
  assert.equal(
    healthSchema.safeParse({
      status: 'ok',
      service: 'el-flaco-api',
      phase: 1,
      mode: 'test',
      dependencies: { database: 'connected' },
    }).success,
    false,
  );
});
