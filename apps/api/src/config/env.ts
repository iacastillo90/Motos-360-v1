/**
 * Variables de entorno de la API, revisadas al arrancar.
 * Si falta una obligatoria o tiene un valor raro, la API no parte y dice cuál es.
 * Ver .env.example en la raíz del repo.
 */
import { z } from 'zod';
import { MAX_PEDIDOS_PENDIENTES } from '@motos360/shared';

const booleano = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

/** Largo mínimo de JWT_SECRET con NODE_ENV=production (hallazgo M7). */
export const MIN_JWT_PRODUCCION = 64;
/** Variables secretas que en producción no pueden quedar con el valor de ejemplo de .env.example. */
const SECRETOS = ['JWT_SECRET', 'IP_HASH_SECRET', 'ADMIN_PASSWORD', 'MP_WEBHOOK_SECRET', 'SMTP_PASS', 'MP_ACCESS_TOKEN', 'BSALE_TOKEN', 'IA_CLAVE_CIFRADO'] as const;
/**
 * Valor de IP_HASH_SECRET en desarrollo y pruebas cuando no viene definido. En producción no se usa:
 * ahí la variable es obligatoria (hallazgo B6).
 */
export const IP_HASH_SECRET_DESARROLLO = 'motos360-solo-desarrollo-y-pruebas-no-usar-en-produccion';
/** Id numérico de Bsale (sucursal, lista, impuesto...). Vacío en el .env = sin definir. */
const idBsale = (nombre: string) =>
  z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.coerce.number({ error: `${nombre} debe ser un número entero` }).int(`${nombre} debe ser un número entero`).positive(`${nombre} debe ser un número mayor que 0`).optional(),
  );

/** Los valores de ejemplo de .env.example ("cambia-esto-…", "cambia-esta-clave"). */
export const esValorDeEjemplo = (v: string) => /cambia[-_ ]?est[ao]/i.test(v);

