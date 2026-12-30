/**
 * Pagos que se quedaron sin aviso (tarea 3.1e): caso 25 de docs/MERCADOPAGO.md.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { buscarPagosPerdidos, crearBusquedaDePagos } from '../src/modules/pedidos/pagos-perdidos';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { crearEscenario, type Escenario } from './mercadopago-falso';

const P = 'motor-baterias-02';
let e: Escenario;

const leer = async (numero: string) => (await PedidoModel.findOne({ numero }).lean())!;
const stock = async () => (await ProductoModel.findOne({ slug: P }).lean())!.stock;
const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000);
/** Cambia fechas que Mongoose maneja solo (creadoEn, actualizadoEn). */
const fechar = (numero: string, fechas: Record<string, Date>) => PedidoModel.collection.updateOne({ numero }, { $set: fechas });
const buscar = (opciones?: { anulados?: boolean }) => buscarPagosPerdidos(e.pagosApi, e.log, opciones);

/** Pedido sin pagar creado hace 20 minutos. */
async function pedido() {
  const p = await e.crear();
  await fechar(p.numero, { creadoEn: hace(20) });
  return p;
}

beforeAll(async () => {
  e = await crearEscenario();
});
beforeEach(async () => {
  await e.reiniciar();
  await PedidoModel.deleteMany({});
  await ProductoModel.updateOne({ slug: P }, { $set: { stock: 50 } });
  e.busquedas.length = 0;
});
afterAll(() => e.cerrar());

describe('pagos sin aviso (caso 25)', () => {
  it('encuentra el pago aprobado, deja el pedido pagado y avisa una sola vez', async () => {
    const { numero, total } = await pedido();
    e.pago(numero, total, { status: 'rejected' });
    const id = e.pago(numero, total);
    expect(await buscar()).toBe(1);
    expect(await leer(numero)).toMatchObject({ estado: 'pagado', pago: { estado: 'approved', idPago: id } });
    expect(await stock()).toBe(49);
    expect(await buscar()).toBe(0);
    await e.avisar(id).expect(200);
    expect(await e.correosDePago(numero)).toBe(2);
  });

  it('un pedido vencido pero pagado no se anula: la búsqueda va antes del barrido', async () => {
    const { numero, total } = await pedido();
    await PedidoModel.updateOne({ numero }, { $set: { venceEn: hace(1) } });
    e.pago(numero, total);
    await crearBusquedaDePagos(e.pagosApi, e.log)();
    await liberarVencidos();
    const d = await leer(numero);
    expect(d.estado).toBe('pagado');
    expect(d.historial.map((h) => h.estado)).not.toContain('cancelado');
  });

  it('recupera un pedido que ya se había anulado por vencer y vuelve a descontar el stock', async () => {
    const { numero, total } = await pedido();
    await PedidoModel.updateOne({ numero }, { $set: { venceEn: hace(1) } });
    await liberarVencidos();
    expect(await stock()).toBe(50);
    e.pago(numero, total);
    expect(await buscar({ anulados: false })).toBe(0);
    expect(await buscar()).toBe(1);
    expect((await leer(numero)).estado).toBe('pagado');
    expect(await stock()).toBe(49);
  });

  it('no busca los recién creados, los pagados ni los anulados hace más de 3 días', async () => {
    await e.crear();
    const pagado = await pedido();
    await e.avisar(e.pago(pagado.numero, pagado.total)).expect(200);
    const viejo = await pedido();
    await PedidoModel.updateOne({ numero: viejo.numero }, { $set: { estado: 'cancelado' } });
    await fechar(viejo.numero, { actualizadoEn: hace(4 * 24 * 60) });
    expect(await buscar()).toBe(0);
    expect(e.busquedas).toEqual([]);
  });

  it('un pago por otro monto no paga el pedido y se avisa a la tienda una vez', async () => {
    const { numero, total } = await pedido();
    e.pago(numero, total - 1);
    await buscar();
    await buscar();
    expect((await leer(numero)).estado).toBe('pendiente-pago');
    expect(await e.correosDeRevision(numero)).toHaveLength(1);
  });

  it('sin pagos o con uno pendiente, el pedido sigue esperando', async () => {
    const a = await pedido();
    const b = await pedido();
    e.pago(b.numero, b.total, { status: 'in_process' });
    expect(await buscar()).toBe(0);
    expect(e.busquedas.sort()).toEqual([a.numero, b.numero].sort());
    expect((await leer(a.numero)).estado).toBe('pendiente-pago');
    expect(await leer(b.numero)).toMatchObject({ estado: 'pendiente-pago', pago: { estado: 'in_process' } });
  });

  it('si Mercado Pago falla no cambia nada y la próxima pasada lo encuentra', async () => {
    const { numero, total } = await pedido();
    e.pago(numero, total);
    e.fallar(true);
    expect(await buscar()).toBe(0);
    expect((await leer(numero)).estado).toBe('pendiente-pago');
    e.fallar(false);
    expect(await buscar()).toBe(1);
  });

  it('los anulados se miran en la primera pasada y después una vez por hora', async () => {
    const { numero } = await pedido();
    await PedidoModel.updateOne({ numero }, { $set: { estado: 'cancelado' } });
    const pasada = crearBusquedaDePagos(e.pagosApi, e.log);
    await pasada();
    await pasada();
    expect(e.busquedas).toEqual([numero]);
  });
});
