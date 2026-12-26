/**
 * Stock de los pedidos con compras simultáneas y con la API cortada a la mitad (modules/pedidos/stock-pedidos.ts).
 *
 * Una caída se simula dejando sin respuesta la escritura donde se cortó: lo que venía después nunca corre,
 * igual que si el proceso muriera ahí. El ensayo con la API muerta de verdad es scripts/ensayo-stock.mjs.
 */
import mongoose from 'mongoose';
import supertest from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import type { Cartero } from '../src/lib/correo';
import { enFila } from '../src/lib/en-fila';
import { crearLogger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { ajustarDesdeFicha } from '../src/modules/inventario/inventario.service';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aplicarPago, cambiarPedido, liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { repararStock } from '../src/modules/pedidos/stock-pedidos';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN } from './ayuda';

const [A, B, C] = ['repuestos-frenos-03', 'repuestos-frenos-04', 'repuestos-frenos-05'];
const cartero: Cartero = { activo: true, enviar: async () => {} };
let app: ReturnType<typeof crearApp>;
let n = 0;

function comprar(slugs: string[], o: { ip?: string; email?: string; cantidad?: number } = {}) {
  n++;
  const body: NuevoPedido = {
    items: slugs.map((productoId) => ({ productoId, cantidad: o.cantidad ?? 1 })),
    cliente: { nombre: 'María González', email: o.email ?? `simultaneo${n}@example.com`, telefono: '+56 9 1234 5678' },
    despacho: { tipo: 'retiro' },
    aceptaTerminos: true,
  };
  return supertest(app).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').set('X-Forwarded-For', o.ip ?? `10.2.${Math.floor(n / 250)}.${n % 250}`).send(body);
}
const stock = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!.stock;
const marcas = async (slug: string) => (await ProductoModel.findOne({ slug }).select('+operacionesStock').lean())!.operacionesStock ?? [];
const pedidoDe = async (numero: string) => (await PedidoModel.findOne({ numero }).lean())!;
const pagar = (numero: string, total: number) => aplicarPago({ idPago: `pago-${numero}`, estado: 'approved', numero, monto: total, moneda: 'CLP', pagadoEn: new Date() });
const vencer = (numero: string) => PedidoModel.updateOne({ numero }, { $set: { venceEn: new Date(Date.now() - 1000) } });
/** La revisión que corre cuando lo que quedó a medias ya lleva más de 5 minutos. */
const masTarde = () => repararStock(new Date(Date.now() + 6 * 60_000));
const NADA = { liberadas: 0, devoluciones: 0, reservas: 0 };

type Coleccion = 'productos' | 'pedidos' | 'movimientos_inventario' | 'contadores';
/** Corta la API en la escritura número `cual` de una colección: esa escritura no llega a la base y nadie recibe respuesta. */
function cortarEn(coleccion: Coleccion, metodo: 'insertOne' | 'findOneAndUpdate' | 'updateOne', cual = 1) {
  let llego = () => {};
  const cortada = new Promise<void>((r) => (llego = r));
  let i = 0;
  const col = mongoose.connection.collection(coleccion);
  const original = (col[metodo] as (...a: unknown[]) => unknown).bind(col);
  vi.spyOn(col, metodo as 'insertOne').mockImplementation(((...args: unknown[]) => {
    if (++i < cual) return original(...args);
    llego();
    return new Promise(() => {});
  }) as never);
  return cortada;
}

