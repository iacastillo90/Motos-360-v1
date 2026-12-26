/**
 * Inventario con movimientos (tarea 4.2).
 *
 * Todo cambio de stock pasa por aquí: se cambia el stock con una sola operación atómica en MongoDB
 * ($inc con la condición "stock >= lo que se resta") y se anota el movimiento con el stock de antes
 * y de después. Así dos mermas o dos compras a la vez nunca dejan el stock negativo.
 *
 * Cada cambio de stock invalida la caché del catálogo público (cache-publica.ts): así lo cubren las
 * ventas, devoluciones, vencimientos y anulaciones de pedidos, los movimientos del panel, la ficha
 * del producto y la sincronización con el sistema del local.
 */
import {
  MOTIVO_AJUSTE_FICHA,
  MOTIVO_STOCK_INICIAL,
  type MovimientoInventario,
  type MovimientoManual,
  type PaginaMovimientos,
  type ProductoStockBajo,
  type TipoMovimiento,
} from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { ProductoModel } from '../catalogo/producto.model';
import { MovimientoModel, type IMovimiento, type MovimientoDoc } from './movimiento.model';

export interface CambioStock {
  /** Slug del producto. */
  producto: string;
  /** Con signo: positivo suma, negativo resta. Nunca 0. */
  cantidad: number;
  tipo: TipoMovimiento;
  quien: string;
  motivo?: string;
  pedido?: string;
  /** Condiciones extra sobre el producto (por ejemplo, que esté visible en la tienda para venderlo). */
  filtro?: Record<string, unknown>;
  /**
   * Al restar: unidades que deben quedar sin vender después del movimiento (el margen de seguridad
   * de la sincronización con el sistema del local, tarea 2.5). Por defecto 0.
   */
  reservar?: number;
  /**
   * Movimientos de pedidos: identificador que queda marcado en el producto en el mismo cambio. La misma
   * operación no se aplica dos veces al mismo producto (ver pedidos/stock-pedidos.ts).
   */
  operacion?: string;
}

/**
 * Anota el movimiento; si no se puede anotar, deshace el cambio de stock para no dejarlo sin registro.
 * `marca`: cómo deshacer también la marca de la operación, en el mismo cambio.
 */
async function anotar(datos: Omit<IMovimiento, 'en'>, marca?: { filtro: Record<string, unknown>; cambio: Record<string, unknown> }) {
  try {
    return await MovimientoModel.create(datos);
  } catch (err) {
    const deshacer = -datos.cantidad;
    await ProductoModel.updateOne(
      { slug: datos.producto, ...(deshacer < 0 ? { stock: { $gte: -deshacer } } : {}), ...marca?.filtro },
      { $inc: { stock: deshacer }, ...marca?.cambio },
    )
      .then(() => invalidarCatalogo())
      .catch(() => {});
    throw err;
  }
}

/**
 * Suma o resta stock de un producto de forma atómica y anota el movimiento.
 * Devuelve null (sin tocar nada) si el producto no existe, no cumple el filtro, no alcanza el stock o la
 * `operacion` ya pasó por él.
 */
export async function moverStock(c: CambioStock): Promise<MovimientoDoc | null> {
  if (!Number.isInteger(c.cantidad) || c.cantidad === 0) throw new Error(`Cantidad de stock no válida: ${c.cantidad}`);
  const condicion = c.cantidad < 0 ? { stock: { $gte: -c.cantidad + Math.max(0, c.reservar ?? 0) } } : {};
  const p = await ProductoModel.findOneAndUpdate(
    { slug: c.producto, ...c.filtro, ...condicion, ...(c.operacion ? { 'operacionesStock.op': { $ne: c.operacion } } : {}) },
    { $inc: { stock: c.cantidad }, ...(c.operacion ? { $push: { operacionesStock: { op: c.operacion, cantidad: c.cantidad, en: new Date() } } } : {}) },
    { returnDocument: 'after', projection: { stock: 1 } },
  ).lean();
  if (!p) return null;
  invalidarCatalogo();
  return anotar(
    {
      producto: c.producto,
      tipo: c.tipo,
      cantidad: c.cantidad,
      stockAntes: p.stock - c.cantidad,
      stockDespues: p.stock,
      quien: c.quien,
      ...(c.motivo ? { motivo: c.motivo } : {}),
      ...(c.pedido ? { pedido: c.pedido } : {}),
    },
    c.operacion ? { filtro: { 'operacionesStock.op': c.operacion }, cambio: { $pull: { operacionesStock: { op: c.operacion } } } } : undefined,
  );
}