const esquema = z
  .object({
    /**
     * Ambiente. Si no viene definido (o viene vacío) se trata como production: en el hosting,
     * olvidarlo nunca debe dejar activo nada de desarrollo, como el pago simulado.
     */
    NODE_ENV: z
      .enum(['development', 'test', 'production', ''])
      .optional()
      .transform((v) => v || 'production'),
    PORT: z.coerce.number().int().positive().default(4000),
    /** Cadena de conexión de MongoDB (Atlas en producción). */
    MONGODB_URI: z.string().min(1, 'Falta MONGODB_URI'),
    /**
     * Secreto para firmar la sesión del panel. Mínimo 32 caracteres al azar; en producción, 64
     * (hallazgo M7): `openssl rand -hex 32` da justo 64.
     */
    JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
    /**
     * Secreto para el HMAC de las IP que se guardan (pedidos, solicitudes, intentos de ingreso):
     * sin él, el hash de una IP se puede revertir probando todas las IP (hallazgo B6). Obligatorio
     * en producción, 32+ caracteres al azar (`openssl rand -hex 32`); en desarrollo y pruebas hay uno por defecto.
     */
    IP_HASH_SECRET: z.string().min(32, 'IP_HASH_SECRET debe tener al menos 32 caracteres').optional().or(z.literal('').transform(() => undefined)),
    /** Duración de la sesión del panel, en horas. */
    SESION_HORAS: z.coerce.number().positive().max(72).default(8),
    /** Orígenes que pueden llamar a la API, separados por coma. Ej: https://motos360.cl,https://www.motos360.cl */
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000,http://localhost:8080')
      .transform((s) => s.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)),
    /** Cookie solo por HTTPS. En producción siempre true. */
    COOKIE_SECURE: booleano,
    /**
     * Cantidad de proxies delante de la API (Hostinger/nginx = 1), para leer bien la IP del cliente.
     * Con 0 detrás de un proxy, todos los clientes comparten la IP del proxy y los límites por IP
     * (hallazgo M6): en producción la API lo advierte al arrancar y si ve llegar X-Forwarded-For.
     */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Carga el catálogo inicial si la base está vacía (útil en Docker local). */
    SEED_ON_START: booleano,
    /** Crea el primer usuario del panel si no hay ninguno (solo si ambos están definidos). */
    ADMIN_EMAIL: z.string().email().optional().or(z.literal('').transform(() => undefined)),
    ADMIN_PASSWORD: z.string().min(10, 'ADMIN_PASSWORD debe tener al menos 10 caracteres').optional().or(z.literal('').transform(() => undefined)),
    /** Correo saliente para avisar al dueño de cada solicitud nueva. Sin SMTP_HOST, no se envían avisos. */
    SMTP_HOST: z.string().optional().or(z.literal('').transform(() => undefined)),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    /** Remitente, por ejemplo "Motos 360 <avisos@motos360.cl>". */
    SMTP_FROM: z.string().optional(),
    /** A quién llegan los avisos de solicitudes (uno o varios correos separados por coma). */
    AVISO_SOLICITUDES_A: z
      .string()
      .optional()
      .transform((s) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean))
      .pipe(z.array(z.string().email('AVISO_SOLICITUDES_A tiene un correo no válido'))),
    /** Dirección pública de la tienda (enlaces de los correos y vuelta desde Mercado Pago). Por defecto, el primer CORS_ORIGINS. */
    TIENDA_URL: z.string().url().optional().or(z.literal('').transform(() => undefined)),
    /** Dirección pública de esta API (para que Mercado Pago avise los pagos). Sin ella, el pago se confirma al volver a la tienda. */
    API_PUBLIC_URL: z.string().url().optional().or(z.literal('').transform(() => undefined)),
    /** Mercado Pago (Checkout Pro). Access Token de la cuenta del dueño: TEST-... para pruebas, APP_USR-... para cobrar. */
    MP_ACCESS_TOKEN: z.string().optional().or(z.literal('').transform(() => undefined)),
    /**
     * Clave secreta de las notificaciones (Webhooks) de Mercado Pago, para comprobar que el aviso viene de ellos.
     * Obligatoria en producción cuando hay MP_ACCESS_TOKEN; en desarrollo y pruebas es opcional.
     */
    MP_WEBHOOK_SECRET: z.string().optional().or(z.literal('').transform(() => undefined)),
    MP_API_URL: z.string().url().default('https://api.mercadopago.com'),
    /**
     * Pago simulado (no cobra nada), solo para probar en local y en las pruebas.
     * Funciona únicamente con PAGO_SIMULADO=true, sin MP_ACCESS_TOKEN y con NODE_ENV development o test.
     * Con NODE_ENV=production (o sin NODE_ENV) se ignora siempre.
     */
    PAGO_SIMULADO: booleano,
    /**
     * Llave maestra con que se cifran los tokens de IA que el dueño guarda en el panel (9.3). Sin ella no se
     * pueden guardar tokens. Si cambia, los tokens guardados dejan de servir y hay que volver a pegarlos.
     */
    IA_CLAVE_CIFRADO: z.string().min(32, 'IA_CLAVE_CIFRADO debe tener al menos 32 caracteres').optional().or(z.literal('').transform(() => undefined)),
    /** Respuestas de IA de mentira, sin proveedor ni token. Solo desarrollo y pruebas: en producción se ignora. */
    IA_SIMULADA: booleano,
    /**
     * Sistema de inventario del local (tarea 2.5), fuente de precio y stock. "ninguno" (por defecto):
     * no se sincroniza nada. "falso": proveedor de prueba en memoria, solo fuera de producción.
     * "bsale": el sistema del local (2.5b), con las variables BSALE_* de abajo. Ver docs/INVENTARIO-EXTERNO.md.
     */
    INVENTARIO_PROVEEDOR: z
      .enum(['ninguno', 'falso', 'bsale', ''])
      .optional()
      .transform((v) => v || 'ninguno'),
    /** Cada cuántos minutos se sincroniza sola. 0 (por defecto) = apagado; se puede lanzar a mano desde el panel. */
    INVENTARIO_SYNC_MINUTOS: z.coerce.number().int('INVENTARIO_SYNC_MINUTOS debe ser un número entero').min(0).max(1440).default(0),
    /**
     * Margen de seguridad: unidades que se restan del stock publicado para la venta en línea de los
     * productos sincronizados, si el sistema del local no recibe las ventas de la tienda. 0 = sin margen.
     */
    INVENTARIO_MARGEN_STOCK: z.coerce.number().int('INVENTARIO_MARGEN_STOCK debe ser un número entero').min(0).max(1000).default(0),
    /**
     * Bsale (2.5b y 3.5B). El token de la API va solo aquí, como variable de entorno del hosting: nunca
     * en el repo ni en el chat. Obligatorios con INVENTARIO_PROVEEDOR=bsale: token, sucursal y lista de precios.
     */
    BSALE_TOKEN: z.string().trim().optional(),
    /** Base de la API de Bsale (por defecto https://api.bsale.io). */
    BSALE_API_URL: z.string().trim().url('BSALE_API_URL debe ser una URL').optional().or(z.literal('').transform(() => undefined)),
    /** Sucursal o bodega (officeId) que abastece la web: de ahí sale el stock. */
    BSALE_SUCURSAL_ID: idBsale('BSALE_SUCURSAL_ID'),
    /** Lista de precios normal (priceListId) que se publica en la web. */
    BSALE_LISTA_PRECIOS_ID: idBsale('BSALE_LISTA_PRECIOS_ID'),
    /** Lista de precios de oferta (opcional). Sin ella, las ofertas se siguen poniendo en el panel. */
    BSALE_LISTA_OFERTA_ID: idBsale('BSALE_LISTA_OFERTA_ID'),
    /**
     * Quién baja el stock en Bsale por una venta web. false (por defecto): la boleta o factura. true: un
     * consumo al pagarse el pedido; solo si las boletas de la web no rebajan stock en Bsale.
     */
    BSALE_DESCONTAR_VENTAS: booleano,
    /** SKU del servicio "Despacho" en Bsale, para los documentos con despacho cobrado (3.5B). */
    BSALE_SKU_DESPACHO: z.string().trim().optional().transform((v) => v || undefined),
    /** Id del impuesto IVA en la cuenta Bsale, para emitir boletas y facturas (3.5B). */
    BSALE_IVA_ID: idBsale('BSALE_IVA_ID'),
    /** Tipo de documento de la nota de crédito en la cuenta Bsale (3.5B). */
    BSALE_TIPO_NOTA_CREDITO_ID: idBsale('BSALE_TIPO_NOTA_CREDITO_ID'),
    /** Cada cuántos minutos se anulan los pedidos cuya reserva de stock venció (tarea 3.2). */
    PEDIDOS_VENCER_MINUTOS: z.coerce.number().int('PEDIDOS_VENCER_MINUTOS debe ser un número entero').min(1).max(60).default(5),
    /** Pedidos con stock reservado (sin pagar) que puede tener a la vez una misma IP o un mismo correo (hallazgo A2). */
    PEDIDOS_PENDIENTES_MAX: z.coerce.number().int('PEDIDOS_PENDIENTES_MAX debe ser un número entero').min(1).max(1000).default(MAX_PEDIDOS_PENDIENTES),
    /**
     * Meses que se guardan las solicitudes de contacto, mayoristas y reservas de moto desde su último cambio.
     * Pasado el plazo se borran solas, una vez al día. 12 por defecto (decisión de Andres, 26-dic-2026); 0 = no se borra nada. Mínimo 6, para que
     * un número mal escrito no borre lo reciente.
     */
    SOLICITUDES_CONSERVAR_MESES: z.coerce
      .number()
      .int('SOLICITUDES_CONSERVAR_MESES debe ser un número entero')
      .max(120)
      .refine((n) => n === 0 || n >= 6, 'SOLICITUDES_CONSERVAR_MESES debe ser 0 (apagado) o 6 o más')
      .default(12),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    /**
     * DSN del proyecto de Sentry (tarea 6.6, docs/OBSERVABILIDAD.md §4). Vacío (por defecto) = sin Sentry.
     * Aunque esté definido, solo se envía con NODE_ENV=production (producción y staging). No es un secreto
     * fuerte, pero va solo en las variables del hosting, nunca en el repositorio.
     */
    ERRORES_DSN: z
      .string()
      .trim()
      .regex(/^https:\/\/[^\s/@]+@[^\s/]+\/\d+$/, 'ERRORES_DSN debe ser el DSN de Sentry (https://CLAVE@oXXXX.ingest.sentry.io/123456)')
      .optional()
      .or(z.literal('').transform(() => undefined)),
    /** Versión que se informa a Sentry (por ejemplo el sha del commit desplegado). Opcional. */
    ERRORES_VERSION: z
      .string()
      .trim()
      .max(80)
      .regex(/^[\w.@+-]*$/, 'ERRORES_VERSION solo acepta letras, números, punto, guion, @ y +')
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((e, ctx) => {
    // Hallazgo M7: en producción no se aceptan los valores de ejemplo de .env.example ni un JWT_SECRET corto
    if (e.NODE_ENV === 'production') {
      if (e.JWT_SECRET.length < MIN_JWT_PRODUCCION) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_SECRET'],
          message: `En producción JWT_SECRET debe tener al menos ${MIN_JWT_PRODUCCION} caracteres al azar (genera uno con: openssl rand -hex 32)`,
        });
      }
      for (const k of SECRETOS) {
        const v = e[k];
        if (typeof v === 'string' && esValorDeEjemplo(v)) {
          ctx.addIssue({ code: 'custom', path: [k], message: `${k} tiene el valor de ejemplo de .env.example: cámbialo por uno propio antes de usar la API en producción` });
        }
      }
    }
    if (e.NODE_ENV === 'production' && !e.IP_HASH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['IP_HASH_SECRET'],
        message: 'Falta IP_HASH_SECRET: en producción es obligatoria (32+ caracteres al azar, genera uno con: openssl rand -hex 32)',
      });
    }
    if (e.NODE_ENV === 'production' && e.INVENTARIO_PROVEEDOR === 'falso') {
      ctx.addIssue({
        code: 'custom',
        path: ['INVENTARIO_PROVEEDOR'],
        message: 'INVENTARIO_PROVEEDOR=falso es solo para pruebas: no se permite con NODE_ENV=production (o sin NODE_ENV)',
      });
    }
    if (e.INVENTARIO_PROVEEDOR === 'bsale') {
      const faltan = (['BSALE_TOKEN', 'BSALE_SUCURSAL_ID', 'BSALE_LISTA_PRECIOS_ID'] as const).filter((k) => !e[k]);
      for (const k of faltan) {
        ctx.addIssue({ code: 'custom', path: [k], message: `Falta ${k}: es obligatoria con INVENTARIO_PROVEEDOR=bsale (ver docs/INVENTARIO-EXTERNO.md)` });
      }
    }
    if (e.NODE_ENV === 'production' && e.MP_ACCESS_TOKEN && !e.MP_WEBHOOK_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['MP_WEBHOOK_SECRET'],
        message:
          'Falta MP_WEBHOOK_SECRET: en producción, con MP_ACCESS_TOKEN, es obligatoria (Mercado Pago Developers → la aplicación → Webhooks → clave secreta)',
      });
    }
  })
  .transform((e) => ({
    ...e,
    COOKIE_SECURE: e.COOKIE_SECURE || e.NODE_ENV === 'production',
    // En producción nunca llega vacío (lo exige superRefine); fuera de producción, el de desarrollo
    IP_HASH_SECRET: e.IP_HASH_SECRET ?? IP_HASH_SECRET_DESARROLLO,
  }));

