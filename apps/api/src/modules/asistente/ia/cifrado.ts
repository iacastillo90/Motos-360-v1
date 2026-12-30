/**
 * Cifrado de los tokens de IA que el dueño guarda en el panel (tarea 9.3). AES-256-GCM con una llave
 * derivada de IA_CLAVE_CIFRADO (variable de entorno del hosting): quien tenga solo la base o un respaldo no
 * puede leer los tokens. El proveedor va como dato autenticado, así un token no se puede mover a otro.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const derivar = (clave: string) => Buffer.from(hkdfSync('sha256', clave, 'motos360', 'tokens-ia-v1', 32));

/** "v1.<iv>.<etiqueta>.<texto cifrado>", en base64url. */
export function cifrar(texto: string, clave: string, contexto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', derivar(clave), iv);
  c.setAAD(Buffer.from(contexto));
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', ...[iv, c.getAuthTag(), datos].map((b) => b.toString('base64url'))].join('.');
}

/** null si la llave maestra cambió o el dato fue alterado. */
export function descifrar(dato: string, clave: string, contexto: string): string | null {
  const [version, iv, etiqueta, datos] = dato.split('.');
  if (version !== 'v1' || !iv || !etiqueta || !datos) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', derivar(clave), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
    d.setAAD(Buffer.from(contexto));
    d.setAuthTag(Buffer.from(etiqueta, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(datos, 'base64url')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
