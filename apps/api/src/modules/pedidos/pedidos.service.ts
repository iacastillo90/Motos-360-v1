/**
 * Pedidos: se arman con los precios y el stock de la base (nunca con los del navegador), guardan el
 * stock mientras el cliente paga, y lo devuelven si el pedido se anula o vence sin pago.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Error as MongooseError } from 'mongoose';
import {
  ESTADOS_QUE_EXIGEN_DOCUMENTO,
  NOMBRE_ESTADO_PEDIDO,
  NOMBRE_REVERSA,
  NOMBRE_TIPO_DOCUMENTO,
  documentoPendiente,
  devolucionPendiente,
  pagoRevertido,
  REVERSAS_SIN_DINERO,
  RESERVA_POR_ESTADO,
  SIGUIENTES_ESTADOS,
  siguientesEstados,
  estadosConReserva,
  formatearPesos,
  topeUnidadesPorLinea,
  vencimientoReserva,
  type CambioPedido,
  type Cotizacion,
  type EstadoPedido,
  type NuevoPedido,
  type PedidoAdmin,
  type PedidoPublico,
  type RegistroDevolucion,
  type RegistroDocumento,
  type SituacionReversa,
} from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { visibles } from '../catalogo/catalogo.service';
import { ProductoModel, stockPorConfirmar } from '../catalogo/producto.model';
import { asignarPedido, moverStock } from '../inventario/inventario.service';
import { hayMargen, informarVenta, margenDe, stockPublicado } from '../inventario-externo/inventario-externo';
import { obtenerSitio } from '../sitio/sitio.service';
import { ContadorModel } from '../solicitudes/solicitud.model';
import { hashIp } from '../solicitudes/solicitudes.service';
import { existePdf } from './documentos-pdf';
import type { EstadoPago, Pasarela } from './pasarela';
import { PedidoModel, type IDocumento, type PedidoDoc } from './pedido.model';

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
    ...(d.cotizacion ? { cotizacion: { costo: d.cotizacion.costo, forma: d.cotizacion.forma, ...(d.cotizacion.nota ? { nota: d.cotizacion.nota } : {}) } } : {}),
    pideFactura: !!d.factura,
    ...(d.estado === 'pendiente-pago' && d.pago.urlPago ? { urlPago: d.pago.urlPago } : {}),
    ...(RESERVA_POR_ESTADO[d.estado] && d.venceEn ? { venceEn: d.venceEn.toISOString() } : {}),
  };
}

/** Pedido para el panel. Con `tiendaUrl` y el token cargado (+token), incluye el enlace privado para copiarlo. */
export function aAdmin(d: PedidoDoc, tiendaUrl?: string): PedidoAdmin {
  const { cotizacion, ...p } = aPublico(d);
  return {
    ...p,
    id: String(d._id),
    // Anonimizado: el panel no ofrece escribir a un correo ni a un teléfono que ya no existen
    cliente: d.anonimizadoEn ? { nombre: d.cliente.nombre, email: '', telefono: '' } : { nombre: d.cliente.nombre, email: d.cliente.email, telefono: d.cliente.telefono, ...(d.cliente.rut ? { rut: d.cliente.rut } : {}) },
    despacho: { ...p.despacho, ...(d.despacho.notas ? { notas: d.despacho.notas } : {}) },
    pago: {
      ...p.pago,
      ...(d.pago.idPago ? { idPago: d.pago.idPago } : {}),
      ...(d.pago.detalle ? { detalle: d.pago.detalle } : {}),
      ...(d.pago.reversa
        ? { reversa: { situacion: d.pago.reversa.situacion, monto: d.pago.reversa.monto, ...(d.pago.reversa.detalle ? { detalle: d.pago.reversa.detalle } : {}), en: d.pago.reversa.en.toISOString() } }
        : {}),
    },
    historial: d.historial.map((h) => ({ estado: h.estado, en: h.en.toISOString(), por: h.por, ...(h.nota ? { nota: h.nota } : {}) })),
    ...(d.nota ? { nota: d.nota } : {}),
    ...(cotizacion && d.cotizacion ? { cotizacion: { ...cotizacion, por: d.cotizacion.por, en: d.cotizacion.en.toISOString() } } : {}),
    ...(d.factura ? { factura: { rut: d.factura.rut, razonSocial: d.factura.razonSocial, giro: d.factura.giro, direccion: d.factura.direccion, comuna: d.factura.comuna, region: d.factura.region } } : {}),
    documentos: (d.documentos ?? []).map((x) => ({
      tipo: x.tipo,
      folio: x.folio,
      fecha: x.fecha,
      ...(x.pdf ? { pdf: x.pdf } : {}),
      ...(x.referencia?.tipo ? { referencia: { tipo: x.referencia.tipo, folio: x.referencia.folio } } : {}),
      registradoPor: x.registradoPor,
      registradoEn: x.registradoEn.toISOString(),
    })),
    ...(() => {
      const falta = documentoPendiente(d);
      return falta ? { documentoPendiente: falta } : {};
    })(),
    ...(tiendaUrl && d.token ? { enlace: urlPedido(tiendaUrl, d.numero, d.token) } : {}),
    ...(d.devolucion
      ? { devolucion: { monto: d.devolucion.monto, fecha: d.devolucion.fecha, ...(d.devolucion.nota ? { nota: d.devolucion.nota } : {}), registradoPor: d.devolucion.registradoPor, registradoEn: d.devolucion.registradoEn.toISOString() } }
      : {}),
    ...(devolucionPendiente(d) ? { devolucionPendiente: true } : {}),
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
    throw new ErrorHttp(429, `Ya tienes ${plural} sin pagar (o con el despacho por cotizar) con este correo. Págalos o espera a que venzan para hacer otro, o escríbenos por WhatsApp.`, {
      'cliente.email': 'Tienes pedidos sin pagar',
    });
  }
  if (porIp >= max) {
    throw new ErrorHttp(429, `Desde tu conexión ya hay ${plural} sin pagar. Págalos o espera a que venzan para hacer otro, o escríbenos por WhatsApp.`);
  }
}

