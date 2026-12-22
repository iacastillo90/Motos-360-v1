import React, { useState } from 'react';
import { CheckCircle2, Send, FileSpreadsheet, Handshake, Truck as TruckIcon } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { SectionHeader } from '../components/home/shared';
import { WHOLESALE_POINTS, BrandsStrip } from '../components/home/HomeSections';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { CONTACTO, FUNCIONES, whatsappLink } from '../../config/site';
import { guardarCotizacion, nuevoNumero, useUsuario, type Cotizacion } from '../../core/application/cuenta';

const TIPOS_NEGOCIO = ['Taller mecánico', 'Tienda de repuestos', 'Flota / delivery', 'Distribuidor regional', 'Otro'];
const INTERESES = ['Repuestos', 'Motor y encendido', 'Lubricantes', 'Neumáticos', 'Cascos y accesorios', 'Motos 0 km'];

const input =
  'w-full rounded-md border border-white/15 bg-hundido/50 px-3 py-2.5 text-sm text-texto placeholder:text-neutral-500 focus:border-marca focus:outline-none';

/**
 * EN PAUSA (22-dic-2026): el dueño por ahora no vende por mayor. /mayoristas lleva a /contacto (Router.tsx).
 * Para reactivarla: volver a usar esta página en su ruta y reponer los enlaces del menú y del pie.
 */
