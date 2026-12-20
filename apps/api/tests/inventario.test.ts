/**
 * Tarea 4.2: inventario con movimientos.
 * - Entradas, mermas y ajustes con motivo, usuario y fecha; el stock nunca queda negativo (ni con varias mermas a la vez).
 * - Las ventas y devoluciones de los pedidos quedan en el historial con el número de pedido.
 * - Cambiar el stock en la ficha queda como ajuste. Alerta de stock mínimo.
 */
import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { MOTIVO_AJUSTE_FICHA, MOTIVO_STOCK_INICIAL, type FichaProducto, type MovimientoInventario, type NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { moverStock } from '../src/modules/inventario/inventario.service';
import type { Pasarela } from '../src/modules/pedidos/pasarela';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ADMIN, ORIGEN, app, conRol } from './ayuda';

type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let vendedor: Agente;

const stock = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!.stock;
const fijarStock = (slug: string, n: number, stockMinimo = 0) => ProductoModel.updateOne({ slug }, { $set: { stock: n, stockMinimo } });
const historial = async (slug: string) => (await dueno.get(`/v1/admin/inventario/${slug}/movimientos`).expect(200)).body.movimientos as MovimientoInventario[];
const mover = (slug: string, body: object, c = dueno) => c.post(`/v1/admin/inventario/${slug}/movimientos`).send(body);

function appCon(pasarela?: Pasarela) {
  const env = leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' });
  return crearApp({ env, log: crearLogger('silent', false), factorLimites: 100, pasarela });
}
const pedido = (items: NuevoPedido['items']): NuevoPedido => ({
  items,
  cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
  despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' },
  aceptaTerminos: true,
});
const comprar = (a: ReturnType<typeof appCon>, items: NuevoPedido['items']) =>
  supertest(a).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedido(items));

beforeAll(async () => {
  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  const a = app();
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});

