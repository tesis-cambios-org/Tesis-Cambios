import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  fixtureAccount,
  clearRateFixtures,
  cleanupAuthFixtures,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { readConfig } from '../src/infrastructure/config.js';
process.env.NODE_ENV = 'test';
loadEnvironment();
test(
  'contenido público: borradores privados, publicación expresa y auditoría',
  { timeout: 120000 },
  async (ctx) => {
    const runtime = createAuthRuntime(readConfig())!,
      app = createApp({ auth: runtime, mode: 'test' });
    const admin = await fixtureAccount('administrator'),
      owner = await fixtureAccount();
    const original = (await runtime.pool.query("SELECT * FROM public_content WHERE key='home'"))
      .rows[0];
    let touched = false;
    const publicValue = async () =>
      (await app.inject('/api/v1/public/content'))
        .json()
        .items.find((r: { key: string }) => r.key === 'home');
    try {
      await clearRateFixtures();
      const headers = {
        origin: readConfig().PUBLIC_ORIGIN,
        'x-el-flaco-request': '1',
        'content-type': 'application/json',
      };
      async function login(account: typeof admin) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/sign-in/email',
          headers,
          payload: { email: account.email, password: account.password, rememberMe: false },
        });
        assert.equal(response.statusCode, 200, response.body);
        const cookies = response.headers['set-cookie'];
        return (Array.isArray(cookies) ? cookies : [cookies ?? ''])
          .map((s) => s.split(';')[0])
          .join('; ');
      }
      const cookie = await login(admin),
        ownerCookie = await login(owner);
      const post = (suffix: string, input: unknown, key = randomUUID()) =>
        app.inject({
          method: 'POST',
          url: '/api/v1/administrator/content/home' + suffix,
          headers: { ...headers, cookie, 'idempotency-key': key },
          payload: JSON.stringify(input),
        });
      let version = original?.version ?? 0;
      const title = 'BORRADOR-PRIVADO-' + randomUUID();
      await ctx.test('otros roles/origen y campos no autorizados se rechazan', async () => {
        assert.equal((await app.inject('/api/v1/administrator/content')).statusCode, 401);
        assert.equal(
          (
            await app.inject({
              url: '/api/v1/administrator/content',
              headers: { cookie: ownerCookie },
            })
          ).statusCode,
          403,
        );
        assert.equal(
          (
            await app.inject({
              method: 'POST',
              url: '/api/v1/administrator/content/home',
              headers: {
                ...headers,
                cookie,
                origin: 'https://invalid.example',
                'idempotency-key': randomUUID(),
              },
              payload: {},
            })
          ).statusCode,
          403,
        );
        assert.equal(
          (
            await post('', {
              version,
              reason: 'Prueba',
              value: {
                key: 'home',
                heading: title,
                description: 'Texto',
                html: '<script>error</script>',
              },
            })
          ).statusCode,
          400,
        );
      });
      await ctx.test('guardar/reintentar no publica; la revisión es optimista', async () => {
        const input = {
            version,
            reason: 'Borrador ficticio QA',
            value: {
              key: 'home',
              heading: title,
              description: 'Texto público de prueba sin publicación automática',
            },
          },
          key = randomUUID();
        const response = await post('', input, key);
        assert.equal(response.statusCode, 200, response.body);
        touched = true;
        version = response.json().version;
        assert.equal((await post('', input, key)).json().version, version);
        assert.equal((await publicValue())?.heading === title, false);
        assert.equal(
          (await post('', { ...input, reason: 'Distinta operación' }, key)).statusCode,
          409,
        );
        assert.equal(
          (await post('/publish', { version, reason: 'Sin confirmación' })).statusCode,
          400,
        );
      });
      await ctx.test(
        'publicar exige confirmación, no expone borradores posteriores y permite retirar',
        async () => {
          const published = await post('/publish', {
            version,
            reason: 'Validado ficticiamente para QA',
            confirmed: true,
          });
          assert.equal(published.statusCode, 200, published.body);
          version = published.json().version;
          assert.equal((await publicValue()).heading, title);
          const draft = await post('', {
            version,
            reason: 'Nueva revisión privada',
            value: {
              key: 'home',
              heading: title + '-NUEVO',
              description: 'Borrador que aún no debe aparecer públicamente',
            },
          });
          assert.equal(draft.statusCode, 200, draft.body);
          version = draft.json().version;
          assert.equal((await publicValue()).heading, title);
          const stale = await post('/withdraw', {
            version: version - 1,
            reason: 'Versión obsoleta',
          });
          assert.equal(stale.statusCode, 409);
          const withdrawn = await post('/withdraw', {
            version,
            reason: 'Fin de publicación ficticia',
          });
          assert.equal(withdrawn.statusCode, 200, withdrawn.body);
          assert.equal(await publicValue(), undefined);
          const audit = await runtime.pool.query(
            "SELECT action FROM admin_audit WHERE actor_id=$1 AND entity='content'",
            [admin.id],
          );
          assert.deepEqual(audit.rows.map((r) => r.action).sort(), [
            'publish',
            'save',
            'save',
            'withdraw',
          ]);
        },
      );
    } finally {
      // Isolated test DB only: restore the exact pre-test singleton, preserving any
      // earlier fixture instead of treating it as disposable institutional data.
      if (touched) {
        if (original)
          await runtime.pool.query(
            'UPDATE public_content SET id=$2,version=$3,draft=$4,published=$5,published_version=$6 WHERE key=$1',
            [
              original.key,
              original.id,
              original.version,
              original.draft,
              original.published,
              original.published_version,
            ],
          );
        else await runtime.pool.query("DELETE FROM public_content WHERE key='home'");
      }
      await app.close();
      await cleanupAuthFixtures();
    }
  },
);
