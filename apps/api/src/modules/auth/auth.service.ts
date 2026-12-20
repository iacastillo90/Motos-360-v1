import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MIN_LARGO_CLAVE, rolDe, type Rol } from '@motos360/shared';
import { ErrorHttp, noAutorizado } from '../../lib/errores';
import { UsuarioModel } from './usuario.model';

export const MAX_INTENTOS = 5;
export const BLOQUEO_MS = 15 * 60 * 1000;
const COSTO_BCRYPT = 12;
/** El enlace para crear una clave nueva vale una hora y sirve una sola vez. */
export const RECUPERACION_MS = 60 * 60 * 1000;
/** Hash fijo para comparar aunque el correo no exista (así tarda lo mismo y no revela qué correos hay). */
const HASH_FALSO = bcrypt.hashSync('motos360-no-existe', 10);

/** Lo que va firmado en la cookie. El rol no va aquí: se lee de la base en cada solicitud. */
export interface Sesion {
  sub: string;
  email: string;
  v: number;
}

export interface SesionActiva extends Sesion {
  rol: Rol;
}

export const hashClave = (clave: string) => bcrypt.hash(clave, COSTO_BCRYPT);

/**
 * Crea un usuario del panel o le cambia la clave si ya existe (cierra sus sesiones abiertas).
 * Un usuario nuevo queda como dueño, salvo que se indique otro rol; a uno existente no se le cambia el rol.
 */
export async function crearOActualizarAdmin(email: string, clave: string, nombre = '', rolNuevo: Rol = 'dueno') {
  if (clave.length < MIN_LARGO_CLAVE) throw new Error(`La clave debe tener al menos ${MIN_LARGO_CLAVE} caracteres`);
  const claveHash = await hashClave(clave);
  return UsuarioModel.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    {
      $set: { claveHash, activo: true, intentosFallidos: 0, bloqueadoHasta: null, recuperacionHash: null, recuperacionVence: null, ...(nombre ? { nombre } : {}) },
      $setOnInsert: { rol: rolNuevo },
      $inc: { versionSesion: 1 },
    },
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

/** Revisa la firma y que el usuario siga activo y con la misma versión de sesión. Devuelve su rol actual. */
export async function verificarSesion(token: string | undefined, secreto: string): Promise<SesionActiva> {
  if (!token) throw noAutorizado();
  let s: Sesion;
  try {
    s = jwt.verify(token, secreto, { algorithms: ['HS256'], issuer: 'motos360-api' }) as Sesion;
  } catch {
    throw noAutorizado();
  }
  const u = await UsuarioModel.findById(s.sub).select('activo versionSesion rol email').lean();
  if (!u || !u.activo || (u.versionSesion ?? 0) !== s.v) throw noAutorizado();
  return { sub: s.sub, email: u.email, v: s.v, rol: rolDe(u.rol) };
}

/**
 * Cambia la clave de quien tiene la sesión abierta. Revisa la clave actual (cuenta como intento
 * fallido si no calza) y sube la versión de sesión: las demás sesiones se cierran.
 */
export async function cambiarClave(id: string, actual: string, nueva: string) {
  const u = await UsuarioModel.findById(id).select('+claveHash');
  if (!u || !u.activo) throw noAutorizado();
  if (!(await bcrypt.compare(actual, u.claveHash))) {
    u.intentosFallidos = (u.intentosFallidos ?? 0) + 1;
    if (u.intentosFallidos >= MAX_INTENTOS) {
      u.bloqueadoHasta = new Date(Date.now() + BLOQUEO_MS);
      u.intentosFallidos = 0;
    }
    await u.save();
    throw new ErrorHttp(400, 'La clave actual no es correcta', { actual: 'La clave actual no es correcta' });
  }
  u.claveHash = await hashClave(nueva);
  u.intentosFallidos = 0;
  u.versionSesion = (u.versionSesion ?? 0) + 1;
  u.recuperacionHash = null;
  u.recuperacionVence = null;
  await u.save();
  return u;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Prepara la recuperación de clave: si el correo es de un usuario activo, genera un enlace de un
 * solo uso (en la base queda solo su hash) y lo devuelve para enviarlo por correo. Si no, devuelve null.
 * Pedir un enlace nuevo anula el anterior.
 */
export async function pedirRecuperacion(email: string) {
  const token = randomBytes(32).toString('base64url');
  const u = await UsuarioModel.findOneAndUpdate(
    { email, activo: true },
    { $set: { recuperacionHash: hashToken(token), recuperacionVence: new Date(Date.now() + RECUPERACION_MS) } },
    { returnDocument: 'after' },
  ).lean();
  return u ? { usuario: { id: String(u._id), email: u.email, nombre: u.nombre ?? '' }, token } : null;
}

/** Crea la clave nueva con el enlace del correo. El enlace se gasta al usarlo y todas las sesiones se cierran. */
export async function restablecerClave(token: string, clave: string) {
  const claveHash = await hashClave(clave);
  const u = await UsuarioModel.findOneAndUpdate(
    { recuperacionHash: hashToken(token), recuperacionVence: { $gt: new Date() }, activo: true },
    {
      $set: { claveHash, recuperacionHash: null, recuperacionVence: null, intentosFallidos: 0, bloqueadoHasta: null },
      $inc: { versionSesion: 1 },
    },
    { returnDocument: 'after' },
  ).lean();
  if (!u) throw new ErrorHttp(400, 'El enlace no es válido o ya venció. Pide uno nuevo.');
  return { id: String(u._id), email: u.email };
}
