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
    subtle: 'text-[#f05212] [text-shadow:0_0_10px_rgba(240,82,18,0.5)]',
    medium: 'text-[#f05212] [text-shadow:0_0_15px_rgba(240,82,18,0.7),0_0_30px_rgba(240,82,18,0.4)]',
    intense: 'text-[#ff6900] [text-shadow:0_0_10px_#f05212,0_0_25px_rgba(240,82,18,0.85),0_0_40px_rgba(255,105,0,0.6)]',
  }[glow];

  const flickerClass = flicker ? 'animate-neon-flicker' : '';

  return (
    <Component className={`transition-all duration-300 ${glowClasses} ${flickerClass} ${className}`}>
      {children}
    </Component>
  );
};
