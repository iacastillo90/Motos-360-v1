import React, { ReactNode } from 'react';
import { Navbar } from '../organisms/Navbar';
import { Footer } from '../organisms/Footer';
import { TopBars } from '../home/TopBars';
import { FloatingContact } from '../home/HomeSections';
import { CartDrawer } from '../molecules/CartDrawer';
import { Toast } from '../molecules/Toast';
import { CompatibilityModal } from '../organisms/CompatibilityModal';
import { ProductDetailModal } from '../organisms/ProductDetailModal';
import { useProducts } from '../../../core/application/useProducts';

export interface PageLayoutProps {
  children: ReactNode;
  /** Optional cart state props for pages that need cart integration */
  showCart?: boolean;
  showModals?: boolean;
  /** Additional className for custom styling */
  className?: string;
}

export const PageLayout: React.FC<PageLayoutProps> = ({
  children,
  showCart = true,
  showModals = true,
  className = '',
}) => {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartTotal,
    cartCount,
    selectedProduct,
    setSelectedProduct,
    isCompatibilityModalOpen,
    setIsCompatibilityModalOpen,
  } = useProducts();

  const handleOpenCompatibility = () => {
    setIsCompatibilityModalOpen(true);
  };

  return (
    <div className={`min-h-screen bg-[#0f0f0f] text-white flex flex-col selection:bg-[#f05212] selection:text-white overflow-x-hidden ${className}`}>
      <TopBars />
      {/* Shared Navbar - Consistent across all pages */}
      <Navbar
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenCompatibility={handleOpenCompatibility}
      />

      {/* Page Content */}
      <main className="flex-1 w-full min-w-0">
        {children}
      </main>

      {/* Shared Footer - Consistent across all pages */}
      <Footer />
      <FloatingContact />

      <Toast />

      {/* Shared Modals & Drawers - Only render when needed */}
      {showCart && (
        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          items={cart}
          onUpdateQuantity={updateQuantity}
          onRemoveItem={removeFromCart}
          onClearCart={clearCart}
          total={cartTotal}
        />
      )}

      {showModals && (
        <>
          <ProductDetailModal
            product={selectedProduct}
            onClose={() => setSelectedProduct(null)}
            onAddToCart={(p, qty) => addToCart(p, qty)}
            onOpenCompatibility={() => handleOpenCompatibility()}
          />

          <CompatibilityModal
            isOpen={isCompatibilityModalOpen}
            onClose={() => {
              setIsCompatibilityModalOpen(false);
            }}
            onAddToCart={(p) => addToCart(p, 1)}
          />
        </>
      )}
    </div>
  );
};

/* Alternative simpler layout for pages that don't need full e-commerce integration */
export interface SimplePageLayoutProps {
  children: ReactNode;
  showFooter?: boolean;
}

export const SimplePageLayout: React.FC<SimplePageLayoutProps> = ({
  children,
  showFooter = true,
}) => {
  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col selection:bg-[#f05212] selection:text-white">
      <Navbar
        cartCount={0}
        onOpenCart={() => {}}
        onOpenCompatibility={() => {}}
      />

      <main className="flex-1 w-full">
        {children}
      </main>

      {showFooter && <Footer />}
    </div>
  );
};