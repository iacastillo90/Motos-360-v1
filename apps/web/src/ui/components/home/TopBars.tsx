import React from 'react';
import { Link } from 'react-router-dom';
import { Truck, MapPin, CreditCard, Building2, Clock } from 'lucide-react';
import { CONTACTO, SITE, whatsappLink } from '../../../config/site';
import { txt } from '../../../data/sitio';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { NuevaPestana } from '../atoms/NuevaPestana';

/** Barra de anuncio + barra de información. El anuncio y los datos se editan en el panel → Sitio. */
export const TopBars: React.FC = () => (
  <div className="relative z-50">
    <div className="bg-marca text-texto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-8 flex items-center justify-center gap-2 text-[11px] sm:text-xs font-semibold text-center">
        <span className="hidden sm:inline-flex px-2 py-0.5 rounded-sm bg-black/25 font-mono text-[10px] tracking-widest">
          IMPORTADORA DIRECTA
        </span>
        <Truck size={14} className="shrink-0" />
        <span className="truncate">
          {txt(SITE.anuncio)}
          <span className="hidden md:inline"> · {SITE.despacho}</span>
        </span>
      </div>
    </div>
    <div className="hidden md:block bg-superficie border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between text-[11px] font-mono text-neutral-400">
        <div className="flex items-center gap-5">
          <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-texto transition-colors">
            <WhatsAppIcon size={13} className="text-whatsapp-texto" />
            Asesoría técnica: <span className="text-texto">{CONTACTO.whatsappTexto}</span>
          </a>
          <a href={SITE.mapsLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-texto transition-colors">
            <MapPin size={13} className="text-marca" />
            Local: <span className="text-texto">{CONTACTO.direccion}</span>
            <NuevaPestana />
          </a>
          <span className="hidden lg:flex items-center gap-1.5">
            <Clock size={13} className="text-marca" />
            {CONTACTO.horarioSemana}
          </span>
        </div>
        <div className="flex items-center gap-5">
          <span className="hidden lg:flex items-center gap-1.5">
            <CreditCard size={13} className="text-marca" />
            {SITE.cuotas}
          </span>
          <Link to="/mayoristas" className="flex items-center gap-1.5 text-marca-claro hover:text-texto transition-colors font-bold">
            <Building2 size={13} />
            Venta por mayor
          </Link>
        </div>
      </div>
    </div>
  </div>
);