export type Env = z.infer<typeof esquema>;

/**
 * Advertencias de configuración que no impiden arrancar, para el log de inicio (server.ts).
 * TRUST_PROXY=0 en producción (hallazgo M6): no se hace fallar porque la API podría estar sin proxy
 * delante; si lo está, app.ts lo detecta en la primera solicitud con X-Forwarded-For y lo dice.
 */
export function advertenciasConfig(env: Env): string[] {
  const a: string[] = [];
  if (env.NODE_ENV === 'production' && env.TRUST_PROXY === 0) {
    a.push(
      'TRUST_PROXY=0 en producción: si la API está detrás de un proxy (Hostinger, nginx), todos los clientes comparten la IP del proxy y los límites por IP (login, pedidos, formularios). Ponlo en 1 (ver .env.example).',
    );
  }
  return a;
}

export function leerEnv(fuente: NodeJS.ProcessEnv = process.env): Env {
  const r = esquema.safeParse(fuente);
  if (!r.success) {
    const lineas = r.error.issues.map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`);
    throw new Error(`Configuración inválida:\n${lineas.join('\n')}`);
  }
  if (!fuente.NODE_ENV) {
    console.warn('[config] NODE_ENV no está definido: la API funciona como production');
  }
  if (r.data.NODE_ENV === 'production' && r.data.CORS_ORIGINS.some((o) => o.includes('localhost'))) {
    console.warn('[config] CORS_ORIGINS incluye localhost en producción');
  }
  return r.data;
}
