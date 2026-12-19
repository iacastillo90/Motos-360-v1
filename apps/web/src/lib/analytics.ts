/**
 * Analítica (DEMO): punto único para medir eventos.
 * Hoy no envía nada a ningún servicio. En producción (fase 7) aquí se conecta GA4 o Plausible,
 * solo después de que el visitante acepte cookies de medición.
 */
export type EventoAnalitica = 'compra' | 'agregar_carrito' | 'cotizar_whatsapp' | 'reserva_moto';

export function registrarEvento(nombre: EventoAnalitica, datos: Record<string, unknown> = {}) {
  if (import.meta.env.DEV) console.debug('[analítica demo]', nombre, datos);
}
