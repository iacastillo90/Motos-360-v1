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

/** Entra al panel, con el usuario dueño si no se indica otro. */
export async function entrarAlPanel(page: Page, ruta = '/admin/productos', usuario = DUENO) {
  await page.goto(ruta);
  await page.getByLabel('Correo').fill(usuario.email);
  await page.getByLabel('Clave', { exact: true }).fill(usuario.clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Clave', { exact: true })).toBeHidden();
}

/** Solo con sesión en el panel: la salida del menú lateral o, en celular, el botón que abre ese menú. */
export const menuDelPanel = (page: Page) => page.getByRole('button', { name: /^(Salir$|Panel: abrir menú)/ });

/** Compra una unidad con retiro en el local, la paga y devuelve el número del pedido y su enlace privado. */
export async function comprarYPagar(page: Page, cliente: { nombre: string; email: string; telefono: string }) {
  await agregarYIrAlCheckout(page);
  await llenarCliente(page, cliente);
  await page.getByRole('button', { name: 'Pagar con Mercado Pago' }).click();
  await aprobarPagoSimulado(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Pagado' })).toBeVisible();
  const url = new URL(page.url());
  return { numero: url.pathname.split('/').pop()!, enlace: `${url.pathname}?t=${url.searchParams.get('t')}` };
}

/** Crea un vendedor desde Panel → Usuarios (la página ya tiene la sesión del dueño). */
export async function crearVendedor(page: Page, nombre: string) {
  const usuario = { nombre, email: `vendedor-${Date.now()}@correo.cl`, clave: 'clave-inicial-del-vendedor' };
  await page.goto('/admin/usuarios');
  await page.getByLabel('Correo', { exact: true }).fill(usuario.email);
  await page.getByLabel('Nombre (opcional)').fill(usuario.nombre);
  await expect(page.getByLabel('Rol', { exact: true })).toHaveValue('vendedor');
  await page.getByLabel(/^Clave inicial/).fill(usuario.clave);
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByRole('status').getByText(`Usuario ${usuario.email} creado`)).toBeVisible();
  return usuario;
}

/** La página no se sale por el lado: en el celular eso obliga a moverla en horizontal y corta botones. */
export async function sinDesborde(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra, `píxeles de más a lo ancho en ${new URL(page.url()).pathname}`).toBeLessThanOrEqual(0);
}

/** El visitante cambia de opinión en el pie de página y acepta que se midan sus visitas. */
export async function aceptarCookies(page: Page) {
  await page.getByRole('button', { name: 'Preferencias de cookies' }).click();
  await page.getByRole('region', { name: 'Aviso de cookies' }).getByRole('button', { name: 'Aceptar' }).click();
}

/** Abre el asistente de la tienda. */
export async function abrirAsistente(page: Page) {
  await page.getByRole('button', { name: /Abrir asistente/ }).click();
  const chat = page.getByRole('dialog', { name: /Asistente de/ });
  await expect(chat).toBeVisible();
  const conversacion = chat.getByRole('log', { name: 'Conversación' });
  return {
    chat,
    conversacion,
    /** Escribe una consulta y espera la respuesta. */
    async preguntar(texto: string) {
      const antes = await conversacion.getByText('Asistente:', { exact: true }).count();
      await chat.getByRole('textbox', { name: 'Escribe tu consulta' }).fill(texto);
      await chat.getByRole('button', { name: 'Enviar', exact: true }).click();
      await expect(conversacion.getByText('Asistente:', { exact: true })).toHaveCount(antes + 1);
    },
  };
}
