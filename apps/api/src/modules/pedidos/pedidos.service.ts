/**
 * Pedidos: se arman con los precios y el stock de la base (nunca con los del navegador), guardan el
 * stock mientras el cliente paga, y lo devuelven si el pedido se anula o vence sin pago.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  NOMBRE_ESTADO_PEDIDO,
  RESERVA_POR_ESTADO,
  SIGUIENTES_ESTADOS,
  costoDespacho,
  estadosConReserva,
  topeUnidadesPorLinea,
  vencimientoReserva,
  formatearPesos,
  type CambioPedido,
  type EstadoPedido,
  type NuevoPedido,
  type PedidoAdmin,
  type PedidoPublico,
} from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { visibles } from '../catalogo/catalogo.service';
import { ProductoModel } from '../catalogo/producto.model';
import { asignarPedido, moverStock } from '../inventario/inventario.service';
import { hayMargen, informarVenta, margenDe, stockPublicado } from '../inventario-externo/inventario-externo';
import { obtenerSitio } from '../sitio/sitio.service';
import { ContadorModel } from '../solicitudes/solicitud.model';
import { hashIp } from '../solicitudes/solicitudes.service';
import type { EstadoPago, Pasarela } from './pasarela';
import { PedidoModel, type PedidoDoc } from './pedido.model';

export async function siguienteNumeroPedido(ahora = new Date()) {
  const yymm = `${String(ahora.getFullYear()).slice(2)}${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  const c = await ContadorModel.findOneAndUpdate({ _id: `P-${yymm}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `P-${yymm}-${String(c.seq).padStart(4, '0')}`;
}

/** Enlace privado del pedido: quien lo tiene ve el estado (llega por correo al cliente). */
export const urlPedido = (tienda: string, numero: string, token: string) => `${tienda.replace(/\/$/, '')}/pedido/${numero}?t=${token}`;

function aPublico(d: PedidoDoc): PedidoPublico {
  return {
    numero: d.numero,
    estado: d.estado,
    creadoEn: d.creadoEn.toISOString(),
    lineas: d.lineas.map((l) => ({
      productoId: l.productoId,
      nombre: l.nombre,
      ...(l.sku ? { sku: l.sku } : {}),
      imagen: l.imagen,
      precioUnitario: l.precioUnitario,
      cantidad: l.cantidad,
      subtotal: l.precioUnitario * l.cantidad,
    })),
    subtotal: d.subtotal,
    costoDespacho: d.costoDespacho,
    despachoPorPagar: d.despachoPorPagar,
    total: d.total,
    despacho: { tipo: d.despacho.tipo, direccion: d.despacho.direccion, comuna: d.despacho.comuna, region: d.despacho.region },
    cliente: { nombre: d.cliente.nombre, email: d.cliente.email },
    pago: { metodo: 'mercadopago', estado: d.pago.estado, ...(d.pago.pagadoEn ? { pagadoEn: d.pago.pagadoEn.toISOString() } : {}) },
    ...(d.seguimiento?.codigo ? { seguimiento: { empresa: d.seguimiento.empresa, codigo: d.seguimiento.codigo, ...(d.seguimiento.url ? { url: d.seguimiento.url } : {}) } } : {}),
    ...(d.estado === 'pendiente-pago' && d.pago.urlPago ? { urlPago: d.pago.urlPago } : {}),
    ...(RESERVA_POR_ESTADO[d.estado] && d.venceEn ? { venceEn: d.venceEn.toISOString() } : {}),
  };
}

export function aAdmin(d: PedidoDoc): PedidoAdmin {
  const p = aPublico(d);
  return {
    ...p,
    id: String(d._id),
    cliente: { nombre: d.cliente.nombre, email: d.cliente.email, telefono: d.cliente.telefono, ...(d.cliente.rut ? { rut: d.cliente.rut } : {}) },
    despacho: { ...p.despacho, ...(d.despacho.notas ? { notas: d.despacho.notas } : {}) },
    pago: { ...p.pago, ...(d.pago.idPago ? { idPago: d.pago.idPago } : {}), ...(d.pago.detalle ? { detalle: d.pago.detalle } : {}) },
    historial: d.historial.map((h) => ({ estado: h.estado, en: h.en.toISOString(), por: h.por, ...(h.nota ? { nota: h.nota } : {}) })),
    ...(d.nota ? { nota: d.nota } : {}),
  };
}

