/**
 * Modo con IA del asistente (9.3): el dueño guarda el token y lo enciende, el cliente recibe respuestas redactadas por
 * la IA y, si la IA falla, inventa un precio o se acaba el presupuesto, responde el modo guiado sin que se note.
 * El proveedor es de mentira (ia.ts); la conexión, el cifrado del token y el gasto son los de verdad.
 */
import type { Page } from '@playwright/test';
import { CONFIG_IA_INICIAL } from '@motos360/shared';
import { API } from '../entorno';
import { iaSePorta, olvidarGastoIa, peticionesIa, TOKEN_IA } from '../ia';
import { expect, test } from './base';
import { abrirAsistente, entrarAlPanel, sinDesborde } from './ayudas';

const MARCA_IA = 'Respuesta redactada con IA';
const AVISO_IA = /Las respuestas las redacta una inteligencia artificial de un proveedor externo/;

/** Panel → Asistente → Inteligencia artificial. */
async function abrirIa(panel: Page) {
  await panel.goto('/admin/asistente');
  await panel.getByRole('tab', { name: 'Inteligencia artificial' }).click();
  const modo = panel.getByRole('form', { name: 'Modo del asistente' });
  await expect(modo).toBeVisible();
  return { modo, token: panel.getByRole('form', { name: 'Token del proveedor' }) };
}

/** Deja la IA apagada, sin tokens y con los topes iniciales, pase lo que pase en la prueba: las demás usan el modo guiado. */
async function apagarIa(panel: Page) {
  await iaSePorta('normal');
  for (const proveedor of ['claude', 'chatgpt']) {
    const r = await panel.request.delete(`${API}/v1/admin/asistente/ia/token/${proveedor}`, { headers: { 'X-Motos360': '1' } });
    expect(r.ok(), `borrar el token de ${proveedor}`).toBe(true);
  }
  const r = await panel.request.put(`${API}/v1/admin/asistente/ia`, { headers: { 'X-Motos360': '1' }, data: CONFIG_IA_INICIAL });
  expect(r.ok(), 'volver a la configuración inicial').toBe(true);
}

test.beforeEach(async () => {
  await olvidarGastoIa();
  await iaSePorta('normal');
});

test('asistente con IA: el dueño lo enciende, responde con datos de la tienda y al borrar el token vuelve al modo guiado', async ({ page, otraPagina }) => {
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin');
  try {
    const { modo, token } = await abrirIa(panel);
    const encender = async () => {
      await modo.getByRole('radio', { name: /Modo con IA/ }).check();
      await modo.getByRole('button', { name: 'Guardar' }).click();
    };

    // Sin token no se puede encender, y un token malo se nota al probar la conexión
    await encender();
    await expect(panel.getByRole('alert').filter({ hasText: 'Falta el token de Claude' })).toBeVisible();
    await token.getByLabel('Token', { exact: true }).fill('token-equivocado-del-proveedor');
    await token.getByRole('button', { name: 'Guardar token' }).click();
    await expect(token.getByText('Termina en edor')).toBeVisible();
    await token.getByRole('button', { name: /^Probar conexión/ }).click();
    await expect(panel.getByRole('alert').filter({ hasText: 'El proveedor rechazó el token' })).toBeVisible();

    // Con el bueno funciona. El token no se vuelve a mostrar completo
    await token.getByLabel('Token nuevo').fill(TOKEN_IA);
    await token.getByRole('button', { name: 'Guardar token' }).click();
    await expect(token.getByText(`Termina en ${TOKEN_IA.slice(-4)}`)).toBeVisible();
    await expect(token.getByLabel('Token nuevo')).toHaveValue('');
    const guardado = await panel.request.get(`${API}/v1/admin/asistente/ia`);
    expect(guardado.ok()).toBe(true);
    expect(await guardado.text()).not.toContain(TOKEN_IA);
    await token.getByRole('button', { name: /^Probar conexión/ }).click();
    await expect(panel.getByRole('status').getByText(/^Conexión lista con Claude/)).toBeVisible();
    await encender();
    await expect(panel.getByRole('status').getByText('Guardado. El asistente responde con IA.')).toBeVisible();
    await expect(panel.getByText(/Una IA responde lo que escriben los clientes/)).toBeVisible();
    await sinDesborde(panel);

    // El cliente lo sabe antes de escribir. Los precios y las fichas siguen siendo los de la tienda
    await page.goto('/');
    const { chat, conversacion, preguntar } = await abrirAsistente(page);
    await expect(chat.getByText(AVISO_IA)).toBeVisible();
    await preguntar('batería YTX6.5L, mi correo es ana@correo.cl y mi fono +56 9 1212 3434');
    await expect(conversacion.getByText('Tengo justo lo que buscas, por $28.500.')).toBeVisible();
    await expect(conversacion.getByText(MARCA_IA)).toHaveCount(1);
    const tarjeta = conversacion.getByRole('listitem').filter({ hasText: 'YTX6.5L-BS' });
    await expect(tarjeta).toContainText('$28.500');
    await expect(tarjeta.getByRole('link').first()).toHaveAttribute('href', '/producto/motor-baterias-07');
    await sinDesborde(page);

    // Lo personal no salió de la tienda
    const enviada = (await peticionesIa()).at(-1)!;
    expect(enviada).toMatchObject({ proveedor: 'api.anthropic.com' });
    expect(enviada.pregunta).toContain('YTX6.5L');
    expect(enviada.cuerpo).not.toContain('ana@correo.cl');
    expect(enviada.cuerpo).not.toContain('1212 3434');

    // Los botones no gastan IA
    const antes = (await peticionesIa()).length;
    await conversacion.getByRole('button', { name: /menú|inicio/i }).last().click();
    await expect(conversacion.getByText('Escribiendo…')).toHaveCount(0);
    expect((await peticionesIa()).length).toBe(antes);

    // Otro proveedor, que habla otro formato
    const otra = await abrirIa(panel);
    await otra.modo.getByRole('combobox', { name: 'Proveedor' }).selectOption({ label: 'ChatGPT (OpenAI)' });
    await otra.token.getByLabel('Token', { exact: true }).fill(TOKEN_IA);
    await otra.token.getByRole('button', { name: 'Guardar token' }).click();
    await expect(panel.getByRole('status').getByText('Token de ChatGPT (OpenAI) guardado.')).toBeVisible();
    await otra.modo.getByRole('button', { name: 'Guardar' }).click();
    await expect(panel.getByRole('status').getByText('Guardado. El asistente responde con IA.')).toBeVisible();
    await preguntar('batería YTX6.5L');
    await expect(conversacion.getByText(MARCA_IA)).toHaveCount(2);
    expect((await peticionesIa()).at(-1)).toMatchObject({ proveedor: 'api.openai.com', pregunta: 'batería YTX6.5L' });

    // Sin el token en uso vuelve solo al modo guiado, y la tienda deja de avisar que hay una IA
    panel.once('dialog', (d) => d.accept());
    await otra.token.getByRole('button', { name: 'Borrar token' }).click();
    await expect(panel.getByRole('status').getByText('Token de ChatGPT (OpenAI) borrado.')).toBeVisible();
    await expect(otra.modo.getByRole('radio', { name: /Modo guiado/ })).toBeChecked();
    const visita = await otraPagina();
    await visita.goto('/');
    const guiado = await abrirAsistente(visita);
    await expect(guiado.chat.getByText(AVISO_IA)).toHaveCount(0);
    await guiado.preguntar('batería YTX6.5L');
    await expect(guiado.conversacion.getByRole('listitem').filter({ hasText: 'YTX6.5L-BS' })).toBeVisible();
    await expect(guiado.conversacion.getByText(MARCA_IA)).toHaveCount(0);
  } finally {
    await apagarIa(panel);
  }
});

