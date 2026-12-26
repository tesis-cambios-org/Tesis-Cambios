import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { settleVisualState } from '../helpers/visual-state.js';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  fixtureAccount,
  fixturePassword,
  emailMessage,
  cleanupAuthFixtures,
  clearRateFixtures,
  testPool,
  trackFixture,
} from '../helpers/auth-fixtures.js';

test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
async function signIn(page: Page, email: string, password = fixturePassword) {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
}

test('registro → correo local → verificación → sesión → salida sincronizada entre pestañas', async ({
  page,
  context,
}) => {
  const email = `browser-registration-${randomUUID()}@example.test`;
  await page.goto('/registro');
  await page.getByLabel('Nombres').fill('María José');
  await page.getByLabel('Apellidos').fill('Pruebas del Portal');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Teléfono').fill('+505 8888-0000');
  await page.getByLabel('Fecha de nacimiento').fill('1993-06-14');
  await page.getByLabel(/^Nueva contraseña/).fill(fixturePassword);
  await page.getByLabel(/^Confirmar contraseña/).fill(fixturePassword);
  await page.getByLabel('Acepto las condiciones').check();
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Si la cuenta puede recibir' }),
  ).toBeVisible();
  const record = await testPool.query<{ id: string }>('SELECT id FROM auth_user WHERE email=$1', [
    email,
  ]);
  trackFixture(record.rows[0]!.id);
  await signIn(page, email);
  await expect(page.getByRole('alert')).toContainText('Verifica tu correo');
  const mail = await emailMessage(email, 'verification');
  expect(mail).toBeTruthy();
  await page.goto(mail!.url);
  await expect(page).toHaveURL('/verificar-correo');
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('status')).toContainText('Tu correo está verificado');
  await signIn(page, email);
  await expect(page).toHaveURL('/propietario');
  await expect(page.locator('h1')).toHaveText('Tu espacio en El Flaco');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Tu espacio en El Flaco');
  const cookie = (await context.cookies()).find(
    (cookie) => cookie.name === 'el-flaco-test.session_token',
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Lax');
  expect(
    await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })),
  ).toEqual({ local: 0, session: 0 });
  expect(await page.evaluate(() => document.cookie)).not.toContain('session_token');
  const second = await context.newPage();
  await second.goto('/propietario');
  await expect(second.locator('h1')).toHaveText('Tu espacio en El Flaco');
  await page.goto('/seguridad');
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await expect(page).toHaveURL('/acceso');
  await expect(second).toHaveURL('/acceso');
  await second.close();
});

test('formularios: validación, foco, contraseñas visibles, error de servidor y reintento', async ({
  page,
}) => {
  await page.goto('/registro');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByLabel('Nombres')).toBeFocused();
  await expect(
    page.getByText('Acepta las condiciones del prototipo para continuar.'),
  ).toBeVisible();
  await page.getByLabel(/^Nueva contraseña/).fill('Una frase de prueba');
  await page.getByLabel(/^Confirmar contraseña/).fill('Otra distinta');
  await page.getByRole('button', { name: 'Mostrar nueva contraseña', exact: true }).click();
  await expect(page.locator('#password')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ocultar nueva contraseña', exact: true }).click();
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible();
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill('qa@example.test');
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.route('**/api/v1/auth/sign-in/email', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'UNAVAILABLE',
          message: 'Servicio temporalmente no disponible.',
          requestId: 'test',
        },
      }),
    }),
  );
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Servicio temporalmente no disponible.');
  await expect(page.getByLabel('Correo electrónico')).toHaveValue('qa@example.test');
  await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeEnabled();
});

test('recuperación real invalida sesión anterior y admite la nueva contraseña', async ({
  page,
  browser,
}) => {
  const user = await fixtureAccount();
  await signIn(page, user.email);
  await expect(page).toHaveURL('/propietario');
  const anonymous = await browser.newContext();
  const recovery = await anonymous.newPage();
  await recovery.goto('/recuperar-contrasena');
  await recovery.getByLabel('Correo electrónico').fill(user.email);
  await recovery.getByRole('button', { name: 'Enviar enlace de recuperación' }).click();
  await expect(recovery.getByRole('status')).toContainText('Si la cuenta puede recibir');
  const mail = await emailMessage(user.email, 'reset');
  expect(mail).toBeTruthy();
  await recovery.goto(mail!.url);
  await expect(recovery).toHaveURL('/restablecer-contrasena');
  const newPassword = 'Una segunda frase segura 2026!';
  await recovery.getByLabel(/^Nueva contraseña/).fill(newPassword);
  await recovery.getByLabel(/^Confirmar contraseña/).fill(newPassword);
  await recovery.getByRole('button', { name: 'Actualizar contraseña' }).click();
  await expect(recovery.getByRole('status')).toContainText('Contraseña actualizada');
  await page.goto('/seguridad');
  await expect(page).toHaveURL('/acceso');
  await signIn(recovery, user.email, newPassword);
  await expect(recovery).toHaveURL('/propietario');
  await anonymous.close();
});

