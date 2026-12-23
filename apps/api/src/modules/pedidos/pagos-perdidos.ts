import type { Logger } from '../../lib/logger';
import { PedidoModel } from './pedido.model';
import type { Pagos } from './pedidos.routes';
import { aplicarPago } from './pedidos.service';

const MINUTO = 60_000;
/** Antes de esto lo normal es que llegue el aviso de Mercado Pago o que el cliente vuelva a la tienda. */
const EDAD_MINIMA = 5 * MINUTO;
/** Un pedido anulado sin pagar se sigue mirando estos días: el pago pudo aprobarse justo antes de vencer. */
const DIAS_ANULADOS = 3;
const MAXIMO_POR_PASADA = 200;
/** Con tantas consultas fallidas seguidas, Mercado Pago está caído: se sigue en la próxima pasada. */
const FALLAS_SEGUIDAS = 3;

/**
 * Busca en Mercado Pago los pagos de los pedidos con cobro creado y sin pagar, por si el aviso se perdió y el
 * cliente no volvió a la tienda (caso 25 de docs/MERCADOPAGO.md). Lo que encuentra pasa por `aplicarPago`, con
 * las mismas reglas que un aviso. Devuelve cuántos pedidos quedaron pagados.
 */
export async function buscarPagosPerdidos(
  { pasarela, avisar }: Pick<Pagos, 'pasarela' | 'avisar'>,
  log: Logger,
  { anulados = true, ahora = new Date() }: { anulados?: boolean; ahora?: Date } = {},
): Promise<number> {
  if (pasarela.nombre === 'ninguna') return 0;
  const sinPagar = { 'pago.preferenciaId': { $exists: true }, 'pago.estado': { $ne: 'approved' } };
  const buscar = (filtro: Record<string, unknown>, orden: Record<string, 1 | -1>) =>
    PedidoModel.find({ ...sinPagar, ...filtro }).select('numero').sort(orden).limit(MAXIMO_POR_PASADA).lean();
  const pedidos = [
    // Primero los que están por vencer
    ...(await buscar({ estado: 'pendiente-pago', creadoEn: { $lte: new Date(ahora.getTime() - EDAD_MINIMA) } }, { venceEn: 1 })),
    ...(anulados ? await buscar({ estado: 'cancelado', actualizadoEn: { $gte: new Date(ahora.getTime() - DIAS_ANULADOS * 24 * 60 * MINUTO) } }, { creadoEn: -1 }) : []),
  ];

  let recuperados = 0;
  let fallas = 0;
  for (const { numero } of pedidos) {
    try {
      for (const p of await pasarela.buscarPagos(numero)) {
        if (p.numero !== numero) continue;
        const r = await aplicarPago(p);
        if (r?.recienPagado) {
          recuperados++;
          log.warn({ numero, idPago: p.idPago }, 'Pago encontrado sin aviso de Mercado Pago: pedido pagado');
          avisar.pagado(r.pedido);
        }
        if (r?.revisar) avisar.revisar(r.pedido, r.revisar);
      }
      fallas = 0;
    } catch (err) {
      log.error({ err, numero }, 'No se pudieron buscar los pagos del pedido en Mercado Pago');
      if (++fallas >= FALLAS_SEGUIDAS) break;
    }
  }
  return recuperados;
}

/**
 * Pasada previa a cada barrido de vencidos: los pedidos sin pagar se miran siempre y los anulados, una vez
 * por hora. Una falla no detiene el barrido.
 */
export function crearBusquedaDePagos(pagos: Pick<Pagos, 'pasarela' | 'avisar'>, log: Logger): () => Promise<void> {
  let ultimaDeAnulados = 0;
  return async () => {
    const anulados = Date.now() - ultimaDeAnulados >= 60 * MINUTO;
    if (anulados) ultimaDeAnulados = Date.now();
    try {
      await buscarPagosPerdidos(pagos, log, { anulados });
    } catch (err) {
      log.error({ err }, 'No se pudieron buscar pagos sin aviso');
    }
  };
}