/* ---------- Stock ---------- */

/** Quién mueve el stock y por qué (queda en el historial de inventario de cada producto). */
interface Origen {
  quien: string;
  motivo: string;
  pedido?: string;
}

/**
 * Descuenta el stock de cada línea (queda como venta); si alguna no alcanza, devuelve lo ya
 * descontado y avisa cuál. Devuelve los movimientos, para anotarles el pedido si aún no tiene número.
 */
async function reservarStock(lineas: { productoId: string; cantidad: number; nombre: string }[], origen: Origen) {
  const hechas: typeof lineas = [];
  const movimientos: unknown[] = [];
  // Margen de seguridad del inventario del local (tarea 2.5): esas unidades no se venden en línea
  const margenes = hayMargen()
    ? new Map((await ProductoModel.find({ slug: { $in: lineas.map((l) => l.productoId) } }).select('slug sku manual').lean()).map((p) => [p.slug, margenDe(p)]))
    : new Map<string, number>();
  for (const l of lineas) {
    const reservar = margenes.get(l.productoId) ?? 0;
    const m = await moverStock({ producto: l.productoId, cantidad: -l.cantidad, tipo: 'venta', ...origen, filtro: visibles, reservar });
    if (!m) {
      await devolverStock(hechas, { ...origen, motivo: 'Reserva incompleta: faltó stock de otro producto del pedido' });
      const p = await ProductoModel.findOne({ slug: l.productoId }).select('stock').lean();
      const quedan = Math.max(0, (p?.stock ?? 0) - reservar);
      throw new ErrorHttp(409, `No queda stock suficiente de "${l.nombre}" (quedan ${quedan}).`, { [`items.${l.productoId}`]: `Quedan ${quedan}` });
    }
    hechas.push(l);
    movimientos.push(m._id);
  }
  return movimientos;
}

/** Devuelve el stock de cada línea (queda como devolución). */
async function devolverStock(lineas: { productoId: string; cantidad: number }[], origen: Origen) {
  for (const l of lineas) await moverStock({ producto: l.productoId, cantidad: l.cantidad, tipo: 'devolucion', ...origen });
}

/** Devuelve el stock de un pedido una sola vez (aunque dos procesos lo intenten a la vez). */
async function devolverStockDe(id: unknown, quien: string, motivo: string) {
  const d = await PedidoModel.findOneAndUpdate({ _id: id, stockDevuelto: false }, { $set: { stockDevuelto: true } }, { returnDocument: 'after' });
  if (d) await devolverStock(d.lineas, { quien, motivo, pedido: d.numero });
  return !!d;
}

/* ---------- Crear ---------- */

export interface Contexto {
  pasarela: Pasarela;
  tiendaUrl: string;
  ip?: string;
  /** Pedidos con stock reservado que puede tener a la vez una IP o un correo (PEDIDOS_PENDIENTES_MAX). */
  maxPendientes: number;
}

/**
 * Contra el acaparamiento de stock (hallazgo A2): una misma IP o un mismo correo no puede tener más
 * de `max` pedidos con la reserva vigente. Los vencidos no cuentan aunque el barrido no haya pasado.
 */
async function revisarPendientes(email: string, ipHash: string, max: number, ahora = new Date()) {
  const vigentes = { estado: { $in: estadosConReserva() }, venceEn: { $gt: ahora } };
  const [porCorreo, porIp] = await Promise.all([
    PedidoModel.countDocuments({ ...vigentes, 'cliente.email': email }),
    PedidoModel.countDocuments({ ...vigentes, ipHash }),
  ]);
  const plural = max === 1 ? 'un pedido' : `${max} pedidos`;
  if (porCorreo >= max) {
    throw new ErrorHttp(429, `Ya tienes ${plural} esperando el pago con este correo. Págalos o espera a que venzan para hacer otro, o escríbenos por WhatsApp.`, {
      'cliente.email': 'Tienes pedidos sin pagar',
    });
  }
  if (porIp >= max) {
    throw new ErrorHttp(429, `Desde tu conexión ya hay ${plural} esperando el pago. Págalos o espera a que venzan para hacer otro, o escríbenos por WhatsApp.`);
  }
}

