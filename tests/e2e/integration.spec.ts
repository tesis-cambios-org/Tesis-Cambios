import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  bookingSchema,
  catalogRecordSchema,
  cashSessionSchema,
  commerceQuoteSchema,
  consumptionSchema,
  consultationSchema,
  feedbackRecordSchema,
  reportSchema,
  saleSchema,
} from '@el-flaco/contracts';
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

test.use({ actionTimeout: 15000 });
const headers = { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' };
async function post(context: BrowserContext, path: string, data: unknown, key = randomUUID()) {
  const response = await context.request.post('/api/v1' + path, {
    headers: { ...headers, 'Idempotency-Key': key },
    data,
  });
  expect([200, 201], await response.text()).toContain(response.status());
  return response.json() as Promise<unknown>;
}
async function login(context: BrowserContext, email: string) {
  const response = await context.request.post('/api/v1/auth/sign-in/email', {
    headers,
    data: { email, password: fixturePassword, rememberMe: false },
  });
  expect(response.status(), await response.text()).toBe(200);
}
const contexts: BrowserContext[] = [];
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => {
  for (const context of contexts) await context.close();
  await cleanupAuthFixtures();
});

test('una atención integrada: reserva, clínica, consumo, cobro, publicación y supervisión', async ({
  browser,
}) => {
  test.setTimeout(300000);
  await mkdir('docs/evidence/phase-11', { recursive: true });
  const owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    cash = await fixtureAccount('cashier'),
    admin = await fixtureAccount('administrator'),
    stranger = await fixtureAccount(),
    pet = await fixturePet(owner.id, 'Paciente de integración fase once');
  const accounts = [owner, vet, cash, admin, stranger];
  const pages: Page[] = [];
  const errors: string[] = [];
  for (const account of accounts) {
    const context = await browser.newContext();
    contexts.push(context);
    await login(context, account.email);
    const page = await context.newPage();
    pages.push(page);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (['warning', 'error'].includes(message.type())) errors.push(message.text());
    });
  }
  const [op, vp, cp, ap, other] = pages as [Page, Page, Page, Page, Page];
  const save = async (value: unknown) =>
    catalogRecordSchema.parse(
      await post(ap.context(), '/administrator/catalog', {
        version: 0,
        reason: 'Catálogo ficticio de integración',
        value,
      }),
    );
  const stem = randomUUID().slice(0, 8);
  const service = await save({
    kind: 'services',
    name: 'Atención integral ' + stem,
    code: 'qa-' + stem,
    active: true,
    demonstration: true,
    price: '100.00',
  });
  const disease = await save({
    kind: 'diagnoses',
    name: 'Enfermedad de integración ' + stem,
    code: 'qa-' + stem,
    active: true,
    demonstration: true,
  });
  const category = await save({
    kind: 'categories',
    name: 'Medicamentos integración ' + stem,
    code: 'qa-' + stem,
    active: true,
    demonstration: true,
  });
  const product = await save({
    kind: 'products',
    name: 'Medicamento ficticio ' + stem,
    code: 'qa-' + stem,
    active: true,
    demonstration: true,
    categoryId: category.id,
    supplierId: null,
    unit: 'unidad',
    purchasePrice: null,
    salePrice: '10.00',
    minimumStock: 1,
    expiryWarningDays: 30,
    perishable: false,
  });
  // Isolated fixture assignment, never an institutional veterinarian or timetable.
  await testPool.query('INSERT INTO agenda_vet_service(veterinarian_id,service_id) VALUES($1,$2)', [
    vet.id,
    service.id,
  ]);
  await post(ap.context(), '/administrator/inventory/receipts', {
    productId: product.id,
    lotCode: 'QA-' + stem,
    expiresOn: null,
    lotVersion: null,
    quantity: '3.000',
    supplierId: null,
    purchasePrice: null,
    reference: 'QA integración',
    reason: 'Entrada ficticia',
  });
  const physical = async () =>
    (
      await testPool.query<{ quantity: string }>(
        'SELECT sum(m.delta)::text quantity FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE l.product_id=$1',
        [product.id],
      )
    ).rows[0]!.quantity;
  const date = new Date(Date.now() + 7 * 86400000);
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
  const booking = bookingSchema.parse(
    await post(op.context(), '/owner/appointments', {
      petId: pet.id,
      serviceId: service.id,
      veterinarianId: vet.id,
      date: date.toISOString().slice(0, 10),
      hour: 8,
      reason: 'Motivo privado de integración',
      observations: '',
      urgency: 'normal',
    }),
  );
  await vp.goto('/veterinario/citas/' + booking.id);
  await vp.getByRole('button', { name: 'Confirmar cita', exact: true }).click();
  await vp.getByRole('button', { name: 'Guardar cambio', exact: true }).click();
  await expect(vp.getByText('Confirmada', { exact: true })).toBeVisible();
  await op.goto('/propietario/citas/' + booking.id);
  await expect(op.getByText('Confirmada', { exact: true })).toBeVisible();
  // Time passage is simulated only on this known _test appointment; system time is unchanged.
  await testPool.query(
    "UPDATE agenda_appointment SET starts_at=now()-interval '30 minutes',ends_at=now()+interval '30 minutes' WHERE id=$1",
    [booking.id],
  );
  await vp.reload();
  await vp.getByRole('button', { name: 'Iniciar consulta', exact: true }).click();
  await expect(vp).toHaveURL(/\/veterinario\/consultas\//);
  const consultationId = vp.url().split('/').pop()!;
  await vp.getByLabel('Notas internas (privadas)').fill('NOTA PRIVADA INTEGRACIÓN ' + stem);
  await vp.getByRole('button', { name: 'Añadir diagnóstico', exact: true }).click();
  await vp.getByLabel('Diagnóstico 1', { exact: true }).selectOption(disease.id);
  await vp.getByLabel('Detalle diagnóstico 1').fill('Detalle privado del profesional');
  await vp.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await expect(vp.getByText('Operación registrada.', { exact: false })).toBeVisible();
  const draftResponse = await vp.request.get(
    '/api/v1/veterinarian/clinical/consultations/' + consultationId,
  );
  const draft = consultationSchema.parse(await draftResponse.json());
  const pending = consumptionSchema.parse(
    await post(vp.context(), '/veterinarian/inventory/consumptions', {
      consultationId,
      consultationVersion: draft.version,
      reason: 'Uso efectivo de prueba separado de venta',
      lines: [{ productId: product.id, quantity: '0.250' }],
    }),
  );
  expect(await physical()).toBe('3.000');
  const consumptionKey = randomUUID();
  const confirm = { version: pending.version, action: 'confirm' };
  await post(
    vp.context(),
    '/veterinarian/inventory/consumptions/' + pending.id,
    confirm,
    consumptionKey,
  );
  await post(
    vp.context(),
    '/veterinarian/inventory/consumptions/' + pending.id,
    confirm,
    consumptionKey,
  );
  expect(await physical()).toBe('2.750');
  await vp.getByRole('button', { name: 'Finalizar consulta', exact: true }).click();
  await vp.getByRole('button', { name: 'Confirmar finalización', exact: true }).click();
  await expect(vp.getByRole('heading', { name: 'Publicación y farmacia' })).toBeVisible();
  await op.goto(`/propietario/mascotas/${pet.id}/registros/history`);
  await expect(op.getByRole('heading', { name: 'Sin documentos publicados' })).toBeVisible();
  await vp.getByRole('button', { name: 'Publicar resumen', exact: true }).click();
  await expect(vp.getByText('Resumen · Versión', { exact: false })).toBeVisible();
  await op.reload();
  await expect(op.getByText('Detalle privado del profesional', { exact: false })).toBeVisible();
  await expect(op.getByText('NOTA PRIVADA INTEGRACIÓN', { exact: false })).toHaveCount(0);
  expect(await physical()).toBe('2.750');

  const session = cashSessionSchema.parse(
    await post(cp.context(), '/cashier/commerce/sessions', {
      opening: '20.00',
      reason: 'Caja ficticia integrada',
    }),
  );
  const cart = {
    appointmentCode: booking.code,
    dispatch: null,
    lines: [{ kind: 'product', id: product.id, quantity: '1.000', prescriptionIndex: null }],
  };
  const quote = commerceQuoteSchema.parse(
    await post(cp.context(), '/cashier/commerce/quote', cart),
  );
  expect(quote.total).toBe('110.00');
  const checkout = {
    intentId: randomUUID(),
    sessionId: session.id,
    sessionVersion: session.version,
    cart,
    quoteHash: quote.hash,
    method: 'cash',
    received: '120.00',
    reference: '',
  };
  const paymentKey = randomUUID();
  const sale = saleSchema.parse(
    await post(cp.context(), '/cashier/commerce/sales', checkout, paymentKey),
  );
  const replay = saleSchema.parse(
    await post(cp.context(), '/cashier/commerce/sales', checkout, paymentKey),
  );
  expect(replay.id).toBe(sale.id);
  expect(sale.change).toBe('10.00');
  expect(await physical()).toBe('1.750');
  await op.goto(`/propietario/mascotas/${pet.id}/registros/payments`);
  await expect(op).toHaveURL('/propietario/pagos');
  await op.getByRole('link', { name: 'Ver comprobante', exact: true }).click();
  await expect(op).toHaveURL('/propietario/pagos/' + sale.id);
  await expect(op.getByRole('heading', { name: 'Comprobante interno', exact: true })).toBeVisible();
  await expect(op.locator('.commerce-receipt')).toContainText(sale.code);
  await expect(op.locator('.commerce-receipt')).toContainText('110.00');
  await expect(op.getByText('NOTA PRIVADA INTEGRACIÓN', { exact: false })).toHaveCount(0);
  await cp.goto('/caja/ventas/' + sale.id);
  await expect(cp.locator('.commerce-receipt')).toContainText(sale.code);

  const comment = 'Valoración del recorrido integrado ' + stem;
  const review = feedbackRecordSchema.parse(
    await post(op.context(), '/owner/feedback', {
      kind: 'review',
      appointmentCode: booking.code,
      score: 5,
      body: comment,
    }),
  );
  await other.goto('/opiniones');
  await expect(other.getByText(comment, { exact: true })).toHaveCount(0);
  await post(ap.context(), '/administrator/feedback/' + review.id, {
    version: review.version,
    status: 'approved',
    message: 'Moderación ficticia de integración',
  });
  await other.reload();
  await expect(other.getByText(comment, { exact: true })).toBeVisible();
  const today = (
    await testPool.query<{ d: string }>(
      "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text d",
    )
  ).rows[0]!.d;
  await ap.goto(
    `/administracion/reportes?kind=clinical&from=${today}&to=${today}&veterinarianId=${vet.id}`,
  );
  await expect(ap.getByRole('cell', { name: disease.value.name, exact: true })).toBeVisible();
  const reportResponse = await ap.request.get(
    `/api/v1/administrator/reports?kind=clinical&from=${today}&to=${today}&veterinarianId=${vet.id}`,
  );
  const report = reportSchema.parse(await reportResponse.json());
  expect(JSON.stringify(report)).not.toContain('NOTA PRIVADA INTEGRACIÓN');
  expect(JSON.stringify(report)).not.toContain(pet.name);
  const soldResponse = await ap.request.get(
    `/api/v1/administrator/reports?kind=commerce&from=${today}&to=${today}&categoryId=${category.id}`,
  );
  const sold = reportSchema.parse(await soldResponse.json());
  expect(JSON.stringify(sold)).toContain(product.value.name);
  expect(JSON.stringify(sold)).toContain('10.00');
  for (const path of [
    `/owner/commerce/sales/${sale.id}`,
    `/owner/appointments/${booking.id}`,
    `/owner/feedback/${review.id}`,
  ]) {
    const response = await other.request.get('/api/v1' + path);
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain(pet.name);
  }
  for (const path of [
    '/administrator/reports?kind=overview&from=' + today + '&to=' + today,
    '/veterinarian/clinical/consultations/' + consultationId,
  ]) {
    expect((await cp.request.get('/api/v1' + path)).status()).toBe(403);
  }
  for (const width of [1440, 390]) {
    for (const [page, name] of [
      [op, 'comprobante-propio'],
      [ap, 'reporte-clinico'],
    ] as const) {
      await page.setViewportSize({ width, height: 960 });
      await settleVisualState(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(
        false,
      );
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
          .violations,
      ).toEqual([]);
      await page.screenshot({
        path: `docs/evidence/phase-11/${name}-${width}.png`,
        fullPage: true,
      });
    }
  }
  const closed = await post(cp.context(), '/cashier/commerce/sessions/' + session.id + '/close', {
    version: session.version,
    expected: '130.00',
    counted: '130.00',
    reason: '',
  });
  expect(cashSessionSchema.parse(closed).difference).toBe('0.00');
  expect(errors).toEqual([]);
});

