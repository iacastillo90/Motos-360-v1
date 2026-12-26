import type { Server } from 'node:http';
import { crearApp } from './app';
import { advertenciasConfig, leerEnv } from './config/env';
import { conectarMongo, desconectarMongo } from './db/conexion';
import { crearCartero } from './lib/correo';
import { crearLogger } from './lib/logger';
import { crearCierre, manejarProceso } from './lib/proceso';
import { reportarError } from './lib/reportar-error';
import { cerrarSentry, conectarSentry } from './lib/sentry';
import { crearOActualizarAdmin, hayAdmins } from './modules/auth/auth.service';
import { inventarioDesdeEnv } from './modules/inventario-externo/inventario-externo';
import { crearBusquedaDePagos } from './modules/pedidos/pagos-perdidos';
import { crearPagos } from './modules/pedidos/pedidos.routes';
import { liberarVencidos } from './modules/pedidos/pedidos.service';
import { revisarPagosAlArrancar } from './modules/pedidos/revisar-pagos';
import { revisarStock } from './modules/pedidos/stock-pedidos';
import { programarVencimientos } from './modules/pedidos/vencimientos';
import { programarRetencion } from './modules/solicitudes/retencion.service';
import { cargarCatalogoInicial } from './seed/seed';

const env = leerEnv();
// Logs con colores solo en la terminal de desarrollo (en Docker, JSON: pino-pretty no está en la imagen)
const log = crearLogger(env.LOG_LEVEL, env.NODE_ENV === 'development' && process.stdout.isTTY === true);
// Sentry (6.6): solo con ERRORES_DSN y en producción o staging; antes de todo, para reportar también el arranque
const ambienteSentry = conectarSentry(env);
log.info({ sentry: ambienteSentry ?? 'apagado' }, ambienteSentry ? `Sentry activo (${ambienteSentry})` : 'Sentry apagado');

// Lo que se va armando al partir; el cierre ordenado usa lo que ya exista (6.6)
let servidor: Server | undefined;
const detener: (() => void)[] = [];
const cerrar = crearCierre({
  log,
  detener: () => detener.forEach((d) => d()),
  cerrarServidor: () => new Promise<void>((listo) => (servidor ? servidor.close(() => listo()) : listo())),
  desconectarMongo,
  // Antes de salir se envían a Sentry los errores pendientes (por ejemplo el de una uncaughtException)
  salir: (codigo) => void cerrarSentry().finally(() => process.exit(codigo)),
});
// Antes de partir: un error en el arranque también queda reportado
manejarProceso(process, log, cerrar);

async function iniciar() {
  // Configuración que deja partir la API pero conviene corregir (por ejemplo TRUST_PROXY=0 en producción)
  for (const a of advertenciasConfig(env)) log.warn(`[config] ${a}`);
  log.info({ ambiente: env.NODE_ENV, trustProxy: env.TRUST_PROXY }, 'Configuración leída');
  await conectarMongo(env.MONGODB_URI, log);

  if (env.SEED_ON_START) {
    // Solo agrega lo que falta; nunca pisa lo editado en el panel.
    const r = await cargarCatalogoInicial({ edicionesDueno: true });
    if (r.cargado) log.info(r, 'Catálogo inicial cargado');
    if (r.skuRepetidos) log.warn('Hay productos con el mismo SKU: corrígelos en el panel y reinicia para que la base impida repetirlos');
  }
  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD && !(await hayAdmins())) {
    await crearOActualizarAdmin(env.ADMIN_EMAIL, env.ADMIN_PASSWORD, 'Dueño');
    log.info({ email: env.ADMIN_EMAIL }, 'Usuario del panel creado desde ADMIN_EMAIL');
  }

  const inventarioExterno = inventarioDesdeEnv(env);
  const cartero = crearCartero(env, log);
  const pagos = crearPagos(env, cartero, log);
  const app = crearApp({ env, log, cartero, pagos, inventarioExterno });

  await revisarPagosAlArrancar(env, log);

  // Cada PEDIDOS_VENCER_MINUTOS (5 por defecto) se anulan los pedidos cuya reserva venció y su stock vuelve a la venta.
  // Antes se buscan en Mercado Pago los pagos que se quedaron sin aviso (un pedido pagado no se anula) y se termina
  // o deshace el stock que quedó a medias si la API se cayó durante un pedido
  const buscarPagos = crearBusquedaDePagos(pagos, log);
  detener.push(programarVencimientos(log, env.PEDIDOS_VENCER_MINUTOS, async () => (await buscarPagos(), await revisarStock(log), liberarVencidos())));
  // Sincronización con el sistema de inventario del local cada INVENTARIO_SYNC_MINUTOS (apagada por defecto)
  detener.push(inventarioExterno.programar(log));
  // Borrado de solicitudes antiguas (apagado por defecto: SOLICITUDES_CONSERVAR_MESES=0)
  detener.push(programarRetencion(log, env.SOLICITUDES_CONSERVAR_MESES));
  servidor = app.listen(env.PORT, () => log.info(`API Motos 360 escuchando en el puerto ${env.PORT}`));
}

iniciar().catch((e) => {
  // Queda en el log (nivel error) y, si Sentry está activo, también allá
  reportarError(e, { log, origen: 'proceso', mensaje: 'La API no pudo partir' });
  void cerrarSentry().finally(() => process.exit(1));
});
