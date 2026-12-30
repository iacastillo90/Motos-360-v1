/**
 * Google Analytics (7.3) de punta a punta: el dueño pega el ID en el panel y la tienda empieza a medir sin publicar de
 * nuevo, solo a quien acepta el aviso. El script de Google se reemplaza por uno de mentira que manda los eventos con el
 * mismo formato, y que además agrega los de la "Medición mejorada", como si alguien la hubiera dejado encendida.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { entrarAlPanel } from './ayudas';

const ID = 'G-E2EPRUEBA1';

/** Lo que haría gtag.js: vacía dataLayer, manda cada evento y escucha los clics en enlaces a otros sitios. */
const GTAG = `(() => {
  const destino = 'https://region1.google-analytics.com/g/collect?v=2&tid=${ID}';
  const mandar = (en, datos) => {
    const p = new URLSearchParams({ dl: location.href, dt: document.title, en });
    for (const [k, v] of Object.entries(datos || {})) if (typeof v === 'string') p.set('ep.' + k, v);
    navigator.sendBeacon(destino + '&' + p);
  };
  const leer = (a) => { if (a[0] === 'event') mandar(a[1], a[2]); };
  const cola = window.dataLayer;
  cola.forEach(leer);
  cola.push = function (a) { leer(a); return Array.prototype.push.call(this, a); };
  mandar('page_view');
  fetch(destino, { method: 'POST', body: 'en=scroll&epn.percent_scrolled=90\\r\\nen=form_start&ep.form_destination=' + encodeURIComponent(location.href) });
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="https://wa.me/"]');
    if (a) mandar('click', { link_url: a.href });
  }, true);
})();`;

/** Responde por Google y anota lo que se le manda. */
async function google(page: Page) {
  const visto = { scripts: [] as string[], envios: [] as string[] };
  await page.route(/https:\/\/([a-z0-9-]+\.)*(googletagmanager|google-analytics)\.com\//, (r) => {
    const url = r.request().url();
    if (url.includes('/gtag/js')) {
      visto.scripts.push(url);
      return r.fulfill({ contentType: 'text/javascript', body: GTAG });
    }
    visto.envios.push(decodeURIComponent(`${url}\n${r.request().postData() ?? ''}`));
    return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  return visto;
}

test('Google Analytics: se enciende con el ID del panel, solo con el aviso aceptado y sin enlaces privados', async ({ page, otraPagina }) => {
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin/configuracion');
  const campo = panel.getByLabel('ID de medición');
  const guardar = panel.getByRole('button', { name: 'Guardar' });
  await expect(panel.getByText('Estado: apagado')).toBeVisible();
  await campo.fill('UA-12345-1');
  await guardar.click();
  await expect(panel.getByRole('alert').filter({ hasText: 'El ID empieza con G-' })).toBeVisible();
  await campo.fill(` ${ID.toLowerCase()} `);
  await guardar.click();
  await expect(panel.getByText(`Estado: encendido con ${ID}`)).toBeVisible();

  try {
    const { scripts, envios } = await google(page);
    // Con el aviso rechazado no se carga nada
    await page.goto('/pedido/M360-1?t=secreto');
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await page.waitForTimeout(500);
    expect(scripts).toEqual([]);

    await page.getByRole('button', { name: 'Preferencias de cookies' }).click();
    await page.getByRole('region', { name: 'Aviso de cookies' }).getByRole('button', { name: 'Aceptar' }).click();
    await expect.poll(() => envios.length).toBeGreaterThan(0);
    expect(scripts).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ID}`]);

    await page.goto('/producto/motor-baterias-07');
    await page.getByRole('link', { name: /Cotizar por WhatsApp/ }).first().click();
    const directo = page.locator('[role="dialog"] a[data-wa-directo]').first();
    await directo.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await directo.click();
    await expect.poll(() => envios.some((e) => e.includes('en=cotizar_whatsapp'))).toBe(true);

    const todo = envios.join('\n');
    expect(todo).toContain('en=page_view');
    expect(todo).toContain('en=view_item');
    expect(envios.every((e) => e.includes('ep.origen=tienda'))).toBe(true);
    for (const privado of ['secreto', 'M360-1', 'wa.me', 'en=click', 'en=scroll', 'en=form_start']) expect(todo).not.toContain(privado);

    // El navegador del equipo no se mide
    const delPanel = await google(panel);
    await panel.goto('/');
    await panel.getByRole('button', { name: 'Preferencias de cookies' }).click();
    await panel.getByRole('region', { name: 'Aviso de cookies' }).getByRole('button', { name: 'Aceptar' }).click();
    await panel.goto('/motos');
    await panel.waitForTimeout(500);
    expect(delPanel.scripts).toEqual([]);
  } finally {
    await panel.goto('/admin/configuracion');
    await campo.fill('');
    await guardar.click();
    await expect(panel.getByText('Estado: apagado')).toBeVisible();
  }
});
