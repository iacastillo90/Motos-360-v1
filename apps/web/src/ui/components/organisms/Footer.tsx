import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, Instagram, Lock, Send, CheckCircle2 } from 'lucide-react';
import { Logo } from '../atoms/Logo';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { CONTACTO, SITE, whatsappLink } from '../../../config/site';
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
      { label: 'Venta por mayor', href: '/mayoristas' },
      { label: 'Contacto y local', href: '/contacto' },
    ],
  },
];


export const Footer: React.FC = () => {
  const [email, setEmail] = useState('');
  const [ok, setOk] = useState(false);
  const envio = useEnvio();

  return (
    <footer className="bg-fondo border-t border-white/10 text-neutral-300 pt-14 pb-24 md:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 pb-10 border-b border-white/10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
          <div className="space-y-4">
            <Link to="/" aria-label="Motos 360 inicio">
              <Logo emblem className="h-32 w-auto" />
            </Link>
            <p className="text-sm text-suave leading-relaxed max-w-xs">
              Importadora de motos, repuestos, lubricantes y accesorios. Venta al detalle y por mayor desde el corazón del barrio Lira.
            </p>
            <div className="flex gap-2">
              <a href={CONTACTO.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 hover:border-marca hover:text-texto">
                <Instagram size={16} />
              </a>
              <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 hover:border-[#25D366] hover:text-texto">
                <WhatsAppIcon size={16} />
              </a>
            </div>
          </div>

          {COLS.map((c) => (
            <div key={c.title}>
              <h4 className="font-racing text-lg font-bold uppercase tracking-wide text-texto mb-4">{c.title}</h4>
              <ul className="space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link to={l.href} className="text-sm text-suave hover:text-marca transition-colors">{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h4 className="font-racing text-lg font-bold uppercase tracking-wide text-texto mb-4">Contacto oficial</h4>
            <ul className="space-y-2.5 text-sm text-suave">
              <li className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-marca" />{CONTACTO.direccion}</li>
              <li className="flex gap-2">
                <Phone size={16} className="mt-0.5 shrink-0 text-marca" />
                <span>
                  {CONTACTO.whatsapps.map((w, i) => (
                    <React.Fragment key={w.numero}>
                      {i > 0 && ' / '}
                      <a href={`tel:+${w.numero}`} className="hover:text-marca">{w.texto}</a>
                    </React.Fragment>
                  ))}
                  {' · '}
                  <a href={`tel:${CONTACTO.telefono}`} className="hover:text-marca">{CONTACTO.telefonoTexto}</a>
                </span>
              </li>
              <li className="flex gap-2"><Mail size={16} className="mt-0.5 shrink-0 text-marca" /><a href={`mailto:${CONTACTO.email}`} className="hover:text-marca">{CONTACTO.email}</a></li>
              <li className="flex gap-2"><Clock size={16} className="mt-0.5 shrink-0 text-marca" /><span>{CONTACTO.horarioSemana}<br />{CONTACTO.horarioSabado}</span></li>
            </ul>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!email) return;
                const sitioWeb = leerTrampa(e.currentTarget);
                if (await envio.enviar(() => suscribirNewsletter(email, sitioWeb))) setOk(true);
              }}
              className="relative mt-5"
            >
              <CampoTrampa />
              <p className="font-mono text-[10px] uppercase tracking-widest text-neutral-400 mb-2">Ofertas y llegadas de contenedor</p>
              {ok ? (
                <p className="flex items-center gap-2 text-sm text-emerald-400"><CheckCircle2 size={16} /> ¡Listo! Te avisaremos.</p>
              ) : (
                <div className="flex">
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.cl" className="min-w-0 flex-1 rounded-l-md border border-white/15 bg-black/50 px-3 py-2 text-sm text-texto placeholder:text-neutral-500 focus:border-marca focus:outline-none" />
                  <button type="submit" disabled={envio.enviando} aria-label="Suscribirme" className="rounded-r-md bg-marca px-3 text-texto hover:bg-marca-claro disabled:opacity-50"><Send size={16} /></button>
                </div>
              )}
              {envio.error && !ok && <p role="alert" className="mt-2 text-xs text-marca-claro">{envio.error}</p>}
            </form>
          </div>
        </div>

        <div className="flex flex-col gap-4 py-6 border-b border-white/10 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase text-texto mr-1">Pago 100% seguro:</span>
            {contenido().mediosPago.map((p) => (
              <span key={p} className="rounded-sm border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase text-neutral-300">{p}</span>
            ))}
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-suave"><Lock size={13} className="text-emerald-400" /> Conexión SSL encriptada</span>
        </div>

        <div className="flex flex-col gap-2 pt-6 text-[11px] text-neutral-500 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} {SITE.nombreCompleto}. Todos los derechos reservados.</p>
          <nav className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Políticas">
            <Link to="/terminos" rel="terms-of-service" className="hover:text-marca">Términos y condiciones</Link>
            <Link to="/privacidad" rel="privacy-policy" className="hover:text-marca">Privacidad</Link>
            <Link to="/cambios-y-devoluciones" className="hover:text-marca">Cambios y devoluciones</Link>
          </nav>
          <p className="font-mono uppercase tracking-widest">{SITE.lema}</p>
        </div>
      </div>
    </footer>
  );
};
