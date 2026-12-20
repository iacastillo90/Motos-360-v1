/**
 * Dashboard del panel (tarea 4.1): GET /v1/admin/resumen. Las cifras tienen que cuadrar con los pedidos
 * de prueba, incluidos los bordes de día, semana (lunes) y mes en la hora de Chile y el cambio de horario.
 */
import { randomBytes } from 'node:crypto';
import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EstadoPedido, NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { inicioDeFecha, iniciosDePeriodo } from '../src/lib/zona-horaria';
import { crearLogger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aplicarPago } from '../src/modules/pedidos/pedidos.service';
import { resumenPanel } from '../src/modules/resumen/resumen.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { SolicitudModel } from '../src/modules/solicitudes/solicitud.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN, conRol } from './ayuda';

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

const base = (extra: Partial<NuevoPedido> = {}): NuevoPedido => ({
  items: [{ productoId: P, cantidad: 1 }],
  cliente: { nombre: 'Ana Rojas', email: 'ana@correo.cl', telefono: '+56 9 1111 2222' },
  despacho: { tipo: 'retiro' },
  aceptaTerminos: true,
  ...extra,
});
const crear = async (extra: Partial<NuevoPedido> = {}) =>
  (await supertest(a).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(base(extra)).expect(201)).body as { numero: string; total: number };
const pagado = async (cantidad = 1) => {
  const p = await crear({ items: [{ productoId: P, cantidad }] });
  await aplicarPago({ idPago: `pago-${p.numero}`, estado: 'approved', numero: p.numero, monto: p.total, moneda: 'CLP', pagadoEn: new Date() });
  return p;
};
const TODO = { verMontos: true, verCatalogo: true, verSolicitudes: true };

let n = 0;
/** Pedido guardado directo en la base, con la fecha de pago que pide la prueba. */
const insertar = (estado: EstadoPedido, total: number, pagadoEn?: Date) =>
  PedidoModel.create({
    numero: `P-9999-${String(++n).padStart(4, '0')}`,
    token: randomBytes(24).toString('base64url'),
    estado,
    lineas: [{ productoId: P, nombre: 'Batería', imagen: '', precioUnitario: total, cantidad: 1 }],
    subtotal: total,
    total,
    cliente: { nombre: 'Borde', email: 'borde@correo.cl', telefono: '+56 9 0000 0000' },
    despacho: { tipo: 'retiro' },
    pago: { metodo: 'mercadopago', estado: pagadoEn ? 'approved' : 'pendiente', ...(pagadoEn ? { pagadoEn } : {}) },
    historial: [],
    stockDevuelto: true,
  });
const chat = (etiqueta: 'consulta' | 'lista-para-comprar', estado: 'nueva' | 'cerrada' = 'nueva') =>
  SolicitudModel.create({
    numero: `H-${randomBytes(4).toString('hex')}`,
    tipo: 'chat',
    estado,
    titulo: 'Chat del asistente',
    chat: { etiqueta, tokenHash: randomBytes(16).toString('hex'), expiraEn: new Date(Date.now() + 86_400_000) },
  });
const formulario = (estado: 'nueva' | 'en-proceso' | 'cerrada') =>
  SolicitudModel.create({ numero: `C-${randomBytes(4).toString('hex')}`, tipo: 'contacto', estado, titulo: 'Contacto', nombre: 'Luis', email: 'luis@correo.cl' });

beforeAll(async () => {
  await cargarCatalogoInicial();
  await ProductoModel.updateOne({ slug: P }, { $set: { stock: 500 } });
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  a = app();
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});

