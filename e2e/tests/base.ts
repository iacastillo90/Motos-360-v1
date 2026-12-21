/**
 * `test` de Playwright con dos agregados:
 * - Cada página solo habla con la tienda y la API locales: lo externo (fotos o enlaces a motos360.cl,
 *   Google, etc.) se corta, para que las pruebas no dependan de internet.
 * - `otraPagina()`: una sesión aparte del navegador (otra persona: el dueño en el panel, un visitante
 *   sin sesión), con las mismas opciones que la principal.
 */
import { test as base, type BrowserContext, type Page } from '@playwright/test';
import { ESTADO_INICIAL } from '../entorno';

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

async function soloLocal(context: BrowserContext) {
  await context.route((url) => !LOCAL.test(url.href) && /^https?:/.test(url.protocol), (r) => r.abort());
}

export const test = base.extend<{ otraPagina: () => Promise<Page> }>({
  context: async ({ context }, use) => {
    await soloLocal(context);
    await use(context);
  },
  otraPagina: async ({ browser, baseURL, locale, timezoneId }, use) => {
    const abiertos: BrowserContext[] = [];
    await use(async () => {
      const c = await browser.newContext({ baseURL, locale, timezoneId, storageState: ESTADO_INICIAL });
      await soloLocal(c);
      abiertos.push(c);
      return c.newPage();
    });
    await Promise.all(abiertos.map((c) => c.close()));
  },
});

export { expect } from '@playwright/test';
