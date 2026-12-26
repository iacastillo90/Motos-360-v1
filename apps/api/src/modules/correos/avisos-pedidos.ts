/**
 * Avisos por correo de los pedidos. Se llaman desde las rutas de pedidos (crearPagos) sin esperar:
 * el cliente nunca espera ni ve un error porque un correo no salió (queda en el registro).
 */
import { RESERVA_POR_ESTADO, type EstadoPedido } from '@motos360/shared';
import type { Cartero } from '../../lib/correo';
import type { Logger } from '../../lib/logger';
import { EMAIL_ANONIMO, PedidoModel, type PedidoDoc } from '../pedidos/pedido.model';
import { urlPedido } from '../pedidos/pedidos.service';
import type { CorreoArmado } from './diseno';
import { armar, type IdPlantilla } from './registro';
import { leerDatosTienda, type DatosTienda } from './tienda';
import { puedeRecibirAutomatico } from './tope-destinatario';

/**
 * Qué correo recibe el cliente cuando el pedido pasa a cada estado (desde el panel o por vencer).
 * A `pendiente-pago` solo se llega después de nacer con la cotización del despacho (3.4): el pedido
 * que nace esperando el pago recibe el aviso `creado`.
 */
export const CORREO_POR_ESTADO: Partial<Record<EstadoPedido, Extract<IdPlantilla, 'pedido-cotizado' | 'pedido-preparando' | 'pedido-despachado' | 'pedido-entregado' | 'pedido-anulado'>>> = {
  'pendiente-pago': 'pedido-cotizado',
  preparando: 'pedido-preparando',
  despachado: 'pedido-despachado',
  entregado: 'pedido-entregado',
  cancelado: 'pedido-anulado',
};

/** Lo que lee el cliente cuando su pedido vence sin que alcanzáramos a cotizar el despacho. */
export const MOTIVO_SIN_COTIZAR =
  'No alcanzamos a cotizar el despacho a tiempo. Los productos que guardamos volvieron a la tienda; si todavía los quieres, escríbenos y te ayudamos.';

export interface AvisosPedido {
  /** Pedido recién creado: al cliente, con el enlace para pagar (o, si el despacho está por cotizar, que le enviaremos el costo). */
  creado(d: PedidoDoc): void;
  /** Pedido recién pagado: al cliente y a la tienda. */
  pagado(d: PedidoDoc): void;
  /** Un pago para revisar (reembolso, reclamo, contracargo, segundo pago o monto distinto): a la tienda. */
  revisar(d: PedidoDoc, motivo: string): void;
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
  /**
   * Revisa el tope de correos automáticos por destinatario (hallazgo M5). Por defecto, el de
   * tope-destinatario.ts (en MongoDB); las pruebas pueden pasar otro.
   */
  puedeRecibir?: (email: string) => Promise<boolean>;
}

export function crearAvisosPedido({ cartero, tienda, avisarA, log, puedeRecibir = puedeRecibirAutomatico }: OpcionesAvisos): AvisosPedido {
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
    // Un pedido anonimizado ya no tiene a quién escribirle (por ejemplo, si llega un pago muy atrasado)
    const reales = para.filter((x) => x !== EMAIL_ANONIMO);
    if (reales.length) await cartero.enviar({ para: reales, ...c, responderA: responderA === EMAIL_ANONIMO ? undefined : responderA });
  };
  /**
   * Lee los datos de la tienda y manda; nada de esto puede romper la respuesta al cliente.
   * `automatico`: correo que sale sin que nadie de la tienda revise el pedido (al crearlo o al vencer):
   * cuenta para el tope por destinatario y, pasado el tope, no sale (queda en el registro).
   */
  const enSegundoPlano = (d: PedidoDoc, f: (t: DatosTienda, enlace: string) => unknown, automatico = false) => {
    if (!cartero.activo) return;
    void (automatico ? puedeRecibir(d.cliente.email) : Promise.resolve(true))
      .then(async (puede) => {
        if (!puede) {
          log?.warn({ numero: d.numero }, 'Correo automático del pedido no enviado: el destinatario llegó al tope de 24 horas');
          return;
        }
        const [t, e] = await Promise.all([leerDatosTienda(), enlace(d)]);
        await f(t, e);
      })
      .catch((err) => log?.error({ err, numero: d.numero }, 'No se pudo armar el correo del pedido'));
  };

  return {
    creado: (d) =>
      enSegundoPlano(d, (t, e) =>
        enviar([d.cliente.email], d.estado === 'por-cotizar' ? armar('pedido-por-cotizar', { pedido: d, enlace: e }, t) : armar('pedido-recibido', { pedido: d, enlace: e }, t), t.email),
        true,
      ),
    pagado: (d) =>
      enSegundoPlano(d, (t, e) => {
        void enviar([d.cliente.email], armar('pedido-pagado', { pedido: d, enlace: e }, t), t.email);
        const panel = `${tienda().replace(/\/$/, '')}/admin/pedidos/${d.numero}`;
        void enviar(avisarA, armar('pedido-pagado-tienda', { pedido: d, enlacePanel: panel }, t), d.cliente.email);
      }),
    revisar: (d, motivo) =>
      enSegundoPlano(d, (t) => enviar(avisarA, armar('pedido-revisar-tienda', { pedido: d, motivo, enlacePanel: `${tienda().replace(/\/$/, '')}/admin/pedidos/${d.numero}` }, t))),
    cambio: (d) => {
      const id = CORREO_POR_ESTADO[d.estado];
      if (!id) return;
      // Venció sin cotizar: no es "falta de pago" (lo que dice el correo de anulado por vencimiento)
      const sinCotizar = id === 'pedido-anulado' && d.historial.at(-1)?.nota === RESERVA_POR_ESTADO['por-cotizar']?.motivo;
      // Anulado solo por vencer (sin nadie de la tienda de por medio): cuenta para el tope por destinatario
      const automatico = d.historial.at(-1)?.por === 'sistema';
      enSegundoPlano(
        d,
        (t, e) =>
          enviar(
            [d.cliente.email],
            sinCotizar ? armar('pedido-anulado', { pedido: d, enlace: e, vencido: false, motivo: MOTIVO_SIN_COTIZAR }, t) : armar(id, { pedido: d, enlace: e }, t),
            t.email,
          ),
        automatico,
      );
    },
  };
}
