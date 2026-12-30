import React from 'react';

export interface NeonTextProps {
  children: React.ReactNode;
  flicker?: boolean;
  glow?: 'subtle' | 'medium' | 'intense';
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'span' | 'p' | 'div';
}

export const NeonText: React.FC<NeonTextProps> = ({
  children,
  flicker = false,
  glow = 'medium',
  className = '',
  as: Component = 'span',
}) => {
  const glowClasses = {
    subtle: 'text-marca',
    medium: 'text-marca',
    intense: 'text-marca-claro',
  }[glow];

  // El parpadeo neón se retiró en el pase de diseño; la prop se mantiene por compatibilidad.
  void flicker;
  const flickerClass = '';

  return (
    <Component className={`transition-all duration-300 ${glowClasses} ${flickerClass} ${className}`}>
      {children}
    </Component>
  );
};
