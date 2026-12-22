import React from 'react';
import { MARCA } from '../../../config/marca';
import { useTema } from '../../../lib/tema';

export interface LogoProps {
  /** Color del fondo donde va el logo. Por defecto, el del modo que se está viendo (claro u oscuro). */
  variant?: 'dark' | 'light';
  /** true: logo completo con la frase «Pasión que te mueve». false: logo sin la frase, para el menú. */
  emblem?: boolean;
  className?: string;
}

/** Logo de Motos 360 Importadora. Las rutas se cambian en src/config/marca.ts. */
export const Logo: React.FC<LogoProps> = ({ variant, emblem = false, className = 'h-10 w-auto' }) => {
  const tema = useTema();
  const claro = variant ? variant === 'light' : tema === 'claro';
  return (
  <img
    src={emblem ? (claro ? MARCA.emblemaFondoClaro : MARCA.emblemaFondoOscuro) : MARCA.logo}
    alt={MARCA.alt}
    className={`${className} object-contain select-none`}
    loading={emblem ? 'lazy' : 'eager'}
    decoding="async"
    draggable={false}
  />
  );
};
