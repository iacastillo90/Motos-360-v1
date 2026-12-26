/**
 * Consentimiento de cookies (tarea 7.2). Guarda en el navegador lo que la persona eligió en el aviso.
 *
 * Categorías:
 *   necesarias  siempre activas: carro, sesión del panel (cookie HttpOnly de la API) y esta misma elección.
 *   analitica   opcional: medir visitas y el embudo de compra (tarea 7.3). Apagada hasta que se acepte.
 *
 * Se guarda en localStorage con versión y fecha. Si cambia lo que se pide (p. ej. una categoría nueva),
 * se sube VERSION y el aviso vuelve a aparecer para todos.
 * Nada de analítica se carga sin `tieneConsentimiento('analitica')`: ver src/lib/analytics.ts.
 */

export type Categoria = 'necesarias' | 'analitica';

export interface Eleccion {
  /** Versión del aviso aceptado o rechazado */
  v: number;
  /** Fecha de la elección (ISO 8601) */
  fecha: string;
  analitica: boolean;
}

export const VERSION = 1;
const CLAVE = 'motos360:consentimiento';
const EVENTO = 'motos360:consentimiento';

function leer(): Eleccion | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    return v && v.v === VERSION && typeof v.fecha === 'string' && typeof v.analitica === 'boolean' ? v : null;
  } catch {
    return null;
  }
}

let eleccion: Eleccion | null = typeof localStorage === 'undefined' ? null : leer();
let reabierto = false;

const avisar = () => window.dispatchEvent(new Event(EVENTO));

/** La elección guardada, o null si la persona todavía no elige (o eligió en una versión anterior). */
export const eleccionActual = () => eleccion;

/** true si la categoría está permitida. Las necesarias siempre; la analítica solo si se aceptó. */
export const tieneConsentimiento = (c: Categoria) => c === 'necesarias' || eleccion?.analitica === true;

/** true si el aviso está abierto porque la persona lo pidió desde el pie (no por falta de elección). */
export const fueReabierto = () => reabierto;

/** Hay que mostrar el aviso: no hay elección vigente o la persona lo volvió a abrir desde el pie. */
export const mostrarAviso = () => reabierto || !eleccion;

/** Guarda la elección (Aceptar = analítica sí; Rechazar = solo las necesarias) y cierra el aviso. */
export function elegir(analitica: boolean) {
  eleccion = { v: VERSION, fecha: new Date().toISOString(), analitica };
  reabierto = false;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(eleccion));
  } catch {
    /* modo privado: la elección dura lo que la pestaña */
  }
  avisar();
}

/** Vuelve a mostrar el aviso (enlace "Preferencias de cookies" del pie). */
export function reabrirAviso() {
  reabierto = true;
  avisar();
}

/** Llama a cb cada vez que cambia la elección o se reabre el aviso (también desde otra pestaña). Devuelve cómo dejar de escuchar. */
export function suscribir(cb: () => void) {
  const alCambiar = (e: Event) => {
    if (e.type === 'storage') {
      if ((e as StorageEvent).key !== CLAVE) return;
      eleccion = leer();
    }
    cb();
  };
  window.addEventListener(EVENTO, alCambiar);
  window.addEventListener('storage', alCambiar);
  return () => {
    window.removeEventListener(EVENTO, alCambiar);
    window.removeEventListener('storage', alCambiar);
  };
}
