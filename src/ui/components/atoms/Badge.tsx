import React from 'react';

/** Etiqueta pequeña. accent = naranja (ofertas, tipo de moto) · dark · outline · success. */
export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'accent' | 'dark' | 'outline' | 'success';
  className?: string;
}

const VARIANTS = {
  accent: 'bg-[#f05212] text-white',
  dark: 'bg-black/60 text-neutral-300 border border-white/10',
  outline: 'bg-[#f05212]/10 text-[#ff6900] border border-[#f05212]/40',
  success: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
};

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'accent', className = '' }) => (
  <span className={`inline-flex items-center rounded-sm px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${VARIANTS[variant]} ${className}`}>
    {children}
  </span>
);
