/** Leer un pedido: con el enlace privado del cliente o desde el panel. */
import { timingSafeEqual } from 'node:crypto';
import { noEncontrado } from '../../lib/errores';
import { PedidoModel } from './pedido.model';
import { vencerSiCorresponde } from './vencer-pedidos';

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

export async function obtenerAdmin(numero: string) {
  const d = await PedidoModel.findOne({ numero }).select('+token');
  if (!d) throw noEncontrado('Pedido');
  await vencerSiCorresponde(d);
  return d;
}