/**
 * Deshace la reserva `op` de un producto: devuelve sus unidades y borra la marca en un solo cambio, así nunca
 * se devuelve dos veces. Devuelve null si esa reserva no pasó por el producto o ya se deshizo.
 */
export async function revertirReserva(slug: string, op: string, origen: Pick<CambioStock, 'quien' | 'motivo' | 'pedido'>): Promise<MovimientoDoc | null> {
  const conMarca = { slug, operacionesStock: { $elemMatch: { op, cantidad: { $lt: 0 } } } };
  const antes = await ProductoModel.findOne(conMarca).select('+operacionesStock').lean();
  const marca = antes?.operacionesStock?.find((o) => o.op === op);
  if (!marca) return null;
  const p = await ProductoModel.findOneAndUpdate(
    conMarca,
    { $inc: { stock: -marca.cantidad }, $pull: { operacionesStock: { op } } },
    { returnDocument: 'after', projection: { stock: 1 } },
  ).lean();
  if (!p) return null;
  invalidarCatalogo();
  return anotar(
    { producto: slug, tipo: 'devolucion', cantidad: -marca.cantidad, stockAntes: p.stock + marca.cantidad, stockDespues: p.stock, ...origen },
    { filtro: { 'operacionesStock.op': { $ne: op } }, cambio: { $push: { operacionesStock: marca } } },
  );
}

/** Anota el número de pedido en movimientos hechos antes de tener el número (la reserva del carro). */
export async function asignarPedido(ids: unknown[], pedido: string) {
  if (ids.length) await MovimientoModel.updateMany({ _id: { $in: ids } }, { $set: { pedido } });
}

const vigente = { eliminadoEn: null };

/** Entrada, merma o ajuste registrado a mano desde el panel (permiso inventario.movimientos). */
export async function registrarMovimiento(slug: string, m: MovimientoManual, quien: string) {
  const cantidad = m.tipo === 'merma' ? -m.cantidad : m.cantidad;
  const mov = await moverStock({ producto: slug, cantidad, tipo: m.tipo, motivo: m.motivo, quien, filtro: vigente });
  if (mov) return mov;
  const p = await ProductoModel.findOne({ slug, ...vigente }).select('nombre stock').lean();
  if (!p) throw noEncontrado('Producto');
  const que = m.tipo === 'merma' ? 'La merma' : 'El ajuste';
  throw new ErrorHttp(
    409,
    `${que} de ${Math.abs(cantidad)} unidades es mayor que el stock de "${p.nombre}" (quedan ${p.stock}). El stock no puede quedar negativo.`,
    { cantidad: `Quedan ${p.stock}` },
  );
}

/**
 * Stock escrito a mano en la ficha del producto: se guarda tal cual y queda como ajuste.
 * Se lee el stock anterior en la misma operación, así el movimiento cuadra aunque haya ventas a la vez.
 * Escribir el mismo número que traía el stock de muestra también lo confirma, sin anotar un ajuste.
 * Devuelve null si el stock no cambió.
 */
export async function ajustarDesdeFicha(slug: string, stockNuevo: number, quien: string) {
  const mov = await fijarStock(slug, stockNuevo, quien, MOTIVO_AJUSTE_FICHA);
  if (!mov) await confirmarStockDeMuestra(slug, stockNuevo);
  return mov;
}

