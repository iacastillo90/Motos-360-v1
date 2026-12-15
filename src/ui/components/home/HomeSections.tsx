import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck, Timer, ShieldCheck, Lock, CreditCard, ArrowRight, Gauge, Weight, Zap,
  Search, MessageCircle, Store, MapPin, Clock, Phone, Building2, PackageCheck, BadgePercent,
  Headphones, ShoppingCart, Wrench,
} from 'lucide-react';
import { SectionHeader, toCartProduct, discountPct } from './shared';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { MOTOS_DATA } from '../../../data/motos-data';
import catalogo from '../../../data/catalogo.json';
import type { Producto } from '../../../data/types';
import { CONTACTO, SITE, formatCLP, whatsappLink } from '../../../config/site';
import { useProducts } from '../../../core/application/useProducts';

const PRODUCTOS = catalogo as Producto[];

/* ------------------------------------------------------------------ */
/* Franja de beneficios (demo 1)                                        */
/* ------------------------------------------------------------------ */
const BENEFICIOS = [
  { icon: Truck, title: 'Envíos a todo Chile', text: 'Rápido y con seguimiento' },
  { icon: Timer, title: 'Despacho 24–48 h', text: 'Entrega ágil en días hábiles' },
  { icon: ShieldCheck, title: '6 meses de garantía', text: 'Calidad asegurada en cada pieza' },
  { icon: Lock, title: 'Pago 100% seguro', text: 'Webpay, tarjetas y transferencia' },
  { icon: CreditCard, title: '3 cuotas sin interés', text: 'Sin costo adicional' },
];

