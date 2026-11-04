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
      <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col">
        <main className="flex-1 w-full flex flex-col md:flex-row">
          {/* Sidebar */}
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
          <div className="flex-1 md:ml-0 min-w-0">
            <section className="py-12 md:py-20 bg-[#0f0f0f] relative overflow-hidden min-h-[calc(100vh-8rem)]">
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
                <div className="hidden md:block mb-10">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
                        <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
                        <span>CATÁLOGO OFICIAL DE PIEZAS</span>
                      </div>
                      <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
                        {CATALOG_CATEGORIES.find(c => c.id === selectedCategory)?.label || 'CATÁLOGO'}
                        {resolvedSubcategory && resolvedSubcategory !== '' ? ` - ${formatSubcategoryName(resolvedSubcategory)}` : ''}
                      </h2>
                      <p className="text-sm sm:text:base text-[#8a8aa3] max-w-xl mt-2">
                        {resolvedSubcategory
                          ? `Productos especializados en ${formatSubcategoryName(resolvedSubcategory)} con fotos reales de almacén.`
                          : 'Explora la categoría seleccionada con especificaciones técnicas, compatibilidad de modelos y fotos reales de almacén.'
                        }
                      </p>
                    </div>

                    {/* Search Bar */}
                    <div className="w-full md:w-96">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Buscar pieza, referencia o modelo..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-[#140B06] border border-white/15 focus:border-[#f05212] text-xs text-white pl-9 pr-4 py-2.5 rounded-xs placeholder:text-[#8a8aa3] focus:outline-none focus:shadow-[0_0_15px_rgba(240,82,18,0.25)] transition-all font-mono"
                        />
                        <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8aa3]" />
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8a8aa3] hover:text-white"
                          >
                            <Icon name="x" size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Category Quick Pills */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6 scrollbar-none border-b border-white/10">
                    {CATALOG_CATEGORIES.map((cat) => {
                      const isActive = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => handleCategorySelect(cat.id)}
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
                      <strong className="text-[#ff6900] ml-1">{CATALOG_CATEGORIES.find(c => c.id === selectedCategory)?.label}</strong>
                    </span>
                    {searchQuery && (
                      <span className="px-2 py-0.5 bg-[#f05212]/20 border border-[#f05212]/40 text-[10px] font-mono text-[#ff6900] rounded-xs flex items-center gap-1">
                        Filtro: "{searchQuery}"
                        <button onClick={() => setSearchQuery('')}>
                          <Icon name="x" size={10} />
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[10px] font-mono text-[#8a8aa3] hidden sm:block">Orden:</label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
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
                      Sin resultados para esta selección
                    </h3>
                    <p className="text-xs text-[#8a8aa3] max-w-md mx-auto mb-6">
                      Prueba a limpiar la búsqueda o selecciona otra categoría en el menú lateral.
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {items.map((item) => (
                      <article
                        key={item.id}
                        className="group relative bg-[#1d1d22] border border-white/10 hover:border-[#f05212]/60 rounded-sm transition-all duration-300 hover:shadow-[0_0_24px_rgba(240,82,18,0.22)] overflow-hidden cursor-pointer"
                        onClick={() => navigate(`/catalog/${item.category}/${item.id}`)}
                      >
                        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f05212] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10" />

                        <div className="relative h-56 overflow-hidden bg-[#140B06] border-b border-white/5">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />

                          <span className="absolute top-3 left-3 text-[10px] font-mono font-bold uppercase tracking-wider text-white bg-black/60 backdrop-blur-sm px-2 py-1 rounded-xs border border-white/15">
                            {item.category}
                          </span>

                          <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <span className="px-2.5 py-1 bg-[#f05212] text-white text-[10px] font-bold font-mono uppercase tracking-wider rounded-xs shadow-[0_0_10px_rgba(240,82,18,0.5)]">
                              Ver Detalle
                            </span>
                          </div>
                        </div>

                        <div className="p-4">
                          <h3 className="text-base font-bold text-white tracking-wide uppercase font-racing group-hover:text-[#ff6900] transition-colors line-clamp-1">
                            {item.name}
                          </h3>
                          <p className="text-xs text-[#8a8aa3] mt-1 font-mono uppercase tracking-wider">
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