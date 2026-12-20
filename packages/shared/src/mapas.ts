/**
 * Mapa incrustado del sitio (iframe de inicio y Contacto). Solo se aceptan embeds de Google Maps,
 * para que nadie pueda meter otra página dentro del sitio editando el contenido (hallazgo I4,
 * decisión del dueño del 20-dic-2026). Sin zod a propósito: la tienda lo usa en el JS inicial.
 *
 * Formas aceptadas, siempre con https y el dominio exacto www.google.com:
 * - https://www.google.com/maps/embed?pb=...  (la que entrega "Compartir → Insertar un mapa")
 * - https://www.google.com/maps/embed/v1/...  (Maps Embed API)
 * - https://www.google.com/maps?q=...&output=embed  (la forma sin clave que usa el seed)
 */
export function esEmbedGoogleMaps(valor: string): boolean {
  let u: URL;
  try {
    u = new URL(valor);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.hostname !== 'www.google.com' || u.username || u.password || u.port) return false;
  if (u.pathname === '/maps/embed' || u.pathname.startsWith('/maps/embed/v1/')) return true;
  return u.pathname === '/maps' && u.searchParams.get('output') === 'embed';
}

export const MENSAJE_EMBED_GOOGLE_MAPS = 'Pega la dirección de "Insertar un mapa" de Google Maps (https://www.google.com/maps/embed?...)';
