import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import {
  fixtureAccount,
  fixturePassword,
  clearRateFixtures,
  cleanupAuthFixtures,
  testPool,
} from '../helpers/auth-fixtures.js';
test.use({ actionTimeout: 15000 });
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
async function login(page: Page, email: string) {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL('/propietario');
}
async function createPet(page: Page, name = 'Canela de prueba') {
  await page.goto('/propietario/mascotas/nueva');
  await page.getByLabel('Nombre de la mascota').fill(name);
  await page.getByLabel('Fecha de nacimiento').fill('2022-04-12');
  await page.getByRole('button', { name: 'Registrar mascota', exact: true }).click();
  await expect(page).toHaveURL(/\/propietario\/mascotas\/[a-f0-9-]{36}$/);
  await expect(page.locator('h1')).toHaveText(name);
  return page.url().split('/').at(-1)!;
}
test('mascota persiste: registro, foto privada, edición y desactivación reversible', async ({
  page,
}) => {
  const user = await fixtureAccount();
  await login(page, user.email);
  await expect(page.getByText('Conozcamos a tu primera mascota')).toBeVisible();
  const id = await createPet(page);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Canela de prueba');
  await page.getByLabel('Fotografía de la mascota').setInputFiles({
    name: 'mascota.png',
    mimeType: 'image/png',
    buffer: await sharp({ create: { width: 20, height: 20, channels: 3, background: '#C45118' } })
      .png()
      .toBuffer(),
  });
  await page.getByRole('button', { name: 'Guardar fotografía' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'La fotografía se guardó.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Fotografía de Canela de prueba', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByRole('img', { name: 'Fotografía de Canela de prueba', exact: true })
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Editar datos' }).click();
  await page.getByLabel('Nombre de la mascota').fill('Canela actualizada');
  await page
    .getByLabel('Alergias conocidas')
    .fill('Antecedente declarado para QA, sin diagnóstico');
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(page.locator('h1')).toHaveText('Canela actualizada');
  await page.getByRole('button', { name: 'Desactivar mascota', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Desactivar mascota', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Desactivar mascota', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar desactivación' }).click();
  await expect(page.getByText('Mascota desactivada', { exact: true })).toBeVisible();
  await page.goto('/propietario/mascotas?status=inactive');
  await expect(page.getByRole('heading', { name: 'Canela actualizada' })).toBeVisible();
  await page
    .getByRole('link')
    .filter({ has: page.getByRole('heading', { name: 'Canela actualizada' }) })
    .click();
  await expect(page.getByRole('link', { name: 'Editar datos' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reactivar mascota', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar reactivación' }).click();
  await expect(page.getByText('Mascota activa', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retirar fotografía' }).click();
  await expect(page.getByRole('img', { name: 'Sin fotografía' })).toBeVisible();
  expect(
    (await testPool.query('SELECT count(*)::int n FROM owner_pet WHERE id=$1', [id])).rows[0].n,
  ).toBe(1);
});
test('validación conserva datos, edad estimada y conflictos entre pestañas', async ({
  page,
  context,
}) => {
  const user = await fixtureAccount();
  await login(page, user.email);
  await page.goto('/propietario/mascotas/nueva');
  await page.getByRole('button', { name: 'Registrar mascota', exact: true }).click();
  await expect(page.getByLabel('Nombre de la mascota')).toBeFocused();
  await page.getByLabel('Nombre de la mascota').fill('Iguana de prueba');
  await page.getByLabel(/^Especie/).selectOption('other');
  await page.getByLabel('¿Qué especie es?').fill('Iguana');
  await page.getByLabel('¿Cómo indicarás su edad?').selectOption('estimated');
  await page.getByRole('button', { name: 'Registrar mascota', exact: true }).click();
  await expect(page.getByLabel('Edad aproximada en meses')).toBeFocused();
  await page.getByLabel('Edad aproximada en meses').fill('18');
  await page.getByRole('button', { name: 'Registrar mascota', exact: true }).click();
  await expect(page.locator('h1')).toHaveText('Iguana de prueba');
  await page.getByRole('link', { name: 'Editar datos' }).click();
  const edit = page.url();
  const other = await context.newPage();
  await other.goto(edit);
  await expect(other.getByLabel('Nombre de la mascota')).toHaveValue('Iguana de prueba');
  await page.getByLabel('Nombre de la mascota').fill('Nombre guardado primero');
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(page.locator('h1')).toHaveText('Nombre guardado primero');
  await other.getByLabel('Nombre de la mascota').fill('Cambio sin sobrescribir');
  await other.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(other.getByRole('alert')).toContainText('otra pestaña');
  await expect(other.getByLabel('Nombre de la mascota')).toHaveValue('Cambio sin sobrescribir');
  await other.getByRole('button', { name: 'Recargar y descartar mis cambios' }).click();
  await expect(other.getByLabel('Nombre de la mascota')).toHaveValue('Nombre guardado primero');
  await other.close();
});
test('perfil y notificaciones persisten sin cambiar correo ni identidad', async ({ page }) => {
  const user = await fixtureAccount();
  await login(page, user.email);
  await page.goto('/propietario/perfil');
  await page.getByLabel(/^Nombres/).fill('Lucía de Prueba');
  await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Tu perfil se actualizó.' }),
  ).toBeVisible();
  await expect(page.getByText(user.email, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/^Nombres/)).toHaveValue('Lucía de Prueba');
  await page.goto('/propietario/notificaciones');
  await expect(
    page.getByRole('heading', { name: 'Perfil actualizado', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Marcar como leída', exact: true }).click();
  await expect(page.getByText('Leída', { exact: true })).toBeVisible();
  await page.getByLabel('Mostrar notificaciones').selectOption('unread');
  await expect(page.getByText('Estás al día', { exact: true })).toBeVisible();
});
test('registros publicados son de lectura y mascotas ajenas no se muestran', async ({
  page,
  browser,
}) => {
  const a = await fixtureAccount(),
    b = await fixtureAccount();
  await login(page, a.email);
  const id = await createPet(page);
  for (const section of ['history', 'vaccines', 'prescriptions', 'exams']) {
    await page.goto(`/propietario/mascotas/${id}/registros/${section}`);
    await expect(page.getByRole('heading', { name: 'Sin documentos publicados' })).toBeVisible();
  }
  await page.goto('/propietario/citas');
  await expect(page.getByRole('heading', { name: 'Aún no hay citas en esta vista' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Solicitar cita', exact: true })).toHaveAttribute(
    'href',
    '/propietario/citas/nueva',
  );
  await page.goto('/propietario/pagos');
  await expect(page.getByRole('heading', { name: 'Sin comprobantes', exact: true })).toBeVisible();
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await login(other, b.email);
  await other.goto(`/propietario/mascotas/${id}`);
  await expect(other.getByRole('alert')).toContainText('No encontramos este registro');
  await expect(other.getByRole('heading', { name: 'Canela de prueba' })).toHaveCount(0);
  await otherContext.close();
  await page.goto(`/propietario/mascotas/${id}`);
  await expect(page.getByRole('heading', { name: 'Canela de prueba', exact: true })).toBeVisible();
  const switched = await page.context().newPage();
  const signedOut = await switched.request.post('/api/v1/auth/sign-out', {
    data: {},
    headers: { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' },
  });
  expect(signedOut.status()).toBe(200);
  await login(switched, b.email);
  await expect(page.getByRole('alert')).toContainText('No encontramos este registro');
  await expect(page.getByRole('heading', { name: 'Canela de prueba', exact: true })).toHaveCount(0);
  await switched.close();
});
test('búsqueda, filtro, red fallida y reintento de carga', async ({ page }) => {
  const user = await fixtureAccount();
  await login(page, user.email);
  await createPet(page, 'Luna de prueba');
  await page.goto('/propietario/mascotas');
  await page.getByLabel('Buscar por nombre').fill('no-existe');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('No hay mascotas en esta vista', { exact: true })).toBeVisible();
  await page.getByLabel('Buscar por nombre').fill('Luna');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Luna de prueba' })).toBeVisible();
  await page.getByLabel('Filtrar por especie').selectOption('cat');
  await expect(page.getByText('No hay mascotas en esta vista', { exact: true })).toBeVisible();
  await page.route('**/api/v1/owner/pets?**', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'UNAVAILABLE',
          message: 'Fallo de prueba recuperable.',
          fields: {},
          requestId: 'qa',
        },
      }),
    }),
  );
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Fallo de prueba recuperable.');
  await page.unroute('**/api/v1/owner/pets?**');
  await page.getByRole('button', { name: 'Volver a cargar' }).click();
  await expect(page.getByText('No hay mascotas en esta vista', { exact: true })).toBeVisible();
});
test('portal propietario: siete anchuras, axe, teclado, movimiento y texto ampliado', async ({
  page,
}) => {
  test.setTimeout(600000);
  const user = await fixtureAccount();
  await login(page, user.email);
  const id = await createPet(
    page,
    'Mascota con nombre extenso para comprobar el reflujo de textos en dispositivos',
  );
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const routes = [
    '/propietario',
    '/propietario/mascotas',
    '/propietario/mascotas/nueva',
    `/propietario/mascotas/${id}`,
    `/propietario/mascotas/${id}/editar`,
    `/propietario/mascotas/${id}/registros/history`,
    `/propietario/mascotas/${id}/registros/vaccines`,
    `/propietario/mascotas/${id}/registros/prescriptions`,
    `/propietario/mascotas/${id}/registros/exams`,
    '/propietario/perfil',
    '/propietario/notificaciones',
    '/propietario/pagos',
    '/propietario/citas',
  ];
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.getByText('Cargando tu información…')).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${route} at ${width}`,
      ).toBe(true);
    }
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      routes[0]!,
      routes[1]!,
      routes[2]!,
      routes[3]!,
      routes[4]!,
      '/propietario/perfil',
      '/propietario/notificaciones',
      routes[5]!,
    ]) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.getByText('Cargando tu información…')).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(result.violations, `${route} ${width}`).toEqual([]);
    }
  }
  await page.goto('/propietario/perfil');
  await expect(page.getByLabel(/^Nombres/)).toBeVisible();
  await page.getByRole('button', { name: 'Abrir menú', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación móvil' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Abrir menú', exact: true })).toBeFocused();
  await page.getByLabel(/^Nombres/).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel(/^Apellidos/)).toBeFocused();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 900 });
  await page.addStyleTag({ content: 'html{font-size:200%}' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
test('capturas finales del portal y los formularios de propietario', async ({ page }) => {
  const user = await fixtureAccount();
  await login(page, user.email);
  const id = await createPet(page, 'Canela de prueba');
  for (const [width, name] of [
    [1440, 'desktop'],
    [390, 'mobile'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const [route, label] of [
      ['/propietario', 'home'],
      ['/propietario/mascotas/nueva', 'form'],
      [`/propietario/mascotas/${id}`, 'pet'],
      ['/propietario/perfil', 'profile'],
      ['/propietario/notificaciones', 'notifications'],
    ]) {
      await page.goto(route!);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.getByText('Cargando tu información…')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(tmpdir(), `el-flaco-phase4-${label}-${name}.png`),
        fullPage: true,
        animations: 'disabled',
      });
    }
  }
});
