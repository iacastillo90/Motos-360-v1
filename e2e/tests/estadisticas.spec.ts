/**
 * Estadísticas del panel (4.13): lo que hace la gente en la tienda llega al panel y a su Excel, solo de quienes
 * aceptan el aviso de cookies y sin contar al equipo. Los montos los ve el dueño, no el vendedor.
 * Las otras pruebas usan la misma base: aquí se compara el antes con el después.
 */
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { SeccionEstadisticas } from '@motos360/shared';
import { leerXlsx } from '../../apps/api/src/lib/xlsx';
import { PRODUCTO_COMPRA } from '../entorno';
import { expect, test } from './base';
import { abrirAsistente, aceptarCookies, comprarYPagar, crearVendedor, entrarAlPanel, sinDesborde } from './ayudas';

/** Abre una sección de Estadísticas con los números al día. */
async function abrir(panel: Page, seccion: SeccionEstadisticas) {
  await panel.goto(`/admin/estadisticas/${seccion}`);
  await expect(panel.getByText('Estadísticas cargadas.')).toBeAttached();
}

const entero = (texto: string) => Number(texto.replace(/\D/g, ''));

/** Una cifra grande de arriba ("Hoy", "Este mes"), como se lee. */
const cifra = (panel: Page, titulo: string) => panel.getByRole('listitem').filter({ has: panel.getByRole('heading', { level: 3, name: titulo, exact: true }) }).getByRole('paragraph').first();

/** El valor de una fila dentro de un ranking ("Más vistos"), o 0 si no aparece. */
async function enRanking(panel: Page, bloque: string, fila: string | RegExp) {
  const lista = panel.getByRole('region', { name: bloque, exact: true });
  const ver = lista.getByRole('button', { name: /^Ver \d+ más$/ });
  if (await ver.isVisible()) await ver.click();
  const valor = lista.getByRole('listitem').filter({ hasText: fila }).first().locator('.tabular-nums');
  return (await valor.count()) ? entero(await valor.innerText()) : 0;
}

/** Descarga el Excel de la sección abierta y devuelve sus hojas. */
async function descargarExcel(panel: Page, seccion: SeccionEstadisticas) {
  const descarga = panel.waitForEvent('download');
  await panel.getByRole('button', { name: 'Descargar Excel' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(new RegExp(`^motos360-estadisticas-${seccion}-\\d{4}-\\d\\d-\\d\\d\\.xlsx$`));
  return leerXlsx(await readFile(await archivo.path()), 10_000);
}

/** Anota lo que la página manda a la medición propia. */
function escuchar(page: Page) {
  const envios: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/v1/medicion')) envios.push(r.postData() ?? '');
  });
  return envios;
}

/** La persona cambia de aplicación o minimiza: la tienda manda al tiro lo que tenía anotado, sin esperar los 8 segundos. */
const salirUnMomento = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as { visibilityState?: string }).visibilityState;
  });

async function esperarEnvio(page: Page) {
  const llego = page.waitForResponse((r) => r.url().endsWith('/v1/medicion') && r.request().method() === 'POST');
  await salirUnMomento(page);
  expect((await llego).status()).toBe(204);
}