beforeAll(async () => {
  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  const env = leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000', TRUST_PROXY: '1' });
  app = crearApp({ env, log: crearLogger('silent', false), factorLimites: 100, cartero });
});
beforeEach(async () => {
  await PedidoModel.deleteMany({});
  await MovimientoModel.deleteMany({});
  await ProductoModel.updateMany({ slug: { $in: [A, B, C] } }, { $set: { stock: 10 }, $unset: { operacionesStock: 1 } });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('compras simultáneas', () => {
  it('la última unidad se vende una sola vez', async () => {
    await ProductoModel.updateOne({ slug: A }, { $set: { stock: 1 } });
    const rs = await Promise.all(Array.from({ length: 20 }, () => comprar([A])));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(rs.filter((r) => r.status === 409)).toHaveLength(19);
    expect(await stock(A)).toBe(0);
    expect(await PedidoModel.countDocuments()).toBe(1);
  });

  it('dos carros con los mismos productos en distinto orden no se bloquean entre sí', async () => {
    const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => comprar(i % 2 ? [A, B, C] : [C, B, A])));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(10);
    expect([await stock(A), await stock(B), await stock(C)]).toEqual([0, 0, 0]);
  });

  it('si falta stock de un producto, vuelve el de los demás y se avisa cuál', async () => {
    await ProductoModel.updateOne({ slug: C }, { $set: { stock: 1 } });
    const r = await comprar([A, B, C], { cantidad: 2 }).expect(409);
    expect(r.body.campos[`items.${C}`]).toBe('Quedan 1');
    expect([await stock(A), await stock(B), await stock(C)]).toEqual([10, 10, 1]);
    expect(await marcas(A)).toEqual([]);
  });

  it('el tope de pedidos sin pagar se respeta aunque lleguen todos juntos', async () => {
    const porIp = await Promise.all(Array.from({ length: 6 }, () => comprar([A], { ip: '10.7.7.7' })));
    expect(porIp.map((r) => r.status).sort()).toEqual([201, 201, 429, 429, 429, 429]);
    const porCorreo = await Promise.all(Array.from({ length: 6 }, () => comprar([A], { email: 'junto@example.com' })));
    expect(porCorreo.map((r) => r.status).sort()).toEqual([201, 201, 429, 429, 429, 429]);
    expect(await stock(A)).toBe(6);
  });

  it('enFila: ordena las que comparten una clave, deja correr las demás y sigue después de un error', async () => {
    const pasos: string[] = [];
    let soltar = () => {};
    const uno = enFila(['a', 'b'], async () => {
      await new Promise<void>((r) => (soltar = r));
      pasos.push('uno');
      throw new Error('falló');
    });
    const dos = enFila(['b', 'c'], async () => void pasos.push('dos'));
    const tres = enFila(['c'], async () => void pasos.push('tres'));
    await enFila(['z'], async () => void pasos.push('aparte'));
    soltar();
    await expect(uno).rejects.toThrow('falló');
    await Promise.all([dos, tres]);
    expect(pasos).toEqual(['aparte', 'uno', 'dos', 'tres']);
  });
});

describe('la API se corta al crear un pedido', () => {
  const casos: [string, () => Promise<void>][] = [
    ['después de reservar el primer producto', () => cortarEn('productos', 'findOneAndUpdate', 2)],
    ['antes de anotar el movimiento', () => cortarEn('movimientos_inventario', 'insertOne')],
    ['antes de pedir el número', () => cortarEn('contadores', 'findOneAndUpdate')],
    ['antes de guardar el pedido', () => cortarEn('pedidos', 'insertOne')],
  ];
  it.each(casos)('%s: las unidades vuelven a la venta una sola vez', async (_donde, cortar) => {
    const cortada = cortar();
    comprar([A, B], { cantidad: 2 }).then(
      () => {},
      () => {},
    );
    await cortada;
    vi.restoreAllMocks();
    expect(await stock(A)).toBe(8);
    expect(await PedidoModel.countDocuments()).toBe(0);

    // Recién cortada puede ser un pedido en curso: no se toca
    expect(await repararStock()).toEqual(NADA);
    expect(await stock(A)).toBe(8);
    // Dos revisiones a la vez no la devuelven dos veces
    const [uno, dos] = await Promise.all([masTarde(), masTarde()]);
    expect(uno.liberadas + dos.liberadas).toBeGreaterThan(0);
    expect([await stock(A), await stock(B)]).toEqual([10, 10]);
    expect(await masTarde()).toEqual(NADA);
    expect(await marcas(A)).toEqual([]);
  });

  it('un pedido guardado conserva su stock después de la revisión, y las marcas se borran', async () => {
    const { body } = await comprar([A, B]).expect(201);
    expect(await marcas(A)).toHaveLength(1);
    const editado = (await ProductoModel.findOne({ slug: A }).lean())!.updatedAt;
    expect(await masTarde()).toEqual(NADA);
    expect([await stock(A), await stock(B)]).toEqual([9, 9]);
    expect(await marcas(A)).toEqual([]);
    expect((await ProductoModel.findOne({ slug: A }).lean())!.updatedAt).toEqual(editado);
    // Y al vencer lo devuelve una vez
    await vencer(body.numero);
    expect(await liberarVencidos()).toBe(1);
    await masTarde();
    expect([await stock(A), await stock(B)]).toEqual([10, 10]);
  });

  it('se corta la conexión al guardar: el stock no se devuelve hasta saber si el pedido quedó', async () => {
    const corte = () => new mongoose.mongo.MongoNetworkError('conexión cortada');
    const col = mongoose.connection.collection('pedidos');
    const original = col.insertOne.bind(col);
    // El pedido alcanzó a guardarse, pero la respuesta se perdió
    vi.spyOn(col, 'insertOne').mockImplementationOnce((async (...a: Parameters<typeof original>) => {
      await original(...a);
      throw corte();
    }) as never);
    await comprar([A]).expect(500);
    expect(await masTarde()).toEqual(NADA);
    expect(await stock(A)).toBe(9);
    expect(await PedidoModel.countDocuments({ stockDevuelto: false })).toBe(1);

    // No alcanzó a guardarse
    vi.spyOn(col, 'insertOne').mockImplementationOnce((async () => {
      throw corte();
    }) as never);
    await comprar([A]).expect(500);
    expect(await stock(A)).toBe(8);
    expect((await masTarde()).liberadas).toBe(1);
    expect(await stock(A)).toBe(9);
  });

  it('si el dueño cuenta el stock mientras hay una reserva a medias, queda el número que escribió', async () => {
    const cortada = cortarEn('pedidos', 'insertOne');
    comprar([A]).then(
      () => {},
      () => {},
    );
    await cortada;
    vi.restoreAllMocks();
    await ajustarDesdeFicha(A, 5, 'dueno@example.com');
    await masTarde();
    expect(await stock(A)).toBe(5);
  });
});

