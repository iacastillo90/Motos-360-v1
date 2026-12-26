/** Reserva de una moto: el cliente la pide desde la ficha y el dueño la atiende en el panel. */
import { expect, test } from './base';
import { entrarAlPanel, sinDesborde } from './ayudas';

test('reservar una moto: error en un campo, envío y solicitud en el panel', async ({ page, otraPagina }) => {
  const nombre = `Rosa Reserva ${Date.now()}`;
  // Mañana, en la hora de Chile
  const visita = new Date(Date.now() + 24 * 3600 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });

  await page.goto('/motos');
  await page.locator('main a[href^="/motos/"]').first().click();
  await expect(page).toHaveURL(/\/motos\/[^/]+$/);
  await page.getByRole('button', { name: 'Reservar', exact: true }).click();
  const reserva = page.getByRole('region', { name: 'Reservar moto' });
  const moto = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
  await expect(reserva.getByLabel('Nombre')).toBeFocused();
  await sinDesborde(page);

  // Un teléfono que no sirve: el error sale en su campo y no se pierde lo escrito
  await reserva.getByLabel('Nombre').fill(nombre);
  await reserva.getByLabel('Teléfono').fill('123');
  await reserva.getByLabel('Fecha preferida de visita').fill(visita);
  await reserva.getByLabel('Comentario').fill('La quiero en negro.');
  await reserva.getByRole('button', { name: 'Enviar solicitud de reserva' }).click();
  await expect(reserva.getByLabel('Teléfono')).toHaveAttribute('aria-invalid', 'true');
  await expect(reserva.getByLabel('Nombre')).toHaveValue(nombre);

  await reserva.getByLabel('Teléfono').fill('+56 9 5555 1234');
  await reserva.getByRole('button', { name: 'Enviar solicitud de reserva' }).click();
  await expect(reserva.getByRole('heading', { name: 'Reserva enviada' })).toBeFocused();
  const numero = /R-\d{4}-\d{4}/.exec(await reserva.innerText())?.[0];
  expect(numero).toBeTruthy();
  const whatsapp = await reserva.getByRole('link', { name: 'Enviar también por WhatsApp' }).getAttribute('href');
  expect(decodeURIComponent(whatsapp!)).toContain(`Reserva ${numero}`);
  await sinDesborde(page);

  // El dueño la encuentra entre las reservas, con los datos del cliente, y la marca en proceso
  const panel = await otraPagina();
  await entrarAlPanel(panel, '/admin/solicitudes');
  await panel.getByRole('button', { name: 'Reservas de moto' }).click();
  const solicitud = panel.getByRole('listitem').filter({ hasText: numero! });
  await expect(solicitud).toContainText(new RegExp(moto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  await expect(solicitud).toContainText(nombre);
  await expect(solicitud).toContainText('+56 9 5555 1234');
  await expect(solicitud).toContainText(visita.split('-').reverse().join('-'));
  await expect(solicitud).toContainText('La quiero en negro.');
  await sinDesborde(panel);
  const guardado = panel.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/v1/admin/solicitudes/'));
  await panel.getByLabel(`Estado de ${numero}`).selectOption({ label: 'En proceso' });
  expect((await guardado).ok()).toBe(true);
  await panel.reload();
  await expect(panel.getByLabel(`Estado de ${numero}`)).toHaveValue('en-proceso');
});
