import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Un X-Request-Id entrante (por ejemplo del proxy del hosting) se respeta solo si es corto y con
 * caracteres seguros: así no se puede meter texto raro en los logs ni en la cabecera de respuesta.
 */
const ID_SEGURO = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Id de cada solicitud (tarea 6.6): lo usa pino-http (`req.id`, en cada línea de `req.log`), se
 * devuelve en la cabecera X-Request-Id y en las respuestas 500, para que el cliente se lo dé al soporte.
 */
export function generarIdSolicitud(req: IncomingMessage, res: ServerResponse): string {
  const entrante = req.headers['x-request-id'];
  const id = typeof entrante === 'string' && ID_SEGURO.test(entrante) ? entrante : randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
}
