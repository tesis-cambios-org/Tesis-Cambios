import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  cleanupAuthFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { readConfig } from '../src/infrastructure/config.js';
import { AdminRepository } from '../src/modules/administration/repository.js';
import { AdminCatalog } from '../src/modules/administration/catalog.js';
import { ClinicalRepository } from '../src/modules/clinical/repository.js';
import { ClinicalUseCases } from '../src/modules/clinical/use-cases.js';
import {
  InventoryRepository,
  type InventoryActor,
  InventoryError,
} from '../src/modules/inventory/repository.js';
import { InventoryUseCases } from '../src/modules/inventory/use-cases.js';
import { InventoryQueries } from '../src/modules/inventory/queries.js';
import {
  consultationSchema,
  inventoryQuantitySchema,
  quantityToMillis,
  millisToQuantity,
  inventoryQuerySchema,
  type StockLot,
  type Consumption,
} from '@el-flaco/contracts';
process.env.NODE_ENV = 'test';
loadEnvironment();
const config = readConfig();
test(
  'inventario: decimales, lotes aptos, FEFO, consumo único y correcciones conservadas',
  { timeout: 180000 },
  async (ctx) => {
    const runtime = createAuthRuntime(config)!,
      app = createApp({ auth: runtime, mode: 'test', logger: { level: 'error' } });
    const admin = await fixtureAccount('administrator'),
      vet = await fixtureVeterinarian(),
      otherVet = await fixtureVeterinarian(),
      owner = await fixtureAccount(),
      cashier = await fixtureAccount('cashier');
    const a: InventoryActor = { id: admin.id, role: 'administrator' },
      v: InventoryActor = { id: vet.id, role: 'veterinarian' };
    const repo = new InventoryRepository(runtime.pool),
      use = new InventoryUseCases(repo),
      queries = new InventoryQueries(repo),
      catalog = new AdminCatalog(new AdminRepository(runtime.pool));
    const pet = await fixturePet(owner.id, 'Mascota inventario ' + randomUUID().slice(0, 8));
    const category = await catalog.save(admin.id, randomUUID(), undefined, {
      version: 0,
      reason: 'Categoría de QA inventario',
      value: {
        kind: 'categories',
        code: 'qa-' + randomUUID(),
        name: 'Categoría de QA inventario',
        active: true,
        demonstration: true,
      },
    });
    const dates = (
      await runtime.pool.query(
        "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text today,((clock_timestamp() AT TIME ZONE 'America/Managua')::date-1)::text yesterday,((clock_timestamp() AT TIME ZONE 'America/Managua')::date+1)::text tomorrow",
      )
    ).rows[0];
    const page = inventoryQuerySchema.parse({ status: 'all' });
    let n = 1;
    async function send(
      path: string,
      cookie = '',
      body?: unknown,
      key = randomUUID(),
      origin = config.PUBLIC_ORIGIN,
    ) {
      return app.inject({
        url: '/api/v1' + path,
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          cookie,
          origin,
          'x-el-flaco-request': '1',
          'idempotency-key': key,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
        remoteAddress: `127.8.${Math.floor(n / 240)}.${(n++ % 240) + 1}`,
      });
    }
    async function login(user: typeof admin) {
      const r = await send('/auth/sign-in/email', '', {
        email: user.email,
        password: user.password,
        rememberMe: false,
      });
      assert.equal(r.statusCode, 200, r.body);
      const cookies = r.headers['set-cookie'];
      return (Array.isArray(cookies) ? cookies : [cookies ?? ''])
        .map((c) => c.split(';')[0])
        .join('; ');
    }
    const ac = await login(admin),
      vc = await login(vet),
      oc = await login(owner),
      cash = await login(cashier);
    async function makeProduct(perishable = true) {
      return catalog.save(admin.id, randomUUID(), undefined, {
        version: 0,
        reason: 'Producto de QA inventario',
        value: {
          kind: 'products',
          code: 'qa-' + randomUUID(),
          name: 'Insumo QA ' + randomUUID().slice(0, 8),
          active: true,
          demonstration: true,
          categoryId: category.id,
          supplierId: null,
          unit: 'ml',
          purchasePrice: null,
          salePrice: null,
          minimumStock: 1,
          expiryWarningDays: 0,
          perishable,
        },
      });
    }
    async function receive(
      productId: string,
      quantity: string,
      expiresOn: string | null = dates.today,
      lotCode = 'QA-' + randomUUID(),
      lotVersion: number | null = null,
      key = randomUUID(),
    ) {
      return use.receipt(a, key, {
        productId,
        lotCode,
        lotVersion,
        expiresOn,
        quantity,
        supplierId: null,
        purchasePrice: null,
        reference: 'Referencia ficticia',
        reason: 'Reposición ficticia de QA',
      });
    }
    async function lots(productId: string) {
      return (await queries.lots(a, { ...page, productId })).items;
    }
    async function stock(productId: string) {
      return (await queries.products(a, { ...page, productId })).items[0]!;
    }
    async function consultation() {
      const appointment = randomUUID();
      await runtime.pool.query(
        `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,now()-interval '3 hours',now()-interval '2 hours','confirmed','Consulta ficticia de inventario','normal')`,
        [appointment, 'QA-INV-' + appointment, owner.id, pet.id, vet.id],
      );
      return consultationSchema.parse(
        await new ClinicalUseCases(new ClinicalRepository(runtime.pool)).start(
          vet.id,
          appointment,
          1,
          randomUUID(),
        ),
      );
    }
    async function prepare(productId: string, quantity: string) {
      const c = await consultation();
      return use.createConsumption(v, randomUUID(), {
        consultationId: c.id,
        consultationVersion: c.version,
        reason: 'Consumo efectivo de QA',
        lines: [{ productId, quantity }],
      });
    }
    async function confirm(c: Consumption, key = randomUUID()) {
      return use.actConsumption(v, key, c.id, { version: c.version, action: 'confirm' });
    }
    const conflict = (fn: () => Promise<unknown>) =>
      assert.rejects(fn, (e) => e instanceof InventoryError && e.status === 409);
    try {
      await ctx.test('cantidades exactas y límites: sin redondeo de cliente', () => {
        assert.equal(millisToQuantity(quantityToMillis('0.1') + quantityToMillis('0.2')), '0.300');
        assert.equal(inventoryQuantitySchema.parse('0.001'), '0.001');
        for (const invalid of ['0', '-1', '1.0001', '1e3', '1,2', '01', '1000000.001'])
          assert.equal(inventoryQuantitySchema.safeParse(invalid).success, false, invalid);
      });
      await ctx.test('sesión, cuatro roles, origen y cuerpos estrictos', async () => {
        assert.equal((await send('/administrator/inventory/products')).statusCode, 401);
        assert.equal((await send('/administrator/inventory/products', oc)).statusCode, 403);
        assert.equal((await send('/administrator/inventory/products', vc)).statusCode, 403);
        assert.equal((await send('/cashier/inventory/products', cash)).statusCode, 200);
        assert.equal((await send('/cashier/inventory/operations', cash)).statusCode, 404);
        assert.equal(
          (
            await send(
              '/administrator/inventory/receipts',
              ac,
              {},
              randomUUID(),
              'https://example.invalid',
            )
          ).statusCode,
          403,
        );
        assert.equal(
          (await send('/administrator/inventory/receipts', ac, { role: 'administrator' }))
            .statusCode,
          400,
        );
      });
      await ctx.test(
        'reposición concurrente idempotente, tres decimales y versión del lote',
        async () => {
          const p = await makeProduct(),
            key = randomUUID(),
            code = 'QA-' + randomUUID();
          await conflict(() => receive(p.id, '1', null));
          const result = await Promise.all([
            receive(p.id, '0.1', dates.today, code, null, key),
            receive(p.id, '0.1', dates.today, code, null, key),
          ]);
          assert.equal(result[0].id, result[1].id);
          assert.equal((await stock(p.id)).available, '0.100');
          const l = (await lots(p.id))[0]!;
          await conflict(() => receive(p.id, '0.2', dates.today, code));
          await receive(p.id, '0.2', dates.today, code, l.version);
          assert.equal((await stock(p.id)).physical, '0.300');
          await conflict(() => receive(p.id, '0.2', dates.today, code, l.version));
          assert.equal((await stock(p.id)).physical, '0.300');
          await conflict(() => receive(p.id, '0.2', dates.today, code, null, key));
        },
      );
      await ctx.test(
        'FEFO usa fecha actual inclusive y conserva vencidos fuera de disponibilidad',
        async () => {
          const p = await makeProduct();
          await receive(p.id, '2', dates.yesterday);
          await receive(p.id, '0.250', dates.today);
          await receive(p.id, '0.500', dates.tomorrow);
          const before = await stock(p.id);
          assert.equal(before.available, '0.750');
          assert.equal(before.expired, '2.000');
          assert.equal(before.expiring, true);
          const draft = await prepare(p.id, '0.500');
          assert.equal((await stock(p.id)).available, '0.750');
          const done = await confirm(draft);
          assert.equal(done.status, 'confirmed');
          const movements = (await queries.operations(a, { ...page, productId: p.id })).items.find(
            (o) => o.id === done.operationId,
          )!;
          assert.deepEqual(
            movements.lines.map((l) => [l.expiresOn, l.delta]),
            [
              [dates.today, '-0.250'],
              [dates.tomorrow, '-0.250'],
            ],
          );
          assert.equal((await stock(p.id)).available, '0.250');
          assert.equal((await stock(p.id)).physical, '2.250');
        },
      );
      await ctx.test(
        'confirmación única aun con claves distintas; carreras no producen negativos',
        async () => {
          const p = await makeProduct(false);
          await receive(p.id, '1', null);
          const draft = await prepare(p.id, '0.750'),
            other = await prepare(p.id, '0.750');
          const results = await Promise.allSettled([
            confirm(draft),
            confirm(draft),
            confirm(other),
          ]);
          assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
          for (const r of results)
            if (r.status === 'rejected')
              assert.ok(r.reason instanceof InventoryError && r.reason.status === 409);
          assert.equal((await stock(p.id)).available, '0.250');
          const items = (await queries.consumptions(v, page)).items;
          assert.equal(
            items.filter((c) => [draft.id, other.id].includes(c.id) && c.status === 'confirmed')
              .length,
            1,
          );
        },
      );
      await ctx.test('bloqueo, ajustes, saldo insuficiente, cancelación y versiones', async () => {
        const p = await makeProduct();
        await receive(p.id, '0.500');
        let l = (await lots(p.id))[0]!;
        const draft = await prepare(p.id, '0.250');
        await use.lotStatus(a, randomUUID(), l.id, {
          version: l.version,
          blocked: true,
          reason: 'Cuarentena ficticia',
        });
        await conflict(() => confirm(draft));
        assert.equal((await stock(p.id)).available, '0');
        await conflict(() =>
          use.adjust(a, randomUUID(), l.id, {
            version: l.version,
            direction: 'out',
            quantity: '0.001',
            cause: 'loss',
            reason: 'Versión antigua',
          }),
        );
        l = (await lots(p.id))[0]!;
        await conflict(() =>
          use.adjust(a, randomUUID(), l.id, {
            version: l.version,
            direction: 'out',
            quantity: '0.501',
            cause: 'loss',
            reason: 'Salida excesiva',
          }),
        );
        assert.equal((await lots(p.id))[0]!.version, l.version);
        await use.adjust(a, randomUUID(), l.id, {
          version: l.version,
          direction: 'in',
          quantity: '0.125',
          cause: 'count_correction',
          reason: 'Conteo físico ficticio',
        });
        l = (await lots(p.id))[0]!;
        assert.equal(l.quantity, '0.625');
        await conflict(() =>
          use.adjust(a, randomUUID(), l.id, {
            version: l.version,
            direction: 'out',
            quantity: '0.125',
            cause: 'expired',
            reason: 'No ha vencido',
          }),
        );
        await use.actConsumption(v, randomUUID(), draft.id, {
          version: draft.version,
          action: 'cancel',
        });
        await conflict(() => confirm(draft));
        assert.equal((await lots(p.id))[0]!.quantity, '0.625');
      });
      await ctx.test('reversión completa ligada al original, sin borrar ni duplicar', async () => {
        const p = await makeProduct(false),
          receipt = await receive(p.id, '1', null),
          draft = await prepare(p.id, '0.500'),
          done = await confirm(draft);
        await conflict(() => use.reverse(a, randomUUID(), receipt.id, 'No hay saldo suficiente'));
        const reversed = await use.reverse(
          a,
          randomUUID(),
          done.operationId!,
          'Corrección ficticia del consumo',
        );
        assert.equal(reversed.reversesId, done.operationId);
        assert.equal((await stock(p.id)).physical, '1.000');
        await conflict(() => use.reverse(a, randomUUID(), done.operationId!, 'Otra reversión'));
        assert.equal(
          (await queries.consumptions(v, { ...page, consultationId: done.consultationId }))
            .items[0]!.reversed,
          true,
        );
        const oldName = receipt.lines[0]!.productName;
        await catalog.save(admin.id, randomUUID(), p.id, {
          version: p.version,
          reason: 'Cambio de nombre de QA',
          value: { ...p.value, name: 'Nombre nuevo conservando historia' },
        });
        assert.equal(
          (await queries.operations(a, { ...page, productId: p.id })).items.find(
            (o) => o.id === receipt.id,
          )!.lines[0]!.productName,
          oldName,
        );
        const expiredProduct = await makeProduct();
        await receive(expiredProduct.id, '1', dates.yesterday);
        const expiredLot = (await lots(expiredProduct.id))[0]!;
        const removal = await use.adjust(a, randomUUID(), expiredLot.id, {
          version: expiredLot.version,
          direction: 'out',
          quantity: '1',
          cause: 'expired',
          reason: 'Baja ficticia por vencimiento',
        });
        await use.reverse(
          a,
          randomUUID(),
          removal.id,
          'Corrección de baja ficticia, sin habilitar lote vencido',
        );
        assert.equal((await stock(expiredProduct.id)).physical, '1.000');
        assert.equal((await stock(expiredProduct.id)).available, '0');
        assert.equal((await stock(expiredProduct.id)).expired, '1.000');
      });
      await ctx.test(
        'historia y saldos protegidos también por restricciones de PostgreSQL',
        async () => {
          const p = await makeProduct(false),
            receipt = await receive(p.id, '0.100', null),
            l = (await lots(p.id))[0]!;
          await assert.rejects(
            () =>
              runtime.pool.query('UPDATE inventory_operation SET reason=$2 WHERE id=$1', [
                receipt.id,
                'Reescritura',
              ]),
            (e) => !!e && typeof e === 'object' && 'code' in e && e.code === '23514',
          );
          await assert.rejects(
            () =>
              runtime.pool.query('UPDATE inventory_lot SET expires_on=current_date WHERE id=$1', [
                l.id,
              ]),
            (e) => !!e && typeof e === 'object' && 'code' in e && e.code === '23514',
          );
          await assert.rejects(
            () =>
              runtime.pool.query('UPDATE inventory_movement SET delta=2 WHERE operation_id=$1', [
                receipt.id,
              ]),
            (e) => !!e && typeof e === 'object' && 'code' in e && e.code === '23514',
          );
          await assert.rejects(
            () =>
              runtime.pool.query(
                'INSERT INTO inventory_movement(id,operation_id,lot_id,delta,product_code,product_name,unit) VALUES($1,$2,$3,-1,$4,$5,$6)',
                [randomUUID(), receipt.id, l.id, 'QA', 'QA', 'ml'],
              ),
            (e) => !!e && typeof e === 'object' && 'code' in e && e.code === '23514',
          );
          assert.equal((await stock(p.id)).physical, '0.100');
          assert.equal(l.unit, 'ml');
        },
      );
      await ctx.test(
        'consumo ajeno rechazado y solicitudes de farmacia sin expediente completo',
        async () => {
          const p = await makeProduct(false),
            c = await consultation();
          await assert.rejects(
            () =>
              use.createConsumption({ id: otherVet.id, role: 'veterinarian' }, randomUUID(), {
                consultationId: c.id,
                consultationVersion: c.version,
                reason: 'Intento ajeno',
                lines: [{ productId: p.id, quantity: '1' }],
              }),
            (e) => e instanceof InventoryError && e.status === 404,
          );
          const clinical = new ClinicalUseCases(new ClinicalRepository(runtime.pool));
          const final = await clinical.save(
            vet.id,
            c.id,
            {
              version: c.version,
              content: {
                ...c.content,
                internalNotes: 'NOTA PRIVADA NO EXPONER',
                diagnoses: [
                  {
                    catalogId: '20000000-0000-4000-8000-000000000001',
                    certainty: 'definitive',
                    detail: 'Diagnóstico privado',
                  },
                ],
                prescription: [
                  {
                    medication: 'Medicamento ficticio',
                    dose: 'Indicación profesional ficticia',
                    route: 'Registrada por médico',
                    frequency: 'Indicación ficticia',
                    duration: 'Indicación ficticia',
                    quantity: 1,
                    unit: 'unidad',
                    instructions: 'Solo prueba',
                  },
                ],
              },
            },
            randomUUID(),
            true,
          );
          await clinical.pharmacy(vet.id, final.id, final.version, randomUUID());
          const response = await send(
            '/cashier/inventory/pharmacy?q=' + encodeURIComponent(c.code),
            cash,
          );
          assert.equal(response.statusCode, 200, response.body);
          assert.equal(response.json().items.length, 1);
          assert.equal(response.body.includes('NOTA PRIVADA'), false);
          assert.equal(response.body.includes('Diagnóstico privado'), false);
          assert.equal(response.json().items[0].prescription[0].medication, 'Medicamento ficticio');
          const other = await queries.pharmacy(
            { id: otherVet.id, role: 'veterinarian' },
            { ...page, q: c.code },
          );
          assert.equal(other.total, 0);
          assert.equal((await send('/administrator/inventory/pharmacy', ac)).statusCode, 404);
        },
      );
      await ctx.test(
        'alertas configuradas, productos inactivos y clasificación de lote conservada',
        async () => {
          const p = await makeProduct();
          await receive(p.id, '0.001');
          const before = await stock(p.id);
          assert.equal(before.low, true);
          assert.equal(before.out, false);
          assert.equal(before.expiring, true);
          const l: StockLot = (await lots(p.id))[0]!;
          assert.equal(l.expired, false);
          if (p.value.kind !== 'products') throw new Error('wrong fixture');
          const productValue = p.value;
          await assert.rejects(() =>
            catalog.save(admin.id, randomUUID(), p.id, {
              version: p.version,
              reason: 'Intento de reclasificar lote',
              value: { ...productValue, perishable: false },
            }),
          );
          await catalog.save(admin.id, randomUUID(), p.id, {
            version: p.version,
            reason: 'Desactivación de QA',
            value: { ...p.value, active: false },
          });
          assert.equal((await stock(p.id)).physical, '0.001');
          assert.equal((await stock(p.id)).available, '0');
          assert.equal((await lots(p.id))[0]!.productActive, false);
          await conflict(() => receive(p.id, '1'));
        },
      );
    } finally {
      await app.close();
      await cleanupAuthFixtures();
      await testPool.end();
    }
  },
);
