import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeOff, Search } from 'lucide-react';
import { formatCLP } from '@/config/site';
import type { CambiosCatalogo, CambiosItem } from '@/data/cambios-servidor';
import { GRUPOS, ITEMS, normalizar, type ItemEditable } from './items';

export const cambiosDe = (c: CambiosCatalogo, i: ItemEditable): CambiosItem | undefined =>
  (i.tipo === 'moto' ? c.motos : c.productos)[i.id];

/** Lista de todo lo publicado, con buscador y filtro por familia. */
export function ListaProductos({ cambios }: { cambios: CambiosCatalogo }) {
  const [q, setQ] = useState('');
  const [grupo, setGrupo] = useState('Todos');
  const [soloEditados, setSoloEditados] = useState(false);

  const lista = useMemo(() => {
    const t = normalizar(q.trim());
    return ITEMS.filter((i) => {
      if (grupo !== 'Todos' && i.grupo !== grupo) return false;
      if (soloEditados && !cambiosDe(cambios, i)) return false;
      if (!t) return true;
      return normalizar(`${cambiosDe(cambios, i)?.nombre ?? ''} ${i.nombre} ${i.marca} ${i.subgrupo} ${i.id} ${i.sku ?? ''}`).includes(t);
    });
  }, [q, grupo, soloEditados, cambios]);

  const nEditados = Object.keys(cambios.productos).length + Object.keys(cambios.motos).length;

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Catálogo publicado</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        Editar <span className="text-marca-claro">productos</span>
      </h1>
      <p className="mt-2 text-sm text-suave">Toca un producto para cambiar su título, precio, descripción o foto.</p>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar producto</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar: batería, aceite, casco…"
            className="w-full rounded-xl border border-linea bg-superficie py-3 pl-10 pr-3 text-base text-texto outline-none placeholder:text-suave/70 focus:border-marca"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-suave">
          <input type="checkbox" checked={soloEditados} onChange={(e) => setSoloEditados(e.target.checked)} className="h-4 w-4 accent-[var(--color-marca)]" />
          Solo editados ({nEditados})
        </label>
      </div>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por familia">
        {GRUPOS.map((g) => (
          <button
            key={g}
            onClick={() => setGrupo(g)}
            aria-pressed={grupo === g}
            className={`shrink-0 rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
              grupo === g ? 'border-marca bg-marca text-white' : 'border-linea text-suave hover:text-texto'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      <p className="mt-4 font-mono text-[11px] uppercase tracking-widest text-suave">{lista.length} resultados</p>
      <ul className="mt-2 divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
        {lista.map((i) => {
          const c = cambiosDe(cambios, i);
          const precio = c?.precio ?? i.precio;
          const oferta = i.tipo === 'producto' ? (c && 'precioOferta' in c ? c.precioOferta ?? undefined : i.precioOferta) : undefined;
          const foto = c?.foto?.chica ?? i.imagenSm;
          const titulo = c?.nombre || i.nombre;
          const oculto = c?.oculto ?? !!i.oculto;
          return (
            <li key={`${i.tipo}-${i.id}`}>
              <Link to={`/admin/editar/${i.tipo}/${i.id}`} className="flex items-center gap-3 p-3 transition hover:bg-tarjeta sm:gap-4 sm:p-4">
                <img src={foto} alt="" loading="lazy" className={`h-14 w-14 shrink-0 rounded-lg bg-white object-contain sm:h-16 sm:w-16 ${oculto ? 'opacity-40' : ''}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-texto sm:text-base">{titulo}</p>
                  <p className="truncate font-mono text-[11px] uppercase tracking-wider text-suave">
                    {i.grupo} · {i.subgrupo}{i.sku && ` · SKU ${i.sku}`}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {c && !oculto && <Etiqueta>Editado</Etiqueta>}
                    {oculto && (
                      <Etiqueta>
                        <EyeOff className="h-3 w-3" aria-hidden /> Oculto
                      </Etiqueta>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  {oferta ? (
                    <>
                      <p className="font-mono text-sm font-bold text-marca-claro">{formatCLP(oferta)}</p>
                      <p className="font-mono text-[11px] text-suave line-through">{formatCLP(precio)}</p>
                    </>
                  ) : (
                    <p className="font-mono text-sm font-bold">{precio > 0 ? formatCLP(precio) : 'A consultar'}</p>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
        {lista.length === 0 && <li className="p-6 text-center text-sm text-suave">No hay productos con esa búsqueda.</li>}
      </ul>
    </>
  );
}

function Etiqueta({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-marca/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-marca-claro">
      {children}
    </span>
  );
}
