import { Router, type CookieOptions } from 'express';
import { loginSchema } from '@motos360/shared';
import type { Env } from '../../config/env';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { COOKIE_SESION } from './auth.middleware';
import { firmarSesion, hayAdmins, ingresar, verificarSesion } from './auth.service';
import { UsuarioModel } from './usuario.model';

export function rutasAuth(env: Env, limites: Limites) {
  const r = Router();
  r.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const cookie: CookieOptions = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
  };

  /** ¿Hay sesión abierta? ¿Ya existe algún usuario del panel? */
  r.get('/sesion', async (req, res) => {
    const configurado = await hayAdmins();
    try {
      const s = await verificarSesion(req.cookies?.[COOKIE_SESION], env.JWT_SECRET);
      const u = await UsuarioModel.findById(s.sub).select('email nombre').lean();
      res.json({ autenticado: true, configurado, usuario: { email: u?.email ?? s.email, nombre: u?.nombre ?? '' } });
    } catch {
      res.json({ autenticado: false, configurado });
    }
  });

  r.post('/login', limites.login, validarBody(loginSchema), async (req, res) => {
    const { email, clave } = req.body as { email: string; clave: string };
    const u = await ingresar(email, clave);
    const token = firmarSesion({ sub: String(u._id), email: u.email, v: u.versionSesion ?? 0 }, env.JWT_SECRET, env.SESION_HORAS);
    res.cookie(COOKIE_SESION, token, { ...cookie, maxAge: env.SESION_HORAS * 3600 * 1000 });
    req.log.info({ usuario: u.email }, 'Ingreso al panel');
    res.json({ autenticado: true, usuario: { email: u.email, nombre: u.nombre ?? '' } });
  });

  r.post('/logout', (_req, res) => {
    res.clearCookie(COOKIE_SESION, cookie);
    res.json({ autenticado: false });
  });

  return r;
}
