/** Compatibilidad por moto (2.3): el dueño confirma una moto en grupo y el cliente filtra el catálogo con ella. */
import { expect, test } from './base';
import { entrarAlPanel } from './ayudas';

test('confirmar motos en grupo y filtrar el catálogo', async ({ page, otraPagina }) => {
  await entrarAlPanel(page, '/admin/planilla');
  const csv = [
    'SKU;Producto;Precio;Stock;Visible;Familia;Subcategoría;Motos compatibles',
    'E2E-M1;FILTRO AIRE KLR250 PRUEBA;5000;3;Sí;Repuestos;Frenos;',
    'E2E-M2;PASTILLAS FRENO KLR250 PRUEBA;7000;3;Sí;Repuestos;Frenos;',
    'E2E-M3;DISCO FRENO KLR250 9401 PRUEBA;9000;3;Sí;Repuestos;Frenos;',
    'E2E-M4;DISCO FRENO FZ16 PRUEBA;9000;3;Sí;Repuestos;Frenos;Yamaha FZ16 (150 cc, 2010-2016)',
  ].join('\n');
  await page.getByLabel('Archivo de Excel o CSV').setInputFiles({ name: 'motos.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Revisar cambios' }).click();
  await expect(page.getByText('Motos: Yamaha FZ16 (150 cc, 2010-2016)')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Crear 4 productos nuevos' }).check();
  await page.getByRole('button', { name: /^Crear 4 productos$/ }).click();
  await expect(page.getByRole('status').getByText('4 productos creados')).toBeVisible();

  await page.goto('/admin/productos');
  await page.getByRole('link', { name: 'Motos compatibles' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Motos compatibles' })).toBeVisible();
  await page.getByLabel('Moto sugerida').selectOption({ label: 'Kawasaki KLR250 (3)' });
  await expect(page.getByLabel('Modelo')).toHaveValue('KLR250');
  // El que parece traer años no se marca solo
  await page.getByRole('button', { name: 'Marcar 2 (sin los que tienen aviso)' }).click();
  await expect(page.getByRole('checkbox', { name: /9401/ })).not.toBeChecked();
  await page.getByRole('button', { name: 'Confirmar Kawasaki KLR250 (250 cc) en 2 productos' }).click();
  await expect(page.getByText('quedó confirmada en 2 productos')).toBeVisible();
  await expect(page.getByLabel('Moto sugerida').locator('option:checked')).toHaveText('Kawasaki KLR250 (1)');

  // El cliente ve solo lo confirmado, y el filtro se mantiene al cambiar de subcategoría
  const cliente = await otraPagina();
  await cliente.goto('/repuestos/frenos');
  const filtro = cliente.getByRole('group', { name: 'Filtrar por tu moto' });
  await filtro.getByLabel('Marca', { exact: true }).selectOption('Kawasaki');
  await filtro.getByLabel('Modelo', { exact: true }).selectOption('KLR250');
  await expect(cliente.getByText('2 productos para Kawasaki KLR250')).toBeVisible();
  await expect(cliente.getByRole('heading', { level: 3, name: /9401/i })).toHaveCount(0);
  await cliente.getByRole('link', { name: /^Todo repuestos/ }).click();
  await expect(cliente).toHaveURL(/\/repuestos\?moto=Kawasaki/);
  await expect(cliente.getByText('2 productos para Kawasaki KLR250')).toBeVisible();
  await filtro.getByLabel('Marca', { exact: true }).selectOption('Yamaha');
  await filtro.getByLabel('Cilindrada', { exact: true }).selectOption('150');
  await expect(cliente.getByText('Revisa en la ficha el modelo y los años')).toBeVisible();
  await filtro.getByLabel('Modelo', { exact: true }).selectOption('FZ16');
  await filtro.getByLabel('Año', { exact: true }).selectOption('2020');
  await expect(cliente.getByText('0 productos para Yamaha FZ16 2020')).toBeVisible();
  await filtro.getByLabel('Año', { exact: true }).selectOption('2012');
  await expect(cliente.getByText('1 producto para Yamaha FZ16 2012')).toBeVisible();

  // Deshacer deja todo como estaba
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('de 2 productos')).toBeVisible();
  await expect(page.getByLabel('Moto sugerida').locator('option:checked')).toHaveText('Kawasaki KLR250 (3)');
});
