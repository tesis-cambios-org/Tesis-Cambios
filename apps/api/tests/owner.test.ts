import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { InjectOptions, Response } from 'light-my-request';
import sharp from 'sharp';
import {
  fixtureAccount,
  cleanupAuthFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { readConfig } from '../src/infrastructure/config.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();
if (!config.DATABASE_URL || !new URL(config.DATABASE_URL).pathname.endsWith('_test'))
  throw new Error('Solo base _test.');
const input = {
  name: 'Canela',
  species: 'dog',
  speciesOther: '',
  breed: 'Mestiza',
  sex: 'female',
  birthDate: '2022-04-12',
  approximateAgeMonths: null,
  color: 'Canela y blanco',
  markings: 'Mancha blanca en el pecho',
  allergies: 'Declaración de prueba',
  sterilized: 'yes',
  observations: 'Datos ficticios para QA',
};
function cookie(response: Response) {
  const values = response.headers['set-cookie'];
  return (Array.isArray(values) ? values : values ? [values] : [])
    .map((value) => value.split(';')[0])
    .join('; ');
}
test('portal propietario: persistencia, aislamiento, concurrencia y archivos privados', async (context) => {
  const runtime = createAuthRuntime(config)!;
  const app = createApp({ mode: 'test', auth: runtime });
  let n = 1;
  const send = (
    url: string,
    method: InjectOptions['method'] = 'GET',
    payload?: unknown,
    session = '',
    extra: Record<string, string> = {},
  ) =>
    app.inject({
      url: '/api/v1' + url,
      method,
      headers: {
        origin: config.PUBLIC_ORIGIN,
        'x-el-flaco-request': '1',
        cookie: session,
        ...extra,
      },
      ...(payload === undefined
        ? {}
        : {
            payload: JSON.stringify(payload),
            headers: {
              origin: config.PUBLIC_ORIGIN,
              'x-el-flaco-request': '1',
              cookie: session,
              'content-type': 'application/json',
              ...extra,
            },
          }),
      remoteAddress: `127.4.0.${n++}`,
    });
  const a = await fixtureAccount();
  const b = await fixtureAccount();
  const staff = await fixtureAccount('veterinarian');
  const login = async (user: typeof a) =>
    cookie(
      await send('/auth/sign-in/email', 'POST', { email: user.email, password: user.password }),
    );
  const ca = await login(a),
    cb = await login(b),
    cs = await login(staff);
  context.after(async () => {
    await cleanupAuthFixtures();
    await app.close();
  });
  let pet: { id: string; version: number; active: boolean; hasPhoto: boolean };
  await context.test(
    'rutas privadas exigen sesión, rol y origen, sin permisos por conocer identificadores',
    async () => {
      assert.equal((await send('/owner/pets')).statusCode, 401);
      assert.equal((await send('/owner/pets', 'GET', undefined, cs)).statusCode, 403);
      assert.equal(
        (
          await send('/owner/pets', 'POST', input, ca, {
            origin: 'https://foreign.invalid',
            'idempotency-key': randomUUID(),
          })
        ).statusCode,
        403,
      );
      assert.equal((await send('/owner/pets/not-a-uuid', 'GET', undefined, ca)).statusCode, 404);
      assert.equal(
        (
          await send('/owner/pets', 'POST', { ...input, ownerId: b.id, weight: 4 }, ca, {
            'idempotency-key': randomUUID(),
          })
        ).statusCode,
        400,
      );
    },
  );
  await context.test(
    'perfil valida, conserva correo/rol y evita sobrescritura entre pestañas',
    async () => {
      const before = (await send('/owner/profile', 'GET', undefined, ca)).json();
      assert.equal(before.email, a.email);
      assert.equal(before.version, 1);
      const body = {
        firstName: 'María Elena',
        lastName: 'Prueba de Propietario',
        phone: '+505 8888-9999',
        birthDate: '1992-01-01',
        version: before.version,
      };
      assert.equal(
        (await send('/owner/profile', 'PATCH', { ...body, role: 'administrator' }, ca)).statusCode,
        400,
      );
      assert.equal(
        (await send('/owner/profile', 'PATCH', { ...body, birthDate: '2999-01-01' }, ca))
          .statusCode,
        400,
      );
      const concurrent = await Promise.all([
        send('/owner/profile', 'PATCH', body, ca),
        send('/owner/profile', 'PATCH', body, ca),
      ]);
      assert.deepEqual(concurrent.map((r) => r.statusCode).sort(), [200, 409]);
      const after = (await send('/owner/profile', 'GET', undefined, ca)).json();
      assert.equal(after.firstName, body.firstName);
      assert.equal(after.email, a.email);
      assert.equal(after.version, 2);
      assert.equal((await send('/session', 'GET', undefined, ca)).json().user.role, 'owner');
      assert.notEqual(
        (await send('/owner/profile', 'GET', undefined, cb)).json().firstName,
        body.firstName,
      );
    },
  );
  await context.test(
    'creación idempotente simultánea guarda una mascota y una notificación',
    async () => {
      const key = randomUUID();
      const responses = await Promise.all([
        send('/owner/pets', 'POST', input, ca, { 'idempotency-key': key }),
        send('/owner/pets', 'POST', input, ca, { 'idempotency-key': key }),
      ]);
      assert.deepEqual(
        responses.map((r) => r.statusCode),
        [201, 201],
      );
      pet = responses[0]!.json();
      assert.equal(pet.id, responses[1]!.json().id);
      assert.equal(
        (
          await send('/owner/pets', 'POST', { ...input, name: 'Otro nombre' }, ca, {
            'idempotency-key': key,
          })
        ).statusCode,
        409,
      );
      assert.equal(
        (
          await testPool.query(
            "SELECT count(*)::int n FROM owner_notification WHERE owner_id=$1 AND title='Mascota registrada'",
            [a.id],
          )
        ).rows[0].n,
        1,
      );
      assert.equal((await send('/owner/pets', 'GET', undefined, ca)).json().total, 1);
      assert.equal((await send('/owner/pets', 'GET', undefined, cb)).json().total, 0);
      for (const [path, method, body] of [
        [`/owner/pets/${pet.id}`, 'GET', undefined],
        [`/owner/pets/${pet.id}`, 'PATCH', { ...input, version: pet.version }],
        [`/owner/pets/${pet.id}/status`, 'POST', { active: false, version: pet.version }],
      ] as const)
        assert.equal((await send(path, method, body, cb)).statusCode, 404);
    },
  );
  await context.test(
    'edad estimada fechada, validación y cambios concurrentes auditados',
    async () => {
      const update = { ...input, birthDate: null, approximateAgeMonths: 30, version: pet.version };
      assert.equal(
        (await send(`/owner/pets/${pet.id}`, 'PATCH', { ...update, birthDate: '2022-01-01' }, ca))
          .statusCode,
        400,
      );
      const results = await Promise.all([
        send(`/owner/pets/${pet.id}`, 'PATCH', update, ca),
        send(`/owner/pets/${pet.id}`, 'PATCH', update, ca),
      ]);
      assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409]);
      const after = (await send(`/owner/pets/${pet.id}`, 'GET', undefined, ca)).json();
      pet = after;
      assert.equal(after.approximateAgeMonths, 30);
      assert.equal(after.birthDate, null);
      assert.match(after.ageAsOf, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(
        (
          await testPool.query(
            "SELECT count(*)::int n FROM owner_audit WHERE entity_id=$1 AND action='pet_updated'",
            [pet.id],
          )
        ).rows[0].n,
        1,
      );
      await assert.rejects(
        testPool.query('UPDATE owner_pet SET birth_date=$2 WHERE id=$1', [pet.id, '2020-01-01']),
        { code: '23514' },
      );
    },
  );
  await context.test(
    'fotografía validada, normalizada sin metadatos y autorizada por dueño',
    async () => {
      const jpeg = await sharp({
        create: { width: 20, height: 20, channels: 3, background: '#C45118' },
      })
        .withExif({ IFD0: { Artist: 'QA ficticia' } })
        .jpeg()
        .toBuffer();
      assert.ok((await sharp(jpeg).metadata()).exif);
      const photo = {
        version: pet.version,
        contentType: 'image/jpeg',
        data: jpeg.toString('base64'),
      };
      assert.equal((await send(`/owner/pets/${pet.id}/photo`, 'PUT', photo, cb)).statusCode, 404);
      assert.equal(
        (
          await send(
            `/owner/pets/${pet.id}/photo`,
            'PUT',
            { ...photo, contentType: 'image/png' },
            ca,
          )
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await send(
            `/owner/pets/${pet.id}/photo`,
            'PUT',
            {
              ...photo,
              data: Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64'),
            },
            ca,
          )
        ).statusCode,
        400,
      );
      const saved = await send(`/owner/pets/${pet.id}/photo`, 'PUT', photo, ca);
      assert.equal(saved.statusCode, 200, saved.body);
      pet = saved.json();
      assert.equal(pet.hasPhoto, true);
      const privateImage = await send(`/owner/pets/${pet.id}/photo`, 'GET', undefined, ca);
      assert.equal(privateImage.headers['content-type'], 'image/webp');
      assert.equal(privateImage.headers['cache-control'], 'no-store');
      const meta = await sharp(privateImage.rawPayload).metadata();
      assert.equal(meta.format, 'webp');
      assert.equal(meta.exif, undefined);
      assert.equal(
        (await send(`/owner/pets/${pet.id}/photo`, 'GET', undefined, cb)).statusCode,
        404,
      );
      assert.equal((await send(`/owner/pets/${pet.id}/photo`)).statusCode, 401);
      const tooLarge = Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64');
      assert.equal(
        (
          await send(
            `/owner/pets/${pet.id}/photo`,
            'PUT',
            { ...photo, version: pet.version, data: tooLarge },
            ca,
          )
        ).statusCode,
        413,
      );
    },
  );
  await context.test(
    'desactivar conserva registro y foto; solo reactivar permite editar',
    async () => {
      const result = await send(
        `/owner/pets/${pet.id}/status`,
        'POST',
        { active: false, version: pet.version },
        ca,
      );
      assert.equal(result.statusCode, 200, result.body);
      pet = result.json();
      assert.equal(pet.active, false);
      assert.equal((await send('/owner/pets', 'GET', undefined, ca)).json().total, 0);
      assert.equal(
        (await send('/owner/pets?status=inactive', 'GET', undefined, ca)).json().total,
        1,
      );
      assert.equal(
        (await send(`/owner/pets/${pet.id}/photo`, 'GET', undefined, ca)).statusCode,
        200,
      );
      assert.equal(
        (await send(`/owner/pets/${pet.id}`, 'PATCH', { ...input, version: pet.version }, ca))
          .statusCode,
        409,
      );
      assert.equal((await send(`/owner/pets/${pet.id}`, 'DELETE', {}, ca)).statusCode, 404);
      for (const section of ['history', 'vaccines', 'prescriptions', 'exams']) {
        const read = await send(`/owner/pets/${pet.id}/records/${section}`, 'GET', undefined, ca);
        assert.equal(read.statusCode, 308);
        assert.equal(read.headers.location, `/api/v1/owner/clinical/pets/${pet.id}/${section}`);
        const published = await send(
          String(read.headers.location).replace('/api/v1', ''),
          'GET',
          undefined,
          ca,
        );
        assert.equal(published.statusCode, 200);
        assert.deepEqual(published.json().items, []);
        assert.equal(
          (await send(`/owner/pets/${pet.id}/records/${section}`, 'GET', undefined, cb)).statusCode,
          404,
        );
      }
      const reactivated = await send(
        `/owner/pets/${pet.id}/status`,
        'POST',
        { active: true, version: pet.version },
        ca,
      );
      assert.equal(reactivated.statusCode, 200);
      pet = reactivated.json();
      assert.equal(pet.hasPhoto, true);
      assert.equal(
        (await send(`/owner/pets/${pet.id}/photo`, 'DELETE', { version: pet.version }, cb))
          .statusCode,
        404,
      );
      const removed = await send(
        `/owner/pets/${pet.id}/photo`,
        'DELETE',
        { version: pet.version },
        ca,
      );
      assert.equal(removed.statusCode, 200);
      pet = removed.json();
      assert.equal(pet.hasPhoto, false);
    },
  );
  await context.test(
    'notificaciones reales, lectura idempotente y aislamiento entre cuentas',
    async () => {
      const notifications = (await send('/owner/notifications', 'GET', undefined, ca)).json();
      assert.ok(notifications.total >= 5);
      assert.equal(notifications.unread, notifications.total);
      const id = notifications.items[0].id;
      assert.equal((await send(`/owner/notifications/${id}/read`, 'POST', {}, cb)).statusCode, 404);
      assert.equal((await send(`/owner/notifications/${id}/read`, 'POST', {}, ca)).statusCode, 200);
      assert.equal((await send(`/owner/notifications/${id}/read`, 'POST', {}, ca)).statusCode, 200);
      assert.equal(
        (await send('/owner/notifications?filter=unread', 'GET', undefined, ca)).json().total,
        notifications.total - 1,
      );
      await send('/owner/notifications/read-all', 'POST', {}, cb);
      assert.equal(
        (await send('/owner/notifications', 'GET', undefined, ca)).json().unread,
        notifications.total - 1,
      );
      await send('/owner/notifications/read-all', 'POST', {}, ca);
      assert.equal(
        (await send('/owner/summary', 'GET', undefined, ca)).json().unreadNotifications,
        0,
      );
      const payments = await send('/owner/records/payments', 'GET', undefined, ca);
      assert.equal(payments.statusCode, 308);
      assert.equal(payments.headers.location, '/api/v1/owner/commerce/sales');
    },
  );
  await context.test('paginación, búsqueda y especie nunca incluyen mascotas ajenas', async () => {
    for (let i = 0; i < 13; i++) {
      const response = await send(
        '/owner/pets',
        'POST',
        { ...input, name: `Animal ${i}`, species: 'other', speciesOther: 'Iguana' },
        ca,
        { 'idempotency-key': randomUUID() },
      );
      assert.equal(response.statusCode, 201, response.body);
    }
    const first = (await send('/owner/pets', 'GET', undefined, ca)).json(),
      second = (await send('/owner/pets?page=2', 'GET', undefined, ca)).json();
    assert.equal(first.total, 14);
    assert.equal(first.items.length, 12);
    assert.equal(second.items.length, 2);
    assert.ok(
      !first.items.some((x: { id: string }) =>
        second.items.some((y: { id: string }) => x.id === y.id),
      ),
    );
    assert.equal(
      (await send('/owner/pets?species=other&search=Animal', 'GET', undefined, ca)).json().total,
      13,
    );
    assert.equal((await send('/owner/pets?status=all', 'GET', undefined, cb)).json().total, 0);
  });
});
