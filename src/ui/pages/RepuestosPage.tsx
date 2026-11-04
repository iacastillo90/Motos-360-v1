import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CatalogCategory, getCatalogItems } from '../../core/domain/models/Catalog';
import { Icon } from '../components/atoms/Icon';
import { Button } from '../components/atoms/Button';
import { CatalogSidebar } from '../components/organisms/CatalogSidebar';
import { PageLayout } from '../components/templates/PageLayout';

export const RepuestosPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name-asc' | 'name-desc'>('recent');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const category: CatalogCategory = 'repuestos';
  const [selectedCategory, setSelectedCategory] = useState<CatalogCategory>('repuestos');

  const items = useMemo(() => {
    let result = getCatalogItems(category);

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((item) =>
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query)
      );
    }

    switch (sortBy) {
      case 'name-asc':
        result = [...result].sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'name-desc':
        result = [...result].sort((a, b) => b.name.localeCompare(a.name));
        break;
    }

    return result;
  }, [searchQuery, sortBy]);

  return (
    <PageLayout>
      {/* Catalog Grid with Sidebar - SIN HERO */}
      <section className="py-12 md:py-20 bg-[#0f0f0f]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row gap-8">
          {/* Sidebar */}
          <CatalogSidebar
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />

          {/* Main Grid Area */}
          <div className="flex-1 min-w-0">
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
              <span className="text-[10px] font-mono text-[#8a8aa3]">
                {items.length} productos
              </span>
            </div>

            <div className="mb-10">
              <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
                <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
                <span>RESULTADOS DE BUSQUEDA</span>
              </div>
              <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
                REPUESTOS <span className="text-[#f05212]">Y ACCESORIOS</span>
              </h2>
              <p className="text-sm text-[#8a8aa3] max-w-xl mt-2">
                Componentes esenciales probados en circuito para mantener tu moto en optimas condiciones.
              </p>
            </div>

            {/* Search Bar */}
            <div className="w-full md:w-96 mb-8">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Buscar por referencia, modelo o pieza..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#140B06] border border-white/15 focus:border-[#f05212] text-xs text-white pl-9 pr-4 py-2.5 rounded-xs placeholder:text-[#8a8aa3] focus:outline-none font-mono"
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

            {/* Products Grid */}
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
                      <span className="px-2.5 py-1 bg-[#f05212] text-white text-[10px] font-bold font-mono uppercase tracking-wider rounded-xs">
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
          </div>
        </div>
      </section>
    </PageLayout>
  );
};