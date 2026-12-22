/** Excel de productos (2.2): descargar, revisar una planilla, elegir qué aplicar y comprobar el efecto. */
import { readFile } from 'node:fs/promises';
import { expect, test } from './base';
import { entrarAlPanel } from './ayudas';

const CODIGO = 'repuestos-frenos-02';

test('planilla: descargar, revisar y aplicar', async ({ page }) => {
  await entrarAlPanel(page);
  await page.getByRole('link', { name: 'Descargar o subir Excel' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Excel de productos' })).toBeVisible();

  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar Excel' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(/^motos360-productos-\d{4}-\d\d-\d\d\.xlsx$/);
  const excel = await readFile(await archivo.path());

  // El mismo archivo, sin tocar: nada que aplicar
  const entrada = page.getByLabel('Archivo de Excel o CSV');
  await entrada.setInputFiles({ name: 'igual.xlsx', mimeType: 'application/octet-stream', buffer: excel });
  await page.getByRole('button', { name: 'Revisar cambios' }).click();
  await expect(page.getByRole('status').getByText('no hay cambios para aplicar')).toBeVisible();

  // Una planilla con cambios, un error y un SKU que no existe
  const csv = `Código web;SKU;Precio;Stock\n${CODIGO};00451;45.990;3\nrepuestos-frenos-03;;caro;1\n;BS-999;1000;1\n`;
  await entrada.setInputFiles({ name: 'bodega.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Revisar cambios' }).click();
  await expect(page.getByText('"caro" no es un número entero')).toBeVisible();
  await expect(page.getByText('BS-999')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Stock (1)' }).uncheck();
  await page.getByRole('button', { name: 'Aplicar a 1 producto' }).click();
  await expect(page.getByRole('status').getByText('1 producto actualizado')).toBeVisible();

  // La lista y la ficha muestran lo nuevo; el stock, que se desmarcó, sigue igual
  await page.getByRole('link', { name: 'Productos', exact: true }).first().click();
  await expect(page.getByRole('link', { name: /\$45\.990/ })).toBeVisible();
  await page.goto(`/admin/editar/producto/${CODIGO}`);
  await expect(page.getByLabel('SKU')).toHaveValue('00451');
  await expect(page.getByLabel('Stock (unidades)')).not.toHaveValue('3');
});
