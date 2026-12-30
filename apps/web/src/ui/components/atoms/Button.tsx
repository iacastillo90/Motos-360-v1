import React from 'react';
import { Link } from 'react-router-dom';
import { NuevaPestana } from './NuevaPestana';

/**
 * Botón único del sitio.
 *  - variant: primary (naranja), secondary (borde), ghost (texto), whatsapp (verde)
 *  - size: sm | md | lg
 *  - to: enlace interno (react-router) · href: enlace externo (abre en otra pestaña)
 *  Sin to/href se dibuja un <button>.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'whatsapp';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}

type AsButton = BaseProps & React.ButtonHTMLAttributes<HTMLButtonElement> & { to?: undefined; href?: undefined };
type AsLink = BaseProps & { to: string; href?: undefined } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>;
type AsAnchor = BaseProps & { href: string; to?: undefined } & React.AnchorHTMLAttributes<HTMLAnchorElement>;
export type ButtonProps = AsButton | AsLink | AsAnchor;

const BASE =
  'inline-flex items-center justify-center font-racing font-bold uppercase tracking-wider transition-all duration-200 select-none whitespace-nowrap rounded-md active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-claro';

const SIZES: Record<ButtonSize, string> = {
  sm: 'text-xs px-3 py-2 gap-1.5',
  md: 'text-sm px-5 py-3 gap-2',
  lg: 'text-base px-7 py-3.5 gap-2.5',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-marca text-texto hover:bg-marca-oscuro shadow-[0_0_18px_color-mix(in_srgb,var(--color-marca)_35%,transparent)]',
  secondary: 'border border-white/20 bg-hundido/40 text-texto hover:border-marca',
  ghost: 'text-neutral-300 hover:text-texto hover:bg-white/5',
  whatsapp: 'bg-[#25D366] text-black hover:brightness-110',
};

export const buttonClasses = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', fullWidth = false, extra = '') =>
  `${BASE} ${SIZES[size]} ${VARIANTS[variant]} ${fullWidth ? 'w-full' : ''} ${extra}`.trim();

export const Button: React.FC<ButtonProps> = (props) => {
  const { variant = 'primary', size = 'md', leftIcon, rightIcon, fullWidth = false, className = '', children, ...rest } = props;
  const cls = buttonClasses(variant, size, fullWidth, className);
  const content = (
    <>
      {leftIcon && <span className="shrink-0">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </>
  );
  if ('to' in rest && rest.to !== undefined) {
    const { to, ...a } = rest as AsLink;
    return <Link to={to} className={cls} {...a}>{content}</Link>;
  }
  if ('href' in rest && rest.href !== undefined) {
    const a = rest as AsAnchor;
    // Avisa la pestaña nueva (WCAG 3.2.5). Los enlaces a WhatsApp abren antes el selector de número, que la avisa
    const nueva = (a.target ?? '_blank') === '_blank' && !a.href.startsWith('https://wa.me/');
    return <a target="_blank" rel="noopener noreferrer" className={cls} {...a}>{content}{nueva && <NuevaPestana />}</a>;
  }
  const b = rest as AsButton;
  return <button type="button" className={cls} {...b}>{content}</button>;
};
