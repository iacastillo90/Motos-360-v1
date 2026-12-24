/**
 * Compra completa con el pago simulado (PAGO_SIMULADO=true: la API reemplaza a Mercado Pago por una
 * página suya que aprueba o rechaza sin cobrar).
 */
import { expect, test } from './base';
import { agregarYIrAlCheckout, aprobarPagoSimulado, entrarAlPanel, llenarCliente } from './ayudas';

test('retiro en el local: carro, checkout, pago y pedido pagado', async ({ page }) => {
  await agregarYIrAlCheckout(page);
  await llenarCliente(page, { nombre: 'Pedro Pérez', email: 'pedro.retiro@correo.cl', telefono: '+56 9 8765 4321' });
  // El retiro viene elegido y no tiene costo
  await expect(page.getByRole('radio', { name: /Retiro en el local/ })).toBeChecked();
  await expect(page.getByText('Retiro sin costo')).toBeVisible();

  await page.getByRole('button', { name: 'Pagar con Mercado Pago' }).click();
  await aprobarPagoSimulado(page);

  await expect(page).toHaveURL(/\/pedido\/[^/?]+\?t=/);
  await expect(page.getByRole('heading', { level: 1, name: 'Pagado' })).toBeVisible();
  await expect(page.getByText(/Recibimos tu pago\. Te escribimos a pedro\.retiro@correo\.cl/)).toBeVisible();
  await expect(page.getByText(/YTX6.5L-BS/)).toBeVisible();
  await expect(page.getByText('$28.500').first()).toBeVisible();
  // El carro quedó vacío
  await expect(page.getByRole('link', { name: /Carro: \d/ })).toHaveCount(0);
});

test('despacho por cotizar: el cliente pide, el dueño cotiza en el panel y el cliente paga con el enlace', async ({ page, otraPagina }) => {
  // 1. El cliente pide la cotización
  await agregarYIrAlCheckout(page);
  await llenarCliente(page, { nombre: 'Ana Soto', email: 'ana.despacho@correo.cl', telefono: '+56 9 1111 2222' });
  await page.getByText('Despacho a domicilio').click();
  await expect(page.getByText('Por cotizar')).toBeVisible();
  await page.getByLabel('Dirección').fill('Los Aromos 123');
  await page.getByLabel('Comuna').fill('Temuco');
  await page.getByLabel('Región').selectOption('La Araucanía');
  await page.getByRole('button', { name: 'Pedir cotización del despacho' }).click();

  await expect(page.getByText('Estamos cotizando el despacho')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Cotizando el despacho' })).toBeVisible();
  const numero = new URL(page.url()).pathname.split('/').pop()!;

  // 2. El dueño cotiza desde el panel (otra sesión del navegador)
  const panel = await otraPagina();
  await entrarAlPanel(panel, `/admin/pedidos/${numero}`);
  await expect(panel.getByText('Los Aromos 123, Temuco, La Araucanía', { exact: true })).toBeVisible();
  await panel.getByLabel('Costo del envío (0 = gratis)').fill('4990');
  await panel.getByLabel('Forma de envío').fill('Starken a domicilio');
  await panel.getByLabel(/Nota para el cliente/).fill('Llega en 2 a 3 días hábiles.');
  await expect(panel.getByText('$33.490').first()).toBeVisible();
  await panel.getByRole('button', { name: 'Guardar cotización y avisar al cliente' }).click();
  await expect(panel.getByText('Cotización guardada')).toBeVisible();
  const enlace = await panel.getByRole('textbox', { name: 'Enlace privado del pedido' }).inputValue();
  expect(enlace).toContain(`/pedido/${numero}?t=`);

  // 3. El cliente abre el enlace, ve el total con el despacho y paga
  await page.goto(enlace);
  await expect(page.getByRole('heading', { level: 1, name: 'Esperando el pago' })).toBeVisible();
  await expect(page.getByText('Starken a domicilio').first()).toBeVisible();
  await expect(page.getByText('$33.490').first()).toBeVisible();
  await page.getByRole('link', { name: 'Pagar con Mercado Pago' }).click();
  await aprobarPagoSimulado(page);

  await expect(page.getByRole('heading', { level: 1, name: 'Pagado' })).toBeVisible();
  await expect(page.getByText('Los Aromos 123, Temuco')).toBeVisible();
});
