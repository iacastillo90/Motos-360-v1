import React from 'react';
import { SimplePageLayout } from '../components/templates/PageLayout';
import { Link } from 'react-router-dom';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const AboutUsPage: React.FC = () => {
  return (
    <SimplePageLayout>

      {/* Main Content */}
      <section className="py-16 lg:py-24 bg-[#0f0f0f]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 text-center">
          
          <div className="inline-flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest px-3 py-1.5 rounded-full bg-[#140B06] border border-white/10 shadow-lg">
            <span className="w-2 h-2 bg-[#f05212] rounded-full animate-pulse shadow-[0_0_8px_#f05212]" />
            <span>QUIENES SOMOS - TRAYECTORIA</span>
          </div>
          
          <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
            EN <span className="text-[#f05212]">TODO MOTO</span>
          </h2>
          
          <p className="text-base sm:text-lg text-neutral-300 max-w-3xl mx-auto leading-relaxed">
            Somos Importadora Asia Pacifico SpA, dedicada a la comercializacion y distribucion de repuestos, accesorios y motocicletas al por mayor y menor en todo Chile.
          </p>
        </div>
      </section>

      {/* Core Values Section */}
      <section className="py-12 lg:py-24 bg-[#0f0f0f]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          <div className="text-center">
            <div className="w-16 h-16 rounded-full bg-[#f05212]/20 border-2 border-[#f05212]/40 flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl font-bold font-racing text-[#ff6900]">20+</span>
            </div>
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-2">Anios de Experiencia</h3>
            <p className="text-xs text-[#8a8aa3] font-mono">En el mercado de motocicletas chiliano</p>
          </div>

          <div className="text-center">
            <div className="w-16 h-16 rounded-full bg-[#f05212]/20 border-2 border-[#f05212]/40 flex items-center justify-center mx-auto mb-4">
              <Icon name="truck" size={28} className="text-[#ff6900]" />
            </div>
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-2">Envio Nacional</h3>
            <p className="text-xs text-[#8a8aa3] font-mono">Envio gratis en Region Metropolitana</p>
          </div>

          <div className="text-center">
            <div className="w-16 h-16 rounded-full bg-[#f05212]/20 border-2 border-[#f05212]/40 flex items-center justify-center mx-auto mb-4">
              <Icon name="shield" size={28} className="text-[#ff6900]" />
            </div>
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-2">Garantia Total</h3>
            <p className="text-xs text-[#8a8aa3] font-mono">Soporte tecnico y garantia en todos los productos</p>
          </div>
        </div>
      </section>

      {/* Mission Section */}
      <section className="py-12 lg:py-24 bg-[#0f0f0f]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-[#140B06] border border-white/15 p-8 rounded-sm shadow-[0_0_20px_rgba(240,82,18,0.1)] space-y-4">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-3 h-3 bg-[#f05212] rounded-xs shadow-[0_0_10px_#f05212]" />
              <h2 className="text-2xl font-bold font-racing uppercase text-white tracking-wider">
                Nuestra Mision
              </h2>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed font-sans">
              Proveer a nuestros clientes a lo largo de todo Chile una oferta integral de repuestos y accesorios de excelente calidad y precios competitivos.
            </p>
          </div>
        </div>
      </section>

      {/* Vision Section */}
      <section className="py-12 lg:py-24 bg-[#0f0f0f]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-[#140B06] border border-white/15 p-8 rounded-sm shadow-[0_0_20px_rgba(240,82,18,0.1)] space-y-4">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-3 h-3 bg-[#f05212] rounded-xs shadow-[0_0_10px_#f05212]" />
              <h2 className="text-2xl font-bold font-racing uppercase text-white tracking-wider">
                Nuestra Vision
              </h2>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed font-sans">
              Ser la empresa líder en distribución de repuestos y accesorios de motos en Chile, reconocida por disponibilidad inmediata y excelencia operacional.
            </p>
          </div>
        </div>
      </section>
    </SimplePageLayout>
  );
};
