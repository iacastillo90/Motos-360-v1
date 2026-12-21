/** Pasos que se repiten entre pruebas. */
import { expect, type Page } from '@playwright/test';
import { DUENO, PRODUCTO_COMPRA } from '../entorno';

/** Agrega una unidad del producto de prueba desde su ficha y abre el checkout desde el carro. */
export async function agregarYIrAlCheckout(page: Page) {
  await page.goto(`/producto/${PRODUCTO_COMPRA.slug}`);
  await expect(page.getByRole('heading', { level: 1, name: PRODUCTO_COMPRA.nombre })).toBeVisible();
  await page.getByRole('button', { name: 'Agregar al carro', exact: true }).click();
  await expect(page.getByRole('link', { name: /Carro: 1 producto/ })).toBeVisible();
  await page.getByRole('link', { name: /Carro: 1 producto/ }).click();
  await expect(page.getByRole('heading', { name: 'Tu carro' })).toBeVisible();
  await page.getByRole('link', { name: /Continuar compra/ }).click();
  await expect(page.getByRole('heading', { name: 'Datos de la compra' })).toBeVisible();
}

/** Llena los datos del cliente en el checkout. */
export async function llenarCliente(page: Page, cliente: { nombre: string; email: string; telefono: string }) {
  await page.getByLabel('Nombre y apellido').fill(cliente.nombre);
  await page.getByLabel('Correo').fill(cliente.email);
  await page.getByLabel('Teléfono').fill(cliente.telefono);
  await page.getByRole('checkbox', { name: /Acepto los términos/ }).check();
}

/** En la página de prueba que reemplaza a Mercado Pago (la sirve la API), aprueba el pago. */
export async function aprobarPagoSimulado(page: Page) {
  await expect(page.getByRole('heading', { name: 'Pago de prueba' })).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar pago' }).click();
}

/** Entra al panel con el usuario dueño. */
export async function entrarAlPanel(page: Page, ruta = '/admin/productos') {
  await page.goto(ruta);
  await page.getByLabel('Correo').fill(DUENO.email);
  await page.getByLabel('Clave', { exact: true }).fill(DUENO.clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Clave', { exact: true })).toBeHidden();
}
