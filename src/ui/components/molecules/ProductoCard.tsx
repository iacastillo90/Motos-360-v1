import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import type { Producto } from '../../../data/types';
import { descuentoPct, marcaVisible, precioFinal } from '../../../data/catalogo';
import { getSubcategoria } from '../../../data/categorias';
import { useProducts } from '../../../core/application/useProducts';
import { Button } from '../atoms/Button';
import { Badge } from '../atoms/Badge';
import { Price } from '../atoms/Price';
import { ProductImage } from '../atoms/ProductImage';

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
      <Link to={`/producto/${p.id}`} className="block" tabIndex={-1} aria-hidden="true">
        <ProductImage src={p.imagenSm || p.imagen} alt="" zoom>
          {pct > 0 && <Badge className="absolute left-3 top-3">-{pct}%</Badge>}
        </ProductImage>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#8a8aa3] truncate">{[marcaVisible(p), sub].filter(Boolean).join(' · ')}</p>
        <h3 className="mt-1 font-racing text-lg font-bold uppercase leading-tight text-white line-clamp-2">
          <Link to={`/producto/${p.id}`} className="hover:text-[#ff6900] focus-visible:outline-none focus-visible:underline">
            {p.nombre}
          </Link>
        </h3>
        <div className="mt-auto pt-3 flex items-end justify-between gap-2">
          <Price value={precioFinal(p)} antes={p.precioOferta ? p.precio : undefined} />
          <span className={`font-mono text-[10px] ${agotado ? 'text-red-400' : p.stock > 3 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {agotado ? 'Agotado' : `Stock: ${p.stock}`}
          </span>
        </div>
        <Button
          size="sm"
          fullWidth
          className="mt-3"
          disabled={agotado}
          aria-label={agotado ? `${p.nombre}: agotado` : `Agregar al carrito: ${p.nombre}`}
          onClick={() => addToCart(p.id)}
          leftIcon={<ShoppingCart size={15} />}
        >
          Agregar
        </Button>
      </div>
    </article>
  );
};
