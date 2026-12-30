/**
 * npm run crear-admin -w @motos360/api -- correo@dominio.cl [--nombre "Nombre"]
 * Crea el usuario del panel, o le cambia la clave si ya existe (cierra sus sesiones abiertas).
 * La clave se pide por la terminal sin mostrarla, o sale de ADMIN_PASSWORD; ya no va como argumento
 * porque quedaba en el historial (hallazgo B11, ver clave-por-consola.ts).
 * Sin correo usa ADMIN_EMAIL del entorno.
 */
import { crearOActualizarAdmin } from '../modules/auth/auth.service';
import { correr } from './_base';
import { USO_CREAR_ADMIN, interpretarArgs, obtenerClave } from './clave-por-consola';

await correr('crear-admin', async ({ log, args }) => {
  const { email = process.env.ADMIN_EMAIL, nombre = 'Dueño' } = interpretarArgs(args);
  if (!email) throw new Error(USO_CREAR_ADMIN);
  if (process.env.ADMIN_PASSWORD) log.info('Se usa la clave de ADMIN_PASSWORD (del entorno o del .env)');
  const clave = await obtenerClave();
  const u = await crearOActualizarAdmin(email, clave, nombre);
  log.info({ email: u?.email }, 'Usuario del panel listo');
});
