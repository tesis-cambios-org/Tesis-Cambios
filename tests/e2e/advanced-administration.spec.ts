import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { consultationSchema, type CatalogRecord } from '@el-flaco/contracts';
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
test.describe.configure({ mode: 'serial' });
const headers = { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' };
async function post(context: BrowserContext, path: string, data: unknown) {
  const r = await context.request.post('/api/v1' + path, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data,
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}
async function login(context: BrowserContext, email: string) {
  const r = await context.request.post('/api/v1/auth/sign-in/email', {
    headers,
    data: { email, password: fixturePassword, rememberMe: false },
  });
  expect(r.status(), await r.text()).toBe(200);
}
let ownerContext: BrowserContext,
  vetContext: BrowserContext,
  cashContext: BrowserContext,
  adminContext: BrowserContext;
let ownerPage: Page, adminPage: Page;
let code: string,
  vetId: string,
  categoryId: string,
  today: string,
  reviewId: string,
  complaintId: string;
let originalContent: Record<string, unknown> | undefined,
  touchedContent = false;
const publicComment = 'Opinión ficticia de prueba <script>window.qaInjected=true</script>';
test.beforeAll(async ({ browser }) => {
  await clearRateFixtures();
  await mkdir('docs/evidence/phase-10', { recursive: true });
  const admin = await fixtureAccount('administrator'),
    owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    cash = await fixtureAccount('cashier'),
    pet = await fixturePet(owner.id, 'Paciente privado fase diez');
  vetId = vet.id;
  adminContext = await browser.newContext();
  ownerContext = await browser.newContext();
  vetContext = await browser.newContext();
  cashContext = await browser.newContext();
  await login(adminContext, admin.email);
  await login(ownerContext, owner.email);
  await login(vetContext, vet.email);
  await login(cashContext, cash.email);
  adminPage = await adminContext.newPage();
  ownerPage = await ownerContext.newPage();
  today = (
    await testPool.query("SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text d")
  ).rows[0].d;
  const save = async (value: unknown) =>
    (await post(adminContext, '/administrator/catalog', {
      version: 0,
      reason: 'Catálogo ficticio fase 10',
      value,
    })) as CatalogRecord;
  const service = await save({
    kind: 'services',
    name: 'Consulta de prueba fase 10',
    code: 'qa-' + randomUUID(),
    active: true,
    demonstration: true,
    price: '100.00',
  });
  const dx = await save({
    kind: 'diagnoses',
    name: 'Enfermedad ficticia registrada para QA',
    code: 'qa-' + randomUUID(),
    active: true,
    demonstration: true,
  });
  const category = await save({
    kind: 'categories',
    name: 'Medicamentos de prueba fase 10',
    code: 'qa-' + randomUUID(),
    active: true,
    demonstration: true,
  });
  categoryId = category.id;
  const product = await save({
    kind: 'products',
    name: 'Producto de prueba para reporte de medicamentos vendidos',
    code: 'qa-' + randomUUID(),
    active: true,
    demonstration: true,
    categoryId,
    supplierId: null,
    unit: 'unidad',
    purchasePrice: null,
    salePrice: '15.50',
    minimumStock: 1,
    expiryWarningDays: 30,
    perishable: false,
  });
  await post(adminContext, '/administrator/inventory/receipts', {
    productId: product.id,
    lotCode: 'QA-F10',
    expiresOn: null,
    lotVersion: null,
    quantity: '2.000',
    supplierId: null,
    purchasePrice: null,
    reference: 'QA',
    reason: 'Entrada ficticia fase 10',
  });
  const session = await post(cashContext, '/cashier/commerce/sessions', {
    opening: '0.00',
    reason: 'Caja de prueba fase 10',
  });
  const cart = {
    appointmentCode: null,
    dispatch: null,
    lines: [{ kind: 'product', id: product.id, quantity: '1.000', prescriptionIndex: null }],
  };
  const quote = await post(cashContext, '/cashier/commerce/quote', cart);
  await post(cashContext, '/cashier/commerce/sales', {
    intentId: randomUUID(),
    sessionId: session.id,
    sessionVersion: session.version,
    cart,
    quoteHash: quote.hash,
    method: 'cash',
    received: '15.50',
    reference: '',
  });
  const appointment = randomUUID();
  code = 'QA-F10-' + appointment;
  await testPool.query(
    `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,$5,$6,now()-interval '3 hours',now()-interval '2 hours','confirmed','MOTIVO PRIVADO FASE 10','normal')`,
    [appointment, code, owner.id, pet.id, service.id, vet.id],
  );
  const started = consultationSchema.parse(
    await post(vetContext, '/veterinarian/clinical/appointments/' + appointment + '/start', {
      appointmentVersion: 1,
    }),
  );
  await post(vetContext, '/veterinarian/clinical/consultations/' + started.id + '/finalize', {
    version: started.version,
    content: {
      ...started.content,
      internalNotes: 'NOTAS PRIVADAS FASE DIEZ',
      diagnoses: [
        { catalogId: dx.id, certainty: 'definitive', detail: 'DETALLE PRIVADO FASE DIEZ' },
      ],
      prescription: [
        {
          medication: 'Medicamento recetado de prueba',
          dose: 'DOSIS PRIVADA FASE DIEZ',
          route: 'Tópica',
          frequency: 'Según responsable',
          duration: 'Según responsable',
          quantity: 1,
          unit: 'unidad clínica',
          instructions: 'INSTRUCCIONES PRIVADAS FASE DIEZ',
        },
      ],
      prevention: [
        {
          kind: 'vaccine',
          name: 'Vacuna aplicada de prueba',
          lot: 'LOTE PRIVADO',
          appliedOn: today,
          nextDoseOn: null,
          observations: 'Privado',
        },
      ],
      examRequests: [{ type: 'Examen solicitado de prueba', observations: 'Privado' }],
    },
  });
  originalContent = (await testPool.query("SELECT * FROM public_content WHERE key='home'")).rows[0];
});
test.afterAll(async () => {
  if (touchedContent) {
    if (originalContent)
      await testPool.query(
        'UPDATE public_content SET id=$2,version=$3,draft=$4,published=$5,published_version=$6 WHERE key=$1',
        [
          originalContent.key,
          originalContent.id,
          originalContent.version,
          originalContent.draft,
          originalContent.published,
          originalContent.published_version,
        ],
      );
    else await testPool.query("DELETE FROM public_content WHERE key='home'");
  }
  for (const c of [ownerContext, vetContext, cashContext, adminContext]) await c?.close();
  await cleanupAuthFixtures();
});
test('valoración moderada, queja privada, reportes clínicos y contenido publicado explícitamente', async ({
  page,
}) => {
  test.setTimeout(240000);
  await ownerPage.goto('/propietario/opiniones?kind=review&cita=' + encodeURIComponent(code));
  await ownerPage.getByRole('button', { name: 'Valorar una consulta', exact: true }).click();
  await ownerPage.getByLabel(/^Puntuación/).selectOption('5');
  await ownerPage.getByLabel('Comentario', { exact: true }).fill(publicComment);
  await ownerPage.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(ownerPage.getByRole('dialog')).toHaveCount(0);
  await expect(
    ownerPage.locator('.feedback-card').getByText('Pendiente', { exact: true }),
  ).toBeVisible();
  await ownerPage.getByRole('link', { name: 'Valoración de atención', exact: true }).click();
  reviewId = ownerPage.url().split('/').pop()!;
  await page.goto('/opiniones');
  await expect(page.getByText(publicComment, { exact: true })).toHaveCount(0);
  await adminPage.goto('/administracion/opiniones/' + reviewId);
  async function moderate(status: string, reason: string) {
    await adminPage.getByRole('button', { name: 'Moderar publicación', exact: true }).click();
    await adminPage.getByLabel(/^Estado resultante/).selectOption(status);
    await adminPage.getByLabel(/^Motivo de moderación/).fill(reason);
    await adminPage.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
    await expect(adminPage.getByRole('dialog')).toHaveCount(0);
  }
  await moderate('approved', 'Revisión de prueba; texto se presenta literalmente');
  await page.reload();
  await expect(page.getByText(publicComment, { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as Record<string, unknown>).qaInjected),
  ).toBeUndefined();
  await moderate('hidden', 'Retirada de prueba con motivo conservado');
  await page.reload();
  await expect(page.getByText(publicComment, { exact: true })).toHaveCount(0);
  await moderate('approved', 'Republicación aprobada para comprobar promedios');
  await ownerPage.goto('/propietario/opiniones?kind=complaint');
  await ownerPage.getByRole('button', { name: 'Presentar queja', exact: true }).click();
  await ownerPage.getByLabel(/^Código de atención/).fill(code);
  await ownerPage.getByLabel(/^Asunto/).fill('Queja privada de prueba');
  await ownerPage
    .getByLabel(/^Descripción de la queja/)
    .fill(
      'Descripción privada de una queja de prueba. Solo propietario y administración pueden consultarla.',
    );
  await ownerPage.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(ownerPage.getByRole('dialog')).toHaveCount(0);
  await ownerPage.getByRole('link', { name: 'Queja privada de prueba', exact: true }).click();
  complaintId = ownerPage.url().split('/').pop()!;
  await adminPage.goto('/administracion/opiniones/' + complaintId);
  for (const [status, message] of [
    ['in_review', 'Respuesta de revisión visible para el propietario'],
    ['resolved', 'Resolución conservada de la queja'],
    ['in_review', 'Reapertura por información adicional'],
  ]) {
    await adminPage
      .getByRole('button', { name: 'Responder o cambiar estado', exact: true })
      .click();
    await adminPage.getByLabel(/^Estado resultante/).selectOption(status!);
    await adminPage.getByLabel(/^Respuesta o motivo/).fill(message!);
    await adminPage.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
    await expect(adminPage.getByRole('dialog')).toHaveCount(0);
  }
  await ownerPage.reload();
  await expect(
    ownerPage.getByText('Resolución conservada de la queja', { exact: true }),
  ).toBeVisible();
  await expect(
    ownerPage.getByText('Reapertura por información adicional', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText('Queja privada de prueba', { exact: true })).toHaveCount(0);
  await adminPage.goto(
    `/administracion/reportes?kind=clinical&from=${today}&to=${today}&veterinarianId=${vetId}`,
  );
  await expect(
    adminPage.getByRole('cell', { name: 'Enfermedad ficticia registrada para QA', exact: true }),
  ).toBeVisible();
  await expect(
    adminPage.getByRole('cell', { name: 'Vacuna aplicada de prueba', exact: true }),
  ).toBeVisible();
  await expect(adminPage.getByText('NOTAS PRIVADAS FASE DIEZ', { exact: true })).toHaveCount(0);
  await adminPage.goto(
    `/administracion/reportes?kind=commerce&from=${today}&to=${today}&categoryId=${categoryId}`,
  );
  await expect(
    adminPage.getByRole('cell', {
      name: 'Producto de prueba para reporte de medicamentos vendidos',
      exact: true,
    }),
  ).toBeVisible();
  await expect(adminPage.getByRole('cell', { name: '15.50', exact: true }).first()).toBeVisible();
  await adminPage.goto('/administracion/contenido');
  await adminPage
    .getByRole('button', { name: 'Editar Presentación de inicio', exact: true })
    .click();
  await adminPage.getByLabel(/^Título/).fill('Presentación ficticia publicada solo para QA');
  await adminPage
    .getByLabel(/^Descripción/)
    .fill('Texto ficticio para verificar que un borrador no se publica automáticamente.');
  await adminPage.getByLabel(/^Motivo del cambio/).fill('Borrador QA fase diez');
  touchedContent = true;
  await adminPage.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await expect(adminPage.getByRole('dialog')).toHaveCount(0);
  await page.goto('/');
  await expect(
    page.getByRole('heading', {
      name: 'Presentación ficticia publicada solo para QA',
      exact: true,
    }),
  ).toHaveCount(0);
  await adminPage
    .getByRole('button', { name: 'Publicar Presentación de inicio', exact: true })
    .click();
  await adminPage.getByLabel(/Confirmo que revisé/).check();
  await adminPage.getByLabel(/^Motivo del cambio/).fill('Validación ficticia de publicación QA');
  await adminPage.getByRole('button', { name: 'Publicar contenido', exact: true }).click();
  await expect(adminPage.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('heading', {
      name: 'Presentación ficticia publicada solo para QA',
      exact: true,
    }),
  ).toBeVisible();
  await adminPage.getByRole('button', { name: 'Retirar publicación', exact: true }).click();
  await adminPage.getByLabel(/^Motivo del cambio/).fill('Retirar el contenido ficticio de QA');
  await adminPage.getByRole('button', { name: 'Retirar contenido', exact: true }).click();
  await expect(adminPage.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('heading', {
      name: 'Presentación ficticia publicada solo para QA',
      exact: true,
    }),
  ).toHaveCount(0);
});
test('fase 10: estados conectados, siete anchuras, teclado y accesibilidad automatizada', async ({
  page,
}) => {
  test.setTimeout(360000);
  expect(reviewId).toBeTruthy();
  expect(complaintId).toBeTruthy();
  const errors: string[] = [];
  for (const p of [page, ownerPage, adminPage]) {
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) errors.push(m.text());
    });
  }
  const views = [
    [adminPage, '/administracion', 'dashboard', 'Administración operativa'],
    [adminPage, '/administracion/opiniones', 'moderacion', 'Valoraciones y quejas'],
    [
      adminPage,
      '/administracion/opiniones/' + complaintId,
      'queja-admin',
      'Seguimiento de solicitud',
    ],
    [adminPage, '/administracion/contenido', 'contenido', 'Contenido y publicación'],
    [
      adminPage,
      `/administracion/reportes?kind=clinical&from=${today}&to=${today}&veterinarianId=${vetId}`,
      'reporte-clinico',
      'Reportes y supervisión',
    ],
    [
      adminPage,
      `/administracion/reportes?kind=staff&from=${today}&to=${today}&veterinarianId=${vetId}`,
      'reporte-personal',
      'Reportes y supervisión',
    ],
    [
      adminPage,
      `/administracion/reportes?kind=commerce&from=${today}&to=${today}&categoryId=${categoryId}`,
      'medicamentos-vendidos',
      'Reportes y supervisión',
    ],
    [ownerPage, '/propietario/opiniones', 'opiniones-propietario', 'Mis valoraciones y quejas'],
    [
      ownerPage,
      '/propietario/opiniones/' + complaintId,
      'queja-propietario',
      'Seguimiento de solicitud',
    ],
    [page, '/opiniones', 'opiniones-publicas', 'Opiniones'],
  ] as const;
  for (const [p, url, name, heading] of views) {
    await p.goto(url);
    await expect(p.getByRole('heading', { name: heading, exact: true, level: 1 })).toBeVisible();
    if (name === 'dashboard')
      await expect(
        p.getByRole('heading', { name: 'Satisfacción y solicitudes', exact: true }),
      ).toBeVisible();
    else if (name.startsWith('reporte') || name === 'medicamentos-vendidos')
      await expect(p.locator('.report-section').first()).toBeVisible();
    else if (name.includes('queja'))
      await expect(p.getByText('Resolución conservada de la queja', { exact: true })).toBeVisible();
    else if (name === 'contenido')
      await expect(p.getByText('Borrador actual', { exact: true }).first()).toBeVisible();
    else await expect(p.getByText(publicComment, { exact: true })).toBeVisible();
    if (name === 'reporte-clinico' || name === 'reporte-personal')
      await expect(p.getByLabel('Veterinario', { exact: true })).toHaveValue(vetId);
    if (name === 'medicamentos-vendidos')
      await expect(p.getByLabel('Categoría de producto', { exact: true })).toHaveValue(categoryId);
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await p.setViewportSize({ width, height: 900 });
      await settleVisualState(p);
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        `${name} ${width}`,
      ).toBe(false);
      await expect(p.locator('vite-error-overlay')).toHaveCount(0);
      if (width === 1440 || width === 390) {
        expect((await new AxeBuilder({ page: p }).analyze()).violations).toEqual([]);
        await p.screenshot({ path: `docs/evidence/phase-10/${name}-${width}.png`, fullPage: true });
      }
    }
  }
  await ownerPage.goto('/propietario/opiniones?kind=review');
  await ownerPage.setViewportSize({ width: 390, height: 844 });
  const open = ownerPage.getByRole('button', { name: 'Valorar una consulta', exact: true });
  await open.focus();
  await ownerPage.keyboard.press('Enter');
  await expect(ownerPage.getByRole('dialog')).toBeVisible();
  expect((await new AxeBuilder({ page: ownerPage }).analyze()).violations).toEqual([]);
  await ownerPage.screenshot({ path: 'docs/evidence/phase-10/valoracion-formulario-390.png' });
  await ownerPage.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await adminPage.setViewportSize({ width: 390, height: 844 });
  await adminPage.goto('/administracion/opiniones/' + reviewId);
  await adminPage.getByRole('button', { name: 'Moderar publicación', exact: true }).click();
  expect((await new AxeBuilder({ page: adminPage }).analyze()).violations).toEqual([]);
  await adminPage.screenshot({ path: 'docs/evidence/phase-10/moderacion-formulario-390.png' });
  await adminPage.keyboard.press('Escape');
  await adminPage.goto('/administracion/contenido');
  await adminPage
    .getByRole('button', { name: 'Publicar Presentación de inicio', exact: true })
    .click();
  expect((await new AxeBuilder({ page: adminPage }).analyze()).violations).toEqual([]);
  await adminPage.screenshot({ path: 'docs/evidence/phase-10/publicacion-formulario-390.png' });
  await adminPage.keyboard.press('Escape');
  await ownerPage.emulateMedia({ reducedMotion: 'reduce' });
  await ownerPage.setViewportSize({ width: 360, height: 900 });
  await ownerPage.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(
    await ownerPage.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
  ).toBe(false);
  expect(errors).toEqual([]);
});
