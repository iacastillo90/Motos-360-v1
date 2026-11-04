import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CatalogCategory, CatalogItem, CATALOG_CATEGORIES, getCatalogItems } from '../../../core/domain/models/Catalog';
import { Icon } from '../atoms/Icon';
import { Button } from '../atoms/Button';
import { CatalogSidebar } from './CatalogSidebar';

export interface CatalogGridProps {
  selectedCategory: CatalogCategory;
  onSelectCategory: (category: CatalogCategory) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortBy: 'recent' | 'name-asc' | 'name-desc';
  onSortChange: (sort: 'recent' | 'name-asc' | 'name-desc') => void;
}

export const CatalogGrid: React.FC<CatalogGridProps> = ({
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
}) => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const items = useMemo(() => {
    let result = getCatalogItems(selectedCategory);

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((item) =>
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.subcategory || '').toLowerCase().includes(query)
      );
    }

    // Sort
    switch (sortBy) {
      case 'name-asc':
        result = [...result].sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'name-desc':
        result = [...result].sort((a, b) => b.name.localeCompare(a.name));
        break;
      default:
        // recent - keep original order
        break;
    }

    return result;
  }, [selectedCategory, searchQuery, sortBy]);

  return (
    <div className="flex flex-col md:flex-row">
      {/* Sidebar */}
      <CatalogSidebar
        selectedCategory={selectedCategory}
        onSelectCategory={onSelectCategory}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        sortBy={sortBy}
        onSortChange={onSortChange}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Grid Area */}
      <div className="flex-1 md:ml-0 min-w-0">
        <section id="catalogo" className="py-12 md:py-20 bg-[#0f0f0f] relative overflow-hidden min-h-[calc(100vh-8rem)]">
          {/* Background ambient lighting */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#f05212]/5 rounded-full blur-3xl pointer-events-none" />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            {/* Mobile Toolbar */}
            <div className="md:hidden flex items-center justify-between gap-3 mb-6 pb-4 border-b border-white/10">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Icon name="filter" size={16} />}
                onClick={() => setSidebarOpen(true)}
                className="text-xs"
              >
                Filtros
              </Button>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-[#8a8aa3] hidden sm:block">
                  {items.length} productos
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => onSortChange(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
                  className="bg-[#1d1d22] border border-white/15 px-2 py-1 text-[10px] text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
                >
                  <option value="recent">Recientes</option>
                  <option value="name-asc">A-Z</option>
                  <option value="name-desc">Z-A</option>
                </select>
              </div>
            </div>

            {/* Desktop Header */}
            <div className="hidden md:block mb-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
                    <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
                    <span>CATÁLOGO DE PRODUCTOS</span>
                  </div>
                  <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
                    NUESTRO <span className="text-[#f05212]">CATÁLOGO</span>
                  </h2>
                  <p className="text-sm sm:text-base text-[#8a8aa3] max-w-xl mt-2">
                    Explora todas las familias de productos: repuestos, motos, accesorios, lubricantes y fluidos.
                    Usa los filtros laterales para refinar tu búsqueda.
                  </p>
                </div>

                {/* Search Bar */}
                <div className="w-full md:w-96">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Buscar por modelo, referencia o pieza (ej. KTM 890, YTX7A, X-Ring)..."
                      value={searchQuery}
                      onChange={(e) => onSearchChange(e.target.value)}
                      className="w-full bg-[#140B06] border border-white/15 focus:border-[#f05212] text-xs text-white pl-9 pr-4 py-2.5 rounded-xs placeholder:text-[#8a8aa3] focus:outline-none focus:shadow-[0_0_15px_rgba(240,82,18,0.25)] transition-all font-mono"
                    />
                    <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8aa3]" />
                    {searchQuery && (
                      <button
                        onClick={() => onSearchChange('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8a8aa3] hover:text-white"
                      >
                        <Icon name="x" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Category Quick Pills - Desktop */}
              <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6 scrollbar-none border-b border-white/10">
                {CATALOG_CATEGORIES.map((cat) => {
                  const isActive = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => onSelectCategory(cat.id)}
                      className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold tracking-wider uppercase font-racing transition-all whitespace-nowrap rounded-xs cursor-pointer ${
                        isActive
                          ? 'bg-[#f05212] text-white shadow-[0_0_15px_rgba(240,82,18,0.5)] border border-[#ff6900]'
                          : 'bg-[#140B06] text-neutral-300 hover:text-white hover:bg-[#1d1d22] border border-white/10'
                      }`}
                    >
                      <Icon name={cat.icon as any} size={14} />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Results Info Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 p-4 bg-[#140B06] border border-white/10 rounded-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <span className="text-xs font-mono text-[#8a8aa3]">
                  Mostrando <strong className="text-white">{items.length}</strong> productos en
                  <strong className="text-[#ff6900]">{CATALOG_CATEGORIES.find(c => c.id === selectedCategory)?.label || selectedCategory}</strong>
                </span>
                {searchQuery && (
                  <span className="px-2 py-0.5 bg-[#f05212]/20 border border-[#f05212]/40 text-[10px] font-mono text-[#ff6900] rounded-xs flex items-center gap-1">
                    Filtro: "{searchQuery}"
                    <button onClick={() => onSearchChange('')} className="hover:text-white">
                      <Icon name="x" size={10} />
                    </button>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[10px] font-mono text-[#8a8aa3] hidden sm:block">Orden:</label>
                <select
                  value={sortBy}
                  onChange={(e) => onSortChange(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
                  className="bg-[#1d1d22] border border-white/15 px-3 py-1.5 text-xs text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
                >
                  <option value="recent">Más Recientes</option>
                  <option value="name-asc">Nombre A-Z</option>
                  <option value="name-desc">Nombre Z-A</option>
                </select>
              </div>
            </div>

            {/* Product Grid */}
            {items.length === 0 ? (
              <div className="p-16 text-center bg-[#140B06] border border-white/10 rounded-sm">
                <Icon name="wrench" size={48} className="mx-auto text-[#f05212] mb-4" />
                <h3 className="text-xl font-bold font-racing uppercase text-white mb-2">
                  {searchQuery ? 'Sin resultados para tu búsqueda' : 'Sin productos en esta categoría'}
                </h3>
                <p className="text-xs text-[#8a8aa3] max-w-md mx-auto mb-6">
                  {searchQuery
                    ? 'Prueba con términos más genéricos o quita el filtro de búsqueda.'
                    : 'Prueba otra categoría o restablece los filtros para ver todo el catálogo.'}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onSearchChange('');
                    onSelectCategory('motos');
                  }}
                >
                  Restablecer Filtros
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {items.map((item) => (
                  <CatalogCard key={item.id} item={item} onClick={() => navigate(`/catalog/${item.category}/${item.id}`)} />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

interface CatalogCardProps {
  item: CatalogItem;
  onClick: () => void;
}

const CatalogCard: React.FC<CatalogCardProps> = ({ item, onClick }) => {
  return (
    <article
      className="group relative bg-[#1d1d22] border border-white/10 hover:border-[#f05212]/60 rounded-sm transition-all duration-300 hover:shadow-[0_0_24px_rgba(240,82,18,0.22)] overflow-hidden cursor-pointer"
      onClick={onClick}
    >
      {/* Top neon highlight line on hover */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f05212] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10" />

      {/* Image block */}
      <div className="relative h-56 overflow-hidden bg-[#140B06] border-b border-white/5">
        <img
          src={item.imageUrl}
          alt={item.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />

        {/* Category badge */}
        <span className="absolute top-3 left-3 text-[10px] font-mono font-bold uppercase tracking-wider text-white bg-black/60 backdrop-blur-sm px-2 py-1 rounded-xs border border-white/15">
          {item.category}
        </span>

        {/* Quick view indicator */}
        <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <span className="px-2.5 py-1 bg-[#f05212] text-white text-[10px] font-bold font-mono uppercase tracking-wider rounded-xs shadow-[0_0_10px_rgba(240,82,18,0.5)]">
            Ver Detalle
          </span>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-4">
        <h3 className="text-base font-bold text-white tracking-wide uppercase font-racing group-hover:text-[#ff6900] transition-colors line-clamp-1">
          {item.name}
        </h3>
        {item.subcategory && (
          <p className="text-xs text-[#8a8aa3] mt-1 font-mono uppercase tracking-wider">
            {item.subcategory}
          </p>
        )}
      </div>
    </article>
  );
};