/**
 * Entrega del pedido nuevo: `retiro` o `despacho`. Los `rm` y `regiones` de una tienda con la versión
 * anterior en caché se tratan como despacho (por cotizar); `rm` sin región queda en la RM.
 */
function entregaDe(n: NuevoPedido) {
  const d = n.despacho;
  if (d.tipo === 'retiro') return { tipo: 'retiro' as const, ...(d.notas ? { notas: d.notas } : {}) };
  return {
    tipo: 'despacho' as const,
    direccion: d.direccion,
    comuna: d.comuna,
    region: d.region ?? (d.tipo === 'rm' ? 'Metropolitana de Santiago' : undefined),
    ...(d.notas ? { notas: d.notas } : {}),
  };
}

/**
 * Crea el pedido (checkout mixto, tarea 3.4):
 * - retiro en el local → `pendiente-pago` con el cobro de Mercado Pago listo;
 * - despacho → `por-cotizar`, sin cobro: el stock queda reservado (horasParaCotizar) hasta que la
 *   tienda cotiza el envío (cotizarPedido);
 * - despacho con "envío por pagar en destino" (si la tienda lo ofrece) → `pendiente-pago` por los
 *   productos; el envío se paga al recibir.
 */
export async function crearPedido(n: NuevoPedido, ctx: Contexto) {
  const { contenido: sitio } = await obtenerSitio();
  if (!sitio.tienda.ventaEnLinea) throw new ErrorHttp(403, 'Por ahora los pedidos se hacen por WhatsApp.');
  // Sin pasarela no se reserva stock ni se crea nada (un despacho cotizado también se paga en línea)
  if (ctx.pasarela.nombre === 'ninguna') throw new ErrorHttp(503, 'El pago en línea todavía no está configurado. Escríbenos por WhatsApp para completar tu compra.');
  if (n.despacho.tipo === 'retiro' && !sitio.tienda.retiroEnLocal) throw new ErrorHttp(400, 'El retiro en el local no está disponible.', { 'despacho.tipo': 'Elige un despacho' });
  const porPagarEnDestino = n.despacho.tipo !== 'retiro' && !!n.despacho.porPagarEnDestino;
  if (porPagarEnDestino && !sitio.tienda.envioPorPagarEnDestino) {
    throw new ErrorHttp(400, 'El envío por pagar en destino no está disponible. Te cotizamos el despacho antes de pagar.', { 'despacho.porPagarEnDestino': 'No disponible' });
  }
  const despacho = entregaDe(n);
  // Despacho sin "por pagar": se cotiza antes de cobrar
  const estado: EstadoPedido = despacho.tipo === 'despacho' && !porPagarEnDestino ? 'por-cotizar' : 'pendiente-pago';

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
    if (stockPorConfirmar(p)) throw new ErrorHttp(409, `Hay que consultar la disponibilidad de "${p.nombre}": cotízalo por WhatsApp.`, { [`items.${slug}`]: 'Consultar disponibilidad' });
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
  // El despacho no suma nada al crear el pedido: se cotiza (por-cotizar) o se paga al recibir
  const total = subtotal;

  const reservas = await reservarStock(lineas, { quien: 'cliente', motivo: 'Compra en línea' });
  const numero = await siguienteNumeroPedido();
  await asignarPedido(reservas, numero);
  const token = randomBytes(24).toString('base64url');
  // La reserva vence según la tabla de reservas: horasParaCotizar (por-cotizar) u horasParaPagar (pendiente-pago)
  const venceEn = vencimientoReserva(estado, sitio.tienda);

  let doc: PedidoDoc;
  try {
    doc = await PedidoModel.create({
      numero,
      token,
      estado,
      lineas,
      subtotal,
      costoDespacho: 0,
      despachoPorPagar: porPagarEnDestino,
      total,
      cliente: n.cliente,
      despacho,
      ...(n.factura ? { factura: n.factura } : {}),
      pago: { metodo: 'mercadopago', estado: 'pendiente' },
      venceEn,
      historial: [{ estado, en: new Date(), por: 'cliente' }],
      ipHash,
    });
  } catch (e) {
    await devolverStock(lineas, { quien: 'sistema', motivo: 'No se pudo guardar el pedido', pedido: numero });
    throw e;
  }

  if (estado === 'pendiente-pago') {
    try {
      const cobro = await crearCobroDe(doc, token, ctx, venceEn!);
      doc.pago.preferenciaId = cobro.referencia;
      doc.pago.urlPago = cobro.urlPago;
      await doc.save();
    } catch (e) {
      // Sin cobro no hay pedido: se anula y el stock vuelve
      await anular(doc, 'sistema', 'No se pudo crear el cobro en la pasarela');
      throw e;
    }
  }
  return { pedido: doc, token };
}