export async function crearPedido(n: NuevoPedido, ctx: Contexto) {
  const { contenido: sitio } = await obtenerSitio();
  if (!sitio.tienda.ventaEnLinea) throw new ErrorHttp(403, 'Por ahora los pedidos se hacen por WhatsApp.');
  // Sin pasarela no se reserva stock ni se crea nada
  if (ctx.pasarela.nombre === 'ninguna') throw new ErrorHttp(503, 'El pago en línea todavía no está configurado. Escríbenos por WhatsApp para completar tu compra.');
  if (n.despacho.tipo === 'retiro' && !sitio.tienda.retiroEnLocal) throw new ErrorHttp(400, 'El retiro en el local no está disponible.', { 'despacho.tipo': 'Elige un despacho' });

  const ipHash = hashIp(ctx.ip);
  await revisarPendientes(n.cliente.email, ipHash, ctx.maxPendientes);

  // Una línea por producto (si viene repetido se suma)
  const cantidades = new Map<string, number>();
  for (const i of n.items) cantidades.set(i.productoId, (cantidades.get(i.productoId) ?? 0) + i.cantidad);
  const docs = await ProductoModel.find({ slug: { $in: [...cantidades.keys()] }, ...visibles }).lean();
  const porSlug = new Map(docs.map((d) => [d.slug, d]));

  const lineas = [...cantidades].map(([slug, cantidad]) => {
    const p = porSlug.get(slug);
    if (!p) throw new ErrorHttp(409, 'Uno de los productos del carro ya no está disponible. Revisa el carro.', { [`items.${slug}`]: 'Ya no está disponible' });
    const precio = p.precioOferta && p.precioOferta > 0 && p.precioOferta < p.precio ? p.precioOferta : p.precio;
    if (!(precio > 0)) throw new ErrorHttp(409, `"${p.nombre}" se cotiza por WhatsApp y no se puede comprar en línea.`, { [`items.${slug}`]: 'Precio a consultar' });
    if (cantidad > 20) throw new ErrorHttp(400, 'Máximo 20 unidades por producto.');
    // Tope por línea según el stock a la venta (si no alcanza el stock, lo avisa la reserva con cuántos quedan)
    const disponible = stockPublicado(p);
    const tope = topeUnidadesPorLinea(disponible);
    if (cantidad <= disponible && cantidad > tope) {
      throw new ErrorHttp(409, `Puedes llevar hasta ${tope} unidades de "${p.nombre}" por pedido. Si necesitas más, escríbenos por WhatsApp.`, {
        [`items.${slug}`]: `Máximo ${tope} por pedido`,
      });
    }
    return { productoId: slug, nombre: p.nombre, sku: p.sku, imagen: p.imagenSm || p.imagen, precioUnitario: precio, cantidad };
  });

  const subtotal = lineas.reduce((s, l) => s + l.precioUnitario * l.cantidad, 0);
  const envio = costoDespacho(n.despacho.tipo, subtotal, sitio.tienda, sitio.comercial.envioGratisMinimo);
  const total = subtotal + envio.costo;

  const reservas = await reservarStock(lineas, { quien: 'cliente', motivo: 'Compra en línea' });
  const numero = await siguienteNumeroPedido();
  await asignarPedido(reservas, numero);
  const token = randomBytes(24).toString('base64url');
  // El pedido nace esperando el pago: su reserva vence según la tabla de reservas (horasParaPagar)
  const venceEn = vencimientoReserva('pendiente-pago', sitio.tienda);
  const despacho = n.despacho.tipo === 'retiro' ? { tipo: 'retiro' as const, notas: n.despacho.notas } : n.despacho;

  let doc: PedidoDoc;
  try {
    doc = await PedidoModel.create({
      numero,
      token,
      lineas,
      subtotal,
      costoDespacho: envio.costo,
      despachoPorPagar: envio.porPagar,
      total,
      cliente: n.cliente,
      despacho,
      pago: { metodo: 'mercadopago', estado: 'pendiente' },
      venceEn,
      historial: [{ estado: 'pendiente-pago', en: new Date(), por: 'cliente' }],
      ipHash,
    });
  } catch (e) {
    await devolverStock(lineas, { quien: 'sistema', motivo: 'No se pudo guardar el pedido', pedido: numero });
    throw e;
  }

  try {
    const cobro = await ctx.pasarela.crearCobro({
      numero,
      lineas: lineas.map((l) => ({ ...l, imagen: l.imagen })),
      costoDespacho: envio.costo,
      cliente: n.cliente,
      urlVuelta: urlPedido(ctx.tiendaUrl, numero, token),
      venceEn: venceEn!,
    });
    doc.pago.preferenciaId = cobro.referencia;
    doc.pago.urlPago = cobro.urlPago;
    await doc.save();
  } catch (e) {
    // Sin cobro no hay pedido: se anula y el stock vuelve
    await anular(doc, 'sistema', 'No se pudo crear el cobro en la pasarela');
    throw e;
  }
  return { pedido: doc, token };
}