/** El stock real resultó ser el mismo número de la muestra: queda confirmado, sin anotar un ajuste. */
export async function confirmarStockDeMuestra(slug: string, stock: number) {
  const r = await ProductoModel.updateOne({ slug, ...vigente, stock, stockDeMuestra: true }, { $set: { stockDeMuestra: false } });
  if (r.modifiedCount) invalidarCatalogo();
}

/**
 * Deja el stock de un producto en un número exacto y lo anota como ajuste (ficha del panel o
 * sincronización con el sistema del local). `filtro` agrega condiciones (por ejemplo, que no sea manual).
 * Es la cuenta real: una reserva que quedó a medias antes de contar ya no se devuelve encima (se borra su marca).
 * Desde aquí el stock deja de ser el de muestra. Devuelve null si el stock no cambió o el producto no cumple el filtro.
 */
export async function fijarStock(slug: string, stockNuevo: number, quien: string, motivo: string, filtro: Record<string, unknown> = {}) {
  const antes = await ProductoModel.findOneAndUpdate(
    { ...filtro, slug, ...vigente, stock: { $ne: stockNuevo } },
    { $set: { stock: stockNuevo, stockDeMuestra: false }, $pull: { operacionesStock: { cantidad: { $lt: 0 } } } },
    { returnDocument: 'before', projection: { stock: 1 } },
  ).lean();
  if (!antes) return null;
  invalidarCatalogo();
  return anotar({
    producto: slug,
    tipo: 'ajuste',
    cantidad: stockNuevo - antes.stock,
    stockAntes: antes.stock,
    stockDespues: stockNuevo,
    motivo,
    quien,
  });
}

/** Primer movimiento de un producto creado en el panel con stock: una entrada desde 0. */
export async function anotarStockInicial(slug: string, stock: number, quien: string) {
  if (stock > 0) await MovimientoModel.create({ producto: slug, tipo: 'entrada', cantidad: stock, stockAntes: 0, stockDespues: stock, motivo: MOTIVO_STOCK_INICIAL, quien });
}

export function aMovimiento(d: IMovimiento & { _id: unknown }): MovimientoInventario {
  return {
    id: String(d._id),
    producto: d.producto,
    tipo: d.tipo,
    cantidad: d.cantidad,
    stockAntes: d.stockAntes,
    stockDespues: d.stockDespues,
    ...(d.motivo ? { motivo: d.motivo } : {}),
    quien: d.quien,
    ...(d.pedido ? { pedido: d.pedido } : {}),
    en: d.en.toISOString(),
  };
}

export const POR_PAGINA = 30;

/** Historial de un producto, lo más nuevo primero. */
export async function listarMovimientos(slug: string, pagina = 1): Promise<PaginaMovimientos> {
  if (!(await ProductoModel.exists({ slug }))) throw noEncontrado('Producto');
  const [total, docs] = await Promise.all([
    MovimientoModel.countDocuments({ producto: slug }),
    MovimientoModel.find({ producto: slug }).sort({ en: -1, _id: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA).lean(),
  ]);
  return { movimientos: docs.map(aMovimiento), total, pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)) };
}

/** Productos con un mínimo definido cuyo stock llegó a él (lo usa el dashboard de la tarea 4.1). */
export async function listarStockBajo(): Promise<ProductoStockBajo[]> {
  const docs = await ProductoModel.find({ ...vigente, stockMinimo: { $gt: 0 }, $expr: { $lte: ['$stock', '$stockMinimo'] } })
    .sort({ stock: 1, nombre: 1 })
    .select('slug nombre sku stock stockMinimo oculto')
    .lean();
  return docs.map((d) => ({
    id: d.slug,
    nombre: d.nombre,
    ...(d.sku ? { sku: d.sku } : {}),
    stock: d.stock,
    stockMinimo: d.stockMinimo,
    oculto: !!d.oculto,
  }));
}
