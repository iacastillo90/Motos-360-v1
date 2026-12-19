/**
 * npm run crear-admin -- correo@dominio.cl "clave de al menos 10 caracteres" [Nombre]
 * Crea el usuario del panel, o le cambia la clave si ya existe (cierra sus sesiones abiertas).
 * Sin argumentos usa ADMIN_EMAIL y ADMIN_PASSWORD del entorno.
 */
import { crearOActualizarAdmin } from '../modules/auth/auth.service';
import { correr } from './_base';

await correr('crear-admin', async ({ log, args }) => {
  const [email = process.env.ADMIN_EMAIL, clave = process.env.ADMIN_PASSWORD, nombre = 'Dueño'] = args;
  if (!email || !clave) throw new Error('Uso: npm run crear-admin -- correo clave [nombre]');
  const u = await crearOActualizarAdmin(email, clave, nombre);
  log.info({ email: u?.email }, 'Usuario del panel listo');
});
