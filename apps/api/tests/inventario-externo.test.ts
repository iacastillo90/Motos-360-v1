/**
 * Tarea 2.5: sincronización con el sistema de inventario del local, con el proveedor falso.
 * - Empareja por SKU, actualiza precio y stock, y cada cambio de stock queda como ajuste de "sincronización".
 * - Los productos "manual" no se tocan. Productos sin pareja de un lado y del otro.
 * - Si el sistema no responde, nada cambia y el registro guarda el error.
 * - Margen de seguridad sin informarVenta; aviso de cada venta pagada con informarVenta.
 * - Solo el dueño ve y lanza la sincronización.
 */
import supertest from 'supertest';
import { Types } from 'mongoose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MOTIVO_SINCRONIZACION,
  QUIEN_SINCRONIZACION,
  type EstadoInventarioExterno,
  type FichaProducto,
  type NuevoPedido,
  type PaginaSincronizaciones,
  type RegistroSincronizacion,
  type SinPareja,
} from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { crearInventarioExterno, inventarioDesdeEnv, type InventarioExterno } from '../src/modules/inventario-externo/inventario-externo';
import { crearProveedorFalso, type ProveedorFalso } from '../src/modules/inventario-externo/proveedor-falso';
import { SincronizacionModel, VentaInformadaModel } from '../src/modules/inventario-externo/registro.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { nuevaOperacion } from '../src/modules/pedidos/operacion-stock';
import { aplicarPago } from '../src/modules/pedidos/pedidos.service';
import { completarDevolucion, repararStock, reservarStock } from '../src/modules/pedidos/stock-pedidos';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN, cliente, conRol } from './ayuda';

const envBase = { NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' };

function appCon(inventarioExterno: InventarioExterno) {
  return crearApp({ env: leerEnv(envBase), log: crearLogger('silent', false), factorLimites: 100, inventarioExterno });
}

type Agente = Awaited<ReturnType<typeof conRol>>;

/** Productos del catálogo inicial que se usan en las pruebas (se les pone SKU). */
const A = 'motor-baterias-01';
const B = 'motor-baterias-02';
const C = 'motor-baterias-03';
const SIN_SKU = 'motor-baterias-04';

const producto = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!;
const movimientos = (slug: string) => MovimientoModel.find({ producto: slug }).sort({ en: -1, _id: -1 }).lean();

const pedido = (items: NuevoPedido['items']): NuevoPedido => ({
  items,
  cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
  despacho: { tipo: 'retiro' },
  aceptaTerminos: true,
});
const comprar = (a: ReturnType<typeof appCon>, items: NuevoPedido['items']) =>
  supertest(a).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedido(items));

/** Deja los productos de prueba en un estado conocido. */
async function reiniciar() {
  await ProductoModel.updateMany({}, { $set: { manual: false } });
  await ProductoModel.updateOne({ slug: A }, { $set: { sku: 'BAT-A', precio: 10_000, stock: 5 }, $unset: { precioOferta: 1 } });
  await ProductoModel.updateOne({ slug: B }, { $set: { sku: 'bat-b ', precio: 20_000, stock: 8 }, $unset: { precioOferta: 1 } });
  await ProductoModel.updateOne({ slug: C }, { $set: { sku: 'BAT-C-VIEJO', precio: 30_000, stock: 3 } });
  await ProductoModel.updateOne({ slug: SIN_SKU }, { $unset: { sku: 1 } });
  await PedidoModel.deleteMany({});
  await SincronizacionModel.deleteMany({});
  await VentaInformadaModel.deleteMany({});
}

let falso: ProveedorFalso;
let inv: InventarioExterno;
let dueno: Agente;
let vendedor: Agente;

beforeAll(async () => {
  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
});

beforeEach(async () => {
  await reiniciar();
  falso = crearProveedorFalso({
    productos: [
      { sku: 'BAT-A', precio: 12_000, stock: 9, nombre: 'Batería A' },
      { sku: 'BAT-B', precio: 20_000, stock: 2 },
      { sku: 'SOLO-EN-EL-LOCAL', precio: 5_000, stock: 4, nombre: 'Algo que la tienda no tiene' },
    ],
  });
  inv = crearInventarioExterno({ proveedor: falso, minutos: 0, margen: 0 });
  const a = appCon(inv);
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});

