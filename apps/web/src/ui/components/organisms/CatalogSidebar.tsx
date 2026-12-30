import React from 'react';
import { Link } from 'react-router-dom';
import { Bike } from 'lucide-react';
import { FAMILIAS, type Familia } from '../../../data/categorias';
import { contarPorFamilia, subcategoriasConProductos } from '../../../data/catalogo';
import { Icon } from '../atoms/Icon';
import { Button } from '../atoms/Button';
import { useDialogo } from '../../hooks/useDialogo';

export type OrdenCatalogo = 'destacados' | 'precio-asc' | 'precio-desc' | 'nombre';

interface CatalogSidebarProps {
  familia: Familia;
  subcategoria?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  orden: OrdenCatalogo;
  onOrdenChange: (o: OrdenCatalogo) => void;
  onReset: () => void;
  /** Moto elegida (?moto=): se mantiene al cambiar de familia o subcategoría. */
  moto?: string | null;
  isOpen: boolean;
  onClose: () => void;
}

/** Filtros del catálogo. Familias y subcategorías salen de src/data/categorias.ts */
export const CatalogSidebar: React.FC<CatalogSidebarProps> = ({
  familia, subcategoria, searchQuery, onSearchChange, orden, onOrdenChange, onReset, moto, isOpen, onClose,
}) => {
  // En celular el panel se abre encima de la página: se porta como diálogo (foco al buscador, Tab dentro,
  // Escape cierra y el foco vuelve a "Filtros y orden"). En computador es una columna fija y isOpen no cambia.
  const panel = useDialogo<HTMLElement>(isOpen, onClose, '#catalogo-buscar');
  // La que se está viendo se mantiene en la lista aunque no tenga productos (se puede llegar por un enlace antiguo)
  const conProductos = new Set(subcategoriasConProductos(familia).map((s) => s.slug));
  const subcategorias = familia.subcategorias.filter((s) => conProductos.has(s.slug) || s.slug === subcategoria);
  const conMoto = (href: string) => (moto ? `${href}?moto=${encodeURIComponent(moto)}` : href);
  const linkCls = (activo: boolean) =>
    `flex items-center justify-between w-full px-3 py-2 text-xs font-mono uppercase tracking-wider rounded-xs border transition-colors ${
      activo ? 'bg-marca border-marca text-texto' : 'bg-tarjeta border-white/10 text-neutral-300 hover:border-marca/60 hover:text-texto'
    }`;

  return (
    <>
      {isOpen && <div className="lg:hidden fixed inset-0 z-40 bg-black/70" onClick={onClose} aria-hidden="true" />}
      <aside
        data-zona="catalogo-filtros"
        ref={panel}
        id="filtros-catalogo"
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="Filtros del catálogo"
        className={`${isOpen ? 'fixed inset-y-0 left-0 z-50 w-[85%] max-w-xs overflow-y-auto' : 'hidden'} lg:static lg:block lg:w-72 lg:shrink-0 bg-superficie border-r border-white/10`}
      >
        <div className="p-5 space-y-6 lg:sticky lg:top-20">
          {/* Búsqueda */}
          <div>
            <label htmlFor="catalogo-buscar" className="block text-[11px] font-mono uppercase text-suave tracking-wider mb-2">Buscar en {familia.nombre.toLowerCase()}</label>
            <div className="relative">
              <Icon name="search" size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-suave" />
              <input
                id="catalogo-buscar"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Nombre, marca o SKU"
                className="w-full bg-tarjeta border borde-campo focus:border-marca pl-8 pr-3 py-2 text-xs text-texto rounded-xs focus:outline-none font-mono placeholder:text-suave"
              />
            </div>
          </div>

          {/* Familias */}
          <div>
            <p className="text-[11px] font-mono uppercase text-suave tracking-wider mb-2">Familia de productos</p>
            <div className="space-y-1.5">
              <Link to="/motos" className={linkCls(false)} onClick={onClose}>
                <span className="flex items-center gap-2"><Bike size={14} /> Motos 0 km</span>
              </Link>
              {FAMILIAS.map((f) => (
                <Link key={f.id} to={conMoto(f.href)} className={linkCls(f.id === familia.id)} onClick={onClose} aria-current={f.id === familia.id && !subcategoria ? 'page' : undefined}>
                  <span>{f.nombre}</span>
                  <span>{contarPorFamilia(f.id)}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Subcategorías de la familia actual */}
          <div>
            <p className="text-[11px] font-mono uppercase text-suave tracking-wider mb-2">Subcategorías</p>
            <ul className="space-y-1">
              <li>
                <Link to={conMoto(familia.href)} onClick={onClose} className={`block px-2 py-1.5 text-xs font-mono rounded-xs ${!subcategoria ? 'text-marca-claro' : 'text-neutral-300 hover:text-texto'}`}>
                  Todo {familia.nombre.toLowerCase()}
                </Link>
              </li>
              {subcategorias.map((s) => (
                <li key={s.slug}>
                  <Link
                    to={conMoto(`${familia.href}/${s.slug}`)}
                    onClick={onClose}
                    aria-current={subcategoria === s.slug ? 'page' : undefined}
                    className={`flex justify-between px-2 py-1.5 text-xs font-mono rounded-xs ${subcategoria === s.slug ? 'text-marca-claro bg-marca/10' : 'text-neutral-300 hover:text-texto'}`}
                  >
                    <span>{s.nombre}</span>
                    <span>{contarPorFamilia(familia.id, [s.slug])}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Orden */}
          <div>
            <label htmlFor="catalogo-orden" className="block text-[11px] font-mono uppercase text-suave tracking-wider mb-2">Ordenar por</label>
            <select
              id="catalogo-orden"
              value={orden}
              onChange={(e) => onOrdenChange(e.target.value as OrdenCatalogo)}
              className="w-full bg-tarjeta border borde-campo px-3 py-2 text-xs text-texto rounded-xs focus:outline-none focus:border-marca font-mono"
            >
              <option value="destacados">Destacados</option>
              <option value="precio-asc">Menor precio</option>
              <option value="precio-desc">Mayor precio</option>
              <option value="nombre">Nombre A-Z</option>
            </select>
          </div>

          <Button variant="secondary" size="sm" fullWidth leftIcon={<Icon name="rotateCcw" size={12} />} onClick={onReset}>
            Restablecer filtros
          </Button>

          <Button variant="ghost" size="sm" fullWidth onClick={onClose}  className="lg:hidden">
            <Icon name="x" size={12} className="mr-2" /> Cerrar filtros
          </Button>
        </div>
      </aside>
    </>
  );
};
