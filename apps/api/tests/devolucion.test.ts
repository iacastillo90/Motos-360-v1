/**
 * Devolución pendiente (decisión del dueño, 20-dic-2026): un pedido pagado y anulado queda "Devolución
 * pendiente" hasta que el dueño registra en el panel el monto y la fecha en que devolvió el dinero en
 * Mercado Pago. POST /v1/admin/pedidos/:numero/devolucion, permiso pedidos.anular (solo el dueño).
 */
import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aplicarPago } from '../src/modules/pedidos/pedidos.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ADMIN, ORIGEN, conRol } from './ayuda';

const P = 'motor-baterias-02';
const app = () =>
  crearApp({
    env: leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', PEDIDOS_PENDIENTES_MAX: '1000', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' }),
    log: crearLogger('silent', false),
    factorLimites: 100,
  });
let a: ReturnType<typeof app>;
type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let vendedor: Agente;

const pedido: NuevoPedido = {
  items: [{ productoId: P, cantidad: 1 }],
  cliente: { nombre: 'Pedro Soto', email: 'pedro@correo.cl', telefono: '+56 9 8765 4321' },
  despacho: { tipo: 'retiro' },
  aceptaTerminos: true,
};
const crear = async () => (await supertest(a).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedido).expect(201)).body as { numero: string; total: number };
const pagar = (numero: string, total: number) => aplicarPago({ idPago: `pago-${numero}`, estado: 'approved', numero, monto: total, moneda: 'CLP', pagadoEn: new Date() });

/** Pedido pagado y anulado por el dueño (sin boleta: se anula directo). */
async function pagadoYAnulado() {
  const { numero, total } = await crear();
  await pagar(numero, total);
  await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(200);
  return { numero, total };
}
const devolver = (numero: string, body: object, quien = dueno) => quien.post(`/v1/admin/pedidos/${numero}/devolucion`).send(body);

beforeAll(async () => {
  await cargarCatalogoInicial();
  await ProductoModel.updateOne({ slug: P }, { $set: { stock: 500 } });
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  a = app();
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});

describe('devolución pendiente', () => {
  it('un pedido pagado y anulado queda con devolución pendiente; uno anulado sin pagar, no', async () => {
    const { numero } = await pagadoYAnulado();
    const r = await dueno.get(`/v1/admin/pedidos/${numero}`).expect(200);
    expect(r.body.devolucionPendiente).toBe(true);
    expect(r.body).not.toHaveProperty('devolucion');

    const sinPagar = await crear();
    await dueno.patch(`/v1/admin/pedidos/${sinPagar.numero}`).send({ estado: 'cancelado' }).expect(200);
    const s = await dueno.get(`/v1/admin/pedidos/${sinPagar.numero}`).expect(200);
    expect(s.body).not.toHaveProperty('devolucionPendiente');
  });

  it('la lista se filtra por devolución pendiente y cuenta cuántas hay', async () => {
    const { numero } = await pagadoYAnulado();
    const r = await vendedor.get('/v1/admin/pedidos?devolucion=pendiente').expect(200);
    expect(r.body.pedidos.map((p: { numero: string }) => p.numero)).toContain(numero);
    expect(r.body.pedidos.every((p: { devolucionPendiente?: boolean }) => p.devolucionPendiente)).toBe(true);
    expect(r.body.devolucionesPendientes).toBe(await PedidoModel.countDocuments({ estado: 'cancelado', 'pago.estado': 'approved', devolucion: { $exists: false } }));
  });
});

