import React, { useState } from 'react';
import { useProducts } from '../../core/application/useProducts';
import { Product } from '../../core/domain/models/Product';
import { PageLayout } from '../components/templates/PageLayout';
import { HeroSection } from '../components/organisms/HeroSection';
import { TechSpecsSection } from '../components/organisms/TechSpecsSection';
import { ProductGrid } from '../components/organisms/ProductGrid';
import { TestimonialsSection } from '../components/organisms/TestimonialsSection';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import {
  BenefitsStrip, CategoryTicker, CategoryBento, MotoShowroom, WeeklyDeals,
  WholesaleSection, BrandsStrip, HowToBuy, VisitUs,
} from '../components/home/HomeSections';

export const HomePage: React.FC = () => {
  const {
    filteredProducts,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    selectedProduct,
    setSelectedProduct,
    addToCart,
    isCompatibilityModalOpen,
    setIsCompatibilityModalOpen,
  } = useProducts();

  const navigate = useNavigate();

  const [compatibilityTargetProduct, setCompatibilityTargetProduct] = useState<Product | null>(null);

  const handleOpenCompatibility = (product?: Product) => {
    setCompatibilityTargetProduct(product || null);
    setIsCompatibilityModalOpen(true);
  };

  const handleExploreCatalog = () => {
    navigate('/catalog');
  };

  const navigateToProductDetail = (productId: string) => {
    navigate(`/producto/${productId}`, { replace: true });
  };

  return (
    <PageLayout>
      <HeroSection
        onExploreCatalog={handleExploreCatalog}
        onOpenCompatibility={() => handleOpenCompatibility()}
      />
      <BenefitsStrip />
      <CategoryTicker />
      <CategoryBento />
      <MotoShowroom />
      <ProductGrid
        products={filteredProducts}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectProduct={(p) => {
          setSelectedProduct(p);
          navigateToProductDetail(p.id);
        }}
        onAddToCart={(p) => addToCart(p, 1)}
        onOpenCompatibility={(p) => handleOpenCompatibility(p)}
      />
      <WeeklyDeals />
      <TechSpecsSection />
      <WholesaleSection />
      <BrandsStrip />
      <section className="py-20 bg-[#0f0f0f] relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-4">
            <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
            <span>CATÁLOGO COMPLETO</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing mb-6">
            EXPLORA TODO EL <span className="text-[#f05212]">CATÁLOGO</span>
          </h2>
          <p className="text-sm sm:text-base text-[#8a8aa3] max-w-2xl mx-auto mb-10">
            Motos, repuestos, motor, lubricantes y accesorios en un solo lugar.
            Filtra por familia, busca por tu modelo y revisa la ficha técnica antes de comprar.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button
              variant="primary"
              size="lg"
              neonGlow
              rightIcon={<Icon name="arrowRight" size={18} />}
              onClick={() => navigate('/catalog')}
              className="font-racing uppercase tracking-wider text-lg px-8 py-4"
            >
              Ver Catálogo Completo
            </Button>
            <Button
              variant="outline"
              size="lg"
              leftIcon={<Icon name="wrench" size={18} />}
              onClick={() => handleOpenCompatibility()}
              className="font-racing uppercase tracking-wider text-lg px-6 py-4 bg-black/60 backdrop-blur-md border border-white/20 hover:border-[#ff6900]/60 shadow-lg text-white"
            >
              Buscar por Mi Moto
            </Button>
          </div>
        </div>
      </section>
      <HowToBuy />
      <TestimonialsSection />
      <VisitUs />
    </PageLayout>
  );
};