/** Cobro en la pasarela por el total del pedido (productos + despacho cotizado). */
function crearCobroDe(d: Pick<PedidoDoc, 'numero' | 'lineas' | 'cliente'>, token: string, ctx: Pick<Contexto, 'pasarela' | 'tiendaUrl'>, venceEn: Date, costoEnvio = 0) {
  return ctx.pasarela.crearCobro({
    numero: d.numero,
    lineas: d.lineas.map((l) => ({ productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precioUnitario: l.precioUnitario, imagen: l.imagen })),
    costoDespacho: costoEnvio,
    cliente: { nombre: d.cliente.nombre, email: d.cliente.email },
    urlVuelta: urlPedido(ctx.tiendaUrl, d.numero, token),
    venceEn,
  });
}

/* ---------- Cotizar el despacho (3.4) ---------- */

/**
 * La tienda cotiza el despacho de un pedido `por-cotizar`: guarda costo, forma de envío y nota, suma
 * el costo al total, crea el cobro en la pasarela y deja el pedido en `pendiente-pago` con el plazo
 * para pagar (horasParaPagar). El correo al cliente lo manda la ruta (CORREO_POR_ESTADO).
 */
export async function cotizarPedido(numero: string, c: Cotizacion, por: string, ctx: Pick<Contexto, 'pasarela' | 'tiendaUrl'>) {
  const d = await obtenerAdmin(numero);
  if (d.estado !== 'por-cotizar') {
    const vencio = d.estado === 'cancelado' && d.historial.at(-1)?.nota === RESERVA_POR_ESTADO['por-cotizar']?.motivo;
    throw new ErrorHttp(
      409,
      vencio
        ? 'Este pedido venció sin cotizar y se anuló: el stock volvió a la venta. Pídele al cliente que haga el pedido de nuevo.'
        : `Este pedido está "${NOMBRE_ESTADO_PEDIDO[d.estado]}": solo se cotiza un pedido por cotizar.`,
      { estado: 'No está por cotizar' },
    );
  }
  if (ctx.pasarela.nombre === 'ninguna') throw new ErrorHttp(503, 'El pago en línea no está configurado: no se puede crear el enlace de pago.');
  const venceEn = (await venceEnPara('pendiente-pago'))!;
  // Primero el cobro: si la pasarela falla, el pedido sigue por cotizar sin cambios
  const cobro = await crearCobroDe(d, d.token, ctx, venceEn, c.costo);
  const ahora = new Date();
  const listo = await PedidoModel.findOneAndUpdate(
    { _id: d._id, estado: 'por-cotizar' },
    {
      $set: {
        estado: 'pendiente-pago',
        costoDespacho: c.costo,
        total: d.subtotal + c.costo,
        cotizacion: { costo: c.costo, forma: c.forma, ...(c.nota ? { nota: c.nota } : {}), por, en: ahora },
        'pago.preferenciaId': cobro.referencia,
        'pago.urlPago': cobro.urlPago,
        venceEn,
      },
      $push: { historial: { estado: 'pendiente-pago', en: ahora, por, nota: `Despacho cotizado: ${c.forma}, ${formatearPesos(c.costo)}` } },
    },
    { returnDocument: 'after' },
  ).select('+token');
  // Venció o lo cotizó otra persona justo antes
  if (!listo) throw new ErrorHttp(409, 'El pedido cambió mientras lo cotizabas. Vuelve a abrirlo.');
  return listo;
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
  /** Algo nuevo que la tienda tiene que revisar (se le avisa por correo una sola vez). */
  revisar?: string;
}

