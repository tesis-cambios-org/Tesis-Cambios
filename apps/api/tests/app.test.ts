import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorSchema, healthSchema } from '@el-flaco/contracts';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/infrastructure/config.js';

test('health informa API activa y base de datos no configurada', async (context) => {
  const app = createApp({ mode: 'test' });
  context.after(() => app.close());
  const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
  assert.equal(response.statusCode, 200);
  const health = healthSchema.parse(response.json());
  assert.equal(health.mode, 'test');
  assert.equal(health.dependencies.database, 'not_configured');
  assert.equal(response.headers['cache-control'], 'no-store');
});

test('los endpoints de negocio no implementados devuelven error y no éxito simulado', async (context) => {
  const app = createApp();
  context.after(() => app.close());
  for (const url of ['/api/v1/session', '/api/v1/appointments', '/api/v1/sales']) {
    const response = await app.inject({ method: 'POST', url });
    assert.equal(response.statusCode, 404);
    const body = apiErrorSchema.parse(response.json());
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.ok(body.error.requestId);
  }
});

test('el error interno no expone su detalle ni stack al cliente', async (context) => {
  const app = createApp();
  app.get('/test-error', async () => {
    throw new Error('PRIVATE_DETAIL');
  });
  context.after(() => app.close());
  const response = await app.inject('/test-error');
  assert.equal(response.statusCode, 500);
  assert.equal(apiErrorSchema.parse(response.json()).error.code, 'INTERNAL_ERROR');
  assert.ok(!response.body.includes('PRIVATE_DETAIL'));
  assert.ok(!response.body.includes('stack'));
});

test('configuración inválida informa nombres, sin publicar valores', () => {
  assert.equal(readConfig({}).PORT, 3001);
  assert.throws(
    () => readConfig({ PORT: 'PRIVATE_INVALID_VALUE' }),
    /^Error: Configuración inválida: PORT$/,
  );
  assert.throws(() => readConfig({ PORT: '0' }));
});