describe('registrar la devolución', () => {
  it('el vendedor recibe 403 (pedidos.anular es solo del dueño)', async () => {
    const { numero, total } = await pagadoYAnulado();
    const r = await devolver(numero, { monto: total, fecha: '2026-12-20' }, vendedor).expect(403);
    expect(r.body.error).toMatch(/no tiene permiso/);
    expect((await PedidoModel.findOne({ numero }).lean())!.devolucion).toBeUndefined();
  });

  it('409 si el pedido está pagado pero no anulado, o anulado sin pagar', async () => {
    const activo = await crear();
    await pagar(activo.numero, activo.total);
    const r1 = await devolver(activo.numero, { monto: activo.total, fecha: '2026-12-20' }).expect(409);
    expect(r1.body.error).toMatch(/pagado y anulado/);

    const sinPagar = await crear();
    await dueno.patch(`/v1/admin/pedidos/${sinPagar.numero}`).send({ estado: 'cancelado' }).expect(200);
    await devolver(sinPagar.numero, { monto: 1000, fecha: '2026-12-20' }).expect(409);
  });

  it('409 si el monto supera el total pagado; 400 si la fecha o el monto no son válidos; 404 si no existe', async () => {
    const { numero, total } = await pagadoYAnulado();
    const r = await devolver(numero, { monto: total + 1, fecha: '2026-12-20' }).expect(409);
    expect(r.body.campos.monto).toMatch(/Máximo/);
    await devolver(numero, { monto: total, fecha: '2026-02-30' }).expect(400);
    await devolver(numero, { monto: 0, fecha: '2026-12-20' }).expect(400);
    await devolver(numero, { monto: 10.5, fecha: '2026-12-20' }).expect(400);
    await devolver('P-0000-0000', { monto: 1000, fecha: '2026-12-20' }).expect(404);
    expect((await PedidoModel.findOne({ numero }).lean())!.devolucion).toBeUndefined();
  });

  it('el dueño la registra: guarda monto, fecha, quién y cuándo, deja historial y auditoría, y quita la etiqueta', async () => {
    const { numero, total } = await pagadoYAnulado();
    const parcial = total - 1000;
    const r = await devolver(numero, { monto: parcial, fecha: '2026-12-19', nota: 'Devuelto por Mercado Pago, operación 123' }).expect(201);
    expect(r.body.devolucion).toMatchObject({ monto: parcial, fecha: '2026-12-19', nota: 'Devuelto por Mercado Pago, operación 123', registradoPor: ADMIN.email });
    expect(new Date(r.body.devolucion.registradoEn).getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(r.body).not.toHaveProperty('devolucionPendiente');
    expect(r.body.estado).toBe('cancelado');
    expect(r.body.historial.at(-1)).toMatchObject({ estado: 'cancelado', por: ADMIN.email });
    expect(r.body.historial.at(-1).nota).toMatch(/Devolución registrada/);

    const cambio = await CambioModel.findOne({ accion: 'pedido.devolucion', entidadId: numero }).lean();
    expect(cambio).toMatchObject({ quien: ADMIN.email, entidad: 'pedido', detalle: { monto: parcial, fecha: '2026-12-19' } });

    const lista = await dueno.get('/v1/admin/pedidos?devolucion=pendiente').expect(200);
    expect(lista.body.pedidos.map((p: { numero: string }) => p.numero)).not.toContain(numero);

    // Una segunda vez: 409, y no cambia lo registrado
    const otra = await devolver(numero, { monto: total, fecha: '2026-12-20' }).expect(409);
    expect(otra.body.error).toMatch(/ya tiene registrada/);
    expect((await PedidoModel.findOne({ numero }).lean())!.devolucion!.monto).toBe(parcial);
  });

  it('dos registros a la vez: uno queda guardado y el otro recibe 409, sin duplicar el historial', async () => {
    const { numero, total } = await pagadoYAnulado();
    const otroDueno = await conRol('dueno', a, { email: 'socio@motos360.cl', clave: 'clave-socio-12345' });
    const rs = await Promise.all([devolver(numero, { monto: total, fecha: '2026-12-20' }), devolver(numero, { monto: total - 500, fecha: '2026-12-20' }, otroDueno)]);
    expect(rs.map((x) => x.status).sort()).toEqual([201, 409]);
    const d = (await PedidoModel.findOne({ numero }).lean())!;
    expect(d.historial.filter((h) => /Devolución registrada/.test(h.nota ?? ''))).toHaveLength(1);
    const ganador = rs.find((x) => x.status === 201)!;
    expect(d.devolucion!.monto).toBe(ganador.body.devolucion.monto);
    expect(await CambioModel.countDocuments({ accion: 'pedido.devolucion', entidadId: numero })).toBe(1);
  });
});
