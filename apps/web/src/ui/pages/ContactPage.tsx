import React, { useState } from 'react';
import { CONTACTO, whatsappLink } from '../../config/site';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { PageLayout } from '../components/templates/PageLayout';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';
import { motion } from 'motion/react';
import { Instagram, Mail, MapPin } from 'lucide-react';
import { CampoTrampa, enviarContacto, leerTrampa, useEnvio } from '../../lib/solicitudes';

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

// Canales de contacto que se muestran como tarjetas (los datos vienen del panel → Sitio).
// Es una función porque el contacto llega de la API al abrir el sitio.
const canales = () => [
  {
    titulo: 'WhatsApp',
    etiqueta: 'Respuesta rápida',
    dato: CONTACTO.whatsapps.map((w) => w.texto).join('\n'),
    texto: 'Cotiza, confirma compatibilidad con tu modelo y año, o pregunta por stock.',
    accion: 'Escribir ahora',
    href: whatsappLink(),
    externo: true,
    icon: <WhatsAppIcon size={26} />,
    icono: 'bg-gradient-to-br from-[#25D366] to-[#128C7E] shadow-[0_0_24px_rgba(37,211,102,0.35)]',
    luz: 'bg-[#25D366]',
    linea: 'bg-gradient-to-r from-[#25D366] to-transparent',
    borde: 'hover:border-[#25D366]/60',
    boton: 'bg-[#25D366] text-black group-hover:brightness-110',
  },
  {
    titulo: 'Escríbenos',
    etiqueta: 'Correo',
    dato: CONTACTO.email,
    texto: '¿Dudas con una pieza o un pedido? Te respondemos en horario de atención.',
    accion: 'Enviar correo',
    href: `mailto:${CONTACTO.email}`,
    externo: false,
    icon: <Mail size={24} />,
    icono: 'bg-gradient-to-br from-marca to-marca-oscuro shadow-[0_0_24px_color-mix(in_srgb,var(--color-marca)_40%,transparent)]',
    luz: 'bg-marca',
    linea: 'bg-gradient-to-r from-marca to-transparent',
    borde: 'hover:border-marca/60',
    boton: 'bg-marca/15 border border-marca/50 text-texto group-hover:bg-marca',
  },
  {
    titulo: 'Nuestra tienda',
    etiqueta: 'Local y showroom',
    dato: CONTACTO.direccion,
    extra: `${CONTACTO.horarioSemana} · Fono ${CONTACTO.telefonoTexto}`,
    texto: 'Showroom de motos, mesón técnico y retiro inmediato de tu pedido.',
    accion: 'Ver en el mapa',
    href: '#mapa',
    externo: false,
    icon: <MapPin size={24} />,
    icono: 'bg-gradient-to-br from-neutral-500 to-neutral-800 shadow-[0_0_24px_rgba(201,206,214,0.25)]',
    luz: 'bg-acento',
    linea: 'bg-gradient-to-r from-acento to-transparent',
    borde: 'hover:border-acento/60',
    boton: 'bg-white/5 border border-white/20 text-texto group-hover:bg-white/15',
  },
  {
    titulo: 'Instagram',
    etiqueta: 'Novedades',
    dato: CONTACTO.instagramTexto,
    texto: 'Llegadas de contenedor, ofertas de la semana y motos nuevas en el showroom.',
    accion: 'Seguir',
    href: CONTACTO.instagram,
    externo: true,
    icon: <Instagram size={24} />,
    icono: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af] shadow-[0_0_24px_rgba(221,42,123,0.35)]',
    luz: 'bg-[#dd2a7b]',
    linea: 'bg-gradient-to-r from-[#dd2a7b] to-transparent',
    borde: 'hover:border-[#dd2a7b]/60',
    boton: 'bg-white/5 border border-white/20 text-texto group-hover:bg-gradient-to-r group-hover:from-[#f58529] group-hover:via-[#dd2a7b] group-hover:to-[#8134af] group-hover:border-transparent',
  },
];

