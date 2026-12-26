import { test, expect, type Page } from '@playwright/test';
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
import { settleVisualState } from '../helpers/visual-state.js';
test.use({ actionTimeout: 15000 });
test.beforeEach(async () => clearRateFixtures());
test.afterAll(async () => cleanupAuthFixtures());
const headers = { Origin: 'http://127.0.0.1:4173', 'X-El-Flaco-Request': '1' };
async function login(page: Page, email: string, staff = false) {
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel(/^Contraseña/).fill(fixturePassword);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await expect(page).toHaveURL(staff ? '/veterinario' : '/propietario');
}
async function appointment(owner: string, vet: string, pet: string) {
  const id = randomUUID();
  await testPool.query(
    `INSERT INTO agenda_appointment(id,code,owner_id,pet_id,service_id,veterinarian_id,starts_at,ends_at,status,reason,urgency) VALUES($1,$2,$3,$4,'10000000-0000-4000-8000-000000000001',$5,date_trunc('day',now())-interval '1 day'+interval '14 hour',date_trunc('day',now())-interval '1 day'+interval '15 hour','confirmed','Atención ficticia de navegador','normal')`,
    [id, 'QA-UI-' + id, owner, pet, vet],
  );
  return id;
}
test('flujo clínico completo: consulta, corrección, farmacia y publicación privada', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    pet = await fixturePet(owner.id);
  const appointmentId = await appointment(owner.id, vet.id, pet.id);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/privacidad');
  await expect(
    page.getByText('El módulo veterinario guarda consultas', { exact: false }),
  ).toBeVisible();
  await login(page, vet.email, true);
  await expect(page.getByRole('heading', { name: 'Panel veterinario' })).toBeVisible();
  await page.goto('/veterinario/citas/' + appointmentId);
  await page.getByRole('button', { name: 'Iniciar consulta', exact: true }).click();
  await expect(page).toHaveURL(/\/veterinario\/consultas\//);
  const consultationId = page.url().split('/').pop()!;
  await page.getByLabel('Notas internas (privadas)').fill('NOTA INTERNA NO PUBLICAR');
  await page.getByLabel('Peso (kg)').fill('4.25');
  await page.getByRole('button', { name: 'Añadir diagnóstico', exact: true }).click();
  await page.getByLabel('Detalle diagnóstico 1').fill('Diagnóstico ficticio registrado por QA');
  await page.getByRole('button', { name: 'Añadir medicamento', exact: true }).click();
  for (const [label, value] of [
    ['Medicamento 1', 'Producto ficticio de QA'],
    ['Dosis 1', 'Texto profesional de prueba'],
    ['Vía 1', 'Prueba'],
    ['Frecuencia 1', 'Prueba'],
    ['Duración 1', 'Prueba'],
    ['Unidad 1', 'unidad'],
    ['Indicaciones 1', 'Solo ejemplo ficticio'],
  ])
    await page.getByLabel(new RegExp('^' + label + '(?: |$)')).fill(value!);
  await page.getByRole('button', { name: 'Añadir aplicación', exact: true }).click();
  await page.getByLabel('Nombre de aplicación 1').fill('Vacuna ficticia');
  await page.getByLabel(/^Lote 1/).fill('QA-ONLY');
  await page.getByLabel('Fecha de aplicación 1').fill('2026-01-01');
  await page.getByRole('button', { name: 'Añadir procedimiento', exact: true }).click();
  await page.getByRole('button', { name: 'Añadir examen', exact: true }).click();
  await page.getByLabel('Tipo de examen 1').fill('Examen ficticio');
  await page.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await expect(page.getByText('Operación registrada.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Peso (kg)')).toHaveValue('4.25');
  await page.getByRole('button', { name: 'Finalizar consulta', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Finalizar esta consulta' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Finalizar consulta', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Finalizar consulta', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar finalización', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Publicación y farmacia' })).toBeVisible();
  await page.getByRole('button', { name: 'Solicitar farmacia', exact: true }).click();
  await expect(page.getByText('1 solicitud(es) de farmacia', { exact: false })).toBeVisible();
  const ownerContext = await browser.newContext(),
    ownerPage = await ownerContext.newPage();
  await login(ownerPage, owner.email);
  await ownerPage.goto(`/propietario/mascotas/${pet.id}/registros/history`);
  await expect(ownerPage.getByRole('heading', { name: 'Sin documentos publicados' })).toBeVisible();
  await page.getByRole('button', { name: 'Publicar resumen', exact: true }).click();
  await expect(page.getByText('Resumen · Versión', { exact: false })).toBeVisible();
  await ownerPage.reload();
  await expect(
    ownerPage.getByText('Diagnóstico ficticio registrado por QA', { exact: false }),
  ).toBeVisible();
  await expect(ownerPage.getByText('NOTA INTERNA NO PUBLICAR')).toHaveCount(0);
  await expect(ownerPage.getByText('Producto ficticio de QA')).toHaveCount(0);
  await page.getByRole('button', { name: 'Publicar receta', exact: true }).click();
  await ownerPage.goto(`/propietario/mascotas/${pet.id}/registros/prescriptions`);
  await expect(ownerPage.getByText('Producto ficticio de QA', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Corregir consulta con auditoría', exact: true }).click();
  await page.getByLabel('Recomendaciones', { exact: true }).fill('Recomendación corregida de QA');
  await page.getByLabel('Motivo de la corrección').fill('Aclaración profesional de prueba');
  await page.getByRole('button', { name: 'Guardar corrección auditada', exact: true }).click();
  await expect(page.getByText('Aclaración profesional de prueba', { exact: false })).toBeVisible();
  await ownerPage.goto(`/propietario/mascotas/${pet.id}/registros/history`);
  await expect(ownerPage.getByText('Recomendación corregida de QA')).toHaveCount(0);
  await page.getByRole('button', { name: 'Publicar resumen', exact: true }).click();
  await ownerPage.reload();
  await expect(ownerPage.getByText('Recomendación corregida de QA')).toBeVisible();
  await page.getByLabel('Fecha del resultado').fill('2026-01-01');
  await page.getByLabel('Archivo del resultado').setInputFiles({
    name: 'qa-result.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nPrueba ficticia QA\n%%EOF'),
  });
  await page.getByRole('button', { name: 'Guardar resultado privado' }).click();
  await expect(
    page
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: 'Descargar qa-result.pdf', exact: true }) }),
  ).toContainText('Privado');
  await page.getByRole('button', { name: 'Publicar exámenes', exact: true }).click();
  await ownerPage.goto(`/propietario/mascotas/${pet.id}/registros/exams`);
  await expect(ownerPage.getByRole('link', { name: 'Descargar qa-result.pdf' })).toBeVisible();
  const download = await ownerPage
    .context()
    .request.get(`/api/v1/owner/clinical/pets/${pet.id}/exams`);
  expect(download.status()).toBe(200);
  expect(
    (await testPool.query('SELECT status FROM agenda_appointment WHERE id=$1', [appointmentId]))
      .rows[0].status,
  ).toBe('completed');
  expect(
    (
      await testPool.query(
        'SELECT count(*)::int n FROM clinical_pharmacy_request WHERE consultation_id=$1',
        [consultationId],
      )
    ).rows[0].n,
  ).toBe(1);
  expect(errors).toEqual([]);
  await ownerContext.close();
});

