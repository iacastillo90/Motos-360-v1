/** Formularios públicos que guardan en la API: contacto, primero con un error y luego bien. */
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

test('mayoristas: en pausa, la dirección lleva a contacto', async ({ page }) => {
  await page.goto('/mayoristas');
  await expect(page).toHaveURL(/\/contacto$/);
});
