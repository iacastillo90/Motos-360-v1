import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Gauge, Zap, Weight, Disc3, Calendar, ShieldCheck, Truck, FileCheck2 } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { MotoCard } from '../components/home/HomeSections';
import { SectionHeader } from '../components/home/shared';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { MOTOS_DATA } from '../../data/motos-data';
import { formatCLP, whatsappLink } from '../../config/site';
import { ReservaMoto } from '../components/molecules/ReservaMoto';

const TIPOS = [
  { id: 'todas', label: 'Todas' },
  { id: 'calle', label: 'Calle' },
  { id: 'enduro', label: 'Enduro' },
  { id: 'touring', label: 'Touring' },
  { id: 'custom', label: 'Custom' },
  { id: 'atv', label: 'ATV' },
];

const ORDEN = [
  { id: 'relevancia', label: 'Destacadas' },
  { id: 'precio-asc', label: 'Menor precio' },
  { id: 'precio-desc', label: 'Mayor precio' },
  { id: 'cc-desc', label: 'Mayor cilindrada' },
];

export const MotosPage: React.FC = () => {
  const [tipo, setTipo] = useState('todas');
  const [marca, setMarca] = useState('todas');
  const [orden, setOrden] = useState('relevancia');
  const marcas = useMemo(() => Array.from(new Set(MOTOS_DATA.map((m) => m.marca))).sort(), []);

  const motos = useMemo(() => {
    const list = MOTOS_DATA.filter((m) => (tipo === 'todas' || m.tipo === tipo) && (marca === 'todas' || m.marca === marca));
    if (orden === 'precio-asc') list.sort((a, b) => a.precio - b.precio);
    if (orden === 'precio-desc') list.sort((a, b) => b.precio - a.precio);
    if (orden === 'cc-desc') list.sort((a, b) => b.cilindrada - a.cilindrada);
    return list;
  }, [tipo, marca, orden]);

  return (
    <PageLayout>
      <section className="relative overflow-hidden border-b border-white/10 bg-[#0b0b0d]">
        <img src="/img/bento/bento-motos.webp" alt="" className="absolute right-0 top-0 h-full w-1/2 object-contain opacity-30 hidden md:block" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <SectionHeader eyebrow="Showroom oficial · Lira 683" title="Motos" highlight="0 km" description="Importación directa con papeles al día, garantía y entrega inmediata. Cotiza por WhatsApp o visítanos para una prueba en el local." />
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTipo(t.id)}
                className={`rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${tipo === t.id ? 'border-[#f05212] bg-[#f05212] text-white' : 'border-white/15 text-neutral-300 hover:border-[#f05212]/60'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex gap-3">
            <select value={marca} onChange={(e) => setMarca(e.target.value)} className="rounded-md border border-white/15 bg-[#140B06] px-3 py-2 text-sm text-white" aria-label="Filtrar por marca">
              <option value="todas">Todas las marcas</option>
              {marcas.map((m) => <option key={m}>{m}</option>)}
            </select>
            <select value={orden} onChange={(e) => setOrden(e.target.value)} className="rounded-md border border-white/15 bg-[#140B06] px-3 py-2 text-sm text-white" aria-label="Ordenar">
              {ORDEN.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
        </div>
        <p className="mb-4 font-mono text-[11px] text-[#8a8aa3]">{motos.length} modelos disponibles</p>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {motos.map((m) => <MotoCard key={m.id} moto={m} />)}
        </div>
      </section>
    </PageLayout>
  );
};

export const MotoDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const moto = MOTOS_DATA.find((m) => m.id === id);
  const [reservando, setReservando] = useState(false);

  if (!moto) {
    return (
      <PageLayout>
        <div className="max-w-7xl mx-auto px-4 py-24 text-center">
          <h1 className="font-racing text-4xl font-extrabold uppercase text-white">Moto no encontrada</h1>
          <Link to="/motos" className="mt-6 inline-block text-[#f05212]">Volver al showroom</Link>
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
  const relacionadas = MOTOS_DATA.filter((m) => m.id !== moto.id && m.tipo === moto.tipo).slice(0, 4);

  return (
    <PageLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link to="/motos" className="inline-flex items-center gap-2 font-mono text-xs uppercase text-[#8a8aa3] hover:text-white">
          <ArrowLeft size={14} /> Showroom
        </Link>
        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          <div className="relative rounded-2xl border border-white/10 bg-gradient-to-b from-[#1d1d22] to-[#0f0f0f] p-6 racing-grid-pattern">
            <img src={moto.imagenLg} alt={moto.nombre} className="mx-auto w-full max-h-[460px] object-contain" />
          </div>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#f05212]">{moto.marca} · {moto.tipo}</p>
            <h1 className="mt-2 font-racing text-4xl sm:text-5xl font-extrabold uppercase leading-[0.95] text-white">{moto.nombre}</h1>
            <p className="mt-5 font-mono text-[11px] uppercase text-[#8a8aa3]">Precio de lista</p>
            <p className="font-racing text-5xl font-extrabold text-white tabular-nums">{formatCLP(moto.precio)}</p>
            <p className="mt-1 text-xs text-neutral-400">Consulta financiamiento y descuento por pago contado.</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {specs.map(({ icon: I, label, value }) => (
                <div key={label} className="flex items-start gap-3 rounded-lg border border-white/10 bg-[#140B06] p-3">
                  <I size={17} className="mt-0.5 shrink-0 text-[#f05212]" />
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3]">{label}</p>
                    <p className="text-sm text-white">{value}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <a href={whatsappLink(`Hola Motos 360, quiero cotizar la ${moto.nombre} (${moto.anio})`)} target="_blank" rel="noopener noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-[#25D366] px-6 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-black hover:brightness-110">
                <WhatsAppIcon size={18} /> Cotizar por WhatsApp
              </a>
              <button type="button" aria-expanded={reservando} aria-controls="reserva" onClick={() => setReservando(true)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-[#f05212] px-6 py-3.5 font-racing text-base font-bold uppercase tracking-wider text-white hover:bg-[#ff6900]">
                Reservar
              </button>
            </div>
            {reservando && <ReservaMoto key={moto.id} moto={moto} onClose={() => setReservando(false)} />}
            <div className="mt-6 grid grid-cols-3 gap-3 text-center">
              {[
                { icon: ShieldCheck, t: 'Garantía de fábrica' },
                { icon: FileCheck2, t: 'Papeles al día' },
                { icon: Truck, t: 'Entrega en Lira 683' },
              ].map(({ icon: I, t }) => (
                <div key={t} className="rounded-lg border border-white/10 p-3">
                  <I size={18} className="mx-auto text-[#f05212]" />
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
