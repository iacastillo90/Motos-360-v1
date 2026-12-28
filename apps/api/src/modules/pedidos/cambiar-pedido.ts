/** Cambios de un pedido desde el panel: estado, seguimiento, nota y anulación. */
import { Error as MongooseError } from 'mongoose';
import {
  ESTADOS_QUE_EXIGEN_DOCUMENTO,
  NOMBRE_ESTADO_PEDIDO,
  NOMBRE_REVERSA,
  NOMBRE_TIPO_DOCUMENTO,
  documentoPendiente,
  pagoRevertido,
  SIGUIENTES_ESTADOS,
  siguientesEstados,
  type CambioPedido,
} from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { revisarAnulacion } from './documentos-pedido';
import { obtenerAdmin } from './leer-pedido';
import type { IDocumento } from './pedido.model';
import { completarDevolucion, pendienteDeStock } from './stock-pedidos';
import { venceEnPara } from './vencer-pedidos';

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
  if (c.estado === 'cancelado') {
    // En el mismo cambio que lo anula: un pago que llegue justo después ve el stock devuelto y lo vuelve a reservar
    d.$where = { estado: anterior, stockDevuelto: d.stockDevuelto };
    if (!d.stockDevuelto) d.stockPorDevolver = pendienteDeStock(d._id, por, 'Pedido anulado en el panel');
    d.stockDevuelto = true;
    d.stockPorReservar = undefined;
  }
  try {
    await d.save();
  } catch (err) {
    if (err instanceof MongooseError.DocumentNotFoundError) throw new ErrorHttp(409, 'El pedido cambió mientras lo editabas. Vuelve a abrirlo para ver cómo quedó.', { estado: 'El pedido cambió' });
    throw err;
  }
  // Ya está anulado: si la devolución falla a la mitad, la termina repararStock()
  if (c.estado === 'cancelado') await completarDevolucion(d).catch(() => {});
  return { pedido: d, anterior };
}
