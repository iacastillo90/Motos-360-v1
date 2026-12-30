import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env';
import { estadoMongo } from './db/conexion';
import { crearCartero, type Cartero } from './lib/correo';
import { usarSecretoIp } from './lib/hash-ip';
import { generarIdSolicitud } from './lib/id-solicitud';
import { crearLogger, serializarSolicitud, type Logger } from './lib/logger';
import { manejarErrores, rutaNoEncontrada } from './middlewares/errores';
import { crearLimites } from './middlewares/limites';
import { exigirMismoOrigen } from './middlewares/origen';
import { avisarProxySinConfigurar } from './middlewares/proxy';
import { noIndexarEnStaging } from './middlewares/staging';
import { rutasAdmin } from './modules/admin/admin.routes';
import { rutasAsistente } from './modules/asistente/asistente.routes';
import { conectarIa } from './modules/asistente/ia/proveedores';
import { crearServicioIa, type ServicioIa } from './modules/asistente/ia/servicio';
import { conectarSimulada } from './modules/asistente/ia/simulada';
import { rutasAsistenteAdmin } from './modules/asistente/asistente-admin.routes';
import { rutasMcp } from './modules/agentes/mcp.routes';
import type { Pasarela } from './modules/pedidos/pasarela';
import { rutasClientes } from './modules/clientes/clientes.routes';
import { rutasDocumentosPdf } from './modules/pedidos/documentos-pdf';
import { crearPagos, rutasAvisosPago, rutasPedidos, rutasPedidosAdmin } from './modules/pedidos/pedidos.routes';
import { avisarAlVencer } from './modules/pedidos/pedidos.service';
import { rutasAuditoria } from './modules/auditoria/auditoria.routes';
import { rutasInventario } from './modules/inventario/inventario.routes';
import { crearInventarioExterno, inventarioDesdeEnv, usarInventarioExterno, type InventarioExterno } from './modules/inventario-externo/inventario-externo';
import { rutasInventarioExterno } from './modules/inventario-externo/inventario-externo.routes';
import { exigirSesion } from './modules/auth/auth.middleware';
import { rutasAuth } from './modules/auth/auth.routes';
import { rutasErroresCliente } from './modules/errores-cliente/errores-cliente.routes';
import { crearCachePublica } from './modules/catalogo/cache-publica';
import { rutasCatalogo } from './modules/catalogo/catalogo.routes';
import { rutasPlanilla } from './modules/catalogo/planilla.routes';
import { rutasVistaPreviaCorreos } from './modules/correos/vista-previa.routes';
import { rutasEstadisticas, rutasMedicion } from './modules/estadisticas/estadisticas.routes';
import { rutasFotosPublicas } from './modules/fotos/fotos.routes';
import { rutasResumen } from './modules/resumen/resumen.routes';
import { rutasSitioAdmin, rutasSitioPublico } from './modules/sitio/sitio.routes';
import { rutasSolicitudes } from './modules/solicitudes/solicitudes.routes';
import { rutasTestimonios, rutasTestimoniosAdmin } from './modules/testimonios/testimonios.routes';
import { rutasUsuarios } from './modules/usuarios/usuarios.routes';

export const VERSION = '1.0.0';

export interface OpcionesApp {
  env: Env;
  log: Logger;
  /** Multiplica los topes de solicitudes (las pruebas los aflojan). */
  factorLimites?: number;
  /** Envío de correos (las pruebas pasan uno falso). */
  cartero?: Cartero;
  /** Cobro de pedidos (las pruebas pasan una pasarela falsa). Por defecto, Mercado Pago o la simulada en desarrollo. */
  pasarela?: Pasarela;
  /** Sistema de inventario del local (las pruebas pasan uno con el proveedor falso). Por defecto, según INVENTARIO_PROVEEDOR. */
  inventarioExterno?: InventarioExterno;
  /**
   * Caché en memoria de GET /v1/catalogo y /v1/sitio (modules/catalogo/cache-publica.ts). Por defecto
   * encendida, salvo con NODE_ENV=test: las pruebas de la tienda cambian MongoDB directo y esperan
   * verlo al tiro. Las pruebas de la API la encienden (tests/ayuda.ts).
   */
  cachePublica?: boolean;
  /** Modo con IA del asistente (las pruebas pasan un proveedor falso). Por defecto, según el entorno. */
  ia?: ServicioIa;
  /** Pasarela y avisos ya armados (server.ts los comparte con la tarea programada). Por defecto, según el entorno. */
  pagos?: ReturnType<typeof crearPagos>;
  /** `staging` = ambiente de pruebas: no indexar (ver middlewares/staging.ts). Por defecto, AMBIENTE del entorno. */
  ambiente?: string;
}

