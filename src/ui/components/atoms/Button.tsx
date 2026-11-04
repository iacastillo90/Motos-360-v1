import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'neon';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  neonGlow?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  neonGlow = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  className = '',
  disabled,
  ...rest
}) => {
  const baseClasses =
    'relative inline-flex items-center justify-center font-medium tracking-wide transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap active:scale-[0.98]';

  const sizeClasses = {
    sm: 'text-xs px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded gap-1 sm:gap-1.5',
    md: 'text-sm sm:text-base px-4 py-2 sm:px-5 sm:py-2.5 rounded gap-2 sm:gap-2.5',
    lg: 'text-base sm:text-lg px-6 py-3 sm:px-7 sm:py-3.5 rounded font-semibold gap-2.5 sm:gap-3',
  }[size];

  const variantClasses = {
    primary:
      'bg-[#f05212] hover:bg-[#ff6900] text-white font-semibold ' +
      (neonGlow
        ? 'shadow-[0_0_20px_rgba(240,82,18,0.6)] hover:shadow-[0_0_30px_rgba(240,82,18,0.85)]'
        : 'hover:shadow-[0_0_15px_rgba(240,82,18,0.4)]'),
    neon:
      'bg-transparent text-[#f05212] border border-[#f05212] hover:bg-[#f05212] hover:text-white shadow-[0_0_18px_rgba(240,82,18,0.45)] hover:shadow-[0_0_28px_rgba(240,82,18,0.8)] font-semibold',
    secondary:
      'bg-[#1d1d22] hover:bg-[#282830] text-white border border-white/10 hover:border-[#f05212]/40',
    outline:
      'bg-transparent text-white border border-white/20 hover:border-[#f05212] hover:text-[#ff6900]',
    ghost:
      'bg-transparent text-neutral-300 hover:text-white hover:bg-white/5',
  }[variant];

  const widthClass = fullWidth ? 'w-full' : '';

  return (
    <button
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${widthClass} ${className}`}
      disabled={disabled}
      {...rest}
    >
      {leftIcon && <span className="shrink-0">{leftIcon}</span>}
      <span className="text-center">{children}</span>
      {rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
};