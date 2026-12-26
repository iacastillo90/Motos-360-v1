import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Gauge, Zap, Weight, Disc3, Calendar, ShieldCheck, Truck, FileCheck2 } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { MotoCard } from '../components/home/HomeSections';
import { SectionHeader } from '../components/home/shared';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { Button } from '../components/atoms/Button';
import { Price } from '../components/atoms/Price';
import { ProductImage } from '../components/atoms/ProductImage';
import { MOTOS as MOTOS_DATA, tienePrecio } from '../../data/catalogo';
import type { Moto } from '../../data/types';
import { SITE, saludo, whatsappLink } from '../../config/site';
import { ReservaMoto } from '../components/molecules/ReservaMoto';
import { useFocoPendiente } from '../hooks/useFocoPendiente';
import { verProducto } from '../../lib/embudo';

const TIPO_LABEL: Record<Moto['tipo'], string> = {
  calle: 'Calle', deportiva: 'Deportivas', touring: 'Touring', enduro: 'Enduro', custom: 'Custom', atv: 'ATV',
};

// Solo se ofrecen los tipos que existen en el catálogo vigente
const tiposDisponibles = () => [
  { id: 'todas', label: 'Todas' },
  ...(Object.keys(TIPO_LABEL) as Moto['tipo'][])
    .filter((t) => MOTOS_DATA.some((m) => m.tipo === t))
    .map((t) => ({ id: t, label: TIPO_LABEL[t] })),
];

// El orden por precio solo aparece si al menos una moto tiene precio cargado
const ordenesDisponibles = () => [
  { id: 'relevancia', label: 'Destacadas' },
  ...(MOTOS_DATA.some(tienePrecio) ? [{ id: 'precio-asc', label: 'Menor precio' }, { id: 'precio-desc', label: 'Mayor precio' }] : []),
  { id: 'cc-desc', label: 'Mayor cilindrada' },
];

/** Ordena por precio dejando siempre al final las motos "a consultar". */
const porPrecio = (dir: 1 | -1) => (a: Moto, b: Moto) => {
  if (tienePrecio(a) !== tienePrecio(b)) return tienePrecio(a) ? -1 : 1;
  return dir * (a.precio - b.precio);
};

