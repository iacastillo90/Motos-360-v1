/**
 * Reservas de stock de los pedidos (tarea 3.2).
 *
 * Un pedido descuenta el stock al crearse. Mientras está en un estado "con reserva" (hoy, solo
 * `pendiente-pago`), ese stock queda guardado hasta una hora de vencimiento (`venceEn` en el pedido).
 * Si llega esa hora y el pedido sigue en el mismo estado, se anula y el stock vuelve a la venta.
 *
 * La tabla RESERVA_POR_ESTADO dice qué estados reservan y de qué plazo de la tienda (contenido del
 * sitio, sección `tienda`) sale su duración. La API fija `venceEn` cada vez que el pedido entra a un
 * estado y lo borra si el estado nuevo no reserva. Para que un estado nuevo reserve stock y venza
 * con su propio plazo basta una línea en la tabla (y su plazo en PlazoTienda y MAX_HORAS_POR_PLAZO).
 *
 * Hoy reservan `pendiente-pago` (horasParaPagar, máximo 24) y, desde la 3.4, `por-cotizar`
 * (horasParaCotizar, máximo 72): un despacho por cotizar guarda el stock mientras la tienda cotiza.
 */
import { MAX_UNIDADES_POR_PRODUCTO } from './limites-pedido';
import type { EstadoPedido } from './pedidos';
import type { Sitio } from './sitio';

/** El plazo para pagar no puede pasar de 24 horas (hallazgo A2 de la auditoría: acaparamiento de stock). */
export const MAX_HORAS_RESERVA = 24;

/** El plazo para cotizar un despacho no puede pasar de 72 horas (3.4). */
export const MAX_HORAS_COTIZAR = 72;

/** Plazos de la sección `tienda` del sitio, en horas, que puede usar una reserva. */
export type PlazoTienda = 'horasParaPagar' | 'horasParaCotizar';

/** Tope de cada plazo, en horas (un contenido guardado con un valor mayor no alarga la reserva). */
export const MAX_HORAS_POR_PLAZO: Record<PlazoTienda, number> = {
  horasParaPagar: MAX_HORAS_RESERVA,
  horasParaCotizar: MAX_HORAS_COTIZAR,
};

export interface ReglaReserva {
  /** De qué campo de la tienda sale el plazo, en horas. */
  plazo: PlazoTienda;
  /** Nota del historial cuando el pedido vence en este estado. */
  motivo: string;
}

/** Estados que guardan stock y de dónde sale su plazo. Un estado que no está aquí no vence. */
export const RESERVA_POR_ESTADO: Partial<Record<EstadoPedido, ReglaReserva>> = {
  'por-cotizar': { plazo: 'horasParaCotizar', motivo: 'Venció sin cotizar' },
  'pendiente-pago': { plazo: 'horasParaPagar', motivo: 'Venció sin pago' },
};

/** Estados que hoy reservan stock (se lee la tabla cada vez, no se guarda una copia). */
export const estadosConReserva = () => Object.keys(RESERVA_POR_ESTADO) as EstadoPedido[];

/** Plazos de la tienda que lee una reserva (los que faltan valen 1 hora). */
export type PlazosTienda = Partial<Pick<Sitio['tienda'], PlazoTienda>>;

/** Horas de reserva de un estado según la configuración de la tienda (entre 1 y el tope de su plazo), o null si no reserva. */
export function horasDeReserva(estado: EstadoPedido, tienda: PlazosTienda): number | null {
  const regla = RESERVA_POR_ESTADO[estado];
  if (!regla) return null;
  const horas = Number(tienda[regla.plazo]);
  // Un contenido guardado antes del tope (o dañado) no alarga la reserva
  return Math.min(MAX_HORAS_POR_PLAZO[regla.plazo], Math.max(1, Number.isFinite(horas) ? horas : 1));
}

/** Hora en que vence la reserva de un pedido que entra a `estado` en `desde`, o undefined si ese estado no reserva. */
export function vencimientoReserva(estado: EstadoPedido, tienda: PlazosTienda, desde = new Date()): Date | undefined {
  const horas = horasDeReserva(estado, tienda);
  return horas === null ? undefined : new Date(desde.getTime() + horas * 3600_000);
}

/** Máximo de pedidos con stock reservado (sin pagar) a la vez por conexión (IP) o por correo. */
export const MAX_PEDIDOS_PENDIENTES = 2;

/** Unidades que un pedido siempre puede llevar de un producto, si hay stock (sobre eso, hasta la mitad). */
export const MIN_TOPE_POR_LINEA = 3;

/**
 * Cuántas unidades de un producto puede reservar un pedido según el stock que hay a la venta: hasta
 * 3 siempre (si las hay); con más stock, hasta la mitad (redondeando hacia arriba), y nunca más de
 * MAX_UNIDADES_POR_PRODUCTO (20). Así un pedido sin pagar no deja sin stock a un producto con
 * varias unidades. Ej.: 1 → 1, 3 → 3, 5 → 3, 10 → 5, 100 → 20.
 */
export function topeUnidadesPorLinea(disponible: number, maximo = MAX_UNIDADES_POR_PRODUCTO): number {
  const d = Math.max(0, Math.floor(disponible));
  return Math.min(d, maximo, Math.max(MIN_TOPE_POR_LINEA, Math.ceil(d / 2)));
}
