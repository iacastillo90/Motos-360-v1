import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { reabrirAviso } from '../../../lib/consentimiento';
import { MapPin, Phone, Mail, Clock, Instagram, Lock, Send, CheckCircle2 } from 'lucide-react';
import { Logo } from '../atoms/Logo';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { NuevaPestana } from '../atoms/NuevaPestana';
import { CONTACTO, SITE, telLink, whatsappLink } from '../../../config/site';
import { contenido } from '../../../data/sitio';
import { CampoTrampa, leerTrampa, suscribirNewsletter, useEnvio } from '../../../lib/solicitudes';

const COLS = [
  {
    title: 'Catálogo',
    links: [
      { label: 'Motos 0 km', href: '/motos' },
      { label: 'Repuestos y frenos', href: '/repuestos' },
      { label: 'Baterías', href: '/repuestos/baterias' },
      { label: 'Lubricantes y fluidos', href: '/lubricantes' },
      { label: 'Cascos y accesorios', href: '/accesorios' },
    ],
  },
  {
    title: 'Motos 360',
    links: [
      { label: 'Quiénes somos', href: '/nosotros' },
      { label: 'Contacto y local', href: '/contacto' },
    ],
  },
];

const Titulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="font-racing text-lg font-bold uppercase tracking-[0.09em] text-texto mb-5 after:mt-3 after:block after:h-0.5 after:w-9 after:bg-marca-claro after:content-['']">{children}</h2>
);

