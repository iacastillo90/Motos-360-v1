/**
 * Lo mínimo del asistente que va en el JS inicial de la tienda (docs/CHATBOT.md, 5.4 y 7.5):
 * la conversación guardada en sessionStorage y el aviso de "vio una ficha" / "agregó al carro".
 * El widget completo (ui/components/asistente/WidgetAsistente.tsx) se descarga recién al abrirlo.
 *
 * Las peticiones van sin cookies (no leen la sesión del panel) pero con X-Motos360, que la API exige
 * en todo POST (middlewares/origen.ts).
 */
import type { RespuestaAsistente } from '@motos360/shared';
import { pedir } from './api';

/** Clave de sessionStorage: se pierde al cerrar la pestaña. */
export const CLAVE_ASISTENTE = 'motos360:asistente';
/** Evento de window: llegó una oferta de seguir por WhatsApp por un evento de la tienda (ya está en el historial). */
export const EVENTO_OFERTA_ASISTENTE = 'motos360:asistente-oferta';

export interface ConversacionAsistente {
  id: string;
  token: string;
}

/** Una línea del historial: lo que escribió o eligió el cliente, o una respuesta de la API. */
export type EntradaAsistente =
  | { de: 'cliente'; texto: string }
  | { de: 'asistente'; bloques: RespuestaAsistente['bloques']; botones: RespuestaAsistente['botones']; ia?: boolean; oferta?: RespuestaAsistente['oferta'] };

export interface GuardadoAsistente {
  conversacion?: ConversacionAsistente;
  historial: EntradaAsistente[];
}

/** Lo guardado en esta pestaña (historial vacío si no hay nada o está dañado). */
export function leerAsistente(): GuardadoAsistente {
  try {
    const g = JSON.parse(sessionStorage.getItem(CLAVE_ASISTENTE) ?? 'null');
    if (g && Array.isArray(g.historial)) return g;
  } catch {
    /* sin sessionStorage o dato dañado */
  }
  return { historial: [] };
}

/** Guarda la conversación (solo las últimas 40 líneas). */
export function guardarAsistente(g: GuardadoAsistente) {
  try {
    sessionStorage.setItem(CLAVE_ASISTENTE, JSON.stringify({ ...g, historial: g.historial.slice(-40) }));
  } catch {
    /* modo privado: el historial dura lo que el widget esté abierto */
  }
}

/** POST a /v1/asistente/* sin cookies y con el encabezado anti-CSRF. */
export const postAsistente = <T>(ruta: string, json: unknown) =>
  pedir<T>(`/v1/asistente/${ruta}`, { method: 'POST', json, publico: true, headers: { 'X-Motos360': '1' }, timeoutMs: 12000 });

/** Conversación abierta en esta pestaña (o null si el cliente nunca escribió al asistente). */
export function conversacionGuardada(): ConversacionAsistente | null {
  const c = leerAsistente().conversacion;
  return c && typeof c.id === 'string' && typeof c.token === 'string' ? c : null;
}

/**
 * La tienda avisa que el cliente vio una ficha o agregó al carro. Solo si ya hay una conversación en
 * esta pestaña: si el cliente nunca abrió el chat, no se manda nada. Nunca interrumpe la compra.
 */
export function avisarAsistente(evento: 'ver_ficha' | 'agregar_carro', productoId: string) {
  const conversacion = typeof window === 'undefined' ? null : conversacionGuardada();
  if (!conversacion) return;
  postAsistente<{ oferta?: RespuestaAsistente['oferta'] }>('eventos', { conversacion, evento, productoId })
    .then((r) => {
      if (!r.oferta) return;
      // Queda en el historial: el cliente la ve al abrir el chat (o al tiro, si está abierto)
      const g = leerAsistente();
      guardarAsistente({ ...g, historial: [...g.historial, { de: 'asistente', bloques: [], botones: [], oferta: r.oferta }] });
      window.dispatchEvent(new Event(EVENTO_OFERTA_ASISTENTE));
    })
    .catch(() => {});
}
