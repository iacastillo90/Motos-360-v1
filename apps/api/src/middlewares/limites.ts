import { rateLimit } from 'express-rate-limit';

const opciones = (windowMs: number, limit: number, error: string) =>
  rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, message: { error } });

/** Se crean por cada app (así las pruebas no comparten contadores). `factor` permite aflojarlos en pruebas. */
export function crearLimites(factor = 1) {
  return {
    /** Intentos de ingreso al panel por IP. */
    login: opciones(15 * 60 * 1000, 10 * factor, 'Demasiados intentos. Espera 15 minutos.'),
    /** Formularios públicos (contacto, mayoristas, reservas, newsletter) por IP. */
    formularios: opciones(60 * 60 * 1000, 20 * factor, 'Recibimos muchas solicitudes desde tu conexión. Intenta en un rato o escríbenos por WhatsApp.'),
    /** Servidor MCP para agentes, por IP. */
    mcp: opciones(60 * 1000, 60 * factor, 'Demasiadas consultas al servidor MCP. Intenta en un minuto.'),
    /** Tope general para toda la API. */
    general: opciones(60 * 1000, 300 * factor, 'Demasiadas solicitudes. Intenta en un minuto.'),
  };
}
export type Limites = ReturnType<typeof crearLimites>;
