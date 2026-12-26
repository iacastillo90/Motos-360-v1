import { rolDe, type CambioUsuario, type NuevoUsuario, type UsuarioPanel } from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { hashClave, olvidarIntentos } from '../auth/auth.service';
import { UsuarioModel, type IUsuario } from '../auth/usuario.model';

type UsuarioLeido = Pick<IUsuario, 'email' | 'nombre' | 'rol' | 'activo' | 'ultimoIngreso'> & { _id: unknown; createdAt?: Date };

export const aUsuarioPanel = (u: UsuarioLeido): UsuarioPanel => ({
  id: String(u._id),
  email: u.email,
  nombre: u.nombre ?? '',
  rol: rolDe(u.rol),
  activo: u.activo !== false,
  ultimoIngreso: u.ultimoIngreso ? u.ultimoIngreso.toISOString() : null,
  creadoEn: u.createdAt ? u.createdAt.toISOString() : null,
});

const CAMPOS = 'email nombre rol activo ultimoIngreso createdAt';

/** Dueños activos (los usuarios de antes de los roles, con rol "admin" o sin rol, cuentan como dueño). */
const DUENOS_ACTIVOS = { activo: true, rol: { $ne: 'vendedor' as const } };

export async function listarUsuarios(): Promise<UsuarioPanel[]> {
  const us = await UsuarioModel.find().select(CAMPOS).sort({ activo: -1, email: 1 }).lean<UsuarioLeido[]>();
  return us.map(aUsuarioPanel);
}

export async function crearUsuario(n: NuevoUsuario): Promise<UsuarioPanel> {
  if (await UsuarioModel.exists({ email: n.email })) throw new ErrorHttp(409, 'Ya hay un usuario con ese correo', { email: 'Ya hay un usuario con ese correo' });
  const u = await UsuarioModel.create({ email: n.email, nombre: n.nombre, rol: n.rol, claveHash: await hashClave(n.clave) });
  return aUsuarioPanel(u.toObject());
}

/**
 * Cambia nombre, rol o si está activo. Nunca borra usuarios. Reglas: nadie se desactiva a sí mismo
 * y siempre queda al menos un dueño activo (así nadie deja el panel sin dueño, ni siquiera el último dueño a sí mismo).
 */
export async function cambiarUsuario(id: string, c: CambioUsuario, quien: string) {
  const u = await UsuarioModel.findById(id);
  if (!u) throw noEncontrado('Usuario');
  const antes = aUsuarioPanel(u.toObject());
  if (c.activo === false && String(u._id) === quien) {
    throw new ErrorHttp(409, 'No puedes desactivar tu propio usuario.', { activo: 'No puedes desactivar tu propio usuario' });
  }
  const dejaDeSerDuenoActivo = antes.rol === 'dueno' && antes.activo && (c.rol === 'vendedor' || c.activo === false);
  if (dejaDeSerDuenoActivo && (await UsuarioModel.countDocuments({ ...DUENOS_ACTIVOS, _id: { $ne: u._id } })) === 0) {
    throw new ErrorHttp(409, 'Tiene que quedar al menos un dueño activo en el panel.', { rol: 'Es el último dueño activo' });
  }
  if (c.nombre !== undefined) u.nombre = c.nombre;
  if (c.rol !== undefined) u.rol = c.rol;
  if (c.activo !== undefined) {
    u.activo = c.activo;
    // Al reactivar, parte sin bloqueos pendientes
    if (c.activo) {
      u.intentosFallidos = 0;
      u.bloqueadoHasta = null;
    }
  }
  await u.save();
  // Al reactivar, también se olvidan los intentos fallidos por correo + IP (hallazgo M3)
  if (c.activo) await olvidarIntentos(u.email);
  return { antes, despues: aUsuarioPanel(u.toObject()) };
}