/* ---------- Leer ---------- */

export async function obtenerConToken(numero: string, token: string) {
  const d = await PedidoModel.findOne({ numero }).select('+token');
  const ok = d && token && (() => {
    const a = Buffer.from(d.token);
    const b = Buffer.from(token);
    return a.length === b.length && timingSafeEqual(a, b);
  })();
  // Mismo mensaje si no existe o si el enlace no corresponde: no se revela qué números existen
  if (!d || !ok) throw noEncontrado('Pedido');
  await vencerSiCorresponde(d);
  return d;
}

export const publico = aPublico;

/* ---------- Pagos ---------- */

export interface ResultadoPago {
  pedido: PedidoDoc;
  /** true si este aviso dejó el pedido como pagado (para mandar los correos una sola vez). */
  recienPagado: boolean;
}

/**
 * Aplica lo que la pasarela dice de un pago. Solo un pago aprobado, del mismo pedido, en pesos y por
 * el total exacto deja el pedido como pagado.
 */
export async function aplicarPago(p: EstadoPago): Promise<ResultadoPago | null> {
  const d = await PedidoModel.findOne({ numero: p.numero });
  if (!d) return null;
  const montoOk = p.moneda === 'CLP' && Math.round(p.monto) === d.total;

  if (p.estado === 'approved' && montoOk) {
    // Solo un aviso pasa el pedido a pagado (los repetidos no hacen nada). Es una sola operación
    // condicional: si el barrido de vencidos anuló el pedido un instante antes, aquí se ve como
    // cancelado con el stock devuelto (`antes`), y se trata como pago tardío.
    const desde: EstadoPedido[] = ['pendiente-pago', 'cancelado'];
    const antes = await PedidoModel.findOneAndUpdate(
      { _id: d._id, estado: { $in: desde }, 'pago.estado': { $ne: 'approved' } },
      {
        $set: { estado: 'pagado', 'pago.estado': 'approved', 'pago.idPago': p.idPago, 'pago.detalle': p.detalle, 'pago.pagadoEn': p.pagadoEn ?? new Date() },
        ...(await camposVencimiento('pagado')),
        $push: { historial: { estado: 'pagado', en: new Date(), por: 'mercadopago', nota: `Pago ${p.idPago}` } },
      },
      { returnDocument: 'before' },
    );
    if (!antes) return { pedido: d, recienPagado: false };
    if (antes.estado === 'cancelado' && antes.stockDevuelto) {
      // Pagó después de que el pedido venció: se intenta volver a guardar el stock
      try {
        await reservarStock(d.lineas, { quien: 'sistema', motivo: 'Pago recibido después de vencer', pedido: d.numero });
        await PedidoModel.updateOne({ _id: d._id }, { $set: { stockDevuelto: false } });
      } catch {
        await PedidoModel.updateOne({ _id: d._id }, { $set: { nota: 'Pago recibido después de vencer y ya no queda stock de algún producto: revisar con el cliente.' } });
      }
    }
    // Si el sistema de inventario del local recibe ventas, se le avisa (si falla, el pedido sigue igual y queda registrado)
    await informarVenta(d);
    return { pedido: (await PedidoModel.findById(d._id))!, recienPagado: true };
  }

  if (p.estado === 'approved' && !montoOk) {
    d.pago.detalle = `Pago ${p.idPago} aprobado por ${p.moneda} ${p.monto}, distinto del total: revisar`;
    d.nota = `El pago ${p.idPago} no coincide con el total del pedido. Revisar en Mercado Pago antes de despachar.`;
    await d.save();
    return { pedido: d, recienPagado: false };
  }

  // Pendiente, rechazado, etc.: se informa, el pedido sigue esperando el pago hasta que vence
  if (d.estado === 'pendiente-pago') {
    d.pago.estado = p.estado;
    d.pago.idPago = p.idPago;
    d.pago.detalle = p.detalle;
    await d.save();
  }
  return { pedido: d, recienPagado: false };
}