test('clínica responsive, teclado, estados vacíos y documentos publicados', async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  const owner = await fixtureAccount(),
    vet = await fixtureVeterinarian(),
    pet = await fixturePet(
      owner.id,
      'Canela con nombre de prueba extenso para verificar el expediente y sus documentos'.slice(
        0,
        79,
      ),
    );
  const appointmentId = await appointment(owner.id, vet.id, pet.id);
  await login(page, vet.email, true);
  const started = await page.request.post(
    `/api/v1/veterinarian/clinical/appointments/${appointmentId}/start`,
    { headers: { ...headers, 'Idempotency-Key': randomUUID() }, data: { appointmentVersion: 1 } },
  );
  expect(started.status()).toBe(200);
  let item = await started.json();
  const draftId = item.id;
  const ownerContext = await browser.newContext(),
    ownerPage = await ownerContext.newPage();
  await login(ownerPage, owner.email);
  const vetSurfaces = [
    ['dashboard', '/veterinario', 'Panel veterinario'],
    ['calendar', '/veterinario/agenda', 'Tu calendario'],
    ['calendar-week', '/veterinario/agenda', 'Tu calendario'],
    ['calendar-month', '/veterinario/agenda', 'Tu calendario'],
    ['patients', '/veterinario/pacientes', 'Pacientes y expedientes'],
    ['patient', '/veterinario/pacientes/' + pet.id, 'Expediente clínico'],
    ['draft', '/veterinario/consultas/' + draftId, 'Consulta veterinaria'],
  ];
  async function inspect(target: Page, name: string, path: string, title: string) {
    await target.goto(path);
    await expect(target).toHaveURL(path);
    await expect(target).toHaveTitle(/El Flaco/);
    await expect(target.locator('vite-error-overlay')).toHaveCount(0);
    await expect(target.getByRole('heading', { name: title, exact: true })).toBeVisible();
    if (name === 'calendar-week' || name === 'calendar-month') {
      await target
        .getByLabel('Vista del calendario')
        .selectOption(name === 'calendar-week' ? 'week' : 'month');
      await expect(
        target.locator('.clinical-calendar--' + (name === 'calendar-week' ? 'week' : 'month')),
      ).toBeVisible();
      if (name === 'calendar-week')
        await expect(target.locator('.clinical-calendar-day')).toHaveCount(7);
      else
        await expect
          .poll(() => target.locator('.clinical-calendar-day').count())
          .toBeGreaterThanOrEqual(28);
    }
    await expect(target.getByText('Cargando tu información…')).toHaveCount(0);
    for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
      await target.setViewportSize({ width, height: 960 });
      await settleVisualState(target);
      expect(
        await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        name + ' ' + width,
      ).toBe(true);
      if (width === 1440 || width === 390) {
        const axe = await new AxeBuilder({ page: target })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(axe.violations, name + ' ' + width).toEqual([]);
        if (
          [
            'dashboard',
            'calendar-week',
            'calendar-month',
            'patient',
            'draft',
            'published-history',
          ].includes(name)
        )
          await target.screenshot({
            path: join(tmpdir(), `el-flaco-phase6-${name}-${width}.png`),
            fullPage: true,
          });
      }
    }
  }
  for (const [name, path, title] of vetSurfaces) await inspect(page, name!, path!, title!);
  await page.setViewportSize({ width: 390, height: 960 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/veterinario/consultas/' + draftId);
  await expect(page.getByLabel('Motivo de consulta')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir navegación operativa' }).click();
  await expect(page.getByRole('navigation', { name: 'Acceso del personal' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Abrir navegación operativa' })).toBeFocused();
  item.content.diagnoses = [
    {
      catalogId: '20000000-0000-4000-8000-000000000001',
      certainty: 'preliminary',
      detail: 'Evaluación de prueba',
    },
  ];
  const final = await page.request.post(
    `/api/v1/veterinarian/clinical/consultations/${draftId}/finalize`,
    {
      headers: { ...headers, 'Idempotency-Key': randomUUID() },
      data: { version: item.version, content: item.content },
    },
  );
  expect(final.status()).toBe(200);
  item = await final.json();
  for (const section of ['history', 'prescriptions', 'vaccines', 'exams']) {
    const r = await page.request.post(
      `/api/v1/veterinarian/clinical/consultations/${draftId}/publish`,
      {
        headers: { ...headers, 'Idempotency-Key': randomUUID() },
        data: { version: item.version, section },
      },
    );
    expect(r.status()).toBe(200);
  }
  await inspect(page, 'completed', '/veterinario/consultas/' + draftId, 'Consulta veterinaria');
  for (const [section, title] of [
    ['history', 'Historia clínica'],
    ['prescriptions', 'Recetas'],
    ['vaccines', 'Vacunación y desparasitación'],
    ['exams', 'Exámenes y resultados'],
  ])
    await inspect(
      ownerPage,
      'published-' + section,
      `/propietario/mascotas/${pet.id}/registros/${section}`,
      title!,
    );
  await ownerPage.setViewportSize({ width: 360, height: 960 });
  await ownerPage.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  expect(await ownerPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
    true,
  );
  await ownerPage.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await ownerPage.goto(`/propietario/mascotas/${pet.id}/registros/history`);
  await ownerPage.setViewportSize({ width: 1440, height: 960 });
  await expect(ownerPage.getByText('Evaluación de prueba', { exact: false })).toBeVisible();
  await ownerPage.emulateMedia({ media: 'print' });
  await expect(ownerPage.locator('.site-header')).toBeHidden();
  await expect(ownerPage.locator('.page-banner h1')).toHaveCSS('color', 'rgb(37, 47, 54)');
  await expect(ownerPage.locator('.clinical-print-disclaimer')).toBeVisible();
  await ownerPage.screenshot({
    path: join(tmpdir(), 'el-flaco-phase6-published-print-1440.png'),
    fullPage: true,
  });
  const pdf = await ownerPage.pdf({
    path: join(tmpdir(), 'el-flaco-phase6-published-preview.pdf'),
    format: 'A4',
  });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  await ownerContext.close();
});
