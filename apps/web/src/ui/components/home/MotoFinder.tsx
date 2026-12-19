import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { MARCAS_MODELOS } from '../../../data/marcas-modelos';
import { FAMILIAS } from '../../../data/categorias';
import { motoParam } from '../../../data/catalogo';

// Opciones de pieza desde las familias que entrega la API (src/data/categorias.ts).
// Es una función porque las categorías llegan al abrir el sitio, después de cargar este archivo.
const piezas = () => [
  ...FAMILIAS.map((f) => ({ label: `Todos: ${f.nombre.toLowerCase()}`, href: f.href })),
  ...FAMILIAS.flatMap((f) =>
    f.subcategorias.map((s) => ({ label: `${f.nombre} · ${s.nombre}`, href: `${f.href}/${s.slug}` }))
  ),
];

const selectCls =
  'w-full appearance-none rounded-md border border-white/15 bg-black/60 py-2.5 lg:py-2 pl-3 pr-9 text-sm font-semibold text-texto focus:border-marca focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';

/** Buscador por moto (demo 1 + datos de compatibilidad del demo 2). */
export const MotoFinder: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const navigate = useNavigate();
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [anio, setAnio] = useState('');
  const PIEZAS = useMemo(piezas, []);
  const [pieza, setPieza] = useState(PIEZAS[0]?.href ?? '/repuestos');

  const modelos = marca ? Object.keys(MARCAS_MODELOS[marca] || {}) : [];
  const anios = marca && modelo ? MARCAS_MODELOS[marca]?.[modelo] || [] : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // ?moto=Marca|Modelo|Año (lo interpreta el catálogo para filtrar por compatibilidad)
    const moto = marca ? motoParam({ marca, modelo: modelo || undefined, anio: anio ? Number(anio) : undefined }) : '';
    navigate(moto ? `${pieza}?moto=${encodeURIComponent(moto)}` : pieza);
  };

  const field = (label: string, el: React.ReactNode) => (
    <label className="block">
      <span className="block mb-1 text-[10px] font-mono uppercase tracking-widest text-neutral-400">{label}</span>
      <div className="relative">
        {el}
        <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
      </div>
    </label>
  );

  return (
    <form
      id="buscador"
      onSubmit={submit}
      // WebMCP declarativo: los agentes del navegador pueden usar este formulario como herramienta
      toolname="buscar_repuestos_por_moto"
      tooldescription="Busca repuestos compatibles con una moto según su marca, modelo y año, y abre el catálogo con el resultado."
      aria-label="Buscador por moto"
      className="w-full rounded-xl border border-marca/40 bg-superficie/85 backdrop-blur-md p-4 sm:p-5 lg:p-4 shadow-[0_0_40px_color-mix(in_srgb,var(--color-marca)_18%,transparent)]"
    >
      <div className="flex items-center gap-3 mb-4 lg:mb-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-marca/15 border border-marca/40 text-marca">
          <SlidersHorizontal size={18} />
        </span>
        <div>
          <p className="font-racing text-xl font-extrabold uppercase italic leading-none text-texto">Buscador por moto</p>
          <p className="text-[11px] text-neutral-400 mt-1">Encuentra piezas compatibles con tu modelo</p>
        </div>
      </div>
      <div className={`grid gap-3 lg:gap-2 ${compact ? 'sm:grid-cols-2 lg:grid-cols-4' : ''}`}>
        {field(
          '1. Marca',
          <select className={selectCls} value={marca} onChange={(e) => { setMarca(e.target.value); setModelo(''); setAnio(''); }} name="marca" toolparamdescription="Marca de la moto" aria-label="Marca de tu moto">
            <option value="">Selecciona marca</option>
            {Object.keys(MARCAS_MODELOS).map((m) => <option key={m} value={m}>{m}</option>)}
          </select>,
        )}
        {field(
          '2. Modelo',
          <select className={selectCls} value={modelo} disabled={!marca} onChange={(e) => { setModelo(e.target.value); setAnio(''); }} name="modelo" toolparamdescription="Modelo de la moto" aria-label="Modelo de tu moto">
            <option value="">{marca ? 'Selecciona modelo' : 'Primero elige la marca'}</option>
            {modelos.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>,
        )}
        {field(
          '3. Año',
          <select className={selectCls} value={anio} disabled={!modelo} onChange={(e) => setAnio(e.target.value)} name="anio" toolparamdescription="Año de la moto" aria-label="Año de tu moto">
            <option value="">Cualquier año</option>
            {anios.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>,
        )}
        {field(
          '4. ¿Qué pieza buscas?',
          <select className={selectCls} value={pieza} onChange={(e) => setPieza(e.target.value)} aria-label="Categoría de pieza">
            {PIEZAS.map((p) => <option key={p.href} value={p.href}>{p.label}</option>)}
          </select>,
        )}
      </div>
      <button
        type="submit"
        className="mt-4 lg:mt-3 w-full inline-flex items-center justify-center gap-2 rounded-md bg-marca hover:bg-marca-claro py-3 lg:py-2.5 font-racing text-base font-bold uppercase tracking-wider text-texto shadow-[0_0_20px_color-mix(in_srgb,var(--color-marca)_45%,transparent)] transition-colors"
      >
        <Search size={17} />
        Buscar repuestos compatibles
      </button>
    </form>
  );
};