/* ---------- Anular y vencer ---------- */

async function anular(d: PedidoDoc, por: string, nota?: string) {
  await PedidoModel.updateOne(
    { _id: d._id, estado: { $nin: ['cancelado', 'entregado', 'despachado'] } },
    { $set: { estado: 'cancelado' }, $unset: { venceEn: 1 }, $push: { historial: { estado: 'cancelado', en: new Date(), por, nota } } },
  );
  await devolverStockDe(d._id, por, nota ?? 'Pedido anulado');
}

/**
 * Cambio de `venceEn` para un pedido que entra a `estado` ahora: si el estado reserva stock (tabla
 * RESERVA_POR_ESTADO de @motos360/shared), vence según su plazo; si no, deja de vencer.
 * Todo cambio de estado de un pedido debe usarlo (o `venceEnPara`).
 */
export async function camposVencimiento(estado: EstadoPedido, desde = new Date()) {
  const venceEn = await venceEnPara(estado, desde);
  return venceEn ? { $set: { venceEn } } : { $unset: { venceEn: 1 as const } };
}

/** Hora en que vence la reserva de un pedido que entra a `estado` en `desde` (undefined si el estado no reserva). */
export async function venceEnPara(estado: EstadoPedido, desde = new Date()) {
  if (!RESERVA_POR_ESTADO[estado]) return undefined;
  const { contenido } = await obtenerSitio();
  return vencimientoReserva(estado, contenido.tienda, desde);
}

/** A quién avisar cuando un pedido vence (lo fija la app con el aviso de cambio de estado al cliente). */
let alVencer: ((d: PedidoDoc) => void) | null = null;
export function avisarAlVencer(fn: ((d: PedidoDoc) => void) | null) {
  alVencer = fn;
}

/**
 * Anula un pedido si sigue en `estado`, ese estado reserva stock y su reserva venció a la hora
 * `ahora`. Es una sola operación condicional: si un pago (o el panel) cambió el estado antes, no
 * hace nada; si dos barridos lo intentan a la vez, solo uno lo anula y devuelve el stock.
 * Devuelve el pedido anulado o null.
 */
async function vencer(id: unknown, estado: EstadoPedido, ahora: Date): Promise<PedidoDoc | null> {
  const regla = RESERVA_POR_ESTADO[estado];
  if (!regla) return null;
  const antes = await PedidoModel.findOneAndUpdate(
    { _id: id, estado, venceEn: { $lte: ahora } },
    {
      // stockDevuelto se marca en la misma operación: un pago que llegue después lo ve y vuelve a reservar
      $set: { estado: 'cancelado', stockDevuelto: true },
      $unset: { venceEn: 1 },
      $push: { historial: { estado: 'cancelado', en: new Date(), por: 'sistema', nota: regla.motivo } },
    },
    { returnDocument: 'before' },
  );
  if (!antes) return null;
  if (!antes.stockDevuelto) await devolverStock(antes.lineas, { quien: 'sistema', motivo: regla.motivo, pedido: antes.numero });
  const d = await PedidoModel.findById(antes._id);
  if (d) {
    try {
      alVencer?.(d);
    } catch {
      // Un aviso que falla no deshace el vencimiento
    }
  }
  return d;
}

/** Al consultar un pedido: si su reserva ya venció, se anula antes de responder. */
async function vencerSiCorresponde(d: PedidoDoc, ahora = new Date()) {
  if (!RESERVA_POR_ESTADO[d.estado] || !d.venceEn || d.venceEn.getTime() > ahora.getTime()) return;
  await vencer(d._id, d.estado, ahora);
  const n = await PedidoModel.findById(d._id);
  if (n) Object.assign(d, n.toObject());
}

