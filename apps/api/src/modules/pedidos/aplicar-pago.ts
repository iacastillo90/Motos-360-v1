/** Pagos: lo que la pasarela informa de un pago se aplica al pedido (pagado, reembolso, reclamo o contracargo). */
import { NOMBRE_REVERSA, formatearPesos, type EstadoPedido, type SituacionReversa } from '@motos360/shared';
import { informarVenta } from '../inventario-externo/inventario-externo';
import type { EstadoPago } from './pasarela';
import { PedidoModel, type PedidoDoc } from './pedido.model';
import { completarReserva, pendienteDeStock } from './stock-pedidos';
import { camposVencimiento } from './vencer-pedidos';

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
    const vencimiento = await camposVencimiento('pagado');
    const pagar = (stockDevuelto: boolean) =>
      PedidoModel.findOneAndUpdate(
        { _id: d._id, estado: { $in: desde }, 'pago.estado': { $ne: 'approved' }, stockDevuelto },
        {
          ...vencimiento,
          $set: {
            ...('$set' in vencimiento ? vencimiento.$set : {}),
            estado: 'pagado',
            'pago.estado': 'approved',
            'pago.idPago': p.idPago,
            'pago.detalle': p.detalle,
            'pago.pagadoEn': p.pagadoEn ?? new Date(),
            // Pagó después de que el pedido venció: hay que volver a guardar el stock
            ...(stockDevuelto ? { stockPorReservar: pendienteDeStock(d._id, 'sistema', 'Pago recibido después de vencer') } : {}),
          },
          $push: { historial: { estado: 'pagado', en: new Date(), por: 'mercadopago', nota: `Pago ${p.idPago}` } },
        },
        { returnDocument: 'before' },
      );
    // En este orden: un pedido que vence entre las dos pasa a tener el stock devuelto, nunca al revés
    const antes = (await pagar(false)) ?? (await pagar(true));
    if (!antes) {
      const actual = (await PedidoModel.findById(d._id))!;
      // Otro pago aprobado del mismo pedido: el cliente pagó dos veces y hay que devolverle uno
      if (actual.pago.estado === 'approved' && actual.pago.idPago !== p.idPago) {
        const revisar = `Hay un segundo pago aprobado (${p.idPago}) por ${formatearPesos(d.total)}, además del ${actual.pago.idPago}. Revisar en Mercado Pago y devolver el que sobra.`;
        if (await anotarRevision(actual, revisar)) return { pedido: (await PedidoModel.findById(d._id))!, recienPagado: false, revisar };
      }
      return { pedido: (await PedidoModel.findById(d._id))!, recienPagado: false };
    }
    // Si falla, el pago ya quedó registrado y la reserva pendiente la termina repararStock()
    if (antes.stockDevuelto) await completarReserva(d._id).catch(() => {});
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
