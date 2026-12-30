/**
 * Detecta un proxy delante de la API con TRUST_PROXY=0 en producción (hallazgo M6 de
 * docs/AUDITORIA-SEGURIDAD.md). En ese caso Express ve la IP del proxy en todas las solicitudes y
 * todos los clientes comparten los límites por IP: uno solo podría dejar a los demás sin poder
 * entrar al panel o comprar. La primera solicitud que llega con X-Forwarded-For deja un error claro
 * en el log (una sola vez por proceso de la app, para no llenarlo).
 */
import type { RequestHandler } from 'express';
import type { Env } from '../config/env';
import type { Logger } from '../lib/logger';

export const MENSAJE_PROXY_SIN_CONFIGURAR =
  'La API está detrás de un proxy (llegó X-Forwarded-For) pero TRUST_PROXY=0: todos los clientes comparten la IP del proxy y los límites por IP. Pon TRUST_PROXY=1 (o la cantidad de proxies) y reinicia.';

export function avisarProxySinConfigurar(env: Pick<Env, 'NODE_ENV' | 'TRUST_PROXY'>, log: Pick<Logger, 'error'>): RequestHandler {
  let avisado = env.NODE_ENV !== 'production' || env.TRUST_PROXY !== 0;
  return (req, _res, next) => {
    if (!avisado && req.headers['x-forwarded-for']) {
      avisado = true;
      log.error({ ipVista: req.ip }, MENSAJE_PROXY_SIN_CONFIGURAR);
    }
    next();
  };
}