describe('la API se corta al anular, vencer o pagar', () => {
  it('a la mitad de devolver un pedido vencido: se termina una sola vez', async () => {
    const { body } = await comprar([A, B], { cantidad: 2 }).expect(201);
    await vencer(body.numero);
    // La primera devolución pasa y la segunda no
    const cortada = cortarEn('productos', 'findOneAndUpdate', 2);
    supertest(app).get(`/v1/pedidos/${body.numero}?t=${body.token}`).then(
      () => {},
      () => {},
    );
    await cortada;
    vi.restoreAllMocks();
    expect([await stock(A), await stock(B)].sort()).toEqual([10, 8]);
    expect((await pedidoDe(body.numero)).estado).toBe('cancelado');

    const [uno, dos] = await Promise.all([masTarde(), masTarde()]);
    expect(uno.devoluciones + dos.devoluciones).toBe(1);
    expect([await stock(A), await stock(B)]).toEqual([10, 10]);
    expect((await pedidoDe(body.numero)).stockPorDevolver).toBeUndefined();
  });

  it('al anular en el panel: el pedido queda anulado y el stock vuelve', async () => {
    const { body } = await comprar([A]).expect(201);
    const cortada = cortarEn('productos', 'findOneAndUpdate');
    void cambiarPedido(body.numero, { estado: 'cancelado' }, 'dueno@example.com');
    await cortada;
    vi.restoreAllMocks();
    expect(await stock(A)).toBe(9);
    expect((await masTarde()).devoluciones).toBe(1);
    expect(await stock(A)).toBe(10);
  });

  it('un pago que llega mientras se anula en el panel vuelve a reservar: no queda pagado con el stock a la venta', async () => {
    const { body } = await comprar([A]).expect(201);
    const cortada = cortarEn('productos', 'findOneAndUpdate');
    void cambiarPedido(body.numero, { estado: 'cancelado' }, 'dueno@example.com');
    await cortada;
    vi.restoreAllMocks();
    expect((await pagar(body.numero, body.total))?.recienPagado).toBe(true);
    await masTarde();
    expect(await pedidoDe(body.numero)).toMatchObject({ estado: 'pagado', stockDevuelto: false });
    expect(await stock(A)).toBe(9);
  });

  it('un pago tardío cortado a la mitad termina con el stock descontado una sola vez', async () => {
    const { body } = await comprar([A, B]).expect(201);
    await vencer(body.numero);
    await liberarVencidos();
    expect([await stock(A), await stock(B)]).toEqual([10, 10]);
    const cortada = cortarEn('productos', 'findOneAndUpdate', 2);
    void pagar(body.numero, body.total);
    await cortada;
    vi.restoreAllMocks();
    expect(await pedidoDe(body.numero)).toMatchObject({ estado: 'pagado', stockDevuelto: true });

    expect((await masTarde()).reservas).toBe(1);
    expect([await stock(A), await stock(B)]).toEqual([9, 9]);
    const d = await pedidoDe(body.numero);
    expect(d.stockDevuelto).toBe(false);
    expect(d.stockPorReservar).toBeUndefined();
    expect(await masTarde()).toEqual(NADA);
    // Y si después se anula, vuelve
    await cambiarPedido(body.numero, { estado: 'cancelado' }, 'dueno@example.com');
    expect([await stock(A), await stock(B)]).toEqual([10, 10]);
  });

  it('un pago tardío sin stock queda con la nota para la tienda y no toca los demás productos', async () => {
    const { body } = await comprar([A, B]).expect(201);
    await vencer(body.numero);
    await liberarVencidos();
    await ProductoModel.updateOne({ slug: B }, { $set: { stock: 0 } });
    await pagar(body.numero, body.total);
    const d = await pedidoDe(body.numero);
    expect(d).toMatchObject({ estado: 'pagado', stockDevuelto: true });
    expect(d.nota).toMatch(/ya no queda stock/);
    expect(d.stockPorReservar).toBeUndefined();
    expect([await stock(A), await stock(B)]).toEqual([10, 0]);
    // Anularlo no devuelve stock que nunca se descontó
    await cambiarPedido(body.numero, { estado: 'cancelado' }, 'dueno@example.com');
    expect([await stock(A), await stock(B)]).toEqual([10, 0]);
  });
});
