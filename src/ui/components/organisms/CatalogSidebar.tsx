import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CatalogCategory, CATALOG_CATEGORIES } from '../../../core/domain/models/Catalog';
import { Icon } from '../atoms/Icon';
import { Button } from '../atoms/Button';

interface CatalogSidebarProps {
  selectedCategory: CatalogCategory;
  onSelectCategory: (category: CatalogCategory) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortBy: 'recent' | 'name-asc' | 'name-desc';
  onSortChange: (sort: 'recent' | 'name-asc' | 'name-desc') => void;
  isOpen: boolean;
  onClose: () => void;
}

const SUBCATEGORIES: Record<CatalogCategory, string[]> = {
  motos: ['Deportivas', 'Naked', 'Trail / Adventure', 'Custom', 'Scooter', 'Clásicas'],
  repuestos: [
    'Reloj Velocímetro',
    'Neumáticos',
    'Frenos',
    'Focos Traseros',
    'Focos Delanteros',
    'Empaquetaduras',
    'Cercha de Partida',
    'Bujias',
    'Baterias'
  ],
  accesorios: ['Maletas', 'Cascos', 'Otros'],
  lubricantes: ['Aceites de Motor', 'Líquidos de Frenos', 'Refrigerantes', 'Grasas'],
};

export const CatalogSidebar: React.FC<CatalogSidebarProps> = ({
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  isOpen,
  onClose,
}) => {
  const navigate = useNavigate();
  const subcategories = SUBCATEGORIES[selectedCategory] || [];

  return (
    <>
      {/* Mobile Sidebar Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-40 lg:z-auto w-full max-w-xs lg:w-72 lg:relative lg:sticky lg:top-24 h-[calc(100vh-6rem)] lg:h-auto
          bg-[#140B06] border-r border-white/10 transform transition-transform duration-300 ease-in-out
          ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="p-4 lg:p-6 space-y-6 overflow-y-auto h-full">

          {/* Search Box */}
          <div className="space-y-2">
            <label className="block text-[10px] lg:text-[11px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-1">
              Buscar en Catálogo
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Modelo, referencia, pieza..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-3 py-2 text-xs text-white rounded-xs focus:outline-none font-mono placeholder:text-[#8a8aa3] pl-9"
              />
              <Icon name="search" size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8aa3]" />
              {searchQuery && (
                <button
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8a8aa3] hover:text-white"
                >
                  <Icon name="x" size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="border-t border-white/10 pt-4" />

          {/* Category Pills */}
          <div className="space-y-2">
            <label className="block text-[10px] lg:text-[11px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-3">
              Familia de Productos
            </label>
            {CATALOG_CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    onSelectCategory(cat.id);
                    onClose();
                  }}
                  className={`w-full flex items-center gap-2.5 lg:gap-3 px-3 py-2 lg:py-2.5 text-xs lg:text-sm font-semibold tracking-wider uppercase font-racing transition-all rounded-xs ${
                    isActive
                      ? 'bg-[#f05212] text-white shadow-[0_0_15px_rgba(240,82,18,0.5)] border border-[#ff6900]'
                      : 'bg-[#1d1d22] text-neutral-300 hover:text-white hover:bg-[#140B06] border border-white/10'
                  }`}
                >
                  <Icon name={cat.icon as any} size={14} />
                  <span className="flex-1 text-left">{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-white/10 pt-4" />

          {/* Subcategory Filters */}
          {subcategories.length > 0 && (
            <>
              <div className="space-y-2">
                <label className="block text-[10px] lg:text-[11px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-3">
                  Subcategorías
                </label>
                <div className="grid grid-cols-1 gap-1.5 max-h-40 lg:max-h-none overflow-y-auto">
                  {subcategories.map((sub, idx) => (
                    <label
                      key={idx}
                      className="flex items-center gap-2 cursor-pointer group"
                    >
                      <input
                        type="checkbox"
                        className="w-3.5 h-3.5 lg:w-4 lg:h-4 accent-[#f05212] border-white/20 bg-[#1d1d22] rounded-xs"
                      />
                      <span className="text-[11px] lg:text-xs text-neutral-300 group-hover:text-white transition-colors font-mono text-xs lg:text-sm">
                        {sub}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/10 pt-4" />
            </>
          )}

          {/* Sort Options */}
          <div className="space-y-2">
            <label className="block text-[10px] lg:text-[11px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-3">
              Ordenar por
            </label>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
              className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono appearance-none"
            >
              <option value="recent">Más Recientes</option>
              <option value="name-asc">Nombre A-Z</option>
              <option value="name-desc">Nombre Z-A</option>
            </select>
          </div>

          <div className="border-t border-white/10 pt-4" />

          {/* Quick Actions */}
          <div className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              fullWidth
              leftIcon={<Icon name="rotateCcw" size={12} />}
              onClick={() => {
                onSearchChange('');
                onSelectCategory('motos');
              }}
            >
              Restablecer Filtros
            </Button>
            <Button
              variant="primary"
              size="sm"
              fullWidth
              neonGlow
              leftIcon={<Icon name="wrench" size={12} />}
              onClick={() => {
                onSearchChange('');
                onClose();
                navigate('/repuestos');
              }}
            >
              Ver Todos los Repuestos
            </Button>
          </div>
        </div>

        {/* Mobile Close Button */}
        <div className="lg:hidden p-4 border-t border-white/10">
          <Button variant="ghost" size="sm" fullWidth onClick={onClose} className="text-xs">
            <Icon name="x" size={12} className="mr-2" />
            Cerrar Filtros
          </Button>
        </div>
      </aside>
    </>
  );
};