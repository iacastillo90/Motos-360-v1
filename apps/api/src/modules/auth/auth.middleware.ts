import type { Request, RequestHandler } from 'express';
import { tienePermiso, type Permiso } from '@motos360/shared';
import { prohibido } from '../../lib/errores';
import { verificarSesion, type SesionActiva } from './auth.service';

export const COOKIE_SESION = 'm360_sesion';

declare module 'express-serve-static-core' {
  interface Request {
    sesion?: SesionActiva;
  }
}

/** Solo deja pasar a quien tiene sesión válida del panel (con su rol leído de la base en cada solicitud). */
export const exigirSesion =
  (secreto: string): RequestHandler =>
  async (req, _res, next) => {
    req.sesion = await verificarSesion(req.cookies?.[COOKIE_SESION], secreto);
    next();
  };

export const SIN_PERMISO = 'Tu usuario no tiene permiso para hacer esto.';

/** Middleware que lleva anotado el permiso que exige (las pruebas lo leen para revisar cada ruta). */
export type MiddlewarePermiso = RequestHandler & { permiso: Permiso; condicional?: boolean };

/**
 * Exige un permiso de la lista por rol (packages/shared/src/permisos.ts). Va en cada ruta del panel,
 * detrás de exigirSesion. Responde 403 si el rol de la sesión no lo tiene.
 */
export function exigirPermiso(permiso: Permiso): MiddlewarePermiso {
  const m: RequestHandler = (req, _res, next) => {
    if (!req.sesion || !tienePermiso(req.sesion.rol, permiso)) throw prohibido(SIN_PERMISO);
    next();
  };
  return Object.assign(m, { permiso });
}

/**
 * Exige además un permiso solo cuando la solicitud cumple una condición (por ejemplo, anular un
 * pedido dentro del mismo PATCH que lo prepara o lo despacha).
 */
export function exigirPermisoSi(permiso: Permiso, cuando: (req: Request) => boolean): MiddlewarePermiso {
  const m: RequestHandler = (req, _res, next) => {
    if (cuando(req) && (!req.sesion || !tienePermiso(req.sesion.rol, permiso))) throw prohibido(SIN_PERMISO);
    next();
  };
  return Object.assign(m, { permiso, condicional: true });
}
