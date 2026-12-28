import { NOMBRE_ESTADO_PEDIDO, RESERVA_POR_ESTADO, formatearPesos, type Cotizacion } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { crearCobroDe, type Contexto } from './cobro-pedido';
import { obtenerAdmin } from './leer-pedido';
import { PedidoModel } from './pedido.model';
import { venceEnPara } from './vencer-pedidos';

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