test('asistente con IA: si falla, inventa un precio o se acaba el presupuesto, responde el modo guiado', async ({ page, otraPagina }) => {
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin');
  try {
    const { modo, token } = await abrirIa(panel);
    await token.getByLabel('Token', { exact: true }).fill(TOKEN_IA);
    await token.getByRole('button', { name: 'Guardar token' }).click();
    await expect(token.getByText('Termina en')).toBeVisible();
    await modo.getByRole('radio', { name: /Modo con IA/ }).check();
    await modo.getByLabel('Tope por día (US$)').fill('30');
    await modo.getByRole('button', { name: 'Guardar' }).click();
    await expect(panel.getByRole('alert').filter({ hasText: 'Revisa los campos marcados' })).toBeVisible();
    await expect(modo.getByText('El tope diario no puede ser mayor que el mensual')).toBeVisible();
    await modo.getByLabel('Tope por mes (US$)').fill('200');
    await modo.getByRole('button', { name: 'Guardar' }).click();
    await expect(panel.getByRole('status').getByText('Guardado. El asistente responde con IA.')).toBeVisible();

    await page.goto('/');
    const { conversacion, preguntar } = await abrirAsistente(page);
    const tarjetas = conversacion.getByRole('listitem').filter({ hasText: 'YTX6.5L-BS' });
    const marcas = conversacion.getByText(MARCA_IA);

    // Proveedor caído: el cliente recibe igual la ficha y el dueño ve el motivo
    await iaSePorta('caida');
    await preguntar('batería YTX6.5L');
    await expect(tarjetas).toHaveCount(1);
    await expect(marcas).toHaveCount(0);
    await abrirIa(panel);
    await expect(panel.getByText(/Última falla \(.*El proveedor está con problemas \(código 503\)\. Esa vez respondió el modo guiado\./)).toBeVisible();
    await sinDesborde(panel);

    // Un precio que no es de la tienda nunca llega al cliente
    await iaSePorta('precio-inventado');
    await preguntar('batería YTX6.5L');
    await expect(tarjetas).toHaveCount(2);
    await expect(conversacion).not.toContainText('1.234');
    await expect(marcas).toHaveCount(0);

    // Una respuesta que se come el presupuesto del día es la última: después ni se llama al proveedor
    await iaSePorta('cara');
    await preguntar('batería YTX6.5L');
    await expect(marcas).toHaveCount(1);
    const gastadas = (await peticionesIa()).length;
    await preguntar('batería YTX6.5L');
    await expect(tarjetas).toHaveCount(4);
    await expect(marcas).toHaveCount(1);
    expect((await peticionesIa()).length).toBe(gastadas);
    await abrirIa(panel);
    await expect(panel.getByText(/Gasto estimado: US\$ 60,00 hoy/)).toBeVisible();
  } finally {
    await apagarIa(panel);
  }
});
