import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';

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
  { label: 'Quiénes Somos', href: '/nosotros' },
  { label: 'Motos', href: '/motos' },
  {
    label: 'Repuestos',
    children: [
      { label: 'Reloj Velocimetro', href: '/repuestos/reloj-velocimetro' },
      { label: 'Neumaticos', href: '/repuestos/neumaticos' },
      { label: 'Frenos', href: '/repuestos/frenos' },
      { label: 'Focos Traseros', href: '/repuestos/focos-traseros' },
      { label: 'Focos Delanteros', href: '/repuestos/focos-dellianos' },
      { label: 'Empaquetaduras', href: '/repuestos/empaquetaduras' },
      { label: 'Cercha de Partida', href: '/repuestos/cercha-partida' },
      { label: 'Bujias', href: '/repuestos/bujias' },
      { label: 'Baterias', href: '/repuestos/baterias' },
    ],
  },
  {
    label: 'Lubricantes y Fluidos',
    children: [
      { label: 'Aceites de Motor', href: '/lubricantes/aceites' },
      { label: 'Liquidos de Frenos', href: '/lubricantes/liquidos' },
      { label: 'Refrigerantes', href: '/lubricantes/refrigerantes' },
      { label: 'Grasas', href: '/lubricantes/grasas' },
    ],
  },
  {
    label: 'Accesorios',
    children: [
      { label: 'Maletas', href: '/accesorios/maletas' },
      { label: 'Cascos', href: '/accesorios/cascos' },
      { label: 'Otros', href: '/accesorios/otros' },
    ],
  },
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

  const savedUser = localStorage.getItem('todo_moto_user');
  const isLoggedIn = !!savedUser;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#0f0f0f]/85 backdrop-blur-md transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-20">
          {/* Zone 1: Brand Logo */}
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 group"
            onClick={() => setOpenDropdown(null)}
          >
            <img
              src="/assets/Logo_Blanco2.png"
              alt="Logo Marca"
              className="h-16 w-auto object-contain group-hover:opacity-90 transition-opacity"
            />
          </Link>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden lg:flex items-center gap-2 xl:gap-4 text-sm font-medium">
            {NAV_ITEMS.map((item, idx) => {
              const hasChildren = !!item.children;
              const isActive = openDropdown === item.label;

              return (
                <div
                  key={`${item.label}-${idx}`}
                  className="relative"
                >
                  {hasChildren && item.children && (
                    <>
                      <button
                        onClick={() => setOpenDropdown(isActive ? null : item.label)}
                        className="px-2 py-2.5 flex items-center gap-1 text-neutral-300 hover:text-white transition-colors whitespace-nowrap"
                      >
                        <span className="font-semibold uppercase font-racing text-[15px] tracking-normal">{item.label}</span>
                        <Icon name={isActive ? 'chevronUp' : 'chevronDown'} size={12} />
                      </button>

                      {/* Dropdown Menu - Vertical layout */}
                      <div
                        className={`
                          absolute left-0 mt-2 bg-[#140B06] border border-white/10 rounded-sm shadow-xl py-2
                          min-w-[180px] z-50 transition-all duration-200
                          ${isActive ? 'opacity-100 visible translate-y-0' : 'opacity-0 visible -translate-y-2 pointer-events-none'}
                        `}
                      >
                        {item.children.map((child) => (
                          <Link
                            key={child.label}
                            to={child.href}
                            className="block px-4 py-2 text-sm font-medium text-neutral-200 hover:bg-[#1d1d22] hover:text-white transition-colors"
                            onClick={() => setOpenDropdown(null)}
                          >
                            {child.label}
                          </Link>
                        ))}
                      </div>
                    </>
                  )}

                  {!hasChildren && item.href && (
                    <Link
                      to={item.href}
                      className="px-2 py-2.5 text-neutral-300 hover:text-white transition-colors rounded-xs whitespace-nowrap"
                      onClick={() => setOpenDropdown(null)}
                    >
                      <span className="font-semibold uppercase font-racing text-[15px] tracking-normal">{item.label}</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Zone 3: Actions (Login, Cart, etc.) */}
          <div className="flex items-center gap-2 xl:gap-3 shrink-0">
            {isLoggedIn ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Icon name="check" size={16} />}
                onClick={() => navigate('/cuenta')}
                className="font-mono text-[10px] hidden xl:flex px-2"
              >
                Cuenta
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Icon name="sparkles" size={16} />}
                onClick={() => navigate('/login')}
                className="font-mono text-[10px] hidden xl:flex px-2"
              >
                Acceso
              </Button>
            )}

            <Button
              variant="neon"
              size="sm"
              onClick={onOpenCart}
              className="relative font-mono font-bold px-2.5 flex items-center justify-center"
              aria-label="Ver carrito"
            >
              <Icon name="shoppingCart" size={18} />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 bg-[#f05212] text-white text-[10px] font-bold rounded-full shadow-[0_0_8px_#f05212] flex items-center justify-center min-w-[18px] h-[18px]">
                  {cartCount}
                </span>
              )}
            </Button>

            {/* Mobile Hamburger toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-neutral-300 hover:text-white rounded focus:outline-none"
              aria-label="Toggle menu"
            >
              <Icon name={mobileMenuOpen ? 'x' : 'filter'} size={22} />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-white/10 space-y-1 bg-[#140B06] animate-dropdown-in">
            {NAV_ITEMS.map((item) => {
              const hasChildren = item.children && item.children.length > 0;
              const isOpen = openDropdown === item.label;

              return (
                <div key={item.label}>
                  {hasChildren ? (
                    <>
                      <button
                        onClick={() => setOpenDropdown(isOpen ? null : item.label)}
                        className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold uppercase font-racing text-neutral-200 hover:text-[#ff6900]"
                      >
                        <span>{item.label}</span>
                        <Icon name={isOpen ? 'chevronUp' : 'chevronDown'} size={16} />
                      </button>
                      {isOpen && (
                        <div className="ml-4 mt-2 space-y-1">
                          {item.children!.map((child) => (
                            <Link
                              key={child.label}
                              to={child.href}
                              onClick={() => {
                                setMobileMenuOpen(false);
                                setOpenDropdown(null);
                              }}
                              className="block px-3 py-1.5 text-sm font-medium text-neutral-300 hover:text-[#ff6900] transition-colors"
                            >
                              {child.label}
                            </Link>
                          ))}
                        </div>
                      )}
                      <div className="h-px bg-white/10 my-2" />
                    </>
                  ) : (
                    <Link
                      to={item.href!}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setOpenDropdown(null);
                      }}
                      className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold uppercase font-racing text-neutral-200 hover:text-[#ff6900]"
                    >
                      <span>{item.label}</span>
                    </Link>
                  )}
                </div>
              );
            })}
            <div className="pt-2 border-t border-white/10">
              <Link
                to={isLoggedIn ? '/cuenta' : '/login'}
                onClick={() => {
                  setMobileMenuOpen(false);
                  setOpenDropdown(null);
                }}
                className="block px-3 py-2 text-sm font-semibold uppercase font-racing text-[#ff6900]"
              >
                {isLoggedIn ? 'Mi Cuenta de Piloto' : 'Iniciar Sesion / Registro'}
              </Link>
            </div>
          </div>
        )}
      </div>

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