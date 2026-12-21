import { crearApp } from './app';
import { advertenciasConfig, leerEnv } from './config/env';
import { conectarMongo, desconectarMongo } from './db/conexion';
import { crearLogger } from './lib/logger';
import { crearOActualizarAdmin, hayAdmins } from './modules/auth/auth.service';
import { inventarioDesdeEnv } from './modules/inventario-externo/inventario-externo';
import { revisarPagosAlArrancar } from './modules/pedidos/revisar-pagos';
import { programarVencimientos } from './modules/pedidos/vencimientos';
import { cargarCatalogoInicial } from './seed/seed';

const env = leerEnv();
// Logs con colores solo en la terminal de desarrollo (en Docker, JSON: pino-pretty no está en la imagen)
const log = crearLogger(env.LOG_LEVEL, env.NODE_ENV === 'development' && process.stdout.isTTY === true);

async function iniciar() {
  // Configuración que deja partir la API pero conviene corregir (por ejemplo TRUST_PROXY=0 en producción)
  for (const a of advertenciasConfig(env)) log.warn(`[config] ${a}`);
  log.info({ ambiente: env.NODE_ENV, trustProxy: env.TRUST_PROXY }, 'Configuración leída');
  await conectarMongo(env.MONGODB_URI, log);

  if (env.SEED_ON_START) {
    // Solo agrega lo que falta; nunca pisa lo editado en el panel.
    const r = await cargarCatalogoInicial();
    if (r.cargado) log.info(r, 'Catálogo inicial cargado');
  }
  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD && !(await hayAdmins())) {
    await crearOActualizarAdmin(env.ADMIN_EMAIL, env.ADMIN_PASSWORD, 'Dueño');
    log.info({ email: env.ADMIN_EMAIL }, 'Usuario del panel creado desde ADMIN_EMAIL');
  }

  const inventarioExterno = inventarioDesdeEnv(env);
  const app = crearApp({ env, log, inventarioExterno });

  await revisarPagosAlArrancar(env, log);

  // Cada PEDIDOS_VENCER_MINUTOS (5 por defecto) se anulan los pedidos cuya reserva venció y su stock vuelve a la venta
  const detenerVencimientos = programarVencimientos(log, env.PEDIDOS_VENCER_MINUTOS);
  // Sincronización con el sistema de inventario del local cada INVENTARIO_SYNC_MINUTOS (apagada por defecto)
  const detenerSincronizacion = inventarioExterno.programar(log);
  const server = app.listen(env.PORT, () => log.info(`API Motos 360 escuchando en el puerto ${env.PORT}`));

  const cerrar = (senal: string) => {
    log.info(`${senal}: cerrando`);
    detenerSincronizacion();
    detenerVencimientos();
    server.close(async () => {
      await desconectarMongo();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => cerrar('SIGTERM'));
  process.on('SIGINT', () => cerrar('SIGINT'));
}

iniciar().catch((e) => {
  log.fatal({ err: e }, 'La API no pudo partir');
  process.exit(1);
});
