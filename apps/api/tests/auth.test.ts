import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import type { InjectOptions, Response } from 'light-my-request';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { readConfig } from '../src/infrastructure/config.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';

process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();
if (!config.DATABASE_URL || !new URL(config.DATABASE_URL).pathname.endsWith('_test'))
  throw new Error('Las pruebas requieren una base exclusiva terminada en _test.');
const password = 'Una frase de prueba 2026!';
const cookie = (response: Response) => {
  const headers = response.headers['set-cookie'];
  return (Array.isArray(headers) ? headers : headers ? [headers] : [])
    .map((value) => value.split(';')[0])
    .join('; ');
};
type UserFixture = { email: string; id: string; token: string; cookie: string };

test('autenticación PostgreSQL: identidad, tokens, cookies y autorización', async (context) => {
  const runtime = createAuthRuntime(config)!;
  const app = createApp({ mode: 'test', auth: runtime });
  const ids: string[] = [];
  let address = 10;
  const send = (
    url: string,
    payload?: Record<string, unknown>,
    sessionCookie = '',
    method: InjectOptions['method'] = 'POST',
    extra: Record<string, string> = {},
    ip?: string,
  ) =>
    app.inject({
      method,
      url,
      headers: {
        origin: config.PUBLIC_ORIGIN,
        'x-el-flaco-request': '1',
        'user-agent': 'El Flaco security integration test',
        ...extra,
        ...(sessionCookie ? { cookie: sessionCookie } : {}),
      },
      ...(payload === undefined ? {} : { payload }),
      remoteAddress: ip ?? `127.0.0.${address++}`,
    });
  async function tokenFor(email: string, kind: string) {
    const files = await readdir(resolve(config.MAIL_OUTBOX_DIR));
    const messages = await Promise.all(
      files
        .filter((name) => name.endsWith('.json'))
        .map(
          async (name) =>
            JSON.parse(await readFile(resolve(config.MAIL_OUTBOX_DIR, name), 'utf8')) as {
              to: string;
              kind: string;
              url: string;
              createdAt: string;
            },
        ),
    );
    const message = messages
      .filter((item) => item.to === email && item.kind === kind)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    assert.ok(message, 'El adaptador de correo debe guardar el mensaje.');
    return new URLSearchParams(new URL(message.url).hash.slice(1)).get('token')!;
  }
  async function account(verified = true): Promise<UserFixture> {
    const email = `qa-${randomUUID()}@example.test`;
    const response = await send('/api/v1/auth/sign-up/email', {
      firstName: 'Ana María',
      lastName: 'Pruebas Seguras',
      email,
      phone: '+505 8888-0000',
      birthDate: '1995-04-23',
      password,
      acceptTerms: true,
    });
    assert.equal(response.statusCode, 200, response.body);
    const row = await runtime.pool.query<{ id: string }>(
      'SELECT id FROM auth_user WHERE email=$1',
      [email],
    );
    const id = row.rows[0]!.id;
    ids.push(id);
    const token = await tokenFor(email, 'verification');
    if (verified) {
      const result = await send('/api/v1/auth/verify-email', { token });
      assert.equal(result.statusCode, 200, result.body);
    }
    return { email, id, token, cookie: '' };
  }
  async function login(user: UserFixture, pwd = password) {
    const response = await send('/api/v1/auth/sign-in/email', { email: user.email, password: pwd });
    if (response.statusCode === 200) user.cookie = cookie(response);
    return response;
  }
  context.after(async () => {
    await runtime.pool.query('DELETE FROM auth_user WHERE id=ANY($1::uuid[])', [ids]);
    await app.close();
  });

  await context.test(
    'registro valida campos, prohíbe roles/verificación y conserva aceptación y hash',
    async () => {
      for (const body of [{ role: 'administrator' }, { emailVerified: true }, { active: false }]) {
        const result = await send('/api/v1/auth/sign-up/email', {
          firstName: 'Ana',
          lastName: 'Prueba',
          email: 'qa-invalid@example.test',
          phone: '88880000',
          birthDate: '1990-01-01',
          password,
          acceptTerms: true,
          ...body,
        });
        assert.equal(result.statusCode, 400);
      }
      const user = await account(false);
      const result = await runtime.pool.query(
        'SELECT role,"emailVerified","termsVersion","termsAcceptedAt" FROM auth_user WHERE id=$1',
        [user.id],
      );
      assert.equal(result.rows[0].role, 'owner');
      assert.equal(result.rows[0].emailVerified, false);
      assert.ok(result.rows[0].termsAcceptedAt);
      assert.equal(result.rows[0].termsVersion, config.POLICY_VERSION);
      const secret = await runtime.pool.query<{ password: string }>(
        'SELECT password FROM auth_account WHERE "userId"=$1',
        [user.id],
      );
      assert.ok(secret.rows[0]!.password.startsWith('$argon2id$v=19$m=65536,t=3,p=1$'));
      assert.notEqual(secret.rows[0]!.password, password);
      const duplicate = await send('/api/v1/auth/sign-up/email', {
        firstName: 'Ana',
        lastName: 'Prueba',
        email: user.email.toUpperCase(),
        phone: '88880000',
        birthDate: '1990-01-01',
        password,
        acceptTerms: true,
      });
      assert.equal(duplicate.statusCode, 200);
      assert.equal(
        (
          await runtime.pool.query('SELECT id FROM auth_user WHERE lower(email)=lower($1)', [
            user.email,
          ])
        ).rowCount,
        1,
      );
      assert.ok(!duplicate.body.includes('token'));
      assert.ok(!duplicate.body.includes(user.id));
    },
  );
  await context.test(
    'cuenta no verificada y cookie falsificada no acceden a funciones privadas',
    async () => {
      const user = await account(false);
      assert.equal((await login(user)).statusCode, 403);
      assert.equal((await send('/api/v1/access/owner', undefined, '', 'GET')).statusCode, 401);
      const response = await send(
        '/api/v1/session',
        undefined,
        'el-flaco-test.session_token=forged',
        'GET',
      );
      assert.equal(response.json().status, 'anonymous');
    },
  );
  await context.test(
    'verificación rechaza inválido/caducado y consume un token una sola vez incluso en paralelo',
    async () => {
      const expired = await account(false);
      await runtime.pool.query(
        "UPDATE auth_email_challenge SET expires_at=now()-interval '1 second' WHERE user_id=$1",
        [expired.id],
      );
      assert.equal(
        (await send('/api/v1/auth/verify-email', { token: expired.token })).statusCode,
        400,
      );
      assert.equal(
        (await send('/api/v1/auth/verify-email', { token: 'invalid-token-long-enough' }))
          .statusCode,
        400,
      );
      const user = await account(false);
      const results = await Promise.all([
        send('/api/v1/auth/verify-email', { token: user.token }),
        send('/api/v1/auth/verify-email', { token: user.token }),
      ]);
      assert.deepEqual(results.map((result) => result.statusCode).sort(), [200, 400]);
      assert.equal(
        (await send('/api/v1/auth/verify-email', { token: user.token })).statusCode,
        400,
      );
      const stored = await runtime.pool.query(
        'SELECT token_hash FROM auth_email_challenge WHERE user_id=$1',
        [user.id],
      );
      assert.equal(
        stored.rows[0].token_hash,
        createHash('sha256').update(user.token).digest('hex'),
      );
    },
  );
  await context.test(
    'los cuatro roles se comprueban en servidor y el propietario no puede elevar permisos',
    async () => {
      for (const role of ['owner', 'veterinarian', 'cashier', 'administrator']) {
        const user = await account();
        if (role !== 'owner')
          await runtime.pool.query('UPDATE auth_user SET role=$1 WHERE id=$2', [role, user.id]);
        const response = await login(user);
        assert.equal(response.statusCode, 200, response.body);
        assert.match(String(response.headers['set-cookie']), /HttpOnly/);
        assert.match(String(response.headers['set-cookie']), /SameSite=Lax/i);
        assert.ok(!response.body.includes('token'));
        for (const target of ['owner', 'veterinarian', 'cashier', 'administrator'])
          assert.equal(
            (await send(`/api/v1/access/${target}`, undefined, user.cookie, 'GET')).statusCode,
            target === role ? 200 : 403,
          );
      }
      assert.equal(
        (await send('/api/v1/auth/update-user', { role: 'administrator' })).statusCode,
        404,
      );
      assert.equal((await send('/api/v1/auth/delete-user', {})).statusCode, 404);
    },
  );
  await context.test(
    'sesiones persisten entre instancias, se revocan por registro y no exponen tokens',
    async () => {
      const user = await account();
      const other = await account();
      await login(user);
      const first = user.cookie;
      await login(user);
      await login(other);
      const sessions = await send('/api/v1/sessions', undefined, user.cookie, 'GET');
      assert.equal(sessions.statusCode, 200);
      assert.equal(sessions.json().sessions.length, 2);
      assert.ok(!sessions.body.includes('token'));
      for (const item of sessions.json().sessions as { createdAt: string; expiresAt: string }[]) {
        const lifetime = Date.parse(item.expiresAt) - Date.parse(item.createdAt);
        assert.ok(lifetime > 7 * 60 * 60 * 1000 && lifetime <= 8 * 60 * 60 * 1000 + 1000);
      }
      const old = sessions.json().sessions.find((item: { current: boolean }) => !item.current);
      assert.equal(
        (await send(`/api/v1/sessions/${old.id}`, {}, other.cookie, 'DELETE')).statusCode,
        404,
      );
      assert.equal(
        (await send(`/api/v1/sessions/${old.id}`, {}, user.cookie, 'DELETE')).statusCode,
        200,
      );
      assert.equal(
        (await send('/api/v1/session', undefined, first, 'GET')).json().status,
        'anonymous',
      );
      const secondRuntime = createAuthRuntime(config)!;
      const secondApp = createApp({ mode: 'test', auth: secondRuntime });
      try {
        const response = await secondApp.inject({
          url: '/api/v1/session',
          headers: { cookie: user.cookie },
        });
        assert.equal(response.json().status, 'authenticated');
      } finally {
        await secondApp.close();
      }
      assert.equal((await send('/api/v1/auth/sign-out', {}, user.cookie)).statusCode, 200);
      assert.equal(
        (await send('/api/v1/session', undefined, user.cookie, 'GET')).json().status,
        'anonymous',
      );
    },
  );
  await context.test(
    'recuperación uniforme, token caducado/único y cierre de todas las sesiones anteriores',
    async () => {
      const user = await account();
      await login(user);
      const previous = user.cookie;
      const known = await send('/api/v1/auth/request-password-reset', { email: user.email });
      const unknown = await send('/api/v1/auth/request-password-reset', {
        email: `missing-${randomUUID()}@example.test`,
      });
      assert.equal(known.statusCode, 200);
      assert.equal(known.body, unknown.body);
      const token = await tokenFor(user.email, 'reset');
      const newPassword = 'Otra frase diferente 2026!';
      const results = await Promise.all([
        send('/api/v1/auth/reset-password', { token, newPassword }),
        send('/api/v1/auth/reset-password', { token, newPassword }),
      ]);
      assert.deepEqual(results.map((result) => result.statusCode).sort(), [200, 400]);
      assert.equal(
        (await send('/api/v1/session', undefined, previous, 'GET')).json().status,
        'anonymous',
      );
      assert.equal((await login(user)).statusCode, 401);
      assert.equal((await login(user, newPassword)).statusCode, 200);
      await send('/api/v1/auth/request-password-reset', { email: user.email });
      const expired = await tokenFor(user.email, 'reset');
      await runtime.pool.query(
        'UPDATE auth_verification SET "expiresAt"=now()-interval \'1 second\' WHERE value=$1',
        [user.id],
      );
      assert.equal(
        (await send('/api/v1/auth/reset-password', { token: expired, newPassword: password }))
          .statusCode,
        400,
      );
    },
  );
  await context.test(
    'sesiones vencidas y cuentas desactivadas son denegadas en cada solicitud',
    async () => {
      const user = await account();
      await login(user);
      await runtime.pool.query(
        'UPDATE auth_session SET "expiresAt"=now()-interval \'1 second\' WHERE "userId"=$1',
        [user.id],
      );
      assert.equal(
        (await send('/api/v1/access/owner', undefined, user.cookie, 'GET')).statusCode,
        401,
      );
      await login(user);
      await runtime.pool.query('UPDATE auth_user SET active=false WHERE id=$1', [user.id]);
      assert.equal(
        (await send('/api/v1/session', undefined, user.cookie, 'GET')).json().status,
        'anonymous',
      );
      assert.equal((await login(user)).statusCode, 403);
      await runtime.pool.query('UPDATE auth_user SET active=true WHERE id=$1', [user.id]);
      assert.equal(
        (await send('/api/v1/session', undefined, user.cookie, 'GET')).json().status,
        'anonymous',
      );
    },
  );
  await context.test(
    'restricción de cuatro roles y revocación de sesiones también se aplican en PostgreSQL',
    async () => {
      const user = await account();
      await login(user);
      const previous = user.cookie;
      await assert.rejects(
        runtime.pool.query('UPDATE auth_user SET role=$1 WHERE id=$2', ['pharmacist', user.id]),
        (error: unknown) =>
          typeof error === 'object' && error !== null && 'code' in error && error.code === '23514',
      );
      await runtime.pool.query('UPDATE auth_user SET role=$1 WHERE id=$2', ['cashier', user.id]);
      assert.equal(
        (await send('/api/v1/session', undefined, previous, 'GET')).json().status,
        'anonymous',
      );
      await login(user);
      assert.equal(
        (await send('/api/v1/access/cashier', undefined, user.cookie, 'GET')).statusCode,
        200,
      );
    },
  );
  await context.test(
    'configuración de producción rechaza correo local y emite cookie Secure con HTTPS',
    async () => {
      assert.throws(() => readConfig({ NODE_ENV: 'production' }));
      const user = await account();
      const production = createAuthRuntime({
        ...config,
        NODE_ENV: 'production',
        PUBLIC_ORIGIN: 'https://clinic.example.test',
        MAIL_TRANSPORT: 'smtp',
        SMTP_HOST: 'smtp.example.invalid',
        SMTP_FROM: 'noreply@example.test',
        POLICY_VERSION: 'approved-test-version',
      })!;
      const productionApp = createApp({ mode: 'production', auth: production });
      try {
        const result = await productionApp.inject({
          method: 'POST',
          url: '/api/v1/auth/sign-in/email',
          headers: { origin: 'https://clinic.example.test', 'x-el-flaco-request': '1' },
          payload: { email: user.email, password },
        });
        assert.equal(result.statusCode, 200, result.body);
        assert.match(String(result.headers['set-cookie']), /; Secure/);
        assert.match(String(result.headers['set-cookie']), /__Secure-/);
      } finally {
        await productionApp.close();
      }
    },
  );
  await context.test(
    'origen ajeno, CSRF, rutas nativas no autorizadas y spoofing de IP se bloquean',
    async () => {
      assert.equal(
        (
          await send('/api/v1/auth/sign-out', {}, '', 'POST', {
            origin: 'https://attacker.invalid',
          })
        ).statusCode,
        403,
      );
      assert.equal(
        (await send('/api/v1/auth/sign-out', {}, '', 'POST', { 'x-el-flaco-request': '' }))
          .statusCode,
        403,
      );
      assert.equal(
        (await send('/api/v1/auth/verify-email?token=forged', undefined, '', 'GET')).statusCode,
        404,
      );
      const statuses = [];
      for (let attempt = 0; attempt < 10; attempt++)
        statuses.push(
          (
            await send(
              '/api/v1/auth/sign-in/email',
              { email: 'not-present@example.test', password },
              '',
              'POST',
              {
                'x-forwarded-for': `192.0.2.${attempt}`,
                'x-el-flaco-client-ip': `192.0.2.${attempt}`,
              },
              '127.0.1.90',
            )
          ).statusCode,
        );
      assert.ok(statuses.includes(429));
    },
  );
});
