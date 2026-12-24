/** Asistente de la tienda (widget de chat): abrirlo, una pregunta frecuente y buscar un producto. */
import { expect, test } from './base';

test('asistente: pregunta frecuente y búsqueda de un producto', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Abrir asistente/ }).click();
  const chat = page.getByRole('dialog', { name: /Asistente de/ });
  await expect(chat).toBeVisible();
  await expect(chat.getByRole('textbox', { name: 'Escribe tu consulta' })).toBeFocused();

  // Pregunta frecuente desde los botones de inicio
  const conversacion = chat.getByRole('log', { name: 'Conversación' });
  await chat.getByRole('button', { name: 'Horarios y ubicación' }).click();
  await expect(conversacion.getByText(/Escribiendo/)).toHaveCount(0);
  await expect(conversacion).toContainText(/horario|lunes|abrimos|atendemos/i);

  // Búsqueda de un producto por texto libre: tarjetas con precio y enlace a la ficha
  await chat.getByRole('textbox', { name: 'Escribe tu consulta' }).fill('batería YTX6.5L');
  await chat.getByRole('button', { name: 'Enviar' }).click();
  const tarjeta = conversacion.getByRole('listitem').filter({ hasText: 'YTX6.5L-BS' }).first();
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta).toContainText('$28.500');
  await tarjeta.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/producto\/motor-baterias-07/);
});