/** Pie de página: siempre oscuro, en modo claro y en oscuro, porque su fondo se une con el cielo de la imagen. */
export const Footer: React.FC = () => {
  const [email, setEmail] = useState('');
  const [ok, setOk] = useState(false);
  const envio = useEnvio();
  // Al suscribirse el formulario se reemplaza por el aviso: el foco pasa al aviso para no perderse
  const aviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ok) aviso.current?.focus();
  }, [ok]);

  return (
    <footer data-zona="pie" className="zona-oscura pie-pista overflow-hidden bg-fondo text-texto pt-14 lg:pt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.35fr_.95fr_.85fr_1.25fr_1.35fr] lg:gap-x-9">
          <div className="col-span-2 space-y-4 lg:col-span-1">
            <Link to="/" aria-label="Motos 360 inicio" className="inline-block">
              <Logo emblem variant="dark" className="h-32 w-auto" />
            </Link>
            <p className="text-sm text-suave leading-relaxed max-w-xs">
              Importadora de motos, repuestos, lubricantes y accesorios. Venta al detalle desde el corazón del barrio Lira.
            </p>
            <div className="flex gap-2.5">
              <a href={CONTACTO.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram (abre en otra pestaña)" className="flex h-10 w-10 items-center justify-center rounded-md border border-texto/50 hover:border-marca-claro">
                <Instagram size={18} />
              </a>
              <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="flex h-10 w-10 items-center justify-center rounded-md border border-texto/50 hover:border-[#25D366]">
                <WhatsAppIcon size={18} />
              </a>
            </div>
          </div>

          {COLS.map((c) => (
            <div key={c.title}>
              <Titulo>{c.title}</Titulo>
              <ul className="space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link to={l.href} className="text-sm text-suave hover:text-marca-claro transition-colors">{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="col-span-2 sm:col-span-1">
            <Titulo>Contacto oficial</Titulo>
            <ul className="space-y-2.5 text-sm text-suave">
              <li className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-marca" />{CONTACTO.direccion}</li>
              <li className="flex gap-2">
                <Phone size={16} className="mt-0.5 shrink-0 text-marca" />
                <span>
                  {CONTACTO.whatsapps.map((w, i) => (
                    <React.Fragment key={w.numero}>
                      {i > 0 && ' / '}
                      <a href={telLink(`+${w.numero}`)} className="whitespace-nowrap hover:text-marca-claro">{w.texto}</a>
                    </React.Fragment>
                  ))}
                  {CONTACTO.telefono && (
                    <>
                      {' · '}
                      <a href={telLink()} className="whitespace-nowrap hover:text-marca-claro">{CONTACTO.telefonoTexto || CONTACTO.telefono}</a>
                    </>
                  )}
                </span>
              </li>
              <li className="flex gap-2"><Mail size={16} className="mt-0.5 shrink-0 text-marca" /><a href={`mailto:${CONTACTO.email}`} className="hover:text-marca-claro">{CONTACTO.email}</a></li>
              <li className="flex gap-2"><Clock size={16} className="mt-0.5 shrink-0 text-marca" /><span>{CONTACTO.horarioSemana}{CONTACTO.horarioSabado && <><br />{CONTACTO.horarioSabado}</>}</span></li>
            </ul>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <Titulo>Novedades</Titulo>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!email || envio.enviando) return;
                const sitioWeb = leerTrampa(e.currentTarget);
                if (await envio.enviar(() => suscribirNewsletter(email, sitioWeb))) setOk(true);
              }}
              className="relative"
            >
              <CampoTrampa />
              <label htmlFor="newsletter-email" className="block text-sm text-suave mb-3">Ofertas y llegadas de contenedor</label>
              {ok ? (
                <p ref={aviso} tabIndex={-1} role="status" className="flex items-center gap-2 text-sm text-emerald-400"><CheckCircle2 size={16} aria-hidden /> ¡Listo! Te avisaremos.</p>
              ) : (
                <div className="flex">
                  <input id="newsletter-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.cl" className="min-w-0 flex-1 border border-r-0 borde-campo bg-black/40 px-3 py-2.5 text-sm text-texto placeholder:text-neutral-400 focus:border-marca focus:outline-none" />
                  {/* aria-disabled en vez de disabled: el botón no suelta el foco mientras se envía */}
                  <button type="submit" aria-disabled={envio.enviando} aria-label="Suscribirme" className="bg-marca px-4 text-texto hover:bg-marca-oscuro aria-disabled:opacity-50"><Send size={16} /></button>
                </div>
              )}
              {envio.error && !ok && <p role="alert" className="mt-2 text-xs text-marca-claro">{envio.error}</p>}
            </form>
            <p className="mt-6 mb-2 text-xs font-bold text-texto">Pago 100% seguro</p>
            <ul className="flex flex-wrap gap-1.5">
              {contenido().mediosPago.map((p) => (
                <li key={p} className="rounded-sm border border-texto/40 px-2 py-1 font-mono text-[10px] uppercase text-texto">{p}</li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-suave"><Lock size={13} className="text-emerald-400" aria-hidden /> Conexión SSL encriptada</p>
          </div>
        </div>

        <div className="mt-11 flex flex-col gap-3 text-xs text-suave lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p>© {new Date().getFullYear()} {SITE.nombreCompleto}. Todos los derechos reservados.</p>
            <p>{SITE.lema}</p>
          </div>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1" aria-label="Políticas">
            <Link to="/terminos" rel="terms-of-service" className="hover:text-marca-claro">Términos y condiciones</Link>
            <Link to="/privacidad" rel="privacy-policy" className="hover:text-marca-claro">Privacidad</Link>
            <Link to="/cambios-y-devoluciones" className="hover:text-marca-claro">Cambios y devoluciones</Link>
            <button type="button" onClick={reabrirAviso} className="min-h-6 hover:text-marca-claro">Preferencias de cookies</button>
          </nav>
        </div>
      </div>

      {/* Decorativa. En celular va un recorte centrado en la moto, para que no quede diminuta */}
      <picture>
        <source media="(max-width: 767px)" srcSet="/img/footer/pista-celular.webp" width={768} height={501} />
        <img
          src="/img/footer/pista-1536.webp"
          srcSet="/img/footer/pista-1024.webp 1024w, /img/footer/pista-1536.webp 1536w"
          sizes="100vw"
          width={1536}
          height={501}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="pie-pista-img mt-6 block h-auto w-full select-none"
        />
      </picture>
    </footer>
  );
};
