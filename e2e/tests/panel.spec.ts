/** Panel del dueño: entrar, crear un producto, editarlo, ocultarlo y comprobar el efecto en la tienda. */
import { expect, test } from './base';
import { entrarAlPanel } from './ayudas';

test('panel: crear, editar y ocultar un producto', async ({ page, otraPagina }) => {
  const nombre = `Kit de arrastre E2E ${Date.now()}`;
  await entrarAlPanel(page);
  await expect(page.getByRole('heading', { name: 'Editar productos' })).toBeVisible();

  // Crear
  await page.getByRole('link', { name: /Nuevo producto/ }).click();
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Familia').selectOption('repuestos');
  await page.getByLabel('Subcategoría').selectOption({ index: 0 });
  await page.getByLabel('Marca').fill('DID');
  await page.getByLabel('Stock (unidades)').fill('7');
  await page.getByLabel('Precio (CLP)').fill('25990');
  await page.getByLabel('Descripción (opcional)').fill('Cadena y piñones para las pruebas de punta a punta.');
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page).toHaveURL(/\/admin\/editar\/producto\/kit-de-arrastre-e2e-\d+$/);
  const slug = new URL(page.url()).pathname.split('/').pop()!;

  // La tienda lo muestra (en otra pestaña, sin sesión)
  const tienda = await otraPagina();
  await tienda.goto(`/producto/${slug}`);
  await expect(tienda.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
  await expect(tienda.getByText('$25.990').first()).toBeVisible();

  // Editar el precio y la descripción
  await page.getByLabel('Precio (CLP)').fill('23990');
  await page.getByLabel('Descripción', { exact: true }).fill('Kit editado desde el panel en la prueba de punta a punta.');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status').getByText(/Guardado/)).toBeVisible();
  await tienda.reload();
  await expect(tienda.getByText('$23.990').first()).toBeVisible();
  await expect(tienda.getByText('Kit editado desde el panel')).toBeVisible();

  // Ocultar
  await page.getByRole('checkbox', { name: /Ocultar del sitio/ }).check();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status').getByText(/Guardado/)).toBeVisible();
  await page.getByRole('link', { name: 'Productos', exact: true }).first().click();
  await page.getByRole('searchbox').or(page.getByPlaceholder(/Buscar/)).first().fill(nombre);
  await expect(page.getByRole('link', { name: new RegExp(nombre) }).getByText('Oculto')).toBeVisible();

  // Desaparece de la tienda: la ficha ya no está y el catálogo no lo lista
  await tienda.reload();
  await expect(tienda.getByRole('heading', { level: 1, name: nombre })).toHaveCount(0);
  await tienda.goto('/repuestos');
  await expect(tienda.getByRole('article').first()).toBeVisible();
  await expect(tienda.getByText(nombre)).toHaveCount(0);
});