test('estadísticas: lo que mira, busca y toca un cliente llega al panel, solo si acepta las cookies', async ({ page, otraPagina }, info) => {
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin');
  const leer = async () => {
    await abrir(panel, 'visitas');
    const visitas = entero(await cifra(panel, 'Hoy').innerText());
    const inicio = await enRanking(panel, 'Páginas más vistas', /^Inicio/);
    await abrir(panel, 'productos');
    const vistos = await enRanking(panel, 'Más vistos', PRODUCTO_COMPRA.nombre);
    const alCarro = await enRanking(panel, 'Más agregados al carro', PRODUCTO_COMPRA.nombre);
    const preguntados = await enRanking(panel, 'Por los que más preguntan', PRODUCTO_COMPRA.nombre);
    await abrir(panel, 'zonas');
    const ficha = await enRanking(panel, 'Lo más tocado de la tienda', 'Ficha del producto');
    return { visitas, inicio, vistos, alCarro, preguntados, ficha };
  };
  const antes = await leer();

  // Con el aviso rechazado no se manda nada, ni al salir de la página
  const envios = escuchar(page);
  await page.goto(`/producto/${PRODUCTO_COMPRA.slug}`);
  await expect(page.getByRole('heading', { level: 1, name: PRODUCTO_COMPRA.nombre })).toBeVisible();
  await page.getByRole('button', { name: 'Agregar al carro', exact: true }).click();
  await salirUnMomento(page);
  await page.waitForTimeout(500);
  expect(envios).toEqual([]);

  // Acepta en la portada, busca algo que no hay, abre una ficha, la agrega al carro y cotiza por WhatsApp
  await page.goto('/');
  await aceptarCookies(page);
  await esperarEnvio(page);
  const buscado = `zumbador ${info.project.name} ${info.repeatEachIndex}${info.retry}`;
  await page.goto('/repuestos');
  if (info.project.name === 'celular') await page.getByRole('button', { name: 'Filtros y orden' }).click();
  await page.getByLabel('Buscar en repuestos').fill(`${buscado} ana@correo.cl`);
  await esperarEnvio(page);
  await page.goto(`/producto/${PRODUCTO_COMPRA.slug}`);
  await page.getByRole('button', { name: 'Agregar al carro', exact: true }).click();
  await page.getByRole('link', { name: /Cotizar por WhatsApp/ }).first().click();
  const directo = page.locator('[role="dialog"] a[data-wa-directo]').first();
  await directo.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await directo.click();
  await esperarEnvio(page);

  // El panel suma una visita (no tres, aunque recargó), con lo que hizo
  const despues = await leer();
  expect(despues).toMatchObject({
    visitas: antes.visitas + 1, inicio: antes.inicio + 1, vistos: antes.vistos + 1, alCarro: antes.alCarro + 1, preguntados: antes.preguntados + 1,
  });
  expect(despues.ficha).toBeGreaterThan(antes.ficha);
  await sinDesborde(panel);
  await abrir(panel, 'visitas');
  expect(entero(await cifra(panel, 'En línea ahora').innerText())).toBeGreaterThan(0);
  await sinDesborde(panel);

  // La búsqueda sin resultados, sin el correo que escribió, también en el Excel
  await abrir(panel, 'productos');
  expect(await enRanking(panel, 'Más buscados', `“${buscado}”`)).toBe(1);
  await expect(panel.getByRole('region', { name: 'Más buscados' }).getByRole('listitem').filter({ hasText: buscado })).toContainText('No encontró nada');
  await expect(panel.getByRole('main')).not.toContainText('ana@correo');
  await sinDesborde(panel);
  const hojas = await descargarExcel(panel, 'productos');
  expect(hojas.map((h) => h.nombre)).toEqual(['Más vistos', 'Más buscados', 'Más preguntados', 'Agregados al carro', 'Temas del asistente']);
  expect(hojas[1]!.filas.map((f) => f.celdas)).toContainEqual([buscado, 1, 1]);

  // Por semana y por mes salen los mismos números, y el periodo queda en la dirección
  const porPeriodo = panel.getByRole('group', { name: 'Ver por' });
  for (const [boton, por] of [['Por semana', 'semana'], ['Por mes', 'mes']] as const) {
    await porPeriodo.getByRole('button', { name: boton }).click();
    await expect(porPeriodo.getByRole('button', { name: boton })).toHaveAttribute('aria-pressed', 'true');
    await expect(panel).toHaveURL(new RegExp(`\\?por=${por}$`));
    await expect(panel.getByText('Estadísticas cargadas.')).toBeAttached();
    expect(await enRanking(panel, 'Más vistos', PRODUCTO_COMPRA.nombre)).toBe(despues.vistos);
  }

  // El navegador donde alguien entró al panel no se mide, aunque acepte el aviso
  const delEquipo = escuchar(panel);
  await panel.goto('/');
  await aceptarCookies(panel);
  await salirUnMomento(panel);
  await panel.waitForTimeout(500);
  expect(delEquipo).toEqual([]);
  expect(await leer()).toEqual(despues);
});

