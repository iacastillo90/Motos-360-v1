/** Rol vendedor: atiende pedidos, pero no ve ni puede hacer lo que es solo del dueño. */
import type { Page } from '@playwright/test';
import { API, PRODUCTO_COMPRA } from '../entorno';
import { expect, test } from './base';
import { menuDelPanel, comprarYPagar, crearVendedor, entrarAlPanel, sinDesborde } from './ayudas';

/** Llama a la API desde el navegador, con la sesión abierta en esa página, y devuelve el código de respuesta. */
const llamar = (page: Page, metodo: string, ruta: string, cuerpo?: unknown) =>
  page.evaluate(
    async ([url, method, body]) =>
      (await fetch(url!, { method: method!, credentials: 'include', headers: { 'X-Motos360': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body } : {}) })).status,
    [`${API}${ruta}`, metodo, cuerpo ? JSON.stringify(cuerpo) : null] as const,
  );

test('vendedor: prepara un pedido, no puede anular ni editar, y pierde el acceso al desactivarlo', async ({ page, otraPagina }) => {
  const cliente = await otraPagina();
  const { numero, enlace } = await comprarYPagar(cliente, { nombre: 'Carla Compra', email: `carla-${Date.now()}@correo.cl`, telefono: '+56 9 2222 3333' });
  const dueno = await otraPagina();
  await entrarAlPanel(dueno, '/admin/usuarios');
  const usuario = await crearVendedor(dueno, 'Valentín Ventas');

  // Solo ve sus secciones
  await entrarAlPanel(page, '/admin', usuario);
  await expect(menuDelPanel(page)).toBeVisible();
  const abrir = page.getByRole('button', { name: /^Panel: abrir menú/ });
  const enCelular = await abrir.isVisible();
  if (enCelular) await abrir.click();
  const menu = page.getByRole('navigation', { name: 'Secciones del panel' });
  await expect(menu.getByRole('link', { name: 'Productos' })).toBeAttached();
  const secciones = (await menu.getByRole('link').allInnerTexts()).map((t) => t.trim().split('\n')[0]!.toLowerCase().replace(/\s*\d.*$/, ''));
  expect(secciones).toEqual(['inicio', 'pedidos', 'solicitudes', 'asistente', 'productos']);
  if (enCelular) await page.getByRole('button', { name: 'Cerrar menú del panel' }).click();
  await sinDesborde(page);

  // Las direcciones del dueño lo devuelven al inicio, y la API tampoco responde
  for (const ruta of ['usuarios', 'clientes', 'sitio', 'testimonios', 'registro', `editar/producto/${PRODUCTO_COMPRA.slug}`]) {
    await page.goto(`/admin/${ruta}`);
    await expect(page).toHaveURL(/\/admin$/);
  }
  expect(await llamar(page, 'GET', '/v1/admin/pedidos')).toBe(200);
  expect(await llamar(page, 'GET', '/v1/admin/usuarios')).toBe(403);
  expect(await llamar(page, 'GET', '/v1/admin/clientes')).toBe(403);
  expect(await llamar(page, 'PATCH', `/v1/admin/pedidos/${numero}`, { estado: 'cancelado' })).toBe(403);

  // Los productos, solo para consultar
  await page.goto('/admin/productos');
  await expect(page.getByRole('heading', { level: 1, name: 'Consultar productos' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nuevo producto' })).toHaveCount(0);

  // Prepara el pedido; "anular" no está entre las opciones
  await page.goto(`/admin/pedidos/${numero}`);
  const estado = page.getByLabel('Nuevo estado');
  await expect(estado.locator('option')).toHaveText(['Sin cambio (Pagado)', 'En preparación', 'Listo para retirar', 'Entregado']);
  await estado.selectOption({ label: 'En preparación' });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('status').getByText(/^Guardado\. Le avisamos a/)).toBeVisible();
  await sinDesborde(page);
  await cliente.goto(enlace);
  await expect(cliente.getByRole('heading', { level: 1, name: 'En preparación' })).toBeVisible();

  // El dueño lo desactiva: su sesión se cierra y no puede volver a entrar
  dueno.once('dialog', (d) => d.accept());
  await dueno.getByRole('button', { name: `Desactivar a ${usuario.email}` }).click();
  await expect(dueno.getByRole('status').getByText(`${usuario.email} quedó desactivado.`)).toBeVisible();
  await page.reload();
  await page.getByLabel('Correo').fill(usuario.email);
  await page.getByLabel('Clave', { exact: true }).fill(usuario.clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).not.toBeEmpty();
  await expect(menuDelPanel(page)).toHaveCount(0);
});
