import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { elegirTema, useTema } from '../../../lib/tema';

/**
 * Interruptor de modo claro y oscuro del menú: un sol y una luna, con una perilla que se desliza
 * sobre el modo activo. La posición sale de la clase `dark` de <html> (CSS), así se ve bien desde
 * el primer pintado, antes de que cargue la app.
 */
export const BotonTema: React.FC<{ className?: string }> = ({ className = '' }) => {
  const oscuro = useTema() === 'oscuro';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={oscuro}
      aria-label="Modo oscuro"
      title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      onClick={() => elegirTema(oscuro ? 'claro' : 'oscuro')}
      className={`group/tema flex h-11 shrink-0 items-center rounded-full ${className}`}
    >
      <span className="relative flex h-8 w-[60px] items-center justify-between rounded-full border border-white/20 bg-hundido/60 px-[7px] text-suave transition-colors group-hover/tema:border-marca">
        <span
          aria-hidden="true"
          className="absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-gradient-to-br from-[#ffd36b] to-[#f59e0b] shadow-[0_1px_4px_rgba(0,0,0,0.3)] transition-[translate] duration-300 ease-out motion-reduce:transition-none dark:translate-x-7 dark:from-[#ff3b30] dark:to-[#a80d14] dark:shadow-[0_0_12px_rgba(255,59,48,0.55)]"
        />
        <Sun size={16} strokeWidth={2.25} aria-hidden="true" className="relative text-[#3b2500] dark:text-suave" />
        <Moon size={16} strokeWidth={2.25} aria-hidden="true" className="relative dark:text-[#ffffff]" />
      </span>
    </button>
  );
};
