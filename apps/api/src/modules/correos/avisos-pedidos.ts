/**
 * Avisos por correo de los pedidos. Se llaman desde las rutas de pedidos (crearPagos) sin esperar:
 * el cliente nunca espera ni ve un error porque un correo no salió (queda en el registro).
 */
import type { EstadoPedido } from '@motos360/shared';
import type { Cartero } from '../../lib/correo';
import type { Logger } from '../../lib/logger';
import { PedidoModel, type PedidoDoc } from '../pedidos/pedido.model';
import { urlPedido } from '../pedidos/pedidos.service';
import type { CorreoArmado } from './diseno';
import { armar, type IdPlantilla } from './registro';
import { leerDatosTienda, type DatosTienda } from './tienda';

/** Qué correo recibe el cliente cuando el pedido pasa a cada estado (desde el panel o por vencer). */
export const CORREO_POR_ESTADO: Partial<Record<EstadoPedido, Extract<IdPlantilla, 'pedido-preparando' | 'pedido-despachado' | 'pedido-entregado' | 'pedido-anulado'>>> = {
  preparando: 'pedido-preparando',
  despachado: 'pedido-despachado',
  entregado: 'pedido-entregado',
  cancelado: 'pedido-anulado',
};

export interface AvisosPedido {
  /** Pedido recién creado: al cliente, con el enlace para pagar. */
  creado(d: PedidoDoc): void;
  /** Pedido recién pagado: al cliente y a la tienda. */
  pagado(d: PedidoDoc): void;
  /** El pedido cambió de estado: al cliente, si ese estado tiene correo (CORREO_POR_ESTADO). */
  cambio(d: PedidoDoc): void;
}

export interface OpcionesAvisos {
  cartero: Cartero;
  /** Dirección de la tienda (para el enlace privado del pedido y el del panel). */
  tienda: () => string;
  /** Correos de la tienda que reciben el aviso de pedido pagado. */
  avisarA: string[];
  log?: Logger;
}

export function crearAvisosPedido({ cartero, tienda, avisarA, log }: OpcionesAvisos): AvisosPedido {
  /**
   * Enlace privado del pedido. El token no sale en las consultas (select: false): si el documento
   * llega sin él (por ejemplo, después de aplicar un pago), se lee aparte.
   */
  const enlace = async (d: PedidoDoc) => {
    const token = d.token ?? (await PedidoModel.findById(d._id).select('+token').lean())?.token;
    if (!token) throw new Error(`Pedido ${d.numero} sin token`);
    return urlPedido(tienda(), d.numero, token);
  };
  const enviar = async (para: string[], c: CorreoArmado, responderA?: string) => {
    if (para.length) await cartero.enviar({ para, ...c, responderA });
  };
  /** Lee los datos de la tienda y manda; nada de esto puede romper la respuesta al cliente. */
  const enSegundoPlano = (d: PedidoDoc, f: (t: DatosTienda, enlace: string) => unknown) => {
    if (!cartero.activo) return;
    void Promise.all([leerDatosTienda(), enlace(d)])
      .then(([t, e]) => f(t, e))
      .catch((err) => log?.error({ err, numero: d.numero }, 'No se pudo armar el correo del pedido'));
  };

  return {
    creado: (d) => enSegundoPlano(d, (t, e) => enviar([d.cliente.email], armar('pedido-recibido', { pedido: d, enlace: e }, t), t.email)),
    pagado: (d) =>
      enSegundoPlano(d, (t, e) => {
        void enviar([d.cliente.email], armar('pedido-pagado', { pedido: d, enlace: e }, t), t.email);
        const panel = `${tienda().replace(/\/$/, '')}/admin/pedidos/${d.numero}`;
        void enviar(avisarA, armar('pedido-pagado-tienda', { pedido: d, enlacePanel: panel }, t), d.cliente.email);
      }),
    cambio: (d) => {
      const id = CORREO_POR_ESTADO[d.estado];
      if (!id) return;
      enSegundoPlano(d, (t, e) => enviar([d.cliente.email], armar(id, { pedido: d, enlace: e }, t), t.email));
    },
  };
}
