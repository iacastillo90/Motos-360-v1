import React, { useState } from 'react';
import { CONTACTO, SITE, saludo, telLink, whatsappLink } from '../../config/site';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { PageLayout } from '../components/templates/PageLayout';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';
import '../components/animaciones.css';
import { Instagram, Mail, MapPin, Phone } from 'lucide-react';
import { CampoTrampa, enviarContacto, leerTrampa, useEnvio } from '../../lib/solicitudes';
import { useFocoPendiente } from '../hooks/useFocoPendiente';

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
    `${saludo()}, les escribo desde el formulario de contacto.`,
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
  const envio = useEnvio('contacto');
  const enfocar = useFocoPendiente();
  // Mensaje de error de un campo, enlazado al control con envio.campo(c) (aria-invalid + aria-describedby)
  const err = (c: string) => envio.campos[c] && <span id={envio.idError(c)} className="mt-1 block text-xs text-marca-claro">{envio.campos[c]}</span>;

  const set = (k: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // El mensaje queda guardado en la API (el dueño lo ve en /admin/solicitudes).
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (envio.enviando) return;
    const sitioWeb = leerTrampa(e.currentTarget);
    const r = await envio.enviar(() =>
      enviarContacto({ nombre: form.nombre, email: form.email, motivo: MOTIVOS[form.motivo] ?? form.motivo, mensaje: form.mensaje, sitioWeb }),
    );
    if (!r) return;
    // El formulario se reemplaza por el aviso: el foco pasa a su título (no se pierde en <body>)
    enfocar('#contacto-enviado');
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
          <div>
            <Badge variant="outline" className="mb-4">CENTRO DE OPERACIONES</Badge>
            <h1 className="text-4xl sm:text-6xl font-extrabold uppercase font-racing tracking-tight text-texto mb-6">
              CONTACTA CON <span className="text-marca">{SITE.nombre}</span>
            </h1>
            <p className="text-sm sm:text-base text-suave max-w-2xl mx-auto font-mono uppercase tracking-wider">
              Soporte técnico oficial, gestión de pedidos y consultas de compatibilidad para pilotos y talleres.
            </p>
          </div>
        </div>
      </section>

      {/* Tarjetas de contacto: cada una es un acceso directo al canal */}
      <section className="pb-12 pt-2 bg-fondo">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="sr-only">Canales de contacto</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            {canales().map((c) => (
              <a
                key={c.titulo}
                href={c.href}
                target={c.externo ? '_blank' : undefined}
                rel={c.externo ? 'noopener noreferrer' : undefined}
                className={`anim-al-ver group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-tarjeta to-superficie p-6 shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-1.5 ${c.borde}`}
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
              </a>
            ))}
          </div>
          {/* Llamar al local: el teléfono viene del panel → Sitio */}
          <p className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center text-sm text-suave">
            ¿Prefieres llamar?
            <a href={telLink()} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2 font-racing text-sm font-bold uppercase tracking-wider text-texto hover:border-marca">
              <Phone size={15} className="text-marca" /> Llamar al {CONTACTO.telefonoTexto}
            </a>
          </p>
        </div>
      </section>

      {/* Form & Map Section */}
      <section className="py-12 lg:py-24 bg-fondo" id="mapa">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">

            {/* Form Side */}
            <div
              className="anim-al-ver bg-superficie border border-marca/30 p-6 sm:p-10 rounded-sm shadow-2xl relative"
              style={{ '--anim-x': '-30px', '--anim-y': '0px' } as React.CSSProperties}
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
                  <h3 id="contacto-enviado" tabIndex={-1} className="mt-5 focus:outline-none font-racing text-2xl font-extrabold uppercase text-texto">Mensaje enviado</h3>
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
                    onClick={() => { enfocar('#contacto-nombre'); setEnviado(null); }}
                    className="mt-4 font-mono text-xs uppercase tracking-widest text-marca hover:text-texto"
                  >
                    Escribir otro mensaje
                  </button>
                </div>
              ) : (
              <form ref={envio.raiz} className="relative space-y-5" onSubmit={handleSubmit} noValidate={false}>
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
                    {...envio.campo('nombre')}
                    placeholder="Introduce tu nombre"
                    className="w-full bg-fondo border borde-campo px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono"
                  />
                  {err('nombre')}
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
                    {...envio.campo('email')}
                    placeholder="Introduce tu email"
                    className="w-full bg-fondo border borde-campo px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono"
                  />
                  {err('email')}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-motivo" className="text-[11px] font-mono text-suave uppercase tracking-wider">Motivo <span className="text-marca">*</span></label>
                  <select
                    id="contacto-motivo"
                    value={form.motivo}
                    onChange={set('motivo')}
                    {...envio.campo('motivo')}
                    className="w-full bg-fondo border borde-campo px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono appearance-none"
                    required
                  >
                    <option value="">Selecciona una opción</option>
                    {Object.entries(MOTIVOS).map(([v, label]) => (
                      <option key={v} value={v}>{label}</option>
                    ))}
                  </select>
                  {err('motivo')}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contacto-mensaje" className="text-[11px] font-mono text-suave uppercase tracking-wider">Mensaje <span className="text-marca">*</span></label>
                  <textarea
                    id="contacto-mensaje"
                    rows={4}
                    required
                    value={form.mensaje}
                    onChange={set('mensaje')}
                    {...envio.campo('mensaje')}
                    placeholder="Escribe tu mensaje aquí..."
                    className="w-full bg-fondo border borde-campo px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono resize-none"
                  />
                  {err('mensaje')}
                </div>

                {envio.error && (
                  <p role="alert" tabIndex={-1} data-error-general className="rounded-xs border border-marca/50 bg-marca/10 px-3 py-2 text-sm text-marca-claro">{envio.error}</p>
                )}
                {/* aria-disabled y no disabled: un botón deshabilitado suelta el foco y se pierde (WCAG 2.4.3) */}
                <Button type="submit" variant="primary" size="lg" fullWidth aria-disabled={envio.enviando} className="aria-disabled:opacity-40 aria-disabled:cursor-not-allowed">
                  {envio.enviando ? 'Enviando…' : 'Enviar mensaje'}
                </Button>
              </form>
              )}
            </div>

            {/* Map Side */}
            <div
              className="anim-al-ver flex flex-col"
              style={{ '--anim-x': '30px', '--anim-y': '0px' } as React.CSSProperties}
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
                  src={SITE.mapsEmbed}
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
                  <h3 className="text-sm font-bold font-racing text-texto uppercase mb-1">{SITE.nombre}</h3>
                  <p className="text-[10px] text-suave font-mono leading-tight">
                    {CONTACTO.direccion}, {CONTACTO.region}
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
              <div className="mt-8 flex justify-end" aria-hidden="true">
                <div className="anim-flota relative">
                  <Icon name="zap" size={48} className="text-marca/20 absolute -right-2 -top-2" />
                  <span className="text-[10px] font-mono text-marca-claro uppercase tracking-[0.3em]">Racing Spirit</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
};