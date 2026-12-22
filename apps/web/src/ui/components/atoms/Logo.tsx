import React from 'react';
import { MARCA } from '../../../config/marca';
import { useTema } from '../../../lib/tema';

export interface LogoProps {
  /** Color del fondo donde va el logo. Por defecto, el del modo que se está viendo (claro u oscuro). */
  variant?: 'dark' | 'light';
  /** true: logo completo con la frase «Pasión que te mueve». false: logo sin la frase, para el menú. */
  emblem?: boolean;
  className?: string;
  /**
   * Ancho con que se ve, para que el navegador elija la versión (srcset). Por defecto: el del menú
   * (≤ 127 px) para el logo; para el emblema, el del pie (218 px) y 448 px desde lg (página Nosotros).
   */
  sizes?: string;
}

/** Logo de Motos 360 Importadora. Las rutas y versiones se cambian en src/config/marca.ts. */
export const Logo: React.FC<LogoProps> = ({ variant, emblem = false, className = 'h-10 w-auto', sizes }) => {
  const medida = emblem ? MARCA.emblemaMedida : MARCA.logoMedida;
  const tema = useTema();
  const claro = variant ? variant === 'light' : tema === 'claro';
  return (
    <img
      src={emblem ? (claro ? MARCA.emblemaFondoClaro : MARCA.emblemaFondoOscuro) : MARCA.logo}
      srcSet={emblem ? (claro ? MARCA.emblemaFondoClaroSrcSet : MARCA.emblemaFondoOscuroSrcSet) : MARCA.logoSrcSet}
      sizes={sizes ?? (emblem ? '(min-width: 1024px) 448px, 218px' : '128px')}
      width={medida.ancho}
      height={medida.alto}
      alt={MARCA.alt}
      className={`${className} object-contain select-none`}
      loading={emblem ? 'lazy' : 'eager'}
      decoding="async"
      draggable={false}
    />
  );
};
