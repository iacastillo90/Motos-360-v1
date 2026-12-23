import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { EyeOff, FileSpreadsheet, Images, Plus, Search, TriangleAlert } from 'lucide-react';
import { stockBajo } from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { urlImagen } from '@/lib/api';
import { usePuede } from './permisos';
import { gruposDe, normalizar, type ItemAdmin } from './items';

/** true si el producto tiene stock mínimo y el stock llegó a él. */
const esStockBajo = (i: ItemAdmin) => i.tipo === 'producto' && 'stockMinimo' in i.ficha && stockBajo(i.ficha.stock, i.ficha.stockMinimo);

/**
 * Lista de todo lo publicado, con buscador, filtro por familia y aviso de stock bajo. Sin `editable`
 * (rol sin catalogo.editar) solo se consulta: cada producto abre su historial de inventario, sin
 * enlaces al editor ni botones para crear.
 */
export function ListaProductos({ items, editable = true }: { items: ItemAdmin[]; editable?: boolean }) {
  const puede = usePuede();
  const [q, setQ] = useState('');
  const [grupo, setGrupo] = useState('Todos');
  const [soloEditados, setSoloEditados] = useState(false);
  // ?stock=bajo: enlace de la tarjeta "Stock bajo" del resumen
  const { search } = useLocation();
  const [soloStockBajo, setSoloStockBajo] = useState(() => new URLSearchParams(search).get('stock') === 'bajo');

  const lista = useMemo(() => {
    const t = normalizar(q.trim());
    return items.filter((i) => {
      if (grupo !== 'Todos' && i.grupo !== grupo) return false;
      if (soloEditados && !i.editado) return false;
      if (soloStockBajo && !esStockBajo(i)) return false;
      if (!t) return true;
      return normalizar(`${i.nombre} ${i.original.nombre} ${i.marca} ${i.subgrupo} ${i.id}`).includes(t);
    });
  }, [q, grupo, soloEditados, soloStockBajo, items]);

  const grupos = useMemo(() => gruposDe(items), [items]);
  const nEditados = items.filter((i) => i.editado).length;
  const nStockBajo = items.filter(esStockBajo).length;

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Catálogo publicado</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        {editable ? 'Editar' : 'Consultar'} <span className="text-marca-claro">productos</span>
      </h1>
      <p className="mt-2 text-sm text-suave">
        {editable ? 'Toca un producto para cambiar su nombre, precio, stock, ficha o foto, ver su inventario o borrarlo.' : 'Precios y stock publicados. Tu usuario puede consultarlos, pero no editarlos. Toca un producto para ver su historial de inventario.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {editable && (
          <>
            <Link to="/admin/nuevo/producto" className="inline-flex items-center gap-1.5 rounded-xl bg-marca px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-claro">
              <Plus className="h-4 w-4" aria-hidden /> Nuevo producto
            </Link>
            <Link to="/admin/nuevo/moto" className="inline-flex items-center gap-1.5 rounded-xl border border-linea px-4 py-2.5 text-sm font-semibold hover:border-marca">
              <Plus className="h-4 w-4" aria-hidden /> Nueva moto
            </Link>
          </>
        )}
        <Link to="/admin/planilla" className="inline-flex items-center gap-1.5 rounded-xl border border-linea px-4 py-2.5 text-sm font-semibold hover:border-marca">
          <FileSpreadsheet className="h-4 w-4" aria-hidden /> {editable ? 'Descargar o subir Excel' : 'Descargar Excel'}
        </Link>
        {puede('fotos.limpiar') && (
          <Link to="/admin/fotos" className="inline-flex items-center gap-1.5 rounded-xl border border-linea px-4 py-2.5 text-sm font-semibold hover:border-marca">
            <Images className="h-4 w-4" aria-hidden /> Fotos sin uso
          </Link>
        )}
      </div>

      {nStockBajo > 0 && (
        <div role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-amber-300">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">
            {nStockBajo === 1 ? 'Hay 1 producto' : `Hay ${nStockBajo} productos`} con stock bajo (en su mínimo o menos).
          </span>
          <button type="button" onClick={() => setSoloStockBajo((v) => !v)} aria-pressed={soloStockBajo} className="rounded-lg border border-amber-500/60 px-3 py-1.5 text-xs font-semibold hover:bg-amber-500/20">
            {soloStockBajo ? 'Ver todos' : 'Ver solo esos'}
          </button>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar producto</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar: batería, aceite, casco…"
            className="w-full rounded-xl border borde-campo bg-superficie py-3 pl-10 pr-3 text-base text-texto placeholder:text-suave focus:border-marca"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-suave">
          <input type="checkbox" checked={soloEditados} onChange={(e) => setSoloEditados(e.target.checked)} className="h-4 w-4 accent-[var(--color-marca)]" />
          Solo editados ({nEditados})
        </label>
      </div>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por familia">
        {grupos.map((g) => (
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

      <p className="mt-4 font-mono text-[11px] uppercase tracking-widest text-suave" role="status">{lista.length} resultados</p>
      <ul className="mt-2 divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
        {lista.map((i) => {
          const precio = i.precio;
          const oferta = i.tipo === 'producto' ? i.precioOferta : undefined;
          const stock = i.tipo === 'producto' && 'stock' in i.ficha ? i.ficha.stock : undefined;
          const bajo = esStockBajo(i);
          const destino = editable ? `/admin/editar/${i.tipo}/${i.id}` : i.tipo === 'producto' ? `/admin/inventario/${i.id}` : undefined;
          return (
            <li key={`${i.tipo}-${i.id}`}>
              <Fila to={destino}>
                <img src={urlImagen(i.imagenSm)} alt="" loading="lazy" className={`h-14 w-14 shrink-0 rounded-lg bg-white object-contain sm:h-16 sm:w-16 ${i.oculto ? 'opacity-40' : ''}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-texto sm:text-base">{i.nombre}</p>
                  <p className="truncate font-mono text-[11px] uppercase tracking-wider text-suave">
                    {i.grupo} · {i.subgrupo}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {i.editado && !i.oculto && <Etiqueta>Editado</Etiqueta>}
                    {stock === 0 && <Etiqueta>Sin stock</Etiqueta>}
                    {bajo && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
                        <TriangleAlert className="h-3 w-3" aria-hidden /> Stock bajo
                      </span>
                    )}
                    {i.oculto && (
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
                  {stock !== undefined && stock > 0 && <p className={`font-mono text-[11px] ${bajo ? 'text-amber-300' : 'text-suave'}`}>Stock {stock}</p>}
                </div>
              </Fila>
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

/** Fila de la lista: enlace al editor (o al inventario, si el usuario no puede editar), o solo texto. */
function Fila({ to, children }: { to?: string; children: React.ReactNode }) {
  const clase = 'flex items-center gap-3 p-3 sm:gap-4 sm:p-4';
  return to ? (
    <Link to={to} className={`${clase} transition hover:bg-tarjeta`}>{children}</Link>
  ) : (
    <div className={clase}>{children}</div>
  );
}
