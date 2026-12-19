/** Pedidos → API (POST /v1/pedidos y el estado con el enlace privado del cliente). */
import type { NuevoPedido, PedidoPublico } from '@motos360/shared';
import { pedir } from './api';

export interface PedidoCreado {
  numero: string;
  token: string;
  urlPago: string | null;
  total: number;
}

export const crearPedido = (p: NuevoPedido) => pedir<PedidoCreado>('/v1/pedidos', { method: 'POST', json: p, timeoutMs: 30000 });

export const leerPedido = (numero: string, token: string) =>
  pedir<PedidoPublico>(`/v1/pedidos/${encodeURIComponent(numero)}?t=${encodeURIComponent(token)}`);

/** Al volver de Mercado Pago: la API consulta el pago a Mercado Pago y actualiza el pedido. */
export const verificarPago = (numero: string, token: string, idPago: string) =>
  pedir<PedidoPublico>(`/v1/pedidos/${encodeURIComponent(numero)}/verificar?t=${encodeURIComponent(token)}`, { method: 'POST', json: { idPago }, timeoutMs: 30000 });
