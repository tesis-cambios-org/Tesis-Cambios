import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  fixtureAccount,
  cleanupAuthFixtures,
  clearRateFixtures,
} from '../../../tests/helpers/auth-fixtures.js';
import { createApp } from '../src/app.js';
import { createAuthRuntime } from '../src/modules/auth/auth.js';
import { loadEnvironment } from '../src/infrastructure/environment.js';
import { readConfig } from '../src/infrastructure/config.js';
import { AdminRepository } from '../src/modules/administration/repository.js';
import { AdminCatalog } from '../src/modules/administration/catalog.js';
import { ReportingQueries } from '../src/modules/reporting/queries.js';
import { InventoryRepository } from '../src/modules/inventory/repository.js';
import { InventoryUseCases } from '../src/modules/inventory/use-cases.js';
import { CommerceUseCases } from '../src/modules/commerce/use-cases.js';
import { reportQuerySchema, type CommerceCart } from '@el-flaco/contracts';

process.env.NODE_ENV = 'test';
loadEnvironment();
test(
  'reportes: conciliación de líneas, stock, anulaciones y permisos',
  { timeout: 180000 },
  async (ctx) => {
    const runtime = createAuthRuntime(readConfig())!,
      app = createApp({ auth: runtime, mode: 'test' });
    const admin = await fixtureAccount('administrator'),
      cashier = await fixtureAccount('cashier'),
      owner = await fixtureAccount();
    const repo = new AdminRepository(runtime.pool),
      catalog = new AdminCatalog(repo),
      reports = new ReportingQueries(repo);
    const inventoryRepo = new InventoryRepository(runtime.pool),
      inventory = new InventoryUseCases(inventoryRepo),
      commerce = new CommerceUseCases(inventoryRepo);
    const actor = { id: admin.id, role: 'administrator' as const },
      cash = { id: cashier.id, role: 'cashier' as const };
    const today: string = (
      await runtime.pool.query(
        "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text d",
      )
    ).rows[0].d;
    try {
      const cat = await catalog.save(admin.id, randomUUID(), undefined, {
        version: 0,
        reason: 'Categoría QA reportes',
        value: {
          kind: 'categories',
          code: 'qa-' + randomUUID(),
          name: 'Categoría reportes',
          active: true,
          demonstration: true,
        },
      });
      const product = await catalog.save(admin.id, randomUUID(), undefined, {
        version: 0,
        reason: 'Producto QA reportes',
        value: {
          kind: 'products',
          code: 'qa-' + randomUUID(),
          name: 'Producto reporte privado',
          active: true,
          demonstration: true,
          categoryId: cat.id,
          supplierId: null,
          unit: 'ml',
          purchasePrice: null,
          salePrice: '10.01',
          minimumStock: 1,
          expiryWarningDays: 1,
          perishable: true,
        },
      });
      await inventory.receipt(actor, randomUUID(), {
        productId: product.id,
        lotCode: 'QA-reporte',
        expiresOn: today,
        lotVersion: null,
        quantity: '2.125',
        supplierId: null,
        purchasePrice: null,
        reference: 'QA',
        reason: 'Entrada prueba reportes',
      });
      const session = await commerce.open(cash, randomUUID(), {
        opening: '20.00',
        reason: 'QA reportes',
      });
      const cart: CommerceCart = {
        appointmentCode: null,
        dispatch: null,
        lines: [{ kind: 'product', id: product.id, quantity: '0.250', prescriptionIndex: null }],
      };
      const quote = await commerce.quote(cash, cart);
      const sale = await commerce.checkout(cash, randomUUID(), {
        sessionId: session.id,
        sessionVersion: session.version,
        intentId: randomUUID(),
        cart,
        quoteHash: quote.hash,
        method: 'cash',
        received: '5.00',
        reference: '',
      });
      const query = (kind: 'inventory' | 'commerce') =>
        reportQuerySchema.parse({ kind, from: today, to: today, categoryId: cat.id });
      await ctx.test(
        'el reporte concilia el importe redondeado y el saldo de tres decimales',
        async () => {
          const stock = await reports.report(admin.id, query('inventory'));
          assert.deepEqual(stock.sections[0]!.rows[0]!.slice(2, 6), ['ml', '1.875', '1.875', '0']);
          assert.equal(stock.sections[2]!.rows[0]![5], 'Próximo a vencer');
          const sales = await reports.report(admin.id, query('commerce'));
          assert.deepEqual(sales.sections[0]!.rows, [['Productos', 'Pagada', '2.50']]);
          assert.deepEqual(sales.sections[2]!.rows[0]!.slice(1, 4), ['ml', '0.250', '2.50']);
          assert.equal(JSON.stringify(sales).includes(owner.email), false);
        },
      );
      await ctx.test(
        'anular revierte ingresos y conserva la salida física en los reportes',
        async () => {
          await commerce.void(actor, randomUUID(), sale.id, 'Anulación QA reportes');
          const sales = await reports.report(admin.id, query('commerce'));
          assert.deepEqual(sales.sections[0]!.rows, [['Productos', 'Anulada', '2.50']]);
          assert.deepEqual(sales.sections[2]!.rows, []);
          const stock = await reports.report(admin.id, query('inventory'));
          assert.equal(stock.sections[0]!.rows[0]![3], '1.875');
          assert.equal(
            stock.sections[1]!.rows.find((r) => r[2] === 'Salida por venta')?.[3],
            '-0.250',
          );
        },
      );
      await ctx.test('rangos vacíos, filtros y snapshot de lectura', async () => {
        const report = await reports.report(
          admin.id,
          reportQuerySchema.parse({
            kind: 'agenda',
            from: today,
            to: today,
            veterinarianId: randomUUID(),
          }),
        );
        assert.ok(report.sections.every((s) => s.rows.length === 0));
        const isolation = await repo.read(
          admin.id,
          async (c) => (await c.query('SHOW transaction_isolation')).rows[0].transaction_isolation,
          true,
        );
        assert.equal(isolation, 'repeatable read');
        await assert.rejects(reports.report(owner.id, query('commerce')), /acceso administrativo/u);
      });
      await ctx.test('HTTP deniega anonimato/otros roles y filtros extra', async () => {
        await clearRateFixtures();
        const url = '/api/v1/administrator/reports?kind=commerce&from=' + today + '&to=' + today;
        assert.equal((await app.inject({ url })).statusCode, 401);
        for (const account of [owner, cashier, admin]) {
          const login = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/sign-in/email',
            headers: { origin: readConfig().PUBLIC_ORIGIN, 'x-el-flaco-request': '1' },
            payload: { email: account.email, password: account.password, rememberMe: false },
          });
          assert.equal(login.statusCode, 200, login.body);
          const cookies = login.headers['set-cookie'];
          const cookie = (Array.isArray(cookies) ? cookies : [cookies ?? ''])
            .map((s) => s.split(';')[0])
            .join('; ');
          assert.equal(
            (await app.inject({ url, headers: { cookie } })).statusCode,
            account === admin ? 200 : 403,
          );
          if (account === admin)
            assert.equal(
              (await app.inject({ url: url + '&internalNotes=1', headers: { cookie } })).statusCode,
              400,
            );
        }
      });
    } finally {
      await app.close();
      await cleanupAuthFixtures();
    }
  },
);
