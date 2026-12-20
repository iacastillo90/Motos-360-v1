import { useEffect, useRef } from 'react';

/** Elementos que reciben el foco con Tab. */
const ENFOCABLES =
  'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]):not([tabindex="-1"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Comportamiento de teclado de una ventana (diálogo, menú móvil o panel de filtros), WCAG 2.4.3 y 2.1.2:
 * - al abrir lleva el foco adentro (al elemento `inicial`, un selector CSS, o al primero que se pueda enfocar);
 * - Tab y Shift+Tab dan la vuelta dentro de la ventana, sin salir al fondo;
 * - Escape la cierra;
 * - al cerrar devuelve el foco al elemento que lo tenía antes de abrir (si el foco quedó perdido o adentro).
 *
 * Devuelve la ref que va en el contenedor de la ventana.
 */
export function useDialogo<T extends HTMLElement = HTMLDivElement>(abierto: boolean, cerrar: () => void, inicial?: string) {
  const ref = useRef<T>(null);
  const alCerrar = useRef(cerrar);
  useEffect(() => {
    alCerrar.current = cerrar;
  });

  useEffect(() => {
    const caja = ref.current;
    if (!abierto || !caja) return;
    const origen = document.activeElement as HTMLElement | null;
    const enfocables = () => [...caja.querySelectorAll<HTMLElement>(ENFOCABLES)].filter((el) => !el.closest('[hidden],[inert]'));
    (caja.querySelector<HTMLElement>(inicial ?? ENFOCABLES) ?? caja).focus();

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        alCerrar.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const lista = enfocables();
      const activo = document.activeElement;
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      if (!primero) {
        e.preventDefault();
        return;
      }
      if (e.shiftKey && (activo === primero || !caja.contains(activo))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (activo === ultimo || !caja.contains(activo))) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      const activo = document.activeElement;
      // Solo se devuelve si el foco quedó perdido (en <body> o en un elemento que ya no está) o dentro de la ventana
      if (origen?.isConnected && (!activo || activo === document.body || !activo.isConnected || caja.contains(activo))) origen.focus();
    };
  }, [abierto, inicial]);

  return ref;
}
