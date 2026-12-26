import { rateLimit } from 'express-rate-limit';

const opciones = (windowMs: number, limit: number, error: string, extra: Partial<Parameters<typeof rateLimit>[0]> = {}) =>
  rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, message: { error }, ...extra });

const ASISTENTE = 'Recibimos muchos mensajes desde tu conexión. Escríbenos por WhatsApp y te atendemos.';

/**
 * GET públicos que se pueden cachear (catálogo, contenido del sitio y fotos): una página de familia
 * pide 20-24 fotos y varios clientes pueden compartir IP (CGNAT móvil, oficina), así que tienen su
 * propio tope, más alto, y no cuentan para el general (auditoría de rendimiento, R16).
 */
export const esLecturaPublica = (req: { method: string; path: string }) =>
  (req.method === 'GET' || req.method === 'HEAD') && /^\/v1\/(catalogo|sitio|fotos\/[^/]+)\/?$/.test(req.path);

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
    /**
     * Avisos de pago de Mercado Pago, por IP (hallazgo M2): cada aviso válido consulta la API de
     * Mercado Pago. Una tienda chica recibe unos pocos por venta; con 429 Mercado Pago reintenta más tarde.
     */
    avisoPago: opciones(60 * 1000, 60 * factor, 'Demasiados avisos. Intenta en un minuto.'),
    /**
     * Errores del navegador que reporta la tienda (6.6), por IP: estricto, porque es una ruta pública
     * que escribe en el log. La tienda ya manda pocos (máximo 5 por página abierta).
     */
    erroresCliente: opciones(10 * 60 * 1000, 10 * factor, 'Demasiados reportes. Intenta más tarde.'),
    /** Mediciones de la tienda (4.13), por IP: la tienda junta lo que pasa y manda unos 7 envíos por minuto, y varios clientes pueden compartir IP. */
    medicion: opciones(60 * 1000, 120 * factor, 'Demasiadas mediciones. Intenta en un minuto.'),
    /** Servidor MCP para agentes, por IP. */
    mcp: opciones(60 * 1000, 60 * factor, 'Demasiadas consultas al servidor MCP. Intenta en un minuto.'),
    /** Asistente de la tienda (docs/CHATBOT.md, sección 9): mensajes por IP cada 10 minutos y al día. */
    asistente: opciones(10 * 60 * 1000, 30 * factor, ASISTENTE),
    asistenteDia: opciones(24 * 60 * 60 * 1000, 200 * factor, ASISTENTE),
    /** Conversaciones nuevas del asistente por IP (solo cuentan los mensajes sin conversación). */
    asistenteNuevas: opciones(60 * 60 * 1000, 10 * factor, ASISTENTE, { skip: (req) => !!req.body?.conversacion }),
    /** Tope general para toda la API (sin las lecturas públicas, que tienen el suyo). */
    general: opciones(60 * 1000, 300 * factor, 'Demasiadas solicitudes. Intenta en un minuto.', { skip: esLecturaPublica }),
    /** GET públicos cacheables (esLecturaPublica), por IP. */
    lecturas: opciones(60 * 1000, 1200 * factor, 'Demasiadas solicitudes. Intenta en un minuto.', { skip: (req) => !esLecturaPublica(req) }),
  };
}
export type Limites = ReturnType<typeof crearLimites>;
