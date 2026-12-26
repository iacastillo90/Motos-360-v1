/**
 * Reembolsos, reclamos y contracargos (tarea 3.1c, hallazgo B10): casos 19 a 24 de docs/MERCADOPAGO.md.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { resumenPanel } from '../src/modules/resumen/resumen.service';
import { conRol } from './ayuda';
import { crearEscenario, type Escenario, type PagoFalso } from './mercadopago-falso';

const P = 'motor-baterias-02';
let e: Escenario;
let dueno: Awaited<ReturnType<typeof conRol>>;

const leer = async (numero: string) => (await PedidoModel.findOne({ numero }).lean())!;
const ver = async (numero: string) => (await dueno.get(`/v1/admin/pedidos/${numero}`).expect(200)).body;
const pasar = (numero: string, estado: string) => dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado });
const ventas = async () => (await resumenPanel({ verMontos: true, verCatalogo: false, verSolicitudes: false })).ventas.dia;

async function pagado() {
  const { numero, total } = await e.crear();
  const id = e.pago(numero, total);
  await e.avisar(id).expect(200);
  return { numero, total, id };
}
/** Mercado Pago cambia el pago y avisa. */
async function informar(id: string, cambio: Partial<PagoFalso>) {
  e.cambiarPago(id, cambio);
  await e.avisar(id).expect(200);
}
const devolver = (id: string, total: number) => informar(id, { status: 'refunded', status_detail: 'refunded', transaction_amount_refunded: total });

beforeAll(async () => {
  e = await crearEscenario();
  await ProductoModel.updateOne({ slug: P }, { $set: { stock: 500 } });
  dueno = await conRol('dueno', e.app);
});
beforeEach(() => e.reiniciar());
afterAll(() => e.cerrar());

describe('reembolsos', () => {
  it('caso 19: el reembolso total se ve en el pedido, se avisa una vez y el pedido no avanza', async () => {
    const antes = await ventas();
    const { numero, total, id } = await pagado();
    expect(await ventas()).toMatchObject({ pedidos: antes.pedidos + 1, monto: antes.monto! + total });

    await devolver(id, total);
    await e.avisar(id).expect(200);
    const p = await ver(numero);
    expect(p).toMatchObject({ estado: 'pagado', pago: { estado: 'approved', reversa: { situacion: 'reembolso-total', monto: total } } });
    expect(p.historial.filter((h: { nota?: string }) => /^Pago devuelto/.test(h.nota ?? ''))).toHaveLength(1);
    const correos = await e.correosDeRevision(numero);
    expect(correos.map((c) => c.para)).toEqual([['dueno@motos360.cl']]);
    expect(correos[0].texto).toContain(`/admin/pedidos/${numero}`);
    // Ya no cuenta como venta
    expect(await ventas()).toMatchObject({ pedidos: antes.pedidos, monto: antes.monto });

    for (const estado of ['preparando', 'despachado', 'entregado']) {
      expect((await pasar(numero, estado).expect(409)).body.error).toMatch(/Pago devuelto/);
    }
  });

  it('caso 19: al anularlo vuelve el stock, no pide otra devolución y el correo lo dice', async () => {
    const { numero, total, id } = await pagado();
    const stock = (await ProductoModel.findOne({ slug: P }).lean())!.stock;
    await devolver(id, total);
    const p = (await pasar(numero, 'cancelado').expect(200)).body;
    expect(p).not.toHaveProperty('devolucionPendiente');
    expect((await ProductoModel.findOne({ slug: P }).lean())!.stock).toBe(stock + 1);
    const lista = (await dueno.get('/v1/admin/pedidos?devolucion=pendiente').expect(200)).body;
    expect(lista.pedidos.map((x: { numero: string }) => x.numero)).not.toContain(numero);
    await dueno.post(`/v1/admin/pedidos/${numero}/devolucion`).send({ monto: total, fecha: '2026-12-22' }).expect(409);
    await e.correosListos();
    const anulado = e.correos.find((c) => c.asunto === `Pedido ${numero}: anulado`)!;
    expect(anulado.texto).toContain('ya fue devuelto por Mercado Pago');
    expect(anulado.texto).not.toContain('te contactamos para devolverte');
  });

  it('caso 19: anulado primero y devuelto después, la devolución pendiente se cierra sola', async () => {
    const { numero, total, id } = await pagado();
    expect((await pasar(numero, 'cancelado').expect(200)).body.devolucionPendiente).toBe(true);
    await devolver(id, total);
    const p = await ver(numero);
    expect(p.estado).toBe('cancelado');
    expect(p).not.toHaveProperty('devolucionPendiente');
  });

  it('caso 19: con boleta registrada, anular sigue pidiendo la nota de crédito', async () => {
    const { numero, total, id } = await pagado();
    await dueno.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'boleta', folio: 7001, fecha: '2026-12-22' }).expect(201);
    await devolver(id, total);
    expect((await pasar(numero, 'cancelado').expect(409)).body.error).toMatch(/nota de crédito/);
  });

  it('caso 20: el parcial muestra lo devuelto, descuenta la venta, deja avanzar y se actualiza', async () => {
    const antes = await ventas();
    const { numero, total, id } = await pagado();
    const parcial = (n: number) => informar(id, { status: 'approved', status_detail: 'partially_refunded', transaction_amount_refunded: n });
    await parcial(5000);
    expect((await leer(numero)).pago.reversa).toMatchObject({ situacion: 'reembolso-parcial', monto: 5000 });
    expect(await ventas()).toMatchObject({ pedidos: antes.pedidos + 1, monto: antes.monto! + total - 5000 });
    await parcial(9000);
    expect((await leer(numero)).pago.reversa!.monto).toBe(9000);
    // Una respuesta atrasada no baja lo devuelto
    await parcial(5000);
    expect((await leer(numero)).pago.reversa!.monto).toBe(9000);
    expect(await e.correosDeRevision(numero)).toHaveLength(2);
    await pasar(numero, 'preparando').expect(200);
    await devolver(id, total);
    expect((await leer(numero)).pago.reversa!.situacion).toBe('reembolso-total');
  });

  it('caso 20: si el primer aviso ya trae un reembolso parcial, queda pagado con lo devuelto anotado', async () => {
    const { numero, total } = await e.crear();
    await e.avisar(e.pago(numero, total, { status_detail: 'partially_refunded', transaction_amount_refunded: 3000 })).expect(200);
    expect(await leer(numero)).toMatchObject({ estado: 'pagado', pago: { reversa: { situacion: 'reembolso-parcial', monto: 3000 } } });
    expect(await e.correosDePago(numero)).toBe(2);
    expect(await e.correosDeRevision(numero)).toHaveLength(1);
  });

  it('avisos del mismo reembolso a la vez: se anota y se avisa una sola vez', async () => {
    const { numero, total, id } = await pagado();
    e.cambiarPago(id, { status: 'refunded', transaction_amount_refunded: total });
    const rs = await Promise.all(Array.from({ length: 6 }, () => e.avisar(id)));
    expect(rs.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect((await leer(numero)).historial.filter((h) => /^Pago devuelto/.test(h.nota ?? ''))).toHaveLength(1);
    expect(await e.correosDeRevision(numero)).toHaveLength(1);
  });

  it('caso 24: devolver el segundo pago no marca el pedido como devuelto', async () => {
    const { numero, total } = await pagado();
    const otro = e.pago(numero, total);
    await e.avisar(otro).expect(200);
    expect(await e.correosDeRevision(numero)).toHaveLength(1);
    await devolver(otro, total);
    const d = await leer(numero);
    expect(d).toMatchObject({ estado: 'pagado', pago: { estado: 'approved' } });
    expect(d.pago.reversa).toBeUndefined();
    await pasar(numero, 'preparando').expect(200);
  });
});

