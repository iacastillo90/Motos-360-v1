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
    subtle: 'text-marca [text-shadow:0_0_10px_color-mix(in_srgb,var(--color-marca)_50%,transparent)]',
    medium: 'text-marca [text-shadow:0_0_15px_color-mix(in_srgb,var(--color-marca)_70%,transparent),0_0_30px_color-mix(in_srgb,var(--color-marca)_40%,transparent)]',
    intense: 'text-marca-claro [text-shadow:0_0_10px_var(--color-marca),0_0_25px_color-mix(in_srgb,var(--color-marca)_85%,transparent),0_0_40px_color-mix(in_srgb,var(--color-marca-claro)_60%,transparent)]',
  }[glow];

  const flickerClass = flicker ? 'animate-neon-flicker' : '';

  return (
    <Component className={`transition-all duration-300 ${glowClasses} ${flickerClass} ${className}`}>
      {children}
    </Component>
  );
};
