import React from 'react';
import { SimplePageLayout } from '../components/templates/PageLayout';
import { Link } from 'react-router-dom';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const ContactPage: React.FC = () => {
  return (
    <SimplePageLayout>

      {/* Contact Methods Section */}
      <section className="py-12 lg:py-24 bg-[#0f0f0f]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">

          <div className="inline-flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-4">
            <span className="w-2 h-2 bg-[#f05212] rounded-full animate-pulse shadow-[0_0_8px_#f05212]" />
            <span>ELEGIR TU CANAL</span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing mb-8">
            MANERAS DE <span className="text-[#f05212]">CONTACTAR</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">

          {/* Tienda Fisica */}
          <div className="bg-[#140B06] border border-white/15 p-6 rounded-sm shadow-[0_0_20px_rgba(240,82,18,0.1)] hover:border-[#f05212]/60 transition-all">
            <div className="w-12 h-12 rounded-sm bg-[#f05212]/20 border border-[#f05212]/40 flex items-center justify-center text-[#ff6900] mb-4">
              <Icon name="mapPin" size={24} />
            </div>
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-3">Visita</h3>
            <p className="text-sm text-neutral-300 leading-relaxed mb-2">
              Lira 683, Santiago Centro, Region Metropolitana
            </p>
            <p className="text-xs text-neutral-400 font-mono mb-3">
              Horario: Lun-Sab 9:00 - 19:00
            </p>
            <div className="pt-3 border-t border-white/10">
              <a
                href="mailto:gerencia@todomoto.cl"
                className="text-[#ff6900] font-mono hover:underline block mb-1"
              >
                gerencia@todomoto.cl
              </a>
              <a
                href="tel:+56987654987"
                className="text-[#ff6900] font-mono hover:underline block"
              >
                +56 9 8765 4987
              </a>
            </div>
          </div>

          {/* WhatsApp */}
          <div className="bg-[#140B06] border border-white/15 p-6 rounded-sm shadow-[0_0_20px_rgba(240,82,18,0.1)] hover:border-[#f05212]/60 transition-all">
            <div className="w-12 h-12 rounded-sm bg-[#f05212]/20 border border-[#f05212]/40 flex items-center justify-center text-[#ff6900] mb-4">
              <Icon name="phone" size={24} />
            </div>
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-3">WhatsApp</h3>
            <p className="text-sm text-neutral-300 leading-relaxed mb-2">
              Asesoria tecnica instantanea para consultas de compatibilidad.
            </p>
            <div className="pt-3 border-t border-white/10">
              <a
                href="https://wa.me/56987654987?text=Hola%2C%20necesito%20ayuda%20con%20mis%20repuestos%20de%20moto"
                className="flex items-center gap-2 text-[#ff6900] font-mono hover:underline"
              >
                <Icon name="phone" size={16} />
                Chatear por WhatsApp
              </a>
            </div>
          </div>

          {/* Formulario */}
          <div className="bg-[#140B06] border border-white/15 p-6 rounded-sm shadow-[0_0_20px_rgba(240,82,18,0.1)] hover:border-[#f05212]/60 transition-all">
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-4">Solicitar Cotizacion</h3>
            <form className="space-y-4">
              <div>
                <input
                  type="text"
                  className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                  placeholder="Tu nombre completo"
                />
              </div>
              <div>
                <input
                  type="email"
                  className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                  placeholder="tu@email.com"
                />
              </div>
              <div>
                <textarea
                  rows={3}
                  className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                  placeholder="Describe tu consulta o producto que necesitas..."
                />
              </div>
              <div className="pt-2">
                <Button variant="primary" size="sm" neonGlow className="w-full font-racing text-xs">
                  Enviar Consulta
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Footer Links */}
      <footer className="bg-[#140B06] border-t border-white/10 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <p className="text-xs font-mono text-[#8a8aa3]">
            © 2026 Todo Moto Repuesto — Importadora Asia Pacifico SpA. Todos los derechos reservados.
          </p>
          <p className="text-[11px] font-mono text-[#8a8aa3]">
            Desarrollado y diseñado con estandares de competicion.
          </p>
          <div className="mt-2 flex justify-center gap-6">
            <Link to="/nosotros" className="text-[#8a8aa3] hover:text-white transition-colors text-sm">
              Quienes Somos
            </Link>
            <Link to="/catalog" className="text-[#8a8aa3] hover:text-white transition-colors text-sm">
              Catalogo
            </Link>
            <Link to="/contacto" className="text-white font-mono text-sm">
              Contacto
            </Link>
          </div>
        </div>
      </footer>
    </SimplePageLayout>
  );
};