/** Anular un pedido pagado con boleta: nota de crédito, stock de vuelta a la venta y devolución del dinero registrada. */
import { PRODUCTO_COMPRA } from '../entorno';
import { ultimoCorreo } from '../correo';
import { expect, test } from './base';
import { comprarYPagar, entrarAlPanel, sinDesborde } from './ayudas';

test('anular y devolver: boleta, nota de crédito, stock y devolución registrada', async ({ page, otraPagina }) => {
  const email = `daniela-${Date.now()}@correo.cl`;
  const cliente = await otraPagina();
  const { numero, enlace } = await comprarYPagar(cliente, { nombre: 'Daniela Devuelve', email, telefono: '+56 9 4444 5555' });

  // Boleta emitida en el local
  await entrarAlPanel(page, `/admin/pedidos/${numero}`);
  await expect(page.getByText('Documento pendiente: boleta.')).toBeVisible();
  await page.getByLabel('Folio', { exact: true }).fill('1501');
  await page.getByRole('button', { name: 'Registrar boleta' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Boleta 1501' })).toBeVisible();

  // Si se arrepiente en la pregunta, no pasa nada
  await page.getByLabel('Nuevo estado').selectOption('cancelado');
  await page.getByLabel('Folio de la nota de crédito').fill('77');
  await expect(page.getByLabel('Documento que anula').last()).toHaveValue('boleta:1501');
  await sinDesborde(page);
  let pregunta = '';
  page.once('dialog', (d) => ((pregunta = d.message()), d.dismiss()));
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  expect(pregunta).toContain(`¿Anular el pedido ${numero}?`);
  expect(pregunta).toContain('La devolución del pago se hace en Mercado Pago.');
  await expect(page.getByText('Devolución pendiente.')).toHaveCount(0);

  // Ahora sí
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Devolución pendiente.')).toBeVisible();
  await expect(page.getByText('Este pedido ya está cancelado.')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: /Nota de crédito 77.*anula boleta 1501/ })).toBeVisible();
  await expect.poll(() => ultimoCorreo(email)).toContain(`Tu pedido ${numero} fue anulado`);
  await cliente.goto(enlace);
  await expect(cliente.getByRole('heading', { level: 1, name: 'Cancelado' })).toBeVisible();

  // Queda en la lista de devoluciones pendientes
  await page.goto('/admin/pedidos?pendiente=devolucion');
  await expect(page.getByRole('link', { name: new RegExp(numero) })).toBeVisible();
  await page.getByRole('link', { name: new RegExp(numero) }).click();

  // No se puede devolver más de lo pagado
  const monto = page.getByLabel(/^Monto devuelto/);
  const pagado = await monto.inputValue();
  await monto.fill('9999999');
  await page.getByRole('button', { name: 'Registrar devolución' }).click();
  await expect(page.getByText(/^No puede pasar del total pagado/)).toBeVisible();
  await monto.fill(pagado.replace(/\D/g, ''));
  await page.getByLabel(/^Nota \(opcional\)/).fill('Operación 987654');
  await sinDesborde(page);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Registrar devolución' }).click();
  await expect(page.getByText('Devolución registrada:', { exact: true })).toBeVisible();
  await expect(page.getByText('Nota: Operación 987654')).toBeVisible();
  await page.goto('/admin/pedidos?pendiente=devolucion');
  await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
  await expect(page.getByRole('status').getByText(/^\d+ pedidos?$/)).toBeAttached();
  await expect(page.getByRole('link', { name: new RegExp(numero) })).toHaveCount(0);

  // El stock bajó con la venta y volvió, una sola vez, con la anulación
  await page.goto(`/admin/inventario/${PRODUCTO_COMPRA.slug}`);
  const movimientos = page.getByRole('list', { name: 'Historial de movimientos' }).getByRole('listitem').filter({ hasText: numero });
  await expect(movimientos).toHaveCount(2);
  const [devolucion, venta] = await movimientos.allInnerTexts();
  const stock = (t: string) => /stock (\d+) → (\d+)/i.exec(t)!.slice(1).map(Number) as [number, number];
  const [antes, vendida] = stock(venta!);
  const [anulada, despues] = stock(devolucion!);
  expect(vendida).toBe(antes - 1);
  expect(despues).toBe(anulada + 1);
});
