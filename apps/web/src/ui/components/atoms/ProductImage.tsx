import React from 'react';

/** Ancho de cada versión de las fotos de producto y moto (las del seed y las que genera la API al subirlas al panel). */
const ANCHO_SM = 480;
const ANCHO_LG = 1200;

/** `sizes` de una foto dentro de una tarjeta de grilla (catálogo, ofertas, relacionados, motos). */
export const SIZES_TARJETA = '(min-width: 1280px) 240px, (min-width: 640px) calc(50vw - 64px), calc(50vw - 48px)';

/**
 * Marco único para fotos de producto y de moto: mismo fondo neutro,
 * object-contain y padding. ratio 1/1 para productos, 4/3 para motos.
 *
 * Con `srcSm` (480 px) y `srcLg` (1200 px) arma un `srcset` y el navegador elige según `sizes`.
 * `prioridad`: para la imagen que suele ser el LCP (primera fila del catálogo, foto de la ficha):
 * se pide de inmediato y con `fetchpriority="high"`. El resto carga perezosa salvo `lazy={false}`.
 */
export const ProductImage: React.FC<{
  src: string;
  alt: string;
  srcSm?: string;
  srcLg?: string;
  sizes?: string;
  ratio?: '1/1' | '4/3';
  pad?: 'sm' | 'md' | 'lg';
  lazy?: boolean;
  prioridad?: boolean;
  zoom?: boolean;
  className?: string;
  children?: React.ReactNode;
}> = ({ src, alt, srcSm, srcLg, sizes = SIZES_TARJETA, ratio = '1/1', pad = 'md', lazy = true, prioridad = false, zoom = false, className = '', children }) => {
  const srcSet = srcSm && srcLg && srcSm !== srcLg ? `${srcSm} ${ANCHO_SM}w, ${srcLg} ${ANCHO_LG}w` : undefined;
  return (
    <div className={`marco-foto relative overflow-hidden bg-foto ${ratio === '1/1' ? 'aspect-square' : 'aspect-[4/3]'} ${className}`}>
      <img
        src={src}
        srcSet={srcSet}
        sizes={srcSet ? sizes : undefined}
        alt={alt}
        width={ANCHO_SM}
        height={ratio === '1/1' ? ANCHO_SM : (ANCHO_SM * 3) / 4}
        loading={prioridad || !lazy ? 'eager' : 'lazy'}
        fetchPriority={prioridad ? 'high' : undefined}
        decoding={prioridad ? undefined : 'async'}
        className={`h-full w-full object-contain ${{ sm: 'p-1.5', md: 'p-5', lg: 'p-8 sm:p-12' }[pad]} ${zoom ? 'transition-transform duration-500 group-hover:scale-105' : ''}`}
      />
      {children}
    </div>
  );
};
