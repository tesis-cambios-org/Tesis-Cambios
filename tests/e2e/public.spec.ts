import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { settleVisualState } from '../helpers/visual-state.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const services = [
  'consulta-general',
  'vacunacion',
  'desparasitacion',
  'diagnostico-y-examenes',
  'atencion-preventiva',
  'cuidado-dermatologico',
];
const vets = ['javier-estrada', 'sofia-morales', 'roberto-zelaya', 'camila-duarte'];
const publicRoutes = [
  '/',
  '/servicios',
  ...services.map((slug) => `/servicios/${slug}`),
  '/equipo',
  ...vets.map((slug) => `/equipo/${slug}`),
  '/nosotros',
  '/contacto',
  '/agendar',
];
async function scrollStory(page: Page, ratio: number) {
  await page.locator('.story-track').evaluate((element, ratio) => {
    const panel = element.querySelector<HTMLElement>('.story-pin')!;
    const top = Number.parseFloat(getComputedStyle(element).getPropertyValue('--story-top'));
    window.scrollTo({
      top:
        window.scrollY +
        element.getBoundingClientRect().top -
        top +
        (element.clientHeight - panel.clientHeight) * ratio,
      behavior: 'instant',
    });
  }, ratio);
}
async function fonts(page: Page) {
  await page.evaluate(() => document.fonts.ready);
}

