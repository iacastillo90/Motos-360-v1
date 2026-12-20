/**
 * Tarea 3.2: vencimiento automático de las reservas de stock y freno al acaparamiento (hallazgo A2).
 *
 * El reloj se adelanta con vi.setSystemTime (solo se falsea Date: MongoDB y supertest siguen con
 * sus temporizadores reales).
 */
import supertest from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_HORAS_RESERVA,
  RESERVA_POR_ESTADO,
  horasDeReserva,
  sitioSchema,
  topeUnidadesPorLinea,
  type NuevoPedido,
  type Sitio,
} from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import type { Cartero, Correo } from '../src/lib/correo';
import { crearLogger, type Logger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aplicarPago, liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { programarVencimientos } from '../src/modules/pedidos/vencimientos';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { MOTIVO_SIN_COTIZAR } from '../src/modules/correos/avisos-pedidos';
import { ORIGEN, conRol } from './ayuda';

const HORA = 3600_000;
const correos: Correo[] = [];
const cartero: Cartero = { activo: true, enviar: async (c) => void correos.push(c) };

function appCon(extra: Record<string, string> = {}, factorLimites = 100) {
  const env = leerEnv({
    NODE_ENV: 'test',
    PAGO_SIMULADO: 'true',
    MONGODB_URI: 'mongodb://x',
    JWT_SECRET: 'p'.repeat(40),
    CORS_ORIGINS: ORIGEN,
    TIENDA_URL: ORIGEN,
    API_PUBLIC_URL: 'http://localhost:4000',
    // Para distinguir clientes por IP con X-Forwarded-For
    TRUST_PROXY: '1',
    ...extra,
  });
  return crearApp({ env, log: crearLogger('silent', false), factorLimites, cartero });
}
let app: ReturnType<typeof appCon>;

let n = 0;
/** Cada pedido sale de una IP y un correo nuevos, salvo que se pidan. */
function comprar(items: NuevoPedido['items'], o: { ip?: string; email?: string; a?: ReturnType<typeof appCon>; bot?: boolean; despacho?: NuevoPedido['despacho'] } = {}) {
  n++;
  const body: NuevoPedido = {
    items,
    cliente: { nombre: 'María González', email: o.email ?? `cliente${n}@correo.cl`, telefono: '+56 9 1234 5678' },
    despacho: o.despacho ?? { tipo: 'retiro' },
    aceptaTerminos: true,
    ...(o.bot ? { sitioWeb: 'http://spam.example' } : {}),
  };
  return supertest(o.a ?? app)
    .post('/v1/pedidos')
    .set('Origin', ORIGEN)
    .set('X-Motos360', '1')
    .set('X-Forwarded-For', o.ip ?? `10.1.${Math.floor(n / 250)}.${n % 250}`)
    .send(body);
}
const stock = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!.stock;
const fijarStock = (slug: string, s: number) => ProductoModel.updateOne({ slug }, { $set: { stock: s } });
const pedidoDe = async (numero: string) => (await PedidoModel.findOne({ numero }).lean())!;
/** Adelanta el reloj (solo Date). */
const adelantar = (ms: number) => vi.setSystemTime(Date.now() + ms);
const pagoAprobado = (numero: string, total: number) =>
  aplicarPago({ idPago: `pago-${numero}`, estado: 'approved', numero, monto: total, moneda: 'CLP', pagadoEn: new Date() });

beforeAll(async () => {
  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true, 'contenido.tienda.horasParaPagar': 2 } });
  app = appCon();
});
beforeEach(async () => {
  // Que no queden pedidos vencidos de una prueba anterior para el barrido de la siguiente
  vi.useRealTimers();
  await PedidoModel.updateMany({ estado: { $in: ['por-cotizar', 'pendiente-pago'] } }, { $set: { estado: 'cancelado', stockDevuelto: true }, $unset: { venceEn: 1 } });
  correos.length = 0;
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('vencimiento de las reservas de stock', () => {
  it('un pedido que no se paga a tiempo se anula, devuelve el stock con su movimiento y avisa al cliente', async () => {
    const P = 'repuestos-frenos-03';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 2 }]).expect(201);
    expect(await stock(P)).toBe(8);
    const creado = await pedidoDe(body.numero);
    // El plazo sale de horasParaPagar (2 horas)
    expect(creado.venceEn!.getTime() - creado.creadoEn.getTime()).toBeGreaterThanOrEqual(2 * HORA - 1000);
    expect(creado.venceEn!.getTime() - creado.creadoEn.getTime()).toBeLessThanOrEqual(2 * HORA + 1000);

    adelantar(2 * HORA + 60_000);
    expect(await liberarVencidos()).toBe(1);
    expect(await stock(P)).toBe(10);
    const d = await pedidoDe(body.numero);
    expect(d.estado).toBe('cancelado');
    expect(d.stockDevuelto).toBe(true);
    expect(d.venceEn).toBeUndefined();
    expect(d.historial.at(-1)).toMatchObject({ estado: 'cancelado', por: 'sistema', nota: 'Venció sin pago' });
    const mov = await MovimientoModel.find({ pedido: body.numero }).sort({ en: 1 }).lean();
    expect(mov.map((m) => [m.tipo, m.cantidad, m.quien])).toEqual([
      ['venta', -2, 'cliente'],
      ['devolucion', 2, 'sistema'],
    ]);
    expect(mov[1]).toMatchObject({ stockAntes: 8, stockDespues: 10, motivo: 'Venció sin pago' });

    // Se avisa con el correo de cambio de estado (anulado)
    await new Promise((r) => setTimeout(r, 100));
    expect(correos.some((c) => c.para.includes(d.cliente.email) && /anul/i.test(c.texto) && /plazo/.test(c.texto))).toBe(true);

    // Otra pasada no devuelve el stock dos veces
    expect(await liberarVencidos()).toBe(0);
    expect(await stock(P)).toBe(10);
  });

  it('no vence antes de tiempo', async () => {
    const P = 'repuestos-frenos-04';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 1 }]).expect(201);
    adelantar(2 * HORA - 60_000);
    expect(await liberarVencidos()).toBe(0);
    const r = await supertest(app).get(`/v1/pedidos/${body.numero}?t=${body.token}`).expect(200);
    expect(r.body.estado).toBe('pendiente-pago');
    expect(r.body.venceEn).toBeDefined();
    expect(await stock(P)).toBe(9);
  });

  it('un pago que llega justo antes del vencimiento gana: el barrido ya no lo anula', async () => {
    const P = 'repuestos-frenos-05';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 1 }]).expect(201);
    const venceEn = (await pedidoDe(body.numero)).venceEn!;
    vi.setSystemTime(venceEn.getTime() - 1000);
    expect((await pagoAprobado(body.numero, body.total))?.recienPagado).toBe(true);
    adelantar(HORA);
    expect(await liberarVencidos()).toBe(0);
    const d = await pedidoDe(body.numero);
    expect(d.estado).toBe('pagado');
    expect(d.venceEn).toBeUndefined();
    expect(await stock(P)).toBe(9);
  });

  it('pago y barrido a la vez después de vencer: el pedido queda pagado y el stock se descuenta una sola vez', async () => {
    const P = 'repuestos-frenos-08';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 2 }]).expect(201);
    adelantar(3 * HORA);
    await Promise.all([liberarVencidos(), pagoAprobado(body.numero, body.total)]);
    const d = await pedidoDe(body.numero);
    expect(d.estado).toBe('pagado');
    expect(d.stockDevuelto).toBe(false);
    expect(await stock(P)).toBe(8);
  });

  it('consultar un pedido vencido lo anula antes de responder', async () => {
    const P = 'repuestos-frenos-09';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 3 }]).expect(201);
    expect(await stock(P)).toBe(7);
    adelantar(2 * HORA + 1000);
    const r = await supertest(app).get(`/v1/pedidos/${body.numero}?t=${body.token}`).expect(200);
    expect(r.body.estado).toBe('cancelado');
    expect(r.body.venceEn).toBeUndefined();
    expect(r.body.urlPago).toBeUndefined();
    expect(await stock(P)).toBe(10);
  });

  it('el barrido no se solapa: dos llamadas a la vez comparten la misma pasada', async () => {
    const P = 'repuestos-frenos-10';
    await fijarStock(P, 10);
    await comprar([{ productoId: P, cantidad: 1 }]).expect(201);
    await comprar([{ productoId: P, cantidad: 1 }]).expect(201);
    adelantar(3 * HORA);
    const a = liberarVencidos();
    const b = liberarVencidos();
    expect(b).toBe(a);
    expect(await a).toBe(2);
    expect(await stock(P)).toBe(10);
    // Terminada la pasada, la siguiente es nueva
    const c = liberarVencidos();
    expect(c).not.toBe(a);
    expect(await c).toBe(0);
  });

  it('la tarea programada se salta la vuelta si la anterior no terminó y se puede detener', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    let llamadas = 0;
    let terminar = () => {};
    const barrer = () => {
      llamadas++;
      return new Promise<number>((r) => (terminar = () => r(0)));
    };
    const log = { info: vi.fn(), error: vi.fn() } as unknown as Logger;
    const detener = programarVencimientos(log, 5, barrer);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(llamadas).toBe(1);
    // Pasan 3 vueltas de 5 minutos con el barrido colgado: no se lanza otro
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expect(llamadas).toBe(1);
    terminar();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(llamadas).toBe(2);
    terminar();
    detener();
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(llamadas).toBe(2);
  });

  it('agregar un estado a la tabla de reservas basta para que venza con su plazo', async () => {
    const P = 'repuestos-frenos-11';
    await fijarStock(P, 10);
    const dueno = await conRol('dueno', app);
    // Como hará la 3.4 con 'por-cotizar': una línea en la tabla (aquí, con un estado que ya existe)
    RESERVA_POR_ESTADO.preparando = { plazo: 'horasParaPagar', motivo: 'Venció en preparación (prueba)' };
    try {
      const { body } = await comprar([{ productoId: P, cantidad: 2 }]).expect(201);
      await pagoAprobado(body.numero, body.total);
      expect((await pedidoDe(body.numero)).venceEn).toBeUndefined();
      // Al entrar al estado de la tabla, el pedido recibe su vencimiento con el plazo de ese estado
      const r = await dueno.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'preparando' }).expect(200);
      expect(r.body.venceEn).toBeDefined();
      expect(new Date(r.body.venceEn).getTime() - Date.now()).toBeGreaterThan(2 * HORA - 60_000);

      adelantar(HORA);
      expect(await liberarVencidos()).toBe(0);
      adelantar(HORA + 60_000);
      expect(await liberarVencidos()).toBe(1);
      const d = await pedidoDe(body.numero);
      expect(d.estado).toBe('cancelado');
      expect(d.historial.at(-1)).toMatchObject({ nota: 'Venció en preparación (prueba)' });
      expect(await stock(P)).toBe(10);
    } finally {
      delete RESERVA_POR_ESTADO.preparando;
    }
    // Sin la línea, ese estado ya no vence
    expect(horasDeReserva('preparando', { horasParaPagar: 2 })).toBeNull();
  });
});