describe('sincronización por SKU', () => {
  it('empareja por SKU (sin distinguir mayúsculas ni espacios) y actualiza precio y stock', async () => {
    const r = await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    const reg = r.body as RegistroSincronizacion;
    expect(reg).toMatchObject({ resultado: 'ok', proveedor: 'falso', origen: 'dueno@motos360.cl', recibidos: 3, actualizados: 2 });

    expect(await producto(A)).toMatchObject({ precio: 12_000, stock: 9 });
    expect(await producto(B)).toMatchObject({ precio: 20_000, stock: 2 });
    expect(reg.cambios).toEqual(
      expect.arrayContaining([
        { id: A, sku: 'BAT-A', precioAntes: 10_000, precioDespues: 12_000, stockAntes: 5, stockDespues: 9 },
        { id: B, sku: 'BAT-B', stockAntes: 8, stockDespues: 2 },
      ]),
    );
  });

  it('cada cambio de stock queda como movimiento de ajuste con quién = "sincronización"', async () => {
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    const [ma] = await movimientos(A);
    expect(ma).toMatchObject({ tipo: 'ajuste', cantidad: 4, stockAntes: 5, stockDespues: 9, quien: QUIEN_SINCRONIZACION, motivo: MOTIVO_SINCRONIZACION });
    const [mb] = await movimientos(B);
    expect(mb).toMatchObject({ tipo: 'ajuste', cantidad: -6, stockAntes: 8, stockDespues: 2, quien: 'sincronización' });

    // Una segunda pasada sin cambios no anota nada nuevo
    const antes = await MovimientoModel.countDocuments({ quien: QUIEN_SINCRONIZACION });
    const r = await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    expect(r.body.actualizados).toBe(0);
    expect(await MovimientoModel.countDocuments({ quien: QUIEN_SINCRONIZACION })).toBe(antes);
  });

  it('lista los productos sin pareja de un lado y del otro', async () => {
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    const s = (await dueno.get('/v1/admin/inventario-externo/sin-pareja').expect(200)).body as SinPareja;
    expect(s.desde).toBeTruthy();
    expect(s.sinProducto).toEqual([{ sku: 'SOLO-EN-EL-LOCAL', nombre: 'Algo que la tienda no tiene', precio: 5_000, stock: 4 }]);
    expect(s.totalSinProducto).toBe(1);
    const ids = s.sinSku.map((p) => p.id);
    expect(ids).toContain(C);
    expect(ids).toContain(SIN_SKU);
    expect(s.sinSku.find((p) => p.id === C)!.sku).toBe('BAT-C-VIEJO');
    expect(ids).not.toContain(A);
    // El producto sin pareja no se toca
    expect(await producto(C)).toMatchObject({ precio: 30_000, stock: 3 });
  });

  it('si el nuevo precio queda bajo la oferta, la oferta se quita', async () => {
    await ProductoModel.updateOne({ slug: A }, { $set: { precio: 15_000, precioOferta: 13_000 } });
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    const p = await producto(A);
    expect(p.precio).toBe(12_000);
    expect(p.precioOferta).toBeUndefined();
  });

  it('descuenta las unidades guardadas por pedidos que esperan el pago', async () => {
    const r = await comprar(appCon(inv), [{ productoId: A, cantidad: 2 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await producto(A)).stock).toBe(3);
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    // El sistema dice 9; 2 están guardadas para el pedido pendiente
    expect((await producto(A)).stock).toBe(7);
  });

  it('descuenta también las de un despacho por cotizar: no vuelven a la venta con la sincronización', async () => {
    const r = await supertest(appCon(inv))
      .post('/v1/pedidos')
      .set('Origin', ORIGEN)
      .set('X-Motos360', '1')
      .send({ ...pedido([{ productoId: A, cantidad: 2 }]), despacho: { tipo: 'despacho', direccion: 'Av. Siempre Viva 742', comuna: 'Valparaíso', region: 'Valparaíso' } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.estado).toBe('por-cotizar');
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    expect((await producto(A)).stock).toBe(7);
  });

  it('ignora filas mal formadas y SKU repetidos, sin romper la sincronización', async () => {
    falso.fijarProductos([
      { sku: 'BAT-A', precio: 11_000, stock: 1 },
      { sku: 'bat-a', precio: 99_999, stock: 99 },
      { sku: '  ', precio: 1, stock: 1 },
      { sku: 'BAT-B', precio: Number.NaN, stock: 1 },
    ]);
    const reg = (await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200)).body as RegistroSincronizacion;
    expect(reg.resultado).toBe('ok');
    expect(reg.ignorados.map((i) => i.motivo)).toEqual([expect.stringMatching(/repetido/), 'SKU vacío', 'Precio no válido']);
    expect(await producto(A)).toMatchObject({ precio: 11_000, stock: 1 });
    expect(await producto(B)).toMatchObject({ precio: 20_000, stock: 8 });
  });
});

describe('ventas durante la sincronización', () => {
  let a: ReturnType<typeof appCon>;
  /** Corre `accion` una vez, justo antes de que la sincronización escriba el stock (después de leer productos y pedidos). */
  function antesDeEscribir(accion: () => Promise<unknown>) {
    const original = ProductoModel.findOneAndUpdate.bind(ProductoModel);
    let hecho = false;
    return vi.spyOn(ProductoModel, 'findOneAndUpdate').mockImplementation(((...args: Parameters<typeof original>) => {
      const esAjuste = !!(args[1] as { $set?: { stock?: number } })?.$set && 'stock' in (args[1] as { $set: object }).$set;
      if (hecho || !esAjuste) return original(...args);
      hecho = true;
      return { lean: () => accion().then(() => original(...args).lean()) };
    }) as never);
  }
  const sincronizar = async () => (await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200)).body as RegistroSincronizacion;

  beforeEach(() => {
    a = appCon(inv);
    falso.fijarProductos([{ sku: 'BAT-A', precio: 10_000, stock: 9 }]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('una compra que entra entre la lectura y la escritura queda descontada', async () => {
    antesDeEscribir(() => comprar(a, [{ productoId: A, cantidad: 2 }]).expect(201));
    const r = await sincronizar();
    expect(r.resultado).toBe('ok');
    // 9 en el local menos las 2 recién vendidas (antes quedaba en 9)
    expect((await producto(A)).stock).toBe(7);
    expect((await sincronizar()).actualizados).toBe(0);
  });

  it('una compra mientras el sistema entrega la lista queda descontada, aunque se pague y se le registre la boleta antes de terminar', async () => {
    const listar = falso.listarProductos;
    falso.listarProductos = async () => {
      const filas = await listar();
      const { body } = await comprar(a, [{ productoId: A, cantidad: 2 }]).expect(201);
      await aplicarPago({ idPago: 'pago-lista', estado: 'approved', numero: body.numero, monto: body.total, moneda: 'CLP', pagadoEn: new Date() });
      await dueno.post(`/v1/admin/pedidos/${body.numero}/documentos`).send({ tipo: 'boleta', folio: 501, fecha: '2026-12-26' }).expect(201);
      return filas;
    };
    await sincronizar();
    expect((await producto(A)).stock).toBe(7);
    // En la siguiente el sistema ya descontó la boleta
    falso.listarProductos = listar;
    falso.fijarProductos([{ sku: 'BAT-A', precio: 10_000, stock: 7 }]);
    await sincronizar();
    expect((await producto(A)).stock).toBe(7);
  });

  it('con un sistema que recibe las ventas, una pagada mientras entrega la lista también se descuenta', async () => {
    falso = crearProveedorFalso({ informaVentas: true, productos: [{ sku: 'BAT-A', precio: 10_000, stock: 9 }] });
    inv = crearInventarioExterno({ proveedor: falso, minutos: 0, margen: 0 });
    a = appCon(inv);
    dueno = await conRol('dueno', a);
    const listar = falso.listarProductos;
    falso.listarProductos = async () => {
      const filas = await listar();
      const { body } = await comprar(a, [{ productoId: A, cantidad: 2 }]).expect(201);
      await aplicarPago({ idPago: 'pago-informado', estado: 'approved', numero: body.numero, monto: body.total, moneda: 'CLP', pagadoEn: new Date() });
      return filas;
    };
    await sincronizar();
    expect((await producto(A)).stock).toBe(7);
    // El sistema ya la recibió: no se resta otra vez
    falso.listarProductos = listar;
    await sincronizar();
    expect((await producto(A)).stock).toBe(7);
  });

  it('una compra que ya descontó el stock y no alcanza a guardar su pedido cuenta como vendida', async () => {
    const _id = new Types.ObjectId();
    const op = nuevaOperacion(_id);
    await reservarStock(op, [{ productoId: A, cantidad: 2, nombre: 'Batería A' }], { quien: 'cliente', motivo: 'Compra en línea' });
    await sincronizar();
    expect((await producto(A)).stock).toBe(7);
    // Si el pedido nunca se guardó, la sincronización siguiente las vuelve a la venta y la revisión no las repite
    await repararStock(new Date(Date.now() + 6 * 60_000));
    await sincronizar();
    expect((await producto(A)).stock).toBe(9);
  });

  it('un pedido anulado que todavía no devuelve su stock no lo suma dos veces', async () => {
    const { body } = await comprar(a, [{ productoId: A, cantidad: 2 }]).expect(201);
    // Anulado y cortado antes de devolver
    await PedidoModel.updateOne({ numero: body.numero }, { $set: { estado: 'cancelado', stockDevuelto: true, stockPorDevolver: { op: 'x.y', en: new Date(), quien: 'sistema', motivo: 'Venció sin pago' } } });
    await sincronizar();
    expect((await producto(A)).stock).toBe(7);
    await completarDevolucion((await PedidoModel.findOne({ numero: body.numero }).lean())!);
    expect((await producto(A)).stock).toBe(9);
    expect((await sincronizar()).actualizados).toBe(0);
  });

  it('si pasa a manual justo antes de escribir, no se toca', async () => {
    antesDeEscribir(() => ProductoModel.updateOne({ slug: A }, { $set: { manual: true } }));
    expect((await sincronizar()).resultado).toBe('ok');
    expect((await producto(A)).stock).toBe(5);
  });
});

describe('productos "manual"', () => {
  it('se marca desde la ficha del panel y la sincronización no lo toca', async () => {
    const f = await dueno.patch(`/v1/admin/items/producto/${A}/ficha`).send({ manual: true }).expect(200);
    expect((f.body.ficha as FichaProducto).manual).toBe(true);
    const movAntes = await MovimientoModel.countDocuments({ producto: A });

    const reg = (await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200)).body as RegistroSincronizacion;
    expect(reg.manualesOmitidos).toBe(1);
    expect(reg.cambios.map((c) => c.id)).not.toContain(A);
    expect(await producto(A)).toMatchObject({ precio: 10_000, stock: 5 });
    expect(await MovimientoModel.countDocuments({ producto: A })).toBe(movAntes);
    // Tiene pareja: no aparece en ninguna lista de "sin pareja"
    expect(reg.sinSku.map((p) => p.id)).not.toContain(A);
    expect(reg.sinProducto.map((p) => p.sku)).not.toContain('BAT-A');

    // Al quitar la marca, vuelve a sincronizarse
    await dueno.patch(`/v1/admin/items/producto/${A}/ficha`).send({ manual: false }).expect(200);
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    expect(await producto(A)).toMatchObject({ precio: 12_000, stock: 9 });
  });
});

describe('si el sistema del local no responde', () => {
  it('no cambia ningún dato y el registro guarda el error', async () => {
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    const antes = await ProductoModel.find({}).select('slug precio stock').sort({ slug: 1 }).lean();
    const movAntes = await MovimientoModel.countDocuments();

    falso.caer();
    const r = await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    expect(r.body).toMatchObject({ resultado: 'error', actualizados: 0 });
    expect(r.body.error).toMatch(/no responde/);

    expect(await ProductoModel.find({}).select('slug precio stock').sort({ slug: 1 }).lean()).toEqual(antes);
    expect(await MovimientoModel.countDocuments()).toBe(movAntes);

    const e = (await dueno.get('/v1/admin/inventario-externo/estado').expect(200)).body as EstadoInventarioExterno;
    expect(e).toMatchObject({ proveedor: 'falso', activo: true, enCurso: false });
    expect(e.ultima?.resultado).toBe('error');
    expect(e.ultimaCorrecta?.resultado).toBe('ok');
    // La lista de sin pareja sigue siendo la de la última sincronización correcta
    expect((await dueno.get('/v1/admin/inventario-externo/sin-pareja').expect(200)).body.totalSinProducto).toBe(1);

    const h = (await dueno.get('/v1/admin/inventario-externo/sincronizaciones').expect(200)).body as PaginaSincronizaciones;
    expect(h.total).toBe(2);
    expect(h.registros.map((x) => x.resultado)).toEqual(['error', 'ok']);
  });

  it('un sistema que entrega algo que no es una lista también cuenta como caída', async () => {
    const raro = crearInventarioExterno({ proveedor: { nombre: 'raro', listarProductos: async () => ({ hola: 1 }) as never } });
    const reg = await raro.sincronizar('prueba');
    expect(reg.resultado).toBe('error');
    expect(await producto(A)).toMatchObject({ precio: 10_000, stock: 5 });
  });
});

describe('margen de seguridad (proveedor sin informarVenta)', () => {
  it('el stock publicado se reduce en el margen, nunca bajo cero, y no se vende lo reservado', async () => {
    const conMargen = crearInventarioExterno({ proveedor: falso, margen: 2 });
    const a = appCon(conMargen);
    const tienda = cliente(a);
    await ProductoModel.updateOne({ slug: C }, { $set: { stock: 1 } });

    expect((await tienda.get(`/v1/productos/${A}`).expect(200)).body.stock).toBe(3);
    expect((await tienda.get(`/v1/productos/${C}`).expect(200)).body.stock).toBe(0);
    // Sin SKU no se sincroniza: sin margen
    const sinSku = await producto(SIN_SKU);
    expect((await tienda.get(`/v1/productos/${SIN_SKU}`).expect(200)).body.stock).toBe(sinSku.stock);
    // El catálogo completo usa el mismo stock publicado
    const cat = (await tienda.get('/v1/catalogo').expect(200)).body;
    expect(cat.productos.find((p: { id: string }) => p.id === A).stock).toBe(3);

    // Hay 5 en la base y 2 de margen: 4 no se pueden comprar, 3 sí
    const no = await comprar(a, [{ productoId: A, cantidad: 4 }]);
    expect(no.status).toBe(409);
    expect(no.body.error).toMatch(/quedan 3/);
    expect((await producto(A)).stock).toBe(5);
    const si = await comprar(a, [{ productoId: A, cantidad: 3 }]);
    expect(si.status, JSON.stringify(si.body)).toBe(201);
    expect((await producto(A)).stock).toBe(2);
    expect((await tienda.get(`/v1/productos/${A}`).expect(200)).body.stock).toBe(0);
  });

  it('los productos manuales no llevan margen', async () => {
    await ProductoModel.updateOne({ slug: A }, { $set: { manual: true } });
    const tienda = cliente(appCon(crearInventarioExterno({ proveedor: falso, margen: 2 })));
    expect((await tienda.get(`/v1/productos/${A}`).expect(200)).body.stock).toBe(5);
  });

  it('sin proveedor configurado no hay margen', async () => {
    const tienda = cliente(appCon(crearInventarioExterno({ proveedor: null, margen: 2 })));
    expect((await tienda.get(`/v1/productos/${A}`).expect(200)).body.stock).toBe(5);
  });

  it('el estado del panel muestra el margen', async () => {
    const d = await conRol('dueno', appCon(crearInventarioExterno({ proveedor: falso, margen: 2, minutos: 15 })));
    const e = (await d.get('/v1/admin/inventario-externo/estado').expect(200)).body as EstadoInventarioExterno;
    expect(e).toMatchObject({ margen: 2, informaVentas: false, minutos: 15 });
  });
});

describe('proveedor con informarVenta', () => {
  async function pagar(numero: string) {
    const d = (await PedidoModel.findOne({ numero }).lean())!;
    return aplicarPago({ idPago: `p-${numero}`, estado: 'approved', numero, monto: d.total, moneda: 'CLP' });
  }

  it('sin margen, y cada venta pagada se informa al sistema', async () => {
    const informa = crearProveedorFalso({ productos: [{ sku: 'BAT-A', precio: 10_000, stock: 5 }], informaVentas: true });
    const conexion = crearInventarioExterno({ proveedor: informa, margen: 2 });
    expect(conexion.margen).toBe(0);
    const a = appCon(conexion);
    expect((await cliente(a).get(`/v1/productos/${A}`).expect(200)).body.stock).toBe(5);

    const r = await comprar(a, [{ productoId: A, cantidad: 2 }, { productoId: SIN_SKU, cantidad: 1 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    // Antes de pagar no se informa nada
    expect(informa.ventas).toEqual([]);
    const res = await pagar(r.body.numero);
    expect(res?.recienPagado).toBe(true);
    // Solo la línea con SKU
    expect(informa.ventas).toEqual([{ sku: 'BAT-A', cantidad: 2, pedido: r.body.numero }]);
    expect(await VentaInformadaModel.find({ pedido: r.body.numero }).lean()).toMatchObject([{ sku: 'BAT-A', cantidad: 2, ok: true }]);
    // Un aviso repetido del pago no vuelve a informar
    await pagar(r.body.numero);
    expect(informa.ventas).toHaveLength(1);
  });

  it('si el sistema falla al recibir la venta, el pedido queda pagado y el error se registra', async () => {
    const informa = crearProveedorFalso({ productos: [], informaVentas: true });
    informa.fallarVentas();
    const conexion = crearInventarioExterno({ proveedor: informa });
    const a = appCon(conexion);
    const r = await comprar(a, [{ productoId: A, cantidad: 1 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const res = await pagar(r.body.numero);
    expect(res?.recienPagado).toBe(true);
    expect((await PedidoModel.findOne({ numero: r.body.numero }).lean())!.estado).toBe('pagado');

    const [v] = await VentaInformadaModel.find({ pedido: r.body.numero }).lean();
    expect(v).toMatchObject({ sku: 'BAT-A', ok: false });
    expect(v.error).toMatch(/no recibió/);
    const d = await conRol('dueno', a);
    const e = (await d.get('/v1/admin/inventario-externo/estado').expect(200)).body as EstadoInventarioExterno;
    expect(e.informaVentas).toBe(true);
    expect(e.ventasConError.map((x) => x.pedido)).toContain(r.body.numero);
  });
});

describe('permisos y configuración', () => {
  it('el vendedor recibe 403 en todas las rutas de la sincronización', async () => {
    for (const [m, url] of [
      ['get', '/v1/admin/inventario-externo/estado'],
      ['get', '/v1/admin/inventario-externo/sincronizaciones'],
      ['get', '/v1/admin/inventario-externo/sin-pareja'],
      ['post', '/v1/admin/inventario-externo/sincronizar'],
    ] as const) {
      const r = await vendedor[m](url);
      expect(r.status, url).toBe(403);
    }
    expect(falso.consultas).toBe(0);
    expect(await SincronizacionModel.countDocuments()).toBe(0);
  });

  it('sin proveedor, el estado dice "ninguno" y lanzar una sincronización responde 409', async () => {
    const d = await conRol('dueno', appCon(crearInventarioExterno({ proveedor: null })));
    const e = (await d.get('/v1/admin/inventario-externo/estado').expect(200)).body as EstadoInventarioExterno;
    expect(e).toMatchObject({ proveedor: 'ninguno', activo: false, ultima: null, margen: 0 });
    const r = await d.post('/v1/admin/inventario-externo/sincronizar').expect(409);
    expect(r.body.error).toMatch(/No hay un sistema/);
  });

  it('variables de entorno: ninguno y apagado por defecto; "falso" no se permite en producción', () => {
    const base = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40) };
    const e = leerEnv({ ...base, NODE_ENV: 'test' });
    expect(e).toMatchObject({ INVENTARIO_PROVEEDOR: 'ninguno', INVENTARIO_SYNC_MINUTOS: 0, INVENTARIO_MARGEN_STOCK: 0 });
    expect(inventarioDesdeEnv(e).proveedor).toBeNull();

    const dev = leerEnv({ ...base, NODE_ENV: 'development', INVENTARIO_PROVEEDOR: 'falso', INVENTARIO_SYNC_MINUTOS: '10', INVENTARIO_MARGEN_STOCK: '3' });
    const x = inventarioDesdeEnv(dev);
    expect(x.proveedor?.nombre).toBe('falso');
    expect(x).toMatchObject({ minutos: 10, margen: 3 });

    expect(() => leerEnv({ ...base, NODE_ENV: 'production', INVENTARIO_PROVEEDOR: 'falso' })).toThrow(/INVENTARIO_PROVEEDOR/);
    expect(() => leerEnv({ ...base, INVENTARIO_PROVEEDOR: 'falso' })).toThrow(/INVENTARIO_PROVEEDOR/);
    expect(() => leerEnv({ ...base, NODE_ENV: 'test', INVENTARIO_PROVEEDOR: 'otro' })).toThrow(/INVENTARIO_PROVEEDOR/);
    expect(() => leerEnv({ ...base, NODE_ENV: 'test', INVENTARIO_MARGEN_STOCK: '-1' })).toThrow(/INVENTARIO_MARGEN_STOCK/);
  });

  it('no deja correr dos sincronizaciones a la vez', async () => {
    let soltar!: () => void;
    const lento = crearInventarioExterno({
      proveedor: { nombre: 'lento', listarProductos: () => new Promise((ok) => (soltar = () => ok([]))) },
    });
    const primera = lento.sincronizar('a');
    expect(lento.enCurso()).toBe(true);
    await expect(lento.sincronizar('b')).rejects.toMatchObject({ status: 409 });
    soltar();
    expect((await primera).resultado).toBe('ok');
    expect(lento.enCurso()).toBe(false);
  });
});