export const MotosPage: React.FC = () => {
  const [tipo, setTipo] = useState('todas');
  const [marca, setMarca] = useState('todas');
  const [orden, setOrden] = useState('relevancia');
  const marcas = Array.from(new Set(MOTOS_DATA.map((m) => m.marca))).sort();
  const TIPOS = tiposDisponibles();
  const ORDEN = ordenesDisponibles();

  const motos = useMemo(() => {
    const list = MOTOS_DATA.filter((m) => (tipo === 'todas' || m.tipo === tipo) && (marca === 'todas' || m.marca === marca));
    if (orden === 'precio-asc') list.sort(porPrecio(1));
    if (orden === 'precio-desc') list.sort(porPrecio(-1));
    if (orden === 'cc-desc') list.sort((a, b) => b.cilindrada - a.cilindrada);
    return list;
  }, [tipo, marca, orden]);

  return (
    <PageLayout title="Motos nuevas" description={`Showroom de ${MOTOS_DATA.length} motos nuevas de calle, deportivas y touring. Revisa la ficha técnica, cotiza por WhatsApp o reserva la tuya.`}>
      <section className="relative overflow-hidden border-b border-white/10 bg-alterno">
        {/* Solo se ve desde md: con loading="lazy" el celular no la descarga */}
        <img
          src="/img/bento/bento-motos-800.webp"
          srcSet="/img/bento/bento-motos-480.webp 480w, /img/bento/bento-motos-800.webp 800w, /img/bento/bento-motos.webp 1200w"
          sizes="50vw"
          loading="lazy"
          alt=""
          className="absolute right-0 top-0 h-full w-1/2 object-contain opacity-20 dark:opacity-30 hidden md:block"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <SectionHeader as="h1" eyebrow="Showroom oficial · Lira 683" title="Motos" highlight="0 km" description="Importación directa con papeles al día, garantía y entrega inmediata. Cotiza por WhatsApp o visítanos para una prueba en el local." />
        </div>
      </section>
      <section data-zona="motos-lista" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de moto">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tipo === t.id}
                onClick={() => setTipo(t.id)}
                className={`rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${tipo === t.id ? 'border-marca bg-marca text-texto' : 'border-white/15 text-neutral-300 hover:border-marca/60'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex gap-3">
            <select value={marca} onChange={(e) => setMarca(e.target.value)} className="rounded-md border borde-campo bg-superficie px-3 py-2 text-sm text-texto" aria-label="Filtrar por marca">
              <option value="todas">Todas las marcas</option>
              {marcas.map((m) => <option key={m}>{m}</option>)}
            </select>
            <select value={orden} onChange={(e) => setOrden(e.target.value)} className="rounded-md border borde-campo bg-superficie px-3 py-2 text-sm text-texto" aria-label="Ordenar">
              {ORDEN.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
        </div>
        <p className="mb-4 font-mono text-[11px] text-suave">{motos.length} {motos.length === 1 ? 'modelo disponible' : 'modelos disponibles'}</p>
        <h2 className="sr-only">Modelos</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {motos.map((m, i) => <MotoCard key={m.id} moto={m} prioridad={i === 0} />)}
        </div>
      </section>
    </PageLayout>
  );
};

// key={id}: al pasar de una ficha a otra se reinician la galería y la reserva
export const MotoDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <MotoDetail key={id} id={id} />;
};

const MotoDetail: React.FC<{ id?: string }> = ({ id }) => {
  const moto = MOTOS_DATA.find((m) => m.id === id);
  const [reservando, setReservando] = useState(false);
  const [fotoIdx, setFotoIdx] = useState(0);
  const enfocar = useFocoPendiente();
  useEffect(() => {
    if (moto) verProducto({ ...moto, categoria: 'motos' }, moto.precio);
  }, [moto?.id]);

  if (!moto) {
    return (
      <PageLayout title="Moto no encontrada" noindex>
        <div className="max-w-7xl mx-auto px-4 py-24 text-center">
          <h1 className="font-racing text-4xl font-extrabold uppercase text-texto">Moto no encontrada</h1>
          <Button to="/motos" className="mt-6">Volver al showroom</Button>
        </div>
      </PageLayout>
    );
  }

  const specs = [
    { icon: Gauge, label: 'Cilindrada', value: `${moto.cilindrada} cc` },
    { icon: Zap, label: 'Potencia', value: moto.potencia },
    { icon: Weight, label: 'Peso', value: moto.peso },
    { icon: Disc3, label: 'Frenos', value: moto.freno },
    { icon: Calendar, label: 'Año modelo', value: String(moto.anio) },
  ];
  const otras = MOTOS_DATA.filter((m) => m.id !== moto.id);
  const relacionadas = [...otras.filter((m) => m.tipo === moto.tipo), ...otras.filter((m) => m.tipo !== moto.tipo)].slice(0, 4);

  return (
    <PageLayout title={`${moto.marca} ${moto.modelo}`} description={moto.descripcion}>
      <div data-zona="ficha-moto" data-producto={moto.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link to="/motos" className="inline-flex items-center gap-2 font-mono text-xs uppercase text-suave hover:text-texto">
          <ArrowLeft size={14} /> Showroom
        </Link>
        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          <div>
            <ProductImage
              src={moto.imagenes[fotoIdx] ?? moto.imagenLg}
              alt={moto.imagenes.length > 1 ? `${moto.nombre}, foto ${fotoIdx + 1} de ${moto.imagenes.length}` : moto.nombre}
              ratio="4/3" pad="lg" lazy={false} className="rounded-2xl border border-white/10" />
            {moto.imagenes.length > 1 && (
              <div className="mt-3 flex gap-2" role="group" aria-label="Fotos de la moto">
                {moto.imagenes.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    aria-pressed={i === fotoIdx}
                    aria-label={`Foto ${i + 1}`}
                    onClick={() => setFotoIdx(i)}
                    className={`w-20 overflow-hidden rounded-md border ${i === fotoIdx ? 'border-marca' : 'border-white/10 hover:border-white/30'}`}
                  >
                    <ProductImage src={src} alt="" ratio="4/3" pad="sm" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-marca">{moto.marca} · {TIPO_LABEL[moto.tipo]}</p>
            <h1 className="mt-2 font-racing text-4xl sm:text-5xl font-extrabold uppercase leading-[0.95] text-texto">{moto.nombre}</h1>
            <p className="mt-4 text-sm leading-relaxed text-neutral-300">{moto.descripcion}</p>
            <Price value={moto.precio} size="lg" label={tienePrecio(moto) ? 'Precio de lista' : undefined} className="mt-5" />
            <p className="mt-1 text-xs text-neutral-400">
              {tienePrecio(moto) ? 'Consulta financiamiento y descuento por pago contado.' : 'Cotiza por WhatsApp: te enviamos precio, colores disponibles y financiamiento.'}
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {specs.map(({ icon: I, label, value }) => (
                <div key={label} className="flex items-start gap-3 rounded-lg border border-white/10 bg-superficie p-3">
                  <I size={17} className="mt-0.5 shrink-0 text-marca" />
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-suave">{label}</p>
                    <p className="text-sm text-texto">{value}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Button variant="whatsapp" size="lg" className="flex-1" href={whatsappLink(`${saludo()}, quiero cotizar la ${moto.nombre} (${moto.anio})`)} leftIcon={<WhatsAppIcon size={18} />}>
                Cotizar por WhatsApp
              </Button>
              <Button id="boton-reservar" variant="secondary" size="lg" className="flex-1" aria-expanded={reservando} aria-controls="reserva" onClick={() => setReservando(true)}>
                Reservar
              </Button>
            </div>
            {reservando && <ReservaMoto key={moto.id} moto={moto} onClose={() => { enfocar('#boton-reservar'); setReservando(false); }} />}
            <div className="mt-6 grid grid-cols-3 gap-3 text-center">
              {[
                { icon: ShieldCheck, t: SITE.garantia },
                { icon: FileCheck2, t: 'Papeles al día' },
                { icon: Truck, t: 'Entrega en Lira 683' },
              ].map(({ icon: I, t }) => (
                <div key={t} className="rounded-lg border border-white/10 p-3">
                  <I size={18} className="mx-auto text-marca" />
                  <p className="mt-1 font-mono text-[10px] uppercase text-neutral-300">{t}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        {relacionadas.length > 0 && (
          <div className="mt-16">
            <SectionHeader eyebrow="Mismo segmento" title="También te puede" highlight="interesar" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {relacionadas.map((m) => <MotoCard key={m.id} moto={m} />)}
            </div>
          </div>
        )}
      </div>
    </PageLayout>
  );
};
