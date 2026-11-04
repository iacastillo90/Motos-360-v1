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
    <div className="min-h-screen bg-[#0f0f0f] text-white">
      {/* Product detail content - can be rendered inline or as modal trigger */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

        {/* Product Image Header */}
        <div className="mb-8">
          <img
            src={product.imageUrl || '/assets/Hero.jpeg'}
            alt={product.name}
            className="w-full h-64 object-cover rounded-lg mb-6 border border-white/10"
          />
          <div className="flex items-center gap-4">
            <span className="text-xs text-[#8a8aa3] uppercase tracking-wider font-mono">SKU: {product.sku}</span>
            <Badge variant="competition">FICHA DE HOMOLOGACIÓN</Badge>
          </div>
        </div>

        {/* Product Details */}
        <div className="grid max-w-2xl mx-auto">

          <h1 className="text-3xl sm:text-4xl font-extrabold uppercase font-racing tracking-tight text-white mb-4">
            {product.name}
          </h1>

          <p className="text-sm text-[#ff6900] font-mono mb-6">
            {product.subtitle}
          </p>

          {/* Price */}
          <div className="mb-6">
            <span className="text-xs text-[#8a8aa3] uppercase tracking-wider block mb-1">Precio Pista</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold font-racing text-white tabular-nums tracking-wide">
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
            <div className="mb-6">
              <Badge variant={product.category === 'battery' ? 'competition' : 'orange'} className="text-xs">
                {product.category}
              </Badge>
            </div>
          )}

          {/* Description */}
          <p className="text-neutral-300 leading-relaxed mb-8 line-clamp-3">
            {product.description}
          </p>

          {/* Key Features */}
          {product.features.length > 0 && (
            <div className="mb-8">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-3">
                Características Principales
              </h4>
              <div className="grid grid-cols-2 gap-3">
                {product.features.map((feat, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 p-2 bg-[#1d1d22] border border-white/5 rounded-xs"
                  >
                    <span className="text-[#f05212] shrink-0 mt-0.5">•</span>
                    <span className="text-xs text-neutral-200">{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Technical Specs */}
          {product.specs.length > 0 && (
            <div className="mb-8">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-3">
                Especificaciones Técnicas
              </h4>
              <div className="border border-white/10 rounded-xs overflow-hidden">
                <table className="w-full text-xs">
                  <tbody>
                    {product.specs.map((s, idx) => (
                      <tr
                        key={idx}
                        className={idx % 2 === 0 ? 'bg-[#1d1d22]/80' : 'bg-[#140B06]'}
                      >
                        <td className="py-2.5 px-4 font-mono text-[#8a8aa3] border-b border-white/5 w-1/3">
                          {s.label}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-white border-b border-white/5">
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
            <div className="mb-8">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-3">
                Motos Compatibles
              </h4>
              <div className="flex flex-wrap gap-2">
                {product.compatibility.map((c, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 bg-[#1d1d22] border border-white/10 text-xs text-neutral-300 font-mono rounded-xs"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-8 border-t border-white/10">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-xs font-mono text-[#8a8aa3] uppercase">Cantidad:</span>
              <div className="flex items-center border border-white/20 rounded-xs overflow-hidden bg-[#1d1d22]">
                <button
                  onClick={() => updateQuantity(product.id, 1)}
                  className="px-3 py-1 text-sm text-neutral-300 hover:text-white hover:bg-white/10"
                >
                  +
                </button>
                <span className="px-3 text-sm font-mono font-bold text-white">
                  1
                </span>
                <button
                  onClick={() => updateQuantity(product.id, -1)}
                  className="px-3 py-1 text-sm text-neutral-300 hover:text-white hover:bg-white/10"
                >
                  -
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" size="md" onClick={() => {} }>
                Ficha Técnica
              </Button>
              <Button
                variant="primary"
                size="md"
                neonGlow
                leftIcon={<Icon name="shoppingBag" size={16} />}
                onClick={() => addToCart(product)}
                className="font-racing uppercase tracking-wider text-sm flex-1 sm:flex-initial"
              >
                Añadir al Carrito (${product.price.toLocaleString('es-CL')})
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