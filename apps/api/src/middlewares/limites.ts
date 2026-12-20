import { rateLimit } from 'express-rate-limit';

const opciones = (windowMs: number, limit: number, error: string, extra: Partial<Parameters<typeof rateLimit>[0]> = {}) =>
  rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, message: { error }, ...extra });

const ASISTENTE = 'Recibimos muchos mensajes desde tu conexión. Escríbenos por WhatsApp y te atendemos.';

/** Se crean por cada app (así las pruebas no comparten contadores). `factor` permite aflojarlos en pruebas. */
export function crearLimites(factor = 1) {
  return {
    /** Intentos de ingreso al panel por IP. */
    login: opciones(15 * 60 * 1000, 10 * factor, 'Demasiados intentos. Espera 15 minutos.'),
    /** Pedidos de enlace para crear una clave nueva del panel (y su uso), por IP. */
    recuperar: opciones(60 * 60 * 1000, 5 * factor, 'Pediste demasiados enlaces. Intenta en una hora.'),
    /** Formularios públicos (contacto, mayoristas, reservas, newsletter) por IP. */
    formularios: opciones(60 * 60 * 1000, 20 * factor, 'Recibimos muchas solicitudes desde tu conexión. Intenta en un rato o escríbenos por WhatsApp.'),
    /** Pedidos nuevos de la tienda por IP (cada uno reserva stock: hallazgo A2). */
    pedidos: opciones(60 * 60 * 1000, 6 * factor, 'Hiciste varios pedidos seguidos desde tu conexión. Intenta en un rato o escríbenos por WhatsApp.'),
    /** Servidor MCP para agentes, por IP. */
    mcp: opciones(60 * 1000, 60 * factor, 'Demasiadas consultas al servidor MCP. Intenta en un minuto.'),
    /** Asistente de la tienda (docs/CHATBOT.md, sección 9): mensajes por IP cada 10 minutos y al día. */
    asistente: opciones(10 * 60 * 1000, 30 * factor, ASISTENTE),
    asistenteDia: opciones(24 * 60 * 60 * 1000, 200 * factor, ASISTENTE),
    /** Conversaciones nuevas del asistente por IP (solo cuentan los mensajes sin conversación). */
    asistenteNuevas: opciones(60 * 60 * 1000, 10 * factor, ASISTENTE, { skip: (req) => !!req.body?.conversacion }),
    /** Tope general para toda la API. */
    general: opciones(60 * 1000, 300 * factor, 'Demasiadas solicitudes. Intenta en un minuto.'),
  };
}
export type Limites = ReturnType<typeof crearLimites>;
