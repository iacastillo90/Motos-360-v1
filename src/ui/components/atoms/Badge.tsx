import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'orange' | 'dark' | 'outline' | 'competition';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'orange',
  className = '',
}) => {
  const variantClasses = {
    orange:
      'bg-[#f05212]/15 text-[#f05212] border border-[#f05212]/30',
    competition:
      'bg-[#140B06] text-[#ff6900] border-l-2 border-l-[#f05212] border-t border-r border-b border-[#f05212]/30 shadow-[0_0_10px_rgba(240,82,18,0.2)]',
    dark:
      'bg-[#1d1d22] text-neutral-300 border border-white/10',
    outline:
      'bg-transparent text-white/90 border border-white/20',
  }[variant];

  return (
    <span
      className={`inline-flex items-center text-[10px] tracking-widest font-semibold uppercase px-2 py-0.5 rounded-sm select-none ${variantClasses} ${className}`}
    >
      {children}
    </span>
  );
};
