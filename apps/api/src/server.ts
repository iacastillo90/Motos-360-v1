import { crearApp } from './app';
import { leerEnv } from './config/env';
import { conectarMongo, desconectarMongo } from './db/conexion';
import { crearLogger } from './lib/logger';
import { crearOActualizarAdmin, hayAdmins } from './modules/auth/auth.service';
import { inventarioDesdeEnv } from './modules/inventario-externo/inventario-externo';
import { liberarVencidos } from './modules/pedidos/pedidos.service';
import { revisarPagosAlArrancar } from './modules/pedidos/revisar-pagos';
import { cargarCatalogoInicial } from './seed/seed';

const env = leerEnv();
// Logs con colores solo en la terminal de desarrollo (en Docker, JSON: pino-pretty no está en la imagen)
const log = crearLogger(env.LOG_LEVEL, env.NODE_ENV === 'development' && process.stdout.isTTY === true);

async function iniciar() {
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

  // Cada 5 minutos se anulan los pedidos que vencieron sin pago y su stock vuelve a la venta
  setInterval(() => {
    liberarVencidos()
      .then((n) => n && log.info({ n }, 'Pedidos vencidos sin pago anulados'))
      .catch((err) => log.error({ err }, 'No se pudieron revisar los pedidos vencidos'));
  }, 5 * 60_000).unref();
  // Sincronización con el sistema de inventario del local cada INVENTARIO_SYNC_MINUTOS (apagada por defecto)
  const detenerSincronizacion = inventarioExterno.programar(log);
  const server = app.listen(env.PORT, () => log.info(`API Motos 360 escuchando en el puerto ${env.PORT}`));

  const cerrar = (senal: string) => {
    log.info(`${senal}: cerrando`);
    detenerSincronizacion();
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
