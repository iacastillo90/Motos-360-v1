import React from 'react';
import { Link } from 'react-router-dom';
import type { Producto } from '../../../data/types';
import { descuentoPct, marcaVisible, precioFinal } from '../../../data/catalogo';
import { getSubcategoria } from '../../../data/categorias';
import { Button } from '../atoms/Button';
import { Badge } from '../atoms/Badge';
import { Price } from '../atoms/Price';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { saludo, whatsappLink } from '../../../config/site';
import { ProductImage } from '../atoms/ProductImage';
import { agregarAlCarro, avisoAgregado, sePuedeComprar } from '../../../data/carro';
import { useProducts } from '../../../core/application/useProducts';
import { Icon } from '../atoms/Icon';

/**
 * Card única de producto (todo lo que no es moto).
 * Imagen y nombre llevan a la ficha /producto/:id; el botón abre la cotización por WhatsApp.
 * `prioridad` y `lazy` pasan a la foto: la primera fila del catálogo no carga perezosa (es el LCP).
 */
export const ProductoCard: React.FC<{ p: Producto; prioridad?: boolean; lazy?: boolean }> = ({ p, prioridad, lazy }) => {
  const pct = descuentoPct(p);
  const sub = getSubcategoria(p.categoria, p.subcategoria)?.nombre ?? p.subcategoria;
  const agotado = p.stock <= 0;
  const comprable = sePuedeComprar(p);
  const { showToast } = useProducts();

  return (
    <article data-producto={p.id} className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-superficie neon-border-hover transition-all">
      <Link to={`/producto/${p.id}`} className="block" tabIndex={-1} aria-hidden="true">
        <ProductImage src={p.imagenSm || p.imagen} srcSm={p.imagenSm} srcLg={p.imagenLg} alt="" prioridad={prioridad} lazy={lazy} zoom>
          {pct > 0 && <Badge className="absolute left-3 top-3">-{pct}%</Badge>}
        </ProductImage>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-suave truncate">{[marcaVisible(p), sub].filter(Boolean).join(' · ')}</p>
        <h3 className="mt-1 font-racing text-lg font-bold uppercase leading-tight text-texto line-clamp-2">
          <Link to={`/producto/${p.id}`} className="hover:text-marca-claro focus-visible:outline-none focus-visible:underline">
            {p.nombre}
          </Link>
        </h3>
        <div className="mt-auto pt-3 flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
          <Price value={precioFinal(p)} antes={p.precioOferta ? p.precio : undefined} />
          <span className={`font-mono text-[10px] ${p.stockPorConfirmar ? 'text-suave' : agotado ? 'text-red-400' : p.stock > 3 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {p.stockPorConfirmar ? 'Consultar disponibilidad' : agotado ? 'Agotado' : `Stock: ${p.stock}`}
          </span>
        </div>
        {comprable && (
          <Button
            size="sm"
            fullWidth
            className="mt-3"
            onClick={() => {
              showToast(...avisoAgregado(p.nombre, 1, agregarAlCarro(p.id)));
            }}
            aria-label={`Agregar al carro: ${p.nombre}`}
            leftIcon={<Icon name="shoppingCart" size={15} />}
          >
            Agregar
          </Button>
        )}
        <Button
          size="sm"
          fullWidth
          variant={comprable ? 'secondary' : 'primary'}
          className={comprable ? 'mt-2' : 'mt-3'}
          href={whatsappLink(`${saludo()}, quiero cotizar "${p.nombre}"`)}
          aria-label={`Cotizar por WhatsApp: ${p.nombre}`}
          leftIcon={<WhatsAppIcon size={15} />}
        >
          Cotizar
        </Button>
      </div>
    </article>
  );
};
