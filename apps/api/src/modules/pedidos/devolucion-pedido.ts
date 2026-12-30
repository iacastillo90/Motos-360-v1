import { NOMBRE_REVERSA, pagoRevertido, formatearPesos, type RegistroDevolucion } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { obtenerAdmin } from './leer-pedido';
import { PedidoModel } from './pedido.model';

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
