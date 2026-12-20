import { useCallback, useRef } from 'react';

export interface NeonFlicker {
  /** Ref para cada elemento con luz neón (se pueden registrar varios). */
  neonRef: (el: HTMLElement | null) => (() => void) | void;
  /** Ráfaga corta de encendido, por ejemplo al hacer clic en un botón. */
  triggerBurst: () => void;
}

// Ráfaga de encendido: 0,3 → 1 → 0,4 → 1 → 0,85 → 1 en 450 ms
const RAFAGA: Keyframe[] = [
  { opacity: 0.3, offset: 0 },
  { opacity: 1, offset: 0.13 },
  { opacity: 0.4, offset: 0.31 },
  { opacity: 1, offset: 0.49 },
  { opacity: 0.85, offset: 0.71 },
  { opacity: 1, offset: 1 },
];

const reducirMovimiento = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Luz neón del hero sin estado de React.
 *
 * El parpadeo periódico es CSS: la clase `anim-neon` de `ui/components/animaciones.css`, que se
 * pone en los mismos elementos. Este hook solo agrega la ráfaga al hacer clic, con la Web
 * Animations API (`element.animate`), así que nunca vuelve a dibujar el componente.
 * Con "reducir movimiento" la ráfaga no corre.
 */
export function useNeonFlicker(): NeonFlicker {
  const elementos = useRef(new Set<HTMLElement>());

  const neonRef = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    elementos.current.add(el);
    return () => {
      elementos.current.delete(el);
    };
  }, []);

  const triggerBurst = useCallback(() => {
    if (reducirMovimiento()) return;
    for (const el of elementos.current) {
      if (typeof el.animate === 'function') el.animate(RAFAGA, { duration: 450, easing: 'linear' });
    }
  }, []);

  return { neonRef, triggerBurst };
}
