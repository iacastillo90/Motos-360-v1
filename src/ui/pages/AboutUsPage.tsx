import React from 'react';
import { Award, Truck, ShieldCheck, Ship, Users, Wrench, ArrowRight } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { SectionHeader } from '../components/home/shared';
import { BrandsStrip, VisitUs } from '../components/home/HomeSections';
import { Logo } from '../components/atoms/Logo';
import { Button } from '../components/atoms/Button';
import { MOTOS_DATA } from '../../data/motos-data';
import { CIFRAS } from '../../data/contenido';

const STATS = [
  { value: CIFRAS.aniosEnRubro, label: 'Años en el rubro' },
  { value: CIFRAS.repuestosEnStock, label: 'Repuestos en stock' },
  { value: String(MOTOS_DATA.length), label: 'Modelos 0 km' },
  { value: String(CIFRAS.regionesDespacho), label: 'Regiones con despacho' },
];

const VALORES = [
  { icon: Ship, title: 'Importación directa', text: 'Compramos en origen y traemos cada contenedor a Santiago: sin intermediarios, mejor precio.' },
  { icon: Wrench, title: 'Asesoría de taller', text: 'Detrás del mesón hay mecánicos. Validamos la compatibilidad antes de que pagues.' },
  { icon: ShieldCheck, title: 'Garantía real', text: 'Seis meses de garantía y cambio directo en el local cuando algo falla.' },
  { icon: Users, title: 'Detalle y mayorista', text: 'Atendemos al piloto que necesita una pieza y al taller que compra por caja.' },
];

export const AboutUsPage: React.FC = () => (
  <PageLayout title="Quiénes somos" description="Conoce Motos 360 Importadora: años en el rubro de las motos, tienda en Lira 683, Santiago Centro, y despacho de repuestos y accesorios a todo Chile.">
    <section className="relative overflow-hidden border-b border-white/10">
      {/* CONFIRMAR foto del local: cuando el dueño entregue una foto propia del local de Lira 683, va aquí como fondo. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--color-marca)_18%,transparent),transparent_55%)] racing-grid-pattern" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 grid gap-10 lg:grid-cols-[1.3fr_1fr] items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-marca uppercase tracking-widest mb-3">
            <span className="w-2 h-2 bg-marca" /> Quiénes somos
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white font-racing leading-[0.92]">
            Somos <span className="text-marca neon-text-glow">Motos 360</span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-neutral-300 max-w-2xl leading-relaxed">
            Somos Importadora Asia Pacífico SpA, dedicada a la comercialización y distribución de repuestos, accesorios y motocicletas al por mayor y al detalle en todo Chile. Motos 360 es nuestra marca: todo lo que tu moto necesita, en una vuelta completa.
          </p>
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STATS.map((s) => (
              <div key={s.label} className="rounded-lg border border-white/10 bg-black/50 p-4 backdrop-blur-sm">
                <p className="font-racing text-3xl font-extrabold text-white">{s.value}</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-suave">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="hidden lg:flex justify-center">
          <Logo emblem className="w-full max-w-md h-auto drop-shadow-[0_0_40px_color-mix(in_srgb,var(--color-marca)_25%,transparent)]" />
        </div>
      </div>
    </section>

    <section className="py-16 sm:py-20 bg-fondo">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-6 lg:grid-cols-2">
        {[
          { img: '/img/nosotros/mision-moto-curva.webp', icon: Award, title: 'Nuestra misión', text: 'Proveer a nuestros clientes a lo largo de todo Chile una oferta integral de repuestos y accesorios de excelente calidad y precios competitivos.' },
          { img: '/img/nosotros/vision-transmision-cadena.webp', icon: Truck, title: 'Nuestra visión', text: 'Ser la empresa líder en distribución de repuestos y accesorios de motos en Chile, reconocida por disponibilidad inmediata y excelencia operacional.' },
        ].map(({ img, icon: I, title, text }) => (
          <article key={title} className="group overflow-hidden rounded-xl border border-white/10 bg-superficie neon-border-hover transition-all">
            <div className="h-56 overflow-hidden">
              <img src={img} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3">
                <I size={20} className="text-marca" />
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
            <div key={title} className="rounded-xl border border-white/10 bg-superficie p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-marca/15 border border-marca/40 text-marca"><I size={20} /></span>
              <h3 className="mt-4 font-racing text-2xl font-bold uppercase text-white">{title}</h3>
              <p className="mt-2 text-sm text-suave leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col sm:flex-row gap-3">
          <Button size="lg" to="/repuestos" rightIcon={<ArrowRight size={16} />}>Ver catálogo</Button>
          <Button size="lg" variant="secondary" to="/mayoristas">Programa mayorista</Button>
        </div>
      </div>
    </section>
    <BrandsStrip />
    <VisitUs />
  </PageLayout>
);
