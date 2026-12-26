/** Arranque común de los scripts de línea de comandos: lee el .env y conecta a MongoDB. */
import { leerEnv } from '../config/env';
import { conectarMongo, desconectarMongo } from '../db/conexion';
import { usarSecretoIp } from '../lib/hash-ip';
import { crearLogger } from '../lib/logger';

export async function correr(nombre: string, tarea: (ctx: { log: ReturnType<typeof crearLogger>; args: string[] }) => Promise<void>) {
  // Los scripts no necesitan JWT_SECRET ni IP_HASH_SECRET (no guardan IP); se rellenan para no exigirlos.
  const env = leerEnv({ JWT_SECRET: 'x'.repeat(64), IP_HASH_SECRET: 'x'.repeat(64), ...process.env });
  usarSecretoIp(env.IP_HASH_SECRET);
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
