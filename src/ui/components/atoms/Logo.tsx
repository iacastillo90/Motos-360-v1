import React from 'react';

export interface LogoProps {
  variant?: 'dark' | 'light';
  emblem?: boolean;
  className?: string;
}

/** Logo oficial provisional Motos 360 Importadora (SVG vectorial en /public/brand). */
export const Logo: React.FC<LogoProps> = ({ variant = 'dark', emblem = false, className = 'h-10 w-auto' }) => (
  <img
    src={`/brand/motos360-${emblem ? 'emblema' : 'logo'}-${variant}.svg`}
    alt="Motos 360 Importadora"
    className={`${className} object-contain select-none`}
    draggable={false}
  />
);