describe('inicio del día, la semana y el mes en la hora de Chile', () => {
  it('verano (UTC-3) e invierno (UTC-4)', () => {
    expect(inicioDeFecha(2026, 12, 20).toISOString()).toBe('2026-12-20T03:00:00.000Z');
    expect(inicioDeFecha(2026, 7, 1).toISOString()).toBe('2026-07-01T04:00:00.000Z');
  });

  it('cambio de horario: el día en que el reloj se adelanta empieza a la 01:00; cuando se atrasa, a las 00:00 de la segunda pasada', () => {
    // 6-sep-2026: a las 24:00 del sábado el reloj pasa a la 01:00 del domingo
    expect(inicioDeFecha(2026, 9, 6).toISOString()).toBe('2026-09-06T04:00:00.000Z');
    // 5-abr-2026: a las 24:00 del sábado el reloj vuelve a las 23:00 del sábado
    expect(inicioDeFecha(2026, 4, 5).toISOString()).toBe('2026-04-05T04:00:00.000Z');
    expect(inicioDeFecha(2026, 4, 4).toISOString()).toBe('2026-04-04T03:00:00.000Z');
  });

  it('la semana empieza el lunes y el mes el día 1, aunque en UTC ya sea otro día', () => {
    // Domingo 20-dic 23:30 en Chile = lunes 21-dic 02:30 UTC
    const i = iniciosDePeriodo(new Date('2026-12-21T02:30:00Z'));
    expect(i.dia.toISOString()).toBe('2026-12-20T03:00:00.000Z');
    expect(i.semana.toISOString()).toBe('2026-12-14T03:00:00.000Z');
    expect(i.mes.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    // 31-dic 23:30 en Chile = 1-ene 02:30 UTC: sigue siendo diciembre
    expect(iniciosDePeriodo(new Date('2027-01-01T02:30:00Z')).mes.toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });
});

describe('GET /v1/admin/resumen', () => {
  it('las cifras cuadran con los pedidos de prueba', async () => {
    const antes = (await dueno.get('/v1/admin/resumen').expect(200)).body;

    const p1 = await pagado(1);
    const p2 = await pagado(2);
    await crear(); // esperando el pago
    await crear({ despacho: { tipo: 'despacho', direccion: 'Av. Siempre Viva 742', comuna: 'Temuco', region: 'La Araucanía' } }); // por cotizar
    const anulado = await pagado(1);
    await dueno.patch(`/v1/admin/pedidos/${anulado.numero}`).send({ estado: 'cancelado' }).expect(200);

    const r = (await dueno.get('/v1/admin/resumen').expect(200)).body;
    expect(r.zonaHoraria).toBe('America/Santiago');
    expect(r.verMontos).toBe(true);
    for (const periodo of ['dia', 'semana', 'mes'] as const) {
      // El anulado no cuenta como venta
      expect(r.ventas[periodo].pedidos - antes.ventas[periodo].pedidos).toBe(2);
      expect(r.ventas[periodo].monto - antes.ventas[periodo].monto).toBe(p1.total + p2.total);
    }
    expect(r.pedidosPorEstado.pagado - antes.pedidosPorEstado.pagado).toBe(2);
    expect(r.pedidosPorEstado['pendiente-pago'] - antes.pedidosPorEstado['pendiente-pago']).toBe(1);
    expect(r.pedidosPorEstado['por-cotizar'] - antes.pedidosPorEstado['por-cotizar']).toBe(1);
    expect(r.pedidosPorEstado.cancelado - antes.pedidosPorEstado.cancelado).toBe(1);
    expect(r.pedidosPorEstado.entregado).toBe(0);
    expect(r.documentosPendientes - antes.documentosPendientes).toBe(2);
    expect(r.devolucionesPendientes.total - antes.devolucionesPendientes.total).toBe(1);
    expect(r.devolucionesPendientes.monto - antes.devolucionesPendientes.monto).toBe(anulado.total);

    // Coincide con la lista de pedidos y la de documentos pendientes
    const lista = (await dueno.get('/v1/admin/pedidos').expect(200)).body;
    for (const [e, c] of Object.entries(lista.porEstado)) expect(r.pedidosPorEstado[e]).toBe(c);
    expect(r.documentosPendientes).toBe((await dueno.get('/v1/admin/pedidos/documentos-pendientes').expect(200)).body.total);
    expect(r.devolucionesPendientes.total).toBe(lista.devolucionesPendientes);

    // Al registrar la devolución deja de estar pendiente
    await dueno.post(`/v1/admin/pedidos/${anulado.numero}/devolucion`).send({ monto: anulado.total, fecha: '2026-12-20' }).expect(201);
    const despues = (await dueno.get('/v1/admin/resumen').expect(200)).body;
    expect(despues.devolucionesPendientes.total).toBe(r.devolucionesPendientes.total - 1);
  });

  it('stock bajo, solicitudes sin responder y chats listos para comprar', async () => {
    await ProductoModel.updateOne({ slug: 'motor-baterias-03' }, { $set: { stock: 1, stockMinimo: 3 } });
    await formulario('nueva');
    await formulario('cerrada');
    await chat('lista-para-comprar');
    await chat('lista-para-comprar', 'cerrada');
    await chat('consulta');
    const r = (await dueno.get('/v1/admin/resumen').expect(200)).body;
    expect(r.stockBajo.productos.map((p: { id: string }) => p.id)).toContain('motor-baterias-03');
    expect(r.stockBajo.total).toBe((await dueno.get('/v1/admin/inventario/stock-bajo').expect(200)).body.length);
    expect(r.stockBajo.productos.length).toBeLessThanOrEqual(5);
    expect(r.solicitudesSinResponder).toBe(1);
    expect(r.chatsListos).toBe(1);
  });

  it('el vendedor ve los conteos pero no los montos', async () => {
    const r = (await vendedor.get('/v1/admin/resumen').expect(200)).body;
    expect(r.verMontos).toBe(false);
    expect(r.ventas.dia).not.toHaveProperty('monto');
    expect(r.ventas.mes).not.toHaveProperty('monto');
    expect(r.devolucionesPendientes).not.toHaveProperty('monto');
    expect(typeof r.ventas.mes.pedidos).toBe('number');
    expect(typeof r.pedidosPorEstado.pagado).toBe('number');
    // Tiene catalogo.ver y solicitudes.gestionar
    expect(r).toHaveProperty('stockBajo');
    expect(r).toHaveProperty('chatsListos');
  });

  it('sin sesión, 401', async () => {
    await supertest(a).get('/v1/admin/resumen').set('Origin', ORIGEN).set('X-Motos360', '1').expect(401);
  });
});

describe('ventas en los bordes de día, semana y mes (hora de Chile)', () => {
  it('cuenta cada pago en el periodo local que corresponde', async () => {
    await PedidoModel.deleteMany({});
    // Ahora: domingo 20-dic-2026 23:30 en Chile (lunes 21-dic 02:30 UTC)
    const ahora = new Date('2026-12-21T02:30:00Z');
    await insertar('pagado', 1000, new Date('2026-12-20T03:00:00Z')); // 20-dic 00:00: hoy
    await insertar('entregado', 2000, new Date('2026-12-21T02:29:59Z')); // 20-dic 23:29: hoy
    await insertar('preparando', 4000, new Date('2026-12-20T02:59:59Z')); // sábado 19-dic 23:59: esta semana, no hoy
    await insertar('entregado', 8000, new Date('2026-12-14T03:00:00Z')); // lunes 14-dic 00:00: esta semana
    await insertar('entregado', 16000, new Date('2026-12-14T02:59:00Z')); // domingo 13-dic 23:59: este mes, no esta semana
    await insertar('entregado', 32000, new Date('2026-12-01T03:00:00Z')); // 1-dic 00:00: este mes
    await insertar('entregado', 64000, new Date('2026-12-01T02:59:00Z')); // 30-nov 23:59: fuera
    await insertar('cancelado', 128000, new Date('2026-12-20T15:00:00Z')); // anulado: no es venta (sí devolución pendiente)
    await insertar('pagado', 256000, new Date('2026-12-21T03:00:00Z')); // después de "ahora": fuera
    await insertar('pendiente-pago', 512000); // sin pagar

    const r = await resumenPanel(TODO, ahora);
    expect(r.ventas.dia).toMatchObject({ desde: '2026-12-20T03:00:00.000Z', pedidos: 2, monto: 3000 });
    expect(r.ventas.semana).toMatchObject({ desde: '2026-12-14T03:00:00.000Z', pedidos: 4, monto: 15000 });
    expect(r.ventas.mes).toMatchObject({ desde: '2026-12-01T03:00:00.000Z', pedidos: 6, monto: 63000 });
    expect(r.devolucionesPendientes).toEqual({ total: 1, monto: 128000 });

    const sinMontos = await resumenPanel({ ...TODO, verMontos: false }, ahora);
    expect(sinMontos.ventas.dia).toEqual({ desde: '2026-12-20T03:00:00.000Z', pedidos: 2 });
  });

  it('el día del cambio de horario empieza a la 01:00 (UTC-3)', async () => {
    await PedidoModel.deleteMany({});
    // Domingo 6-sep-2026 02:00 en Chile (05:00 UTC); el día empezó a las 04:00 UTC
    const ahora = new Date('2026-09-06T05:00:00Z');
    await insertar('pagado', 1000, new Date('2026-09-06T03:30:00Z')); // sábado 5-sep 23:30 (UTC-4)
    await insertar('pagado', 2000, new Date('2026-09-06T04:00:00Z')); // domingo 6-sep 01:00 (UTC-3)
    const r = await resumenPanel(TODO, ahora);
    expect(r.ventas.dia).toMatchObject({ pedidos: 1, monto: 2000 });
    // La semana empezó el lunes 31-ago (UTC-4) y el mes el 1-sep
    expect(r.ventas.semana).toMatchObject({ desde: '2026-08-31T04:00:00.000Z', pedidos: 2, monto: 3000 });
    expect(r.ventas.mes).toMatchObject({ desde: '2026-09-01T04:00:00.000Z', pedidos: 2 });
  });
});
