import { test, expect, type Page, type Browser, type BrowserContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  fixturePassword,
  clearRateFixtures,
  cleanupAuthFixtures,
  testPool,
} from '../helpers/auth-fixtures.js';
import { settleVisualState } from '../helpers/visual-state.js';
import { consultationSchema, type CatalogRecord, type Sale } from '@el-flaco/contracts';
test.use({ actionTimeout: 15000 });
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
const headers = { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' };
async function post(context: BrowserContext, path: string, body: unknown) {
  const r = await context.request.post('/api/v1' + path, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: body,
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}
async function login(page: Page, email: string, target: string) {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL(target);
}
async function setup(browser: Browser, page: Page) {
  const admin = await fixtureAccount('administrator'),
    cash = await fixtureAccount('cashier'),
    owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    stem = randomUUID().slice(0, 8),
    pet = await fixturePet(owner.id, 'Mascota de caja ' + stem);
  await login(page, admin.email, '/administracion');
  const save = async (value: unknown) =>
    (await post(page.context(), '/administrator/catalog', {
      version: 0,
      reason: 'Catálogo ficticio QA caja',
      value,
    })) as CatalogRecord;
  const category = await save({
    kind: 'categories',
    code: 'qa-cat-' + stem,
    name: 'Categoría caja ' + stem,
    active: true,
    demonstration: true,
  });
  const service = await save({
    kind: 'services',
    code: 'qa-svc-' + stem,
    name: 'Servicio caja ' + stem,
    active: true,
    demonstration: true,
    price: '130.25',
  });
  const name =
    'Producto de demostración con nombre extenso para verificar detalle y reflujo en caja ' + stem;
  const p = await save({
    kind: 'products',
    code: 'qa-prd-' + stem,
    name,
    active: true,
    demonstration: true,
    categoryId: category.id,
    supplierId: null,
    unit: 'ml',
    purchasePrice: null,
    salePrice: '10.01',
    minimumStock: 1,
    expiryWarningDays: 30,
    perishable: true,
  });
  const date = (
    await testPool.query(
      "SELECT ((clock_timestamp() AT TIME ZONE 'America/Managua')::date+30)::text d",
    )
  ).rows[0].d;
  await post(page.context(), '/administrator/inventory/receipts', {
    productId: p.id,
    lotCode: 'QA-CASH-' + stem,
    expiresOn: date,
    lotVersion: null,
    quantity: '2.125',
    supplierId: null,
    purchasePrice: null,
    reference: 'Prueba de caja ' + stem,
    reason: 'Reposición ficticia QA caja',
  });
  const vetContext = await browser.newContext(),
    vp = await vetContext.newPage();
  await login(vp, vet.email, '/veterinario');
  const appointment = randomUUID(),
    code = 'QA-CASH-' + appointment;
  await testPool.query(
    `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,$5,$6,now()-interval '3 hours',now()-interval '2 hours','confirmed','Atención ficticia de caja','normal')`,
    [appointment, code, owner.id, pet.id, service.id, vet.id],
  );
  const started = consultationSchema.parse(
    await post(vetContext, '/veterinarian/clinical/appointments/' + appointment + '/start', {
      appointmentVersion: 1,
    }),
  );
  const completed = consultationSchema.parse(
    await post(vetContext, '/veterinarian/clinical/consultations/' + started.id + '/finalize', {
      version: started.version,
      content: {
        ...started.content,
        internalNotes: 'NOTA INTERNA PRIVADA QA CAJA',
        diagnoses: [
          {
            catalogId: '20000000-0000-4000-8000-000000000001',
            certainty: 'definitive',
            detail: 'Diagnóstico privado QA',
          },
        ],
        prescription: [
          {
            medication: 'Medicamento ficticio ' + stem,
            dose: 'Indicación ficticia',
            route: 'Tópica',
            frequency: 'Según profesional',
            duration: 'Según receta',
            quantity: 1,
            unit: 'unidad clínica',
            instructions: 'Prueba, sin medicación real',
          },
        ],
      },
    }),
  );
  await post(vetContext, '/veterinarian/clinical/consultations/' + completed.id + '/pharmacy', {
    version: completed.version,
  });
  await vetContext.close();
  const cashContext = await browser.newContext(),
    cp = await cashContext.newPage();
  await login(cp, cash.email, '/caja');
  const ownerContext = await browser.newContext(),
    op = await ownerContext.newPage();
  await login(op, owner.email, '/propietario');
  return { stem, p, name, code, cp, op, cashContext, ownerContext };
}
const modal = (page: Page) => page.getByRole('dialog');
async function openCash(page: Page) {
  await page.goto('/caja');
  await page.getByRole('button', { name: 'Abrir caja', exact: true }).click();
  await modal(page).getByLabel('Saldo inicial en efectivo').fill('20.00');
  await modal(page)
    .getByLabel(/^Motivo/)
    .fill('Apertura ficticia QA');
  await modal(page).getByRole('button', { name: 'Confirmar apertura' }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Caja abierta/ })).toBeVisible();
}
async function prepareCart(page: Page, code: string, name: string, stem: string) {
  await page.goto('/caja/venta?cita=' + encodeURIComponent(code));
  await page.getByRole('button', { name: 'Recuperar atención' }).click();
  await expect(page.getByRole('heading', { name: 'Atención recuperada' })).toBeVisible();
  await page.getByLabel('Buscar producto o servicio').fill(stem);
  await page.getByRole('button', { name: 'Buscar catálogo' }).click();
  await page.getByRole('button', { name: 'Añadir ' + name, exact: true }).click();
  await page.getByLabel('Cantidad en ml').fill('0.250');
  await page.getByLabel('Línea recetada de ' + name).selectOption('0');
  await page.getByLabel('Resultado del despacho').selectOption('partial');
  await page
    .getByLabel('Motivo y comprobación del despacho')
    .fill('Cliente adquiere parte, producto y unidad revisados.');
  await page.getByRole('button', { name: 'Calcular y revisar total' }).click();
  await expect(page.getByRole('heading', { name: 'Total revisado: C$ 132.75' })).toBeVisible();
}
test('caja conectada: apertura, cobro parcial, comprobante propio, anulación y cierre', async ({
  page,
  browser,
}) => {
  test.setTimeout(360000);
  const f = await setup(browser, page),
    errors: string[] = [];
  for (const target of [page, f.cp, f.op]) target.on('pageerror', (e) => errors.push(e.message));
  await openCash(f.cp);
  await prepareCart(f.cp, f.code, f.name, f.stem);
  await f.cp.getByRole('button', { name: 'Continuar al pago' }).click();
  await modal(f.cp).getByLabel('Efectivo recibido').fill('100');
  await modal(f.cp).getByRole('button', { name: 'Confirmar cobro y entrega' }).click();
  await expect(modal(f.cp).getByRole('alert')).toContainText('insuficiente');
  await expect(modal(f.cp).getByLabel('Efectivo recibido')).toHaveValue('100');
  await modal(f.cp).getByLabel('Efectivo recibido').fill('150');
  await modal(f.cp).getByRole('button', { name: 'Confirmar cobro y entrega' }).click();
  await expect(f.cp).toHaveURL(/\/caja\/ventas\/[a-f0-9-]+$/);
  await expect(
    f.cp.getByRole('heading', { name: 'Comprobante interno', exact: true }),
  ).toBeVisible();
  const id = f.cp.url().split('/').pop()!,
    response = await f.cp.request.get('/api/v1/cashier/commerce/sales/' + id),
    sale = (await response.json()) as Sale;
  expect(sale.total).toBe('132.75');
  expect(sale.change).toBe('17.25');
  expect(
    (
      await testPool.query(
        'SELECT sum(m.delta)::text n FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE l.product_id=$1',
        [f.p.id],
      )
    ).rows[0].n,
  ).toBe('1.875');
  await expect(f.cp.getByText('NOTA INTERNA PRIVADA QA CAJA')).toHaveCount(0);
  for (const width of [1440, 390]) {
    await f.cp.setViewportSize({ width, height: 960 });
    await settleVisualState(f.cp);
    await f.cp.screenshot({
      path: `docs/evidence/phase-9/comprobante-productos-${width}.png`,
      fullPage: true,
    });
  }
  const downloadPromise = f.cp.waitForEvent('download');
  await f.cp.getByRole('button', { name: 'Descargar comprobante' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(sale.code + '.txt');
  const text = await readFile((await download.path())!, 'utf8');
  expect(text).toContain(sale.code);
  expect(text).toContain('Total: C$ 132.75');
  expect(text).toContain('Despacho declarado: Parcial');
  expect(text).not.toContain('NOTA INTERNA');
  await f.cp.emulateMedia({ media: 'print' });
  await f.cp.pdf({
    path: 'docs/evidence/phase-9/comprobante-impresion.pdf',
    format: 'A4',
    printBackground: true,
  });
  await f.cp.emulateMedia({ media: 'screen' });
  await f.op.goto('/propietario/pagos');
  await f.op.getByRole('link', { name: 'Ver comprobante' }).click();
  await expect(f.op.locator('.commerce-receipt')).toContainText(sale.code);
  await expect(f.op.getByRole('button', { name: 'Anular venta' })).toHaveCount(0);
  await page.goto('/administracion/caja/ventas/' + id);
  await page.getByRole('button', { name: 'Anular venta', exact: true }).click();
  await modal(page)
    .getByLabel(/^Motivo/)
    .fill('Anulación total ficticia con caja abierta');
  await modal(page).getByRole('button', { name: 'Confirmar anulación' }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(page.locator('.commerce-receipt')).toContainText('ANULADO');
  expect(
    (
      await testPool.query(
        'SELECT sum(m.delta)::text n FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE l.product_id=$1',
        [f.p.id],
      )
    ).rows[0].n,
  ).toBe('1.875');
  await f.cp.goto('/caja');
  await expect(f.cp.getByText('C$ 20.00', { exact: true }).first()).toBeVisible();
  await f.cp.getByRole('button', { name: 'Cerrar caja', exact: true }).click();
  await modal(f.cp).getByLabel('Efectivo contado').fill('19.00');
  await modal(f.cp).getByRole('button', { name: 'Confirmar cierre' }).click();
  await expect(modal(f.cp).getByRole('alert')).toContainText('motivo');
  await modal(f.cp)
    .getByLabel('Motivo de diferencia u observación')
    .fill('Diferencia ficticia de prueba');
  await modal(f.cp).getByRole('button', { name: 'Confirmar cierre' }).click();
  await expect(modal(f.cp)).toHaveCount(0);
  await expect(f.cp.getByRole('heading', { name: /Caja cerrada/ })).toBeVisible();
  await expect(f.cp.getByText('C$ -1.00', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  await f.cashContext.close();
  await f.ownerContext.close();
});
test('caja responsive: siete anchuras, permisos, foco, axe y texto ampliado', async ({
  page,
  browser,
}) => {
  test.setTimeout(900000);
  const f = await setup(browser, page);
  await openCash(f.cp);
  const empty = { appointmentCode: f.code, lines: [], dispatch: null };
  const initial = await post(f.cashContext, '/cashier/commerce/quote', empty);
  const cart = {
    ...empty,
    dispatch: {
      requestId: initial.request.id,
      version: initial.request.version,
      outcome: 'none',
      reason: 'Cliente no adquiere medicamentos en QA',
    },
  };
  const quote = await post(f.cashContext, '/cashier/commerce/quote', cart);
  const sessions = await f.cp.request.get('/api/v1/cashier/commerce/sessions');
  const session = (await sessions.json()).items[0];
  const sale = (await post(f.cashContext, '/cashier/commerce/sales', {
    intentId: randomUUID(),
    sessionId: session.id,
    sessionVersion: session.version,
    cart,
    quoteHash: quote.hash,
    method: 'cash',
    received: '150',
    reference: '',
  })) as Sale;
  const errors: string[] = [],
    messages: string[] = [];
  for (const target of [page, f.cp, f.op]) {
    target.on('pageerror', (e) => errors.push(e.message));
    target.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') messages.push(m.text());
    });
  }
  const views: [Page, string, string, string][] = [
    [f.cp, 'caja-apertura', '/caja', 'Apertura y cierre de caja'],
    [f.cp, 'caja-pos', '/caja/venta', 'Punto de venta'],
    [f.cp, 'caja-pendientes', '/caja/pendientes', 'Atenciones sin cobrar'],
    [f.cp, 'caja-historial', '/caja/ventas', 'Historial de ventas'],
    [f.cp, 'caja-comprobante', '/caja/ventas/' + sale.id, 'Comprobante interno'],
    [page, 'admin-cajas', '/administracion/caja', 'Apertura y cierre de caja'],
    [page, 'admin-ventas', '/administracion/caja/ventas', 'Historial de ventas'],
    [page, 'admin-comprobante', '/administracion/caja/ventas/' + sale.id, 'Comprobante interno'],
    [f.op, 'propietario-pagos', '/propietario/pagos', 'Mis pagos y comprobantes'],
    [f.op, 'propietario-comprobante', '/propietario/pagos/' + sale.id, 'Comprobante interno'],
  ];
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360])
    for (const [target, name, path, title] of views) {
      await target.setViewportSize({ width, height: 960 });
      await target.goto(path);
      await expect(
        target.getByRole('heading', { name: title, exact: true, level: 1 }),
      ).toBeVisible();
      await expect(target.getByText('Cargando tu información…', { exact: true })).toHaveCount(0);
      await settleVisualState(target);
      await expect(target.getByRole('alert')).toHaveCount(0);
      await expect(target.locator('vite-error-overlay')).toHaveCount(0);
      expect(await target.title()).toContain('El Flaco');
      expect(
        await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        name + ' ' + width,
      ).toBe(true);
      if (width === 1440 || width === 390) {
        expect(
          (
            await new AxeBuilder({ page: target })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
              .analyze()
          ).violations,
          name + ' ' + width,
        ).toEqual([]);
        await target.screenshot({
          path: `docs/evidence/phase-9/${name}-${width}.png`,
          fullPage: true,
        });
      }
    }
  await f.cp.setViewportSize({ width: 390, height: 844 });
  await f.cp.goto('/caja');
  const opener = f.cp.getByRole('button', { name: 'Cerrar caja', exact: true });
  await opener.focus();
  await f.cp.keyboard.press('Enter');
  await expect(modal(f.cp)).toBeVisible();
  expect(
    (await new AxeBuilder({ page: f.cp }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await f.cp.screenshot({ path: 'docs/evidence/phase-9/cierre-390.png', fullPage: false });
  await f.cp.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await f.cp.goto('/caja/venta');
  await f.cp.getByLabel('Buscar producto o servicio').fill(f.stem);
  await f.cp.getByRole('button', { name: 'Buscar catálogo' }).click();
  await f.cp.getByRole('button', { name: 'Añadir ' + f.name, exact: true }).click();
  await f.cp.getByLabel('Cantidad en ml').fill('0.250');
  await f.cp.getByRole('button', { name: 'Calcular y revisar total' }).click();
  await expect(f.cp.getByRole('heading', { name: 'Total revisado: C$ 2.50' })).toBeVisible();
  await f.cp.getByRole('button', { name: 'Continuar al pago' }).click();
  expect(
    (await new AxeBuilder({ page: f.cp }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await f.cp.screenshot({ path: 'docs/evidence/phase-9/pago-390.png', fullPage: false });
  await f.cp.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/administracion/caja/ventas/' + sale.id);
  await page.getByRole('button', { name: 'Anular venta', exact: true }).click();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({ path: 'docs/evidence/phase-9/anulacion-390.png', fullPage: false });
  await page.keyboard.press('Escape');
  await f.cp.setViewportSize({ width: 360, height: 900 });
  await f.cp.emulateMedia({ reducedMotion: 'reduce' });
  await f.cp.goto('/caja/ventas/' + sale.id);
  await expect(f.cp.locator('.commerce-receipt')).toContainText(sale.code);
  await settleVisualState(f.cp);
  await f.cp.addStyleTag({ content: 'html {font-size:200% !important}' });
  expect(await f.cp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await f.cp.screenshot({ path: 'docs/evidence/phase-9/texto-200-360.png', fullPage: true });
  expect(errors).toEqual([]);
  expect(messages).toEqual([]);
  await f.cashContext.close();
  await f.ownerContext.close();
});
