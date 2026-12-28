import React from 'react';

/**
 * Marco único para fotos de producto y de moto: mismo fondo neutro,
 * object-contain y padding. ratio 1/1 para productos, 4/3 para motos.
 */
export const ProductImage: React.FC<{
  src: string;
  alt: string;
  ratio?: '1/1' | '4/3';
  pad?: 'sm' | 'md' | 'lg';
  lazy?: boolean;
  zoom?: boolean;
  className?: string;
  children?: React.ReactNode;
}> = ({ src, alt, ratio = '1/1', pad = 'md', lazy = true, zoom = false, className = '', children }) => (
  <div className={`marco-foto relative overflow-hidden bg-foto ${ratio === '1/1' ? 'aspect-square' : 'aspect-[4/3]'} ${className}`}>
    <img
      src={src}
      alt={alt}
      loading={lazy ? 'lazy' : 'eager'}
      decoding="async"
      className={`h-full w-full object-contain ${{ sm: 'p-1.5', md: 'p-5', lg: 'p-8 sm:p-12' }[pad]} ${zoom ? 'transition-transform duration-500 group-hover:scale-105' : ''}`}
    />
    {children}
  </div>
);