export const MayoristasPage: React.FC = () => {
  const [sent, setSent] = useState<Cotizacion | null>(null);
  const usuario = useUsuario();
  const [intereses, setIntereses] = useState<string[]>([]);

  const toggle = (i: string) => setIntereses((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));

  return (
    <PageLayout title="Venta por mayor" description="Precios mayoristas en repuestos, lubricantes y accesorios para talleres y tiendas de motos. Cotiza tu pedido y te respondemos en el día.">
      <section className="relative overflow-hidden border-b border-white/10 bg-superficie">
        <div className="absolute -left-40 -bottom-40 h-[420px] w-[420px] rounded-full bg-marca/10 blur-3xl" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <SectionHeader
            as="h1"
            eyebrow="Programa mayorista"
            title="Precio de importador para tu"
            highlight="negocio"
            description="Talleres, tiendas, flotas y distribuidores de regiones compran directo a Motos 360: lista de precios por volumen, crédito para clientes recurrentes y despacho consolidado."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WHOLESALE_POINTS.map(({ icon: I, title, text }) => (
              <div key={title} className="rounded-xl border border-white/10 bg-hundido/40 p-5">
                <I size={22} className="text-marca" />
                <h3 className="mt-3 font-racing text-xl font-bold uppercase text-texto">{title}</h3>
                <p className="mt-1 text-xs text-suave leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="font-racing text-4xl font-extrabold uppercase text-texto leading-none">Cómo funciona</h2>
          <ol className="mt-6 space-y-4">
            {[
              { icon: FileSpreadsheet, t: 'Envía tu solicitud', d: 'Completa el formulario con el RUT de tu empresa y lo que compras habitualmente.' },
              { icon: Handshake, t: 'Te asignamos un ejecutivo', d: 'En menos de 24 horas hábiles recibes la lista de precios y condiciones.' },
              { icon: TruckIcon, t: 'Compra y recibe', d: 'Pide por WhatsApp o correo. Retiras en Lira 683 o despachamos a tu ciudad.' },
            ].map(({ icon: I, t, d }, i) => (
              <li key={t} className="flex gap-4 rounded-xl border border-white/10 bg-superficie p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-marca font-racing text-lg font-black text-texto">{i + 1}</span>
                <div>
                  <p className="flex items-center gap-2 font-racing text-xl font-bold uppercase text-texto"><I size={17} className="text-marca" />{t}</p>
                  <p className="mt-1 text-sm text-suave">{d}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 rounded-xl border border-white/10 p-5">
            <p className="font-mono text-[10px] uppercase tracking-widest text-suave">¿Prefieres hablar directo?</p>
            <a href={whatsappLink('Hola Motos 360, quiero ser cliente mayorista')} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-md bg-[#25D366] px-5 py-3 font-racing font-bold uppercase text-black">
              <WhatsAppIcon size={17} /> WhatsApp mayoristas
            </a>
            <p className="mt-3 text-sm text-neutral-300">o escribe a <span className="text-texto">{CONTACTO.email}</span></p>
          </div>
        </div>

        <div className="rounded-2xl border border-marca/40 bg-superficie p-6 sm:p-8 neon-border">
          {sent ? (
            <div className="flex h-full flex-col items-center justify-center py-16 text-center">
              <CheckCircle2 size={48} className="text-emerald-400" />
              <h3 className="mt-4 font-racing text-3xl font-extrabold uppercase text-texto">Solicitud recibida</h3>
              <p className="mt-2 font-mono text-xs text-suave">N° de solicitud <span className="font-bold text-texto">{sent.numero}</span></p>
              <p className="mt-2 max-w-sm text-sm text-neutral-300">Un ejecutivo de Motos 360 te contactará al {sent.datos['Teléfono']} con la lista de precios mayorista.</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-marca-claro">Demostración: la solicitud queda solo en este navegador</p>
              <a
                href={whatsappLink(
                  `Hola Motos 360, quiero la lista mayorista (solicitud ${sent.numero}). ` +
                  `${sent.datos['Razón social']}, RUT ${sent.datos.RUT}, ${sent.datos['Tipo de negocio']} en ${sent.datos.Ciudad}. ` +
                  `Contacto: ${sent.datos.Contacto}, ${sent.datos['Teléfono']}.` +
                  (sent.datos.Intereses ? ` Me interesa: ${sent.datos.Intereses}.` : '') +
                  (sent.datos.Volumen ? ` Volumen: ${sent.datos.Volumen}.` : '')
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#25D366] px-6 py-3 font-racing text-sm font-bold uppercase tracking-wider text-black hover:brightness-110"
              >
                <WhatsAppIcon size={16} /> Enviar también por WhatsApp
              </a>
              <button onClick={() => { setSent(null); setIntereses([]); }} className="mt-4 font-mono text-xs uppercase text-marca">Enviar otra solicitud</button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const v = (k: string) => String(f.get(k) ?? '').trim();
                const c: Cotizacion = {
                  numero: nuevoNumero('C'),
                  fecha: new Date().toISOString(),
                  tipo: 'mayorista',
                  titulo: `Lista mayorista · ${v('razon')}`,
                  email: v('email'),
                  datos: {
                    'Razón social': v('razon'), RUT: v('rut'), 'Tipo de negocio': v('tipo'), Contacto: v('contacto'),
                    Ciudad: v('ciudad'), 'Teléfono': v('telefono'), Intereses: intereses.join(', '), Volumen: v('volumen'), Comentarios: v('comentarios'),
                  },
                };
                guardarCotizacion(c);
                setSent(c);
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              <h3 className="sm:col-span-2 font-racing text-3xl font-extrabold uppercase text-texto">Solicitar lista mayorista</h3>
              <label className="sm:col-span-2 text-xs text-neutral-400">Razón social<input name="razon" required className={`${input} mt-1`} placeholder="Taller Los Andes SpA" /></label>
              <label className="text-xs text-neutral-400">RUT empresa<input name="rut" required className={`${input} mt-1`} placeholder="76.123.456-7" /></label>
              <label className="text-xs text-neutral-400">Tipo de negocio
                <select name="tipo" required className={`${input} mt-1`} defaultValue="">
                  <option value="" disabled>Selecciona</option>
                  {TIPOS_NEGOCIO.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className="text-xs text-neutral-400">Nombre de contacto<input name="contacto" required defaultValue={usuario?.nombre} className={`${input} mt-1`} placeholder="Nombre y apellido" /></label>
              <label className="text-xs text-neutral-400">Ciudad / región<input name="ciudad" required className={`${input} mt-1`} placeholder="Concepción, Biobío" /></label>
              <label className="text-xs text-neutral-400">Correo<input name="email" required type="email" defaultValue={usuario?.email} className={`${input} mt-1`} placeholder="compras@taller.cl" /></label>
              <label className="text-xs text-neutral-400">Teléfono / WhatsApp<input name="telefono" type="tel" required defaultValue={usuario?.telefono} className={`${input} mt-1`} placeholder="+56 9 ..." /></label>
              <fieldset className="sm:col-span-2">
                <legend className="text-xs text-neutral-400 mb-2">¿Qué te interesa comprar?</legend>
                <div className="flex flex-wrap gap-2">
                  {INTERESES.map((i) => (
                    <button type="button" key={i} onClick={() => toggle(i)} className={`rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase ${intereses.includes(i) ? 'border-marca bg-marca text-texto' : 'border-white/15 text-neutral-300'}`}>
                      {i}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="sm:col-span-2 text-xs text-neutral-400">Volumen mensual estimado
                <select name="volumen" className={`${input} mt-1`} defaultValue="">
                  <option value="">Selecciona un rango</option>
                  <option>Menos de $500.000</option>
                  <option>$500.000 a $2.000.000</option>
                  <option>$2.000.000 a $5.000.000</option>
                  <option>Más de $5.000.000</option>
                </select>
              </label>
              <label className="sm:col-span-2 text-xs text-neutral-400">Comentarios<textarea name="comentarios" rows={3} className={`${input} mt-1`} placeholder="Marcas o modelos que atiendes, productos que más rotan..." /></label>
              <button type="submit" className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-md bg-marca py-3.5 font-racing text-base font-bold uppercase tracking-wider text-texto shadow-[0_0_20px_color-mix(in_srgb,var(--color-marca)_45%,transparent)] hover:bg-marca-claro">
                <Send size={16} /> Enviar solicitud
              </button>
              <p className="sm:col-span-2 text-[11px] text-neutral-500">Demostración: la solicitud queda guardada solo en este navegador{FUNCIONES.cuentas ? ' y en tu cuenta' : ''}.</p>
            </form>
          )}
        </div>
      </section>
      <BrandsStrip />
    </PageLayout>
  );
};

export const NotFoundPage: React.FC = () => (
  <PageLayout title="Página no encontrada" noindex>
    <div className="max-w-7xl mx-auto px-4 py-28 text-center">
      <p className="font-racing text-[120px] font-black leading-none text-marca neon-text-glow">404</p>
      <h1 className="mt-2 font-racing text-4xl font-extrabold uppercase text-texto">Esta ruta no existe</h1>
      <p className="mt-3 text-suave">La página que buscas se fue de ruta. Vuelve al inicio o revisa el catálogo.</p>
      <div className="mt-8 flex justify-center gap-3">
        <a href="/" className="rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto">Ir al inicio</a>
        <a href="/repuestos" className="rounded-md border border-white/20 px-6 py-3 font-racing font-bold uppercase text-texto">Ver repuestos</a>
      </div>
    </div>
  </PageLayout>
);
