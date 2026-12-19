/**
 * Cliente de la API para el panel /admin (rutas /v1/auth y /v1/admin).
 * La sesión va en una cookie HttpOnly que maneja la API; aquí no se guarda ninguna clave.
 */
import type { EdicionItem, EstadoSolicitud, FotoSubida, ItemAdmin, Solicitud, TipoItem, TipoSolicitud } from '@motos360/shared';
import { cargarCatalogo } from '@/data/catalogo';
import { ErrorApi, pedir } from '@/lib/api';

export { ErrorApi };
export type { TipoItem };

export interface EstadoSesion {
  autenticado: boolean;
  configurado: boolean;
  usuario?: { email: string; nombre: string };
}

export const estadoSesion = () => pedir<EstadoSesion>('/v1/auth/sesion');
export const entrar = (email: string, clave: string) => pedir<EstadoSesion>('/v1/auth/login', { method: 'POST', json: { email, clave } });
export const salir = () => pedir<EstadoSesion>('/v1/auth/logout', { method: 'POST', json: {} });

export const listarItems = () => pedir<ItemAdmin[]>('/v1/admin/items');

/** Después de guardar, esta pestaña vuelve a bajar el catálogo para que la vista previa y "Ver en el sitio" muestren lo nuevo. */
const refrescarTienda = <T,>(r: T) => {
  cargarCatalogo().catch(() => {});
  return r;
};

export const guardarItem = (tipo: TipoItem, id: string, edicion: EdicionItem) =>
  pedir<ItemAdmin>(`/v1/admin/items/${tipo}/${id}`, { method: 'PUT', json: edicion }).then(refrescarTienda);

export const restaurarItem = (tipo: TipoItem, id: string) =>
  pedir<ItemAdmin>(`/v1/admin/items/${tipo}/${id}/restaurar`, { method: 'POST', json: {} }).then(refrescarTienda);

export const MAX_FOTO_MB = 5;

export function subirFoto(archivo: File) {
  const fd = new FormData();
  fd.append('foto', archivo);
  return pedir<FotoSubida>('/v1/admin/fotos', { method: 'POST', body: fd, timeoutMs: 60000 });
}

export interface PaginaSolicitudes {
  total: number;
  pagina: number;
  porPagina: number;
  nuevas: number;
  solicitudes: Solicitud[];
}

export function listarSolicitudes(f: { tipo?: TipoSolicitud; estado?: EstadoSolicitud; pagina?: number } = {}) {
  const q = new URLSearchParams();
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.estado) q.set('estado', f.estado);
  if (f.pagina) q.set('pagina', String(f.pagina));
  return pedir<PaginaSolicitudes>(`/v1/admin/solicitudes${q.size ? `?${q}` : ''}`);
}

export const cambiarEstadoSolicitud = (id: string, estado: EstadoSolicitud, nota?: string) =>
  pedir<Solicitud>(`/v1/admin/solicitudes/${id}`, { method: 'PATCH', json: { estado, ...(nota !== undefined ? { nota } : {}) } });
