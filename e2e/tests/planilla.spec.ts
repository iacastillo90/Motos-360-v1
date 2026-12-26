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

test('planilla: crea los SKU nuevos del Excel del dueño, ocultos y sin familia', async ({ page }) => {
  await entrarAlPanel(page);
  await page.getByRole('link', { name: 'Descargar o subir Excel' }).click();
  const csv = 'Producto;SKU;Stock;Precio Venta Bruto\nBATERIA DE PRUEBA E2E;E2E-001;2;21.500\n';
  await page.getByLabel('Archivo de Excel o CSV').setInputFiles({ name: 'stock-dueno.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Revisar cambios' }).click();
  await expect(page.getByText('BATERIA DE PRUEBA E2E')).toBeVisible();
  // Sin marcar la casilla no hay nada que aplicar
  await expect(page.getByRole('button', { name: /^Crear 1 producto$/ })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Crear 1 producto nuevo' }).check();
  await page.getByRole('button', { name: /^Crear 1 producto$/ }).click();
  await expect(page.getByRole('status').getByText('1 producto creado')).toBeVisible();

  await page.goto('/admin/editar/producto/bateria-de-prueba-e2e');
  await expect(page.getByLabel('Familia')).toHaveValue('sin-familia');
  await expect(page.getByLabel('SKU o código (opcional)')).toHaveValue('E2E-001');

  // Con otra planilla se le pone familia y se muestra en la tienda, sin abrir su ficha
  await page.goto('/admin/planilla');
  const familias = 'SKU;Visible;Familia;Subcategoría\nE2E-001;Sí;Repuestos;Baterías\n';
  await page.getByLabel('Archivo de Excel o CSV').setInputFiles({ name: 'familias.csv', mimeType: 'text/csv', buffer: Buffer.from(familias) });
  await page.getByRole('button', { name: 'Revisar cambios' }).click();
  await expect(page.getByText('Repuestos / Baterías')).toBeVisible();
  await page.getByRole('button', { name: 'Aplicar a 1 producto' }).click();
  await expect(page.getByRole('status').getByText('1 producto actualizado')).toBeVisible();
  await page.goto('/producto/bateria-de-prueba-e2e');
  await expect(page.getByRole('heading', { level: 1, name: /bater.a de prueba e2e/i })).toBeVisible();
});

test('planilla: crea las subcategorías que faltan solo al aceptarlo', async ({ page }) => {
  await entrarAlPanel(page);
  await page.goto('/admin/planilla');
  const csv = 'Producto;SKU;Precio;Visible;Familia;Subcategoría\nTENSOR DE PRUEBA E2E;E2E-002;5.000;Sí;Repuestos;Tensores e2e\n';
  await page.getByLabel('Archivo de Excel o CSV').setInputFiles({ name: 'familias.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Revisar cambios' }).click();
  const casilla = page.getByRole('checkbox', { name: 'Crear 1 subcategoría' });
  await expect(casilla).not.toBeChecked();
  await expect(page.getByText('no existe "Tensores e2e" en Repuestos')).toBeVisible();

  // Al marcarla se revisa de nuevo: la fila deja de ser un error y el producto se puede crear
  await casilla.click();
  await expect(casilla).toBeChecked();
  await expect(page.getByText('no existe "Tensores e2e"')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Crear 1 producto nuevo' }).check();
  await page.getByRole('button', { name: /^Crear 1 producto$/ }).click();
  await expect(page.getByRole('status').getByText('1 subcategoría creada')).toBeVisible();

  await page.goto('/producto/tensor-de-prueba-e2e');
  await expect(page.getByRole('heading', { level: 1, name: /tensor de prueba e2e/i })).toBeVisible();
});