/**
 * Deja en el pedido algo que la tienda tiene que revisar: la nota (el panel la destaca) y una entrada en el
 * historial. Los avisos se repiten: la misma nota se anota una sola vez, aunque después la borren en el panel.
 */
async function anotarRevision(d: PedidoDoc, nota: string): Promise<boolean> {
  const r = await PedidoModel.updateOne(
    { _id: d._id, 'historial.nota': { $ne: nota } },
    {
      $set: { nota: d.nota && d.nota !== nota ? `${nota}\n${d.nota}`.slice(0, 1000) : nota },
      $push: { historial: { estado: d.estado, en: new Date(), por: 'mercadopago', nota } },
    },
  );
  return r.modifiedCount === 1;
}

/** Qué dice la pasarela de un pago que ya se había aprobado (null: sigue aprobado, sin novedad). */
function situacionDe(p: EstadoPago): SituacionReversa | null {
  if (p.estado === 'refunded') return 'reembolso-total';
  // La documentación no aclara a quién se devolvió el dinero en "reimbursed": se pide confirmarlo
  if (p.estado === 'charged_back') return p.detalle === 'reimbursed' ? 'resuelta' : 'contracargo';
  if (p.estado === 'in_mediation') return 'mediacion';
  if (p.estado === 'approved' && p.reembolsado) return p.reembolsado >= p.monto ? 'reembolso-total' : 'reembolso-parcial';
  return null;
}

const QUE_HACER: Record<SituacionReversa, string> = {
  'reembolso-total': 'No lo entregues. Si ya no corresponde, anúlalo en el panel para que el stock vuelva a la venta.',
  'reembolso-parcial': 'El pedido sigue su curso.',
  mediacion: 'El comprador abrió un reclamo: respóndelo en Mercado Pago antes de entregar.',
  contracargo: 'No lo entregues. Presenta la documentación de la venta en Mercado Pago antes del plazo.',
  resuelta: 'Confirma en Mercado Pago que el dinero está en la cuenta antes de seguir.',
};

/**
 * Anota un reembolso, reclamo o contracargo del pago del pedido (3.1c). El pedido no cambia de estado:
 * puede haber salido del local y, con boleta, anularlo exige la nota de crédito. Decide la tienda.
 * Los avisos se repiten y pueden llegar juntos: solo se escribe si nadie anotó otra cosa mientras tanto.
 */
async function anotarReversa(id: unknown, p: EstadoPago): Promise<ResultadoPago> {
  for (let intento = 0; intento < 5; intento++) {
    const d = (await PedidoModel.findById(id))!;
    const antes = d.pago.reversa;
    const abierta = antes?.situacion === 'mediacion' || antes?.situacion === 'contracargo';
    // Un pago que vuelve a estar aprobado cierra el reclamo que estaba abierto
    const situacion = situacionDe(p) ?? (p.estado === 'approved' && abierta ? 'resuelta' : null);
    const monto = situacion === 'resuelta' ? 0 : Math.round(situacion?.startsWith('reembolso') ? (p.reembolsado ?? p.monto) : p.monto);
    const igual = antes?.situacion === situacion && antes?.monto === monto && antes?.detalle === p.detalle;
    // Lo devuelto nunca baja: un monto menor es una respuesta atrasada
    const atrasado = situacion === 'reembolso-parcial' && !!antes?.situacion.startsWith('reembolso') && monto < antes.monto;
    if (!situacion || igual || atrasado) return { pedido: d, recienPagado: false };

    const ahora = new Date();
    const queHacer = situacion === 'contracargo' && p.detalle === 'settled' ? 'Se cerró y el dinero quedó retenido. Confírmalo en Mercado Pago.' : QUE_HACER[situacion];
    const revisar = `${NOMBRE_REVERSA[situacion]}${monto ? ` (${formatearPesos(monto)})` : ''}, pago ${p.idPago}. ${queHacer}`;
    const listo = await PedidoModel.findOneAndUpdate(
      { _id: d._id, 'pago.reversa.en': antes?.en ?? { $exists: false } },
      {
        $set: { 'pago.reversa': { situacion, monto, ...(p.detalle ? { detalle: p.detalle } : {}), en: ahora } },
        $push: { historial: { estado: d.estado, en: ahora, por: 'mercadopago', nota: revisar } },
      },
      { returnDocument: 'after' },
    );
    if (listo) return { pedido: listo, recienPagado: false, revisar };
  }
  // El aviso responde 500 y Mercado Pago lo reintenta
  throw new Error('No se pudo anotar el reembolso o contracargo: demasiados avisos a la vez');
}

