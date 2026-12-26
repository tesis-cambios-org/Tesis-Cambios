import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  fixtureAccount,
  fixtureVeterinarian,
  fixturePet,
  fixturePassword,
  clearRateFixtures,
  cleanupAuthFixtures,
  testPool,
} from '../helpers/auth-fixtures.js';
import type { Booking } from '@el-flaco/contracts';
test.use({ actionTimeout: 15000 });
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
const origin = 'http://127.0.0.1:4173';
const headers = { Origin: origin, 'X-El-Flaco-Request': '1' };
const serviceId = '10000000-0000-4000-8000-000000000001';
function futureDate(week = 0) {
  const date = new Date(Date.now() + (7 + week * 7) * 86400000);
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
async function login(page: Page, email: string, staff = false) {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL(staff ? '/veterinario' : '/propietario');
}
async function apiLogin(context: BrowserContext, email: string) {
  const response = await context.request.post('/api/v1/auth/sign-in/email', {
    headers,
    data: { email, password: fixturePassword, rememberMe: false },
  });
  expect(response.status()).toBe(200);
}
async function apiCreate(
  context: BrowserContext,
  petId: string,
  vetId: string,
  week = 0,
  hour = 8,
): Promise<Booking> {
  const response = await context.request.post('/api/v1/owner/appointments', {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: {
      petId,
      serviceId,
      veterinarianId: vetId,
      date: futureDate(week),
      hour,
      reason: 'Consulta de prueba en navegador',
      observations: 'Datos ficticios de QA',
      urgency: 'normal',
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<Booking>;
}
async function apiAction(
  context: BrowserContext,
  item: Booking,
  action: Record<string, unknown>,
): Promise<Booking> {
  const response = await context.request.post(
    `/api/v1/veterinarian/appointments/${item.id}/actions`,
    {
      headers: { ...headers, 'Idempotency-Key': randomUUID() },
      data: { version: item.version, ...action },
    },
  );
  expect(response.status(), await response.text()).toBe(200);
  return response.json() as Promise<Booking>;
}
async function fillBooking(page: Page, petId: string, vetId: string, week = 0, hour = 8) {
  await page.getByLabel(/^Mascota/).selectOption(petId);
  await page.getByLabel(/^Servicio/).selectOption(serviceId);
  await page.getByLabel(/^Veterinario/).selectOption(vetId);
  await page.getByLabel('Fecha de la cita').fill(futureDate(week));
  await page
    .getByRole('radio', {
      name: `${String(hour).padStart(2, '0')}:00–${String(hour + 1).padStart(2, '0')}:00`,
    })
    .check();
  await page.getByLabel(/^Motivo/).fill('Consulta de prueba desde el formulario');
}
test('entrada pública conserva servicio, solicitud real y confirmación veterinaria', async ({
  page,
  browser,
}) => {
  const owner = await fixtureAccount();
  const vet = await fixtureVeterinarian();
  const pet = await fixturePet(owner.id);
  await page.goto('/agendar?servicio=consulta-general');
  await page.getByRole('link', { name: 'Continuar con mi cuenta' }).click();
  await expect(page).toHaveURL('/acceso');
  await page.getByLabel('Correo electrónico').fill(owner.email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL('/propietario/citas/nueva?servicio=consulta-general');
  await expect(page.getByLabel(/^Servicio/)).toHaveValue(serviceId);
  await fillBooking(page, pet.id, vet.id);
  await page.getByLabel('Urgencia percibida').selectOption('emergency');
  await expect(page.getByText('La agenda no atiende emergencias', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Revisar solicitud' }).click();
  await expect(page.getByRole('dialog')).toContainText(pet.name);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Revisar solicitud' })).toBeFocused();
  await page.getByRole('button', { name: 'Revisar solicitud' }).click();
  await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
  await expect(page).toHaveURL(/\/propietario\/citas\/[a-f0-9-]{36}$/);
  await expect(page.getByText('Pendiente de confirmación', { exact: true })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  await page.reload();
  await expect(page.getByText('Solicitud recibida.', { exact: false })).toBeVisible();
  const staffContext = await browser.newContext({ baseURL: origin });
  const staff = await staffContext.newPage();
  await login(staff, vet.email, true);
  await staff.getByRole('link', { name: 'Solicitudes y citas' }).click();
  await expect(staff.getByRole('heading', { name: 'Mis citas asignadas' })).toBeVisible();
  await staff.getByRole('link', { name: 'Ver detalle' }).click();
  await staff.getByRole('button', { name: 'Confirmar cita', exact: true }).click();
  await staff.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(staff.getByText('Confirmada', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar estado' }).click();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await page.goto('/propietario/notificaciones');
  await expect(page.getByText('El veterinario confirmó tu cita.', { exact: true })).toBeVisible();
  const row = await testPool.query('SELECT status FROM agenda_appointment WHERE id=$1', [id]);
  expect(row.rows[0].status).toBe('confirmed');
  await staffContext.close();
});

test('propuesta, conservación del original, aceptación y cambio del propietario requieren confirmación', async ({
  page,
  browser,
}) => {
  const owner = await fixtureAccount();
  const vet = await fixtureVeterinarian();
  const pet = await fixturePet(owner.id);
  await login(page, owner.email);
  let item = await apiCreate(page.context(), pet.id, vet.id, 1);
  const staffContext = await browser.newContext({ baseURL: origin });
  await apiLogin(staffContext, vet.email);
  item = await apiAction(staffContext, item, { action: 'confirm' });
  const staff = await staffContext.newPage();
  await staff.goto('/veterinario/citas/' + item.id);
  await staff.getByRole('button', { name: 'Proponer otro horario' }).click();
  await staff.getByLabel('Nueva fecha').fill(futureDate(1));
  await staff.getByRole('radio', { name: '09:00–10:00' }).check();
  await staff
    .getByRole('dialog', { name: 'Proponer otro horario' })
    .getByLabel(/^Motivo/)
    .fill('Propuesta de cambio para prueba');
  await staff.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(staff.getByText('Cambio propuesto', { exact: true })).toBeVisible();
  await page.goto('/propietario/citas/' + item.id);
  await expect(
    page.getByRole('heading', { name: 'El veterinario propone otro horario' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Conservar horario original' }).click();
  await page.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await staff.getByRole('button', { name: 'Actualizar estado' }).click();
  await staff.getByRole('button', { name: 'Proponer otro horario' }).click();
  await staff.getByLabel('Nueva fecha').fill(futureDate(1));
  await staff.getByRole('radio', { name: '10:00–11:00' }).check();
  await staff
    .getByRole('dialog', { name: 'Proponer otro horario' })
    .getByLabel(/^Motivo/)
    .fill('Segunda propuesta para prueba');
  await staff.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(staff.getByText('Cambio propuesto', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar estado' }).click();
  await page.getByRole('button', { name: 'Aceptar propuesta' }).click();
  await page.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'El veterinario propone otro horario' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Cambiar horario', exact: true }).click();
  await page.getByLabel('Nueva fecha').fill(futureDate(1));
  await page.getByRole('radio', { name: '11:00–12:00' }).check();
  await page.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(page.getByText('Pendiente de confirmación', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar cita', exact: true }).click();
  await page.getByLabel(/^Motivo/).fill('Cancelación solicitada para prueba');
  await page.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Historial de la solicitud' })).toBeVisible();
  await staffContext.close();
});

test('carrera tras consultar disponibilidad conserva datos y recupera horarios; aislamiento y vencimiento', async ({
  page,
  browser,
}) => {
  const owner = await fixtureAccount();
  const other = await fixtureAccount();
  const vet = await fixtureVeterinarian();
  const pet = await fixturePet(owner.id);
  const alternate = await fixturePet(owner.id, 'Otra mascota ficticia');
  await login(page, owner.email);
  await page.goto('/propietario/citas/nueva');
  await fillBooking(page, pet.id, vet.id, 2);
  const winner = await apiCreate(page.context(), alternate.id, vet.id, 2);
  await page.getByRole('button', { name: 'Revisar solicitud' }).click();
  await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Ese horario no está disponible');
  await expect(page.getByLabel(/^Motivo/)).toHaveValue('Consulta de prueba desde el formulario');
  await expect(page.getByRole('radio', { name: '08:00–09:00' })).toHaveCount(0);
  const foreignContext = await browser.newContext({ baseURL: origin });
  await apiLogin(foreignContext, other.email);
  const foreign = await foreignContext.newPage();
  await foreign.goto('/propietario/citas/' + winner.id);
  await expect(foreign.getByRole('alert')).toContainText('No encontramos esta cita en tu cuenta');
  await expect(foreign.getByText('Otra mascota ficticia', { exact: true })).toHaveCount(0);
  await foreignContext.close();
  await testPool.query(
    "UPDATE agenda_appointment SET pending_until=now()-interval '1 second' WHERE id=$1",
    [winner.id],
  );
  await page.goto('/propietario/citas/' + winner.id);
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible();
  await expect(page.getByText('Reserva temporal vencida', { exact: true })).toBeVisible();
});

test('agenda responsive, teclado, errores, axe y capturas de propietario y veterinario', async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const owner = await fixtureAccount();
  const vet = await fixtureVeterinarian();
  const pet = await fixturePet(
    owner.id,
    'Canela de prueba con un nombre largo para comprobar el ajuste de texto en móvil',
  );
  await login(page, owner.email);
  const item = await apiCreate(page.context(), pet.id, vet.id, 3);
  const staffContext = await browser.newContext({ baseURL: origin });
  await apiLogin(staffContext, vet.email);
  const staff = await staffContext.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  staff.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/propietario/citas/nueva');
  await page.getByRole('button', { name: 'Revisar solicitud' }).click();
  await expect(page.getByLabel(/^Mascota/)).toBeFocused();
  const ownerRoutes = [
    ['/propietario/citas', 'list'],
    ['/propietario/citas/nueva', 'form'],
    ['/propietario/citas/' + item.id, 'detail'],
  ] as const;
  const staffRoutes = [
    ['/veterinario/citas', 'staff-list'],
    ['/veterinario/citas/' + item.id, 'staff-detail'],
  ] as const;
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    for (const [target, routes] of [
      [page, ownerRoutes],
      [staff, staffRoutes],
    ] as const) {
      await target.setViewportSize({ width, height: 900 });
      for (const [route, label] of routes) {
        await target.goto(route);
        await expect(target.locator('h1')).toBeVisible();
        await expect(target.getByText('Cargando tu información…')).toHaveCount(0);
        await target.evaluate(() => document.fonts.ready);
        expect(
          await target.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          `${label} ${width}`,
        ).toBe(true);
        if (width === 1440 || width === 390) {
          const results = await new AxeBuilder({ page: target }).analyze();
          expect(results.violations, `${label} ${width}`).toEqual([]);
          await target.screenshot({
            path: join(
              tmpdir(),
              `el-flaco-phase5-${label}-${width === 1440 ? 'desktop' : 'mobile'}.png`,
            ),
            fullPage: true,
            animations: 'disabled',
          });
        }
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/propietario/citas/nueva');
  await fillBooking(page, pet.id, vet.id, 3, 9);
  await page.getByRole('button', { name: 'Revisar solicitud' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Volver a editar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Revisar solicitud' })).toBeFocused();
  await page.setViewportSize({ width: 360, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await staffContext.close();
});

test('estados vacíos y error de catálogo con reintento explícito', async ({ page }) => {
  const owner = await fixtureAccount();
  await login(page, owner.email);
  await page.goto('/propietario/citas');
  await expect(page.getByRole('heading', { name: 'Aún no hay citas en esta vista' })).toBeVisible();
  await page.route('**/api/v1/owner/booking-catalog', async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as { veterinarians: unknown[] };
    data.veterinarians = [];
    await route.fulfill({ response, json: data });
  });
  await page.goto('/propietario/citas/nueva');
  await expect(
    page.getByRole('heading', {
      name: 'Aún no hay veterinarios habilitados para recibir solicitudes',
    }),
  ).toBeVisible();
  await page.unroute('**/api/v1/owner/booking-catalog');
  await page.route('**/api/v1/owner/booking-catalog', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'UNAVAILABLE',
          message: 'Catálogo temporalmente no disponible.',
          requestId: 'qa-simulation',
        },
      }),
    }),
  );
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Catálogo temporalmente no disponible.');
  await page.unroute('**/api/v1/owner/booking-catalog');
  await page.getByRole('button', { name: 'Volver a cargar' }).click();
  await expect(page.getByText('Cargando tu información…')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
