/**
 * Sincronización con el sistema de inventario del local (tarea 2.5).
 *
 * - Empareja por SKU (sin espacios a los lados y sin distinguir mayúsculas).
 * - Gana el sistema del local: actualiza precio y stock en nuestra base, salvo los productos "manual".
 * - Cada cambio de stock queda como movimiento de inventario (ajuste) con quién = "sincronización".
 * - Si el sistema no responde, no se toca nada: la tienda sigue con los últimos datos y el registro
 *   guarda el error.
 */
import {
  MOTIVO_SINCRONIZACION,
  QUIEN_SINCRONIZACION,
  estadosConReserva,
  type CambioSincronizado,
  type InformeVenta,
  type PaginaSincronizaciones,
  type ProductoSinSku,
  type RegistroSincronizacion,
  type SinPareja,
  type SkuSinProducto,
} from '@motos360/shared';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { ProductoModel, type IProducto } from '../catalogo/producto.model';
import { confirmarStockDeMuestra, fijarStock } from '../inventario/inventario.service';
import { PedidoModel } from '../pedidos/pedido.model';
import { pedidoDe } from '../pedidos/operacion-stock';
import type { ProductoProveedor, ProveedorInventario } from './proveedor';
import { SincronizacionModel, VentaInformadaModel, type ISincronizacion, type IVentaInformada } from './registro.model';

/** Tope de filas que se guardan en cada lista del registro (los totales van aparte). */
export const MAX_LISTA = 500;
/** Cuánto se espera al sistema del local antes de darlo por caído. */
export const ESPERA_PROVEEDOR_MS = 60_000;

const NO_MANUAL = { manual: { $ne: true } };

export const claveSku = (sku: string) => sku.trim().toUpperCase();

const mensaje = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 1000);

/** Espera una promesa como máximo `ms` milisegundos. */
export function conTiempo<T>(p: Promise<T>, ms: number, que = 'El sistema de inventario'): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    t = setTimeout(() => rechazar(new Error(`${que} no respondió en ${Math.round(ms / 1000)} segundos`)), ms);
    t.unref?.();
  });
  return Promise.race([p, limite]).finally(() => clearTimeout(t));
}

/** Revisa las filas del sistema: deja una por SKU y anota las que vienen mal. */
function limpiarFilas(filas: unknown) {
  const porSku = new Map<string, ProductoProveedor>();
  const ignorados: { sku: string; motivo: string }[] = [];
  if (!Array.isArray(filas)) throw new Error('El sistema de inventario entregó una respuesta que no es una lista');
  for (const f of filas as Partial<ProductoProveedor>[]) {
    const sku = typeof f?.sku === 'string' ? f.sku.trim() : '';
    if (!sku) {
      ignorados.push({ sku: String(f?.sku ?? ''), motivo: 'SKU vacío' });
      continue;
    }
    if (typeof f.precio !== 'number' || !Number.isFinite(f.precio) || f.precio < 0) {
      ignorados.push({ sku, motivo: 'Precio no válido' });
      continue;
    }
    if (typeof f.stock !== 'number' || !Number.isFinite(f.stock)) {
      ignorados.push({ sku, motivo: 'Stock no válido' });
      continue;
    }
    const clave = claveSku(sku);
    if (porSku.has(clave)) {
      ignorados.push({ sku, motivo: 'SKU repetido en el sistema (se usó la primera fila)' });
      continue;
    }
    // Pesos enteros; un stock negativo en el sistema (venta sin stock) se publica como 0
    // Oferta: solo si el proveedor la entrega (undefined = no se toca). Debe quedar bajo el precio normal
    const precio = Math.round(f.precio);
    let precioOferta: number | null | undefined;
    if (f.precioOferta === null) precioOferta = null;
    else if (typeof f.precioOferta === 'number' && Number.isFinite(f.precioOferta)) precioOferta = f.precioOferta > 0 && Math.round(f.precioOferta) < precio ? Math.round(f.precioOferta) : null;
    porSku.set(clave, {
      sku,
      precio,
      stock: Math.max(0, Math.floor(f.stock)),
      ...(typeof f.nombre === 'string' && f.nombre.trim() ? { nombre: f.nombre.trim().slice(0, 120) } : {}),
      ...(precioOferta !== undefined ? { precioOferta } : {}),
    });
  }
  return { porSku, ignorados };
}

/** Veces que se vuelve a calcular el stock de un producto que se vende mientras se sincroniza. */
const MAX_INTENTOS = 5;

type ProductoLeido = Pick<IProducto, 'slug' | 'operacionesStock' | 'stockDeMuestra'>;

