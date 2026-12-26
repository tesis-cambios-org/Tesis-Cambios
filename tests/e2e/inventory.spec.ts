import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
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
import { consultationSchema, type CatalogRecord } from '@el-flaco/contracts';
test.use({ actionTimeout: 15000 });
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
const headers = { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' };
async function post(context: BrowserContext, path: string, data: unknown) {
  const r = await context.request.post('/api/v1' + path, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data,
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}
async function login(page: Page, email: string, target = '/administracion') {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL(target);
}
async function catalog(context: BrowserContext, stem: string, long = false) {
  const category = (await post(context, '/administrator/catalog', {
    version: 0,
    reason: 'Alta ficticia de inventario',
    value: {
      kind: 'categories',
      code: 'qa-cat-' + stem,
      name: 'Categoría QA ' + stem,
      active: true,
      demonstration: true,
    },
  })) as CatalogRecord;
  return (await post(context, '/administrator/catalog', {
    version: 0,
    reason: 'Producto ficticio de inventario',
    value: {
      kind: 'products',
      code: 'qa-prod-' + stem,
      name:
        (long
          ? 'Insumo veterinario de demostración con un nombre extenso para revisar legibilidad y reflujo en pantallas pequeñas '
          : 'Insumo QA ') + stem,
      active: true,
      demonstration: true,
      categoryId: category.id,
      supplierId: null,
      unit: 'ml',
      purchasePrice: null,
      salePrice: null,
      minimumStock: 2,
      expiryWarningDays: 30,
      perishable: true,
    },
  })) as CatalogRecord;
}
async function createConsultation(
  context: BrowserContext,
  owner: string,
  vet: string,
  pet: string,
) {
  const id = randomUUID();
  await testPool.query(
    `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,now()-interval '3 hours',now()-interval '2 hours','confirmed','Atención ficticia de inventario','normal')`,
    [id, 'QA-INV-UI-' + id, owner, pet, vet],
  );
  return consultationSchema.parse(
    await post(context, '/veterinarian/clinical/appointments/' + id + '/start', {
      appointmentVersion: 1,
    }),
  );
}
async function physical(productId: string) {
  return (
    await testPool.query(
      'SELECT COALESCE(sum(m.delta),0)::text n FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE l.product_id=$1',
      [productId],
    )
  ).rows[0].n as string;
}
const dialog = (page: Page) => page.getByRole('dialog');
async function reason(page: Page, text: string) {
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill(text);
}
test('inventario conectado: reposición, ajuste, consumo confirmado, reversión y solicitud de farmacia', async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  const admin = await fixtureAccount('administrator'),
    vet = await fixtureVeterinarian(),
    owner = await fixtureAccount(),
    cash = await fixtureAccount('cashier');
  const stem = randomUUID().slice(0, 8),
    pet = await fixturePet(owner.id, 'Mascota inventario ' + stem);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, admin.email);
  const p = await catalog(page.context(), stem);
  const date = (
    await testPool.query(
      "SELECT ((clock_timestamp() AT TIME ZONE 'America/Managua')::date+1)::text d",
    )
  ).rows[0].d as string;
  await page.goto('/administracion/inventario?q=' + stem);
  const row = page.getByRole('row').filter({ has: page.getByText(p.value.name, { exact: true }) });
  await row.getByRole('button', { name: 'Reponer producto' }).click();
  await dialog(page)
    .getByLabel(/^Código de lote/)
    .fill('LOTE-' + stem);
  await dialog(page)
    .getByLabel(/^Fecha de vencimiento/)
    .fill(date);
  await dialog(page)
    .getByLabel(/^Cantidad/)
    .fill('1.0001');
  await reason(page, 'Reposición UI ' + stem);
  await dialog(page).getByRole('button', { name: 'Confirmar reposición' }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('alert')).toContainText('tres decimales');
  await dialog(page)
    .getByLabel(/^Cantidad/)
    .fill('1.250');
  await dialog(page).getByRole('button', { name: 'Confirmar reposición' }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(row).toContainText('Apta: 1.25');
  expect(await physical(p.id)).toBe('1.250');
  await row.getByRole('link', { name: /Ver lotes/ }).click();
  const lot = page
    .getByRole('listitem')
    .filter({ has: page.getByText('Lote LOTE-' + stem, { exact: true }) });
  await lot.getByRole('button', { name: 'Registrar ajuste' }).click();
  await dialog(page)
    .getByLabel(/^Cantidad/)
    .fill('2');
  await reason(page, 'Ajuste UI ' + stem);
  await dialog(page).getByRole('button', { name: 'Confirmar ajuste' }).click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await expect(dialog(page).getByLabel(/^Cantidad/)).toHaveValue('2');
  await dialog(page)
    .getByLabel(/^Cantidad/)
    .fill('0.250');
  await dialog(page).getByRole('button', { name: 'Confirmar ajuste' }).click();
  await expect(dialog(page)).not.toBeVisible();
  expect(await physical(p.id)).toBe('1.000');
  await lot.getByRole('button', { name: 'Bloquear lote' }).click();
  await reason(page, 'Revisión del lote ' + stem);
  await dialog(page).getByRole('button', { name: 'Confirmar estado del lote' }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(lot).toContainText('Bloqueado');
  await lot.getByRole('button', { name: 'Habilitar lote' }).click();
  await reason(page, 'Lote apto revisado ' + stem);
  await dialog(page).getByRole('button', { name: 'Confirmar estado del lote' }).click();
  await expect(dialog(page)).not.toBeVisible();
  const vetContext = await browser.newContext(),
    vetPage = await vetContext.newPage();
  vetPage.on('pageerror', (e) => errors.push(e.message));
  await login(vetPage, vet.email, '/veterinario');
  const c = await createConsultation(vetContext, owner.id, vet.id, pet.id);
  await vetPage.goto('/veterinario/consultas/' + c.id);
  const popup = vetContext.waitForEvent('page');
  await vetPage.getByRole('link', { name: 'Registrar consumo de insumos (otra pestaña)' }).click();
  const consumption = await popup;
  consumption.on('pageerror', (e) => errors.push(e.message));
  await expect(
    consumption.getByRole('heading', { name: 'Consumo clínico', level: 1 }),
  ).toBeVisible();
  await consumption.getByRole('button', { name: 'Preparar consumo', exact: true }).click();
  await dialog(consumption).getByLabel('Buscar producto', { exact: true }).fill(stem);
  await dialog(consumption)
    .getByLabel(/^Producto \(/)
    .selectOption(p.id);
  await dialog(consumption)
    .getByLabel(/^Cantidad/)
    .fill('0.250');
  await reason(consumption, 'Consumo UI ' + stem);
  await dialog(consumption).getByRole('button', { name: 'Guardar consumo pendiente' }).click();
  await expect(dialog(consumption)).not.toBeVisible();
  await expect(consumption.getByText('Pendiente de confirmar', { exact: true })).toBeVisible();
  expect(await physical(p.id)).toBe('1.000');
  await consumption.getByRole('button', { name: 'Confirmar consumo efectivo' }).click();
  await dialog(consumption).getByRole('button', { name: 'Confirmar salida de inventario' }).click();
  await expect(dialog(consumption)).not.toBeVisible();
  await expect(consumption.getByText('Confirmado', { exact: true })).toBeVisible();
  expect(await physical(p.id)).toBe('0.750');
  await page.goto(
    '/administracion/inventario/movimientos?q=' + encodeURIComponent('Consumo UI ' + stem),
  );
  await page.getByRole('button', { name: 'Revertir movimiento' }).click();
  await reason(page, 'Reversión UI ' + stem);
  await dialog(page).getByRole('button', { name: 'Confirmar reversión' }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(
    page.getByText('Revertido mediante un movimiento posterior. Original conservado.'),
  ).toBeVisible();
  expect(await physical(p.id)).toBe('1.000');
  const final = consultationSchema.parse(
    await post(vetContext, '/veterinarian/clinical/consultations/' + c.id + '/finalize', {
      version: c.version,
      content: {
        ...c.content,
        internalNotes: 'NOTA PRIVADA INVENTARIO ' + stem,
        diagnoses: [
          {
            catalogId: '20000000-0000-4000-8000-000000000001',
            certainty: 'definitive',
            detail: 'Diagnóstico privado de QA',
          },
        ],
        prescription: [
          {
            medication: 'Medicamento QA ' + stem,
            dose: 'Indicación ficticia del profesional',
            route: 'Vía registrada',
            frequency: 'Frecuencia registrada',
            duration: 'Duración registrada',
            quantity: 1,
            unit: 'unidad',
            instructions: 'Prueba sin dispensación real',
          },
        ],
      },
    }),
  );
  await post(vetContext, '/veterinarian/clinical/consultations/' + c.id + '/pharmacy', {
    version: final.version,
  });
  const cashContext = await browser.newContext(),
    cashPage = await cashContext.newPage();
  await login(cashPage, cash.email, '/caja');
  await cashPage.getByRole('link', { name: 'Farmacia y disponibilidad' }).click();
  await cashPage.getByRole('link', { name: 'Solicitudes de farmacia', exact: true }).click();
  await cashPage.getByLabel('Buscar', { exact: true }).fill(c.code);
  await cashPage.getByRole('button', { name: 'Aplicar filtros' }).click();
  await expect(cashPage.getByRole('heading', { name: 'Medicamento QA ' + stem })).toBeVisible();
  await expect(cashPage.getByText('NOTA PRIVADA INVENTARIO ' + stem)).toHaveCount(0);
  expect(await physical(p.id)).toBe('1.000');
  expect(errors).toEqual([]);
  await vetContext.close();
  await cashContext.close();
});
test('inventario responsive: siete anchuras, axe, consola y formularios por rol', async ({
  page,
  browser,
}) => {
  test.setTimeout(600000);
  const admin = await fixtureAccount('administrator'),
    vet = await fixtureVeterinarian(),
    cash = await fixtureAccount('cashier'),
    owner = await fixtureAccount(),
    stem = randomUUID().slice(0, 8),
    pet = await fixturePet(owner.id, 'Mascota de inventario con nombre extenso ' + stem);
  await login(page, admin.email);
  const p = await catalog(page.context(), stem, true),
    date = (
      await testPool.query(
        "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text d",
      )
    ).rows[0].d as string;
  await post(page.context(), '/administrator/inventory/receipts', {
    productId: p.id,
    lotCode: 'QA-LOTE-' + stem,
    expiresOn: date,
    lotVersion: null,
    quantity: '2.125',
    supplierId: null,
    purchasePrice: null,
    reference: 'Referencia de demostración con texto extenso ' + stem,
    reason: 'Reposición de QA para revisión visual ' + stem,
  });
  const vetContext = await browser.newContext(),
    vp = await vetContext.newPage();
  await login(vp, vet.email, '/veterinario');
  const c = await createConsultation(vetContext, owner.id, vet.id, pet.id);
  await post(vetContext, '/veterinarian/inventory/consumptions', {
    consultationId: c.id,
    consultationVersion: c.version,
    reason: 'Consumo pendiente de demostración sin salida ' + stem,
    lines: [{ productId: p.id, quantity: '0.125' }],
  });
  const cashContext = await browser.newContext(),
    cp = await cashContext.newPage();
  await login(cp, cash.email, '/caja');
  const errors: string[] = [],
    consoleMessages: string[] = [];
  for (const target of [page, vp, cp]) {
    target.on('pageerror', (e) => errors.push(e.message));
    target.on('console', (m) => {
      if (m.type() === 'warning' || m.type() === 'error') consoleMessages.push(m.text());
    });
  }
  const views: [Page, string, string, string][] = [
    [page, 'admin-inicio', '/administracion', 'Administración operativa'],
    [page, 'admin-existencias', '/administracion/inventario?q=' + stem, 'Existencias y alertas'],
    [page, 'admin-lotes', '/administracion/inventario/lotes?productId=' + p.id, 'Lotes'],
    [
      page,
      'admin-movimientos',
      '/administracion/inventario/movimientos?productId=' + p.id,
      'Movimientos',
    ],
    [vp, 'vet-existencias', '/veterinario/inventario?q=' + stem, 'Existencias y alertas'],
    [vp, 'vet-lotes', '/veterinario/inventario/lotes?productId=' + p.id, 'Lotes'],
    [
      vp,
      'vet-consumos',
      '/veterinario/inventario/consumos?consultationId=' + c.id,
      'Consumo clínico',
    ],
    [vp, 'vet-solicitudes', '/veterinario/inventario/solicitudes', 'Solicitudes de farmacia'],
    [cp, 'caja-existencias', '/caja/inventario?q=' + stem, 'Existencias y alertas'],
    [cp, 'caja-lotes', '/caja/inventario/lotes?productId=' + p.id, 'Lotes'],
    [cp, 'caja-solicitudes', '/caja/inventario/solicitudes', 'Solicitudes de farmacia'],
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
      expect(await target.title()).toContain('El Flaco');
      await expect(target.locator('vite-error-overlay')).toHaveCount(0);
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
        if (
          [
            'admin-inicio',
            'admin-existencias',
            'admin-lotes',
            'admin-movimientos',
            'vet-consumos',
            'caja-solicitudes',
          ].includes(name)
        )
          await target.screenshot({
            path: `docs/evidence/phase-8/${name}-${width}.png`,
            fullPage: true,
          });
      }
    }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/administracion/inventario?q=' + stem);
  const opener = page.getByRole('button', { name: 'Reponer producto' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await settleVisualState(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({ path: 'docs/evidence/phase-8/reposicion-390.png', fullPage: false });
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await page.goto('/administracion/inventario/lotes?productId=' + p.id);
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await settleVisualState(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({ path: 'docs/evidence/phase-8/ajuste-390.png', fullPage: false });
  await page.keyboard.press('Escape');
  await vp.setViewportSize({ width: 390, height: 844 });
  await vp.goto('/veterinario/inventario/consumos?consultationId=' + c.id);
  await vp.getByRole('button', { name: 'Preparar consumo', exact: true }).click();
  await settleVisualState(vp);
  await expect(vp.getByText('Cargando tu información…', { exact: true })).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page: vp }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await vp.screenshot({ path: 'docs/evidence/phase-8/consumo-390.png', fullPage: false });
  await vp.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Abrir navegación operativa' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Abrir navegación operativa' })).toBeFocused();
  expect(errors).toEqual([]);
  expect(consoleMessages).toEqual([]);
  await vetContext.close();
  await cashContext.close();
});
test('inventario con texto al 200 % y movimiento reducido en 360 px', async ({ page }) => {
  const admin = await fixtureAccount('administrator');
  await login(page, admin.email);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto('/administracion/inventario');
  await expect(
    page.getByRole('heading', { name: 'Existencias y alertas', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('Cargando tu información…', { exact: true })).toHaveCount(0);
  await page.addStyleTag({ content: 'html{font-size:200%}' });
  await settleVisualState(page);
  await expect(page.getByRole('button', { name: 'Registrar reposición', exact: true })).toHaveCSS(
    'transition-duration',
    '0s',
  );
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
    true,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await page.screenshot({
    path: 'docs/evidence/phase-8/existencias-texto-200-360.png',
    fullPage: true,
  });
});
