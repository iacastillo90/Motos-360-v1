import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';
import { Logo } from '../atoms/Logo';

export interface NavbarProps {
  cartCount: number;
  onOpenCart: () => void;
  onOpenCompatibility: () => void;
}

interface NavItem {
  label: string;
  href?: string;
  children?: { label: string; href: string }[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Inicio', href: '/' },
  { label: 'Motos', href: '/motos' },
  {
    label: 'Repuestos',
    children: [
      { label: 'Ver todos los repuestos', href: '/repuestos' },
      { label: 'Frenos', href: '/repuestos/frenos' },
      { label: 'Neumáticos', href: '/repuestos/neumaticos' },
      { label: 'Focos Delanteros', href: '/repuestos/focos-delanteros' },
      { label: 'Focos Traseros', href: '/repuestos/focos-traseros' },
      { label: 'Reloj Velocímetro', href: '/repuestos/reloj-velocimetro' },
      { label: 'Baterías', href: '/repuestos/baterias' },
      { label: 'Bujías', href: '/repuestos/bujias' },
      { label: 'Cercha de Partida', href: '/repuestos/cercha-partida' },
      { label: 'Empaquetaduras', href: '/repuestos/empaquetaduras' },
    ],
  },
  {
    label: 'Lubricantes',
    children: [
      { label: 'Ver todos', href: '/lubricantes' },
      { label: 'Aceites de Motor', href: '/lubricantes/aceites' },
      { label: 'Líquidos de Frenos', href: '/lubricantes/liquidos' },
      { label: 'Refrigerantes', href: '/lubricantes/refrigerantes' },
      { label: 'Grasas', href: '/lubricantes/grasas' },
    ],
  },
  {
    label: 'Accesorios',
    children: [
      { label: 'Ver todos', href: '/accesorios' },
      { label: 'Maletas', href: '/accesorios/maletas' },
      { label: 'Cascos', href: '/accesorios/cascos' },
      { label: 'Otros', href: '/accesorios/otros' },
    ],
  },
  { label: 'Mayoristas', href: '/mayoristas' },
  { label: 'Nosotros', href: '/nosotros' },
  { label: 'Contacto', href: '/contacto' },
];

export const Navbar: React.FC<NavbarProps> = ({
  cartCount,
  onOpenCart,
  onOpenCompatibility,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const navigate = useNavigate();

  const savedUser = (() => { try { return localStorage.getItem('motos360_user'); } catch { return null; } })();
  const isLoggedIn = !!savedUser;

  // Menú móvil: bloquea el scroll de fondo y se cierra con Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [mobileMenuOpen]);

  const closeMobileMenu = () => { setMobileMenuOpen(false); setOpenDropdown(null); };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#0f0f0f]/85 backdrop-blur-md transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 h-16 sm:h-20">
          {/* Zone 1: Brand Logo */}
          <Link
            to="/"
            className="flex items-center gap-2 shrink-0 group"
            onClick={() => setOpenDropdown(null)}
          >
            <Logo className="h-11 sm:h-14 w-auto group-hover:opacity-90 transition-opacity" />
          </Link>

          {/* Zone 2: Navigation Links - Desktop */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2 text-sm font-medium">
            {NAV_ITEMS.map((item, idx) => {
              const hasChildren = !!item.children;
              const isActive = openDropdown === item.label;

              return (
                <div
                  key={`${item.label}-${idx}`}
                  className="relative"
                  onMouseEnter={() => hasChildren && setOpenDropdown(item.label)}
                  onMouseLeave={() => hasChildren && setOpenDropdown(null)}
                >
                  {hasChildren && item.children && (
                    <>
                      <button
                        onClick={() => setOpenDropdown(isActive ? null : item.label)}
                        className="px-2 py-1.5 flex items-center gap-1 text-neutral-300 hover:text-white transition-colors whitespace-nowrap"
                      >
                        <span className="font-semibold uppercase font-racing text-[13px] sm:text-[15px] tracking-normal">{item.label}</span>
                        <Icon name={isActive ? 'chevronUp' : 'chevronDown'} size={10} />
                      </button>

                      {/* Dropdown Menu - Vertical layout */}
                      <div
                        className={`
                          absolute left-0 top-full pt-2 bg-transparent 
                          min-w-[150px] sm:min-w-[180px] z-50 transition-all duration-200
                          ${isActive ? 'opacity-100 visible translate-y-0' : 'opacity-0 visible -translate-y-2 pointer-events-none'}
                        `}
                      >
                        <div className="bg-[#140B06] border border-white/10 rounded-sm shadow-xl py-2">
                        {item.children.map((child) => (
                          <Link
                            key={child.label}
                            to={child.href}
                            className="block px-3 py-1.5 text-sm font-medium text-neutral-200 hover:bg-[#1d1d22] hover:text-white transition-colors"
                            onClick={() => setOpenDropdown(null)}
                          >
                            {child.label}
                          </Link>
                        ))}
                        </div>
                      </div>
                    </>
                  )}

                  {!hasChildren && item.href && (
                    <Link
                      to={item.href}
                      className="px-2 py-1.5 text-neutral-300 hover:text-white transition-colors rounded-xs whitespace-nowrap"
                      onClick={() => setOpenDropdown(null)}
                    >
                      <span className="font-semibold uppercase font-racing text-[13px] sm:text-[15px] tracking-normal">{item.label}</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Zone 3: Actions (Login, Cart, etc.) */}
          <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-3 shrink-0">
            {isLoggedIn ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Icon name="check" size={14} />}
                onClick={() => navigate('/cuenta')}
                className="font-mono text-[9px] sm:text-[10px] hidden xl:flex px-1.5"
              >
                Cuenta
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Icon name="sparkles" size={14} />}
                onClick={() => navigate('/login')}
                className="font-mono text-[9px] sm:text-[10px] hidden xl:flex px-1.5"
              >
                Acceso
              </Button>
            )}

            <Button
              variant="neon"
              size="sm"
              onClick={onOpenCart}
              className="relative font-mono font-bold px-2 sm:px-2.5 flex items-center justify-center min-w-[36px] sm:min-w-[40px]"
              aria-label="Ver carrito"
            >
              <Icon name="shoppingCart" size={16} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 sm:-top-1.5 -right-1.5 sm:-right-1.5 px-1 sm:px-1.5 py-0.5 bg-[#f05212] text-white text-[8px] sm:text-[10px] font-bold rounded-full shadow-[0_0_8px_#f05212] flex items-center justify-center min-w-[14px] sm:min-w-[18px] h-[14px] sm:h-[18px]">
                  {cartCount > 9 ? '9+' : cartCount}
                </span>
              )}
            </Button>

            {/* Mobile Hamburger toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 sm:p-2 text-neutral-300 hover:text-white rounded focus:outline-none"
              aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={mobileMenuOpen}
              aria-controls="menu-movil"
            >
              <Icon name={mobileMenuOpen ? 'x' : 'menu'} size={22} />
            </button>
          </div>
        </div>
      </div>

      {/* Menú móvil: se monta en <body> con un portal, porque el backdrop-blur del
          header convierte a position:fixed en relativo al header y lo recortaba */}
      {mobileMenuOpen && createPortal(
        <div className="lg:hidden fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Menú principal">
          {/* Fondo: cierra al tocar fuera */}
          <div className="absolute inset-0" onClick={closeMobileMenu} />

          {/* Panel */}
          <div id="menu-movil" className="relative h-full w-[85%] max-w-[320px] bg-[#140B06] border-l border-white/10 shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between h-16 px-4 border-b border-white/10">
              <Logo className="h-8 w-auto" />
              <button onClick={closeMobileMenu} aria-label="Cerrar menú" className="p-2 text-neutral-300 hover:text-white rounded">
                <Icon name="x" size={22} />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-1">
              {NAV_ITEMS.map((item) => {
                const hasChildren = item.children && item.children.length > 0;
                const isOpen = openDropdown === item.label;

                return (
                  <div key={item.label} className="border-b border-white/10 last:border-b-0">
                    {hasChildren ? (
                      <>
                        <button
                          onClick={() => setOpenDropdown(isOpen ? null : item.label)}
                          className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold uppercase font-racing text-neutral-200 hover:text-[#ff6900]"
                        >
                          <span className="text-xs sm:text-sm">{item.label}</span>
                          <Icon name={isOpen ? 'chevronUp' : 'chevronDown'} size={14} />
                        </button>
                        {isOpen && (
                          <div className="ml-3 mt-2 space-y-1 pb-2">
                            {item.children!.map((child) => (
                              <Link
                                key={child.label}
                                to={child.href}
                                onClick={closeMobileMenu}
                                className="block px-3 py-1.5 text-sm font-medium text-neutral-300 hover:text-[#ff6900] transition-colors"
                              >
                                {child.label}
                              </Link>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <Link
                        to={item.href!}
                        onClick={closeMobileMenu}
                        className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold uppercase font-racing text-neutral-200 hover:text-[#ff6900]"
                      >
                        <span className="text-xs sm:text-sm">{item.label}</span>
                      </Link>
                    )}
                  </div>
                );
              })}

              <div className="pt-3 border-t border-white/10">
                <Link
                  to={isLoggedIn ? '/cuenta' : '/login'}
                  onClick={closeMobileMenu}
                  className="block px-3 py-2 text-sm font-semibold uppercase font-racing text-[#ff6900]"
                >
                  {isLoggedIn ? 'Mi Cuenta' : 'Acceso / Registro'}
                </Link>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Dropdown Animation Styles */}
      <style>{`
        @keyframes dropdown-in {
          from {
            opacity: 0;
            transform: translateY(-8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-dropdown-in {
          animation: dropdown-in 150ms ease-out forwards;
        }
      `}</style>
    </header>
  );
};