describe('contra el acaparamiento de stock (A2)', () => {
  it('máximo 2 pedidos sin pagar por IP', async () => {
    const P = 'repuestos-frenos-12';
    await fijarStock(P, 100);
    const ip = '10.9.9.1';
    await comprar([{ productoId: P, cantidad: 1 }], { ip }).expect(201);
    await comprar([{ productoId: P, cantidad: 1 }], { ip }).expect(201);
    const r = await comprar([{ productoId: P, cantidad: 1 }], { ip }).expect(429);
    expect(r.body.error).toMatch(/conexión/);
    expect(await stock(P)).toBe(98);
    // Desde otra conexión sí se puede
    await comprar([{ productoId: P, cantidad: 1 }], { ip: '10.9.9.2' }).expect(201);
    // Cuando los pedidos vencen dejan de contar (aunque el barrido no haya pasado)
    adelantar(2 * HORA + 1000);
    await comprar([{ productoId: P, cantidad: 1 }], { ip }).expect(201);
  });

  it('máximo 2 pedidos sin pagar por correo, aunque cambie la IP; los pagados no cuentan', async () => {
    const P = 'repuestos-frenos-13';
    await fijarStock(P, 100);
    const email = 'acaparador@correo.cl';
    const uno = (await comprar([{ productoId: P, cantidad: 1 }], { email }).expect(201)).body;
    await comprar([{ productoId: P, cantidad: 1 }], { email }).expect(201);
    const r = await comprar([{ productoId: P, cantidad: 1 }], { email }).expect(429);
    expect(r.body.error).toMatch(/correo/);
    expect(r.body.campos['cliente.email']).toBeDefined();
    await pagoAprobado(uno.numero, uno.total);
    await comprar([{ productoId: P, cantidad: 1 }], { email }).expect(201);
  });

  it('tope por línea según el stock a la venta', async () => {
    expect([0, 1, 2, 3, 4, 5, 10, 11, 40, 100].map((d) => topeUnidadesPorLinea(d))).toEqual([0, 1, 2, 3, 3, 3, 5, 6, 20, 20]);
    const P = 'repuestos-focos-delanteros-01';
    await fijarStock(P, 10);
    const r = await comprar([{ productoId: P, cantidad: 6 }]).expect(409);
    expect(r.body.error).toMatch(/hasta 5 unidades/);
    expect(r.body.campos[`items.${P}`]).toBe('Máximo 5 por pedido');
    expect(await stock(P)).toBe(10);
    await comprar([{ productoId: P, cantidad: 5 }]).expect(201);
    // Si no alcanza el stock, se avisa cuántos quedan (como antes)
    const falta = await comprar([{ productoId: P, cantidad: 6 }]).expect(409);
    expect(falta.body.error).toMatch(/quedan 5/);
    // Con pocas unidades se puede llevar todo
    await comprar([{ productoId: P, cantidad: 3 }]).expect(201);
    await comprar([{ productoId: P, cantidad: 2 }]).expect(201);
    expect(await stock(P)).toBe(0);
  });

  it('crear pedidos tiene su propio límite por IP', async () => {
    const a = appCon({ PEDIDOS_PENDIENTES_MAX: '1000' }, 1);
    const ip = '10.8.8.8';
    // El campo trampa responde sin crear nada, pero cuenta para el límite
    for (let i = 0; i < 6; i++) await comprar([{ productoId: 'repuestos-frenos-12', cantidad: 1 }], { a, ip, bot: true }).expect(201);
    const r = await comprar([{ productoId: 'repuestos-frenos-12', cantidad: 1 }], { a, ip }).expect(429);
    expect(r.body.error).toMatch(/varios pedidos seguidos/);
    // Otra IP no se ve afectada
    await comprar([{ productoId: 'repuestos-frenos-12', cantidad: 1 }], { a, ip: '10.8.8.9', bot: true }).expect(201);
  });

  it(`horasParaPagar no puede pasar de ${MAX_HORAS_RESERVA}`, async () => {
    const dueno = await conRol('dueno', app);
    const actual = (await dueno.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    const malo = await dueno.put('/v1/admin/sitio').send({ ...actual, tienda: { ...actual.tienda, horasParaPagar: 25 } }).expect(400);
    expect(JSON.stringify(malo.body)).toMatch(/24/);
    expect(sitioSchema.safeParse({ ...actual, tienda: { ...actual.tienda, horasParaPagar: 24 } }).success).toBe(true);
    // Un contenido guardado antes del tope no alarga la reserva más de 24 horas
    expect(horasDeReserva('pendiente-pago', { horasParaPagar: 72 })).toBe(24);
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.horasParaPagar': 72 } });
    try {
      const { body } = await comprar([{ productoId: 'repuestos-frenos-12', cantidad: 1 }]).expect(201);
      const d = await pedidoDe(body.numero);
      expect(d.venceEn!.getTime() - d.creadoEn.getTime()).toBeLessThanOrEqual(24 * HORA + 1000);
    } finally {
      await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.horasParaPagar': 2 } });
    }
  });
});

describe('despacho por cotizar (3.4): reserva con su propio plazo', () => {
  const DESPACHO = { tipo: 'despacho' as const, direccion: 'Av. Siempre Viva 742', comuna: 'Temuco', region: 'La Araucanía' as const };

  it('vence sin cotizar con horasParaCotizar, devuelve el stock y avisa sin hablar de falta de pago', async () => {
    const P = 'repuestos-frenos-06';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 2 }], { despacho: DESPACHO }).expect(201);
    expect(body.estado).toBe('por-cotizar');
    expect(await stock(P)).toBe(8);
    const d0 = await pedidoDe(body.numero);
    expect(d0.venceEn!.getTime() - d0.creadoEn.getTime()).toBeGreaterThanOrEqual(24 * HORA - 1000);
    expect(d0.venceEn!.getTime() - d0.creadoEn.getTime()).toBeLessThanOrEqual(24 * HORA + 1000);

    // Pasado el plazo para pagar (2 h) sigue guardado: su plazo es el de cotizar
    adelantar(23 * HORA);
    expect(await liberarVencidos()).toBe(0);
    expect(await stock(P)).toBe(8);

    correos.length = 0;
    adelantar(HORA + 60_000);
    expect(await liberarVencidos()).toBe(1);
    expect(await stock(P)).toBe(10);
    const d = await pedidoDe(body.numero);
    expect(d).toMatchObject({ estado: 'cancelado', stockDevuelto: true });
    expect(d.venceEn).toBeUndefined();
    expect(d.historial.at(-1)).toMatchObject({ estado: 'cancelado', por: 'sistema', nota: 'Venció sin cotizar' });
    const mov = await MovimientoModel.find({ pedido: body.numero }).sort({ en: 1 }).lean();
    expect(mov.map((m) => [m.tipo, m.cantidad])).toEqual([
      ['venta', -2],
      ['devolucion', 2],
    ]);
    await new Promise((r) => setTimeout(r, 100));
    const aviso = correos.find((c) => c.para.includes(d.cliente.email));
    expect(aviso?.texto).toContain(MOTIVO_SIN_COTIZAR);
    expect(aviso?.texto).not.toMatch(/no recibimos el pago/);

    // Ya no se puede cotizar
    const dueno = await conRol('dueno', app);
    const r = await dueno.post(`/v1/admin/pedidos/${body.numero}/cotizacion`).send({ costo: 4990, forma: 'Starken' }).expect(409);
    expect(r.body.error).toMatch(/venció sin cotizar/);
  });

  it('el plazo para cotizar se configura en el panel (hasta 72 h)', async () => {
    const dueno = await conRol('dueno', app);
    const actual = (await dueno.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    expect(actual.tienda).toMatchObject({ horasParaCotizar: 24, envioPorPagarEnDestino: false });
    await dueno.put('/v1/admin/sitio').send({ ...actual, tienda: { ...actual.tienda, horasParaCotizar: 73 } }).expect(400);
    await dueno.put('/v1/admin/sitio').send({ ...actual, tienda: { ...actual.tienda, horasParaCotizar: 48 } }).expect(200);
    try {
      const { body } = await comprar([{ productoId: 'repuestos-frenos-07', cantidad: 1 }], { despacho: DESPACHO }).expect(201);
      const d = await pedidoDe(body.numero);
      expect(Math.round((d.venceEn!.getTime() - d.creadoEn.getTime()) / HORA)).toBe(48);
    } finally {
      await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.horasParaCotizar': 24 } });
    }
  });

  it('cotizado y sin pago: vence con horasParaPagar desde la cotización y devuelve el stock', async () => {
    const P = 'repuestos-frenos-01';
    await fijarStock(P, 10);
    const { body } = await comprar([{ productoId: P, cantidad: 1 }], { despacho: DESPACHO }).expect(201);
    adelantar(20 * HORA);
    const dueno = await conRol('dueno', app);
    const cot = await dueno.post(`/v1/admin/pedidos/${body.numero}/cotizacion`).send({ costo: 6990, forma: 'Starken a domicilio' }).expect(200);
    expect(cot.body.estado).toBe('pendiente-pago');
    // Ahora tiene 2 h para pagar (aunque al plazo de cotizar le quedaban 4)
    adelantar(2 * HORA - 60_000);
    expect(await liberarVencidos()).toBe(0);
    adelantar(2 * 60_000);
    expect(await liberarVencidos()).toBe(1);
    expect(await stock(P)).toBe(10);
    expect((await pedidoDe(body.numero)).historial.at(-1)).toMatchObject({ estado: 'cancelado', nota: 'Venció sin pago' });
  });

  it('un despacho por cotizar cuenta para el tope de pedidos sin pagar', async () => {
    const email = 'acaparador-cotiza@correo.cl';
    await fijarStock('repuestos-frenos-02', 50);
    await comprar([{ productoId: 'repuestos-frenos-02', cantidad: 1 }], { email, despacho: DESPACHO }).expect(201);
    await comprar([{ productoId: 'repuestos-frenos-02', cantidad: 1 }], { email, despacho: DESPACHO }).expect(201);
    await comprar([{ productoId: 'repuestos-frenos-02', cantidad: 1 }], { email }).expect(429);
  });
});
