import React, { useEffect } from 'react';
import { ProductDetailModal } from '../components/organisms/ProductDetailModal';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useProducts } from '../../core/application/useProducts';
import { Product } from '../../core/domain/models/Product';
import { Badge } from '../components/atoms/Badge';

export interface ProductDetailPageProps {
  /** Optional product ID from URL params or initial props */
  productId?: string;
  /** Optional initial product data if not fetched from URL */
  initialProduct?: Product;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  productId: initialProductId,
  initialProduct,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: urlProductId } = useParams<{ id: string }>();

  // Get products from hook
  const {
    products,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    selectedProduct,
    setSelectedProduct,
    cart,
    isCartOpen,
    setIsCartOpen,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartTotal,
    cartCount,
    compatibilityBike,
    setCompatibilityBike,
    isCompatibilityModalOpen,
    setIsCompatibilityModalOpen,
  } = useProducts();

  // Determine which product to display
  // Priority: URL param > initial prop > first matching product
  const productFromUrl = urlProductId
    ? products.find((p) => p.id === urlProductId) || null
    : null;

  const product = initialProduct || productFromUrl || (products.length > 0 ? products[0] : null);

  // Handle navigation from URL param
  useEffect(() => {
    if (urlProductId && !initialProduct && selectedProduct?.id !== urlProductId) {
      // Navigate to a product detail route with the ID
      navigate(`/producto/${urlProductId}`, { replace: true });
    }
  }, [urlProductId, initialProduct, selectedProduct?.id, navigate]);

  // Update selected product state when product changes
  useEffect(() => {
    if (product) {
      setSelectedProduct(product);
    }
  }, [product, setSelectedProduct]);

  if (!product) {
    return null;
  }

  // Open compatibility modal
  const handleOpenCompatibility = () => {
    setIsCompatibilityModalOpen(true);
    setCompatibilityBike(product.compatibility?.[0] || '');
  };

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white overflow-x-hidden">
      {/* Product detail content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-12">

        {/* Product Image Header */}
        <div className="mb-6 sm:mb-8">
          <img
            src={product.imageUrl || '/assets/Hero.jpeg'}
            alt={product.name}
            className="w-full h-64 sm:h-72 lg:h-80 object-cover rounded-lg mb-4 sm:mb-6 border border-white/10"
          />
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-[10px] sm:text-xs text-[#8a8aa3] uppercase tracking-wider font-mono">SKU: {product.sku}</span>
            <Badge variant="competition" className="text-[9px] sm:text-[10px]">FICHA HOMO</Badge>
          </div>
        </div>

        {/* Product Details */}
        <div className="grid max-w-3xl mx-auto">

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold uppercase font-racing text-white tracking-tight mb-3 sm:mb-4">
            {product.name}
          </h1>

          <p className="text-sm text-[#ff6900] font-mono mb-4 sm:mb-6">
            {product.subtitle}
          </p>

          {/* Price */}
          <div className="mb-4 sm:mb-6">
            <span className="text-[10px] sm:text-xs uppercase tracking-wider block mb-1">Precio Pista</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl lg:text-4xl font-bold font-racing text-white tabular-nums tracking-wide">
                ${product.price.toLocaleString('es-CL')}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-[#8a8aa3] line-through tabular-nums font-mono">
                  ${product.originalPrice.toLocaleString('es-CL')}
                </span>
              )}
            </div>
          </div>

          {/* Category Tag */}
          {product.category && (
            <div className="mb-4 sm:mb-6">
              <Badge variant={product.category === 'battery' ? 'competition' : 'orange'} className="text-xs">
                {product.category}
              </Badge>
            </div>
          )}

          {/* Description */}
          <p className="text-neutral-300 leading-relaxed mb-6 sm:mb-8 text-xs sm:text-sm">
            {product.description}
          </p>

          {/* Key Features - Mobile responsive grid */}
          {product.features.length > 0 && (
            <div className="mb-6 sm:mb-8">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-2.5">
                Características
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {product.features.map((feat, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-1.5 p-1.5 bg-[#1d1d22] border border-white/5 rounded-xs"
                  >
                    <span className="text-[#f05212] shrink-0 mt-0.5">•</span>
                    <span className="text-[10px] sm:text-xs text-neutral-200">{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Technical Specs - Responsive table */}
          {product.specs.length > 0 && (
            <div className="mb-6 sm:mb-8">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-2.5">
                Especificaciones Técnicas
              </h4>
              <div className="border border-white/10 rounded-xs overflow-hidden">
                <table className="w-full text-[10px] sm:text-xs">
                  <tbody>
                    {product.specs.map((s, idx) => (
                      <tr
                        key={idx}
                        className={idx % 2 === 0 ? 'bg-[#1d1d22]/80' : 'bg-[#140B06]'}
                      >
                        <td className="py-1.5 px-2.5 sm:px-3 font-mono text-[#8a8aa3] border-b border-white/5">
                          {s.label}
                        </td>
                        <td className="py-1.5 px-2.5 sm:px-3 font-mono font-semibold text-white border-b border-white/5">
                          {s.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Compatibility Info */}
          {product.compatibility.length > 0 && (
            <div className="mb-6 sm:mb-8">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-2.5">
                Motos Compatibles
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {product.compatibility.map((c, idx) => (
                  <span
                    key={idx}
                    className="px-1.5 py-0.5 bg-[#1d1d22] border border-white/10 text-[9px] sm:text-[10px] text-neutral-300 font-mono rounded-xs"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-4 sm:pt-6 border-t border-white/10">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="text-xs font-mono text-[#8a8aa3] uppercase">Cantidad:</span>
              <div className="flex items-center border border-white/20 rounded-xs overflow-hidden bg-[#1d1d22]">
                <button
                  onClick={() => updateQuantity(product.id, 1)}
                  className="px-2 py-0.5 text-sm text-neutral-300 hover:text-white hover:bg-white/10"
                >
                  -
                </button>
                <span className="px-2 text-sm font-mono font-bold text-white">
                  1
                </span>
                <button
                  onClick={() => updateQuantity(product.id, -1)}
                  className="px-2 py-0.5 text-sm text-neutral-300 hover:text-white hover:bg-white/10"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex gap-2 sm:gap-3">
              <Button variant="outline" size="sm" onClick={() => {} }>
                Ficha Técnica
              </Button>
              <Button
                variant="primary"
                size="sm"
                neonGlow
                leftIcon={<Icon name="shoppingBag" size={12} sm:size={14} />}
                onClick={() => addToCart(product)}
                className="font-racing uppercase tracking-wider text-xs sm:text-sm flex-1 sm:flex-initial w-full sm:w-auto"
              >
                Añadir Carrito
              </Button>
            </div>
          </div>
        </div>

        {/* Product Detail Modal */}
        <ProductDetailModal
          product={product}
          onClose={() => {}}
          onAddToCart={(p, qty) => addToCart(p, qty)}
          onOpenCompatibility={handleOpenCompatibility}
        />
      </div>
    </div>
  );
};