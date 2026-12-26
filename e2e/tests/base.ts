/**
 * `test` de Playwright con tres agregados:
 * - Cada página solo habla con la tienda y la API locales: lo externo (fotos o enlaces a motos360.cl,
 *   Google, etc.) se corta, para que las pruebas no dependan de internet.
 * - Cada sesión llega a la API desde su propia IP, como personas distintas: así los límites por IP (ingresos,
 *   pedidos, formularios) quedan encendidos y no se gastan entre una prueba y otra.
 * - `otraPagina()`: una sesión aparte del navegador (otra persona: el dueño en el panel, un visitante
 *   sin sesión), con las mismas opciones que la principal.
 */
import { test as base, type BrowserContext, type Page } from '@playwright/test';
import { API, ESTADO_INICIAL } from '../entorno';

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

const byte = () => 1 + Math.floor(Math.random() * 254);

async function preparar(context: BrowserContext) {
  const ip = `10.${byte()}.${byte()}.${byte()}`;
  await context.route((url) => url.origin === API, (r) => r.continue({ headers: { ...r.request().headers(), 'x-forwarded-for': ip } }));
  await context.route((url) => !LOCAL.test(url.href) && /^https?:/.test(url.protocol), (r) => r.abort());
}

export const test = base.extend<{ otraPagina: () => Promise<Page> }>({
  context: async ({ context }, use) => {
    await preparar(context);
    await use(context);
  },
  otraPagina: async ({ browser, baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch }, use) => {
    const abiertos: BrowserContext[] = [];
    await use(async () => {
      const c = await browser.newContext({ baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, storageState: ESTADO_INICIAL });
      await preparar(c);
      abiertos.push(c);
      return c.newPage();
    });
    await Promise.all(abiertos.map((c) => c.close()));
  },
});

export { expect } from '@playwright/test';
