/** Arranque común de los scripts de línea de comandos: lee el .env y conecta a MongoDB. */
import { leerEnv } from '../config/env';
import { conectarMongo, desconectarMongo } from '../db/conexion';
import { crearLogger } from '../lib/logger';

export async function correr(nombre: string, tarea: (ctx: { log: ReturnType<typeof crearLogger>; args: string[] }) => Promise<void>) {
  // Los scripts no necesitan JWT_SECRET; se rellena para no exigirlo.
  const env = leerEnv({ JWT_SECRET: 'x'.repeat(64), ...process.env });
  const log = crearLogger(env.LOG_LEVEL, env.NODE_ENV !== 'production');
  try {
    await conectarMongo(env.MONGODB_URI, log);
    await tarea({ log, args: process.argv.slice(2) });
    await desconectarMongo();
  } catch (e) {
    log.error({ err: e }, `${nombre} falló`);
    await desconectarMongo().catch(() => {});
    process.exit(1);
  }
}
