import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ErrorHttp, noAutorizado } from '../../lib/errores';
import { UsuarioModel } from './usuario.model';

export const MAX_INTENTOS = 5;
export const BLOQUEO_MS = 15 * 60 * 1000;
const COSTO_BCRYPT = 12;
/** Hash fijo para comparar aunque el correo no exista (así tarda lo mismo y no revela qué correos hay). */
const HASH_FALSO = bcrypt.hashSync('motos360-no-existe', 10);

export interface Sesion {
  sub: string;
  email: string;
  v: number;
}

export const hashClave = (clave: string) => bcrypt.hash(clave, COSTO_BCRYPT);

export async function crearOActualizarAdmin(email: string, clave: string, nombre = '') {
  if (clave.length < 10) throw new Error('La clave debe tener al menos 10 caracteres');
  const claveHash = await hashClave(clave);
  return UsuarioModel.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    { $set: { claveHash, activo: true, intentosFallidos: 0, bloqueadoHasta: null, ...(nombre ? { nombre } : {}) }, $inc: { versionSesion: 1 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
}

export const hayAdmins = async () => (await UsuarioModel.countDocuments({ activo: true })) > 0;

export async function ingresar(email: string, clave: string) {
  const u = await UsuarioModel.findOne({ email }).select('+claveHash');
  if (!u || !u.activo) {
    await bcrypt.compare(clave, HASH_FALSO);
    throw new ErrorHttp(401, 'Correo o clave incorrectos');
  }
  if (u.bloqueadoHasta && u.bloqueadoHasta.getTime() > Date.now()) {
    const min = Math.ceil((u.bloqueadoHasta.getTime() - Date.now()) / 60000);
    throw new ErrorHttp(429, `Demasiados intentos. Espera ${min} minuto${min === 1 ? '' : 's'}.`);
  }
  const ok = await bcrypt.compare(clave, u.claveHash);
  if (!ok) {
    u.intentosFallidos = (u.intentosFallidos ?? 0) + 1;
    if (u.intentosFallidos >= MAX_INTENTOS) {
      u.bloqueadoHasta = new Date(Date.now() + BLOQUEO_MS);
      u.intentosFallidos = 0;
    }
    await u.save();
    throw new ErrorHttp(401, 'Correo o clave incorrectos');
  }
  u.intentosFallidos = 0;
  u.bloqueadoHasta = null;
  u.ultimoIngreso = new Date();
  await u.save();
  return u;
}

export function firmarSesion(s: Sesion, secreto: string, horas: number) {
  return jwt.sign(s, secreto, { expiresIn: Math.round(horas * 3600), algorithm: 'HS256', issuer: 'motos360-api' });
}

/** Revisa la firma y que el usuario siga activo y con la misma versión de sesión. */
export async function verificarSesion(token: string | undefined, secreto: string): Promise<Sesion> {
  if (!token) throw noAutorizado();
  let s: Sesion;
  try {
    s = jwt.verify(token, secreto, { algorithms: ['HS256'], issuer: 'motos360-api' }) as Sesion;
  } catch {
    throw noAutorizado();
  }
  const u = await UsuarioModel.findById(s.sub).select('activo versionSesion').lean();
  if (!u || !u.activo || (u.versionSesion ?? 0) !== s.v) throw noAutorizado();
  return s;
}
