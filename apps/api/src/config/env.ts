/**
 * Variables de entorno de la API, revisadas al arrancar.
 * Si falta una obligatoria o tiene un valor raro, la API no parte y dice cuál es.
 * Ver .env.example en la raíz del repo.
 */
import { z } from 'zod';

const booleano = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const esquema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    /** Cadena de conexión de MongoDB (Atlas en producción). */
    MONGODB_URI: z.string().min(1, 'Falta MONGODB_URI'),
    /** Secreto para firmar la sesión del panel. Mínimo 32 caracteres al azar. */
    JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
    /** Duración de la sesión del panel, en horas. */
    SESION_HORAS: z.coerce.number().positive().max(72).default(8),
    /** Orígenes que pueden llamar a la API, separados por coma. Ej: https://motos360.cl,https://www.motos360.cl */
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000,http://localhost:8080')
      .transform((s) => s.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)),
    /** Cookie solo por HTTPS. En producción siempre true. */
    COOKIE_SECURE: booleano,
    /** Cantidad de proxies delante de la API (Hostinger/nginx = 1), para leer bien la IP del cliente. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Carga el catálogo inicial si la base está vacía (útil en Docker local). */
    SEED_ON_START: booleano,
    /** Crea el primer usuario del panel si no hay ninguno (solo si ambos están definidos). */
    ADMIN_EMAIL: z.string().email().optional().or(z.literal('').transform(() => undefined)),
    ADMIN_PASSWORD: z.string().min(10, 'ADMIN_PASSWORD debe tener al menos 10 caracteres').optional().or(z.literal('').transform(() => undefined)),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  })
  .transform((e) => ({ ...e, COOKIE_SECURE: e.COOKIE_SECURE || e.NODE_ENV === 'production' }));

export type Env = z.infer<typeof esquema>;

export function leerEnv(fuente: NodeJS.ProcessEnv = process.env): Env {
  const r = esquema.safeParse(fuente);
  if (!r.success) {
    const lineas = r.error.issues.map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`);
    throw new Error(`Configuración inválida:\n${lineas.join('\n')}`);
  }
  if (r.data.NODE_ENV === 'production' && r.data.CORS_ORIGINS.some((o) => o.includes('localhost'))) {
    console.warn('[config] CORS_ORIGINS incluye localhost en producción');
  }
  return r.data;
}
