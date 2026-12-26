import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { elegir, fueReabierto, suscribir } from '../../../lib/consentimiento';

/**
 * Contenedor del aviso: primero en el <body>, así es lo primero que se alcanza con Tab (y con lector de pantalla).
 * En el sitio publicado ya viene en index.html, a veces con la copia temprana del aviso (ver ahí por qué).
 */
function contenedor() {
  let el = document.getElementById('aviso-cookies');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso-cookies';
    document.body.prepend(el);
  }
  return el;
}

// Mismo estilo para los dos botones: aceptar y rechazar pesan lo mismo.
const BOTON =
  'flex-1 sm:flex-none sm:w-32 min-h-11 rounded-md border border-white/40 bg-white/5 px-5 py-2 text-sm font-semibold text-texto hover:border-white hover:bg-white/15';

/**
 * Aviso de cookies (tarea 7.2). No es modal: se puede seguir usando la tienda, y no se carga
 * ninguna analítica hasta que se acepte. Si se abre desde "Preferencias de cookies" (pie), recibe
 * el foco, y al elegir el foco vuelve a ese enlace.
 */
export default function AvisoCookies() {
  const region = useRef<HTMLElement>(null);
  const origen = useRef<HTMLElement | null>(null);

  // Reemplaza la copia temprana de index.html (mismo texto y lugar: el cambio no se ve). Antes de pintar.
  useLayoutEffect(() => {
    contenedor().querySelectorAll('[data-temprano]').forEach((n) => n.remove());
  }, []);

  useEffect(() => {
    const enfocar = () => {
      if (!fueReabierto()) return;
      const activo = document.activeElement as HTMLElement | null;
      if (activo && !region.current?.contains(activo)) origen.current = activo;
      region.current?.focus();
    };
    enfocar();
    return suscribir(enfocar);
  }, []);

  const responder = (analitica: boolean) => {
    const tenia = region.current?.contains(document.activeElement) ?? false;
    const volver = origen.current?.isConnected ? origen.current : document.getElementById('contenido');
    elegir(analitica);
    // El aviso se cierra: si el foco estaba en él, pasa a donde se abrió (o al contenido principal)
    if (tenia) volver?.focus();
  };

  return createPortal(
    <section
      ref={region}
      tabIndex={-1}
      aria-label="Aviso de cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-white/15 bg-superficie/95 px-4 py-3 text-texto shadow-[0_-8px_30px_rgba(0,0,0,0.5)] backdrop-blur sm:px-6 sm:py-4"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-neutral-200 sm:text-sm">
          Usamos cookies necesarias para que la tienda funcione. Si aceptas, también contaremos visitas y compras,
          con Google Analytics y una medición propia, sin tu nombre ni tus datos de contacto. Puedes cambiar tu elección en el pie de página.{' '}
          <Link to="/privacidad" className="font-semibold text-texto underline underline-offset-2 hover:text-marca-claro">
            Política de privacidad
          </Link>
        </p>
        <div className="flex shrink-0 gap-3">
          <button type="button" onClick={() => responder(false)} className={BOTON}>
            Rechazar
          </button>
          <button type="button" onClick={() => responder(true)} className={BOTON}>
            Aceptar
          </button>
        </div>
      </div>
    </section>,
    contenedor()
  );
}