test('fallo de red y sesión revocada: reintento seguro y retirada del acceso privado', async ({
  browser,
}) => {
  const account = await fixtureAccount();
  const context = await browser.newContext();
  contexts.push(context);
  await login(context, account.email);
  const page = await context.newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  const petsUrl = /\/api\/v1\/owner\/pets(?:\?.*)?$/;
  await page.route(petsUrl, (route) => route.abort('failed'));
  await page.goto('/propietario/mascotas');
  const retry = page.getByRole('button', { name: 'Volver a cargar', exact: true });
  await expect(retry).toBeVisible();
  await settleVisualState(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: 'docs/evidence/phase-11/error-red-390.png', fullPage: true });
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.unroute(petsUrl);
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'No hay mascotas en esta vista', exact: true }),
  ).toBeVisible();
  await settleVisualState(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({
    path: 'docs/evidence/phase-11/reintento-recuperado-390.png',
    fullPage: true,
  });
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await testPool.query('DELETE FROM auth_session WHERE "userId"=$1', [account.id]);
  const response = await page.request.get('/api/v1/owner/pets');
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  await page.reload();
  await expect(page).toHaveURL(/\/acceso/);
});

test('medición local reproducible: navegación pública y lecturas API', async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as Window & { qaLcp?: number | null };
    target.qaLcp = null;
    new PerformanceObserver((list) => {
      target.qaLcp = list.getEntries().at(-1)?.startTime ?? null;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const samples: {
    path: string;
    elapsedMs: number;
    transferBytes: number;
    domContentLoadedMs: number;
    lcpMs: number | null;
  }[] = [];
  for (const path of ['/', '/servicios', '/nosotros', '/opiniones']) {
    for (let run = 0; run < 3; run++) {
      const start = performance.now();
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      await settleVisualState(page);
      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
        return {
          transferBytes: resources.reduce((n, r) => n + r.transferSize, nav.transferSize),
          domContentLoadedMs: nav.domContentLoadedEventEnd,
          lcpMs: (window as Window & { qaLcp?: number | null }).qaLcp ?? null,
        };
      });
      samples.push({ path, elapsedMs: Math.round(performance.now() - start), ...metrics });
    }
  }
  const api: { path: string; elapsedMs: number; bytes: number }[] = [];
  for (const path of ['/health', '/public/content', '/public/reviews']) {
    for (let run = 0; run < 5; run++) {
      const start = performance.now(),
        response = await page.request.get('/api/v1' + path);
      expect(response.status()).toBe(200);
      api.push({
        path,
        elapsedMs: Math.round(performance.now() - start),
        bytes: (await response.body()).length,
      });
    }
  }
  await mkdir('docs/evidence/phase-11', { recursive: true });
  await writeFile(
    'docs/evidence/phase-11/performance-local.json',
    JSON.stringify(
      {
        environment:
          'Chrome local, preview 4173/API 3101, sin throttling; navegaciones sucesivas con caché del contexto; sin carga concurrente',
        viewport: page.viewportSize(),
        browserVersion: page.context().browser()?.version(),
        nodeVersion: process.version,
        measuredAt: new Date().toISOString(),
        samples,
        api,
      },
      null,
      2,
    ) + '\n',
  );
});
