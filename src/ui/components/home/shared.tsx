import React from 'react';

/** Encabezado de sección único del sitio (eyebrow + título + resaltado + descripción). */
export const SectionHeader: React.FC<{
  eyebrow: string;
  title: string;
  highlight?: string;
  description?: string;
  align?: 'left' | 'center';
  action?: React.ReactNode;
  /** lg = títulos de página y secciones del home · sm = bloques internos */
  size?: 'lg' | 'sm';
  as?: 'h1' | 'h2';
}> = ({ eyebrow, title, highlight, description, align = 'left', action, size = 'lg', as: H = 'h2' }) => (
  <div className={`mb-8 sm:mb-10 flex flex-col gap-4 ${align === 'center' ? 'items-center text-center' : 'sm:flex-row sm:items-end sm:justify-between'}`}>
    <div className={align === 'center' ? 'max-w-2xl' : 'max-w-3xl'}>
      <div className={`flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-3 ${align === 'center' ? 'justify-center' : ''}`}>
        <span className="w-2 h-2 bg-[#f05212]" />
        <span>{eyebrow}</span>
      </div>
      <H className={`${size === 'lg' ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl'} font-extrabold uppercase tracking-tight text-white font-racing leading-[0.95]`}>
        {title} {highlight && <span className="text-[#f05212]">{highlight}</span>}
      </H>
      {description && <p className="mt-3 text-sm sm:text-base text-[#8a8aa3] leading-relaxed">{description}</p>}
    </div>
    {action}
  </div>
);
