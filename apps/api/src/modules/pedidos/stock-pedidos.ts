/**
 * Stock de los pedidos: reservar y devolver sin perder ni repetir unidades aunque la API se caiga a la mitad.
 *
 * MongoDB solo asegura los cambios de a un documento, y un pedido toca varios (cada producto y el pedido).
 * Por eso cada reserva o devolución tiene un identificador de operación:
 * - El producto guarda una marca con ese identificador en el mismo cambio que mueve su stock
 *   (`operacionesStock`, ver moverStock). La marca dice si la operación ya pasó por ese producto.
 * - El pedido guarda las reservas confirmadas (`reservas`) y lo que le falta por mover
 *   (`stockPorDevolver`, `stockPorReservar`), en el mismo cambio que mueve su estado.
 * Con eso, repararStock() reconoce lo que quedó a medias y lo termina o lo deshace, una sola vez.
 */
import { Types } from 'mongoose';
import type { Logger } from '../../lib/logger';
import { ErrorHttp } from '../../lib/errores';
import { visibles } from '../catalogo/catalogo.service';
import { ProductoModel } from '../catalogo/producto.model';
import { moverStock, revertirReserva } from '../inventario/inventario.service';
import { hayMargen, margenDe } from '../inventario-externo/inventario-externo';
import { PedidoModel, type IPedido, type IPendienteStock } from './pedido.model';

/** Edad mínima de una operación para darla por abandonada: ninguna solicitud sigue viva después. */
const ABANDONADA_MS = 5 * 60_000;
/** Un pedido se guarda como mucho este tiempo después de empezar a reservar, lejos de ABANDONADA_MS. */
export const MAXIMO_PARA_GUARDAR_MS = 2 * 60_000;
const LOTE = 200;

type Lineas = Pick<IPedido, 'lineas'>['lineas'];
type LineaStock = Pick<Lineas[number], 'productoId' | 'cantidad' | 'nombre'>;
type PedidoStock = Pick<IPedido, 'numero' | 'lineas'> & { _id: unknown };

/** Identificador de una operación: parte con el id del pedido, para encontrarlo desde la marca del producto. */
export const nuevaOperacion = (pedidoId: unknown) => `${String(pedidoId)}.${new Types.ObjectId()}`;
const pedidoDe = (op: string) => op.split('.')[0];

/** Quién mueve el stock y por qué (queda en el historial de inventario de cada producto). */
export interface Origen {
  quien: string;
  motivo: string;
  pedido?: string;
}

export const pendienteDeStock = (pedidoId: unknown, quien: string, motivo: string): IPendienteStock => ({ op: nuevaOperacion(pedidoId), en: new Date(), quien, motivo });

/** Deshace la reserva `op` en los productos por los que haya pasado. */
async function deshacer(op: string, lineas: Pick<LineaStock, 'productoId'>[], origen: Origen) {
  for (const l of lineas) await revertirReserva(l.productoId, op, origen);
}

/**
 * Descuenta el stock de cada línea (queda como venta). Si alguna no alcanza, devuelve lo ya descontado y
 * avisa cuál (409). Devuelve los movimientos, para anotarles el pedido si aún no tiene número.
 */
export async function reservarStock(op: string, lineas: LineaStock[], origen: Origen) {
  const movimientos: unknown[] = [];
  // Siempre en el mismo orden: si dos carros con los mismos productos los pidieran al revés, cada uno
  // guardaría lo que le falta al otro y se rechazarían los dos habiendo stock
  const enOrden = [...lineas].sort((a, b) => (a.productoId < b.productoId ? -1 : 1));
  // Margen de seguridad del inventario del local (tarea 2.5): esas unidades no se venden en línea
  const margenes = hayMargen()
    ? new Map((await ProductoModel.find({ slug: { $in: lineas.map((l) => l.productoId) } }).select('slug sku manual').lean()).map((p) => [p.slug, margenDe(p)]))
    : new Map<string, number>();
  try {
    for (const l of enOrden) {
      const reservar = margenes.get(l.productoId) ?? 0;
      const m = await moverStock({ producto: l.productoId, cantidad: -l.cantidad, tipo: 'venta', ...origen, filtro: visibles, reservar, operacion: op });
      if (m) {
        movimientos.push(m._id);
        continue;
      }
      const p = await ProductoModel.findOne({ slug: l.productoId }).select('stock +operacionesStock').lean();
      // La misma reserva ya había pasado por aquí (se está terminando después de una caída)
      if (p?.operacionesStock?.some((o) => o.op === op)) continue;
      const quedan = Math.max(0, (p?.stock ?? 0) - reservar);
      throw new ErrorHttp(409, `No queda stock suficiente de "${l.nombre}" (quedan ${quedan}).`, { [`items.${l.productoId}`]: `Quedan ${quedan}` });
    }
  } catch (err) {
    const motivo = err instanceof ErrorHttp ? 'Reserva incompleta: faltó stock de otro producto del pedido' : 'Reserva incompleta: falló la base de datos';
    // Si ni esto se puede, repararStock() la deshace más tarde
    await deshacer(op, enOrden, { ...origen, motivo }).catch(() => {});
    throw err;
  }
  return movimientos;
}

/** El pedido no se pudo guardar: devuelve lo que alcanzó a reservar. */
export const anularReserva = (op: string, lineas: LineaStock[], numero?: string) =>
  deshacer(op, lineas, { quien: 'sistema', motivo: 'No se pudo guardar el pedido', ...(numero ? { pedido: numero } : {}) });

