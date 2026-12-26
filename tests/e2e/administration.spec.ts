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
  trackFixture,
  emailMessage,
} from '../helpers/auth-fixtures.js';
import { settleVisualState } from '../helpers/visual-state.js';
import type { CatalogRecord } from '@el-flaco/contracts';
test.use({ actionTimeout: 15000 });
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
const headers = { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' };
async function login(page: Page, email: string, target = '/administracion') {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL(target);
}
async function apiLogin(context: BrowserContext, email: string) {
  const r = await context.request.post('/api/v1/auth/sign-in/email', {
    headers,
    data: { email, password: fixturePassword, rememberMe: false },
  });
  expect(r.status(), await r.text()).toBe(200);
}
const dialog = (page: Page) => page.getByRole('dialog');
async function createSimple(page: Page, kind: string, code: string, name: string) {
  await page.goto('/administracion/catalogos/' + kind);
  await page.getByRole('button', { name: 'Crear registro', exact: true }).click();
  await dialog(page)
    .getByLabel(/^Código/)
    .fill(code);
  await dialog(page)
    .getByLabel(/^Nombre/)
    .fill(name);
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Alta ficticia desde navegador');
  await dialog(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}
test('administración conectada: catálogos, conflictos, mascota, horario y reserva real', async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const admin = await fixtureAccount('administrator'),
    owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    pet = await fixturePet(owner.id, 'Mascota de reserva ' + randomUUID().slice(0, 8)),
    stem = randomUUID().slice(0, 8);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, admin.email);
  await expect(page.getByRole('heading', { name: 'Administración operativa' })).toBeVisible();
  await createSimple(page, 'categories', 'qa-cat-' + stem, 'Categoría QA ' + stem);
  await createSimple(page, 'suppliers', 'qa-supplier-' + stem, 'Proveedor QA ' + stem);
  await page.goto('/administracion/catalogos/products');
  await page.getByRole('button', { name: 'Crear registro', exact: true }).click();
  await dialog(page)
    .getByLabel(/^Código/)
    .fill('qa-product-' + stem);
  await dialog(page)
    .getByLabel(/^Nombre/)
    .fill('Producto QA ' + stem);
  await dialog(page)
    .getByLabel('Buscar categoría')
    .fill('Categoría QA ' + stem);
  await expect(
    dialog(page)
      .getByLabel(/^Categoría/)
      .locator('option'),
  ).toHaveCount(2);
  await dialog(page)
    .getByLabel(/^Categoría/)
    .selectOption({ label: 'Categoría QA ' + stem + ' · Demostración' });
  await dialog(page)
    .getByLabel('Buscar proveedor')
    .fill('Proveedor QA ' + stem);
  await expect(
    dialog(page)
      .getByLabel(/^Proveedor/)
      .locator('option'),
  ).toHaveCount(2);
  await dialog(page)
    .getByLabel(/^Proveedor/)
    .selectOption({ label: 'Proveedor QA ' + stem + ' · Demostración' });
  await dialog(page)
    .getByLabel(/^Unidad base/)
    .fill('tableta');
  await dialog(page).getByLabel('Precio de venta (C$)').fill('15.50');
  await dialog(page).getByLabel('Stock mínimo').fill('4');
  await dialog(page).getByLabel('Avisar vencimiento con días de anticipación').fill('30');
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Producto de prueba sin existencias');
  await dialog(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(page.getByText('Producto QA ' + stem, { exact: true })).toBeVisible();
  const list = await page.request.get(
    '/api/v1/administrator/catalog/products?q=' + encodeURIComponent('Producto QA ' + stem),
  );
  expect(list.status()).toBe(200);
  const product = (await list.json()).items[0] as CatalogRecord;
  await page.getByRole('button', { name: 'Editar Producto QA ' + stem, exact: true }).click();
  await expect(dialog(page).getByLabel(/^Unidad base/)).toHaveAttribute('readonly', '');
  await dialog(page).getByLabel('Precio de venta (C$)').fill('18.00');
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Edición desde una pestaña obsoleta');
  const external = await page.request.post('/api/v1/administrator/catalog/' + product.id, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: {
      version: product.version,
      reason: 'Cambio concurrente de QA',
      value: { ...product.value, name: 'Producto QA ' + stem + ' actualizado' },
    },
  });
  expect(external.status(), await external.text()).toBe(200);
  await dialog(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('El registro cambió');
  await expect(dialog(page).getByLabel('Precio de venta (C$)')).toHaveValue('18.00');
  page.once('dialog', (d) => d.accept());
  await dialog(page).getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.reload();
  await expect(
    page.getByText('Producto QA ' + stem + ' actualizado', { exact: true }),
  ).toBeVisible();
  await page.goto('/administracion/mascotas');
  await page.getByRole('button', { name: 'Registrar mascota', exact: true }).click();
  await dialog(page).getByLabel('Buscar propietario').fill(owner.email);
  await expect(
    dialog(page)
      .getByLabel(/^Propietario de la mascota/)
      .locator('option'),
  ).toHaveCount(2);
  await dialog(page)
    .getByLabel(/^Propietario de la mascota/)
    .selectOption(owner.id);
  await dialog(page)
    .getByLabel(/^Nombre de mascota/)
    .fill('Mascota administrativa ' + stem);
  await dialog(page)
    .getByLabel(/^Nacimiento de mascota/)
    .fill('2022-01-01');
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Registro solicitado por propietario ficticio');
  await dialog(page).getByRole('button', { name: 'Registrar mascota', exact: true }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(page.getByText('Mascota administrativa ' + stem, { exact: true })).toBeVisible();
  await page.goto('/administracion/horarios/' + vet.id);
  await page.getByRole('button', { name: 'Editar horario y asignaciones', exact: true }).click();
  await dialog(page)
    .getByLabel(/^Inicio del descanso 1/)
    .fill('13:00');
  await dialog(page)
    .getByLabel(/^Fin del descanso 1/)
    .fill('14:00');
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Cambiar descanso de pruebas sin citas afectadas');
  await dialog(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(page.getByText('13:00–14:00', { exact: true })).toBeVisible();
  const ownerContext = await browser.newContext();
  await apiLogin(ownerContext, owner.email);
  const date = new Date(Date.now() + 14 * 86400000);
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
  const day = date.toISOString().slice(0, 10);
  const booking = await ownerContext.request.post('/api/v1/owner/appointments', {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: {
      petId: pet.id,
      serviceId: '10000000-0000-4000-8000-000000000001',
      veterinarianId: vet.id,
      date: day,
      hour: 12,
      reason: 'Reserva con nuevo descanso',
      observations: 'Ficticio',
      urgency: 'normal',
    },
  });
  expect(booking.status(), await booking.text()).toBe(201);
  await page.getByRole('button', { name: 'Editar horario y asignaciones', exact: true }).click();
  await dialog(page).getByLabel('Agenda habilitada').uncheck();
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Intento bloqueado por reserva vigente');
  await dialog(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('afecta una cita');
  page.once('dialog', (d) => d.accept());
  await dialog(page).getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.goto('/administracion/mascotas?q=' + encodeURIComponent(pet.name));
  await page.getByRole('button', { name: 'Editar mascota ' + pet.name, exact: true }).click();
  await dialog(page).getByLabel('Mascota activa').uncheck();
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Desactivar conservando la reserva');
  await dialog(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(dialog(page)).not.toBeVisible();
  const current = await ownerContext.request.get(
    '/api/v1/owner/appointments/' + (await booking.json()).id,
  );
  expect(current.status()).toBe(200);
  expect((await current.json()).status).toBe('pending');
  await page.goto('/administracion/auditoria');
  await expect(page.getByText('Desactivar conservando la reserva', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  await ownerContext.close();
});

test('invitación administrativa → registro → correo local → aceptación y acceso veterinario', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const admin = await fixtureAccount('administrator'),
    email = 'staff-ui-' + randomUUID() + '@example.test';
  await login(page, admin.email);
  await page.goto('/administracion/invitaciones');
  await page.getByRole('button', { name: 'Crear invitación', exact: true }).click();
  await dialog(page)
    .getByLabel(/^Correo del personal/)
    .fill(email);
  await dialog(page)
    .getByLabel(/^Rol asignado/)
    .selectOption('veterinarian');
  await dialog(page)
    .getByLabel(/^Motivo del cambio/)
    .fill('Alta autorizada por administrador ficticio');
  await dialog(page).getByRole('button', { name: 'Crear invitación', exact: true }).click();
  await expect(dialog(page)).not.toBeVisible();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  const staffContext = await browser.newContext(),
    staff = await staffContext.newPage();
  await staff.goto('/registro');
  for (const [label, value] of [
    ['Nombres', 'Personal'],
    ['Apellidos', 'Pruebas de alta'],
    ['Correo electrónico', email],
    ['Teléfono', '88880000'],
    ['Fecha de nacimiento', '1990-01-01'],
  ] as const)
    await staff.getByLabel(label, { exact: false }).fill(value);
  await staff.getByLabel(/^Nueva contraseña/).fill(fixturePassword);
  await staff.getByLabel(/^Confirmar contraseña/).fill(fixturePassword);
  await staff.getByLabel('Acepto las condiciones').check();
  await staff.getByRole('button', { name: 'Crear mi cuenta', exact: true }).click();
  await expect(
    staff.getByRole('status').filter({ hasText: 'Si la cuenta puede recibir' }),
  ).toBeVisible();
  const account = (
    await testPool.query<{ id: string }>('SELECT id FROM auth_user WHERE email=$1', [email])
  ).rows[0]!;
  trackFixture(account.id);
  const mail = await emailMessage(email, 'verification');
  expect(mail).toBeTruthy();
  await staff.goto(mail!.url);
  await staff.getByRole('button', { name: 'Confirmar mi correo', exact: true }).click();
  await expect(staff.getByRole('status')).toContainText('Tu correo está verificado');
  await staff.goto('/personal/activacion');
  await expect(staff).toHaveURL('/acceso');
  await staff.getByLabel('Correo electrónico').fill(email);
  await staff.getByLabel(/^Contraseña/).fill(fixturePassword);
  await staff.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(staff).toHaveURL('/personal/activacion');
  await expect(staff.getByRole('heading', { name: 'Veterinario', exact: true })).toBeVisible();
  await staff.getByLabel('Acepto incorporarme con este rol y sus permisos.').check();
  await staff.getByRole('button', { name: 'Aceptar invitación', exact: true }).click();
  await expect(staff.getByRole('status')).toContainText('Invitación aceptada');
  await login(staff, email, '/veterinario');
  await expect(staff.getByRole('heading', { name: 'Panel veterinario' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: email })).toContainText('Aceptada');
  await page.goto('/administracion/personal?q=' + email);
  await expect(page.getByRole('row').filter({ hasText: email })).toContainText('Veterinario');
  await page.getByRole('link', { name: 'Horario y servicios', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Agenda deshabilitada', exact: true }),
  ).toBeVisible();
  await staffContext.close();
});

test('administración responsive, accesibilidad, foco y textos extensos', async ({ page }) => {
  test.setTimeout(600000);
  const admin = await fixtureAccount('administrator'),
    owner = await fixtureAccount(),
    vet = await fixtureVeterinarian();
  await fixturePet(owner.id, 'Mascota ' + 'identificación extensa '.repeat(3).slice(0, 60));
  await login(page, admin.email);
  const category = await page.request.post('/api/v1/administrator/catalog', {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: {
      version: 0,
      reason: 'Evidencia visual ficticia',
      value: {
        kind: 'categories',
        code: 'qa-visual-' + randomUUID(),
        name: 'Categoría de demostración con un nombre extenso para comprobar reflujo y lectura en pantallas pequeñas',
        active: true,
        demonstration: true,
      },
    },
  });
  expect(category.status(), await category.text()).toBe(200);
  const pages = [
    ['inicio', '/administracion', 'Administración operativa'],
    ['personal', '/administracion/personal', 'Personal'],
    ['propietarios', '/administracion/propietarios', 'Propietarios'],
    ['mascotas', '/administracion/mascotas', 'Mascotas'],
    ...Object.entries({
      services: 'Servicios',
      diagnoses: 'Diagnósticos',
      specialties: 'Especialidades',
      categories: 'Categorías',
      products: 'Productos',
      suppliers: 'Proveedores',
    }).map(([kind, label]) => [kind, '/administracion/catalogos/' + kind, label]),
    ['invitaciones', '/administracion/invitaciones', 'Invitaciones de personal'],
    ['horario', '/administracion/horarios/' + vet.id, 'Horario y asignaciones'],
    ['auditoria', '/administracion/auditoria', 'Auditoría de cambios'],
  ];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 960 });
    for (const [name, path, title] of pages) {
      await page.goto(path!);
      await expect(page.locator('h1')).toHaveText(title!);
      await expect(page.getByText('Cargando tu información…', { exact: true })).not.toBeVisible();
      await settleVisualState(page);
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        `${name} ${width}: sin desbordamiento global`,
      ).toBe(true);
      await expect(page.locator('vite-error-overlay')).toHaveCount(0);
      expect(await page.title()).toContain('El Flaco');
      if (width === 1440 || width === 390) {
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        expect(axe.violations, `${name} ${width}`).toEqual([]);
      }
      if (
        (width === 1440 &&
          ['inicio', 'personal', 'categories', 'horario', 'auditoria'].includes(name!)) ||
        (width === 390 &&
          ['inicio', 'personal', 'mascotas', 'categories', 'horario'].includes(name!))
      )
        await page.screenshot({
          path: `docs/evidence/phase-7/${name}-${width}.png`,
          fullPage: true,
        });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/administracion/catalogos/products');
  const create = page.getByRole('button', { name: 'Crear registro', exact: true });
  await create.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await settleVisualState(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({
    path: 'docs/evidence/phase-7/producto-formulario-390.png',
    fullPage: true,
  });
  await page.keyboard.press('Escape');
  await expect(create).toBeFocused();
  await page.goto('/administracion/horarios/' + vet.id);
  await page.getByRole('button', { name: 'Editar horario y asignaciones', exact: true }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByLabel(/^Inicio del descanso 1/)).toHaveValue('12:00');
  await settleVisualState(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({
    path: 'docs/evidence/phase-7/horario-formulario-390.png',
    fullPage: true,
  });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Abrir navegación operativa' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Abrir navegación operativa' })).toBeFocused();
  expect(errors).toEqual([]);
});
test('administración con texto al 200 % y movimiento reducido en 360 px', async ({ page }) => {
  const admin = await fixtureAccount('administrator');
  await login(page, admin.email);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
    true,
  );
  await page.goto('/administracion');
  await expect(
    page.getByRole('heading', { name: 'Administración operativa', level: 1 }),
  ).toBeVisible();
  await settleVisualState(page);
  await expect(page.locator('.admin-home-card').first()).toHaveCSS('transition-duration', '0s');
  await page.setViewportSize({ width: 360, height: 900 });
  await page.addStyleTag({ content: 'html{font-size:200%}' });
  await settleVisualState(page);
  await expect(page.locator('h1')).toHaveText('Administración operativa');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  await page.screenshot({ path: 'docs/evidence/phase-7/inicio-texto-200-360.png', fullPage: true });
});
