import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { esEmbedGoogleMaps } from '@motos360/shared';
import { CONTACTO, SITE } from '../../../config/site';
import { NuevaPestana } from '../atoms/NuevaPestana';

/**
 * Mapa de Google que se carga solo con un clic (decisión del dueño, opción A).
 * Al abrir la página se ve un recuadro liviano, dibujado con CSS (sin imágenes ni nada de Google), con
 * la dirección, el botón "Ver mapa" y un enlace a Google Maps. El iframe de Google, con sus cookies
 * y sus ~500 kB, se inserta recién al pulsar el botón, y el foco pasa al mapa.
 */
export function MapaDiferido({ titulo, className = '', claseMapa = '', abajo = false }: {
  titulo: string;
  /** Clases del contenedor (recuadro y mapa). */
  className?: string;
  /** Clases solo del iframe (filtros de color). */
  claseMapa?: string;
  /** El recuadro pone su contenido abajo (cuando arriba hay una tarjeta encima del mapa). */
  abajo?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const mapa = useRef<HTMLIFrameElement>(null);
  const direccion = [CONTACTO.direccion, CONTACTO.region].filter(Boolean).join(', ');
  // Solo embeds de Google Maps (la API ya los filtra; esto es la segunda barrera)
  const embed = SITE.mapsEmbed && esEmbedGoogleMaps(SITE.mapsEmbed) ? SITE.mapsEmbed : '';

  useEffect(() => {
    if (visible) mapa.current?.focus();
  }, [visible]);

  if (visible && embed)
    return (
      <iframe
        ref={mapa}
        title={titulo}
        src={embed}
        className={`h-full w-full ${claseMapa} ${className}`}
        style={{ border: 0 }}
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      />
    );

  return (
    <div
      data-mapa-diferido=""
      className={`relative flex h-full w-full flex-col items-center gap-3 overflow-hidden bg-superficie p-4 text-center ${abajo ? 'justify-end pb-6' : 'justify-center'} ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <MapPin size={28} className="text-marca" aria-hidden="true" />
      {direccion && <p className="max-w-xs text-sm text-texto">{direccion}</p>}
      {embed && (
        <button
          type="button"
          onClick={() => setVisible(true)}
          className="min-h-11 rounded-md bg-marca px-5 py-2 font-racing text-sm font-bold uppercase tracking-wider text-texto hover:bg-marca-oscuro"
        >
          Ver mapa<span className="sr-only"> (carga Google Maps)</span>
        </button>
      )}
      {SITE.mapsLink && (
        <a href={SITE.mapsLink} target="_blank" rel="noopener noreferrer" className="text-xs text-suave underline underline-offset-2 hover:text-texto">
          Abrir en Google Maps
          <NuevaPestana />
        </a>
      )}
      <p className="text-[10px] text-suave">El mapa lo entrega Google y se carga solo si lo pides.</p>
    </div>
  );
}