describe('movimientos manuales', () => {
  it('entrada, merma y ajuste cambian el stock y quedan en el historial con motivo, usuario y fecha', async () => {
    const s = 'motor-baterias-01';
    await fijarStock(s, 10);
    const e = await mover(s, { tipo: 'entrada', cantidad: 5, motivo: 'Factura 123 del proveedor' }).expect(201);
    expect(e.body.movimiento).toMatchObject({ tipo: 'entrada', cantidad: 5, stockAntes: 10, stockDespues: 15, quien: ADMIN.email, motivo: 'Factura 123 del proveedor' });
    expect((e.body.item.ficha as FichaProducto).stock).toBe(15);
    await mover(s, { tipo: 'merma', cantidad: 3, motivo: 'Llegaron rotas' }).expect(201);
    await mover(s, { tipo: 'ajuste', cantidad: -2, motivo: 'Conteo de fin de mes' }).expect(201);
    await mover(s, { tipo: 'ajuste', cantidad: 4, motivo: 'Aparecieron en bodega' }).expect(201);
    expect(await stock(s)).toBe(14);

    const h = await historial(s);
    expect(h.map((m) => [m.tipo, m.cantidad, m.stockAntes, m.stockDespues])).toEqual([
      ['ajuste', 4, 10, 14],
      ['ajuste', -2, 12, 10],
      ['merma', -3, 15, 12],
      ['entrada', 5, 10, 15],
    ]);
    expect(h.every((m) => m.quien === ADMIN.email && !Number.isNaN(Date.parse(m.en)) && m.motivo)).toBe(true);
  });

  it('el motivo es obligatorio y la cantidad debe ser válida', async () => {
    const s = 'motor-baterias-01';
    const antes = await stock(s);
    expect((await mover(s, { tipo: 'entrada', cantidad: 2 }).expect(400)).body.campos).toHaveProperty('motivo');
    await mover(s, { tipo: 'merma', cantidad: 2, motivo: ' ' }).expect(400);
    await mover(s, { tipo: 'merma', cantidad: -2, motivo: 'Negativa' }).expect(400);
    await mover(s, { tipo: 'entrada', cantidad: 1.5, motivo: 'Decimal' }).expect(400);
    await mover(s, { tipo: 'ajuste', cantidad: 0, motivo: 'Cero' }).expect(400);
    // Venta y devolución no se registran a mano
    await mover(s, { tipo: 'venta', cantidad: 1, motivo: 'A mano' }).expect(400);
    await mover(s, { tipo: 'devolucion', cantidad: 1, motivo: 'A mano' }).expect(400);
    await mover('no-existe', { tipo: 'entrada', cantidad: 1, motivo: 'No existe' }).expect(404);
    expect(await stock(s)).toBe(antes);
  });

  it('una merma o un ajuste mayor al stock se rechaza con 409 y no toca nada', async () => {
    const s = 'motor-baterias-03';
    await fijarStock(s, 2);
    const antes = await MovimientoModel.countDocuments({ producto: s });
    const r = await mover(s, { tipo: 'merma', cantidad: 3, motivo: 'Se cayeron' }).expect(409);
    expect(r.body.error).toMatch(/mayor que el stock .* \(quedan 2\)\. El stock no puede quedar negativo/);
    await mover(s, { tipo: 'ajuste', cantidad: -3, motivo: 'Conteo' }).expect(409);
    expect(await stock(s)).toBe(2);
    expect(await MovimientoModel.countDocuments({ producto: s })).toBe(antes);
    // Justo hasta 0 sí se puede
    await mover(s, { tipo: 'merma', cantidad: 2, motivo: 'Vencidas' }).expect(201);
    expect(await stock(s)).toBe(0);
  });

  it('varias mermas a la vez nunca dejan el stock negativo', async () => {
    const s = 'motor-baterias-04';
    await fijarStock(s, 5);
    const respuestas = await Promise.all(Array.from({ length: 8 }, (_, i) => mover(s, { tipo: 'merma', cantidad: 2, motivo: `Merma simultánea ${i}` })));
    const ok = respuestas.filter((r) => r.status === 201).length;
    expect(ok).toBe(2);
    expect(respuestas.filter((r) => r.status === 409).length).toBe(6);
    expect(await stock(s)).toBe(1);
    const h = await historial(s);
    expect(h).toHaveLength(2);
    // Cada movimiento cuadra: el stock de después de uno es el de antes del siguiente
    expect(h.map((m) => m.stockDespues).sort()).toEqual([1, 3]);
    expect(h.every((m) => m.stockAntes + m.cantidad === m.stockDespues && m.stockDespues >= 0)).toBe(true);
  });

  it('el servicio tampoco deja restar más de lo que hay, aunque se llame directo y en paralelo', async () => {
    const s = 'motor-baterias-05';
    await fijarStock(s, 3);
    const r = await Promise.all(Array.from({ length: 10 }, () => moverStock({ producto: s, cantidad: -1, tipo: 'venta', quien: 'cliente' })));
    expect(r.filter(Boolean)).toHaveLength(3);
    expect(await stock(s)).toBe(0);
  });

  it('el movimiento manual queda en el registro de cambios', async () => {
    await mover('motor-baterias-01', { tipo: 'entrada', cantidad: 1, motivo: 'Para el registro' }).expect(201);
    const c = await CambioModel.findOne({ accion: 'inventario.entrada', entidadId: 'motor-baterias-01' }).sort({ en: -1 }).lean();
    expect(c).toMatchObject({ quien: ADMIN.email, entidad: 'producto', detalle: { cantidad: 1, motivo: 'Para el registro' } });
  });

  it('el vendedor ve el historial pero no registra movimientos (403)', async () => {
    const s = 'motor-baterias-01';
    const antes = await stock(s);
    for (const tipo of ['entrada', 'merma', 'ajuste']) {
      const r = await mover(s, { tipo, cantidad: 1, motivo: 'Intento del vendedor' }, vendedor).expect(403);
      expect(r.body.error).toMatch(/no tiene permiso/);
    }
    expect(await stock(s)).toBe(antes);
    const h = await vendedor.get(`/v1/admin/inventario/${s}/movimientos`).expect(200);
    expect(h.body.total).toBeGreaterThan(0);
  });
});

