import type { RequestHandler } from 'express';
import { verificarSesion, type Sesion } from './auth.service';

export const COOKIE_SESION = 'm360_sesion';

declare module 'express-serve-static-core' {
  interface Request {
    sesion?: Sesion;
  }
}

/** Solo deja pasar a quien tiene sesión válida del panel. */
export const exigirAdmin =
  (secreto: string): RequestHandler =>
  async (req, _res, next) => {
    req.sesion = await verificarSesion(req.cookies?.[COOKIE_SESION], secreto);
    next();
  };
