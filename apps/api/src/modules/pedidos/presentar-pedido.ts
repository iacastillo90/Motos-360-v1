/** Cómo se muestra un pedido: lo que ve el cliente con su enlace privado y lo que ve el panel. */
import { documentoPendiente, devolucionPendiente, RESERVA_POR_ESTADO, type PedidoAdmin, type PedidoPublico } from '@motos360/shared';
import type { PedidoDoc } from './pedido.model';

/** Enlace privado del pedido: quien lo tiene ve el estado (llega por correo al cliente). */
export const urlPedido = (tienda: string, numero: string, token: string) => `${tienda.replace(/\/$/, '')}/pedido/${numero}?t=${token}`;

export function aPublico(d: PedidoDoc): PedidoPublico {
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