/** Devuelve el stock que el pedido tiene por devolver (`stockPorDevolver`). Se puede repetir: cada producto lo recibe una vez. */
export async function completarDevolucion(d: PedidoStock & Pick<IPedido, 'stockPorDevolver'>) {
  const p = d.stockPorDevolver;
  if (!p) return;
  for (const l of d.lineas) await moverStock({ producto: l.productoId, cantidad: l.cantidad, tipo: 'devolucion', quien: p.quien, motivo: p.motivo, pedido: d.numero, operacion: p.op });
  await PedidoModel.updateOne({ _id: d._id, 'stockPorDevolver.op': p.op }, { $unset: { stockPorDevolver: 1 } });
}

/** Vuelve a reservar el stock de un pedido que se pagó después de vencer (`stockPorReservar`). Se puede repetir. */
export async function completarReserva(id: unknown) {
  const d = await PedidoModel.findById(id).lean();
  const p = d?.stockPorReservar;
  if (!d || !p) return;
  // Si la devolución del vencimiento no terminó, primero vuelven esas unidades
  await completarDevolucion(d);
  const sigue = { _id: d._id, 'stockPorReservar.op': p.op };
  try {
    await reservarStock(p.op, d.lineas, { quien: p.quien, motivo: p.motivo, pedido: d.numero });
  } catch (err) {
    // Sin stock lo resuelve la tienda. Otra falla queda pendiente para repararStock()
    if (!(err instanceof ErrorHttp)) throw err;
    await PedidoModel.updateOne(sigue, { $set: { nota: 'Pago recibido después de vencer y ya no queda stock de algún producto: revisar con el cliente.' }, $unset: { stockPorReservar: 1 } });
    return;
  }
  const r = await PedidoModel.updateOne(sigue, { $set: { stockDevuelto: false }, $push: { reservas: p.op }, $unset: { stockPorReservar: 1 } });
  // Lo anularon en el panel mientras se reservaba
  if (!r.matchedCount) await deshacer(p.op, d.lineas, { quien: 'sistema', motivo: 'El pedido se anuló mientras se reservaba', pedido: d.numero });
}

/** Termina lo que un pedido dejó a medias en `campo`. Lo toma antes de empezar, para que dos revisiones no lo hagan a la vez. */
async function retomar(campo: 'stockPorDevolver' | 'stockPorReservar', ahora: Date, limite: Date, completar: (d: PedidoStock & Pick<IPedido, 'stockPorDevolver'>) => Promise<void>) {
  const pendientes = await PedidoModel.find({ [`${campo}.en`]: { $lte: limite } }).select('_id').limit(LOTE).lean();
  let n = 0;
  for (const { _id } of pendientes) {
    const d = await PedidoModel.findOneAndUpdate({ _id, [`${campo}.en`]: { $lte: limite } }, { $set: { [`${campo}.en`]: ahora } }, { returnDocument: 'after' }).lean();
    if (!d) continue;
    await completar(d);
    n++;
  }
  return n;
}

export interface Reparacion {
  /** Reservas sin pedido que volvieron a la venta (una por producto). */
  liberadas: number;
  /** Devoluciones que habían quedado a medias. */
  devoluciones: number;
  /** Reservas de pagos tardíos que habían quedado a medias. */
  reservas: number;
}

/** Termina o deshace los movimientos de stock que quedaron a medias por una caída, y borra las marcas que ya no sirven. */
export async function repararStock(ahora = new Date()): Promise<Reparacion> {
  const limite = new Date(ahora.getTime() - ABANDONADA_MS);
  const devoluciones = await retomar('stockPorDevolver', ahora, limite, completarDevolucion);
  const reservas = await retomar('stockPorReservar', ahora, limite, (d) => completarReserva(d._id));

  let liberadas = 0;
  const productos = await ProductoModel.find({ 'operacionesStock.en': { $lte: limite } }).select('slug +operacionesStock').lean();
  const marcas = productos.flatMap((p) => (p.operacionesStock ?? []).filter((o) => o.en <= limite).map((o) => ({ ...o, slug: p.slug })));
  if (!marcas.length) return { liberadas, devoluciones, reservas };

  const pedidos = await PedidoModel.find({ _id: { $in: [...new Set(marcas.map((m) => pedidoDe(m.op)))] } })
    .select('numero reservas stockPorDevolver stockPorReservar')
    .lean();
  const porId = new Map(pedidos.map((d) => [String(d._id), d]));
  const terminadas = new Set<string>();
  for (const m of marcas) {
    const d = porId.get(pedidoDe(m.op));
    if (d?.stockPorDevolver?.op === m.op || d?.stockPorReservar?.op === m.op) continue; // sigue en curso
    if (m.cantidad > 0 || d?.reservas?.includes(m.op)) {
      terminadas.add(m.op);
      continue;
    }
    if (await revertirReserva(m.slug, m.op, { quien: 'sistema', motivo: 'Reserva sin pedido: la compra se cortó antes de guardarse', ...(d ? { pedido: d.numero } : {}) })) liberadas++;
  }
  if (terminadas.size) {
    const ops = [...terminadas];
    // Sin tocar updatedAt: para la tienda el producto no cambió
    await ProductoModel.updateMany({ 'operacionesStock.op': { $in: ops } }, { $pull: { operacionesStock: { op: { $in: ops } } } }, { timestamps: false });
  }
  return { liberadas, devoluciones, reservas };
}

/** repararStock() para la tarea programada: una falla queda en el log y no detiene el resto del barrido. */
export async function revisarStock(log: Pick<Logger, 'warn' | 'error'>) {
  try {
    const r = await repararStock();
    if (r.liberadas || r.devoluciones || r.reservas) log.warn(r, 'Había movimientos de stock a medias (la API se cortó durante un pedido): quedaron reparados');
  } catch (err) {
    log.error({ err }, 'No se pudieron revisar los movimientos de stock a medias');
  }
}
