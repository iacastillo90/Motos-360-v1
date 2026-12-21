/** Formularios públicos que guardan en la API: contacto y mayoristas, primero con un error y luego bien. */
import { expect, test } from './base';

test('contacto: un mensaje muy corto muestra el error de la API y luego se envía', async ({ page }) => {
  await page.goto('/contacto');
  await page.getByLabel('Nombre').fill('Pedro Rojas');
  await page.getByLabel('Correo electrónico').fill('pedro.contacto@correo.cl');
  await page.getByLabel('Motivo').selectOption({ label: 'Ventas y pedidos' });
  await page.getByLabel('Mensaje').fill('hola');
  await page.getByRole('button', { name: 'Enviar mensaje' }).click();
  await expect(page.getByRole('alert')).toHaveText('Cuéntanos un poco más');
  await expect(page.getByLabel('Mensaje')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Mensaje')).toHaveAccessibleDescription(/Cuéntanos un poco más/);

  await page.getByLabel('Mensaje').fill('Quiero cotizar 10 cascos para mi equipo de reparto.');
  await page.getByRole('button', { name: 'Enviar mensaje' }).click();
  await expect(page.getByRole('heading', { name: 'Mensaje enviado' })).toBeVisible();
  await expect(page.getByText(/N° de consulta\s*K-\d{4}-\d{4}/)).toBeVisible();
});

test('mayoristas: un RUT sin guion se avisa junto al campo y luego se envía', async ({ page }) => {
  await page.goto('/mayoristas');
  await page.getByLabel('Razón social').fill('Taller Los Andes SpA');
  await page.getByLabel('RUT empresa').fill('761234567');
  await page.getByLabel('Tipo de negocio').selectOption({ index: 1 });
  await page.getByLabel('Nombre de contacto').fill('Juan Soto');
  await page.getByLabel('Ciudad / región').fill('Concepción, Biobío');
  await page.getByLabel('Correo').fill('compras@taller.cl');
  await page.getByLabel('Teléfono / WhatsApp').fill('+56 9 1234 5678');
  const enviar = page.getByRole('button', { name: /Enviar solicitud/ });
  await enviar.click();
  await expect(page.getByRole('alert')).toHaveText(/Escribe el RUT con guion/);
  await expect(page.getByLabel('RUT empresa')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('RUT empresa')).toHaveAccessibleDescription(/Escribe el RUT con guion/);

  await page.getByLabel('RUT empresa').fill('76.123.456-7');
  await enviar.click();
  await expect(page.getByRole('heading', { name: 'Solicitud recibida' })).toBeVisible();
  await expect(page.getByText(/C-\d{4}-\d{4}/)).toBeVisible();
});