/**
 * Routers del panel con su prefijo bajo /v1/admin. Las pruebas recorren esta misma lista para
 * comprobar que cada ruta pide un permiso.
 */
export function rutasDelPanel(
  pagos: ReturnType<typeof crearPagos>,
  inventarioExterno: InventarioExterno = crearInventarioExterno({ proveedor: null }),
  ia: ServicioIa = crearServicioIa({ conectar: conectarIa(), log: crearLogger('silent', false) }),
): [string, express.Router][] {
  return [
    ['/resumen', rutasResumen()],
    ['/estadisticas', rutasEstadisticas()],
    ['/sitio', rutasSitioAdmin()],
    ['/pedidos', rutasPedidosAdmin(pagos)],
    ['/usuarios', rutasUsuarios()],
    ['/auditoria', rutasAuditoria()],
    ['/inventario-externo', rutasInventarioExterno(inventarioExterno)],
    ['/inventario', rutasInventario()],
    ['/asistente', rutasAsistenteAdmin(ia)],
    ['/catalogo', rutasPlanilla()],
    ['/clientes', rutasClientes()],
    ['/testimonios', rutasTestimoniosAdmin()],
    ['', rutasAdmin()],
  ];
}

/** IA del asistente según el entorno. La simulada nunca vale en producción. */
function iaDesdeEnv(env: Env, log: Logger): ServicioIa {
  const simulada = env.IA_SIMULADA && env.NODE_ENV !== 'production';
  return crearServicioIa({ clave: env.IA_CLAVE_CIFRADO, conectar: simulada ? conectarSimulada : conectarIa(), simulada, log });
}