/**
 * Unidades de cada producto que el sistema del local no conoce. Se restan del stock que trae el sistema
 * para no venderlas dos veces:
 * - Las de pedidos con reserva: los que esperan el pago y los despachos por cotizar.
 * - Las de pedidos que el sistema supo desde `desde` (inclusive), cuando se le empezó a pedir la lista (puede tardar
 *   varios segundos): pagados, si recibe las ventas; con boleta o factura, si las descuenta con el documento.
 * - Si no recibe las ventas, también las de pagados sin boleta ni factura: el local las descuenta al emitirla.
 * - Las de una compra que ya descontó el stock y todavía no guarda su pedido.
 * - Las de un pedido anulado que todavía no vuelven: se suman solas después (pedidos/stock-pedidos.ts).
 *
 * `productos` se tiene que leer antes de llamar: lo que cambie después se nota en su stock (ver ajustarStock).
 */
async function sinConocer(productos: ProductoLeido[], recibeVentas: boolean, desde: Date): Promise<Map<string, number>> {
  const slugs = productos.map((p) => p.slug);
  const enCurso = productos.flatMap((p) => (p.operacionesStock ?? []).map((o) => ({ ...o, slug: p.slug })));
  const reservas = enCurso.filter((o) => o.cantidad < 0);
  // Antes que las unidades de los pedidos: uno que se guarde entremedio se cuenta dos veces (se corrige en la
  // sincronización siguiente), nunca ninguna
  const confirmadas = new Set(
    (await PedidoModel.find({ _id: { $in: [...new Set(reservas.map((o) => pedidoDe(o.op)))] } }).select('reservas').lean()).flatMap((d) => d.reservas ?? []),
  );
  const documento = { tipo: { $in: ['boleta' as const, 'factura' as const] }, registradoEn: { $lt: desde } };
  const [filas, porDevolver] = await Promise.all([
    PedidoModel.aggregate<{ _id: string; n: number }>([
      {
        $match: {
          stockDevuelto: false,
          'lineas.productoId': { $in: slugs },
          $or: [
            { estado: { $in: estadosConReserva() } },
            recibeVentas
              ? { 'pago.estado': 'approved', historial: { $elemMatch: { estado: 'pagado', en: { $gte: desde } } } }
              : { 'pago.estado': 'approved', estado: { $ne: 'cancelado' as const }, documentos: { $not: { $elemMatch: documento } } },
          ],
        },
      },
      { $unwind: '$lineas' },
      { $group: { _id: '$lineas.productoId', n: { $sum: '$lineas.cantidad' } } },
    ]),
    PedidoModel.find({ 'stockPorDevolver.en': { $exists: true } }).select('lineas stockPorDevolver').lean(),
  ]);

  const total = new Map(filas.map((f) => [f._id, f.n]));
  const sumar = (slug: string, n: number) => total.set(slug, (total.get(slug) ?? 0) + n);
  for (const o of reservas) if (!confirmadas.has(o.op)) sumar(o.slug, -o.cantidad);
  const devueltas = new Set(enCurso.map((o) => `${o.slug} ${o.op}`));
  for (const d of porDevolver) for (const l of d.lineas) if (!devueltas.has(`${l.productoId} ${d.stockPorDevolver!.op}`)) sumar(l.productoId, l.cantidad);
  return total;
}

const CAMPOS_STOCK = 'slug stock stockDeMuestra +operacionesStock';

/**
 * Deja el stock de un producto en lo que trae el sistema menos lo que no conoce. Solo escribe si el stock sigue
 * siendo el que se leyó: si entró una venta mientras tanto, lee de nuevo y vuelve a calcular.
 */
async function ajustarStock(p: ProductoLeido & Pick<IProducto, 'stock'>, delSistema: number, unidades: number, recibeVentas: boolean, desde: Date) {
  let leido = p;
  let sinSaber = unidades;
  for (let intento = 0; intento < MAX_INTENTOS; intento++) {
    const objetivo = Math.max(0, delSistema - sinSaber);
    if (objetivo === leido.stock) {
      // El sistema trae justo el número de la muestra: también lo confirma
      if (leido.stockDeMuestra) await confirmarStockDeMuestra(p.slug, objetivo);
      return null;
    }
    const mov = await fijarStock(p.slug, objetivo, QUIEN_SINCRONIZACION, MOTIVO_SINCRONIZACION, { ...NO_MANUAL, $and: [{ stock: leido.stock }] });
    if (mov) return mov;
    const ahora = await ProductoModel.findOne({ slug: p.slug, eliminadoEn: null, ...NO_MANUAL }).select(CAMPOS_STOCK).lean();
    if (!ahora) return null; // se borró o pasó a manual mientras tanto
    leido = ahora;
    sinSaber = (await sinConocer([leido], recibeVentas, desde)).get(p.slug) ?? 0;
  }
  throw new Error('su stock no dejó de cambiar durante la sincronización; se ajusta en la próxima');
}

