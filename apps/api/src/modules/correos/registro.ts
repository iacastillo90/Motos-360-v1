/**
 * Registro de plantillas de correo: id → plantilla.
 *
 * Para agregar un correo nuevo (ver docs/CORREOS.md): crea su plantilla en ./plantillas/ con
 * definirPlantilla() y súmala aquí con un id nuevo. Las demás no se tocan. La vista previa en
 * desarrollo y las pruebas generales de las plantillas la toman sola desde este registro.
 */
import type { CorreoArmado } from './diseno';
import type { Plantilla } from './plantilla';
import { pedidoCotizado, pedidoPorCotizar } from './plantillas/cotizacion';
import { pedidoAnulado, pedidoDespachado, pedidoEntregado, pedidoPagado, pedidoPagadoTienda, pedidoPreparando, pedidoRecibido, pedidoRevisarTienda } from './plantillas/pedidos';
import type { DatosTienda } from './tienda';

export const PLANTILLAS = {
  'pedido-recibido': pedidoRecibido,
  'pedido-pagado': pedidoPagado,
  'pedido-pagado-tienda': pedidoPagadoTienda,
  'pedido-revisar-tienda': pedidoRevisarTienda,
  'pedido-preparando': pedidoPreparando,
  'pedido-despachado': pedidoDespachado,
  'pedido-entregado': pedidoEntregado,
  'pedido-anulado': pedidoAnulado,
  // Despacho cotizado (3.4)
  'pedido-por-cotizar': pedidoPorCotizar,
  'pedido-cotizado': pedidoCotizado,
} satisfies Record<string, Plantilla<any>>;

export type IdPlantilla = keyof typeof PLANTILLAS;
export type DatosDe<K extends IdPlantilla> = Parameters<(typeof PLANTILLAS)[K]['armar']>[0];

export const esIdPlantilla = (id: string): id is IdPlantilla => Object.hasOwn(PLANTILLAS, id);

/** Arma un correo del registro con sus datos y los de la tienda. */
export function armar<K extends IdPlantilla>(id: K, datos: DatosDe<K>, tienda: DatosTienda): CorreoArmado {
  return (PLANTILLAS[id] as Plantilla<DatosDe<K>>).armar(datos, tienda);
}

/** Arma un correo con sus datos de ejemplo (vista previa y pruebas). */
export function armarEjemplo(id: IdPlantilla, tienda: DatosTienda): CorreoArmado {
  const p = PLANTILLAS[id] as Plantilla<unknown>;
  return p.armar(p.ejemplo(), tienda);
}
