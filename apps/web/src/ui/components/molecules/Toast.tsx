import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../atoms/Icon';
import { useProducts } from '../../../core/application/useProducts';

/**
 * Aviso breve de confirmación. Se muestra abajo y se cierra solo a los 7 s. Mientras tiene el mouse
 * encima o el foco adentro no se cierra, y al salir vuelve a contar (WCAG 2.2.1).
 */
export const Toast: React.FC = () => {
  const { toast, hideToast } = useProducts();
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (!toast || pausado) return;
    const t = setTimeout(hideToast, 7000);
    return () => clearTimeout(t);
  }, [toast, hideToast, pausado]);

  return createPortal(
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4 sm:bottom-6 sm:justify-start sm:left-6 sm:right-auto">
      {toast && (
        <div
          key={toast.id}
          onMouseEnter={() => setPausado(true)}
          onMouseLeave={() => setPausado(false)}
          onFocus={() => setPausado(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setPausado(false)}
          className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border border-marca/50 bg-superficie p-4 text-texto shadow-[0_0_24px_color-mix(in_srgb,var(--color-marca)_35%,transparent)] animate-[toast-in_200ms_ease-out]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <Icon name="check" size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-widest text-marca">{toast.title}</p>
            <p className="mt-0.5 text-sm text-neutral-200">{toast.message}</p>
          </div>
          <button onClick={hideToast} aria-label="Cerrar aviso" className="p-1 text-neutral-400 hover:text-texto">
            <Icon name="x" size={16} />
          </button>
        </div>
      )}
      <style>{`@keyframes toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </div>,
    document.body
  );
};
