import { useSyncExternalStore } from 'react';

/**
 * Modo claro u oscuro de la tienda. El claro es el modo por defecto, aunque el equipo de la persona
 * esté en oscuro: solo cambia si toca el botón del menú, y la elección queda guardada en su navegador.
 *
 * El modo es la clase `dark` en <html>; los colores de cada uno están en src/index.css («MODO CLARO Y
 * OSCURO»). public/tema.js hace lo mismo antes de pintar la página, para que no parpadee: si aquí
 * cambia la clave, el color de la barra o la regla del panel, hay que cambiarlo también allá.
 */
export type Tema = 'claro' | 'oscuro';

export const CLAVE_TEMA = 'motos360:tema';
const EVENTO = 'motos360:tema';
/** Color de la barra del navegador en celular (<meta name="theme-color">). */
const COLOR_BARRA: Record<Tema, string> = { claro: '#f5f6f8', oscuro: '#0B0B0E' };

const esPanel = () => /^\/admin(\/|$)/.test(window.location.pathname);

function leer(): Tema {
  try {
    return localStorage.getItem(CLAVE_TEMA) === 'oscuro' ? 'oscuro' : 'claro';
  } catch {
    return 'claro';
  }
}

let elegido: Tema = typeof window === 'undefined' ? 'claro' : leer();

/** Pone en <html> el modo elegido. El panel del dueño va siempre en oscuro. */
export function aplicarTema() {
  const tema: Tema = esPanel() ? 'oscuro' : elegido;
  document.documentElement.classList.toggle('dark', tema === 'oscuro');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[tema]);
  window.dispatchEvent(new Event(EVENTO));
}

let fin: ReturnType<typeof setTimeout> | undefined;

/** Cambia el modo y lo guarda para las próximas visitas. */
export function elegirTema(tema: Tema) {
  elegido = tema;
  try {
    localStorage.setItem(CLAVE_TEMA, tema);
  } catch {
    /* modo privado: la elección dura lo que la pestaña */
  }
  const { classList } = document.documentElement;
  classList.add('cambiando-tema');
  clearTimeout(fin);
  fin = setTimeout(() => classList.remove('cambiando-tema'), 300);
  aplicarTema();
}

// Si lo cambian en otra pestaña, esta también cambia. Se escucha desde que carga el archivo, y no al montar
// el botón, para no perder un cambio que llegue mientras la página se está dibujando.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== CLAVE_TEMA) return;
    elegido = leer();
    aplicarTema();
  });
}

function suscribir(cb: () => void) {
  window.addEventListener(EVENTO, cb);
  return () => window.removeEventListener(EVENTO, cb);
}

const actual = (): Tema => (document.documentElement.classList.contains('dark') ? 'oscuro' : 'claro');

/** El modo que se está viendo. */
export const useTema = (): Tema => useSyncExternalStore(suscribir, actual, () => 'claro');