describe('reclamos y contracargos', () => {
  it('casos 21 y 23: el contracargo frena el pedido y, si se resuelve, puede seguir', async () => {
    const { numero, total, id } = await pagado();
    await informar(id, { status: 'charged_back', status_detail: 'in_process' });
    expect((await ver(numero)).pago.reversa).toMatchObject({ situacion: 'contracargo', monto: total, detalle: 'in_process' });
    await pasar(numero, 'preparando').expect(409);

    await informar(id, { status_detail: 'reimbursed' });
    expect((await ver(numero)).pago.reversa).toMatchObject({ situacion: 'resuelta', monto: 0 });
    expect((await e.correosDeRevision(numero)).at(-1)!.texto).toContain('Confirma en Mercado Pago');
    await pasar(numero, 'preparando').expect(200);
  });

  it('caso 21: el aviso del tema Contracargos consulta el pago que trae', async () => {
    const { numero, id } = await pagado();
    e.cambiarPago(id, { status: 'charged_back', status_detail: 'settled' });
    await e.avisarContracargo(id).expect(200);
    expect((await leer(numero)).pago.reversa).toMatchObject({ situacion: 'contracargo', detalle: 'settled' });
    expect((await e.correosDeRevision(numero))[0].texto).toContain('el dinero quedó retenido');
  });

  it('caso 21: un despacho que ya salió se puede marcar entregado; un retiro que sigue en el local, no', async () => {
    const enviado = await pagado();
    const retiro = await pagado();
    await PedidoModel.updateOne({ numero: enviado.numero }, { $set: { 'despacho.tipo': 'despacho' } });
    let folio = 8000;
    for (const { numero, id } of [enviado, retiro]) {
      await dueno.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'boleta', folio: folio++, fecha: '2026-12-22' }).expect(201);
      await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'despachado', seguimiento: { empresa: 'Starken', codigo: 'ABC123' } }).expect(200);
      await informar(id, { status: 'charged_back', status_detail: 'in_process' });
    }
    await pasar(enviado.numero, 'entregado').expect(200);
    await pasar(retiro.numero, 'entregado').expect(409);
    // El retiro no queda trabado: se anula con su nota de crédito y el stock vuelve
    const nc = { tipo: 'nota-credito', folio: 91, fecha: '2026-12-22', referencia: { tipo: 'boleta', folio: folio - 1 } };
    await dueno.patch(`/v1/admin/pedidos/${retiro.numero}`).send({ estado: 'cancelado', notaCredito: nc }).expect(200);
    expect((await leer(retiro.numero)).stockDevuelto).toBe(true);
  });

  it('casos 22 y 23: el reclamo se avisa sin frenar, y se cierra cuando el pago vuelve a aprobado', async () => {
    const { numero, id } = await pagado();
    await informar(id, { status: 'in_mediation', status_detail: 'pending' });
    expect((await leer(numero)).pago.reversa!.situacion).toBe('mediacion');
    await informar(id, { status: 'approved', status_detail: 'accredited' });
    await e.avisar(id).expect(200);
    expect((await leer(numero)).pago.reversa).toMatchObject({ situacion: 'resuelta', monto: 0 });
    expect(await e.correosDeRevision(numero)).toHaveLength(2);
    expect(await e.correosDePago(numero)).toBe(2);
  });
});
