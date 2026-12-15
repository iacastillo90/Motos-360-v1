import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import type { Producto } from '../../../data/types';
import { descuentoPct, precioFinal } from '../../../data/catalogo';
import { getSubcategoria } from '../../../data/categorias';
import { formatCLP } from '../../../config/site';
import { useProducts } from '../../../core/application/useProducts';

/**
 * Card única de producto (todo lo que no es moto).
 * Imagen y nombre llevan a la ficha /producto/:id; el botón agrega al carrito.
 */
export const ProductoCard: React.FC<{ p: Producto }> = ({ p }) => {
  const { addToCart } = useProducts();
  const pct = descuentoPct(p);
  const sub = getSubcategoria(p.categoria, p.subcategoria)?.nombre ?? p.subcategoria;
  const agotado = p.stock <= 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#140B06] neon-border-hover transition-all">
      <Link to={`/producto/${p.id}`} className="relative block aspect-square bg-white/[0.03]" tabIndex={-1} aria-hidden="true">
        <img src={p.imagenSm || p.imagen} alt="" loading="lazy" className="h-full w-full object-contain p-5 transition-transform duration-500 group-hover:scale-105" />
        {pct > 0 && <span className="absolute left-3 top-3 rounded-sm bg-[#f05212] px-2 py-0.5 font-mono text-[10px] font-bold text-white">-{pct}%</span>}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3] truncate">{p.marca} · {sub}</p>
        <h3 className="mt-1 font-racing text-lg font-bold uppercase leading-tight text-white line-clamp-2">
          <Link to={`/producto/${p.id}`} className="hover:text-[#ff6900] focus-visible:outline-none focus-visible:underline">
            {p.nombre}
          </Link>
        </h3>
        <div className="mt-auto pt-3 flex items-end justify-between gap-2">
          <div>
            {p.precioOferta && <p className="text-[11px] text-neutral-500 line-through tabular-nums">{formatCLP(p.precio)}</p>}
            <p className="font-racing text-2xl font-extrabold text-[#f05212] tabular-nums leading-none">{formatCLP(precioFinal(p))}</p>
          </div>
          <span className={`font-mono text-[10px] ${agotado ? 'text-red-400' : p.stock > 3 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {agotado ? 'Agotado' : `Stock: ${p.stock}`}
          </span>
        </div>
        <button
          type="button"
          disabled={agotado}
          aria-label={agotado ? `${p.nombre}: agotado` : `Agregar al carrito: ${p.nombre}`}
          onClick={() => addToCart(p.id)}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#f05212] py-2.5 font-racing text-sm font-bold uppercase tracking-wider text-white hover:bg-[#ff6900] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ShoppingCart size={15} /> Agregar
        </button>
      </div>
    </article>
  );
};
