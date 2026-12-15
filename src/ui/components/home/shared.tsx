import React from 'react';
import type { Product } from '../../../core/domain/models/Product';
import type { Producto, Moto } from '../../../data/types';

/** Encabezado de sección con el lenguaje visual del demo 3. */
export const SectionHeader: React.FC<{
  eyebrow: string;
  title: string;
  highlight?: string;
  description?: string;
  align?: 'left' | 'center';
  action?: React.ReactNode;
}> = ({ eyebrow, title, highlight, description, align = 'left', action }) => (
  <div className={`mb-8 sm:mb-10 flex flex-col gap-4 ${align === 'center' ? 'items-center text-center' : 'sm:flex-row sm:items-end sm:justify-between'}`}>
    <div className={align === 'center' ? 'max-w-2xl' : 'max-w-3xl'}>
      <div className={`flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-3 ${align === 'center' ? 'justify-center' : ''}`}>
        <span className="w-2 h-2 bg-[#f05212]" />
        <span>{eyebrow}</span>
      </div>
      <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing leading-[0.95]">
        {title} {highlight && <span className="text-[#f05212]">{highlight}</span>}
      </h2>
      {description && <p className="mt-3 text-sm sm:text-base text-[#8a8aa3] leading-relaxed">{description}</p>}
    </div>
    {action}
  </div>
);

const CATEGORY_MAP: Record<string, Product['category']> = {
  repuestos: 'chain',
  lubricantes: 'filter',
  accesorios: 'chain',
  motos: 'battery',
};

/** Convierte un producto del catálogo (demo 2) al modelo del carrito (demo 3). */
export function toCartProduct(p: Producto | Moto): Product {
  const isMoto = 'cilindrada' in p;
  const price = !isMoto && (p as Producto).precioOferta ? (p as Producto).precioOferta! : p.precio;
  return {
    id: p.id,
    sku: p.id.toUpperCase(),
    name: p.nombre,
    subtitle: isMoto ? `${(p as Moto).marca} · ${(p as Moto).cilindrada} cc · ${(p as Moto).anio}` : `${p.marca} · ${(p as Producto).compatibilidad}`,
    category: isMoto ? 'battery' : CATEGORY_MAP[(p as Producto).categoria] ?? 'chain',
    price,
    originalPrice: !isMoto && (p as Producto).precioOferta ? p.precio : undefined,
    rating: 4.8,
    reviewsCount: 24,
    inStock: isMoto ? true : (p as Producto).stock > 0,
    leadTime: 'Despacho 24-48 h',
    description: p.nombre,
    longDescription: p.nombre,
    specs: [],
    compatibility: [],
    imageUrl: isMoto ? (p as Moto).imagenPrincipal : (p as Producto).imagen,
    features: [],
    warranty: '6 meses',
  };
}

export const discountPct = (precio: number, oferta?: number) =>
  oferta ? Math.round((1 - oferta / precio) * 100) : 0;