const LOTE_VENCIDOS = 200;
let barridoEnCurso: Promise<number> | null = null;

/**
 * Barrido: anula los pedidos cuya reserva venció (en cualquier estado de la tabla de reservas) y
 * devuelve su stock. Devuelve cuántos anuló. Nunca corre dos veces a la vez: si ya hay uno en curso,
 * devuelve ese mismo.
 */
export function liberarVencidos(ahora = new Date()): Promise<number> {
  if (barridoEnCurso) return barridoEnCurso;
  barridoEnCurso = (async () => {
    let anulados = 0;
    // Por lotes, para no cargar miles de pedidos en memoria (como mucho 10 lotes por pasada)
    for (let lote = 0; lote < 10; lote++) {
      const vencidos = await PedidoModel.find({ estado: { $in: estadosConReserva() }, venceEn: { $lte: ahora } })
        .select('_id estado')
        .sort({ venceEn: 1 })
        .limit(LOTE_VENCIDOS)
        .lean();
      for (const v of vencidos) if (await vencer(v._id, v.estado, ahora)) anulados++;
      if (vencidos.length < LOTE_VENCIDOS) break;
    }
    return anulados;
  })().finally(() => {
    barridoEnCurso = null;
  });
  return barridoEnCurso;
}

/* ---------- Panel ---------- */