/**
 * Aplica lo que la pasarela dice de un pago. Solo un pago aprobado, del mismo pedido, en pesos y por
 * el total exacto deja el pedido como pagado.
 */
export async function aplicarPago(p: EstadoPago): Promise<ResultadoPago | null> {
  const d = await PedidoModel.findOne({ numero: p.numero });
  if (!d) return null;
  const montoOk = p.moneda === 'CLP' && Math.round(p.monto) === d.total;

  // El pago con que se pagó el pedido: solo puede traer un reembolso, un reclamo o un contracargo
  if (d.pago.estado === 'approved' && d.pago.idPago === p.idPago) return anotarReversa(d._id, p);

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
    if (!antes) {
      const actual = (await PedidoModel.findById(d._id))!;
      // Otro pago aprobado del mismo pedido: el cliente pagó dos veces y hay que devolverle uno
      if (actual.pago.estado === 'approved' && actual.pago.idPago !== p.idPago) {
        const revisar = `Hay un segundo pago aprobado (${p.idPago}) por ${formatearPesos(d.total)}, además del ${actual.pago.idPago}. Revisar en Mercado Pago y devolver el que sobra.`;
        if (await anotarRevision(actual, revisar)) return { pedido: (await PedidoModel.findById(d._id))!, recienPagado: false, revisar };
      }
      return { pedido: (await PedidoModel.findById(d._id))!, recienPagado: false };
    }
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
    // El primer aviso que llega puede traer ya un reembolso parcial
    const { pedido, revisar } = await anotarReversa(d._id, p);
    return { pedido, recienPagado: true, revisar };
  }

  if (p.estado === 'approved' && !montoOk) {
    const revisar = `El pago ${p.idPago} (${p.moneda} ${p.monto}) no coincide con el total del pedido. Revisar en Mercado Pago antes de despachar.`;
    const nuevo = await anotarRevision(d, revisar);
    return { pedido: (await PedidoModel.findById(d._id))!, recienPagado: false, ...(nuevo ? { revisar } : {}) };
  }

  // Pendiente, rechazado, etc.: se informa, el pedido sigue esperando el pago hasta que vence. Es una sola
  // operación condicional: si otro aviso aprobó el pago mientras tanto, este no lo pisa.
  const informado = await PedidoModel.findOneAndUpdate(
    { _id: d._id, estado: 'pendiente-pago', 'pago.estado': { $ne: 'approved' } },
    { $set: { 'pago.estado': p.estado, 'pago.idPago': p.idPago, 'pago.detalle': p.detalle } },
    { returnDocument: 'after' },
  );
  return { pedido: informado ?? (await PedidoModel.findById(d._id))!, recienPagado: false };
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

/**
 * Pedidos pagados y anulados sin la devolución registrada ("Devolución pendiente", ver devolucionPendiente
 * de @motos360/shared). Usa el índice { 'pago.estado': 1, estado: 1 }.
 */
export const FILTRO_DEVOLUCION_PENDIENTE = { estado: 'cancelado' as const, 'pago.estado': 'approved', 'pago.reversa.situacion': { $nin: [...REVERSAS_SIN_DINERO] }, devolucion: { $exists: false } };

/** Pedidos pagados, no anulados, sin boleta ni factura (ver documentoPendiente de @motos360/shared). */
export const FILTRO_DOCUMENTO_PENDIENTE = {
  'pago.estado': 'approved',
  estado: { $ne: 'cancelado' as const },
  documentos: { $not: { $elemMatch: { tipo: { $in: ['boleta', 'factura'] } } } },
};

