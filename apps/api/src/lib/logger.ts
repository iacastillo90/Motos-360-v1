import pino, { type DestinationStream } from 'pino';

/** Parámetros de la URL que llevan el enlace privado de un pedido (`?t=`) o lo traen adentro (`vuelta` del pago simulado). */
const PARAMS_PRIVADOS = ['t', 'vuelta'];
const PARAM_PRIVADO = new RegExp(`([?&](?:${PARAMS_PRIVADOS.join('|')})=)[^&#]*`, 'gi');
/** El mismo parámetro dentro de una URL codificada (por ejemplo en `vuelta` o en el Referer). */
const PARAM_PRIVADO_CODIFICADO = /((?:%3F|%26)t%3D)[^&#%]*/gi;

/**
 * Oculta el token privado del pedido en una URL (hallazgo M1 de docs/AUDITORIA-SEGURIDAD.md): quien
 * lee los logs de acceso no debe poder abrir el pedido de un cliente. El enlace que reciben los
 * clientes no cambia; solo lo que queda escrito en el log.
 */
export function ocultarTokenUrl(url: string): string {
  return url.replace(PARAM_PRIVADO, '$1[oculto]').replace(PARAM_PRIVADO_CODIFICADO, '$1[oculto]');
}

interface SolicitudSerializada {
  url?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  [k: string]: unknown;
}

/**
 * Serializador de `req` para pino-http (recibe la solicitud ya serializada por pino): oculta el token
 * en la URL, en la consulta ya leída (`query`) y en el Referer (la página /pedido/… de la tienda lo
 * lleva en su dirección).
 */
export function serializarSolicitud(req: SolicitudSerializada): SolicitudSerializada {
  const s: SolicitudSerializada = { ...req };
  if (typeof s.url === 'string') s.url = ocultarTokenUrl(s.url);
  if (s.query && typeof s.query === 'object') {
    const query = { ...s.query };
    for (const k of PARAMS_PRIVADOS) if (k in query) query[k] = '[oculto]';
    s.query = query;
  }
  if (s.headers && typeof s.headers.referer === 'string') s.headers = { ...s.headers, referer: ocultarTokenUrl(s.headers.referer) };
  return s;
}

/** `destino`: a dónde escribir (las pruebas pasan uno en memoria). Por defecto, la salida estándar. */
export function crearLogger(nivel: string, desarrollo: boolean, destino?: DestinationStream) {
  const opciones: pino.LoggerOptions = {
    level: nivel,
    redact: { paths: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', '*.clave', '*.password', '*.token'], censor: '[oculto]' },
    ...(desarrollo && !destino ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } } : {}),
  };
  return destino ? pino(opciones, destino) : pino(opciones);
}

export type Logger = ReturnType<typeof crearLogger>;
