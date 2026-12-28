/**
 * Crear un pedido: se arma con los precios y el stock de la base (nunca con los del navegador) y guarda el
 * stock mientras el cliente paga.
 */
import { randomBytes } from 'node:crypto';
import { mongo, Types } from 'mongoose';
import { estadosConReserva, topeUnidadesPorLinea, vencimientoReserva, type EstadoPedido, type NuevoPedido } from '@motos360/shared';
import { enFila } from '../../lib/en-fila';
import { ErrorHttp } from '../../lib/errores';
import { visibles } from '../catalogo/catalogo.service';
import { ProductoModel, stockPorConfirmar } from '../catalogo/producto.model';
import { asignarPedido } from '../inventario/inventario.service';
import { stockPublicado } from '../inventario-externo/inventario-externo';
import { obtenerSitio } from '../sitio/sitio.service';
import { ContadorModel } from '../solicitudes/solicitud.model';
import { hashIp } from '../solicitudes/solicitudes.service';
import { crearCobroDe, type Contexto } from './cobro-pedido';
import { nuevaOperacion } from './operacion-stock';
import { PedidoModel, type PedidoDoc } from './pedido.model';
import { anularReserva, MAXIMO_PARA_GUARDAR_MS, reservarStock } from './stock-pedidos';
import { anular } from './vencer-pedidos';

export async function siguienteNumeroPedido(ahora = new Date()) {
  const yymm = `${String(ahora.getFullYear()).slice(2)}${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  const c = await ContadorModel.findOneAndUpdate({ _id: `P-${yymm}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `P-${yymm}-${String(c.seq).padStart(4, '0')}`;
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
  const ipHash = hashIp(ctx.ip);
  // De a uno por cliente hasta que el pedido queda guardado: varios a la vez pasarían todos el tope de pendientes
  const { doc, token } = await enFila([`correo:${n.cliente.email}`, `ip:${ipHash}`], () => guardarPedido(n, ipHash, ctx));

  if (doc.estado === 'pendiente-pago') {
    try {
      const cobro = await crearCobroDe(doc, token, ctx, doc.venceEn!);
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

/** Revisa el pedido, reserva su stock y lo guarda (sin el cobro). */
async function guardarPedido(n: NuevoPedido, ipHash: string, ctx: Contexto) {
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

  // Si la API se cae entre la reserva y el pedido guardado, repararStock() encuentra la reserva sin pedido y la devuelve
  const _id = new Types.ObjectId();
  const reserva = nuevaOperacion(_id);
  const inicio = Date.now();
  const movimientos = await reservarStock(reserva, lineas, { quien: 'cliente', motivo: 'Compra en línea' });
  const token = randomBytes(24).toString('base64url');
  // La reserva vence según la tabla de reservas: horasParaCotizar (por-cotizar) u horasParaPagar (pendiente-pago)
  const venceEn = vencimientoReserva(estado, sitio.tienda);

  let doc: PedidoDoc;
  let numero: string | undefined;
  try {
    numero = await siguienteNumeroPedido();
    await asignarPedido(movimientos, numero);
    if (Date.now() - inicio > MAXIMO_PARA_GUARDAR_MS) throw new ErrorHttp(503, 'La tienda está respondiendo lento y no pudimos guardar tu pedido. Intenta de nuevo.');
    doc = await PedidoModel.create({
      _id,
      reservas: [reserva],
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
      ...(n.conAsistente ? { conAsistente: true } : {}),
      venceEn,
      historial: [{ estado, en: new Date(), por: 'cliente' }],
      ipHash,
    });
  } catch (e) {
    // Si se cortó la conexión con la base, el pedido pudo quedar guardado igual: devolver el stock ahora lo
    // vendería dos veces. En ese caso lo decide repararStock(), cuando ya se sabe si el pedido existe
    if (!(e instanceof mongo.MongoError) || e instanceof mongo.MongoServerError) await anularReserva(reserva, lineas, numero);
    throw e;
  }
  return { doc, token };
}
