import React, { useState } from 'react';
import { CONTACTO, whatsappLink } from '../../config/site';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { PageLayout } from '../components/templates/PageLayout';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';
import { motion } from 'motion/react';

const MOTIVOS: Record<string, string> = {
  tecnico: 'Consulta técnica',
  ventas: 'Ventas y pedidos',
  reclamos: 'Garantía / servicio',
  otro: 'Otros',
};

interface ContactForm {
  nombre: string;
  email: string;
  motivo: string;
  mensaje: string;
}

const EMPTY_FORM: ContactForm = { nombre: '', email: '', motivo: '', mensaje: '' };

/** Arma el texto que se envía por WhatsApp con los datos del formulario. */
function mensajeWhatsApp(f: ContactForm) {
  return [
    'Hola Motos 360, les escribo desde el formulario de contacto.',
    `Nombre: ${f.nombre}`,
    `Correo: ${f.email}`,
    `Motivo: ${MOTIVOS[f.motivo] ?? f.motivo}`,
    `Mensaje: ${f.mensaje}`,
  ].join('\n');
}

export const ContactPage: React.FC = () => {
  const [form, setForm] = useState<ContactForm>(EMPTY_FORM);
  // Último mensaje enviado: mientras exista, se muestra el estado de "mensaje enviado"
  const [enviado, setEnviado] = useState<ContactForm | null>(null);

  const set = (k: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // Sitio estático: el mensaje no sale a ningún servidor. Se confirma en pantalla
  // y se ofrece enviarlo por WhatsApp para que llegue de verdad.
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEnviado(form);
    setForm(EMPTY_FORM);
  };

  return (
    <PageLayout title="Contacto" description="Escríbenos por WhatsApp, llámanos o visítanos en Lira 683, Santiago Centro. Te ayudamos a encontrar el repuesto o la moto que buscas.">
      {/* Hero Section / Header */}
      <section className="relative py-16 sm:py-24 bg-[#0f0f0f] overflow-hidden">
        {/* Background ambient lighting */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-gradient-to-b from-[#f05212]/10 to-transparent pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Badge variant="outline" className="mb-4">CENTRO DE OPERACIONES</Badge>
            <h1 className="text-4xl sm:text-6xl font-extrabold uppercase font-racing tracking-tight text-white mb-6">
              CONTACTA CON <span className="text-[#f05212]">MOTOS 360</span>
            </h1>
            <p className="text-sm sm:text-base text-[#8a8aa3] max-w-2xl mx-auto font-mono uppercase tracking-wider">
              Soporte técnico oficial, gestión de pedidos y consultas de compatibilidad para pilotos y talleres.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Info Cards Section - 3 columns */}
      <section className="py-12 bg-[#0f0f0f]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-10">
            {/* Instagram Card */}
            <motion.div
              whileHover={{ y: -5 }}
              className="bg-[#140B06] border border-white/10 p-8 rounded-sm group hover:border-[#f05212]/50 transition-all shadow-xl"
            >
              <div className="w-12 h-12 rounded-sm bg-gradient-to-br from-pink-600 to-purple-500 flex items-center justify-center text-white mb-6 shadow-lg">
                <Icon name="sparkles" size={24} />
              </div>
              <h3 className="text-xl font-bold font-racing uppercase text-white mb-4">Instagram</h3>
              <p className="text-sm text-[#8a8aa3] leading-relaxed mb-6">
                Mantente al día con nuestro contenido técnico, nuevos lanzamientos y eventos en circuito.
              </p>
              <a
                href={CONTACTO.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[#f05212] font-bold font-racing uppercase tracking-wider hover:text-white transition-colors"
              >
                Síguenos ahora <Icon name="chevronRight" size={16} />
              </a>
            </motion.div>

            {/* Email Card */}
            <motion.div
              whileHover={{ y: -5 }}
              className="bg-[#140B06] border border-white/10 p-8 rounded-sm group hover:border-[#f05212]/50 transition-all shadow-xl"
            >
              <div className="w-12 h-12 rounded-sm bg-[#f05212]/20 border border-[#f05212]/40 flex items-center justify-center text-[#ff6900] mb-6">
                <Icon name="messageCircle" size={24} />
              </div>
              <h3 className="text-xl font-bold font-racing uppercase text-white mb-4">Escríbenos</h3>
              <p className="text-sm text-[#8a8aa3] leading-relaxed mb-6">
                ¿Dudas con una pieza? Nuestro equipo de ingenieros responderá tu solicitud rápidamente.
              </p>
              <a
                href={`mailto:${CONTACTO.email}`}
                className="inline-flex items-center gap-2 text-[#f05212] font-bold font-racing uppercase tracking-wider hover:text-white transition-colors"
              >
                {CONTACTO.email} <Icon name="arrowRight" size={16} />
              </a>
            </motion.div>

            {/* Store Card */}
            <motion.div
              whileHover={{ y: -5 }}
              className="bg-[#140B06] border border-white/10 p-8 rounded-sm group hover:border-[#f05212]/50 transition-all shadow-xl"
            >
              <div className="w-12 h-12 rounded-sm bg-[#f05212]/20 border border-[#f05212]/40 flex items-center justify-center text-[#ff6900] mb-6">
                <Icon name="mapPin" size={24} />
              </div>
              <h3 className="text-xl font-bold font-racing uppercase text-white mb-4">Nuestra Tienda</h3>
              <p className="text-sm text-[#8a8aa3] leading-relaxed mb-1">
                Lira 683, Santiago Centro.
              </p>
              <p className="text-xs text-[#8a8aa3] font-mono mb-6 uppercase">
                Lunes a Viernes: 09:30 a 18:00 hrs.
              </p>
              <a
                href="#mapa"
                className="inline-flex items-center gap-2 text-[#f05212] font-bold font-racing uppercase tracking-wider hover:text-white transition-colors"
              >
                Ir al mapa <Icon name="arrowRight" size={16} />
              </a>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Form & Map Section */}
      <section className="py-12 lg:py-24 bg-[#0f0f0f]" id="mapa">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">

            {/* Form Side */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="bg-[#140B06] border border-[#f05212]/30 p-6 sm:p-10 rounded-sm shadow-2xl relative"
            >
              {/* Decorative accent */}
              <div className="absolute top-0 left-0 w-20 h-1 bg-[#f05212]" />

              <h2 className="text-3xl font-extrabold uppercase font-racing text-white mb-2">
                CONTÁCTENOS
              </h2>
              <p className="text-sm text-[#8a8aa3] mb-8 font-mono">
                SOPORTE TÉCNICO Y VENTAS
              </p>

              {enviado ? (
                <div className="flex flex-col items-center py-10 text-center" role="status" aria-live="polite">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-950/60 text-emerald-400">
                    <Icon name="check" size={26} />
                  </span>
                  <h3 className="mt-5 font-racing text-2xl font-extrabold uppercase text-white">Mensaje enviado</h3>
                  <p className="mt-2 max-w-sm text-sm text-neutral-300">
                    Gracias, {enviado.nombre.split(' ')[0]}. Recibimos tu consulta sobre «{MOTIVOS[enviado.motivo] ?? enviado.motivo}».
                    Para una respuesta más rápida, mándala también por WhatsApp.
                  </p>
                  <a
                    href={whatsappLink(mensajeWhatsApp(enviado))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#25D366] px-6 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-black hover:brightness-110"
                  >
                    <WhatsAppIcon size={18} /> Enviar también por WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setEnviado(null)}
                    className="mt-4 font-mono text-xs uppercase tracking-widest text-[#f05212] hover:text-white"
                  >
                    Escribir otro mensaje
                  </button>
                </div>
              ) : (
              <form className="space-y-5" onSubmit={handleSubmit}>
                <div className="space-y-1.5">
                  <label htmlFor="contacto-nombre" className="text-[11px] font-mono text-[#8a8aa3] uppercase tracking-wider">Nombre <span className="text-[#f05212]">*</span></label>
                  <input
                    id="contacto-nombre"
                    type="text"
                    required
                    autoComplete="name"
                    value={form.nombre}
                    onChange={set('nombre')}
                    placeholder="Introduce tu nombre"
                    className="w-full bg-[#0f0f0f] border border-white/10 px-4 py-3 text-sm text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-email" className="text-[11px] font-mono text-[#8a8aa3] uppercase tracking-wider">Correo electrónico <span className="text-[#f05212]">*</span></label>
                  <input
                    id="contacto-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={set('email')}
                    placeholder="Introduce tu email"
                    className="w-full bg-[#0f0f0f] border border-white/10 px-4 py-3 text-sm text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-motivo" className="text-[11px] font-mono text-[#8a8aa3] uppercase tracking-wider">Motivo <span className="text-[#f05212]">*</span></label>
                  <select
                    id="contacto-motivo"
                    value={form.motivo}
                    onChange={set('motivo')}
                    className="w-full bg-[#0f0f0f] border border-white/10 px-4 py-3 text-sm text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono appearance-none"
                    required
                  >
                    <option value="">Selecciona una opción</option>
                    {Object.entries(MOTIVOS).map(([v, label]) => (
                      <option key={v} value={v}>{label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-mensaje" className="text-[11px] font-mono text-[#8a8aa3] uppercase tracking-wider">Mensaje <span className="text-[#f05212]">*</span></label>
                  <textarea
                    id="contacto-mensaje"
                    rows={4}
                    required
                    value={form.mensaje}
                    onChange={set('mensaje')}
                    placeholder="Escribe tu mensaje aquí..."
                    className="w-full bg-[#0f0f0f] border border-white/10 px-4 py-3 text-sm text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono resize-none"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  
                 
                >
                  Enviar Mensaje
                </Button>
              </form>
              )}
            </motion.div>

            {/* Map Side */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="flex flex-col"
            >
              <div className="mb-8">
                <h2 className="text-3xl font-extrabold uppercase font-racing text-white mb-2">
                  ENCUÉNTRANOS
                </h2>
                <p className="text-sm text-[#8a8aa3] font-mono">
                  VISÍTANOS EN NUESTRO SHOWROOM PRINCIPAL
                </p>
              </div>

              <div className="flex-1 min-h-[400px] w-full rounded-sm overflow-hidden border border-white/10 relative grayscale-[0.8] hover:grayscale-0 transition-all duration-700 shadow-2xl">
                <iframe
                  title="Ubicación Motos 360"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3329.1352458428135!2d-70.6436442!3d-33.4475451!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9662c576595567b3%3A0x6a0c0a3793e2b26!2sLira%20683%2C%20Santiago%2C%20Regi%C3%B3n%20Metropolitana!5e0!3m2!1ses-419!2scl!4v1700000000000!5m2!1ses-419!2scl"
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="absolute inset-0"
                />

                {/* Custom Overlay for Map Info (Inspired by original) */}
                <div className="absolute top-4 left-4 right-4 sm:right-auto sm:w-64 bg-[#140B06] border border-[#f05212]/40 p-4 shadow-2xl pointer-events-none">
                  <h4 className="text-sm font-bold font-racing text-white uppercase mb-1">Motos 360</h4>
                  <p className="text-[10px] text-[#8a8aa3] font-mono leading-tight">
                    Lira 683, 8330553 Santiago, Región Metropolitana, Chile
                  </p>
                  <div className="mt-2 flex items-center gap-1">
                    <span className="text-[10px] text-yellow-500">★★★★★</span>
                    <span className="text-[9px] text-neutral-400 font-mono">(77 reseñas)</span>
                  </div>
                  <div className="mt-3 py-1.5 px-3 bg-[#f05212] text-white text-[10px] font-bold font-racing uppercase tracking-wider text-center">
                    Abrir en Maps
                  </div>
                </div>
              </div>

              {/* Animated Moto Decorations (Placeholder for visuals) */}
              <div className="mt-8 flex justify-end">
                <motion.div
                  animate={{
                    x: [0, -20, 0],
                    rotate: [0, 1, 0]
                  }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                  className="relative"
                >
                  <Icon name="zap" size={48} className="text-[#f05212]/20 absolute -right-2 -top-2 animate-pulse" />
                  <span className="text-[10px] font-mono text-[#f05212]/60 uppercase tracking-[0.3em]">Racing Spirit</span>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
};