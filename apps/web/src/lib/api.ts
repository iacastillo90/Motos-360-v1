/**
 * Cliente de la API de Motos 360 (apps/api).
 *
 * La dirección sale de VITE_API_URL (en producción https://api.motos360.cl, en local http://localhost:4000).
 * La sesión del panel viaja en una cookie HttpOnly que maneja la API; aquí no se guarda ninguna clave.
 */
import type { ErrorRespuesta } from '@motos360/shared';

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export class ErrorApi extends Error {
  constructor(message: string, public status: number, public campos: Record<string, string> = {}) {
    super(message);
  }
}

/** Rutas de fotos subidas al panel (/v1/fotos/...) → dirección completa en la API. Las demás quedan igual. */
export const urlImagen = (src: string) => (src?.startsWith('/v1/') ? `${API_URL}${src}` : src);

type Opciones = RequestInit & {
  json?: unknown;
  timeoutMs?: number;
  /**
   * GET público (catálogo, contenido del sitio): sin cookies ni X-Motos360, así el navegador lo manda
   * como "petición simple" sin preflight OPTIONS. La API no exige el encabezado en GET (middlewares/origen.ts)
   * y esas rutas no leen la sesión. Usa la conexión del <link rel="preconnect" crossorigin> de las páginas dibujadas.
   */
  publico?: boolean;
};

export async function pedir<T>(ruta: string, init: Opciones = {}): Promise<T> {
  const { json, timeoutMs = 15000, headers, publico = false, ...resto } = init;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  let r: Response;
  try {
    r = await fetch(`${API_URL}${ruta}`, {
      ...resto,
      credentials: publico ? 'omit' : 'include',
      signal: init.signal ?? ctrl.signal,
      headers: { ...(publico ? {} : { 'X-Motos360': '1' }), ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : resto.body,
    });
  } catch {
    throw new ErrorApi('No pudimos conectar con el servidor. Revisa tu internet e intenta de nuevo.', 0);
  } finally {
    clearTimeout(t);
  }
  const esJson = (r.headers.get('content-type') ?? '').includes('json');
  const datos = esJson ? await r.json().catch(() => ({})) : {};
  if (!r.ok) {
    const e = datos as Partial<ErrorRespuesta>;
    throw new ErrorApi(e.error ?? 'Algo falló. Intenta de nuevo.', r.status, e.campos ?? {});
  }
  return datos as T;
}