test('redirige cada rol a su espacio y rechaza rutas de otro rol', async ({ page }) => {
  for (const [role, path, title] of [
    ['owner', '/propietario', 'Tu espacio en El Flaco'],
    ['veterinarian', '/veterinario', 'Panel veterinario'],
    ['cashier', '/caja', 'Apertura y cierre de caja'],
    ['administrator', '/administracion', 'Administración operativa'],
  ] as const) {
    await page.context().clearCookies();
    const user = await fixtureAccount(role);
    await signIn(page, user.email);
    await expect(page).toHaveURL(path);
    await expect(page.locator('h1')).toHaveText(title);
    if (role !== 'owner') await expect(page.locator('.operational-sidebar')).toBeVisible();
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${role} at ${width}`,
      ).toBe(true);
      if (role !== 'owner' && width < 1024) {
        const toggle = page.getByRole('button', { name: /^(Abrir|Cerrar) navegación operativa$/ });
        await toggle.click();
        await expect(page.getByRole('navigation', { name: 'Acceso del personal' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(toggle).toBeFocused();
        await expect(page.getByRole('navigation', { name: 'Acceso del personal' })).toBeHidden();
      }
    }
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    await page.goto(role === 'owner' ? '/administracion' : '/propietario');
    await expect(page.locator('h1')).toHaveText('No tienes acceso a este espacio');
    await page.getByRole('link', { name: 'Ir a mi espacio' }).click();
    await expect(page).toHaveURL(path);
    await page.setViewportSize({ width: 1280, height: 900 });
  }
});

test('gestión de sesiones muestra y revoca otro dispositivo desde la interfaz', async ({
  page,
  browser,
}) => {
  const user = await fixtureAccount();
  await signIn(page, user.email);
  await expect(page).toHaveURL('/propietario');
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signIn(other, user.email);
  await expect(other).toHaveURL('/propietario');
  await page.goto('/seguridad');
  await expect(page.locator('.session-list li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Cerrar esta sesión' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'La sesión del otro dispositivo se cerró.' }),
  ).toBeVisible();
  await expect(page.locator('.session-list li')).toHaveCount(1);
  await other.goto('/seguridad');
  await expect(other).toHaveURL('/acceso');
  await otherContext.close();
});

test('enlaces inválidos tienen recuperación; sin sesión se redirige al acceso', async ({
  page,
}) => {
  for (const route of [
    '/seguridad',
    '/propietario/mascotas',
    '/veterinario',
    '/caja',
    '/administracion',
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL('/acceso');
  }
  await page.goto('/verificar-correo#token=invalid-but-long-enough');
  await expect(page).toHaveURL('/verificar-correo');
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('alert')).toContainText('El enlace caducó');
  await page.getByRole('button', { name: 'Solicitar otro enlace', exact: true }).click();
  await expect(page.getByLabel('Correo electrónico')).toBeVisible();
  await page.goto('/restablecer-contrasena');
  await expect(
    page.getByRole('heading', { name: 'Necesitas un enlace de recuperación' }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = 'token=another-invalid-token';
  });
  await expect(page.getByLabel(/^Nueva contraseña/)).toBeVisible();
  await expect(page).toHaveURL('/restablecer-contrasena');
  await page.goto('/restablecer-contrasena');
  await page.getByRole('link', { name: 'Solicitar otro enlace' }).click();
  await expect(page).toHaveURL('/recuperar-contrasena');
});

test('siete anchuras, teclado y axe en las páginas de autenticación', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      '/acceso',
      '/registro',
      '/verificar-correo',
      '/recuperar-contrasena',
      '/restablecer-contrasena',
      '/terminos',
      '/privacidad',
    ]) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      '/acceso',
      '/registro',
      '/verificar-correo',
      '/recuperar-contrasena',
      '/restablecer-contrasena',
    ]) {
      await page.goto(route);
      const submit = page.locator('.auth-card button[type="submit"]');
      if (await submit.count()) await expect(submit).toBeEnabled();
      await settleVisualState(page);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(result.violations, `${route} ${width}`).toEqual([]);
    }
  }
  await page.goto('/registro');
  await page.getByLabel('Nombres').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Apellidos')).toBeFocused();
  await page.addStyleTag({ content: 'html {font-size:200%}' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('capturas finales de autenticación y seguridad de cuenta', async ({ page }) => {
  const user = await fixtureAccount();
  for (const [width, name] of [
    [1440, 'desktop'],
    [390, 'mobile'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const [route, view] of [
      ['/acceso', 'login'],
      ['/registro', 'register'],
      ['/verificar-correo', 'verify'],
    ]) {
      await page.goto(route!);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(tmpdir(), `el-flaco-phase3-${view}-${name}.png`),
        fullPage: true,
        animations: 'disabled',
      });
    }
  }
  await signIn(page, user.email);
  await expect(page).toHaveURL('/propietario');
  await page.goto('/seguridad');
  await expect(page.locator('.session-list li')).toHaveCount(1);
  await page.getByText('Información del navegador', { exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.screenshot({
    path: join(tmpdir(), 'el-flaco-phase3-security-mobile.png'),
    fullPage: true,
    animations: 'disabled',
  });
});
