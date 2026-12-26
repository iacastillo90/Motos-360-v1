import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck, ShieldCheck, Lock, ArrowRight, Gauge, Weight, Zap,
  Search, MessageCircle, Store, MapPin, Clock, Phone, PackageCheck, BadgePercent,
  Headphones, Wrench, Star, ClipboardCheck, Pause, Play,
} from 'lucide-react';
import { SectionHeader } from './shared';
import { LogoKN, LogoMaxima, LogoNPC, type BrandLogoProps } from './BrandLogos';
import { ProductoCard } from '../molecules/ProductoCard';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { Button } from '../atoms/Button';
import { Badge } from '../atoms/Badge';
import { Price } from '../atoms/Price';
import { ProductImage } from '../atoms/ProductImage';
import { MOTOS as MOTOS_DATA } from '../../../data/catalogo';
import type { Moto } from '../../../data/types';
import { contarPorFamilia, productosEnOferta } from '../../../data/catalogo';
import { CIFRAS, TESTIMONIOS } from '../../../data/contenido';
import { CONTACTO, SITE, saludo, telLink, whatsappLink } from '../../../config/site';
import { contenido, txt } from '../../../data/sitio';
import { urlImagen } from '../../../lib/api';
import { MapaDiferido } from '../molecules/MapaDiferido';

/* ------------------------------------------------------------------ */
/* 2 · Franja de beneficios                                             */
/* ------------------------------------------------------------------ */
// Los textos vienen del panel → Sitio → Inicio; los íconos van por posición.
const ICONOS_BENEFICIOS = [Truck, Store, ShieldCheck, Lock, MessageCircle];
const conIconos = (lista: { titulo: string; texto: string }[], iconos: React.ComponentType<{ size?: number; className?: string }>[]) =>
  lista.map((x, i) => ({ icon: iconos[i % iconos.length], title: txt(x.titulo), text: txt(x.texto) }));

