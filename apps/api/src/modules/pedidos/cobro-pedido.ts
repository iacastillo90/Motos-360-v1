/** Cobro del pedido en la pasarela de pago. */
import type { Pasarela } from './pasarela';
import type { PedidoDoc } from './pedido.model';
import { urlPedido } from './presentar-pedido';

export interface Contexto {
  pasarela: Pasarela;
  tiendaUrl: string;
  ip?: string;
  /** Pedidos con stock reservado que puede tener a la vez una IP o un correo (PEDIDOS_PENDIENTES_MAX). */
  maxPendientes: number;
}

/** Cobro en la pasarela por el total del pedido (productos + despacho cotizado). */
export function crearCobroDe(d: Pick<PedidoDoc, 'numero' | 'lineas' | 'cliente'>, token: string, ctx: Pick<Contexto, 'pasarela' | 'tiendaUrl'>, venceEn: Date, costoEnvio = 0) {
  return ctx.pasarela.crearCobro({
    numero: d.numero,
    lineas: d.lineas.map((l) => ({ productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precioUnitario: l.precioUnitario, imagen: l.imagen })),
    costoDespacho: costoEnvio,
    cliente: { nombre: d.cliente.nombre, email: d.cliente.email },
    urlVuelta: urlPedido(ctx.tiendaUrl, d.numero, token),
    venceEn,
  });
}
