import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MIN_LARGO_CLAVE, rolDe, type Rol } from '@motos360/shared';
import { ErrorHttp, noAutorizado } from '../../lib/errores';
import { hmacIp } from '../../lib/hash-ip';
import { IntentoIngresoModel } from './intento-ingreso.model';
import { UsuarioModel } from './usuario.model';

/** Claves malas seguidas, desde un mismo correo + IP, que bloquean esa pareja por BLOQUEO_MS. */
export const MAX_INTENTOS = 5;
/** Duración del bloqueo, y también la ventana en que se cuentan los intentos fallidos. */
export const BLOQUEO_MS = 15 * 60 * 1000;
const COSTO_BCRYPT = 12;
/** El enlace para crear una clave nueva vale una hora y sirve una sola vez. */
export const RECUPERACION_MS = 60 * 60 * 1000;
/**
 * Hash fijo para comparar aunque el correo no exista o el usuario esté desactivado, así tarda lo
 * mismo y no revela qué correos hay (hallazgo B4). Con el mismo costo que las claves reales: antes
 * era costo 10 y respondía unas cuatro veces más rápido que una clave mala de un usuario real.
 * Se calcula una vez, al primer uso, para no demorar el arranque.
 */
let hashFalsoListo: Promise<string> | undefined;
export const hashFalso = () => (hashFalsoListo ??= bcrypt.hash('motos360-no-existe', COSTO_BCRYPT));
// Se prepara apenas carga el módulo (sin esperar), así ni el primer ingreso fallido tarda distinto
void hashFalso();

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
  await olvidarIntentos(email);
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

/**
 * Bloqueo por correo + IP (hallazgo M3). Antes era por cuenta: cualquiera podía dejar al dueño fuera
 * del panel con 5 claves malas. Ahora el bloqueo solo afecta a la conexión que se equivocó; el límite
 * por IP de /login (middlewares/limites.ts) y bcrypt costo 12 frenan probar claves desde muchas IPs.
 * También cuenta correos que no existen, así el 429 no delata qué correos tienen cuenta.
 * La clave es un HMAC con IP_HASH_SECRET (hallazgo B6): sin el secreto no se puede revertir la IP.
 */
const claveIntento = (email: string, ip: string) => hmacIp(`motos360-ingreso|${email.toLowerCase().trim()}|${ip}`);

/** Si la pareja correo + IP está bloqueada, responde 429 con los minutos que faltan. */
async function revisarBloqueo(email: string, ip: string) {
  const d = await IntentoIngresoModel.findOne({ clave: claveIntento(email, ip) }).lean();
  const hasta = d?.bloqueadoHasta?.getTime() ?? 0;
  if (hasta > Date.now()) {
    const min = Math.ceil((hasta - Date.now()) / 60000);
    throw new ErrorHttp(429, `Demasiados intentos. Espera ${min} minuto${min === 1 ? '' : 's'}.`);
  }
}

/** Suma un intento fallido (atómico: dos intentos a la vez no se pisan) y bloquea al llegar a MAX_INTENTOS. */
async function registrarFallo(email: string, ip: string) {
  const clave = claveIntento(email, ip);
  const ahora = Date.now();
  // Un conteo que ya venció (el índice TTL tarda hasta un minuto en borrarlo) parte de cero
  await IntentoIngresoModel.deleteOne({ clave, expira: { $lte: new Date(ahora) } });
  const sumar = () =>
    IntentoIngresoModel.findOneAndUpdate(
      { clave },
      { $inc: { intentos: 1 }, $setOnInsert: { email: email.toLowerCase().trim(), bloqueadoHasta: null, expira: new Date(ahora + BLOQUEO_MS) } },
      { upsert: true, returnDocument: 'after' },
    ).lean();
  // Dos primeros intentos simultáneos pueden chocar en el índice único: el segundo reintenta y suma
  const d = await sumar().catch((e: { code?: number }) => (e?.code === 11000 ? sumar() : Promise.reject(e)));
  if (d && d.intentos >= MAX_INTENTOS) {
    const hasta = new Date(ahora + BLOQUEO_MS);
    await IntentoIngresoModel.updateOne({ clave }, { $set: { intentos: 0, bloqueadoHasta: hasta, expira: hasta } });
  }
}

/** Borra los intentos fallidos de un correo (desde todas las IPs): al entrar bien, restablecer la clave o reactivar al usuario. */
export async function olvidarIntentos(email: string, ip?: string) {
  await IntentoIngresoModel.deleteMany(ip === undefined ? { email: email.toLowerCase().trim() } : { clave: claveIntento(email, ip) });
}

/** `ip`: la del cliente (req.ip); el bloqueo por intentos fallidos es por correo + IP. */
export async function ingresar(email: string, clave: string, ip = 'sin-ip') {
  await revisarBloqueo(email, ip);
  const u = await UsuarioModel.findOne({ email }).select('+claveHash');
  if (!u || !u.activo) {
    await bcrypt.compare(clave, await hashFalso());
    await registrarFallo(email, ip);
    throw new ErrorHttp(401, 'Correo o clave incorrectos');
  }
  const ok = await bcrypt.compare(clave, u.claveHash);
  if (!ok) {
    await registrarFallo(email, ip);
    throw new ErrorHttp(401, 'Correo o clave incorrectos');
  }
  await olvidarIntentos(email, ip);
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
 * Cierra la sesión del lado del servidor (hallazgo B2): sube la versión de sesión del usuario, así
 * el token deja de valer aunque alguien haya copiado la cookie. Como la versión es una por usuario,
 * cerrar sesión cierra también las que tenga abiertas en otros equipos. Si el token no es válido
 * (o ya estaba cerrado), no hace nada.
 */
export async function cerrarSesion(token: string | undefined, secreto: string) {
  let s: SesionActiva;
  try {
    s = await verificarSesion(token, secreto);
  } catch {
    return null;
  }
  // Solo si la versión sigue siendo la del token: dos cierres a la vez suben la versión una sola vez
  await UsuarioModel.updateOne({ _id: s.sub, versionSesion: s.v }, { $inc: { versionSesion: 1 } });
  return s;
}

/**
 * Cambia la clave de quien tiene la sesión abierta. Revisa la clave actual (cuenta como intento
 * fallido si no calza) y sube la versión de sesión: las demás sesiones se cierran.
 */
export async function cambiarClave(id: string, actual: string, nueva: string, ip = 'sin-ip') {
  const u = await UsuarioModel.findById(id).select('+claveHash');
  if (!u || !u.activo) throw noAutorizado();
  // Mismo conteo por correo + IP que el ingreso: con una sesión robada no se deja al dueño fuera del panel
  await revisarBloqueo(u.email, ip);
  if (!(await bcrypt.compare(actual, u.claveHash))) {
    await registrarFallo(u.email, ip);
    throw new ErrorHttp(400, 'La clave actual no es correcta', { actual: 'La clave actual no es correcta' });
  }
  u.claveHash = await hashClave(nueva);
  u.versionSesion = (u.versionSesion ?? 0) + 1;
  u.recuperacionHash = null;
  u.recuperacionVence = null;
  await u.save();
  await olvidarIntentos(u.email);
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
  await olvidarIntentos(u.email);
  return { id: String(u._id), email: u.email };
}
