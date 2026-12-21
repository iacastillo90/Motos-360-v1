import type { EventEmitter } from 'node:events';
import type { Logger } from './logger';
import { reportarError } from './reportar-error';

export interface PasosCierre {
  log: Pick<Logger, 'info' | 'error'>;
  /** Tareas programadas que hay que detener (vencimientos, sincronización…). */
  detener: () => void;
  /** Deja de aceptar conexiones y espera las que están en curso. Sin servidor (aún no partió), no hace nada. */
  cerrarServidor: () => Promise<void>;
  desconectarMongo: () => Promise<unknown>;
  salir: (codigo: number) => void;
  /** Si el cierre se atasca, sale igual pasado este tiempo. */
  esperaMaxMs?: number;
}

/**
 * Cierre ordenado de la API: detiene las tareas, cierra el servidor HTTP y MongoDB y sale con el
 * código pedido (1 = falla, para que el hosting la reinicie). Solo corre una vez aunque lleguen
 * varias señales o errores seguidos.
 */
export function crearCierre(p: PasosCierre) {
  let cerrando = false;
  return (motivo: string, codigo: number) => {
    if (cerrando) return;
    cerrando = true;
    p.log.info({ codigo }, `${motivo}: cerrando`);
    setTimeout(() => p.salir(1), p.esperaMaxMs ?? 10_000).unref();
    (async () => {
      try {
        p.detener();
        await p.cerrarServidor();
        await p.desconectarMongo();
      } catch (err) {
        p.log.error({ err }, 'El cierre ordenado falló');
        return p.salir(1);
      }
      p.salir(codigo);
    })();
  };
}

/**
 * Manejadores del proceso (6.6):
 * - unhandledRejection: se reporta y la API sigue (es una promesa olvidada, no deja el proceso roto);
 * - uncaughtException: se reporta y se cierra de forma ordenada con código 1 (el estado ya no es confiable);
 * - SIGTERM y SIGINT (el hosting o Ctrl+C): cierre ordenado con código 0.
 */
export function manejarProceso(proc: EventEmitter, log: Pick<Logger, 'error'>, cerrar: (motivo: string, codigo: number) => void) {
  proc.on('unhandledRejection', (razon: unknown) => {
    reportarError(razon, { log, origen: 'proceso', mensaje: 'Promesa rechazada sin manejar', extra: { motivo: 'unhandledRejection' } });
  });
  proc.on('uncaughtException', (err: unknown) => {
    reportarError(err, { log, origen: 'proceso', mensaje: 'Excepción no capturada: la API se reinicia', extra: { motivo: 'uncaughtException' } });
    cerrar('uncaughtException', 1);
  });
  proc.on('SIGTERM', () => cerrar('SIGTERM', 0));
  proc.on('SIGINT', () => cerrar('SIGINT', 0));
}
