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
    <section id="catalogo" className="py-12 sm:py-16 lg:py-20 bg-[#0f0f0f] relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] sm:w-[450px] sm:h-[450px] lg:w-[600px] lg:h-[600px] bg-[#f05212]/5 rounded-full blur-2xl lg:blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-12">
          <div>
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-[#f05212] rounded-xs" />
              <span>PRODUCTOS DESTACADOS 2026</span>
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
              CATÁLOGO DE <span className="text-[#f05212]">PRODUCTOS</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#8a8aa3] max-w-xs sm:max-w-md mt-2">
              Componentes racing probados en circuito: baterías AGM, filtros, cadenas X-Ring y bujías láser.
            </p>
          </div>

          {/* Quick Search Input */}
          <div className="w-full sm:w-auto">
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar producto..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full sm:w-64 bg-[#140B06] border border-white/15 focus:border-[#f05212] text-xs text-white pl-8 pr-4 py-2 rounded-xs placeholder:text-[#8a8aa3] focus:outline-none focus:shadow-[0_0_15px_rgba(240,82,18,0.25)] transition-all font-mono"
              />
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8a8aa3]">
                <Icon name="search" size={12} sm:size={14} />
              </span>
              {searchQuery && (
                <button
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8a8aa3] hover:text-white"
                >
                  <Icon name="x" size={10} sm:size={12} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Category Selector Tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none border-b border-white/10">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-semibold tracking-wider uppercase font-racing transition-all whitespace-nowrap rounded-xs cursor-pointer ${
                  isActive
                    ? 'bg-[#f05212] text-white shadow-[0_0_15px_rgba(240,82,18,0.5)] border border-[#ff6900]'
                    : 'bg-[#140B06] text-neutral-300 hover:text-white hover:bg-[#1d1d22] border border-white/10'
                }`}
              >
                <span className="truncate max-w-[70px] sm:max-w-none">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Product Cards Grid */}
        {products.length === 0 ? (
          <div className="p-8 sm:p-12 text-center bg-[#140B06] border border-white/10 rounded-sm">
            <Icon name="wrench" size={24} sm:size={28} className="mx-auto text-[#f05212] mb-3" />
            <h3 className="text-lg sm:text-xl font-bold font-racing uppercase text-white mb-2">
              No se encontraron piezas
            </h3>
            <p className="text-[10px] sm:text-xs text-[#8a8aa3] max-w-xs sm:max-w-md mx-auto mb-4">
              Prueba a buscar por modelo o restablece el filtro.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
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

        {/* Track Assistance Banner - Mobile stacked */}
        <div className="mt-10 sm:mt-12 p-4 sm:p-6 bg-gradient-to-r from-[#140B06] via-[#1d1d22] to-[#140B06] border border-[#f05212]/30 rounded-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 shadow-[0_0_20px_rgba(240,82,18,0.1)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-sm bg-[#f05212]/20 border border-[#f05212] flex items-center justify-center text-[#ff6900] shrink-0">
              <Icon name="phone" size={18} sm:size={24} />
            </div>
            <div>
              <h4 className="text-sm sm:text-lg font-bold uppercase font-racing text-white">
                ¿Dudas con la compatibilidad?
              </h4>
              <p className="text-[10px] sm:text-xs text-neutral-300">
                Verificamos tu ficha técnica en menos de 10 minutos.
              </p>
            </div>
          </div>
          <Button
            variant="neon"
            size="sm"
            onClick={() => onOpenCompatibility()}
            leftIcon={<Icon name="wrench" size={12} sm:size={14} />}
            className="font-racing uppercase tracking-wider text-[10px] sm:text-sm w-full sm:w-auto"
          >
            Comprobar Moto
          </Button>
        </div>
      </div>
    </section>
  );
};