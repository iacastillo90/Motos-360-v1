import React from 'react';
import { formatCLP } from '../../../config/site';

/**
 * Precio único del sitio. value 0 o vacío = "Precio a consultar".
 * Si hay `antes`, se muestra tachado encima (oferta).
 */
export const Price: React.FC<{
  value?: number;
  antes?: number;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}> = ({ value, antes, size = 'md', label, className = '' }) => {
  const big = { sm: 'text-xl', md: 'text-2xl', lg: 'text-5xl' }[size];
  if (!value) {
    return (
      <div className={className}>
        {label && <p className="font-mono text-[10px] uppercase tracking-wider text-[#8a8aa3]">{label}</p>}
        <p className={`font-racing font-extrabold uppercase leading-none text-white ${size === 'lg' ? 'text-3xl' : 'text-lg'}`}>Precio a consultar</p>
      </div>
    );
  }
  return (
    <div className={className}>
      {label && <p className="font-mono text-[10px] uppercase tracking-wider text-[#8a8aa3]">{label}</p>}
      {antes && antes > value && <p className="text-[11px] text-neutral-500 line-through tabular-nums">{formatCLP(antes)}</p>}
      <p className={`font-racing ${big} font-extrabold leading-none tabular-nums ${antes ? 'text-[#f05212]' : 'text-white'}`}>{formatCLP(value)}</p>
    </div>
  );
};
