import React from 'react';
import { Link } from 'react-router-dom';
import { Award, Truck, ShieldCheck, Ship, Users, Wrench, ArrowRight } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { SectionHeader } from '../components/home/shared';
import { BrandsStrip, VisitUs } from '../components/home/HomeSections';
import { Logo } from '../components/atoms/Logo';

const STATS = [
  { value: '20+', label: 'Años en el rubro' },
  { value: '5.000+', label: 'Repuestos en stock' },
  { value: '12', label: 'Modelos 0 km' },
  { value: '16', label: 'Regiones con despacho' },
];

const VALORES = [
  { icon: Ship, title: 'Importación directa', text: 'Compramos en origen y traemos cada contenedor a Santiago: sin intermediarios, mejor precio.' },
  { icon: Wrench, title: 'Asesoría de taller', text: 'Detrás del mesón hay mecánicos. Validamos la compatibilidad antes de que pagues.' },
  { icon: ShieldCheck, title: 'Garantía real', text: 'Seis meses de garantía y cambio directo en el local cuando algo falla.' },
  { icon: Users, title: 'Detalle y mayorista', text: 'Atendemos al piloto que necesita una pieza y al taller que compra por caja.' },
];

export const AboutUsPage: React.FC = () => (
  <PageLayout>
    <section className="relative overflow-hidden border-b border-white/10">
      <img src="/img/nosotros/fachada-tienda-lira.webp" alt="Local de Motos 360 en Lira 683" className="absolute inset-0 h-full w-full object-cover opacity-25" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f0f] via-[#0f0f0f]/85 to-[#0f0f0f]/40" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 grid gap-10 lg:grid-cols-[1.3fr_1fr] items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-3">
            <span className="w-2 h-2 bg-[#f05212]" /> Quiénes somos
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white font-racing leading-[0.92]">
            Somos <span className="text-[#f05212] neon-text-glow">Motos 360</span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-neutral-300 max-w-2xl leading-relaxed">
            Somos Importadora Asia Pacífico SpA, dedicada a la comercialización y distribución de repuestos, accesorios y motocicletas al por mayor y al detalle en todo Chile. Motos 360 es nuestra marca: todo lo que tu moto necesita, en una vuelta completa.
          </p>
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STATS.map((s) => (
              <div key={s.label} className="rounded-lg border border-white/10 bg-black/50 p-4 backdrop-blur-sm">
                <p className="font-racing text-3xl font-extrabold text-white">{s.value}</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#8a8aa3]">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="hidden lg:flex justify-center">
          <Logo emblem className="w-full max-w-md h-auto drop-shadow-[0_0_40px_rgba(240,82,18,0.25)]" />
        </div>
      </div>
    </section>

    <section className="py-16 sm:py-20 bg-[#0f0f0f]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-6 lg:grid-cols-2">
        {[
          { img: '/img/nosotros/mision-moto-curva.webp', icon: Award, title: 'Nuestra misión', text: 'Proveer a nuestros clientes a lo largo de todo Chile una oferta integral de repuestos y accesorios de excelente calidad y precios competitivos.' },
          { img: '/img/nosotros/vision-transmision-cadena.webp', icon: Truck, title: 'Nuestra visión', text: 'Ser la empresa líder en distribución de repuestos y accesorios de motos en Chile, reconocida por disponibilidad inmediata y excelencia operacional.' },
        ].map(({ img, icon: I, title, text }) => (
          <article key={title} className="group overflow-hidden rounded-xl border border-white/10 bg-[#140B06] neon-border-hover transition-all">
            <div className="h-56 overflow-hidden">
              <img src={img} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3">
                <I size={20} className="text-[#f05212]" />
                <h2 className="font-racing text-3xl font-extrabold uppercase text-white">{title}</h2>
              </div>
              <p className="mt-3 text-sm text-neutral-300 leading-relaxed">{text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>

    <section className="py-16 sm:py-20 bg-[#0b0b0d] border-y border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader eyebrow="Lo que nos mueve" title="Una vuelta" highlight="completa" description="Por eso nos llamamos 360: desde el contenedor hasta tu moto, nos hacemos cargo de todo el recorrido." />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {VALORES.map(({ icon: I, title, text }) => (
            <div key={title} className="rounded-xl border border-white/10 bg-[#140B06] p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-[#f05212]/15 border border-[#f05212]/40 text-[#f05212]"><I size={20} /></span>
              <h3 className="mt-4 font-racing text-2xl font-bold uppercase text-white">{title}</h3>
              <p className="mt-2 text-sm text-[#8a8aa3] leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col sm:flex-row gap-3">
          <Link to="/repuestos" className="inline-flex items-center justify-center gap-2 rounded-md bg-[#f05212] px-7 py-3.5 font-racing font-bold uppercase tracking-wider text-white hover:bg-[#ff6900]">Ver catálogo <ArrowRight size={16} /></Link>
          <Link to="/mayoristas" className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 px-7 py-3.5 font-racing font-bold uppercase tracking-wider text-white hover:border-[#f05212]">Programa mayorista</Link>
        </div>
      </div>
    </section>
    <BrandsStrip />
    <VisitUs />
  </PageLayout>
);
