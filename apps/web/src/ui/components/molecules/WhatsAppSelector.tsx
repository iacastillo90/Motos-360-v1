import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CONTACTO, mensajeConsulta, whatsappLink } from '../../../config/site';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { NuevaPestana } from '../atoms/NuevaPestana';
import { useDialogo } from '../../hooks/useDialogo';
import { escribirWhatsApp } from '../../../lib/embudo';
import '../animaciones.css';

// Lo que dura la animación de salida (anim-wa-* en animaciones.css)
const SALIDA_MS = 200;

/** Saca el texto prellenado de un enlace https://wa.me/...?text=... */
function mensajeDe(href: string) {
  try {
    return new URL(href).searchParams.get('text') || mensajeConsulta();
  } catch {
    return mensajeConsulta();
  }
}

/**
 * Selector de WhatsApp: la empresa tiene dos números. Cualquier enlace a wa.me del sitio
 * (botón flotante, barra superior, fichas, Contacto, checkout…) abre esta ventana para que
 * el cliente elija a cuál escribir, conservando el mensaje que traía el botón.
 */
export const WhatsAppSelector: React.FC = () => {
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [cerrando, setCerrando] = useState(false);
  /** Producto del botón que abrió la ventana (data-producto en su tarjeta o ficha). */
  const producto = useRef<string | undefined>(undefined);
  const salida = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Cierra con una animación corta (sin animación si el usuario pidió reducir movimiento)
  const cerrar = useCallback(() => {
    if (salida.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setMensaje(null);
      return;
    }
    setCerrando(true);
    salida.current = setTimeout(() => {
      salida.current = undefined;
      setCerrando(false);
      setMensaje(null);
    }, SALIDA_MS);
  }, []);

  useEffect(() => () => clearTimeout(salida.current), []);

  useEffect(() => {
    const alHacerClic = (e: MouseEvent) => {
      const enlace = (e.target as Element | null)?.closest?.('a[href^="https://wa.me/"]') as HTMLAnchorElement | null;
      if (!enlace) return;
      // Ya eligió el número (esta ventana o el asistente): se cuenta y el enlace sigue su curso
      if (enlace.dataset.waDirecto !== undefined) {
        escribirWhatsApp(producto.current);
        producto.current = undefined;
        return;
      }
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      clearTimeout(salida.current);
      salida.current = undefined;
      setCerrando(false);
      producto.current = enlace.closest<HTMLElement>('[data-producto]')?.dataset.producto;
      setMensaje(mensajeDe(enlace.href));
    };
    document.addEventListener('click', alHacerClic, true);
    return () => document.removeEventListener('click', alHacerClic, true);
  }, []);

  // Foco al primer número, Tab sin salir de la ventana, Escape cierra y el foco vuelve al enlace de origen
  const dialogo = useDialogo(mensaje !== null && !cerrando, cerrar, 'a[data-wa-directo]');

  if (mensaje === null) return null;

  return (
    <div
      className="anim-wa-fondo fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      data-cerrando={cerrando ? '' : undefined}
      onClick={cerrar}
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-selector-titulo"
        className="anim-wa-hoja relative w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-white/10 bg-superficie p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={cerrar}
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
              <NuevaPestana />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};
