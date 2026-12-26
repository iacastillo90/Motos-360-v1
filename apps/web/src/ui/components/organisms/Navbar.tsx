import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Icon } from '../atoms/Icon';
import { Logo } from '../atoms/Logo';
import { BotonTema } from '../atoms/BotonTema';
import { FAMILIAS_BASE } from '@motos360/shared';
import { FAMILIAS } from '../../../data/categorias';
import { subcategoriasConProductos } from '../../../data/catalogo';
import { useCarro, ventaEnLinea } from '../../../data/carro';
import { useDialogo } from '../../hooks/useDialogo';

/** Ícono del carro con la cantidad de unidades (solo si la venta en línea está activa). */
function BotonCarro() {
  const { unidades } = useCarro();
  if (!ventaEnLinea()) return null;
  return (
    <Link to="/carro" className="relative p-1.5 sm:p-2 text-neutral-300 hover:text-texto rounded" aria-label={unidades ? `Carro: ${unidades} ${unidades === 1 ? 'producto' : 'productos'}` : 'Carro vacío'}>
      <Icon name="shoppingCart" size={22} />
      {unidades > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-marca px-1 font-mono text-[10px] font-bold text-white">{unidades}</span>
      )}
    </Link>
  );
}

interface NavItem {
  label: string;
  href?: string;
  children?: { label: string; href: string }[];
}

const familiaItem = (id: 'repuestos' | 'lubricantes' | 'accesorios', verTodos: string): NavItem => {
  const f = FAMILIAS.find((x) => x.id === id)!;
  return {
    label: f.id === 'lubricantes' ? 'Lubricantes' : f.nombre,
    children: [
      { label: verTodos, href: f.href },
      ...subcategoriasConProductos(f).map((s) => ({ label: s.nombre, href: `${f.href}/${s.slug}` })),
    ],
  };
};

/** Familias que creó el dueño (4.6): van juntas en "Más", para que la barra quepa aunque haya varias. */
const otrasFamilias = (): NavItem[] => {
  const otras = FAMILIAS.filter((f) => !FAMILIAS_BASE.includes(f.id));
  return otras.length ? [{ label: 'Más', children: otras.map((f) => ({ label: f.nombre, href: f.href })) }] : [];
};

// El menú se arma con las familias y subcategorías que entrega la API (src/data/categorias.ts).
// Es una función porque las categorías llegan al abrir el sitio, después de cargar este archivo.
const navItems = (): NavItem[] => [
  { label: 'Inicio', href: '/' },
  { label: 'Motos', href: '/motos' },
  familiaItem('repuestos', 'Ver todos los repuestos'),
  familiaItem('lubricantes', 'Ver todos los lubricantes'),
  familiaItem('accesorios', 'Ver todos los accesorios'),
  ...otrasFamilias(),
  { label: 'Nosotros', href: '/nosotros' },
  { label: 'Contacto', href: '/contacto' },
];

/**
 * `panel`: el encabezado va en el panel del dueño (/admin). Lleva los mismos enlaces, suma a la
 * derecha lo que se le pasa (la cuenta, la salida y el botón del menú en celular) y no muestra el carro ni el modo claro/oscuro (el panel siempre va en oscuro).
 */
