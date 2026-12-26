import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  cleanupAuthFixtures,
  clearRateFixtures,
  testPool,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { readConfig } from '../src/infrastructure/config.js';
import { AdminRepository } from '../src/modules/administration/repository.js';
import { AdminCatalog } from '../src/modules/administration/catalog.js';
import { AdminAccounts } from '../src/modules/administration/accounts.js';
import { AdminError } from '../src/modules/administration/repository.js';
import { ClinicalRepository } from '../src/modules/clinical/repository.js';
import { ClinicalUseCases } from '../src/modules/clinical/use-cases.js';
import {
  InventoryRepository,
  InventoryError,
  type InventoryActor,
} from '../src/modules/inventory/repository.js';
import { InventoryUseCases } from '../src/modules/inventory/use-cases.js';
import { CommerceUseCases } from '../src/modules/commerce/use-cases.js';
import { CommerceQueries } from '../src/modules/commerce/queries.js';
import {
  consultationSchema,
  checkoutSchema,
  commerceQuerySchema,
  type CommerceCart,
  type CashSession,
  type Sale,
} from '@el-flaco/contracts';
process.env.NODE_ENV = 'test';
loadEnvironment();
test(
  'caja: atomicidad, autorización, despacho independiente y conciliación',
  { timeout: 240000 },
  async (ctx) => {
    const runtime = createAuthRuntime(readConfig())!,
      app = createApp({ auth: runtime, mode: 'test', logger: { level: 'error' } });
    await clearRateFixtures();
    const admin = await fixtureAccount('administrator'),
      cash = await fixtureAccount('cashier'),
      otherCash = await fixtureAccount('cashier'),
      owner = await fixtureAccount(),
      otherOwner = await fixtureAccount(),
      vet = await fixtureVeterinarian();
    const a: InventoryActor = { id: admin.id, role: 'administrator' },
      c: InventoryActor = { id: cash.id, role: 'cashier' },
      c2: InventoryActor = { id: otherCash.id, role: 'cashier' };
    const repo = new InventoryRepository(runtime.pool),
      use = new CommerceUseCases(repo),
      queries = new CommerceQueries(repo),
      stock = new InventoryUseCases(repo),
      catalog = new AdminCatalog(new AdminRepository(runtime.pool)),
      clinical = new ClinicalUseCases(new ClinicalRepository(runtime.pool));
    const cat = await catalog.save(admin.id, randomUUID(), undefined, {
      version: 0,
      reason: 'Categoría QA caja',
      value: {
        kind: 'categories',
        code: 'qa-' + randomUUID(),
        name: 'Categoría caja QA',
        active: true,
        demonstration: true,
      },
    });
    const service = await catalog.save(admin.id, randomUUID(), undefined, {
      version: 0,
      reason: 'Servicio QA caja',
      value: {
        kind: 'services',
        code: 'qa-' + randomUUID(),
        name: 'Servicio caja QA',
        active: true,
        demonstration: true,
        price: '100.00',
      },
    });
    const pet = await fixturePet(owner.id, 'Mascota caja ' + randomUUID().slice(0, 8));
    const today = (
      await runtime.pool.query(
        "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text today,((clock_timestamp() AT TIME ZONE 'America/Managua')::date-1)::text yesterday,((clock_timestamp() AT TIME ZONE 'America/Managua')::date+1)::text tomorrow",
      )
    ).rows[0];
    const page = commerceQuerySchema.parse({});
    const empty: CommerceCart = { appointmentCode: null, lines: [], dispatch: null };
    async function product(price: string | null = '0.10') {
      return catalog.save(admin.id, randomUUID(), undefined, {
        version: 0,
        reason: 'Producto QA caja',
        value: {
          kind: 'products',
          code: 'qa-' + randomUUID(),
          name: 'Producto caja QA ' + randomUUID().slice(0, 8),
          active: true,
          demonstration: true,
          categoryId: cat.id,
          supplierId: null,
          unit: 'ml',
          purchasePrice: null,
          salePrice: price,
          minimumStock: 1,
          expiryWarningDays: 1,
          perishable: true,
        },
      });
    }
    async function receipt(id: string, qty: string, date = today.tomorrow) {
      return stock.receipt(a, randomUUID(), {
        productId: id,
        lotCode: 'QA-' + randomUUID(),
        expiresOn: date,
        lotVersion: null,
        quantity: qty,
        supplierId: null,
        purchasePrice: null,
        reference: 'Prueba de caja',
        reason: 'Entrada ficticia para QA',
      });
    }
    const balance = async (id: string) =>
      (
        await runtime.pool.query(
          'SELECT COALESCE(sum(m.delta),0)::text n FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE l.product_id=$1',
          [id],
        )
      ).rows[0].n as string;
    async function consultation(rx = false) {
      const id = randomUUID(),
        code = 'QA-CASH-' + id;
      await runtime.pool.query(
        `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,$5,$6,now()-interval '3 hours',now()-interval '2 hours','confirmed','Consulta QA caja','normal')`,
        [id, code, owner.id, pet.id, service.id, vet.id],
      );
      const started = consultationSchema.parse(await clinical.start(vet.id, id, 1, randomUUID()));
      const completed = consultationSchema.parse(
        await clinical.save(
          vet.id,
          started.id,
          {
            version: started.version,
            content: {
              ...started.content,
              internalNotes: 'NOTA PRIVADA DE QA CAJA',
              diagnoses: [
                {
                  catalogId: '20000000-0000-4000-8000-000000000001',
                  certainty: 'definitive',
                  detail: 'Diagnóstico privado',
                },
              ],
              prescription: rx
                ? [
                    {
                      medication: 'Medicamento texto clínico',
                      dose: 'Indicación profesional',
                      route: 'Tópica',
                      frequency: 'Según receta',
                      duration: 'Según receta',
                      quantity: 1,
                      unit: 'unidad clínica',
                      instructions: 'Receta original',
                    },
                  ]
                : [],
            },
          },
          randomUUID(),
          true,
        ),
      );
      const request = rx
        ? await clinical.pharmacy(vet.id, completed.id, completed.version, randomUUID())
        : null;
      return { id, code, completed, request };
    }
    let session: CashSession, session2: CashSession, sale: Sale;
    async function input(
      cart: CommerceCart,
      actor = c,
      shift = session,
      method: 'cash' | 'card' | 'transfer' = 'cash',
    ) {
      const quote = await use.quote(actor, cart);
      return checkoutSchema.parse({
        intentId: randomUUID(),
        sessionId: shift.id,
        sessionVersion: shift.version,
        cart,
        quoteHash: quote.hash,
        method,
        received: quote.total,
        reference: method === 'cash' ? '' : 'REF-QA',
      });
    }
    const conflict = (e: unknown) => e instanceof InventoryError && e.status === 409;
    try {
      await ctx.test('cada cajero abre una caja y los reintentos no duplican', async () => {
        const key = randomUUID(),
          body = { opening: '10.00', reason: 'Inicio QA' };
        const both = await Promise.all([use.open(c, key, body), use.open(c, key, body)]);
        session = both[0]!;
        assert.equal(both[0]!.id, both[1]!.id);
        assert.equal(session.expected, '10.00');
        assert.equal(session.cash, '0.00');
        await assert.rejects(use.open(c, randomUUID(), body), conflict);
        session2 = await use.open(c2, randomUUID(), { opening: '0', reason: 'Segundo cajero QA' });
        assert.notEqual(session.id, session2.id);
        assert.throws(
          () => use.open(a, randomUUID(), body),
          (e) => e instanceof InventoryError && e.status === 403,
        );
      });
      await ctx.test('roles, origen y cuerpos estrictos también se validan por HTTP', async () => {
        const login = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/sign-in/email',
          headers: {
            origin: readConfig().PUBLIC_ORIGIN,
            'content-type': 'application/json',
            'x-el-flaco-request': '1',
          },
          payload: { email: cash.email, password: cash.password, rememberMe: false },
        });
        assert.equal(login.statusCode, 200, login.body);
        const cookies = login.headers['set-cookie'];
        const cookie = (Array.isArray(cookies) ? cookies : [cookies ?? ''])
          .map((v) => v.split(';')[0])
          .join('; ');
        assert.equal((await app.inject('/api/v1/cashier/commerce/sales')).statusCode, 401);
        assert.equal(
          (await app.inject({ url: '/api/v1/administrator/commerce/sales', headers: { cookie } }))
            .statusCode,
          403,
        );
        const headers = {
          cookie,
          origin: readConfig().PUBLIC_ORIGIN,
          'x-el-flaco-request': '1',
          'idempotency-key': randomUUID(),
        };
        assert.equal(
          (
            await app.inject({
              method: 'POST',
              url: '/api/v1/cashier/commerce/sessions',
              headers: { ...headers, origin: 'https://invalid.example' },
              payload: { opening: '0', reason: 'QA' },
            })
          ).statusCode,
          403,
        );
        assert.equal(
          (
            await app.inject({
              method: 'POST',
              url: '/api/v1/cashier/commerce/sessions',
              headers,
              payload: { opening: '0', reason: 'QA', cashierId: otherCash.id },
            })
          ).statusCode,
          400,
        );
      });
      await ctx.test('precio ausente, centavos fraccionarios y pago insuficiente', async () => {
        const p = await product(null);
        const cart = {
          ...empty,
          lines: [
            { kind: 'product' as const, id: p.id, quantity: '0.050', prescriptionIndex: null },
          ],
        };
        await assert.rejects(use.quote(c, cart), conflict);
        await runtime.pool.query('UPDATE admin_product SET sale_price=0.10 WHERE id=$1', [p.id]);
        await receipt(p.id, '1');
        const pay = await input(cart);
        assert.equal(pay.received, '0.01');
        await assert.rejects(use.checkout(c, randomUUID(), { ...pay, received: '0' }), conflict);
        assert.equal(await balance(p.id), '1.000');
        sale = await use.checkout(c, randomUUID(), { ...pay, received: '1.00' });
        assert.equal(sale.change, '0.99');
        assert.equal(await balance(p.id), '0.950');
      });
      await ctx.test(
        'intento estable y claves distintas conservan un solo pago y salida',
        async () => {
          const p = await product('2.00');
          await receipt(p.id, '2');
          const pay = await input({
            ...empty,
            lines: [{ kind: 'product', id: p.id, quantity: '0.5', prescriptionIndex: null }],
          });
          const both = await Promise.all([
            use.checkout(c, randomUUID(), pay),
            use.checkout(c, randomUUID(), pay),
          ]);
          assert.equal(both[0]!.id, both[1]!.id);
          assert.equal(await balance(p.id), '1.500');
          assert.equal(
            (
              await runtime.pool.query(
                'SELECT count(*)::int n FROM commerce_payment WHERE sale_id=$1',
                [both[0]!.id],
              )
            ).rows[0].n,
            1,
          );
          await assert.rejects(use.checkout(c, randomUUID(), { ...pay, received: '3' }), conflict);
          await assert.rejects(use.checkout(c2, randomUUID(), pay), conflict);
        },
      );
      await ctx.test('precio cambiado y caja ajena se rechazan antes de movimientos', async () => {
        const p = await product('1');
        await receipt(p.id, '1');
        const pay = await input({
          ...empty,
          lines: [{ kind: 'product', id: p.id, quantity: '1', prescriptionIndex: null }],
        });
        await runtime.pool.query('UPDATE admin_product SET sale_price=2 WHERE id=$1', [p.id]);
        await assert.rejects(use.checkout(c, randomUUID(), pay), conflict);
        assert.equal(await balance(p.id), '1.000');
        const fresh = await input(pay.cart);
        await assert.rejects(
          use.checkout(c2, randomUUID(), fresh),
          (e) => e instanceof InventoryError && e.status === 404,
        );
      });
      await ctx.test(
        'venta concurrente compite por stock apto con FEFO y excluye vencidos',
        async () => {
          const p = await product('1');
          await receipt(p.id, '5', today.yesterday);
          await receipt(p.id, '0.250', today.today);
          await receipt(p.id, '0.250', today.tomorrow);
          const cart = {
            ...empty,
            lines: [
              { kind: 'product' as const, id: p.id, quantity: '0.5', prescriptionIndex: null },
            ],
          };
          const pays = [await input(cart), await input(cart, c2, session2)];
          const result = await Promise.allSettled(
            pays.map((pay, i) => use.checkout(i ? c2 : c, randomUUID(), pay)),
          );
          assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1);
          assert.equal(await balance(p.id), '5.000');
          const movements = (
            await runtime.pool.query(
              "SELECT l.expires_on::text,m.delta::text FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id JOIN inventory_operation o ON o.id=m.operation_id WHERE l.product_id=$1 AND o.kind='sale' ORDER BY l.expires_on",
              [p.id],
            )
          ).rows;
          assert.deepEqual(
            movements.map((r) => r.delta),
            ['-0.250', '-0.250'],
          );
        },
      );
      await ctx.test(
        'cobro por cita es único, con mínimo clínico y comprobante propio',
        async () => {
          const visit = await consultation(),
            cart = { ...empty, appointmentCode: visit.code };
          const p1 = await input(cart),
            p2 = await input(cart, c2, session2);
          const results = await Promise.allSettled([
            use.checkout(c, randomUUID(), p1),
            use.checkout(c2, randomUUID(), p2),
          ]);
          assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
          const result = results.find((r) => r.status === 'fulfilled');
          assert.ok(result?.status === 'fulfilled');
          const paid = result.value;
          const ownerSale = await queries.sale({ id: owner.id, role: 'owner' }, paid.id);
          assert.equal(ownerSale.total, '100.00');
          assert.ok(!JSON.stringify(ownerSale).includes('NOTA PRIVADA'));
          assert.ok(!JSON.stringify(ownerSale).includes('Diagnóstico privado'));
          await assert.rejects(
            queries.sale({ id: otherOwner.id, role: 'owner' }, paid.id),
            (e) => e instanceof InventoryError && e.status === 404,
          );
          assert.ok(!(await queries.pending(c, page)).items.some((a) => a.code === visit.code));
        },
      );
      await ctx.test('despacho parcial conserva receta y consumo clínico separado', async () => {
        const visit = await consultation(true),
          p = await product('4');
        await receipt(p.id, '3');
        const draft = await stock.createConsumption(
          { id: vet.id, role: 'veterinarian' },
          randomUUID(),
          {
            consultationId: visit.completed.id,
            consultationVersion: visit.completed.version,
            reason: 'Uso clínico QA',
            lines: [{ productId: p.id, quantity: '0.250' }],
          },
        );
        await stock.actConsumption({ id: vet.id, role: 'veterinarian' }, randomUUID(), draft.id, {
          version: draft.version,
          action: 'confirm',
        });
        const recovered = await use.quote(c, { ...empty, appointmentCode: visit.code });
        assert.ok(recovered.request);
        const cart: CommerceCart = {
          appointmentCode: visit.code,
          lines: [{ kind: 'product', id: p.id, quantity: '0.5', prescriptionIndex: 0 }],
          dispatch: {
            requestId: recovered.request.id,
            version: recovered.request.version,
            outcome: 'partial',
            reason: 'Cliente adquiere parte; unidad revisada manualmente',
          },
        };
        const paid = await use.checkout(c, randomUUID(), await input(cart));
        assert.equal(paid.total, '102.00');
        assert.equal(await balance(p.id), '2.250');
        const prescription = (
          await runtime.pool.query(
            'SELECT prescription FROM clinical_pharmacy_request WHERE id=$1',
            [recovered.request.id],
          )
        ).rows[0].prescription;
        assert.equal(prescription[0].quantity, 1);
        assert.equal(prescription[0].unit, 'unidad clínica');
        assert.equal(paid.dispatch?.outcome, 'partial');
        await assert.rejects(
          stock.reverse(a, randomUUID(), paid.inventoryOperationId, 'No retornar automáticamente'),
          conflict,
        );
      });
      await ctx.test(
        'servicios independientes y pagos exactos de tarjeta/transferencia',
        async () => {
          for (const method of ['card', 'transfer'] as const) {
            const cart: CommerceCart = {
              ...empty,
              lines: [{ kind: 'service', id: service.id, quantity: '2', prescriptionIndex: null }],
            };
            const pay = await input(cart, c, session, method);
            await assert.rejects(
              use.checkout(c, randomUUID(), { ...pay, reference: '' }),
              conflict,
            );
            const paid = await use.checkout(c, randomUUID(), pay);
            assert.equal(paid.total, '200.00');
            assert.equal(paid.change, '0.00');
          }
        },
      );
      await ctx.test(
        'anulación administrativa revierte solo el pago y conserva historia',
        async () => {
          const before = await queries.sale({ id: admin.id, role: 'administrator' }, sale.id);
          const op = before.inventoryOperationId;
          assert.throws(
            () => use.void(c, randomUUID(), sale.id, 'No autorizado'),
            (e) => e instanceof InventoryError && e.status === 403,
          );
          const key = randomUUID();
          const voided = await use.void(a, key, sale.id, 'Anulación total QA');
          assert.equal(voided.status, 'void');
          assert.equal((await use.void(a, key, sale.id, 'Anulación total QA')).id, sale.id);
          await assert.rejects(use.void(a, randomUUID(), sale.id, 'Otra vez'), conflict);
          assert.equal(
            (
              await runtime.pool.query(
                'SELECT count(*)::int n FROM inventory_operation WHERE reverses_id=$1',
                [op],
              )
            ).rows[0].n,
            0,
          );
          await runtime.pool.query(
            'UPDATE admin_catalog SET name=$2,version=version+1 WHERE id=$1',
            [before.lines[0]!.id, 'Nombre posterior de QA'],
          );
          await runtime.pool.query('UPDATE admin_product SET sale_price=99.99 WHERE id=$1', [
            before.lines[0]!.id,
          ]);
          const historical = await queries.sale({ id: admin.id, role: 'administrator' }, sale.id);
          assert.equal(historical.lines[0]!.name, before.lines[0]!.name);
          assert.equal(historical.lines[0]!.price, before.lines[0]!.price);
          assert.equal(historical.total, before.total);
        },
      );
      await ctx.test(
        'cierre exige contado, diferencia justificada y esperado vigente',
        async () => {
          const current = (await queries.sessions(c, page)).items.find((s) => s.id === session.id)!;
          await assert.rejects(
            use.close(c, randomUUID(), session.id, {
              version: current.version,
              expected: '0',
              counted: current.expected,
              reason: '',
            }),
            conflict,
          );
          await assert.rejects(
            use.close(c, randomUUID(), session.id, {
              version: current.version,
              expected: current.expected,
              counted: '0',
              reason: '',
            }),
            conflict,
          );
          const closed = await use.close(c, randomUUID(), session.id, {
            version: current.version,
            expected: current.expected,
            counted: current.expected,
            reason: '',
          });
          assert.equal(closed.difference, '0.00');
          assert.equal(closed.card, '200.00');
          assert.equal(closed.transfer, '200.00');
          const paid = (await queries.sales({ id: cash.id, role: 'cashier' }, page)).items.find(
            (s) => s.status === 'paid',
          )!;
          await assert.rejects(use.void(a, randomUUID(), paid.id, 'Caja cerrada'), conflict);
          const pay = await input({
            ...empty,
            lines: [{ kind: 'service', id: service.id, quantity: '1', prescriptionIndex: null }],
          });
          await assert.rejects(use.checkout(c, randomUUID(), pay), conflict);
        },
      );
      await ctx.test(
        'DB impide reescribir pagos, detalles y cierres o repetir intento',
        async () => {
          for (const sql of [
            'UPDATE commerce_payment SET received=received+1 WHERE sale_id=$1',
            'UPDATE commerce_line SET price=price+1 WHERE sale_id=$1',
            'UPDATE commerce_sale SET total=total+1 WHERE id=$1',
          ])
            await assert.rejects(runtime.pool.query(sql, [sale.id]));
          await assert.rejects(
            runtime.pool.query('UPDATE commerce_session SET opening=opening+1 WHERE id=$1', [
              session.id,
            ]),
          );
          assert.equal(
            (
              await runtime.pool.query('SELECT count(*)::int n FROM commerce_sale WHERE id=$1', [
                sale.id,
              ])
            ).rows[0].n,
            1,
          );
        },
      );
      await ctx.test(
        'venta, consumo y ajuste concurrentes no gastan la misma existencia',
        async () => {
          const p = await product('3'),
            entry = await receipt(p.id, '0.500'),
            visit = await consultation();
          const draft = await stock.createConsumption(
            { id: vet.id, role: 'veterinarian' },
            randomUUID(),
            {
              consultationId: visit.completed.id,
              consultationVersion: visit.completed.version,
              reason: 'Consumo concurrente ficticio',
              lines: [{ productId: p.id, quantity: '0.500' }],
            },
          );
          const pay = await input(
            {
              ...empty,
              lines: [{ kind: 'product', id: p.id, quantity: '0.500', prescriptionIndex: null }],
            },
            c2,
            session2,
          );
          const lotId = entry.lines[0]!.lotId,
            version = (
              await runtime.pool.query('SELECT version FROM inventory_lot WHERE id=$1', [lotId])
            ).rows[0].version;
          const results = await Promise.allSettled([
            use.checkout(c2, randomUUID(), pay),
            stock.actConsumption({ id: vet.id, role: 'veterinarian' }, randomUUID(), draft.id, {
              version: draft.version,
              action: 'confirm',
            }),
            stock.adjust(a, randomUUID(), lotId, {
              version,
              direction: 'out',
              quantity: '0.500',
              cause: 'count_correction',
              reason: 'Ajuste concurrente ficticio',
            }),
          ]);
          assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
          assert.equal(await balance(p.id), '0.000');
        },
      );
      await ctx.test(
        'bloquear un lote revierte la venta completa sin pago ni evento huérfano',
        async () => {
          const p = await product('3'),
            entry = await receipt(p.id, '1'),
            lotId = entry.lines[0]!.lotId;
          const pay = await input(
            {
              ...empty,
              lines: [{ kind: 'product', id: p.id, quantity: '0.500', prescriptionIndex: null }],
            },
            c2,
            session2,
          );
          const version = (
            await runtime.pool.query('SELECT version FROM inventory_lot WHERE id=$1', [lotId])
          ).rows[0].version;
          await stock.lotStatus(a, randomUUID(), lotId, {
            version,
            blocked: true,
            reason: 'Lote bloqueado QA',
          });
          const before = (
            await runtime.pool.query(
              "SELECT count(*)::int n FROM inventory_operation WHERE actor_id=$1 AND kind='sale'",
              [c2.id],
            )
          ).rows[0].n;
          await assert.rejects(use.checkout(c2, randomUUID(), pay), conflict);
          assert.equal(
            (
              await runtime.pool.query(
                'SELECT count(*)::int n FROM commerce_sale WHERE intent_id=$1',
                [pay.intentId],
              )
            ).rows[0].n,
            0,
          );
          assert.equal(
            (
              await runtime.pool.query(
                "SELECT count(*)::int n FROM inventory_operation WHERE actor_id=$1 AND kind='sale'",
                [c2.id],
              )
            ).rows[0].n,
            before,
          );
          assert.equal(await balance(p.id), '1.000');
        },
      );
      await ctx.test(
        'cierre contra cobro serializa el esperado sin perder operaciones',
        async () => {
          const shift = await use.open(c, randomUUID(), {
            opening: '0',
            reason: 'Carrera cierre QA',
          });
          const pay = await input(
            {
              ...empty,
              lines: [{ kind: 'service', id: service.id, quantity: '1', prescriptionIndex: null }],
            },
            c,
            shift,
          );
          const results = await Promise.allSettled([
            use.checkout(c, randomUUID(), pay),
            use.close(c, randomUUID(), shift.id, {
              version: shift.version,
              expected: '0.00',
              counted: '0.00',
              reason: '',
            }),
          ]);
          assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
          const actual = (await queries.sessions(c, page)).items.find((s) => s.id === shift.id)!;
          if (actual.closedAt) {
            assert.equal(actual.expected, '0.00');
            assert.equal(
              (
                await runtime.pool.query(
                  'SELECT count(*)::int n FROM commerce_sale WHERE session_id=$1',
                  [shift.id],
                )
              ).rows[0].n,
              0,
            );
          } else assert.equal(actual.expected, '100.00');
        },
      );
      await ctx.test(
        'el límite de efectivo permite conciliar y exige cerrar antes de superarlo',
        async () => {
          const user = await fixtureAccount('cashier'),
            actor: InventoryActor = { id: user.id, role: 'cashier' };
          const shift = await use.open(actor, randomUUID(), {
            opening: '99999999.99',
            reason: 'Límite técnico QA',
          });
          const pay = await input(
            {
              ...empty,
              lines: [{ kind: 'service', id: service.id, quantity: '1', prescriptionIndex: null }],
            },
            actor,
            shift,
          );
          await assert.rejects(use.checkout(actor, randomUUID(), pay), conflict);
          assert.equal(
            (
              await runtime.pool.query(
                'SELECT count(*)::int n FROM commerce_sale WHERE session_id=$1',
                [shift.id],
              )
            ).rows[0].n,
            0,
          );
          const closed = await use.close(actor, randomUUID(), shift.id, {
            version: shift.version,
            expected: shift.expected,
            counted: shift.expected,
            reason: '',
          });
          assert.equal(closed.difference, '0.00');
        },
      );
      await ctx.test('administración no retira acceso al cajero con caja abierta', async () => {
        const row = (
          await runtime.pool.query('SELECT "profileVersion" version FROM auth_user WHERE id=$1', [
            otherCash.id,
          ])
        ).rows[0];
        await assert.rejects(
          new AdminAccounts(new AdminRepository(runtime.pool)).save(
            admin.id,
            randomUUID(),
            otherCash.id,
            {
              version: row.version,
              firstName: 'Ana',
              lastName: 'Prueba Navegador',
              phone: '88880000',
              birthDate: '1990-01-01',
              role: 'cashier',
              active: false,
              reason: 'Intento ficticio de desactivación',
            },
          ),
          (e) => e instanceof AdminError && e.status === 409,
        );
        assert.equal(
          (await runtime.pool.query('SELECT active FROM auth_user WHERE id=$1', [otherCash.id]))
            .rows[0].active,
          true,
        );
      });
      await ctx.test(
        'DB rechaza una reversión de pago sin cambiar el estado de venta',
        async () => {
          const pay = await input(
            {
              ...empty,
              lines: [{ kind: 'service', id: service.id, quantity: '1', prescriptionIndex: null }],
            },
            c2,
            session2,
          );
          const paid = await use.checkout(c2, randomUUID(), pay);
          await assert.rejects(
            runtime.pool.query(
              'INSERT INTO commerce_void(sale_id,actor_id,reason) VALUES($1,$2,$3)',
              [paid.id, admin.id, 'Registro incompleto de prueba'],
            ),
          );
          assert.equal(
            (await queries.sale({ id: admin.id, role: 'administrator' }, paid.id)).status,
            'paid',
          );
          assert.equal(
            (
              await runtime.pool.query(
                'SELECT count(*)::int n FROM commerce_void WHERE sale_id=$1',
                [paid.id],
              )
            ).rows[0].n,
            0,
          );
        },
      );
    } finally {
      await cleanupAuthFixtures();
      await app.close();
      await testPool.end();
    }
  },
);