export async function listarAdmin(f: { estado?: EstadoPedido; q?: string; pagina?: number; devolucion?: 'pendiente'; documento?: 'pendiente' }) {
  await liberarVencidos();
  const filtro: Record<string, unknown> = {};
  if (f.estado) filtro.estado = f.estado;
  // "Devolución pendiente" y "Documento pendiente" (enlaces del dashboard 4.1) reemplazan el filtro por estado
  if (f.devolucion === 'pendiente') Object.assign(filtro, FILTRO_DEVOLUCION_PENDIENTE);
  else if (f.documento === 'pendiente') Object.assign(filtro, FILTRO_DOCUMENTO_PENDIENTE);
  if (f.q) {
    const q = f.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filtro.$or = [{ numero: new RegExp(q, 'i') }, { 'cliente.nombre': new RegExp(q, 'i') }, { 'cliente.email': new RegExp(q, 'i') }, { 'lineas.sku': new RegExp(q, 'i') }];
  }
  const pagina = Math.max(1, f.pagina ?? 1);
  const POR_PAGINA = 30;
  const [docs, total, conteo, devolucionesPendientes, documentosSinEmitir] = await Promise.all([
    PedidoModel.find(filtro).sort({ creadoEn: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA),
    PedidoModel.countDocuments(filtro),
    PedidoModel.aggregate<{ _id: EstadoPedido; n: number }>([{ $group: { _id: '$estado', n: { $sum: 1 } } }]),
    PedidoModel.countDocuments(FILTRO_DEVOLUCION_PENDIENTE),
    PedidoModel.countDocuments(FILTRO_DOCUMENTO_PENDIENTE),
  ]);
  return {
    pedidos: docs.map((d) => aAdmin(d)),
    total,
    pagina,
    paginas: Math.max(1, Math.ceil(total / POR_PAGINA)),
    porEstado: Object.fromEntries(conteo.map((c) => [c._id, c.n])) as Partial<Record<EstadoPedido, number>>,
    devolucionesPendientes,
    documentosPendientes: documentosSinEmitir,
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
  let notaCredito: IDocumento | undefined;
  if (c.estado && c.estado !== d.estado) {
    if (!siguientesEstados(d).includes(c.estado)) {
      // 3.1c: la tienda ya no tiene el dinero del pedido
      if (pagoRevertido(d) && SIGUIENTES_ESTADOS[d.estado].includes(c.estado)) {
        throw new ErrorHttp(409, `${NOMBRE_REVERSA[d.pago.reversa!.situacion]}: Mercado Pago informa que la tienda no tiene el dinero de este pedido, así que solo se puede anular.`, { estado: 'Pago devuelto o en contracargo' });
      }
      throw new ErrorHttp(409, `Un pedido "${NOMBRE_ESTADO_PEDIDO[d.estado]}" no puede pasar a "${NOMBRE_ESTADO_PEDIDO[c.estado]}".`, { estado: 'Cambio no permitido' });
    }
    // 3.5A: no sale (ni se entrega) sin su boleta o factura registrada
    const falta = documentoPendiente(d);
    if (falta && ESTADOS_QUE_EXIGEN_DOCUMENTO.includes(c.estado)) {
      const destino = c.estado === 'despachado' ? (d.despacho.tipo === 'retiro' ? 'listo para retirar' : 'despachado') : 'entregado';
      throw new ErrorHttp(409, `Falta la ${NOMBRE_TIPO_DOCUMENTO[falta].toLowerCase()} de este pedido: regístrala (tipo, folio y fecha) antes de marcarlo como ${destino}.`, {
        documento: `Falta la ${NOMBRE_TIPO_DOCUMENTO[falta].toLowerCase()}`,
      });
    }
    if (c.estado === 'despachado' && d.despacho.tipo !== 'retiro' && !(c.seguimiento ?? d.seguimiento)?.codigo) {
      throw new ErrorHttp(400, 'Para marcarlo como despachado escribe la empresa y el código de seguimiento.', { 'seguimiento.codigo': 'Falta el código de seguimiento' });
    }
    if (c.estado === 'cancelado') notaCredito = await revisarAnulacion(d, c, por);
  }
  if (c.notaCredito && !notaCredito) throw new ErrorHttp(409, 'La nota de crédito se registra al anular un pedido pagado.', { notaCredito: 'No corresponde' });
  if (c.seguimiento) d.seguimiento = c.seguimiento;
  if (c.nota !== undefined) d.nota = c.nota || undefined;
  if (notaCredito) d.documentos.push(notaCredito);
  if (c.estado && c.estado !== anterior) {
    d.estado = c.estado;
    d.historial.push({ estado: c.estado, en: new Date(), por, ...(notaCredito ? { nota: `Nota de crédito ${notaCredito.folio}` } : {}) });
    // La reserva se recalcula al cambiar de estado: vence con el plazo del estado nuevo, o deja de vencer
    d.venceEn = await venceEnPara(c.estado);
  }
  // Si un pago u otra persona cambió el estado mientras tanto, no se pisa: se avisa y no se guarda nada
  d.$where = { estado: anterior };
  try {
    await d.save();
  } catch (err) {
    if (err instanceof MongooseError.DocumentNotFoundError) throw new ErrorHttp(409, 'El pedido cambió mientras lo editabas. Vuelve a abrirlo para ver cómo quedó.', { estado: 'El pedido cambió' });
    throw err;
  }
  if (c.estado === 'cancelado' && anterior !== 'cancelado') await devolverStockDe(d._id, por, 'Pedido anulado en el panel');
  return { pedido: d, anterior };
}

/* ---------- Documento tributario manual (3.5A) ---------- */

/** Boletas y facturas del pedido que ninguna nota de crédito anula. */
function documentosVigentes(d: Pick<PedidoDoc, 'documentos'>) {
  const anulados = new Set(d.documentos.filter((x) => x.tipo === 'nota-credito' && x.referencia).map((x) => `${x.referencia!.tipo}:${x.referencia!.folio}`));
  return d.documentos.filter((x) => x.tipo !== 'nota-credito' && !anulados.has(`${x.tipo}:${x.folio}`));
}

const nombreDoc = (x: { tipo: IDocumento['tipo']; folio: number }) => `${NOMBRE_TIPO_DOCUMENTO[x.tipo].toLowerCase()} ${x.folio}`;

/** Revisa un documento nuevo contra los del pedido y lo deja listo para guardar. */
async function documentoNuevo(d: PedidoDoc, r: RegistroDocumento, por: string): Promise<IDocumento> {
  if (d.documentos.some((x) => x.tipo === r.tipo && x.folio === r.folio)) {
    throw new ErrorHttp(409, `La ${nombreDoc(r)} ya está registrada en este pedido.`, { folio: 'Folio repetido' });
  }
  if (r.tipo === 'nota-credito') {
    const ref = r.referencia!;
    if (!documentosVigentes(d).some((x) => x.tipo === ref.tipo && x.folio === ref.folio)) {
      throw new ErrorHttp(409, `La ${nombreDoc(ref)} no está registrada en este pedido (o ya tiene nota de crédito).`, { 'referencia.folio': 'No está en el pedido' });
    }
  } else {
    if (d.pago.estado !== 'approved') throw new ErrorHttp(409, 'La boleta o factura se registra cuando el pedido está pagado.', { tipo: 'El pedido no está pagado' });
    const vigente = documentosVigentes(d)[0];
    if (vigente) throw new ErrorHttp(409, `Este pedido ya tiene su ${nombreDoc(vigente)}. Si hay un error, regístrale una nota de crédito.`, { tipo: 'Ya tiene documento' });
  }
  if (r.pdf && !(await existePdf(r.pdf, d.numero))) throw new ErrorHttp(400, 'El PDF no se encontró: súbelo de nuevo.', { pdf: 'PDF no encontrado' });
  return { ...r, registradoPor: por, registradoEn: new Date() };
}

/**
 * Anular un pedido pagado (3.5A): si tiene una boleta o factura vigente, exige la nota de crédito que la
 * anula; si nunca se registró el documento, pide registrarlo primero (el pago ya ocurrió).
 */
async function revisarAnulacion(d: PedidoDoc, c: CambioPedido, por: string): Promise<IDocumento | undefined> {
  if (d.pago.estado !== 'approved') return undefined;
  const vigentes = documentosVigentes(d);
  if (!vigentes.length) {
    // Sin boleta ni factura emitida no hay nada que anular con nota de crédito: se anula directo
    if (c.notaCredito) throw new ErrorHttp(409, 'Este pedido no tiene boleta ni factura vigente: se anula sin nota de crédito.', { notaCredito: 'No hay documento que anular' });
    return undefined;
  }
  if (!c.notaCredito) {
    throw new ErrorHttp(409, `Para anular un pedido pagado registra la nota de crédito que anula la ${nombreDoc(vigentes[0])}.`, { notaCredito: 'Falta la nota de crédito' });
  }
  return documentoNuevo(d, c.notaCredito, por);
}

/** Registra la boleta, la factura o una nota de crédito emitida en el sistema del local. */
export async function registrarDocumento(numero: string, r: RegistroDocumento, por: string) {
  const d = await obtenerAdmin(numero);
  const doc = await documentoNuevo(d, r, por);
  // Una sola operación: si otra persona registró el mismo documento a la vez, no se duplica
  const listo = await PedidoModel.findOneAndUpdate(
    { _id: d._id, documentos: { $not: { $elemMatch: { tipo: r.tipo, folio: r.folio } } } },
    { $push: { documentos: doc } },
    { returnDocument: 'after' },
  ).select('+token');
  if (!listo) throw new ErrorHttp(409, `La ${nombreDoc(r)} ya está registrada en este pedido.`, { folio: 'Folio repetido' });
  return listo;
}

/** Pedido pagado al que le falta su boleta o factura (para el panel y el dashboard 4.1). */
export interface DocumentoPendiente {
  numero: string;
  estado: EstadoPedido;
  documento: 'boleta' | 'factura';
  cliente: string;
  total: number;
  pagadoEn?: string;
}

/** Pedidos pagados (no anulados) sin boleta ni factura, del pago más antiguo al más nuevo. */
export async function documentosPendientes(limite = 200): Promise<{ total: number; pedidos: DocumentoPendiente[] }> {
  const filtro = FILTRO_DOCUMENTO_PENDIENTE;
  const [docs, total] = await Promise.all([PedidoModel.find(filtro).sort({ 'pago.pagadoEn': 1, creadoEn: 1 }).limit(limite), PedidoModel.countDocuments(filtro)]);
  return {
    total,
    pedidos: docs.map((d) => ({
      numero: d.numero,
      estado: d.estado,
      documento: documentoPendiente(d) ?? 'boleta',
      cliente: d.cliente.nombre,
      total: d.total,
      ...(d.pago.pagadoEn ? { pagadoEn: d.pago.pagadoEn.toISOString() } : {}),
    })),
  };
}

/* ---------- Devolución del dinero de un pedido pagado y anulado (20-dic-2026) ---------- */

/**
 * El dueño registra que devolvió el dinero en Mercado Pago: monto y fecha. Solo para un pedido pagado y
 * anulado que aún no tiene devolución, y por un monto que no pase del total pagado. Una sola operación
 * condicional: si dos personas registran a la vez, solo una queda guardada (la otra recibe 409).
 */
export async function registrarDevolucion(numero: string, r: RegistroDevolucion, por: string) {
  const d = await obtenerAdmin(numero);
  if (d.estado !== 'cancelado' || d.pago.estado !== 'approved') {
    throw new ErrorHttp(409, 'La devolución se registra solo en un pedido pagado y anulado.', { estado: 'No está pagado y anulado' });
  }
  if (pagoRevertido(d)) throw new ErrorHttp(409, `${NOMBRE_REVERSA[d.pago.reversa!.situacion]}: Mercado Pago ya informó que el dinero salió de la tienda, no hay devolución que registrar.`, { monto: 'Ya informada por Mercado Pago' });
  if (d.devolucion) throw new ErrorHttp(409, `Este pedido ya tiene registrada la devolución (${formatearPesos(d.devolucion.monto)} el ${d.devolucion.fecha}).`, { monto: 'Ya registrada' });
  if (r.monto > d.total) {
    throw new ErrorHttp(409, `El monto no puede pasar del total pagado (${formatearPesos(d.total)}).`, { monto: `Máximo ${formatearPesos(d.total)}` });
  }
  const ahora = new Date();
  const listo = await PedidoModel.findOneAndUpdate(
    { _id: d._id, estado: 'cancelado', 'pago.estado': 'approved', devolucion: { $exists: false }, total: { $gte: r.monto } },
    {
      $set: { devolucion: { monto: r.monto, fecha: r.fecha, ...(r.nota ? { nota: r.nota } : {}), registradoPor: por, registradoEn: ahora } },
      $push: { historial: { estado: 'cancelado', en: ahora, por, nota: `Devolución registrada: ${formatearPesos(r.monto)} el ${r.fecha} en Mercado Pago` } },
    },
    { returnDocument: 'after' },
  ).select('+token');
  if (!listo) throw new ErrorHttp(409, 'Otra persona registró la devolución de este pedido justo antes. Vuelve a abrirlo.', { monto: 'Ya registrada' });
  return listo;
}