test('portal completo: dieciséis rutas a siete anchuras, sin errores ni desbordamiento', async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) errors.push(message.text());
  });
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of publicRoutes) {
      await page.goto(route);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page).toHaveTitle(/El Flaco/);
      expect(await page.locator('vite-error-overlay').count()).toBe(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${route} at ${width}`,
      ).toBe(true);
      await expect(page.locator('main')).toBeFocused();
    }
  }
  expect(errors).toEqual([]);
});

test('hero: rotación, controles, foco, pausa persistente y movimiento reducido', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  const hero = page.getByRole('region', { name: 'Cuidado de tus mascotas' });
  await page.mouse.move(5, 5);
  await expect(hero).toHaveAttribute('data-rotating', 'true');
  await page.clock.fastForward(7100);
  await expect(hero).toHaveAttribute('data-slide', '1');
  await hero.getByRole('button', { name: 'Pausar presentación' }).focus();
  await expect(hero).toHaveAttribute('data-rotating', 'false');
  await hero.getByRole('button', { name: 'Reanudar presentación' }).press('Enter');
  await expect(hero).toHaveAttribute('data-rotating', 'true');
  await hero.hover();
  await expect(hero).toHaveAttribute('data-rotating', 'false');
  await page.clock.fastForward(7100);
  await expect(hero).toHaveAttribute('data-slide', '1');
  await page.mouse.move(5, 5);
  await hero.getByRole('link', { name: 'Conocer servicios' }).focus();
  await page.keyboard.press('Tab');
  await expect(hero.getByRole('button', { name: 'Imagen anterior' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(hero).toHaveAttribute('data-slide', '0');
  await page.clock.fastForward(15000);
  await expect(hero).toHaveAttribute('data-slide', '0');
  await hero.getByRole('button', { name: 'Reanudar presentación' }).click();
  await page.mouse.move(5, 5);
  await page.clock.fastForward(7100);
  await expect(hero).toHaveAttribute('data-slide', '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(hero).toHaveAttribute('data-rotating', 'false');
  await page.clock.fastForward(15000);
  await expect(hero).toHaveAttribute('data-slide', '1');
  await expect(
    hero.getByRole('button', { name: /desactivada por movimiento reducido/ }),
  ).toBeDisabled();
  await hero.getByRole('button', { name: 'Imagen siguiente' }).click();
  await expect(hero).toHaveAttribute('data-slide', '2');
  expect(
    await hero
      .locator('.hero-photo')
      .first()
      .evaluate((element) => getComputedStyle(element).transitionDuration),
  ).toBe('0s');
});

test('equipo: sticky real, sincronización reversible, controles y liberación natural', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await fonts(page);
  const story = page.locator('.team-story');
  const track = page.locator('.story-track');
  await expect(story).toHaveAttribute('data-story-mode', 'scroll');
  for (const [ratio, index] of [
    [0.05, 0],
    [0.3, 1],
    [0.55, 2],
    [0.8, 3],
    [0.3, 1],
    [0.05, 0],
  ]) {
    await scrollStory(page, ratio!);
    await expect(track).toHaveAttribute('data-active', String(index));
    const panel = await page.locator('.story-pin').boundingBox();
    expect(panel!.y).toBeCloseTo(104, 0);
    await expect(page.locator('.story-slide:not([hidden]) h3')).toHaveText(
      ['Dr. Javier Estrada', 'Dra. Sofía Morales', 'Dr. Roberto Zelaya', 'Dra. Camila Duarte'][
        index!
      ]!,
    );
    await expect(page.locator('.story-slide:not([hidden]) img')).toBeVisible();
    expect(
      await page
        .locator('.story-slide:not([hidden]) img')
        .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true);
  }
  await page.getByRole('button', { name: 'Ver perfil 4: Dra. Camila Duarte' }).focus();
  await page.keyboard.press('Enter');
  await expect(track).toHaveAttribute('data-active', '3');
  await scrollStory(page, 1.3);
  await expect
    .poll(async () => (await page.locator('.story-pin').boundingBox())!.y)
    .toBeLessThan(104);
  await expect(
    page.getByRole('heading', { name: 'Cerca de quienes son parte de tu familia.' }),
  ).toBeInViewport();
});

test('equipo estático en móvil y con movimiento reducido; responde al cambio de preferencia', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const story = page.locator('.team-story');
  await expect(story).toHaveAttribute('data-story-mode', 'static');
  await expect(story.locator('.story-profile')).toHaveCount(4);
  await expect(page.locator('.story-track')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(story).toHaveAttribute('data-story-mode', 'scroll');
  await scrollStory(page, 0.5);
  const pin = await page.locator('.story-pin').boundingBox();
  expect(pin!.y + pin!.height).toBeLessThanOrEqual(600);
  await page.setViewportSize({ width: 1024, height: 500 });
  await expect(story).toHaveAttribute('data-story-mode', 'static');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const profile of await story.locator('.story-profile').all()) {
    await profile.scrollIntoViewIfNeeded();
    await expect(profile.locator('h3')).toBeVisible();
    const image = await profile.locator('img').boundingBox();
    const copy = await profile.locator('.story-copy').boundingBox();
    expect(image!.y + image!.height).toBeLessThan(copy!.y);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(story).toHaveAttribute('data-story-mode', 'scroll');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(story).toHaveAttribute('data-story-mode', 'static');
  await expect(story.locator('.story-profile')).toHaveCount(4);
  await expect(page.locator('.story-track')).toHaveCount(0);
});

test('catálogos: filtros por teclado, detalles relacionados y selección sin reserva', async ({
  page,
}) => {
  await page.goto('/servicios');
  await expect(page.locator('[data-service]')).toHaveCount(6);
  await page.getByRole('button', { name: 'Prevención', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('3 servicios');
  await expect(page.locator('[data-service]')).toHaveCount(3);
  await page.getByRole('button', { name: 'Atención clínica', exact: true }).click();
  await expect(page.locator('[data-service]')).toHaveCount(1);
  await page
    .getByRole('heading', { name: 'Consulta general', exact: true })
    .getByRole('link')
    .click();
  await expect(page).toHaveURL('/servicios/consulta-general');
  await expect(page.locator('h1')).toHaveText('Consulta general');
  await expect(
    page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Servicios', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-vet]')).toHaveCount(2);
  await page.getByRole('link', { name: 'Agendar este servicio' }).click();
  await expect(page).toHaveURL('/agendar?servicio=consulta-general');
  await expect(
    page.getByRole('heading', { name: 'Solicita una cita desde tu cuenta' }),
  ).toBeVisible();
  await expect(page.locator('.selection-summary')).toContainText('Consulta general');
  await page.goto('/equipo');
  await page.getByRole('button', { name: 'Diagnóstico', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('1 perfil');
  await page
    .getByRole('heading', { name: 'Dra. Sofía Morales', exact: true })
    .getByRole('link')
    .click();
  await expect(page).toHaveURL('/equipo/sofia-morales');
  await expect(page.locator('[data-service]')).toHaveCount(2);
  await page.getByRole('link', { name: 'Consultar agenda' }).click();
  await expect(page.locator('.selection-summary')).toContainText('Dra. Sofía Morales');
  expect(
    await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })),
  ).toEqual({ local: 0, session: 0 });
  for (const route of [
    '/servicios/no-existe',
    '/equipo/no-existe',
    '/servicios/vacunacion/no-existe',
  ]) {
    await page.goto(route);
    await expect(page.locator('h1')).toHaveText('No encontramos esta página');
    await expect(page).toHaveTitle('Página no encontrada · El Flaco');
  }
});

test('hero conserva la altura al cambiar de mensaje en las siete anchuras', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await fonts(page);
    const hero = page.locator('.public-hero');
    const initial = await hero.boundingBox();
    for (let step = 0; step < 2; step++) {
      await page.getByRole('button', { name: 'Imagen siguiente' }).click();
      const box = await hero.boundingBox();
      expect(box!.height, `hero height at ${width}`).toBeCloseTo(initial!.height, 0);
    }
  }
});

test('contacto limitado a cuatro datos y metadatos por página sin dominio inventado', async ({
  page,
}) => {
  for (const route of ['/', '/contacto']) {
    await page.goto(route);
    const contact = page.getByRole('region', { name: 'Información de contacto' });
    await expect(contact.locator('dt')).toHaveText([
      'Dirección',
      'Ubicación',
      'Teléfono',
      'Correo electrónico',
    ]);
    await expect(contact.locator('form,iframe,input,button')).toHaveCount(0);
    await expect(contact).not.toContainText(/Horario|Preguntas frecuentes/);
  }
  await page.goto('/servicios/vacunacion');
  await expect(page).toHaveTitle('Vacunación · El Flaco');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Servicio y tarifa de demostración/,
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    'Vacunación · El Flaco',
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test('recursos locales completos y sin dependencias de red externas en el portal', async ({
  page,
  request,
}) => {
  const external: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url());
  });
  for (const route of ['/', '/equipo', '/equipo/sofia-morales', '/nosotros']) {
    await page.goto(route);
    await page.locator('img').evaluateAll((images) =>
      images.forEach((image) => {
        (image as HTMLImageElement).loading = 'eager';
      }),
    );
    await expect
      .poll(() =>
        page
          .locator('img')
          .evaluateAll((images) =>
            images.every(
              (image) =>
                (image as HTMLImageElement).complete &&
                (image as HTMLImageElement).naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
  }
  expect(external).toEqual([]);
  const social = await request.get('/assets/images/social-preview.webp');
  expect(social.ok()).toBe(true);
  expect(social.headers()['content-type']).toContain('image/webp');
});

test('accesibilidad automática en páginas, filtros, detalle y equipo estático', async ({
  page,
}) => {
  for (const [width, reduced] of [
    [1440, false],
    [390, true],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    for (const route of [
      '/',
      '/servicios',
      '/servicios/consulta-general',
      '/equipo',
      '/equipo/sofia-morales',
      '/nosotros',
      '/contacto',
      '/agendar?servicio=vacunacion',
    ]) {
      await page.goto(route);
      await fonts(page);
      await settleVisualState(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        results.violations,
        `${route} at ${width}: ${JSON.stringify(results.violations.map((item) => ({ id: item.id, nodes: item.nodes.map((node) => node.target) })))}`,
      ).toEqual([]);
    }
  }
});

test('textos extensos y ampliación no recortan el contenido de tarjetas', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/servicios');
  await page
    .locator('.service-card h2 a')
    .first()
    .evaluate((element) => {
      element.textContent =
        'Consulta veterinaria general y seguimiento de animales de compañía con antecedentes extensos';
    });
  await page
    .locator('.service-card p')
    .first()
    .evaluate((element) => {
      element.textContent = 'Información orientativa de demostración. '.repeat(12);
    });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const card = await page.locator('.service-card').first().boundingBox();
  const bottom = await page.locator('.service-card__bottom').first().boundingBox();
  expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(card!.y + card!.height);
  await page.addStyleTag({ content: 'html {font-size: 200%}' });
  const overflow = await page.locator('body *').evaluateAll((elements) =>
    elements
      .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 15)
      .map((element) => ({
        tag: element.tagName,
        className: element.className,
        right: element.getBoundingClientRect().right,
      })),
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    JSON.stringify(overflow),
  ).toBe(true);
});

test('capturas para revisión visual de inicio, narrativa y páginas secundarias', async ({
  page,
}) => {
  async function readyImages() {
    await page.locator('img').evaluateAll((images) =>
      images.forEach((image) => {
        (image as HTMLImageElement).loading = 'eager';
      }),
    );
    await expect
      .poll(() =>
        page
          .locator('img')
          .evaluateAll((images) =>
            images.every(
              (image) =>
                (image as HTMLImageElement).complete &&
                (image as HTMLImageElement).naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await fonts(page);
  await readyImages();
  await page.screenshot({
    animations: 'disabled',
    path: join(tmpdir(), 'el-flaco-phase2-home-desktop.png'),
  });
  await scrollStory(page, 0.55);
  await expect(page.locator('.story-track')).toHaveAttribute('data-active', '2');
  await page.locator('.story-slide:not([hidden]) img').evaluate(async (element) => {
    await (element as HTMLImageElement).decode();
  });
  await expect
    .poll(() =>
      page
        .locator('.story-slide:not([hidden])')
        .evaluate((element) => getComputedStyle(element).opacity),
    )
    .toBe('1');
  await page.screenshot({
    animations: 'disabled',
    path: join(tmpdir(), 'el-flaco-phase2-story-desktop.png'),
  });
  for (const [route, name] of [
    ['/servicios', 'services'],
    ['/servicios/consulta-general', 'service-detail'],
    ['/equipo/sofia-morales', 'vet-detail'],
    ['/contacto', 'contact'],
  ]) {
    await page.goto(route!);
    await fonts(page);
    await page.screenshot({
      animations: 'disabled',
      path: join(tmpdir(), `el-flaco-phase2-${name}-desktop.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await fonts(page);
  await readyImages();
  await page.screenshot({
    animations: 'disabled',
    path: join(tmpdir(), 'el-flaco-phase2-home-mobile-viewport.png'),
  });
  await page.screenshot({
    animations: 'disabled',
    path: join(tmpdir(), 'el-flaco-phase2-home-mobile.png'),
    fullPage: true,
  });
  await page.locator('.story-static .story-profile').first().scrollIntoViewIfNeeded();
  await page.screenshot({
    animations: 'disabled',
    path: join(tmpdir(), 'el-flaco-phase2-team-mobile.png'),
  });
  const aboutImage = await page.locator('.about-preview img').boundingBox();
  expect(aboutImage!.width / aboutImage!.height).toBeCloseTo(1.2, 1);
  await page.goto('/servicios');
  await fonts(page);
  await page.screenshot({
    animations: 'disabled',
    path: join(tmpdir(), 'el-flaco-phase2-services-mobile.png'),
    fullPage: true,
  });
});