/** `Cache-Control: no-store` para todo lo privado del panel (hallazgo B5): ni el navegador ni un proxy lo guardan. */
const sinCache: express.RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function crearApp({ env, log, factorLimites = 1, cartero = crearCartero(env, log), pasarela, pagos = crearPagos(env, cartero, log, pasarela), inventarioExterno = inventarioDesdeEnv(env), ia = iaDesdeEnv(env, log), ambiente = process.env.AMBIENTE, cachePublica = env.NODE_ENV !== 'test' }: OpcionesApp) {
  const app = express();
  const limites = crearLimites(factorLimites);
  const cache = crearCachePublica({ activa: cachePublica });
  // Las IP se guardan como HMAC con este secreto (hallazgo B6)
  usarSecretoIp(env.IP_HASH_SECRET);
  // El catálogo público y los pedidos leen de aquí el margen de seguridad y a quién avisar las ventas
  usarInventarioExterno(inventarioExterno);
  // Un pedido que vence (barrido o consulta) se avisa al cliente como cualquier anulación
  avisarAlVencer((d) => pagos.avisar.cambio(d));

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.set('etag', 'weak');
  // En producción con TRUST_PROXY=0, avisa en el log si llegan solicitudes por un proxy (hallazgo M6)
  app.use(avisarProxySinConfigurar(env, log));

  // El serializador oculta el enlace privado de los pedidos (?t=) en los logs de acceso (hallazgo M1).
  // Cada solicitud lleva un id (cabecera X-Request-Id) que aparece en todas sus líneas de log (6.6).
  app.use(pinoHttp({ logger: log, genReqId: generarIdSolicitud, autoLogging: { ignore: (req) => req.url === '/salud' }, serializers: { req: serializarSolicitud } }));
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  // En staging: X-Robots-Tag en todo y /robots.txt que bloquea todo (en producción no hace nada)
  app.use(noIndexarEnStaging(ambiente));

  // Servidor MCP para agentes de IA: solo lectura, abierto a cualquier origen, sin cookies
  app.use(rutasMcp(limites, cache, env.API_PUBLIC_URL));
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nAllow: /mcp\nAllow: /.well-known/\nDisallow: /\n');
  });
  app.use(
    cors({
      origin: (origen, cb) => cb(null, !origen || env.CORS_ORIGINS.includes(origen.replace(/\/$/, ''))),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-Motos360'],
      // La tienda puede leer el id de la solicitud para mostrarlo o reportarlo
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  );
  app.use(compression());
  // La configuración del asistente viaja completa, con más de 100 preguntas frecuentes (unos 90 kB)
  app.use('/v1/admin/asistente', express.json({ limit: '512kb' }));
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());
  app.use(limites.general);
  app.use(limites.lecturas);

  app.get('/', (_req, res) => {
    res.json({ nombre: 'API Motos 360', version: VERSION, docs: '/v1', mcp: '/mcp' });
  });

  /** Para el monitoreo del hosting y de Docker. */
  app.get('/salud', (_req, res) => {
    const db = estadoMongo();
    res.status(db === 'conectada' ? 200 : 503).json({ ok: db === 'conectada', db, version: VERSION });
  });

  // Avisos de pago de Mercado Pago (y el pago simulado en desarrollo): no vienen de la tienda
  app.use('/v1/pagos', rutasAvisosPago(pagos, log, limites));

  // Vista previa de los correos: solo en desarrollo, nunca en producción ni en pruebas
  if (env.NODE_ENV === 'development') app.use('/v1/dev/correos', rutasVistaPreviaCorreos());

  const v1 = express.Router();
  v1.get('/', (_req, res) => {
    res.json({
      version: VERSION,
      publico: ['GET /v1/catalogo', 'GET /v1/sitio', 'GET /v1/familias', 'GET /v1/productos', 'GET /v1/productos/:id', 'GET /v1/motos', 'GET /v1/motos/:id', 'GET /v1/fotos/:nombre',
        'POST /v1/solicitudes/contacto', 'POST /v1/solicitudes/mayorista', 'POST /v1/solicitudes/reserva-moto', 'POST /v1/solicitudes/newsletter', 'POST /v1/testimonios',
        'POST /v1/asistente/mensajes', 'POST /v1/asistente/eventos', 'POST /v1/asistente/contacto',
        'POST /v1/pedidos', 'GET /v1/pedidos/:numero?t=', 'POST /v1/pedidos/:numero/verificar?t=', 'POST /v1/pagos/mercadopago/aviso', 'POST /v1/errores-cliente', 'POST /v1/medicion'],
      panel: ['GET /v1/auth/sesion', 'POST /v1/auth/login', 'POST /v1/auth/logout', 'POST /v1/auth/clave', 'POST /v1/auth/recuperar', 'POST /v1/auth/restablecer', 'GET /v1/admin/items', 'PUT /v1/admin/items/:tipo/:id',
        'POST /v1/admin/items/:tipo/:id/restaurar', 'POST /v1/admin/fotos', 'GET /v1/admin/fotos/sin-uso', 'POST /v1/admin/fotos/sin-uso/borrar', 'GET /v1/admin/solicitudes', 'PATCH /v1/admin/solicitudes/:id', 'PUT /v1/admin/solicitudes/:id/archivo', 'DELETE /v1/admin/solicitudes/:id',
        'POST /v1/admin/productos', 'POST /v1/admin/motos', 'PATCH /v1/admin/items/:tipo/:id/ficha', 'DELETE /v1/admin/items/:tipo/:id',
        'GET /v1/admin/catalogo/exportar', 'POST /v1/admin/catalogo/importar/revisar', 'POST /v1/admin/catalogo/importar/aplicar',
        'GET /v1/admin/familias', 'POST /v1/admin/familias', 'PUT /v1/admin/familias/:id', 'DELETE /v1/admin/familias/:id', 'GET /v1/admin/sitio', 'PUT /v1/admin/sitio',
        'GET /v1/admin/pedidos', 'GET /v1/admin/pedidos/:numero', 'PATCH /v1/admin/pedidos/:numero', 'GET /v1/admin/pedidos/:numero/mensaje', 'POST /v1/admin/pedidos/:numero/cotizacion',
        'GET /v1/admin/pedidos/documentos-pendientes', 'POST /v1/admin/pedidos/:numero/documentos', 'POST /v1/admin/pedidos/:numero/documentos/pdf', 'POST /v1/admin/pedidos/:numero/devolucion', 'GET /v1/admin/resumen', 'GET /v1/admin/estadisticas/:seccion', 'GET /v1/admin/estadisticas/:seccion/exportar', 'GET /v1/documentos/:nombre',
        'GET /v1/admin/usuarios', 'POST /v1/admin/usuarios', 'PATCH /v1/admin/usuarios/:id', 'GET /v1/admin/auditoria',
        'GET /v1/admin/inventario/stock-bajo', 'GET /v1/admin/inventario/:id/movimientos', 'POST /v1/admin/inventario/:id/movimientos',
        'GET /v1/admin/inventario-externo/estado', 'GET /v1/admin/inventario-externo/sincronizaciones', 'GET /v1/admin/inventario-externo/sin-pareja', 'POST /v1/admin/inventario-externo/sincronizar',
        'GET /v1/admin/asistente', 'PUT /v1/admin/asistente', 'GET /v1/admin/asistente/sin-respuesta', 'PATCH /v1/admin/asistente/sin-respuesta/:id',
        'POST /v1/admin/asistente/sin-respuesta/:id/convertir', 'POST /v1/admin/asistente/probar', 'GET /v1/admin/asistente/ia', 'PUT /v1/admin/asistente/ia', 'PUT /v1/admin/asistente/ia/token',
        'DELETE /v1/admin/asistente/ia/token/:proveedor', 'POST /v1/admin/asistente/ia/probar', 'DELETE /v1/admin/asistente/conversaciones/:numero',
        'GET /v1/admin/clientes', 'GET /v1/admin/clientes/exportar', 'POST /v1/admin/clientes/datos', 'POST /v1/admin/clientes/datos/exportar', 'POST /v1/admin/clientes/datos/borrar',
        'GET /v1/admin/testimonios', 'PATCH /v1/admin/testimonios/:id', 'DELETE /v1/admin/testimonios/:id'],
    });
  });
  v1.use(exigirMismoOrigen(env.CORS_ORIGINS));
  v1.use(rutasCatalogo(cache));
  v1.use('/sitio', rutasSitioPublico(cache));
  v1.use('/fotos', rutasFotosPublicas());
  v1.use('/solicitudes', rutasSolicitudes(limites, cartero, env.AVISO_SOLICITUDES_A));
  v1.use('/testimonios', rutasTestimonios(limites, cartero, env.AVISO_SOLICITUDES_A));
  v1.use('/asistente', rutasAsistente(limites, cartero, env.AVISO_SOLICITUDES_A, ia));
  v1.use('/pedidos', rutasPedidos(pagos, limites, env.PEDIDOS_PENDIENTES_MAX));
  v1.use('/auth', rutasAuth(env, limites, cartero));
  // Errores del navegador que manda la tienda (6.6): solo se registran en el log
  v1.use('/errores-cliente', rutasErroresCliente(limites));
  // Visitas, productos vistos, búsquedas y clics de la tienda, solo de quien aceptó el aviso de cookies (4.13)
  v1.use('/medicion', rutasMedicion(limites));
  // Panel: nada se guarda en cachés (hallazgo B5, también los 401 y 403), todo exige sesión y cada
  // ruta pide su permiso (lista por rol en packages/shared/src/permisos.ts)
  v1.use('/admin', sinCache, exigirSesion(env.JWT_SECRET));
  for (const [prefijo, rutas] of rutasDelPanel(pagos, inventarioExterno, ia)) v1.use(`/admin${prefijo}`, rutas);
  // PDF de los documentos tributarios (3.5A): no son públicos, piden sesión del panel y pedidos.ver
  v1.use('/documentos', sinCache, exigirSesion(env.JWT_SECRET), rutasDocumentosPdf());
  app.use('/v1', v1);

  app.use(rutaNoEncontrada);
  app.use(manejarErrores);
  return app;
}
