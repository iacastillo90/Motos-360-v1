/** Recuperar la clave del panel con el enlace que llega por correo (lo recibe el correo de mentira de ../correo.ts). */
import { expect, test } from './base';
import { ultimoCorreo } from '../correo';
import { crearVendedor, entrarAlPanel, sinDesborde } from './ayudas';

test('recuperar la clave: correo, clave nueva, sesiones cerradas y enlace de un solo uso', async ({ page, otraPagina }) => {
  const dueno = await otraPagina();
  await entrarAlPanel(dueno, '/admin/usuarios');
  const usuario = await crearVendedor(dueno, 'Vera Vendedora');

  // Una sesión abierta con la clave antigua, en otro equipo
  const otroEquipo = await otraPagina();
  await entrarAlPanel(otroEquipo, '/admin', usuario);
  await expect(otroEquipo.getByRole('button', { name: 'Salir' })).toBeVisible();

  // Un correo que no existe recibe la misma respuesta (no se delata quién tiene cuenta)
  const respuesta = 'Si el correo es de un usuario del panel, te enviamos un enlace';
  await page.goto('/admin');
  await page.getByRole('button', { name: '¿Olvidaste tu clave?' }).click();
  await sinDesborde(page);
  const desconocido = `nadie-${Date.now()}@correo.cl`;
  await page.getByLabel('Correo').fill(desconocido);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByRole('status')).toContainText(respuesta);

  await page.getByRole('button', { name: 'Volver a la entrada' }).click();
  await page.getByRole('button', { name: '¿Olvidaste tu clave?' }).click();
  await page.getByLabel('Correo').fill(usuario.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByRole('status')).toContainText(respuesta);

  await expect.poll(() => ultimoCorreo(usuario.email)).toMatch(/\/admin\/recuperar#t=/);
  const enlace = /https?:\/\/\S+\/admin\/recuperar#t=\S+/.exec((await ultimoCorreo(usuario.email))!)![0];
  // Se pidió antes que el otro: si le hubiera salido un correo, ya habría llegado
  expect(await ultimoCorreo(desconocido)).toBeNull();

  // Las dos claves tienen que ser iguales
  const nueva = 'otra-clave-del-vendedor';
  await page.goto(enlace);
  await page.getByLabel(/^Clave nueva/).fill(nueva);
  await page.getByLabel('Repite la clave nueva').fill(`${nueva}-mal`);
  await page.getByRole('button', { name: 'Guardar clave' }).click();
  await expect(page.getByText('Las dos claves no son iguales.')).toBeVisible();
  await sinDesborde(page);
  await page.getByLabel('Repite la clave nueva').fill(nueva);
  await page.getByRole('button', { name: 'Guardar clave' }).click();
  await expect(page.getByRole('status')).toContainText('tu clave nueva quedó guardada');
  await expect(page).toHaveURL(/\/admin\/recuperar$/);

  // La sesión que estaba abierta se cerró
  await otroEquipo.reload();
  await expect(otroEquipo.getByRole('button', { name: 'Entrar' })).toBeVisible();

  // La clave antigua ya no entra y la nueva sí
  await page.getByRole('link', { name: 'Entrar al panel' }).click();
  await page.getByLabel('Correo').fill(usuario.email);
  await page.getByLabel('Clave', { exact: true }).fill(usuario.clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).not.toBeEmpty();
  await page.getByLabel('Clave', { exact: true }).fill(nueva);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible();

  // El enlace sirve una sola vez
  const despues = await otraPagina();
  await despues.goto(enlace);
  await despues.getByLabel(/^Clave nueva/).fill('una-tercera-clave');
  await despues.getByLabel('Repite la clave nueva').fill('una-tercera-clave');
  await despues.getByRole('button', { name: 'Guardar clave' }).click();
  await expect(despues.getByRole('alert')).toContainText(/venció|no es válido/);
});