/** Hace una sincronización completa con el proveedor y guarda su registro. Nunca lanza error. */
export async function sincronizarCon(proveedor: ProveedorInventario, origen: string): Promise<RegistroSincronizacion> {
  const inicio = new Date();
  const base = { proveedor: proveedor.nombre, origen, inicio };

  let porSku: Map<string, ProductoProveedor>;
  let ignorados: { sku: string; motivo: string }[];
  let recibidos = 0;
  try {
    const filas = await conTiempo(proveedor.listarProductos(), ESPERA_PROVEEDOR_MS);
    recibidos = Array.isArray(filas) ? filas.length : 0;
    ({ porSku, ignorados } = limpiarFilas(filas));
  } catch (err) {
    // El sistema no respondió: no se toca ningún producto
    const doc = await SincronizacionModel.create({ ...base, fin: new Date(), resultado: 'error', recibidos, error: mensaje(err) });
    return aRegistro(doc.toObject());
  }

  // Primero los productos y después los pedidos (ver sinConocer)
  const recibeVentas = !!proveedor.informarVenta;
  const productos = await ProductoModel.find({ eliminadoEn: null }).sort({ categoria: 1, orden: 1 }).select(`nombre sku manual precio precioOferta ${CAMPOS_STOCK}`).lean();
  const reservadas = await sinConocer(productos, recibeVentas, inicio);

  const usados = new Set<string>();
  const cambios: CambioSincronizado[] = [];
  const sinSku: ProductoSinSku[] = [];
  const errores: string[] = [];
  let manualesOmitidos = 0;

  for (const p of productos) {
    const clave = p.sku ? claveSku(p.sku) : '';
    const fila = clave ? porSku.get(clave) : undefined;
    if (fila) usados.add(clave);
    if (p.manual) {
      if (fila) manualesOmitidos++;
      continue;
    }
    if (!fila) {
      sinSku.push({ id: p.slug, nombre: p.nombre, ...(p.sku ? { sku: p.sku } : {}) });
      continue;
    }
    try {
      const cambio: CambioSincronizado = { id: p.slug, sku: fila.sku };
      // Oferta que manda el sistema (lista de oferta de Bsale); sin ella, se respeta la del panel
      const ofertaActual = p.precioOferta ?? null;
      const ofertaNueva = fila.precioOferta !== undefined ? fila.precioOferta : ofertaActual;
      const cambiaOferta = fila.precioOferta !== undefined && ofertaNueva !== ofertaActual;
      if (fila.precio !== p.precio || cambiaOferta) {
        // La oferta tiene que quedar bajo el precio normal: si ya no lo está, se quita
        const quitarOferta = ofertaNueva == null || ofertaNueva >= fila.precio;
        const set: Record<string, number> = { precio: fila.precio };
        if (!quitarOferta && cambiaOferta) set.precioOferta = ofertaNueva;
        const r = await ProductoModel.updateOne(
          { slug: p.slug, eliminadoEn: null, ...NO_MANUAL },
          { $set: set, ...(quitarOferta && ofertaActual != null ? { $unset: { precioOferta: 1 } } : {}) },
        );
        if (r.modifiedCount) {
          invalidarCatalogo();
          if (fila.precio !== p.precio) Object.assign(cambio, { precioAntes: p.precio, precioDespues: fila.precio });
          if (cambiaOferta || (quitarOferta && ofertaActual != null)) Object.assign(cambio, { ofertaAntes: ofertaActual, ofertaDespues: quitarOferta ? null : ofertaNueva });
        }
      }
      const mov = await ajustarStock(p, fila.stock, reservadas.get(p.slug) ?? 0, recibeVentas, inicio);
      if (mov) Object.assign(cambio, { stockAntes: mov.stockAntes, stockDespues: mov.stockDespues });
      if (cambio.precioDespues !== undefined || cambio.stockDespues !== undefined || cambio.ofertaDespues !== undefined) cambios.push(cambio);
    } catch (err) {
      errores.push(`${p.slug}: ${mensaje(err)}`);
    }
  }

  const sinProducto: SkuSinProducto[] = [...porSku].filter(([clave]) => !usados.has(clave)).map(([, f]) => f);

  const doc = await SincronizacionModel.create({
    ...base,
    fin: new Date(),
    resultado: errores.length ? 'parcial' : 'ok',
    recibidos,
    actualizados: cambios.length,
    manualesOmitidos,
    cambios: cambios.slice(0, MAX_LISTA),
    totalSinProducto: sinProducto.length,
    totalSinSku: sinSku.length,
    sinProducto: sinProducto.slice(0, MAX_LISTA),
    sinSku: sinSku.slice(0, MAX_LISTA),
    ignorados: ignorados.slice(0, MAX_LISTA),
    ...(errores.length ? { error: `No se pudieron actualizar ${errores.length} productos: ${errores.slice(0, 5).join(' · ')}` } : {}),
  });
  return aRegistro(doc.toObject());
}

