import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { settleVisualState } from '../helpers/visual-state.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const widths = [1920, 1440, 1280, 1024, 768, 390, 360];
const routes = [
  '/',
  '/base',
  '/base/propietario',
  '/base/veterinario',
  '/base/caja',
  '/base/administracion',
  '/contacto',
  '/acceso',
];

test('rutas base renderizan a siete anchuras sin errores ni desbordamiento general', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page).toHaveTitle(/El Flaco/);
      if (route === '/') {
        const menuToggle = page.getByRole('button', { name: 'Abrir menú' });
        if (width >= 1024) await expect(menuToggle).toBeHidden();
        else await expect(menuToggle).toBeVisible();
      }
      expect(await page.locator('vite-error-overlay').count()).toBe(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test('navegación móvil abre, cierra con Escape y navega al contacto', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: /^(Abrir|Cerrar) menú$/ });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page
    .getByRole('navigation', { name: 'Navegación móvil' })
    .getByRole('link', { name: 'Contacto' })
    .click();
  await expect(page).toHaveURL('/contacto');
  await expect(page.locator('h1')).toHaveText('Contacto');
  await expect(page.getByRole('navigation', { name: 'Navegación móvil' })).toBeHidden();
});

test('las rutas secundarias y vistas contextuales son navegables', async ({ page }) => {
  for (const route of [
    '/servicios',
    '/equipo',
    '/nosotros',
    '/privacidad',
    '/terminos',
    '/base/propietario/mascotas',
    '/base/propietario/citas',
    '/base/propietario/notificaciones',
    '/base/propietario/perfil',
    '/base/veterinario/agenda',
    '/base/veterinario/pacientes',
    '/base/caja/ventas',
    '/base/caja/recetas',
    '/base/caja/historial',
    '/base/administracion/personal',
    '/base/administracion/servicios',
    '/base/administracion/inventario',
    '/base/administracion/reportes',
  ]) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('h1')).not.toContainText('no encontrada');
    await expect(page.locator('main')).not.toBeEmpty();
  }
});

test('formulario valida, mantiene valores y aclara que no guarda datos', async ({ page }) => {
  await page.goto('/base');
  await page.getByRole('button', { name: 'Comprobar campos' }).click();
  await expect(page.getByText('Escribe al menos 2 caracteres.')).toBeVisible();
  await expect(page.getByLabel('Nombre de ejemplo')).toBeFocused();
  await page.getByLabel('Nombre de ejemplo').fill('Copo');
  await page.getByLabel('Especie', { exact: false }).selectOption('rabbit');
  await page.getByRole('button', { name: 'Comprobar campos' }).click();
  await expect(
    page.getByText('Revisión local completada. Los datos no se han guardado ni enviado.'),
  ).toBeVisible();
  await expect(page.getByLabel('Nombre de ejemplo')).toHaveValue('Copo');
});

test('diálogo retiene foco, permite Escape y devuelve foco al activador', async ({ page }) => {
  await page.goto('/base');
  const trigger = page.getByRole('button', { name: 'Qué incluye esta entrega' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('tabla filtra, pagina y conserva el estado del plan', async ({ page }) => {
  await page.goto('/base');
  await page.getByRole('button', { name: 'Página siguiente' }).click();
  await expect(page.getByText('Página 2 de 3 · 10 etapas')).toBeVisible();
  await page.getByRole('button', { name: 'Pendientes', exact: true }).click();
  await expect(page.getByText('Página 1 de 2 · 6 etapas')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Base técnica y sistema de diseño' })).toHaveCount(0);
});

test('conexión real, carga y recuperación de error de API', async ({ page }) => {
  await page.goto('/base');
  await expect(page.getByText('API disponible', { exact: true })).toBeVisible();
  await page.route('**/api/v1/health', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'UNAVAILABLE',
          message: 'Servicio temporalmente no disponible.',
          requestId: 'test',
        },
      }),
    });
  });
  await page.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(page.getByText('Servicio temporalmente no disponible.')).toBeVisible();
  await page.unroute('**/api/v1/health');
  await page.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(page.getByText('API disponible', { exact: true })).toBeVisible();
  let releaseResponse!: () => void;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  await page.route('**/api/v1/health', async (route) => {
    await responseGate;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Volver a comprobar' }).click();
  try {
    await expect(page.getByText('Consultando el servicio…')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Volver a comprobar' })).toBeDisabled();
  } finally {
    releaseResponse();
  }
  await expect(page.getByText('API disponible', { exact: true })).toBeVisible();
});

test('layouts operativos adaptan navegación móvil; acceso real requiere sesión', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/base/administracion');
  await page.getByRole('button', { name: 'Abrir navegación' }).click();
  await page.getByRole('link', { name: 'Farmacia e inventario', exact: true }).click();
  await expect(page.locator('h1')).toHaveText('Farmacia e inventario');
  await expect(page.getByRole('navigation', { name: 'Panel de Administración' })).toBeHidden();
  await page.goto('/propietario');
  await expect(page).toHaveURL('/acceso');
  await expect(page.locator('h1')).toHaveText('Iniciar sesión');
  await expect(page.locator('input[type=password]')).toBeVisible();
  await page.goto('/ruta-inexistente');
  await expect(page.locator('h1')).toHaveText('No encontramos esta página');
});

test('accesibilidad automatizada de layouts, controles, diálogo y movimiento reducido', async ({
  page,
}) => {
  for (const route of ['/', '/base', '/base/propietario', '/base/administracion', '/contacto']) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    await settleVisualState(page);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations,
      `${route}: ${JSON.stringify(results.violations.map((item) => ({ id: item.id, nodes: item.nodes.map((node) => node.target) })))}`,
    ).toEqual([]);
  }
  await page.goto('/base');
  await page.getByRole('button', { name: 'Qué incluye esta entrega' }).click();
  await settleVisualState(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(
    await page
      .locator('.space-link')
      .first()
      .evaluate((element) => getComputedStyle(element).transitionDuration),
  ).toBe('0s');
});

test('capturas de referencia finales', async ({ page }) => {
  for (const [width, name, route] of [
    [1440, 'desktop', '/base'],
    [390, 'mobile', '/base'],
    [1440, 'operational', '/base/veterinario'],
    [1440, 'home', '/'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('h1')).toBeVisible();
    if (route === '/base')
      await expect(page.getByText('API disponible', { exact: true })).toBeVisible();
    await page.screenshot({ path: join(tmpdir(), `el-flaco-phase1-${name}.png`), fullPage: true });
  }
});