export const BenefitsStrip: React.FC = () => (
  <section data-zona="inicio-beneficios" className="relative z-10 bg-fondo border-y border-white/10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
      {conIconos(contenido().inicio.beneficios, ICONOS_BENEFICIOS).map(({ icon: I, title, text }) => (
        <div key={title} className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-marca/40 bg-marca/10 text-marca">
            <I size={20} />
          </span>
          <div className="min-w-0">
            <p className="font-racing text-base font-bold uppercase leading-tight text-texto">{title}</p>
            <p className="text-[11px] text-suave leading-snug">{text}</p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 3 · Categorías en bento                                              */
/* ------------------------------------------------------------------ */
/** Las variantes chicas (320, 480 y 800 px de ancho) las genera scripts/variantes-imagenes.mjs a partir del original. */
const srcsetBento = (nombre: string, anchos: number[], original: number) =>
  [...anchos.map((a) => `/img/bento/${nombre}-${a}.webp ${a}w`), `/img/bento/${nombre}.webp ${original}w`].join(', ');

/** Las tarjetas chicas miden 280 px de alto: la foto queda limitada por el alto y se ve a ≤ 190 px de ancho. */
const SIZES_BENTO_CHICA = '190px';
/** La de motos ocupa 2×2 desde md: la foto se ve a ~694 px; debajo, al ancho de la tarjeta menos el padding. */
const SIZES_BENTO_GRANDE = '(min-width: 768px) 694px, (min-width: 640px) calc(50vw - 80px), calc(100vw - 80px)';

const contar = (n: number, que: string) => `${n} ${que}${n === 1 ? '' : 's'}`;

/** Es una función: los contadores salen del catálogo, que llega de la API después de cargar este archivo. */
const bento = (): {
  title: string;
  sub: string;
  href: string;
  img: string;
  /** srcset con las variantes y medida del original (para width/height). */
  srcSet: string;
  medida: [number, number];
  count: string;
  big?: boolean;
  /** Alto y posición de la foto, iguales en claro y oscuro: cada foto termina antes del texto. */
  imgClass: string;
  /** Foto del modo oscuro: mismo producto, recortado con transparencia real (en la de modo claro lo blanco es transparente). */
  oscuro: { img: string; srcSet: string; medida: [number, number] };
}[] => [
  { title: 'Motos 0 km', sub: 'Calle, deportivas y touring con papeles al día', href: '/motos', img: '/img/bento/bento-motos-800.webp', srcSet: srcsetBento('bento-motos', [320, 480, 800], 1200), medida: [1200, 600], count: contar(MOTOS_DATA.length, 'modelo'), big: true, imgClass: 'top-3 h-[150px] px-4 md:top-6 md:h-[400px]', oscuro: { img: '/img/bento/bento-motos-oscuro-800.webp', srcSet: srcsetBento('bento-motos-oscuro', [320, 480, 800], 1200), medida: [1200, 600] } },
  { title: 'Repuestos y frenos', sub: 'Pastillas, discos, neumáticos y ópticas', href: '/repuestos', img: '/img/bento/bento-repuestos-480.webp', srcSet: srcsetBento('bento-repuestos', [320, 480], 765), medida: [765, 1024], count: contar(contarPorFamilia('repuestos'), 'producto'), imgClass: '-top-7 h-[189px]', oscuro: { img: '/img/bento/bento-repuestos-oscuro-480.webp', srcSet: srcsetBento('bento-repuestos-oscuro', [320, 480], 765), medida: [765, 1024] } },
  { title: 'Baterías', sub: 'AGM, gel y convencionales de 12 V', href: '/repuestos/baterias', img: '/img/bento/bento-motor-480.webp', srcSet: srcsetBento('bento-motor', [320, 480, 800], 1200), medida: [1200, 1097], count: contar(contarPorFamilia('repuestos', ['baterias']), 'producto'), imgClass: '-top-1 h-[162px]', oscuro: { img: '/img/bento/bento-motor-oscuro-480.webp', srcSet: srcsetBento('bento-motor-oscuro', [320, 480, 800], 1200), medida: [1200, 1097] } },
  { title: 'Lubricantes y fluidos', sub: 'Aceites, líquidos de freno y refrigerantes', href: '/lubricantes', img: '/img/bento/bento-lubricantes-480.webp', srcSet: srcsetBento('bento-lubricantes', [320, 480], 768), medida: [768, 1024], count: contar(contarPorFamilia('lubricantes'), 'producto'), imgClass: '-top-1 h-[165px]', oscuro: { img: '/img/bento/bento-lubricantes-oscuro-480.webp', srcSet: srcsetBento('bento-lubricantes-oscuro', [320, 480], 768), medida: [768, 1024] } },
  { title: 'Cascos certificados', sub: 'Integrales, modulares y abiertos', href: '/accesorios/cascos', img: '/img/bento/bento-cascos-480.webp', srcSet: srcsetBento('bento-cascos', [320, 480], 768), medida: [768, 1024], count: contar(contarPorFamilia('accesorios', ['cascos']), 'modelo'), imgClass: '-top-14 h-[245px]', oscuro: { img: '/img/bento/bento-cascos-oscuro-480.webp', srcSet: srcsetBento('bento-cascos-oscuro', [320, 480], 768), medida: [768, 1024] } },
  { title: 'Maletas y baúles', sub: 'Top case, laterales y alforjas', href: '/accesorios/maletas', img: '/img/bento/bento-maletas.webp', srcSet: srcsetBento('bento-maletas', [320], 370), medida: [370, 286], count: contar(contarPorFamilia('accesorios', ['maletas']), 'modelo'), imgClass: 'top-4 h-[130px]', oscuro: { img: '/img/bento/bento-maletas-oscuro.webp', srcSet: srcsetBento('bento-maletas-oscuro', [320], 370), medida: [370, 276] } },
];

export const CategoryBento: React.FC = () => (
  <section data-zona="inicio-familias" className="py-16 sm:py-20 bg-fondo racing-grid-pattern">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Explora por familia"
        title="Todo para tu"
        highlight="máquina"
        description="Motos, repuestos, lubricantes y accesorios importados directamente. Elige una familia y filtra por subcategoría o por tu modelo de moto."
      />
      {/* Grilla de 3 columnas desde md: Motos (2x2) + 2 tarjetas a la derecha + 3 iguales abajo, sin huérfanas */}
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        {bento().map((b) => (
          <Link
            key={b.title}
            to={b.href}
            className={`group relative overflow-hidden rounded-xl border border-white/10 bg-superficie neon-border-hover transition-all ${b.big ? 'md:col-span-2 md:row-span-2 min-h-[300px] md:min-h-[576px]' : 'min-h-[280px] md:min-h-[320px] lg:min-h-[280px]'}`}
          >
            {/* Solo en oscuro y siempre DETRÁS de la foto: degradado de la tarjeta y foco de luz que separa las piezas negras del fondo */}
            <div data-velo="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[55%] bg-gradient-to-t from-black via-black/70 to-transparent dark:block" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 hidden h-[75%] dark:block bg-[radial-gradient(ellipse_55%_60%_at_50%_45%,rgba(255,255,255,0.22),rgba(255,255,255,0.08)_50%,transparent_78%)]"
            />
            {/* Una foto por modo: la oculta queda en display:none y, con loading="lazy", no se descarga */}
            {[{ ...b, modo: 'dark:hidden' }, { ...b.oscuro, modo: 'hidden dark:block' }].map((foto) => (
              <img
                key={foto.img}
                src={foto.img}
                srcSet={foto.srcSet}
                sizes={b.big ? SIZES_BENTO_GRANDE : SIZES_BENTO_CHICA}
                width={foto.medida[0]}
                height={foto.medida[1]}
                alt=""
                loading="lazy"
                decoding="async"
                className={`bento-img pointer-events-none absolute inset-x-0 mx-auto w-full object-contain transition-[transform,filter] duration-500 group-hover:scale-105 ${b.imgClass} ${foto.modo}`}
              />
            ))}
            <div className="absolute inset-x-0 bottom-0 p-5">
              <span className="inline-block mb-2 rounded-sm bg-marca/15 border border-marca/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-marca-claro">{b.count}</span>
              <h3 className={`font-racing font-extrabold uppercase text-texto leading-none ${b.big ? 'text-4xl' : 'text-2xl'}`}>{b.title}</h3>
              <p className="mt-1 text-xs text-neutral-300">{b.sub}</p>
              <span className="mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-marca group-hover:gap-2.5 transition-all">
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
/* 5 · Showroom de motos                                                */
/* ------------------------------------------------------------------ */
/** `prioridad`: la foto no carga perezosa (en /motos, la primera es el LCP en el celular). */
export const MotoCard: React.FC<{ moto: Moto; prioridad?: boolean }> = ({ moto, prioridad }) => (
  <article data-producto={moto.id} className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-superficie neon-border-hover transition-all">
    <Link to={`/motos/${moto.id}`} tabIndex={-1} aria-hidden="true">
      <ProductImage src={moto.imagenSm} srcSm={moto.imagenSm} srcLg={moto.imagenLg} alt="" ratio="4/3" prioridad={prioridad} zoom>
        <Badge className="absolute left-3 top-3">{moto.tipo}</Badge>
        <Badge variant="dark" className="absolute right-3 top-3">{moto.anio}</Badge>
      </ProductImage>
    </Link>
    <div className="flex flex-1 flex-col p-4">
      <p className="font-mono text-[10px] uppercase tracking-widest text-suave">{moto.marca}</p>
      <h3 className="mt-1 font-racing text-xl font-bold uppercase leading-tight text-texto">
        <Link to={`/motos/${moto.id}`} className="hover:text-marca-claro">{moto.nombre}</Link>
      </h3>
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-md border border-white/10 bg-hundido/40 p-2 font-mono text-[10px] text-neutral-300">
        <span className="flex items-center gap-1"><Gauge size={12} className="text-marca" />{moto.cilindrada} cc</span>
        <span className="flex items-center gap-1 truncate"><Zap size={12} className="text-marca" />{moto.potencia.split('@')[0].trim()}</span>
        <span className="flex items-center gap-1"><Weight size={12} className="text-marca" />{moto.peso}</span>
      </div>
      <div className="mt-auto pt-4 flex items-end justify-between gap-2">
        <Price value={moto.precio} label={moto.precio ? 'Precio lista' : undefined} />
        <Button variant="secondary" size="sm" to={`/motos/${moto.id}`}>Ficha</Button>
      </div>
      <Button
        variant="whatsapp"
        size="sm"
        fullWidth
        className="mt-3"
        href={whatsappLink(`${saludo()}, quiero cotizar la ${moto.nombre}`)}
        leftIcon={<WhatsAppIcon size={14} />}
      >
        Cotizar por WhatsApp
      </Button>
    </div>
  </article>
);

export const MotoShowroom: React.FC = () => MOTOS_DATA.length === 0 ? null : (
  <section data-zona="inicio-motos" className="py-16 sm:py-20 bg-alterno border-y border-white/5">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Showroom 2025"
        title="Motos para cada"
        highlight="camino"
        description="Importación directa: papeles al día, garantía y entrega inmediata en Lira 683."
        action={
          <Button variant="ghost" size="sm" to="/motos" rightIcon={<ArrowRight size={14} />} className="text-marca">
            {MOTOS_DATA.length === 1 ? 'Ver la moto' : `Ver las ${MOTOS_DATA.length} motos`}
          </Button>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {MOTOS_DATA.slice(0, 4).map((m) => <MotoCard key={m.id} moto={m} />)}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 4 · Ofertas de la semana con cuenta regresiva                        */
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
      <span className="font-mono text-[10px] uppercase tracking-widest text-suave mr-1">Terminan en</span>
      {parts.map(([l, v]) => (
        <span key={l} className="flex min-w-[46px] flex-col items-center rounded-md border border-marca/40 bg-superficie px-2 py-1">
          <span className="font-racing text-xl font-extrabold tabular-nums text-texto leading-none">{String(v).padStart(2, '0')}</span>
          <span className="font-mono text-[9px] uppercase text-suave">{l}</span>
        </span>
      ))}
    </div>
  );
};

export const WeeklyDeals: React.FC = () => {
  const ofertas = useMemo(() => productosEnOferta().slice(0, 8), []);
  // Sin ofertas no se muestra la sección: quedaba el título y la cuenta regresiva sin productos
  if (!ofertas.length) return null;
  return (
    <section data-zona="inicio-ofertas" className="py-16 sm:py-20 bg-fondo">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Precios especiales de importador"
          title="Ofertas de la"
          highlight="semana"
          description="Descuentos reales en insumos de alta rotación hasta agotar stock."
          action={<Countdown />}
        />
        <div className="grid gap-3 sm:gap-5 grid-cols-2 lg:grid-cols-4">
          {ofertas.map((p) => <ProductoCard key={p.id} p={p} />)}
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Ventajas mayoristas (solo en /mayoristas)                            */
/* ------------------------------------------------------------------ */
const ICONOS_MAYORISTAS = [BadgePercent, PackageCheck, Truck, Headphones];
/** Ventajas del programa mayorista (panel → Sitio → Inicio). Se usan en /mayoristas, en pausa. */
export const puntosMayoristas = () => conIconos(contenido().inicio.mayoristas, ICONOS_MAYORISTAS);

/* ------------------------------------------------------------------ */
/* Marcas (también en Nosotros)                                         */
/* ------------------------------------------------------------------ */
/** Logos que ya trae el sitio, a color. Los .svg están calcados de los envases y etiquetas de los productos. */
const LOGOS_INCLUIDOS: Record<string, { src: string; clase: string } | { Logo: React.FC<BrandLogoProps>; clase: string }> = {
  cbf: { src: '/img/marcas/cbf.svg', clase: 'h-16 sm:h-18' },
  'k&n': { Logo: LogoKN, clase: 'h-11 sm:h-12 text-[#171717]' },
  'maxima racing oils': { Logo: LogoMaxima, clase: 'h-9 sm:h-10 text-[#171717]' },
  npc: { Logo: LogoNPC, clase: 'h-16 sm:h-18 text-[#dc2626]' },
  protaper: { src: '/img/marcas/protaper.svg', clase: 'h-13 sm:h-14' },
  'sovkó': { src: '/img/marcas/sovko.svg', clase: 'h-11 sm:h-12' },
  telstar: { src: '/img/marcas/telstar.svg', clase: 'h-9 sm:h-10' },
  xtrong: { src: '/img/marcas/xtrong.svg', clase: 'h-12 sm:h-13' },
  'quick starter': { src: '/img/marcas/quick-starter.svg', clase: 'h-13 sm:h-14' },
  ipone: { src: '/img/marcas/ipone.svg', clase: 'h-11 sm:h-12' },
  castrol: { src: '/img/marcas/castrol.webp', clase: 'h-16 sm:h-18' },
};
type MarcaVista = { nombre: string; logo?: string };

// Carrusel continuo: la lista se repite para que el recorrido no tenga cortes
// (la mitad del carril es una vuelta completa). Se detiene al pasar el mouse.
// Fondo blanco en los dos modos: los logos van con sus colores. Los colores van fijos (#fff) porque el tema
// invierte `white` en el modo claro.
const MarcaTile: React.FC<{ marca: MarcaVista }> = ({ marca: { nombre, logo } }) => {
  const incluido = LOGOS_INCLUIDOS[nombre.trim().toLowerCase()];
  return (
  <div
    title={nombre}
    className="group relative flex h-22 sm:h-24 w-52 sm:w-60 shrink-0 items-center justify-center rounded-xl border border-[#0000001a] bg-[#fff] px-5 shadow-[0_8px_24px_rgb(0_0_0/calc(0.4*var(--sombra)))] transition-all duration-300 hover:-translate-y-0.5 hover:border-marca/60 hover:shadow-[0_0_24px_color-mix(in_srgb,var(--color-marca)_28%,transparent)]"
  >
    <span className="sr-only">{nombre}</span>
    {logo ? (
      <img src={urlImagen(logo)} alt="" loading="lazy" className="h-14 sm:h-16 w-auto max-w-full object-contain" />
    ) : incluido && 'src' in incluido ? (
      <img src={incluido.src} alt="" loading="lazy" className={`${incluido.clase} w-auto max-w-full object-contain`} />
    ) : incluido ? (
      <incluido.Logo className={`${incluido.clase} w-auto max-w-full`} />
    ) : (
      <span aria-hidden="true" className="font-racing text-2xl font-bold uppercase tracking-wide text-[#171717] text-center leading-tight">{nombre}</span>
    )}
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-marca/0 to-transparent transition-all duration-300 group-hover:via-marca/80"
    />
  </div>
  );
};

const MarcasRow: React.FC = () => {
  const MARCAS: MarcaVista[] = contenido().marcas;
  // El carrusel no para solo: botón para detenerlo (WCAG 2.2.2). También se detiene con el mouse o el foco
  const [pausado, setPausado] = useState(false);
  if (!MARCAS.length) return null;
  const vuelta = [...MARCAS, ...MARCAS];
  return (
    <div>
      <div className="mb-6 flex items-center justify-center md:justify-start gap-3">
        <span className="h-px w-8 bg-marca" />
        <p className="font-racing text-xl font-bold uppercase leading-tight text-texto">
          Marcas que <span className="text-marca">trabajamos</span>
        </p>
        {/* Con "reducir movimiento" el carrusel no se mueve y el botón sobra */}
        <button
          type="button"
          onClick={() => setPausado(!pausado)}
          aria-pressed={pausado}
          aria-label="Pausar carrusel de marcas"
          title={pausado ? 'Reanudar carrusel' : 'Pausar carrusel'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 text-suave transition-colors hover:border-white/40 hover:text-texto motion-reduce:hidden"
        >
          {pausado ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
        </button>
      </div>
      <div
        className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
        role="region"
        aria-label="Marcas que trabajamos"
      >
        <div className="animate-marcas flex w-max gap-4 pr-4 py-2" data-pausado={pausado ? '' : undefined}>
          {[...vuelta, ...vuelta].map((m, i) => (
            <div key={i} aria-hidden={i >= MARCAS.length ? true : undefined}>
              <MarcaTile marca={m} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const BrandsStrip: React.FC = () => (
  <section className="bg-fondo border-b border-white/10 py-10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"><MarcasRow /></div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 6 · Testimonios                                                      */
/* ------------------------------------------------------------------ */
export const Testimonios: React.FC = () => TESTIMONIOS.length === 0 ? null : (
  <section id="testimonios" data-zona="inicio-testimonios" className="py-16 sm:py-20 bg-fondo border-t border-white/5">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader eyebrow="Clientes" title="Lo que dicen" highlight="nuestros clientes" align="center" description="Talleres, repartidores y motoristas que ya compran en Motos 360." />
      <div className="grid gap-5 md:grid-cols-3">
        {TESTIMONIOS.map((t, n) => (
          <figure key={`${n}-${t.nombre}`} className="flex flex-col rounded-xl border border-white/10 bg-superficie p-6">
            {/* Los de ejemplo no traen nota: se muestran con 5 */}
            <div className="flex gap-0.5 text-marca" role="img" aria-label={`${t.estrellas ?? 5} de 5 estrellas`}>
              {Array.from({ length: 5 }).map((_, i) => <Star key={i} size={15} fill={i < (t.estrellas ?? 5) ? 'currentColor' : 'none'} />)}
            </div>
            <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-neutral-200">“{t.texto}”</blockquote>
            <figcaption className="mt-5 border-t border-white/10 pt-4">
              <p className="font-racing text-lg font-bold uppercase text-texto">{t.nombre}</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-suave">{[t.detalle, t.producto].filter(Boolean).join(' · ')}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-suave">
        ¿Ya compraste en Motos 360?{' '}
        <Link to="/testimonio" className="font-semibold text-texto underline decoration-marca underline-offset-4 hover:text-marca">Cuéntanos cómo te fue</Link>
      </p>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 7 · Por qué Motos 360: cómo comprar + calidad + marcas               */
/* ------------------------------------------------------------------ */
const ICONOS_PASOS = [Search, MessageCircle, Store];
const ICONOS_CALIDAD = [ClipboardCheck, ShieldCheck, Wrench];

export const WhyMotos360: React.FC = () => (
  <section data-zona="inicio-por-que" className="py-16 sm:py-20 bg-alterno">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <SectionHeader eyebrow="Por qué Motos 360" title="Comprar un repuesto" highlight="sin apostar" align="center" description="Importamos directo, revisamos cada partida y te acompañamos en cada paso de la compra." />
      <div className="grid gap-5 md:grid-cols-3">
        {conIconos(contenido().inicio.pasos, ICONOS_PASOS).map(({ icon: I, title, text }, i) => (
          <div key={title} className="relative rounded-xl border border-white/10 bg-superficie p-6">
            {/* Número de fondo, solo decorativo (WCAG 1.4.3 exime la decoración): va en ::before para que no cuente como texto */}
            <span aria-hidden="true" data-n={`0${i + 1}`} className="absolute right-5 top-4 font-racing text-6xl font-black text-texto/5 before:content-[attr(data-n)]" />
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-marca text-texto shadow-[0_0_18px_color-mix(in_srgb,var(--color-marca)_50%,transparent)]"><I size={20} /></span>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-marca">Paso 0{i + 1}</p>
            <h3 className="mt-1 font-racing text-2xl font-bold uppercase text-texto">{title}</h3>
            <p className="mt-2 text-sm text-suave leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-4 rounded-xl border border-white/10 bg-superficie p-6 md:grid-cols-3">
        {conIconos(contenido().inicio.calidad, ICONOS_CALIDAD).map(({ icon: I, title, text }) => (
          <div key={title} className="flex items-start gap-3">
            <I size={22} className="mt-0.5 shrink-0 text-marca" />
            <div>
              <h3 className="font-racing text-lg font-bold uppercase text-texto">{title}</h3>
              <p className="text-xs text-suave leading-relaxed">{text}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-12 border-t border-white/10 pt-10"><MarcasRow /></div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* 8 · Visítanos + ¿tienes el repuesto en mano?                         */
/* ------------------------------------------------------------------ */
export const VisitUs: React.FC = () => (
  <section data-zona="inicio-local" className="py-16 sm:py-20 bg-fondo border-t border-white/10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <SectionHeader eyebrow="Barrio Lira · Santiago Centro" title="Local físico y" highlight="retiro inmediato" description="Exhibición de motos, mesón de atención técnica y bodega central en el tradicional barrio de repuestos de Santiago." />
        <div className="space-y-3">
          {[
            { icon: MapPin, label: 'Dirección', value: `${CONTACTO.direccion}, ${CONTACTO.region}` },
            { icon: Clock, label: 'Horario', value: `${CONTACTO.horarioSemana} · ${CONTACTO.horarioSabado}` },
            { icon: Phone, label: 'Contacto', value: `WhatsApp ${CONTACTO.whatsappTexto}${CONTACTO.telefonoTexto ? ` · Fono ${CONTACTO.telefonoTexto}` : ''}` },
          ].map(({ icon: I, label, value }) => (
            <div key={label} className="flex items-start gap-3 rounded-lg border border-white/10 bg-superficie p-4">
              <I size={18} className="mt-0.5 shrink-0 text-marca" />
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-suave">{label}</p>
                <p className="text-sm text-texto">{value}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 overflow-hidden rounded-xl border border-white/10 h-56 bg-superficie">
          <MapaDiferido titulo={`Mapa ${SITE.nombre || 'Motos 360'}`} claseMapa="grayscale dark:invert-[0.9] dark:contrast-[0.9]" />
        </div>
      </div>
      <div className="flex flex-col justify-center rounded-2xl border border-marca/40 bg-gradient-to-br from-marca-fondo to-fondo p-6 sm:p-10 neon-border">
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-marca/40 bg-marca/10 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-marca-claro">
          <Wrench size={12} /> Servicio técnico personalizado
        </span>
        <h3 className="mt-4 font-racing text-4xl sm:text-5xl font-extrabold uppercase leading-[0.95] text-texto">¿Tienes el repuesto <span className="text-marca">en mano?</span></h3>
        <p className="mt-4 text-sm text-neutral-300 leading-relaxed">
          Envíanos una foto del código del repuesto viejo o de la patente de tu moto. Nuestro equipo busca la pieza idéntica en inventario en menos de 5 minutos.
        </p>
        <Button variant="whatsapp" size="lg" className="mt-6" href={whatsappLink(`${saludo()}, les envío la foto de mi repuesto para cotizar`)} leftIcon={<WhatsAppIcon size={18} />}>
          Consultar por WhatsApp ahora
        </Button>
        {/* Solo si el panel → Sitio tiene un teléfono para llamar */}
        {CONTACTO.telefono && (
          <a href={telLink()} className="mt-3 inline-flex items-center justify-center gap-2 rounded-md border border-white/20 bg-hundido/40 px-7 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-texto hover:border-marca">
            <Phone size={16} className="text-marca" /> Llamar al local
          </a>
        )}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ */
/* Botón flotante de WhatsApp                                           */
/* ------------------------------------------------------------------ */
export const FloatingContact: React.FC = () => (
  <a
    href={whatsappLink()}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Escríbenos por WhatsApp"
    data-zona="whatsapp-flotante"
    className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-black shadow-[0_8px_30px_rgba(37,211,102,0.45)] hover:scale-105 transition-transform"
  >
    <WhatsAppIcon size={28} />
  </a>
);

