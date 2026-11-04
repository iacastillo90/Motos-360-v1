import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';

export const Footer: React.FC = () => {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (email) {
      setSubscribed(true);
      setTimeout(() => {
        setEmail('');
      }, 2000);
    }
  };

  return (
    <footer className="bg-[#0f0f0f] border-t border-white/10 text-neutral-300 pt-12 sm:pt-16 pb-10 sm:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Footer Grid - Responsive Layout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 sm:gap-8 lg:gap-10 pb-10 sm:pb-12 border-b border-white/10">
          {/* Brand & Mission Column */}
          <div className="lg:col-span-2 space-y-4">
            <a
              href="#"
              className="flex items-center gap-2"
            >
              <img
                src="/assets/Logo_Blanco2.png"
                alt="Logo Marca"
                className="h-8 w-auto sm:h-10 object-contain"
              />
            </a>

            <p className="text-xs text-[#8a8aa3] max-w-xs sm:max-w-sm leading-relaxed">
              Desarrollo y distribución de componentes de motor y ciclo de alto rendimiento para motos deportivas, tandas en circuito y escuderías federadas.
            </p>

            <div className="pt-2 text-xs font-mono text-[#ff6900] space-y-1">
              <div className="flex items-center gap-2">
                <Icon name="phone" size={12} className="text-[#f05212] sm:size-[14]" />
                <span className="text-[10px] sm:text-sm">Boxes Hotline: +56 9 4592 1102</span>
              </div>
              <div className="flex items-center gap-2">
                <Icon name="mail" size={12} className="text-[#f05212] sm:size-[14]" />
                <span className="text-[10px] sm:text-sm">info@todomoto.com</span>
              </div>
            </div>
          </div>

          {/* Quick Nav Links - Mobile: stacked, Desktop: columns */}
          <div>
            <h4 className="text-xs font-bold font-racing uppercase tracking-wider text-white mb-3">
              Componentes Pista
            </h4>
            <ul className="space-y-2 text-xs text-[#8a8aa3]">
              <li>
                <a href="#catalogo" className="hover:text-white transition-colors">
                  Baterías Quick Starter AGM
                </a>
              </li>
              <li>
                <a href="#catalogo" className="hover:text-white transition-colors">
                  Filtros de Aceite Ultra-Flow
                </a>
              </li>
              <li>
                <a href="#catalogo" className="hover:text-white transition-colors">
                  Cadenas 525 X-Ring Gold
                </a>
              </li>
              <li className="sm:hidden">
                <a href="#catalogo" className="hover:text-white transition-colors">
                  Bujías Sovkó Láser Iridio
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold font-racing uppercase tracking-wider text-white mb-3">
              Servicios Técnicos
            </h4>
            <ul className="space-y-2 text-xs text-[#8a8aa3]">
              <li>
                <a href="#compatibilidad" className="hover:text-white transition-colors">
                  Buscador de Compatibilidad
                </a>
              </li>
              <li>
                <a href="#ingenieria" className="hover:text-white transition-colors">
                  Certificaciones de Banco Dyno
                </a>
              </li>
              <li className="sm:hidden">
                <a href="#testimonios" className="hover:text-white transition-colors">
                  Telemetría de Pilotos
                </a>
              </li>
            </ul>
          </div>

          {/* Newsletter Subscription - Collapsed on mobile */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-bold font-racing uppercase tracking-wider text-white mb-3">
              Boletín Técnico & Ofertas
            </h4>
            <p className="text-xs text-[#8a8aa3] mb-3">
              Recibe fichas técnicas de nuevos lanzamientos y descuentos exclusivos.
            </p>

            {subscribed ? (
              <div className="p-2.5 bg-[#140B06] border border-emerald-500/50 rounded-xs text-xs text-emerald-400 flex items-center gap-1.5 font-mono">
                <Icon name="check" size={12} className="sm:size-[14]" />
                <span>¡Suscrito al canal de Boxes!</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-2">
                <input
                  type="email"
                  required
                  placeholder="tu-email@taller.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#140B06] border border-white/15 px-3 py-1.5 sm:py-2 text-xs text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono placeholder:text-[#8a8aa3]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  fullWidth
                  className="font-racing uppercase tracking-wider text-xs font-bold text-xs"
                >
                  Suscribirme
                </Button>
              </form>
            )}
          </div>
        </div>

        {/* Bottom Legal & Rights Row - Mobile stacked */}
        <div className="pt-6 sm:pt-8 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-xs text-[#8a8aa3]">
          <p className="text-center sm:text-left">
            © 2026 Todo Moto. Todos los derechos reservados.
          </p>
          <div className="flex items-center gap-4 sm:gap-6">
            <span className="hover:text-white cursor-pointer transition-colors">
              Aviso Legal
            </span>
            <span className="hover:text-white cursor-pointer transition-colors">
              Política de Privacidad
            </span>
            <span className="hidden sm:inline-flex hover:text-white cursor-pointer transition-colors">
              Garantía de Competición
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