export const ContactPage: React.FC = () => {
  const [form, setForm] = useState<ContactForm>(EMPTY_FORM);
  // Último mensaje enviado: mientras exista, se muestra el estado de "mensaje enviado"
  const [enviado, setEnviado] = useState<(ContactForm & { numero: string }) | null>(null);
  const envio = useEnvio();

  const set = (k: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // El mensaje queda guardado en la API (el dueño lo ve en /admin/solicitudes).
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const sitioWeb = leerTrampa(e.currentTarget);
    const r = await envio.enviar(() =>
      enviarContacto({ nombre: form.nombre, email: form.email, motivo: MOTIVOS[form.motivo] ?? form.motivo, mensaje: form.mensaje, sitioWeb }),
    );
    if (!r) return;
    setEnviado({ ...form, numero: r.numero });
    setForm(EMPTY_FORM);
  };

  return (
    <PageLayout title="Contacto" description="Escríbenos por WhatsApp, llámanos o visítanos en Lira 683, Santiago Centro. Te ayudamos a encontrar el repuesto o la moto que buscas.">
      {/* Hero Section / Header */}
      <section className="relative py-16 sm:py-24 bg-fondo overflow-hidden">
        {/* Background ambient lighting */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-gradient-to-b from-marca/10 to-transparent pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Badge variant="outline" className="mb-4">CENTRO DE OPERACIONES</Badge>
            <h1 className="text-4xl sm:text-6xl font-extrabold uppercase font-racing tracking-tight text-texto mb-6">
              CONTACTA CON <span className="text-marca">MOTOS 360</span>
            </h1>
            <p className="text-sm sm:text-base text-suave max-w-2xl mx-auto font-mono uppercase tracking-wider">
              Soporte técnico oficial, gestión de pedidos y consultas de compatibilidad para pilotos y talleres.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Tarjetas de contacto: cada una es un acceso directo al canal */}
      <section className="pb-12 pt-2 bg-fondo">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            {canales().map((c, i) => (
              <motion.a
                key={c.titulo}
                href={c.href}
                target={c.externo ? '_blank' : undefined}
                rel={c.externo ? 'noopener noreferrer' : undefined}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-tarjeta to-superficie p-6 shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-1.5 ${c.borde}`}
              >
                {/* Luz de color en la esquina y línea superior */}
                <span className={`pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full blur-3xl opacity-40 transition-opacity duration-300 group-hover:opacity-80 ${c.luz}`} />
                <span className={`absolute inset-x-0 top-0 h-[3px] ${c.linea}`} />

                <div className="relative flex items-center justify-between">
                  <span className={`flex h-14 w-14 items-center justify-center rounded-xl text-texto shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 ${c.icono}`}>
                    {c.icon}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-suave">{c.etiqueta}</span>
                </div>

                <h3 className="relative mt-6 font-racing text-2xl font-extrabold uppercase leading-none text-texto">{c.titulo}</h3>
                <p className="relative mt-2 whitespace-pre-line break-words font-semibold text-texto/90">{c.dato}</p>
                {c.extra && <p className="relative mt-1 font-mono text-[11px] uppercase tracking-wider text-suave">{c.extra}</p>}
                <p className="relative mt-3 flex-1 text-sm leading-relaxed text-suave">{c.texto}</p>

                <span className={`relative mt-6 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-racing text-sm font-bold uppercase tracking-wider transition-all duration-300 ${c.boton}`}>
                  {c.accion}
                  <Icon name="arrowRight" size={15} className="transition-transform duration-300 group-hover:translate-x-1" />
                </span>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* Form & Map Section */}
      <section className="py-12 lg:py-24 bg-fondo" id="mapa">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">

            {/* Form Side */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="bg-superficie border border-marca/30 p-6 sm:p-10 rounded-sm shadow-2xl relative"
            >
              {/* Decorative accent */}
              <div className="absolute top-0 left-0 w-20 h-1 bg-marca" />

              <h2 className="text-3xl font-extrabold uppercase font-racing text-texto mb-2">
                CONTÁCTENOS
              </h2>
              <p className="text-sm text-suave mb-8 font-mono">
                SOPORTE TÉCNICO Y VENTAS
              </p>

              {enviado ? (
                <div className="flex flex-col items-center py-10 text-center" role="status" aria-live="polite">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-950/60 text-emerald-400">
                    <Icon name="check" size={26} />
                  </span>
                  <h3 className="mt-5 font-racing text-2xl font-extrabold uppercase text-texto">Mensaje enviado</h3>
                  <p className="mt-2 max-w-sm text-sm text-neutral-300">
                    Gracias, {enviado.nombre.split(' ')[0]}. Recibimos tu consulta sobre «{MOTIVOS[enviado.motivo] ?? enviado.motivo}»
                    y te respondemos a tu correo. Para una respuesta más rápida, mándala también por WhatsApp.
                  </p>
                  <p className="mt-2 font-mono text-xs text-suave">N° de consulta <span className="font-bold text-texto">{enviado.numero}</span></p>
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
                    className="mt-4 font-mono text-xs uppercase tracking-widest text-marca hover:text-texto"
                  >
                    Escribir otro mensaje
                  </button>
                </div>
              ) : (
              <form className="relative space-y-5" onSubmit={handleSubmit} noValidate={false}>
                <CampoTrampa />
                <div className="space-y-1.5">
                  <label htmlFor="contacto-nombre" className="text-[11px] font-mono text-suave uppercase tracking-wider">Nombre <span className="text-marca">*</span></label>
                  <input
                    id="contacto-nombre"
                    type="text"
                    required
                    autoComplete="name"
                    value={form.nombre}
                    onChange={set('nombre')}
                    placeholder="Introduce tu nombre"
                    className="w-full bg-fondo border border-white/10 px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-email" className="text-[11px] font-mono text-suave uppercase tracking-wider">Correo electrónico <span className="text-marca">*</span></label>
                  <input
                    id="contacto-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={set('email')}
                    placeholder="Introduce tu email"
                    className="w-full bg-fondo border border-white/10 px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-motivo" className="text-[11px] font-mono text-suave uppercase tracking-wider">Motivo <span className="text-marca">*</span></label>
                  <select
                    id="contacto-motivo"
                    value={form.motivo}
                    onChange={set('motivo')}
                    className="w-full bg-fondo border border-white/10 px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono appearance-none"
                    required
                  >
                    <option value="">Selecciona una opción</option>
                    {Object.entries(MOTIVOS).map(([v, label]) => (
                      <option key={v} value={v}>{label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-mensaje" className="text-[11px] font-mono text-suave uppercase tracking-wider">Mensaje <span className="text-marca">*</span></label>
                  <textarea
                    id="contacto-mensaje"
                    rows={4}
                    required
                    value={form.mensaje}
                    onChange={set('mensaje')}
                    placeholder="Escribe tu mensaje aquí..."
                    className="w-full bg-fondo border border-white/10 px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono resize-none"
                  />
                </div>

                {envio.error && (
                  <p role="alert" className="rounded-xs border border-marca/50 bg-marca/10 px-3 py-2 text-sm text-marca-claro">{envio.error}</p>
                )}
                <Button type="submit" variant="primary" size="lg" fullWidth disabled={envio.enviando}>
                  {envio.enviando ? 'Enviando…' : 'Enviar mensaje'}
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
                <h2 className="text-3xl font-extrabold uppercase font-racing text-texto mb-2">
                  ENCUÉNTRANOS
                </h2>
                <p className="text-sm text-suave font-mono">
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
                <div className="absolute top-4 left-4 right-4 sm:right-auto sm:w-64 bg-superficie border border-marca/40 p-4 shadow-2xl pointer-events-none">
                  <h4 className="text-sm font-bold font-racing text-texto uppercase mb-1">Motos 360</h4>
                  <p className="text-[10px] text-suave font-mono leading-tight">
                    Lira 683, 8330553 Santiago, Región Metropolitana, Chile
                  </p>
                  <div className="mt-2 flex items-center gap-1">
                    <span className="text-[10px] text-yellow-500">★★★★★</span>
                    <span className="text-[9px] text-neutral-400 font-mono">(77 reseñas)</span>
                  </div>
                  <div className="mt-3 py-1.5 px-3 bg-marca text-texto text-[10px] font-bold font-racing uppercase tracking-wider text-center">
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
                  <Icon name="zap" size={48} className="text-marca/20 absolute -right-2 -top-2" />
                  <span className="text-[10px] font-mono text-marca/60 uppercase tracking-[0.3em]">Racing Spirit</span>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
};