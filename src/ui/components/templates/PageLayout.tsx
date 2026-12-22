import React, { ReactNode } from 'react';
import { Navbar } from '../organisms/Navbar';
import { Footer } from '../organisms/Footer';
import { TopBars } from '../home/TopBars';
import { FloatingContact } from '../home/HomeSections';
import { CartDrawer } from '../molecules/CartDrawer';
import { Toast } from '../molecules/Toast';
import { WhatsAppSelector } from '../molecules/WhatsAppSelector';
import { useProducts } from '../../../core/application/useProducts';
import { usePageMeta, type PageMeta } from '../../hooks/usePageMeta';
import { FUNCIONES } from '../../../config/site';

export interface PageLayoutProps extends PageMeta {
  children: ReactNode;
  /** Muestra el carrito lateral (por defecto sí) */
  showCart?: boolean;
  className?: string;
}

/** Plantilla común de las páginas públicas: barras superiores, menú, footer, carrito y avisos. */
export const PageLayout: React.FC<PageLayoutProps> = ({ children, showCart = true, className = '', title, description, noindex }) => {
  usePageMeta({ title, description, noindex });
  const {
    cartLines,
    isCartOpen,
    setIsCartOpen,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartTotal,
    cartCount,
    envio,
  } = useProducts();

  return (
    <div className={`min-h-screen bg-fondo text-texto flex flex-col selection:bg-marca selection:text-sobre-marca overflow-x-hidden ${className}`}>
      <TopBars />
      <Navbar cartCount={cartCount} onOpenCart={() => setIsCartOpen(true)} />

      <main className="flex-1 w-full min-w-0">{children}</main>

      <Footer />
      <FloatingContact />
      <WhatsAppSelector />
      <Toast />

      {FUNCIONES.tiendaOnline && showCart && (
        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          items={cartLines}
          onUpdateQuantity={updateQuantity}
          onRemoveItem={removeFromCart}
          onClearCart={clearCart}
          total={cartTotal}
          envio={envio}
        />
      )}
    </div>
  );
};
