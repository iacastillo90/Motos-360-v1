import React from 'react';
import { Product, ProductCategory } from '../../../core/domain/models/Product';
import { ProductCard } from '../molecules/ProductCard';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';

export interface ProductGridProps {
  products: Product[];
  selectedCategory: ProductCategory;
  onSelectCategory: (category: ProductCategory) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenCompatibility: (product?: Product) => void;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onSelectProduct,
  onAddToCart,
  onOpenCompatibility,
}) => {
  const categories: { id: ProductCategory; label: string; icon: string }[] = [
    { id: 'all', label: 'Todos los Componentes', icon: 'zap' },
    { id: 'battery', label: 'Baterías Quick Starter', icon: 'battery' },
    { id: 'filter', label: 'Filtros de Aceite', icon: 'flame' },
    { id: 'chain', label: 'Cadenas de Transmisión', icon: 'layers' },
    { id: 'spark-plug', label: 'Bujías Sovkó Laser', icon: 'zap' },
  ];

  return (
    <section id="catalogo" className="py-20 bg-[#0f0f0f] relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#f05212]/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
              <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
              <span>PRODUCTOS DESTACADOS 2026</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
              CATÁLOGO DE <span className="text-[#f05212]">PRODUCTOS DESTACADOS</span>
            </h2>
            <p className="text-sm sm:text-base text-[#8a8aa3] max-w-xl mt-2">
              Nuestra selección de componentes racing probados en circuito: baterías AGM, filtros de alto flujo, cadenas X-Ring y bujías de encendido láser.
            </p>
          </div>

          {/* Quick Search Input */}
          <div className="w-full md:w-80">
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar producto (batería, filtro, cadena, bujía)..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full bg-[#140B06] border border-white/15 focus:border-[#f05212] text-xs text-white pl-9 pr-4 py-2.5 rounded-sm placeholder:text-[#8a8aa3] focus:outline-none focus:shadow-[0_0_15px_rgba(240,82,18,0.25)] transition-all font-mono"
              />
              <span className="absolute left-3 top-2.5 text-[#8a8aa3]">
                <Icon name="search" size={15} />
              </span>
              {searchQuery && (
                <button
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-2.5 text-[#8a8aa3] hover:text-white"
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Category Selector Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 scrollbar-none border-b border-white/10">
          {categories.map((cat) => {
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
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Product Cards Grid */}
        {products.length === 0 ? (
          <div className="p-12 text-center bg-[#140B06] border border-white/10 rounded-sm">
            <Icon name="wrench" size={32} className="mx-auto text-[#f05212] mb-3" />
            <h3 className="text-xl font-bold font-racing uppercase text-white mb-1">
              No se encontraron piezas para esta búsqueda
            </h3>
            <p className="text-xs text-[#8a8aa3] max-w-md mx-auto mb-4">
              Prueba a buscar por modelo genérico (ej. "KTM", "Yamaha") o restablece el filtro para ver todo el catálogo.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onSearchChange('');
                onSelectCategory('all');
              }}
            >
              Restablecer Filtros
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
                onAddToCart={onAddToCart}
                onCheckCompatibility={() => onOpenCompatibility(product)}
              />
            ))}
          </div>
        )}

        {/* Track Assistance Banner */}
        <div className="mt-12 p-6 bg-gradient-to-r from-[#140B06] via-[#1d1d22] to-[#140B06] border border-[#f05212]/30 rounded-sm flex flex-col md:flex-row items-center justify-between gap-6 shadow-[0_0_20px_rgba(240,82,18,0.1)]">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-sm bg-[#f05212]/20 border border-[#f05212] flex items-center justify-center text-[#ff6900] shrink-0">
              <Icon name="phone" size={24} />
            </div>
            <div>
              <h4 className="text-lg font-bold uppercase font-racing text-white">
                ¿Dudas con la compatibilidad o paso de tu cadena?
              </h4>
              <p className="text-xs text-neutral-300">
                Nuestros mecánicos de competición verifican tu ficha técnica en menos de 10 minutos.
              </p>
            </div>
          </div>
          <Button
            variant="neon"
            size="md"
            onClick={() => onOpenCompatibility()}
            leftIcon={<Icon name="wrench" size={16} />}
            className="font-racing uppercase tracking-wider text-sm"
          >
            Abrir Comprobador de Moto
          </Button>
        </div>
      </div>
    </section>
  );
};
