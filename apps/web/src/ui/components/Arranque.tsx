import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { cargarCatalogo, catalogoCargado } from '../../data/catalogo';
import { cargarSitio, sitioCargado } from '../../data/sitio';
import { registrarHerramientasWebMCP } from '../../agentes/webmcp';
import { CONTACTO, whatsappLink } from '../../config/site';
import { Logo } from './atoms/Logo';

type Estado = 'cargando' | 'listo' | 'error';

/** Trae el contenido del sitio y el catálogo desde la API (lo usan main.tsx y Arranque). */
export const cargarDatos = () => Promise.all([cargarSitio(), cargarCatalogo()]).then(() => undefined);
const datosListos = () => sitioCargado() && catalogoCargado();

/**
 * Antes de dibujar la tienda trae desde la API el catálogo (productos, motos, familias) y el
 * contenido del sitio (contacto, textos, buscador...), tal como el dueño los dejó en /admin. Mientras tanto muestra el logo; si la API no responde,
 * ofrece reintentar o escribir por WhatsApp. Si main.tsx ya los trajo (página dibujada en el build), no los vuelve a pedir.
 */
export function Arranque({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>(() => (datosListos() ? 'listo' : 'cargando'));

  const cargar = useCallback(() => {
    setEstado('cargando');
    cargarDatos()
      .then(() => setEstado('listo'))
      .catch(() => setEstado('error'));
  }, []);

  useEffect(() => {
    if (!datosListos()) cargar();
  }, [cargar]);

  // Herramientas para agentes del navegador (WebMCP), con el catálogo ya cargado
  useEffect(() => {
    if (estado === 'listo') registrarHerramientasWebMCP();
  }, [estado]);

  if (estado === 'listo') return <>{children}</>;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-fondo px-6 text-center text-texto font-cuerpo" aria-busy={estado === 'cargando'}>
      <Logo className="h-16 w-auto" />
      {estado === 'cargando' ? (
        <div role="status" className="mt-8 flex flex-col items-center gap-3">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-marca" aria-hidden />
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Cargando catálogo</span>
        </div>
      ) : (
        <div role="alert" className="mt-8 max-w-sm">
          <p className="font-titulo text-2xl font-extrabold uppercase">No pudimos cargar la tienda</p>
          <p className="mt-2 text-sm text-suave">Puede ser tu conexión o una pausa del servidor. Intenta de nuevo en unos segundos.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button onClick={cargar} className="rounded-lg bg-marca px-5 py-3 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro">
              Reintentar
            </button>
            <a href={whatsappLink()} className="rounded-lg border border-white/20 px-5 py-3 font-mono text-xs uppercase tracking-wider text-neutral-300 hover:text-texto">
              Escribir por WhatsApp
            </a>
          </div>
          {CONTACTO.whatsappTexto && <p className="mt-4 font-mono text-[11px] text-suave">{CONTACTO.whatsappTexto}</p>}
        </div>
      )}
    </div>
  );
}
