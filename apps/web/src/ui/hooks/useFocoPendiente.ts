import { useCallback, useEffect, useRef } from 'react';

/**
 * Foco a un destino lógico cuando una parte de la página se reemplaza (WCAG 2.4.3): un formulario por su
 * aviso de éxito, el aviso por el formulario otra vez, o una sección que se cierra. Si no, el elemento con
 * el foco desaparece y el foco cae en <body>.
 *
 * `enfocar(selector)` deja pedido el foco; se aplica después del siguiente render, cuando el destino ya existe.
 */
export function useFocoPendiente() {
  const pendiente = useRef<string | null>(null);
  useEffect(() => {
    if (!pendiente.current) return;
    document.querySelector<HTMLElement>(pendiente.current)?.focus();
    pendiente.current = null;
  });
  return useCallback((selector: string) => {
    pendiente.current = selector;
  }, []);
}