/* ---------- Ventas en línea ---------- */

/**
 * Informa al sistema del local cada línea con SKU de un pedido pagado. Si el sistema falla, el pedido
 * sigue igual: el error queda en el registro de ventas informadas para revisarlo en el panel.
 */
export async function informarVentaCon(proveedor: ProveedorInventario, pedido: { numero: string; lineas: { sku?: string | null; cantidad: number }[] }) {
  if (!proveedor.informarVenta) return;
  for (const l of pedido.lineas) {
    if (!l.sku) continue;
    try {
      await conTiempo(proveedor.informarVenta(l.sku, l.cantidad, pedido.numero), 15_000);
      await VentaInformadaModel.create({ pedido: pedido.numero, sku: l.sku, cantidad: l.cantidad, ok: true });
    } catch (err) {
      await VentaInformadaModel.create({ pedido: pedido.numero, sku: l.sku, cantidad: l.cantidad, ok: false, error: mensaje(err) }).catch(() => {});
    }
  }
}

/* ---------- Lectura para el panel ---------- */

const iso = (d: Date) => d.toISOString();

export function aRegistro(d: ISincronizacion & { _id: unknown }): RegistroSincronizacion {
  return {
    id: String(d._id),
    proveedor: d.proveedor,
    origen: d.origen,
    inicio: iso(d.inicio),
    fin: iso(d.fin),
    resultado: d.resultado,
    recibidos: d.recibidos ?? 0,
    actualizados: d.actualizados ?? 0,
    manualesOmitidos: d.manualesOmitidos ?? 0,
    cambios: (d.cambios ?? []).map((c) => ({ ...c })),
    totalSinProducto: d.totalSinProducto ?? 0,
    totalSinSku: d.totalSinSku ?? 0,
    sinProducto: (d.sinProducto ?? []).map((s) => ({ sku: s.sku, precio: s.precio, stock: s.stock, ...(s.nombre ? { nombre: s.nombre } : {}) })),
    sinSku: (d.sinSku ?? []).map((s) => ({ id: s.id, nombre: s.nombre, ...(s.sku ? { sku: s.sku } : {}) })),
    ignorados: (d.ignorados ?? []).map((i) => ({ sku: i.sku, motivo: i.motivo })),
    ...(d.error ? { error: d.error } : {}),
  };
}

const aInforme = (d: IVentaInformada & { _id: unknown }): InformeVenta => ({
  id: String(d._id),
  pedido: d.pedido,
  sku: d.sku,
  cantidad: d.cantidad,
  ok: d.ok,
  ...(d.error ? { error: d.error } : {}),
  en: iso(d.en),
});

export async function ultimaSincronizacion() {
  const d = await SincronizacionModel.findOne().sort({ inicio: -1, _id: -1 }).lean();
  return d ? aRegistro(d) : null;
}

export async function ultimaCorrecta() {
  const d = await SincronizacionModel.findOne({ resultado: { $in: ['ok', 'parcial'] } }).sort({ inicio: -1, _id: -1 }).lean();
  return d ? aRegistro(d) : null;
}

export async function ventasConError(limite = 20) {
  const docs = await VentaInformadaModel.find({ ok: false }).sort({ en: -1 }).limit(limite).lean();
  return docs.map(aInforme);
}

export const POR_PAGINA = 20;

/** Historial de sincronizaciones, lo más nuevo primero (sin las listas largas, para que sea liviano). */
export async function listarSincronizaciones(pagina = 1): Promise<PaginaSincronizaciones> {
  const [total, docs] = await Promise.all([
    SincronizacionModel.countDocuments(),
    SincronizacionModel.find()
      .sort({ inicio: -1, _id: -1 })
      .skip((pagina - 1) * POR_PAGINA)
      .limit(POR_PAGINA)
      .select('-sinProducto -sinSku -cambios -ignorados')
      .lean(),
  ]);
  return { registros: docs.map(aRegistro), total, pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)) };
}

/** Productos sin pareja según la última sincronización que terminó (bien o parcial). */
export async function sinPareja(): Promise<SinPareja> {
  const u = await ultimaCorrecta();
  if (!u) return { desde: null, totalSinProducto: 0, totalSinSku: 0, sinProducto: [], sinSku: [] };
  return { desde: u.fin, totalSinProducto: u.totalSinProducto, totalSinSku: u.totalSinSku, sinProducto: u.sinProducto, sinSku: u.sinSku };
}
