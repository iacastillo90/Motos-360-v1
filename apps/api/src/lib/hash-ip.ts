/**
 * Hash de las IP que se guardan o se usan como clave (hallazgo B6 de docs/AUDITORIA-SEGURIDAD.md).
 * Antes era SHA-256 sin sal: como hay pocas IPv4, se podía revertir probándolas todas. Ahora es un
 * HMAC-SHA-256 con IP_HASH_SECRET, que crearApp (app.ts) configura al partir. Fuera de la app (scripts,
 * pruebas que llaman a los servicios directo) se usa el secreto de desarrollo.
 */
import { createHmac } from 'node:crypto';
import { IP_HASH_SECRET_DESARROLLO } from '../config/env';

let secreto = IP_HASH_SECRET_DESARROLLO;

/** Fija el secreto del HMAC (lo llama crearApp con env.IP_HASH_SECRET). */
export function usarSecretoIp(s: string) {
  secreto = s;
}

/** HMAC-SHA-256 en hexadecimal de un texto que contiene una IP. */
export const hmacIp = (texto: string) => createHmac('sha256', secreto).update(texto).digest('hex');
