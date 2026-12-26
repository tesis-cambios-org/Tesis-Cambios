import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../../deployment/cloudflare/worker.mjs';
import { apiErrorSchema } from '@el-flaco/contracts';

test('unconfigured public prototype returns honest private API unavailability', async () => {
  const handler = createHandler(() => {
    throw new Error('Unexpected upstream request');
  });
  for (const path of ['/api', '/api/v1/health', '/api/v1/auth/sign-in/email']) {
    const response = await handler(new Request('https://demo.example.test' + path), {});
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.equal(apiErrorSchema.safeParse(body).success, true);
    assert.equal(body.error.code, 'DEMO_BACKEND_UNAVAILABLE');
  }
});

test('non-API navigation uses the asset binding', async () => {
  let received;
  const handler = createHandler();
  const response = await handler(new Request('https://demo.example.test/servicios'), {
    ASSETS: {
      fetch(request) {
        received = request.url;
        return new Response('static page');
      },
    },
  });
  assert.equal(received, 'https://demo.example.test/servicios');
  assert.equal(await response.text(), 'static page');
});

test('configured proxy preserves body, cookies, path and status while removing spoofed IP headers', async () => {
  const handler = createHandler(async (request) => {
    assert.equal(request.url, 'https://api.example.test/api/v1/private?code=42');
    assert.equal(request.headers.get('cookie'), 'session=fixture');
    assert.equal(request.headers.get('origin'), 'https://demo.example.test');
    assert.equal(request.headers.get('x-el-flaco-client-ip'), null);
    assert.equal(request.headers.get('x-forwarded-for'), null);
    assert.equal(await request.text(), '{"fictitious":true}');
    return new Response('denied', { status: 403 });
  });
  const response = await handler(
    new Request('https://demo.example.test/api/v1/private?code=42', {
      method: 'POST',
      body: '{"fictitious":true}',
      headers: {
        cookie: 'session=fixture',
        origin: 'https://demo.example.test',
        'x-el-flaco-client-ip': 'fake',
        'x-forwarded-for': 'fake',
      },
    }),
    { API_ORIGIN: 'https://api.example.test' },
  );
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('invalid origin and failed upstream never leak configuration values', async () => {
  const configured = createHandler(async () => {
    throw new Error('private upstream details');
  });
  for (const origin of [
    'http://localhost',
    'https://user:secret@example.test',
    'https://example.test/private',
  ]) {
    const response = await configured(new Request('https://demo.example.test/api/test'), {
      API_ORIGIN: origin,
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'DEMO_BACKEND_CONFIGURATION');
  }
  const failure = await configured(new Request('https://demo.example.test/api/test'), {
    API_ORIGIN: 'https://api.example.test',
  });
  assert.equal(failure.status, 502);
  assert.equal((await failure.text()).includes('private upstream details'), false);
});
