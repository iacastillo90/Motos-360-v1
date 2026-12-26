/** SKU en el panel: se escribe al crear, se ve en la lista, sirve para buscar y no se repite. */
import { expect, test } from './base';
import { entrarAlPanel } from './ayudas';

test('SKU: crear, verlo en la lista y no poder repetirlo', async ({ page }) => {
  await entrarAlPanel(page);
  await page.goto('/admin/nuevo/producto');
  await page.getByLabel('Nombre').fill('Maneta de prueba SKU');
  await page.getByLabel('Precio (CLP)').fill('9990');
  await page.getByLabel('SKU o código (opcional)').fill('MAN-77');
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.getByText('SKU MAN-77', { exact: true })).toBeVisible();

  // La ficha de otro producto no lo acepta: el error sale junto al campo y no se guarda nada más
  await page.goto('/admin/editar/producto/repuestos-frenos-05');
  const sku = page.getByLabel('SKU o código (opcional)');
  await sku.fill('man-77');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Ya lo tiene "Maneta de prueba SKU"', { exact: true })).toBeVisible();
  await expect(sku).toBeFocused();
  await sku.fill('MAN-78');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Guardado. El cambio ya se ve en el sitio.')).toBeVisible();

  await page.getByRole('link', { name: 'Productos', exact: true }).first().click();
  await page.getByRole('searchbox', { name: 'Buscar producto' }).fill('man-7');
  await expect(page.getByText('SKU MAN-77')).toBeVisible();
  await expect(page.getByText('SKU MAN-78')).toBeVisible();
  await page.getByRole('checkbox', { name: /^Sin SKU/ }).check();
  await expect(page.getByText('No hay productos con esa búsqueda.')).toBeVisible();

  // La tienda muestra el SKU real, y no inventa uno para los que no tienen
  await page.goto('/producto/repuestos-frenos-05');
  await expect(page.getByText('MAN-78', { exact: true })).toBeVisible();
});
