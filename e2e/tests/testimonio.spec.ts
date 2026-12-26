/** Testimonios: el cliente lo deja, no se publica solo, y el dueño lo aprueba, lo saca o revisa los que marca el filtro. */
import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { entrarAlPanel, sinDesborde } from './ayudas';

async function dejarTestimonio(page: Page, nombre: string, texto: string) {
  await page.getByLabel(/^Nombre como quieres/).fill(nombre);
  await page.getByLabel(/^Tu comentario/).fill(texto);
  await page.getByRole('checkbox', { name: /^Acepto que Motos 360 publique/ }).check();
}

test('dejar un testimonio: se envía, se aprueba y sale en la portada', async ({ page, otraPagina }, info) => {
  // Sin una marca de tiempo: el filtro toma 8 dígitos seguidos por un teléfono y deja el testimonio marcado
  const nombre = `Tomás ${info.project.name} ${info.retry}`;
  await page.goto('/testimonio');
  await dejarTestimonio(page, nombre, 'Encontré el kit de arrastre que buscaba y me atendieron muy bien.');
  await page.getByLabel('Comuna o tipo de cliente').fill('Taller · Maipú');
  await sinDesborde(page);

  // Sin nota no se envía
  await page.getByRole('button', { name: 'Enviar testimonio' }).click();
  await expect(page.getByRole('alert')).toHaveText('Elige de 1 a 5 estrellas');
  await page.getByRole('group', { name: /^Tu nota/ }).locator('label').nth(3).click();
  await expect(page.getByRole('radio', { name: '4 estrellas' })).toBeChecked();
  await page.getByRole('button', { name: 'Enviar testimonio' }).click();
  await expect(page.getByRole('heading', { name: '¡Gracias, Tomás!' })).toBeFocused();

  // Todavía no está en la portada
  await page.goto('/');
  const portada = page.locator('#testimonios');
  await expect(portada).toBeVisible();
  await expect(portada.getByText(nombre)).toHaveCount(0);

  // El dueño lo aprueba
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin/testimonios');
  await expect(panel.getByRole('listitem').filter({ hasText: nombre })).toContainText('Taller · Maipú');
  await sinDesborde(panel);
  await panel.getByRole('button', { name: `Aprobar el testimonio de ${nombre}` }).click();
  await expect(panel.getByRole('status').getByText(`Testimonio de ${nombre} publicado en la portada.`)).toBeVisible();
  await page.reload();
  const publicado = portada.getByRole('figure').filter({ hasText: nombre });
  await expect(publicado).toContainText('me atendieron muy bien');
  await expect(publicado.getByRole('img', { name: '4 de 5 estrellas' })).toBeVisible();

  // Y lo puede sacar
  await panel.getByRole('button', { name: /^Aprobado/ }).click();
  await panel.getByRole('button', { name: `Sacar de la portada el testimonio de ${nombre}` }).click();
  await expect(panel.getByRole('status').getByText(`Testimonio de ${nombre} rechazado.`)).toBeVisible();
  await page.reload();
  await expect(portada).toBeVisible();
  await expect(portada.getByText(nombre)).toHaveCount(0);
});

test('un testimonio con datos de contacto queda marcado y no se aprueba sin confirmar', async ({ page, otraPagina }) => {
  const nombre = `Marcada ${Date.now()}`;
  await page.goto('/testimonio');
  await dejarTestimonio(page, nombre, 'Muy buena atención, escríbanme a marcada@correo.cl y les cuento más.');
  await page.getByRole('group', { name: /^Tu nota/ }).locator('label').nth(4).click();
  await page.getByRole('button', { name: 'Enviar testimonio' }).click();
  await expect(page.getByRole('heading', { name: '¡Gracias, Marcada!' })).toBeVisible();

  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin/testimonios');
  const recibido = panel.getByRole('listitem').filter({ hasText: nombre });
  await expect(recibido.getByText('Correo, teléfono o RUT')).toBeVisible();
  let pregunta = '';
  panel.once('dialog', (d) => ((pregunta = d.message()), d.dismiss()));
  await panel.getByRole('button', { name: `Aprobar el testimonio de ${nombre}` }).click();
  expect(pregunta).toContain('¿Publicarlo igual en la portada?');
  await panel.reload();
  await expect(recibido).toBeVisible();
  await page.goto('/');
  await expect(page.locator('#testimonios')).toBeVisible();
  await expect(page.locator('#testimonios').getByText(nombre)).toHaveCount(0);
});
