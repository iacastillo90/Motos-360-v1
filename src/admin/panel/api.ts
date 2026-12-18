/**
 * Cliente de la API PHP del panel (public/api/*.php en Hostinger).
 * La sesión va en una cookie HttpOnly que maneja el servidor; aquí no se guarda ninguna clave.
 */
import { fijarCambios, type CambiosCatalogo, type CambiosItem, type FotoSubida } from '@/data/cambios-servidor';
import { recargarCatalogo } from '@/data/catalogo';

export type TipoItem = 'producto' | 'moto';

export class ErrorApi extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function pedir<T>(url: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'X-Motos360': '1', ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
  } catch {
    throw new ErrorApi('Sin conexión con el servidor. Revisa tu internet.', 0);
  }
  const esJson = (r.headers.get('content-type') ?? '').includes('json');
  const datos = esJson ? await r.json().catch(() => ({})) : {};
  if (!r.ok || !esJson) {
    const msg = (datos as { error?: string }).error
      ?? (r.status === 404 || !esJson ? 'El panel no está disponible aquí (falta la API PHP del hosting).' : 'Algo falló. Intenta de nuevo.');
    throw new ErrorApi(msg, r.status);
  }
  return datos as T;
}

export const estadoSesion = () => pedir<{ autenticado: boolean; configurado: boolean }>('/api/sesion.php');

export const entrar = (clave: string) =>
  pedir<{ autenticado: boolean }>('/api/sesion.php', { method: 'POST', body: JSON.stringify({ accion: 'login', clave }) });

export const salir = () =>
  pedir<{ autenticado: boolean }>('/api/sesion.php', { method: 'POST', body: JSON.stringify({ accion: 'logout' }) });

export const leerCambios = () => pedir<CambiosCatalogo>('/api/cambios.php');

/**
 * Deja el catálogo de esta pestaña con los datos nuevos. No avisa a la tienda para redibujar:
 * eso reinicia las rutas y cerraría el editor. Las otras pestañas toman el cambio al recargar.
 */
function aplicar(datos: CambiosCatalogo) {
  fijarCambios(datos);
  recargarCatalogo();
  return datos;
}

export const guardarCambios = (tipo: TipoItem, id: string, cambios: CambiosItem) =>
  pedir<CambiosCatalogo>('/api/cambios.php', { method: 'POST', body: JSON.stringify({ tipo, id, cambios }) }).then(aplicar);

export const restaurarOriginal = (tipo: TipoItem, id: string) =>
  pedir<CambiosCatalogo>('/api/cambios.php', { method: 'POST', body: JSON.stringify({ tipo, id, restaurar: true }) }).then(aplicar);

export const MAX_FOTO_MB = 5;

export function subirFoto(archivo: File) {
  const fd = new FormData();
  fd.append('foto', archivo);
  return pedir<FotoSubida>('/api/subir-foto.php', { method: 'POST', body: fd });
}
