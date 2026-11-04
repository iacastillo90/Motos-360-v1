import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CatalogCategory, CatalogItem, CATALOG_CATEGORIES, getCatalogItems } from '../../core/domain/models/Catalog';
import { Icon } from '../components/atoms/Icon';
import { Button } from '../components/atoms/Button';
import { CatalogSidebar } from '../components/organisms/CatalogSidebar';
import { PageLayout } from '../components/templates/PageLayout';

// Helper to format subcategory slug to display name
const formatSubcategoryName = (slug: string): string => {
  const mapping: Record<string, string> = {
    'reloj-velocimetro': 'Reloj Velocímetro',
    'focos-dellianos': 'Focos Delanteros',
    'focos-traseros': 'Focos Traseros',
    'neumaticos': 'Neumáticos',
    'frenos': 'Frenos',
    'empaquetaduras': 'Empaquetaduras',
    'cercha-partida': 'Cercha de Partida',
    'bujias': 'Bujías',
    'baterias': 'Baterías',
    'aceites': 'Aceites de Motor',
    'liquidos': 'Líquidos de Frenos',
    'refrigerantes': 'Refrigerantes',
    'grasas': 'Grasas',
    'maletas': 'Maletas',
    'cascos': 'Cascos',
    'otros': 'Otros',
  };
  if (mapping[slug]) return mapping[slug];
  return slug.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
};

