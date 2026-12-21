/**
 * Punto único para reportar errores inesperados (tarea 6.6, docs/OBSERVABILIDAD.md).
 *
 * Hoy solo escribe en el log con nivel error. El dueño todavía no eligió herramienta de errores
 * (se propuso Sentry); cuando la apruebe, se conecta aquí sin tocar a quienes llaman:
 *
 * 1. Agregar la dependencia (por ejemplo @sentry/node) en apps/api/package.json.
 * 2. Agregar ERRORES_DSN a config/env.ts (opcional, vacía por defecto) y a .env.example.
 * 3. En server.ts, si hay ERRORES_DSN: inicializar la herramienta y llamar a
 *    `usarDestinoExterno((err, ctx) => Sentry.captureException(err, { tags: { origen: ctx.origen }, extra: ctx }))`.
 *
 * Los errores esperados (validación, 404, permisos) no pasan por aquí: solo lo que no debía pasar.
 */
import type { Logger } from './logger';

export type OrigenError = 'api' | 'proceso' | 'tienda';

/** Datos de contexto que acompañan al error. Nunca datos personales, claves ni tokens. */
export interface ContextoError {
  /** Logger donde se escribe: el de la solicitud (`req.log`, ya trae su id) o el general. */
  log: Pick<Logger, 'error'>;
  origen: OrigenError;
  /** Id de la solicitud (cabecera X-Request-Id) cuando el error ocurrió atendiendo una. */
  idSolicitud?: string;
  /** Texto corto para el log (por defecto, según el origen). */
  mensaje?: string;
  /** Más datos para el log: ruta, versión de la tienda, motivo… */
  extra?: Record<string, unknown>;
}

/** Envía el error a una herramienta externa (Sentry u otra). No configurado por ahora. */
export type DestinoExterno = (err: unknown, contexto: Omit<ContextoError, 'log'>) => void;

let destinoExterno: DestinoExterno | null = null;

/** Conecta (o desconecta, con null) la herramienta externa de errores. Ver el comentario del inicio. */
export function usarDestinoExterno(destino: DestinoExterno | null) {
  destinoExterno = destino;
}

const MENSAJES: Record<OrigenError, string> = {
  api: 'Error no controlado',
  proceso: 'Error no controlado del proceso',
  tienda: 'Error en la tienda (navegador)',
};

/** Registra el error y lo manda a la herramienta externa si hay una. Nunca lanza. */
export function reportarError(err: unknown, contexto: ContextoError) {
  const { log, ...resto } = contexto;
  try {
    log.error({ err, origen: resto.origen, ...(resto.idSolicitud ? { idSolicitud: resto.idSolicitud } : {}), ...resto.extra }, resto.mensaje ?? MENSAJES[resto.origen]);
  } catch {
    // Si el log falla no hay dónde más escribir; lo importante es no tumbar a quien reporta.
  }
  if (!destinoExterno) return;
  try {
    destinoExterno(err, resto);
  } catch (e) {
    try {
      log.error({ err: e }, 'No se pudo enviar el error a la herramienta externa');
    } catch {
      // Igual que arriba: reportar nunca lanza.
    }
  }
}
