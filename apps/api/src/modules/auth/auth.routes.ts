import { Router, type CookieOptions, type Response } from 'express';
import { cambioClaveSchema, loginSchema, permisosDe, recuperarClaveSchema, restablecerClaveSchema, rolDe, type CambioClave } from '@motos360/shared';
import type { Env } from '../../config/env';
import type { Cartero } from '../../lib/correo';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { COOKIE_SESION, exigirSesion } from './auth.middleware';
import { RECUPERACION_MS, cambiarClave, cerrarSesion, firmarSesion, hayAdmins, ingresar, pedirRecuperacion, restablecerClave, verificarSesion } from './auth.service';
import { UsuarioModel } from './usuario.model';

/** Respuesta de /recuperar: siempre la misma, exista o no el correo. */
export const RESPUESTA_RECUPERAR = 'Si el correo es de un usuario del panel, te enviamos un enlace para crear una clave nueva. Revisa tu bandeja (y el spam).';

/** Datos del usuario que el panel necesita para mostrar u ocultar secciones. */
const datosUsuario = (u: { email: string; nombre?: string | null; rol?: unknown }) => {
  const rol = rolDe(u.rol);
  return { email: u.email, nombre: u.nombre ?? '', rol, permisos: permisosDe(rol) };
};

export function rutasAuth(env: Env, limites: Limites, cartero: Cartero) {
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
  const abrirSesion = (res: Response, u: { _id: unknown; email: string; versionSesion?: number | null }) => {
    const token = firmarSesion({ sub: String(u._id), email: u.email, v: u.versionSesion ?? 0 }, env.JWT_SECRET, env.SESION_HORAS);
    res.cookie(COOKIE_SESION, token, { ...cookie, maxAge: env.SESION_HORAS * 3600 * 1000 });
  };
  const tienda = () => (env.TIENDA_URL ?? env.CORS_ORIGINS[0] ?? 'https://motos360.cl').replace(/\/$/, '');

  /** ¿Hay sesión abierta? ¿Ya existe algún usuario del panel? */
  r.get('/sesion', async (req, res) => {
    const configurado = await hayAdmins();
    try {
      const s = await verificarSesion(req.cookies?.[COOKIE_SESION], env.JWT_SECRET);
      const u = await UsuarioModel.findById(s.sub).select('email nombre rol').lean();
      res.json({ autenticado: true, configurado, usuario: datosUsuario(u ?? s) });
    } catch {
      res.json({ autenticado: false, configurado });
    }
  });

  r.post('/login', limites.login, validarBody(loginSchema), async (req, res) => {
    const { email, clave } = req.body as { email: string; clave: string };
    const u = await ingresar(email, clave, req.ip);
    abrirSesion(res, u);
    req.log.info({ usuario: u.email }, 'Ingreso al panel');
    res.json({ autenticado: true, usuario: datosUsuario(u) });
  });

  /** Borra la cookie y además invalida el token en el servidor (hallazgo B2): una copia de la cookie ya no sirve. */
  r.post('/logout', async (req, res) => {
    const s = await cerrarSesion(req.cookies?.[COOKIE_SESION], env.JWT_SECRET);
    if (s) req.log.info({ usuario: s.email }, 'Salida del panel');
    res.clearCookie(COOKIE_SESION, cookie);
    res.json({ autenticado: false });
  });

  /** Cambio de la clave propia (cualquier rol). Cierra las demás sesiones y deja abierta esta. */
  r.post('/clave', limites.login, exigirSesion(env.JWT_SECRET), validarBody(cambioClaveSchema), async (req, res) => {
    const { actual, nueva } = req.body as CambioClave;
    const u = await cambiarClave(req.sesion!.sub, actual, nueva, req.ip);
    abrirSesion(res, u);
    await registrarCambio(req, { accion: 'clave.cambiada', entidad: 'usuario', entidadId: u.email });
    req.log.info({ usuario: u.email }, 'Clave del panel cambiada');
    res.json({ ok: true });
  });

  /**
   * Pide un enlace para crear una clave nueva. Responde lo mismo exista o no el correo, y el correo
   * sale sin hacer esperar la respuesta (así el tiempo tampoco delata qué correos hay).
   */
  r.post('/recuperar', limites.recuperar, validarBody(recuperarClaveSchema), async (req, res) => {
    const { email } = req.body as { email: string };
    const p = await pedirRecuperacion(email);
    if (p) {
      if (!cartero.activo) {
        req.log.warn({ usuario: p.usuario.email }, 'Recuperación de clave pedida, pero no hay SMTP configurado: no se envió el correo');
      } else {
        const enlace = `${tienda()}/admin/recuperar#t=${p.token}`;
        void cartero.enviar({
          para: [p.usuario.email],
          asunto: 'Crear una clave nueva para el panel de Motos 360',
          texto: [
            `Hola${p.usuario.nombre ? ` ${p.usuario.nombre.split(' ')[0]}` : ''},`,
            '',
            'Alguien (ojalá tú) pidió crear una clave nueva para el panel de Motos 360.',
            `Para hacerlo, abre este enlace antes de ${Math.round(RECUPERACION_MS / 60000)} minutos. Sirve una sola vez:`,
            '',
            enlace,
            '',
            'Si no fuiste tú, ignora este correo: tu clave actual sigue igual.',
          ].join('\n'),
        });
        req.log.info({ usuario: p.usuario.email }, 'Enlace de recuperación de clave enviado');
      }
    }
    res.json({ ok: true, mensaje: RESPUESTA_RECUPERAR });
  });

  /** Crea la clave nueva con el enlace del correo. Cierra todas las sesiones abiertas de ese usuario. */
  r.post('/restablecer', limites.recuperar, validarBody(restablecerClaveSchema), async (req, res) => {
    const { token, clave } = req.body as { token: string; clave: string };
    const u = await restablecerClave(token, clave);
    await registrarCambio(req, { accion: 'clave.restablecida', entidad: 'usuario', entidadId: u.email }, { email: u.email, id: u.id });
    req.log.info({ usuario: u.email }, 'Clave del panel restablecida por correo');
    res.json({ ok: true });
  });

  return r;
}