export const BenefitsStrip: React.FC = () => (
  <section className="relative z-10 bg-[#0f0f0f] border-y border-white/10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
      {BENEFICIOS.map(({ icon: I, title, text }) => (
        <div key={title} className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#f05212]/40 bg-[#f05212]/10 text-[#f05212]">
            <I size={20} />
          </span>
          <div className="min-w-0">
            <p className="font-racing text-base font-bold uppercase leading-tight text-white">{title}</p>
            <p className="text-[11px] text-[#8a8aa3] leading-snug">{text}</p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Cinta de categorías (demo 2)                                         */
/* ------------------------------------------------------------------ */
const TICKER = ['Motos 0 km', 'Frenos y discos', 'Neumáticos', 'Baterías AGM y gel', 'Bujías iridium', 'Aceites 4T y 2T', 'Cascos certificados', 'Maletas y baúles', 'Iluminación LED', 'Empaquetaduras', 'Venta por mayor'];

export const CategoryTicker: React.FC = () => (
  <div className="overflow-hidden bg-[#140B06] border-b border-white/10 py-3" aria-hidden="true">
    <div className="flex w-max animate-marquee">
      {[...TICKER, ...TICKER].map((t, i) => (
        <span key={i} className="flex items-center gap-3 px-5 font-racing text-lg font-bold uppercase tracking-wider text-neutral-300 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rotate-45 bg-[#f05212]" />
          {t}
        </span>
      ))}
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* Categorías en bento (demo 2)                                         */
/* ------------------------------------------------------------------ */
const BENTO = [
  { title: 'Motos 0 km', sub: 'Calle, enduro, touring y ATV con papeles al día', href: '/motos', img: '/img/bento/bento-motos.webp', count: `${MOTOS_DATA.length} modelos`, big: true },
  { title: 'Repuestos y frenos', sub: 'Pastillas, discos, neumáticos y ópticas', href: '/repuestos', img: '/img/bento/bento-repuestos.webp', count: '85 productos' },
  { title: 'Motor y encendido', sub: 'Baterías, bujías y empaquetaduras', href: '/repuestos/baterias', img: '/img/bento/bento-motor.webp', count: '35 productos' },
  { title: 'Lubricantes y fluidos', sub: 'Aceites, líquidos de freno y refrigerantes', href: '/lubricantes', img: '/img/bento/bento-lubricantes.webp', count: '25 productos' },
  { title: 'Cascos certificados', sub: 'Integrales, modulares y abiertos', href: '/accesorios/cascos', img: '/img/bento/bento-cascos.webp', count: '15 modelos' },
  { title: 'Maletas y baúles', sub: 'Top case, laterales y alforjas', href: '/accesorios/maletas', img: '/img/bento/bento-maletas.webp', count: '17 modelos' },
];

export const CategoryBento: React.FC = () => (
  <section className="py-16 sm:py-20 bg-[#0f0f0f] racing-grid-pattern">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Explora por familia"
        title="Todo para tu"
        highlight="máquina"
        description="Seis familias de producto importadas directamente. Elige una y filtra por subcategoría o por tu modelo de moto."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
        {BENTO.map((b) => (
          <Link
            key={b.title}
            to={b.href}
            className={`group relative overflow-hidden rounded-xl border border-white/10 bg-[#140B06] neon-border-hover transition-all ${b.big ? 'sm:col-span-2 lg:row-span-2 min-h-[320px] lg:min-h-[480px]' : 'min-h-[220px]'}`}
          >
            <img src={b.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-6 pb-24 opacity-90 transition-transform duration-500 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <span className="inline-block mb-2 rounded-sm bg-[#f05212]/15 border border-[#f05212]/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#ff6900]">{b.count}</span>
              <h3 className={`font-racing font-extrabold uppercase text-white leading-none ${b.big ? 'text-4xl' : 'text-2xl'}`}>{b.title}</h3>
              <p className="mt-1 text-xs text-neutral-300">{b.sub}</p>
              <span className="mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#f05212] group-hover:gap-2.5 transition-all">
                Ver catálogo <ArrowRight size={13} />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Showroom de motos (demo 2)                                           */
/* ------------------------------------------------------------------ */
export const MotoCard: React.FC<{ moto: (typeof MOTOS_DATA)[number] }> = ({ moto }) => (
  <article className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#140B06] neon-border-hover transition-all">
    <Link to={`/motos/${moto.id}`} className="relative block aspect-[4/3] bg-gradient-to-b from-[#1d1d22] to-[#0f0f0f]">
      <img src={moto.imagenSm} alt={moto.nombre} loading="lazy" className="h-full w-full object-contain p-4 transition-transform duration-500 group-hover:scale-105" />
      <span className="absolute left-3 top-3 rounded-sm bg-[#f05212] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">{moto.tipo}</span>
      <span className="absolute right-3 top-3 rounded-sm bg-black/60 border border-white/10 px-2 py-0.5 font-mono text-[10px] text-neutral-300">{moto.anio}</span>
    </Link>
    <div className="flex flex-1 flex-col p-4">
      <p className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3]">{moto.marca}</p>
      <h3 className="mt-1 font-racing text-xl font-bold uppercase leading-tight text-white">{moto.nombre}</h3>
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-md border border-white/10 bg-black/40 p-2 font-mono text-[10px] text-neutral-300">
        <span className="flex items-center gap-1"><Gauge size={12} className="text-[#f05212]" />{moto.cilindrada} cc</span>
        <span className="flex items-center gap-1 truncate"><Zap size={12} className="text-[#f05212]" />{moto.potencia.split('@')[0].trim()}</span>
        <span className="flex items-center gap-1"><Weight size={12} className="text-[#f05212]" />{moto.peso}</span>
      </div>
      <div className="mt-auto pt-4 flex items-end justify-between gap-2">
        <div>
          <p className="text-[10px] font-mono uppercase text-[#8a8aa3]">Precio lista</p>
          <p className="font-racing text-2xl font-extrabold text-white tabular-nums">{formatCLP(moto.precio)}</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/motos/${moto.id}`} className="rounded-md border border-white/15 px-3 py-2 font-mono text-[11px] uppercase text-neutral-200 hover:border-[#f05212] hover:text-white">Ficha</Link>
          <a href={whatsappLink(`Hola Motos 360, quiero cotizar la ${moto.nombre}`)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-md bg-[#25D366] px-3 py-2 font-mono text-[11px] font-bold uppercase text-black hover:brightness-110">
            <WhatsAppIcon size={13} /> Cotizar
          </a>
        </div>
      </div>
    </div>
  </article>
);

export const MotoShowroom: React.FC = () => (
  <section className="py-16 sm:py-20 bg-[#0b0b0d] border-y border-white/5">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Showroom 2025–2026"
        title="Motos para cada"
        highlight="terreno"
        description="Importación directa: precio de lista, papeles al día y entrega inmediata en Lira 683."
        action={
          <Link to="/motos" className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#f05212] hover:text-white">
            Ver las {MOTOS_DATA.length} motos <ArrowRight size={14} />
          </Link>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {MOTOS_DATA.slice(0, 4).map((m) => <MotoCard key={m.id} moto={m} />)}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Ofertas de la semana con cuenta regresiva (demo 2)                   */
/* ------------------------------------------------------------------ */
function nextSunday() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  d.setHours(23, 59, 59, 0);
  return d.getTime();
}

const Countdown: React.FC = () => {
  const [left, setLeft] = useState(() => nextSunday() - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(nextSunday() - Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor(left / 1000));
  const parts = [
    ['Días', Math.floor(s / 86400)],
    ['Hrs', Math.floor((s % 86400) / 3600)],
    ['Min', Math.floor((s % 3600) / 60)],
    ['Seg', s % 60],
  ] as const;
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3] mr-1">Terminan en</span>
      {parts.map(([l, v]) => (
        <span key={l} className="flex min-w-[46px] flex-col items-center rounded-md border border-[#f05212]/40 bg-[#140B06] px-2 py-1">
          <span className="font-racing text-xl font-extrabold tabular-nums text-white leading-none">{String(v).padStart(2, '0')}</span>
          <span className="font-mono text-[9px] uppercase text-[#8a8aa3]">{l}</span>
        </span>
      ))}
    </div>
  );
};

export const OfferCard: React.FC<{ p: Producto }> = ({ p }) => {
  const { addToCart } = useProducts();
  const pct = discountPct(p.precio, p.precioOferta);
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#140B06] neon-border-hover transition-all">
      <div className="relative aspect-square bg-white/[0.03]">
        <img src={p.imagenSm || p.imagen} alt={p.nombre} loading="lazy" className="h-full w-full object-contain p-5 transition-transform duration-500 group-hover:scale-105" />
        {pct > 0 && <span className="absolute left-3 top-3 rounded-sm bg-[#f05212] px-2 py-0.5 font-mono text-[10px] font-bold text-white">-{pct}%</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3]">{p.marca} · {p.subcategoria || p.categoria}</p>
        <h3 className="mt-1 font-racing text-lg font-bold uppercase leading-tight text-white line-clamp-2">{p.nombre}</h3>
        <p className="mt-1 text-[11px] text-neutral-400">{p.compatibilidad}</p>
        <div className="mt-auto pt-3 flex items-end justify-between">
          <div>
            {p.precioOferta && <p className="text-[11px] text-neutral-500 line-through tabular-nums">{formatCLP(p.precio)}</p>}
            <p className="font-racing text-2xl font-extrabold text-[#f05212] tabular-nums leading-none">{formatCLP(p.precioOferta ?? p.precio)}</p>
          </div>
          <span className={`font-mono text-[10px] ${p.stock > 3 ? 'text-emerald-400' : 'text-amber-400'}`}>Stock: {p.stock}</span>
        </div>
        <button
          type="button"
          onClick={() => addToCart(toCartProduct(p), 1)}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#f05212] py-2.5 font-racing text-sm font-bold uppercase tracking-wider text-white hover:bg-[#ff6900] transition-colors"
        >
          <ShoppingCart size={15} /> Agregar al carrito
        </button>
      </div>
    </article>
  );
};

export const WeeklyDeals: React.FC = () => {
  const ofertas = useMemo(() => PRODUCTOS.filter((p) => p.precioOferta && p.categoria !== 'motos').slice(0, 8), []);
  return (
    <section className="py-16 sm:py-20 bg-[#0f0f0f]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Precios especiales de importador"
          title="Ofertas de la"
          highlight="semana"
          description="Descuentos reales en insumos de alta rotación hasta agotar stock."
          action={<Countdown />}
        />
        <div className="grid gap-3 sm:gap-5 grid-cols-2 lg:grid-cols-4">
          {ofertas.map((p) => <OfferCard key={p.id} p={p} />)}
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Venta por mayor                                                      */
/* ------------------------------------------------------------------ */
export const WHOLESALE_POINTS = [
  { icon: BadgePercent, title: 'Precio de importador', text: 'Lista mayorista por volumen para talleres, tiendas y flotas.' },
  { icon: PackageCheck, title: 'Stock propio en Santiago', text: 'Más de 5.000 SKU en bodega, sin esperar contenedor.' },
  { icon: Truck, title: 'Despacho a regiones', text: 'Consolidamos tu pedido y lo enviamos por transporte de carga.' },
  { icon: Headphones, title: 'Ejecutivo asignado', text: 'Cotizaciones por WhatsApp o correo en menos de 24 h.' },
];

export const WholesaleSection: React.FC = () => (
  <section className="relative overflow-hidden py-16 sm:py-24 bg-[#140B06] border-y border-[#f05212]/20">
    <div className="absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full bg-[#f05212]/10 blur-3xl pointer-events-none" />
    <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-10 lg:grid-cols-2 items-center">
      <div>
        <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-3">
          <Building2 size={14} /> Talleres · Tiendas · Flotas
        </div>
        <h2 className="text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white font-racing leading-[0.92]">
          ¿Tienes taller o tienda? <span className="text-[#f05212] neon-text-glow">Compra por mayor</span>
        </h2>
        <p className="mt-4 text-sm sm:text-base text-neutral-300 max-w-xl">
          Como importadora trabajamos con precio directo. Regístrate como cliente mayorista y recibe la lista de precios por volumen, condiciones de pago y despacho a todo Chile.
        </p>
        <div className="mt-7 flex flex-col sm:flex-row gap-3">
          <Link to="/mayoristas" className="inline-flex items-center justify-center gap-2 rounded-md bg-[#f05212] px-7 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-white shadow-[0_0_24px_rgba(240,82,18,0.5)] hover:bg-[#ff6900]">
            Solicitar lista mayorista <ArrowRight size={17} />
          </Link>
          <a href={whatsappLink('Hola Motos 360, quiero información de venta por mayor')} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 bg-black/40 px-6 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-white hover:border-[#25D366]">
            <WhatsAppIcon size={17} className="text-[#25D366]" /> Hablar con un ejecutivo
          </a>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {WHOLESALE_POINTS.map(({ icon: I, title, text }) => (
          <div key={title} className="rounded-xl border border-white/10 bg-black/40 p-5">
            <I size={22} className="text-[#f05212]" />
            <h3 className="mt-3 font-racing text-xl font-bold uppercase text-white">{title}</h3>
            <p className="mt-1 text-xs text-[#8a8aa3] leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Marcas (demo 1)                                                      */
/* ------------------------------------------------------------------ */
const MARCAS = ['ngk', 'brembo', 'did', 'ipone', 'maxima', 'npc'];

export const BrandsStrip: React.FC = () => (
  <section className="bg-[#0f0f0f] border-b border-white/10 py-10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center gap-8">
      <p className="shrink-0 font-racing text-xl font-bold uppercase leading-tight text-white text-center md:text-left">
        Marcas que <span className="text-[#f05212]">importamos</span>
      </p>
      <div className="grid flex-1 grid-cols-3 sm:grid-cols-6 items-center gap-6">
        {MARCAS.map((m) => (
          <img key={m} src={`/img/marcas/${m}-trans.webp`} alt={m.toUpperCase()} loading="lazy" className="mx-auto h-8 sm:h-9 w-auto object-contain opacity-80 grayscale brightness-[3] hover:opacity-100 hover:grayscale-0 hover:brightness-100 transition-all" />
        ))}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Cómo comprar (demo 2)                                                */
/* ------------------------------------------------------------------ */
const PASOS = [
  { icon: Search, title: 'Elige tu repuesto o moto', text: 'Navega el catálogo o usa el buscador por moto para ver solo lo compatible.' },
  { icon: MessageCircle, title: 'Confirma compatibilidad', text: 'Escríbenos por WhatsApp con tu modelo y año: un técnico valida la pieza antes de pagar.' },
  { icon: Store, title: 'Retira o recibe', text: 'Retira en Lira 683 o recibe en tu casa o taller en 24 a 48 horas.' },
];

export const HowToBuy: React.FC = () => (
  <section className="py-16 sm:py-20 bg-[#0b0b0d]">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader eyebrow="Proceso transparente" title="Cómo comprar en" highlight="Motos 360" align="center" description="Comprar un repuesto no debe ser una apuesta. Te acompañamos en cada paso." />
      <div className="grid gap-5 md:grid-cols-3">
        {PASOS.map(({ icon: I, title, text }, i) => (
          <div key={title} className="relative rounded-xl border border-white/10 bg-[#140B06] p-6">
            <span className="absolute right-5 top-4 font-racing text-6xl font-black text-white/5">0{i + 1}</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-[#f05212] text-white shadow-[0_0_18px_rgba(240,82,18,0.5)]"><I size={20} /></span>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-[#f05212]">Paso 0{i + 1}</p>
            <h3 className="mt-1 font-racing text-2xl font-bold uppercase text-white">{title}</h3>
            <p className="mt-2 text-sm text-[#8a8aa3] leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Visítanos + ¿tienes el repuesto en mano? (demo 1 + demo 2)           */
/* ------------------------------------------------------------------ */
export const VisitUs: React.FC = () => (
  <section className="py-16 sm:py-20 bg-[#0f0f0f] border-t border-white/10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <SectionHeader eyebrow="Barrio Lira · Santiago Centro" title="Local físico y" highlight="retiro inmediato" description="Exhibición de motos, mesón de atención técnica y bodega central en el tradicional barrio de repuestos de Santiago." />
        <div className="space-y-3">
          {[
            { icon: MapPin, label: 'Dirección', value: `${CONTACTO.direccion}, ${CONTACTO.region}` },
            { icon: Clock, label: 'Horario', value: `${CONTACTO.horarioSemana} · ${CONTACTO.horarioSabado}` },
            { icon: Phone, label: 'Contacto', value: `WhatsApp ${CONTACTO.whatsappTexto} · Fono ${CONTACTO.telefonoTexto}` },
          ].map(({ icon: I, label, value }) => (
            <div key={label} className="flex items-start gap-3 rounded-lg border border-white/10 bg-[#140B06] p-4">
              <I size={18} className="mt-0.5 shrink-0 text-[#f05212]" />
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3]">{label}</p>
                <p className="text-sm text-white">{value}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 overflow-hidden rounded-xl border border-white/10 h-56 bg-[#140B06]">
          <iframe title="Mapa Motos 360" src={SITE.mapsEmbed} className="h-full w-full grayscale invert-[0.9] contrast-[0.9]" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        </div>
      </div>
      <div className="flex flex-col justify-center rounded-2xl border border-[#f05212]/40 bg-gradient-to-br from-[#1a0d06] to-[#0f0f0f] p-6 sm:p-10 neon-border">
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#f05212]/40 bg-[#f05212]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-[#ff6900]">
          <Wrench size={12} /> Servicio técnico personalizado
        </span>
        <h3 className="mt-4 font-racing text-4xl sm:text-5xl font-extrabold uppercase leading-[0.95] text-white">¿Tienes el repuesto <span className="text-[#f05212]">en mano?</span></h3>
        <p className="mt-4 text-sm text-neutral-300 leading-relaxed">
          Envíanos una foto del código del repuesto viejo o de la patente de tu moto. Nuestro equipo busca la pieza idéntica en inventario en menos de 5 minutos.
        </p>
        <a href={whatsappLink('Hola Motos 360, les envío la foto de mi repuesto para cotizar')} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-[#25D366] px-6 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-black hover:brightness-110">
          <WhatsAppIcon size={18} /> Consultar por WhatsApp ahora
        </a>
        <a href={`tel:${CONTACTO.telefono}`} className="mt-3 inline-flex items-center justify-center gap-2 rounded-md border border-white/15 px-6 py-3 font-racing text-base font-bold uppercase tracking-wider text-white hover:border-[#f05212]">
          <Phone size={16} className="text-[#f05212]" /> Llamar al local
        </a>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Botones flotantes (demo 1 + demo 2)                                  */
/* ------------------------------------------------------------------ */
export const FloatingContact: React.FC = () => (
  <a
    href={whatsappLink()}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Escríbenos por WhatsApp"
    className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_8px_30px_rgba(37,211,102,0.45)] hover:scale-105 transition-transform"
  >
    <WhatsAppIcon size={28} />
  </a>
);