export const Navbar: React.FC<{ panel?: React.ReactNode }> = ({ panel }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const NAV_ITEMS = useMemo(navItems, []);

  // Menú móvil: bloquea el scroll de fondo
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mobileMenuOpen]);

  const closeMobileMenu = () => { setMobileMenuOpen(false); setOpenDropdown(null); };
  // Foco al botón "Cerrar menú", Tab sin salir del menú, Escape cierra y el foco vuelve a la hamburguesa
  const menuMovil = useDialogo(mobileMenuOpen, closeMobileMenu);

  /** Abre un submenú de escritorio con la flecha abajo y lleva el foco a su primer enlace. */
  const abrirConFlecha = (e: React.KeyboardEvent, label: string, id: string) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    setOpenDropdown(label);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`#${id} a`)?.focus());
  };

  return (
    <header data-zona="menu" className="sticky top-0 z-40 w-full border-b border-white/10 bg-fondo/85 backdrop-blur-md transition-all">
      <div className={`${panel ? '' : 'max-w-7xl '}mx-auto px-4 sm:px-6 lg:px-8`}>
        <div className="flex items-center justify-between gap-4 h-16 sm:h-20">
          {/* Zone 1: Brand Logo */}
          <Link
            to="/"
            className="flex items-center gap-2 shrink-0 group"
            onClick={() => setOpenDropdown(null)}
          >
            <Logo className="h-14 sm:h-[68px] lg:h-14 xl:h-[68px] w-auto group-hover:opacity-90 transition-opacity" />
          </Link>

          {/* Zone 2: Navigation Links - Desktop */}
          <nav aria-label="Tienda" className="hidden lg:flex items-center gap-1 xl:gap-2 text-sm font-medium">
            {NAV_ITEMS.map((item, idx) => {
              const hasChildren = !!item.children;
              const isActive = openDropdown === item.label;
              const submenuId = `submenu-${idx}`;

              return (
                <div
                  key={`${item.label}-${idx}`}
                  className="relative"
                  onMouseEnter={() => hasChildren && setOpenDropdown(item.label)}
                  onMouseLeave={() => hasChildren && setOpenDropdown(null)}
                  // Escape cierra el submenú y devuelve el foco a su botón; al salir del grupo con Tab se cierra
                  onKeyDown={(e) => {
                    if (!hasChildren || e.key !== 'Escape' || !isActive) return;
                    setOpenDropdown(null);
                    e.currentTarget.querySelector('button')?.focus();
                  }}
                  onBlur={(e) => {
                    if (isActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpenDropdown(null);
                  }}
                >
                  {hasChildren && item.children && (
                    <>
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(isActive ? null : item.label)}
                        onKeyDown={(e) => abrirConFlecha(e, item.label, submenuId)}
                        aria-expanded={isActive}
                        aria-controls={submenuId}
                        className="px-2 py-1.5 flex items-center gap-1 text-neutral-300 hover:text-texto transition-colors whitespace-nowrap"
                      >
                        <span className="font-semibold uppercase font-racing text-[13px] sm:text-[15px] tracking-normal">{item.label}</span>
                        <Icon name={isActive ? 'chevronUp' : 'chevronDown'} size={10} />
                      </button>

                      {/* Submenú. Cerrado va invisible (visibility: hidden) para que sus enlaces no reciban el foco */}
                      <div
                        id={submenuId}
                        className={`
                          absolute left-0 top-full pt-2 bg-transparent 
                          min-w-[150px] sm:min-w-[180px] z-50 transition-all duration-200
                          ${isActive ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible -translate-y-2 pointer-events-none'}
                        `}
                      >
                        {/* Con muchas subcategorías la lista se desplaza por dentro: el encabezado es fijo y lo que quede bajo la pantalla no se alcanza */}
                        <div className="max-h-[calc(100vh-11rem)] overflow-y-auto overscroll-contain bg-superficie border border-white/10 rounded-sm shadow-xl py-2">
                        {item.children.map((child) => (
                          <Link
                            key={child.label}
                            to={child.href}
                            className="block px-3 py-1.5 text-sm font-medium text-neutral-200 hover:bg-tarjeta hover:text-texto transition-colors"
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
                      className="px-2 py-1.5 text-neutral-300 hover:text-texto transition-colors rounded-xs whitespace-nowrap"
                      onClick={() => setOpenDropdown(null)}
                    >
                      <span className="font-semibold uppercase font-racing text-[13px] sm:text-[15px] tracking-normal">{item.label}</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Zona 3: menú del celular */}
          <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-3 shrink-0">
            {panel ?? (
              <>
                <BotonTema />
                <BotonCarro />
              </>
            )}

            {/* Mobile Hamburger toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 sm:p-2 text-neutral-300 hover:text-texto rounded"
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
        <div ref={menuMovil} data-zona="menu" className="lg:hidden fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Menú principal">
          {/* Fondo: cierra al tocar fuera */}
          <div className="absolute inset-0" onClick={closeMobileMenu} />

          {/* Panel */}
          <div id="menu-movil" className="relative h-full w-[85%] max-w-[320px] bg-superficie border-l border-white/10 shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between h-16 px-4 border-b border-white/10">
              <Logo className="h-12 w-auto" />
              <button onClick={closeMobileMenu} aria-label="Cerrar menú" className="p-2 text-neutral-300 hover:text-texto rounded">
                <Icon name="x" size={22} />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-1">
              {NAV_ITEMS.map((item, idx) => {
                const hasChildren = item.children && item.children.length > 0;
                const isOpen = openDropdown === item.label;
                const submenuId = `submenu-movil-${idx}`;

                return (
                  <div key={item.label} className="border-b border-white/10 last:border-b-0">
                    {hasChildren ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setOpenDropdown(isOpen ? null : item.label)}
                          aria-expanded={isOpen}
                          aria-controls={submenuId}
                          className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold uppercase font-racing text-neutral-200 hover:text-marca-claro"
                        >
                          <span className="text-xs sm:text-sm">{item.label}</span>
                          <Icon name={isOpen ? 'chevronUp' : 'chevronDown'} size={14} />
                        </button>
                        {isOpen && (
                          <div id={submenuId} className="ml-3 mt-2 space-y-1 pb-2">
                            {item.children!.map((child) => (
                              <Link
                                key={child.label}
                                to={child.href}
                                onClick={closeMobileMenu}
                                className="block px-3 py-1.5 text-sm font-medium text-neutral-300 hover:text-marca-claro transition-colors"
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
                        className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold uppercase font-racing text-neutral-200 hover:text-marca-claro"
                      >
                        <span className="text-xs sm:text-sm">{item.label}</span>
                      </Link>
                    )}
                  </div>
                );
              })}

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