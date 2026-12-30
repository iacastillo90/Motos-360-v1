/**
 * Datos compartidos por la configuración, el arranque y las pruebas.
 *
 * Cada corrida usa su propia base de MongoDB (e2e_<marca de tiempo>), que el cierre borra.
 * La marca se fija una vez en el proceso principal y los procesos de las pruebas la heredan.
 */
process.env.E2E_DB ??= `e2e_${Date.now()}`;

/** Nombre de la base de esta corrida. Solo se borran bases con este formato. */
export const BASE = process.env.E2E_DB;
export const PATRON_BASE = /^e2e_\d+$/;

/** Servidor de MongoDB (sin nombre de base). */
export const MONGO = (process.env.E2E_MONGODB_URL ?? 'mongodb://localhost:27017').replace(/\/$/, '');

/** Puertos poco comunes, para no chocar con `npm run dev` (3000 y 4000). */
export const PUERTO_API = Number(process.env.E2E_PUERTO_API ?? 4610);
export const PUERTO_WEB = Number(process.env.E2E_PUERTO_WEB ?? 4611);
/** Correo de mentira que recibe lo que envía la API (ver correo.ts). */
export const PUERTO_SMTP = Number(process.env.E2E_PUERTO_SMTP ?? 4612);
/** Proveedor de IA de mentira que le contesta a la API (ver ia.ts). */
export const PUERTO_IA = Number(process.env.E2E_PUERTO_IA ?? 4613);
export const API = `http://localhost:${PUERTO_API}`;
export const WEB = `http://localhost:${PUERTO_WEB}`;

/** Usuario del panel que la API crea al arrancar (ADMIN_EMAIL y ADMIN_PASSWORD). */
export const DUENO = { email: 'dueno@motos360.cl', clave: 'clave-e2e-solo-para-pruebas' };

/** Producto del catálogo inicial que se compra en las pruebas (batería YTX6.5L-BS, $28.500). */
export const PRODUCTO_COMPRA = { slug: 'motor-baterias-07', nombre: /YTX6.5L-BS/ };

/** Aviso de cookies ya respondido (sin analítica), para que no tape los botones. */
export const ESTADO_INICIAL = {
  cookies: [],
  origins: [{ origin: WEB, localStorage: [{ name: 'motos360:consentimiento', value: JSON.stringify({ v: 1, fecha: '2026-01-01T00:00:00.000Z', analitica: false }) }] }],
};