describe('ventas y devoluciones de los pedidos', () => {
  it('crear un pedido registra la venta con el número de pedido; si vence, la devolución', async () => {
    const s = 'motor-baterias-06';
    await fijarStock(s, 10);
    const a = appCon();
    const r = await comprar(a, [{ productoId: s, cantidad: 3 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const numero = r.body.numero as string;
    expect(await stock(s)).toBe(7);
    let h = await historial(s);
    expect(h[0]).toMatchObject({ tipo: 'venta', cantidad: -3, stockAntes: 10, stockDespues: 7, quien: 'cliente', pedido: numero });

    await PedidoModel.updateOne({ numero }, { $set: { venceEn: new Date(Date.now() - 1000) } });
    await liberarVencidos();
    expect(await stock(s)).toBe(10);
    h = await historial(s);
    expect(h[0]).toMatchObject({ tipo: 'devolucion', cantidad: 3, stockAntes: 7, stockDespues: 10, quien: 'sistema', pedido: numero, motivo: 'Venció sin pago' });
  });

  it('anular desde el panel registra la devolución a nombre del dueño', async () => {
    const s = 'motor-baterias-07';
    await fijarStock(s, 4);
    const r = await comprar(appCon(), [{ productoId: s, cantidad: 2 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    await PedidoModel.updateOne({ numero: r.body.numero }, { $set: { estado: 'pagado' } });
    await dueno.patch(`/v1/admin/pedidos/${r.body.numero}`).send({ estado: 'cancelado' }).expect(200);
    expect(await stock(s)).toBe(4);
    expect((await historial(s))[0]).toMatchObject({ tipo: 'devolucion', cantidad: 2, quien: ADMIN.email, pedido: r.body.numero });
  });

  it('si falla el cobro, el stock vuelve y queda la devolución con el pedido', async () => {
    const s = 'repuestos-frenos-01';
    await fijarStock(s, 5);
    const falla: Pasarela = {
      nombre: 'mercadopago',
      crearCobro: async () => {
        throw new Error('Mercado Pago no responde');
      },
      consultarPago: async () => {
        throw new Error('no');
      },
      avisoValido: () => false,
    };
    const r = await comprar(appCon(falla), [{ productoId: s, cantidad: 1 }]);
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(await stock(s)).toBe(5);
    const [dev, venta] = await historial(s);
    expect(venta).toMatchObject({ tipo: 'venta', cantidad: -1 });
    expect(dev).toMatchObject({ tipo: 'devolucion', cantidad: 1, quien: 'sistema', motivo: 'No se pudo crear el cobro en la pasarela' });
    expect(dev.pedido).toMatch(/^P-/);
    expect(venta.pedido).toBe(dev.pedido);
  });

  it('sin stock suficiente no se vende y el stock no cambia', async () => {
    const s = 'repuestos-frenos-02';
    await fijarStock(s, 1);
    const r = await comprar(appCon(), [{ productoId: s, cantidad: 2 }]);
    expect(r.status).toBe(409);
    expect(await stock(s)).toBe(1);
    expect(await MovimientoModel.countDocuments({ producto: s })).toBe(0);
  });
});

describe('stock en la ficha y stock mínimo', () => {
  it('cambiar el stock en la ficha queda como ajuste; si no cambia, no se anota nada', async () => {
    const s = 'repuestos-frenos-03';
    await fijarStock(s, 8);
    const r = await dueno.patch(`/v1/admin/items/producto/${s}/ficha`).send({ stock: 5, marca: 'Yuasa' }).expect(200);
    expect((r.body.ficha as FichaProducto).stock).toBe(5);
    expect(await stock(s)).toBe(5);
    const h = await historial(s);
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ tipo: 'ajuste', cantidad: -3, stockAntes: 8, stockDespues: 5, motivo: MOTIVO_AJUSTE_FICHA, quien: ADMIN.email });

    await dueno.patch(`/v1/admin/items/producto/${s}/ficha`).send({ stock: 5, marca: 'Yuasa' }).expect(200);
    await dueno.patch(`/v1/admin/items/producto/${s}/ficha`).send({ marca: 'Bosch' }).expect(200);
    expect(await historial(s)).toHaveLength(1);
    expect(await stock(s)).toBe(5);
    // La ficha sigue rechazando stock negativo
    await dueno.patch(`/v1/admin/items/producto/${s}/ficha`).send({ stock: -1 }).expect(400);
  });

  it('crear un producto con stock deja la primera entrada del historial', async () => {
    const r = await dueno
      .post('/v1/admin/productos')
      .send({ nombre: 'Filtro de aire de prueba', categoria: 'repuestos', subcategoria: 'bujias', precio: 9990, stock: 6 })
      .expect(201);
    const h = await historial(r.body.id);
    expect(h).toEqual([expect.objectContaining({ tipo: 'entrada', cantidad: 6, stockAntes: 0, stockDespues: 6, motivo: MOTIVO_STOCK_INICIAL })]);
  });

  it('el stock mínimo se edita en la ficha y la lista de stock bajo muestra los que llegaron a él', async () => {
    await ProductoModel.updateMany({}, { $set: { stockMinimo: 0 } });
    await fijarStock('repuestos-frenos-04', 2);
    await fijarStock('repuestos-frenos-05', 3);
    await fijarStock('repuestos-frenos-06', 10);
    for (const [s, min] of [['repuestos-frenos-04', 3], ['repuestos-frenos-05', 3], ['repuestos-frenos-06', 3]] as const) {
      const r = await dueno.patch(`/v1/admin/items/producto/${s}/ficha`).send({ stockMinimo: min }).expect(200);
      expect((r.body.ficha as FichaProducto).stockMinimo).toBe(min);
    }
    // Un producto sin mínimo (0) nunca entra, aunque no tenga stock
    await fijarStock('repuestos-frenos-07', 0, 0);

    const r = await vendedor.get('/v1/admin/inventario/stock-bajo').expect(200);
    expect(r.body.map((p: { id: string }) => p.id)).toEqual(['repuestos-frenos-04', 'repuestos-frenos-05']);
    expect(r.body[0]).toMatchObject({ stock: 2, stockMinimo: 3, oculto: false });

    // Una entrada lo saca de la lista
    await mover('repuestos-frenos-05', { tipo: 'entrada', cantidad: 1, motivo: 'Reposición' }).expect(201);
    const r2 = await dueno.get('/v1/admin/inventario/stock-bajo').expect(200);
    expect(r2.body.map((p: { id: string }) => p.id)).toEqual(['repuestos-frenos-04']);

    // El panel recibe el mínimo en la ficha; el producto sin dato queda en 0
    await ProductoModel.collection.updateOne({ slug: 'repuestos-frenos-08' }, { $unset: { stockMinimo: 1 } });
    const items = (await dueno.get('/v1/admin/items').expect(200)).body as { id: string; ficha: FichaProducto }[];
    expect(items.find((i) => i.id === 'repuestos-frenos-04')!.ficha.stockMinimo).toBe(3);
    expect(items.find((i) => i.id === 'repuestos-frenos-08')!.ficha.stockMinimo).toBe(0);
    await dueno.patch('/v1/admin/items/producto/repuestos-frenos-04/ficha').send({ stockMinimo: -1 }).expect(400);
  });

  it('el catálogo público no muestra el stock mínimo', async () => {
    const r = await supertest(app()).get('/v1/productos/repuestos-frenos-04').set('Origin', ORIGEN).expect(200);
    expect(JSON.stringify(r.body)).not.toContain('stockMinimo');
  });
});
