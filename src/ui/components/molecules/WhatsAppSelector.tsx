import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { CONTACTO, whatsappLink } from '../../../config/site';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';

const MENSAJE_BASE = 'Hola Motos 360, quiero hacer una consulta';

/** Saca el texto prellenado de un enlace https://wa.me/...?text=... */
function mensajeDe(href: string) {
  try {
    return new URL(href).searchParams.get('text') || MENSAJE_BASE;
  } catch {
    return MENSAJE_BASE;
  }
}

/**
 * Selector de WhatsApp: la empresa tiene dos números. Cualquier enlace a wa.me del sitio
 * (botón flotante, barra superior, fichas, Contacto, checkout…) abre esta ventana para que
 * el cliente elija a cuál escribir, conservando el mensaje que traía el botón.
 */
export const WhatsAppSelector: React.FC = () => {
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    const alHacerClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const enlace = (e.target as Element | null)?.closest?.('a[href^="https://wa.me/"]') as HTMLAnchorElement | null;
      if (!enlace || enlace.dataset.waDirecto !== undefined) return;
      e.preventDefault();
      setMensaje(mensajeDe(enlace.href));
    };
    document.addEventListener('click', alHacerClic, true);
    return () => document.removeEventListener('click', alHacerClic, true);
  }, []);

  useEffect(() => {
    if (mensaje === null) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMensaje(null);
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [mensaje]);

  return (
    <AnimatePresence>
      {mensaje !== null && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setMensaje(null)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wa-selector-titulo"
            className="relative w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-white/10 bg-superficie p-6 shadow-2xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMensaje(null)}
              aria-label="Cerrar"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-neutral-400 hover:bg-white/10 hover:text-texto transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 pr-10">
              <span className="zona-oscura flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#25D366] to-[#128C7E] text-white">
                <WhatsAppIcon size={24} />
              </span>
              <div>
                <h2 id="wa-selector-titulo" className="font-titulo font-bold text-2xl uppercase tracking-wide text-texto">
                  Escríbenos por WhatsApp
                </h2>
                <p className="text-sm text-neutral-400">Elige el número al que quieres escribir</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              {CONTACTO.whatsapps.map((wa) => (
                <a
                  key={wa.numero}
                  href={whatsappLink(mensaje, wa.numero)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-wa-directo=""
                  onClick={() => setMensaje(null)}
                  className="flex items-center gap-3 rounded-xl bg-[#25D366] px-5 py-4 font-titulo font-bold text-xl tracking-wide text-black hover:brightness-110 transition"
                >
                  <WhatsAppIcon size={22} />
                  <span>{wa.texto}</span>
                </a>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