export const CatalogPage: React.FC = () => {
  const { category, subcategory } = useParams<{ category?: string; subcategory?: string }>();
  const navigate = useNavigate();

  // Get subcategory from route params (for dynamic routes)
  const resolvedSubcategory = subcategory ? subcategory.toLowerCase() : undefined;

  // Detect category from URL
  const selectedCategory: CatalogCategory = React.useMemo(() => {
    if (category && CATALOG_CATEGORIES.some(c => c.id === category)) return category as CatalogCategory;
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path.includes('/repuestos')) return 'repuestos';
      if (path.includes('/lubricantes')) return 'lubricantes';
      if (path.includes('/accesorios')) return 'accesorios';
      if (path.includes('/motos')) return 'motos';
    }
    return 'motos';
  }, [category]);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name-asc' | 'name-desc'>('recent');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const items = useMemo(() => {
    let result = getCatalogItems(selectedCategory);

    // First filter by subcategory if specified in URL
    if (resolvedSubcategory) {
      const subcategorySlug = resolvedSubcategory;
      result = result.filter((item) => {
        const itemSub = (item.subcategory || '').toLowerCase();

        // Direct match on subcategory slug
        if (itemSub === subcategorySlug) return true;

        return false;
      });

      // Fallback: if no exact subcategory match, just return items matching category
      if (result.length === 0) {
        result = getCatalogItems(selectedCategory);
      }
    }

    // Then filter by search query if specified
    if (searchQuery.trim() && !resolvedSubcategory) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((item) =>
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.subcategory || '').toLowerCase().includes(query) ||
        item.imageUrl.toLowerCase().includes(query)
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
        break;
    }

    return result;
  }, [selectedCategory, searchQuery, resolvedSubcategory, sortBy]);

  const handleCategorySelect = (cat: CatalogCategory) => {
    navigate(`/catalog/${cat}`);
  };

  return (
    <PageLayout>
      <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col overflow-x-hidden">
        <main className="flex-1 w-full flex flex-col lg:flex-row">
          {/* Sidebar - Mobile: overlay drawer, Desktop: sticky sidebar */}
          <CatalogSidebar
            selectedCategory={selectedCategory}
            onSelectCategory={handleCategorySelect}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />

          {/* Main Grid Area */}
          <div className="flex-1 lg:ml-0 min-w-0">
            <section className="py-12 lg:py-20 bg-[#0f0f0f] relative overflow-hidden min-h-[calc(100vh-6rem)]">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] sm:w-[450px] sm:h-[450px] lg:w-[600px] lg:h-[600px] bg-[#f05212]/5 rounded-full blur-2xl lg:blur-3xl pointer-events-none" />

              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                {/* Mobile Toolbar */}
                <div className="lg:hidden flex items-center justify-between gap-3 mb-6 pb-4 border-b border-white/10">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Icon name="filter" size={14} />}
                    onClick={() => setSidebarOpen(true)}
                    className="text-xs"
                  >
                    Filtros
                  </Button>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-[#8a8aa3]">
                      {items.length} productos
                    </span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="bg-[#1d1d22] border border-white/15 px-2 py-1 text-[10px] text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
                    >
                      <option value="recent">Recientes</option>
                      <option value="name-asc">A-Z</option>
                      <option value="name-desc">Z-A</option>
                    </select>
                  </div>
                </div>

                {/* Desktop Header */}
                <div className="hidden lg:block mb-10">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 lg:gap-6 mb-8">
                    <div>
                      <div className="flex items-center gap-2 text-[10px] lg:text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
                        <span className="w-1.5 h-1.5 lg:w-2 lg:h-2 bg-[#f05212] rounded-xs" />
                        <span>CATÁLOGO OFICIAL DE PIEZAS</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
                        {CATALOG_CATEGORIES.find(c => c.id === selectedCategory)?.label || 'CATÁLOGO'}
                        {resolvedSubcategory && resolvedSubcategory !== '' ? ` - ${formatSubcategoryName(resolvedSubcategory)}` : ''}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#8a8aa3] max-w-xs sm:max-w-md mt-2">
                        {resolvedSubcategory
                          ? `Productos especializados en ${formatSubcategoryName(resolvedSubcategory)} con fotos reales de almacén.`
                          : 'Explora la categoría con especificaciones técnicas, compatibilidad de modelos y fotos reales.'
                        }
                      </p>
                    </div>

                    {/* Search Bar */}
                    <div className="w-full lg:w-[384px]">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Buscar pieza, referencia o modelo..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-[#140B06] border border-white/15 focus:border-[#f05212] text-xs text-white pl-8 pr-4 py-2 rounded-xs placeholder:text-[#8a8aa3] focus:outline-none focus:shadow-[0_0_15px_rgba(240,82,18,0.25)] transition-all font-mono"
                        />
                        <Icon name="search" size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8a8aa3]" />
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8a8aa3] hover:text-white"
                          >
                            <Icon name="x" size={10} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Category Quick Pills */}
                  <div className="flex items-center gap-1.5 lg:gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none border-b border-white/10">
                    {CATALOG_CATEGORIES.map((cat) => {
                      const isActive = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => handleCategorySelect(cat.id)}
                          className={`flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3 py-1 lg:py-1.5 text-[10px] lg:text-xs font-semibold tracking-wider uppercase font-racing transition-all whitespace-nowrap rounded-xs cursor-pointer ${
                            isActive
                              ? 'bg-[#f05212] text-white shadow-[0_0_15px_rgba(240,82,18,0.5)] border border-[#ff6900]'
                              : 'bg-[#140B06] text-neutral-300 hover:text-white hover:bg-[#1d1d22] border border-white/10'
                          }`}
                        >
                          <Icon name={cat.icon as any} size={12} className="lg:size-[14]" />
                          <span>{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Results Info Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 p-3 sm:p-4 bg-[#140B06] border border-white/10 rounded-xs">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-xs font-mono text-[#8a8aa3]">
                      Mostrando <strong className="text-white">{items.length}</strong> productos en
                      <strong className="text-[#ff6900] mx-1">{CATALOG_CATEGORIES.find(c => c.id === selectedCategory)?.label}</strong>
                    </span>
                    {searchQuery && (
                      <span className="px-1.5 py-0.5 bg-[#f05212]/20 border border-[#f05212]/40 text-[10px] font-mono text-[#ff6900] rounded-xs flex items-center gap-1">
                        Filtro: "{searchQuery}"
                        <button onClick={() => setSearchQuery('')}>
                          <Icon name="x" size={8} />
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[10px] font-mono text-[#8a8aa3] hidden sm:block">Orden:</label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="bg-[#1d1d22] border border-white/15 px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
                    >
                      <option value="recent">Más Recientes</option>
                      <option value="name-asc">Nombre A-Z</option>
                      <option value="name-desc">Nombre Z-A</option>
                    </select>
                  </div>
                </div>

                {/* Product Grid */}
                {items.length === 0 ? (
                  <div className="p-8 sm:p-12 text-center bg-[#140B06] border border-white/10 rounded-sm">
                    <Icon name="wrench" size={28} sm:size={32} className="mx-auto text-[#f05212] mb-3" />
                    <h3 className="text-lg sm:text-xl font-bold font-racing uppercase text-white mb-2">
                      Sin resultados para esta selección
                    </h3>
                    <p className="text-xs text-[#8a8aa3] max-w-xs sm:max-w-md mx-auto mb-4">
                      Prueba a limpiar la búsqueda o selecciona otra categoría.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearchQuery('');
                        handleCategorySelect('motos');
                      }}
                    >
                      Restablecer Filtros
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                    {items.map((item) => (
                      <article
                        key={item.id}
                        className="group relative bg-[#1d1d22] border border-white/10 hover:border-[#f05212]/60 rounded-sm transition-all duration-300 hover:shadow-[0_0_24px_rgba(240,82,18,0.22)] overflow-hidden cursor-pointer"
                        onClick={() => navigate(`/catalog/${item.category}/${item.id}`)}
                      >
                        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f05212] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10" />

                        <div className="relative h-44 sm:h-48 lg:h-56 overflow-hidden bg-[#140B06] border-b border-white/5">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />

                          <span className="absolute top-2.5 left-2.5 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider text-white bg-black/60 backdrop-blur-sm px-1.5 py-0.5 rounded-xs border border-white/15">
                            {item.category}
                          </span>

                          <div className="absolute bottom-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <span className="px-2 py-0.5 bg-[#f05212] text-white text-[9px] sm:text-[10px] font-bold font-mono uppercase tracking-wider rounded-xs shadow-[0_0_10px_rgba(240,82,18,0.5)]">
                              Ver Detalle
                            </span>
                          </div>
                        </div>

                        <div className="p-2.5 sm:p-3">
                          <h3 className="text-xs sm:text-sm font-bold text-white tracking-wide uppercase font-racing group-hover:text-[#ff6900] transition-colors line-clamp-1">
                            {item.name}
                          </h3>
                          <p className="text-[9px] sm:text-[10px] text-[#8a8aa3] mt-0.5 font-mono uppercase tracking-wider">
                            SKU-MOTO-{item.id}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </PageLayout>
  );
};