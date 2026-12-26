import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { contenido, sitioCargado } from '../../../data/sitio';
import { EVENTO_OFERTA_ASISTENTE, leerAsistente } from '../../../lib/asistente';
import { abrirChat } from '../../../lib/embudo';

// El widget completo se descarga recién al abrirlo (chunk aparte, < 30 kB gzip: npm run tamano-js lo revisa)
const WidgetAsistente = lazy(() => import('./WidgetAsistente'));

/**
 * Botón flotante del asistente (docs/CHATBOT.md 7.5). Solo aparece si el dueño lo activó en el panel
 * (sitio.asistente.activo), nunca en /admin, y recién después de montar: el HTML dibujado en el build
 * no lo trae, así un cambio del interruptor no deja un botón muerto en las páginas ya publicadas.
 */
export function BurbujaAsistente() {
  const { pathname } = useLocation();
  const [montado, setMontado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  // Hay una oferta o respuesta guardada que el cliente todavía no vio
  const [aviso, setAviso] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMontado(true);
    const alLlegar = () => setAviso(true);
    window.addEventListener(EVENTO_OFERTA_ASISTENTE, alLlegar);
    return () => window.removeEventListener(EVENTO_OFERTA_ASISTENTE, alLlegar);
  }, []);

  const activo = montado && sitioCargado() && contenido().asistente?.activo === true && !pathname.startsWith('/admin');
  if (!activo) return null;
  const hayConversacion = montado && leerAsistente().historial.length > 0;

  return (
    <>
      <button
        ref={boton}
        data-zona="asistente"
        type="button"
        onClick={() => {
          setAviso(false);
          setAbierto(true);
          abrirChat();
        }}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-label={aviso ? 'Abrir asistente (tienes un mensaje nuevo)' : hayConversacion ? 'Volver al asistente' : 'Abrir asistente: busca repuestos y resuelve dudas'}
        className="fixed bottom-[5.5rem] right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-superficie text-texto shadow-[0_8px_30px_rgb(0_0_0/calc(0.5*var(--sombra)))] hover:border-marca focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5.1A8 8 0 1 1 21 12z" />
          <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" />
        </svg>
        {aviso && <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-marca" aria-hidden="true" />}
      </button>
      {abierto && (
        <Suspense fallback={<p role="status" className="fixed bottom-36 right-6 z-50 rounded-md bg-superficie px-3 py-2 text-xs text-suave">Abriendo el asistente…</p>}>
          <WidgetAsistente cerrar={() => setAbierto(false)} />
        </Suspense>
      )}
    </>
  );
}