export async function listarAdmin(f: { estado?: EstadoPedido; q?: string; pagina?: number }) {
  await liberarVencidos();
  const filtro: Record<string, unknown> = {};
  if (f.estado) filtro.estado = f.estado;
  if (f.q) {
    const q = f.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filtro.$or = [{ numero: new RegExp(q, 'i') }, { 'cliente.nombre': new RegExp(q, 'i') }, { 'cliente.email': new RegExp(q, 'i') }];
  }
  const pagina = Math.max(1, f.pagina ?? 1);
  const POR_PAGINA = 30;
  const [docs, total, conteo] = await Promise.all([
    PedidoModel.find(filtro).sort({ creadoEn: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA),
    PedidoModel.countDocuments(filtro),
    PedidoModel.aggregate<{ _id: EstadoPedido; n: number }>([{ $group: { _id: '$estado', n: { $sum: 1 } } }]),
  ]);
  return {
    pedidos: docs.map(aAdmin),
    total,
    pagina,
    paginas: Math.max(1, Math.ceil(total / POR_PAGINA)),
    porEstado: Object.fromEntries(conteo.map((c) => [c._id, c.n])) as Partial<Record<EstadoPedido, number>>,
  };
}

export async function obtenerAdmin(numero: string) {
  const d = await PedidoModel.findOne({ numero }).select('+token');
  if (!d) throw noEncontrado('Pedido');
  await vencerSiCorresponde(d);
  return d;
}

export async function cambiarPedido(numero: string, c: CambioPedido, por: string) {
  const d = await obtenerAdmin(numero);
  const anterior = d.estado;
  if (c.estado && c.estado !== d.estado) {
    if (!SIGUIENTES_ESTADOS[d.estado].includes(c.estado)) {
      throw new ErrorHttp(409, `Un pedido "${NOMBRE_ESTADO_PEDIDO[d.estado]}" no puede pasar a "${NOMBRE_ESTADO_PEDIDO[c.estado]}".`, { estado: 'Cambio no permitido' });
    }
    if (c.estado === 'despachado' && d.despacho.tipo !== 'retiro' && !(c.seguimiento ?? d.seguimiento)?.codigo) {
      throw new ErrorHttp(400, 'Para marcarlo como despachado escribe la empresa y el código de seguimiento.', { 'seguimiento.codigo': 'Falta el código de seguimiento' });
    }
  }
  if (c.seguimiento) d.seguimiento = c.seguimiento;
  if (c.nota !== undefined) d.nota = c.nota || undefined;
  if (c.estado && c.estado !== anterior) {
    d.estado = c.estado;
    d.historial.push({ estado: c.estado, en: new Date(), por });
    // La reserva se recalcula al cambiar de estado: vence con el plazo del estado nuevo, o deja de vencer
    d.venceEn = await venceEnPara(c.estado);
  }
  await d.save();
  if (c.estado === 'cancelado' && anterior !== 'cancelado') await devolverStockDe(d._id, por, 'Pedido anulado en el panel');
  return { pedido: d, anterior };
}

/* ---------- Textos de los correos ---------- */

const lineasTexto = (d: PedidoDoc) => [
  ...d.lineas.map((l) => `- ${l.cantidad} × ${l.nombre}: ${formatearPesos(l.precioUnitario * l.cantidad)}`),
  `Subtotal: ${formatearPesos(d.subtotal)}`,
  `Despacho: ${d.despacho.tipo === 'retiro' ? 'retiro en el local' : d.despachoPorPagar ? 'por pagar al recibir' : d.costoDespacho ? formatearPesos(d.costoDespacho) : 'gratis'}`,
  `Total: ${formatearPesos(d.total)}`,
];

const entregaTexto = (d: PedidoDoc) =>
  d.despacho.tipo === 'retiro' ? 'Retiro en el local' : `${d.despacho.direccion}, ${d.despacho.comuna}${d.despacho.region ? `, ${d.despacho.region}` : ''}`;

export function correoCreado(d: PedidoDoc, enlace: string, tienda: string) {
  return {
    asunto: `Tu pedido ${d.numero} en ${tienda}: falta el pago`,
    texto: [
      `Hola ${d.cliente.nombre.split(' ')[0]},`,
      '',
      `Recibimos tu pedido ${d.numero}. Guardamos los productos mientras pagas${d.venceEn ? `, hasta las ${d.venceEn.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' })}` : ''}.`,
      '',
      ...lineasTexto(d),
      '',
      `Para pagar o ver el estado de tu pedido: ${enlace}`,
      '',
      `Si ya pagaste, no tienes que hacer nada: te escribimos cuando se confirme.`,
    ].join('\n'),
  };
}

export function correoPagadoCliente(d: PedidoDoc, enlace: string, tienda: string) {
  return {
    asunto: `Pago recibido: pedido ${d.numero}`,
    texto: [
      `Hola ${d.cliente.nombre.split(' ')[0]},`,
      '',
      `Recibimos el pago de tu pedido ${d.numero}. Ahora lo preparamos.`,
      '',
      ...lineasTexto(d),
      `Entrega: ${entregaTexto(d)}`,
      '',
      `Puedes ver el estado aquí: ${enlace}`,
      '',
      tienda,
    ].join('\n'),
  };
}

export function correoPagadoDueno(d: PedidoDoc) {
  return {
    asunto: `Pedido pagado ${d.numero}: ${formatearPesos(d.total)}`,
    texto: [
      `${d.cliente.nombre} · ${d.cliente.email} · ${d.cliente.telefono}${d.cliente.rut ? ` · RUT ${d.cliente.rut}` : ''}`,
      `Entrega: ${entregaTexto(d)}${d.despacho.notas ? ` (${d.despacho.notas})` : ''}`,
      '',
      ...lineasTexto(d),
      '',
      `Pago Mercado Pago: ${d.pago.idPago ?? ''}`,
      ...(d.nota ? ['', `Ojo: ${d.nota}`] : []),
      '',
      'Revísalo en el panel → Pedidos.',
    ].join('\n'),
  };
}

export function correoCambioEstado(d: PedidoDoc, enlace: string) {
  const s = d.seguimiento;
  const cuerpo: Record<string, string[]> = {
    preparando: ['Estamos preparando tu pedido.'],
    despachado: [
      d.despacho.tipo === 'retiro' ? 'Tu pedido está listo para retirar en el local.' : 'Tu pedido va en camino.',
      ...(s?.codigo ? [`${s.empresa} · código de seguimiento ${s.codigo}${s.url ? ` (${s.url})` : ''}`] : []),
    ],
    entregado: ['Tu pedido figura como entregado. ¡Gracias por tu compra!'],
    cancelado: ['Tu pedido fue anulado. Si ya habías pagado, te contactamos para la devolución.'],
  };
  const lineas = cuerpo[d.estado];
  if (!lineas) return null;
  return {
    asunto: `Pedido ${d.numero}: ${NOMBRE_ESTADO_PEDIDO[d.estado].toLowerCase()}`,
    texto: [`Hola ${d.cliente.nombre.split(' ')[0]},`, '', ...lineas, '', `Estado del pedido: ${enlace}`].join('\n'),
  };
}
