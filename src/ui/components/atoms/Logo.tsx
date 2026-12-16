import React from 'react';
import { MARCA } from '../../../config/marca';

export interface LogoProps {
  /** Color del fondo donde va el logo. */
  variant?: 'dark' | 'light';
  /** true: logo completo con la frase «Pasión que te mueve». false: logo sin la frase, para el menú. */
  emblem?: boolean;
  className?: string;
}

/** Logo de Motos 360 Importadora. Las rutas se cambian en src/config/marca.ts. */
export const Logo: React.FC<LogoProps> = ({ variant = 'dark', emblem = false, className = 'h-10 w-auto' }) => (
  <img
    src={emblem ? (variant === 'light' ? MARCA.emblemaFondoClaro : MARCA.emblemaFondoOscuro) : MARCA.logo}
    alt={MARCA.alt}
    className={`${className} object-contain select-none`}
    loading={emblem ? 'lazy' : 'eager'}
    decoding="async"
    draggable={false}
  />
);
