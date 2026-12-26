import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, readFile } from 'node:fs/promises';
import {
  fixtureAccount,
  fixturePassword,
  clearRateFixtures,
  cleanupAuthFixtures,
} from '../helpers/auth-fixtures.js';
import { settleVisualState } from '../helpers/visual-state.js';

test.use({ actionTimeout: 15000 });
test.afterAll(async () => cleanupAuthFixtures());
test('reportes: navegación, filtros, Excel, PDF, teclado y siete anchuras', async ({ page }) => {
  test.setTimeout(240000);
  await clearRateFixtures();
  const admin = await fixtureAccount('administrator');
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(admin.email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL('/administracion');
  await page.getByRole('heading', { name: 'Reportes y supervisión' }).click();
  await expect(
    page.getByRole('heading', { name: 'Reportes y supervisión', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Operación del período' })).toBeVisible();
  await expect(page).toHaveTitle(/El Flaco/u);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text());
  });
  await mkdir('docs/evidence/phase-10', { recursive: true });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Managua' }).format(
    new Date(),
  );
  for (const kind of ['overview', 'agenda', 'inventory', 'commerce']) {
    await page.goto(`/administracion/reportes?kind=${kind}&from=${today}&to=${today}`);
    await expect(page.locator('.report-section').first()).toBeVisible();
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await settleVisualState(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        `${kind} ${width}`,
      ).toBe(false);
      await expect(page.locator('vite-error-overlay')).toHaveCount(0);
      if (width === 1440 || width === 390) {
        const a11y = await new AxeBuilder({ page }).analyze();
        expect(a11y.violations).toEqual([]);
        await page.screenshot({
          path: `docs/evidence/phase-10/reportes-${kind}-${width}.png`,
          fullPage: true,
        });
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/administracion/reportes?kind=agenda&from=${today}&to=${today}`);
  await expect(page.getByRole('heading', { name: 'Estados de citas' })).toBeVisible();
  await page.getByLabel('Veterinario', { exact: true }).focus();
  await expect(page.getByLabel('Veterinario', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Especie', { exact: true })).toBeFocused();
  await page.getByLabel('Especie', { exact: true }).selectOption('cat');
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  await expect(page).toHaveURL(/species=cat/u);
  await expect(page.locator('.report-output')).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar a Excel (.xml)', exact: true }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toContain('reporte-agenda');
  await file.saveAs('docs/evidence/phase-10/reporte-agenda.xml');
  const xml = await readFile('docs/evidence/phase-10/reporte-agenda.xml', 'utf8');
  expect(
    await page.evaluate(
      (text) =>
        new DOMParser().parseFromString(text, 'application/xml').querySelector('parsererror')
          ?.textContent ?? '',
      xml,
    ),
  ).toBe('');
  expect(xml).toContain('Especie');
  expect(xml).toContain('Gato');
  await page.emulateMedia({ media: 'print' });
  await page.pdf({
    path: 'docs/evidence/phase-10/reporte-agenda.pdf',
    format: 'A4',
    printBackground: true,
  });
  await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(
    false,
  );
  await page.goto('/administracion/reportes?kind=agenda&from=2026-12-14&to=2026-01-01');
  await expect(
    page.getByText('Revisa fechas y filtros. El intervalo máximo es de 366 días.', { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