test('estadísticas: una compra después de conversar con el asistente, y los montos solo para el dueño', async ({ page, otraPagina }) => {
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin');
  const leer = async () => {
    await abrir(panel, 'ventas');
    const hoy = panel.getByRole('listitem').filter({ has: panel.getByRole('heading', { level: 3, name: 'Hoy', exact: true }) });
    const monto = entero(await cifra(panel, 'Hoy').innerText());
    const pedidos = entero(await hoy.getByText(/pedidos? pagados?$/).innerText());
    const vendidos = await enRanking(panel, 'Productos más vendidos', PRODUCTO_COMPRA.nombre);
    await abrir(panel, 'asistente');
    const embudo = 'De la conversación a la compra';
    const iniciadas = await enRanking(panel, embudo, 'Conversaciones iniciadas');
    const vendedor = await enRanking(panel, embudo, 'Pasaron al vendedor');
    const compras = await enRanking(panel, embudo, 'Terminaron en compra');
    return { monto, pedidos, vendidos, iniciadas, vendedor, compras };
  };
  const antes = await leer();

  // Una persona conversa, pide un vendedor y después compra en la misma pestaña; otra compra sin conversar
  await page.goto('/');
  const { chat, preguntar } = await abrirAsistente(page);
  await preguntar('batería YTX6.5L');
  await preguntar('quiero hablar con un vendedor');
  await chat.getByRole('button', { name: 'Cerrar asistente' }).click();
  await comprarYPagar(page, { nombre: 'Emilia Embudo', email: `emilia-${Date.now()}@correo.cl`, telefono: '+56 9 1111 4444' });
  const otra = await otraPagina();
  const { numero } = await comprarYPagar(otra, { nombre: 'Simón Silencio', email: `simon-${Date.now()}@correo.cl`, telefono: '+56 9 1111 5555' });

  expect(await leer()).toEqual({
    monto: antes.monto + 2 * 28_500, pedidos: antes.pedidos + 2, vendidos: antes.vendidos + 2,
    iniciadas: antes.iniciadas + 1, vendedor: antes.vendedor + 1, compras: antes.compras + 1,
  });
  await sinDesborde(panel);
  await abrir(panel, 'ventas');
  await sinDesborde(panel);
  const conMontos = await descargarExcel(panel, 'ventas');
  expect(conMontos[0]!.filas[0]!.celdas).toContain('Ventas ($)');
  expect(conMontos[2]!.filas.find((f) => f.celdas[0] === numero)?.celdas.at(-1)).toBe(28_500);
  // El Excel no lleva los datos del cliente
  expect(JSON.stringify(conMontos)).not.toMatch(/Emilia|Simón|@correo/);

  // El vendedor ve cuánto se vende, pero en ninguna parte la plata
  const usuario = await crearVendedor(panel, 'Vera Ventas');
  const vendedor = await otraPagina();
  await entrarAlPanel(vendedor, '/admin/estadisticas/ventas', usuario);
  await expect(vendedor.getByText('Estadísticas cargadas.')).toBeAttached();
  await expect(cifra(vendedor, 'Hoy')).toHaveText(/^\d+ pedidos$/);
  await expect(vendedor.getByRole('main')).not.toContainText('$');
  const sinMontos = await descargarExcel(vendedor, 'ventas');
  expect(sinMontos[2]!.filas.some((f) => f.celdas[0] === numero)).toBe(true);
  expect(JSON.stringify(sinMontos)).not.toMatch(/\(\$\)|28500/);
  await abrir(vendedor, 'asistente');
  await expect(vendedor.getByRole('main')).not.toContainText('$');
  await sinDesborde(vendedor);
});
