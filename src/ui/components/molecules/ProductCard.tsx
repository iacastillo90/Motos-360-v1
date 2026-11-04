import React from 'react';
import { Product, ProductCategory } from '../../../core/domain/models/Product';
import { useNavigate } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { Badge } from '../atoms/Badge';
import { Icon } from '../atoms/Icon';

export interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onCheckCompatibility?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
  onAddToCart,
  onCheckCompatibility,
}) => {
  const navigate = useNavigate();

  // Category specific accent visuals & icons
  const categoryConfig = {
    battery: {
      icon: 'battery' as const,
      color: '#f05212',
      tagColor: 'orange' as const,
      visualBadge: '12V AGM 180A CCA',
      accentGradient: 'from-orange-950/40 via-[#1d1d22] to-[#140B06]',
    },
    filter: {
      icon: 'flame' as const,
      color: '#ff6900',
      tagColor: 'competition' as const,
      visualBadge: '10µm SYNTHETIC MESH',
      accentGradient: 'from-red-950/40 via-[#1d1d22] to-[#140B06]',
    },
    chain: {
      icon: 'layers' as const,
      color: '#eab308',
      tagColor: 'orange' as const,
      visualBadge: '525 X-RING 9,800 LBS',
      accentGradient: 'from-amber-950/40 via-[#1d1d22] to-[#140B06]',
    },
    'spark-plug': {
      icon: 'zap' as const,
      color: '#f05212',
      tagColor: 'competition' as const,
      visualBadge: '0.6mm LASER IRIDIUM',
      accentGradient: 'from-orange-950/40 via-[#1d1d22] to-[#140B06]',
    },
  }[product.category];

  // Use product image if available, otherwise use placeholder
  const displayImage = product.imageUrl || '/assets/Placeholder.png';

  return (
    <div className="group relative flex flex-col justify-between bg-[#1d1d22] border border-white/10 hover:border-[#f05212]/60 rounded-sm transition-all duration-300 hover:shadow-[0_0_24px_rgba(240,82,18,0.22)] overflow-hidden">
      {/* Top subtle neon highlight line on hover */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f05212] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10" />

      {/* Product Hero Graphic Block - Now with REAL product photos */}
      <div
        className="relative h-56 bg-[#140B06] border-b border-white/5 cursor-pointer overflow-hidden"
        onClick={() => navigate(`/producto/${product.id}`, { replace: true })}
      >
        {/* Real product image */}
        <img
          src={displayImage}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />
        {/* Dark gradient overlay for text readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />

        {/* Top bar with SKU & Badge */}
        <div className="relative z-10 flex items-center justify-between gap-2 p-4">
          <span className="font-mono text-[11px] text-[#8a8aa3] tracking-widest uppercase">
            SKU: {product.sku}
          </span>
          {product.tag && (
            <Badge variant={categoryConfig.tagColor}>
              {product.tag}
            </Badge>
          )}
        </div>

        {/* Central area - Visual badge with product spec */}
        <div className="relative z-10 flex flex-col items-center justify-center my-auto transform group-hover:scale-105 transition-transform duration-300">
          <div className="w-16 h-16 rounded-sm bg-[#140B06]/80 border border-[#f05212]/30 group-hover:border-[#f05212] flex items-center justify-center text-[#ff6900] shadow-[0_0_15px_rgba(240,82,18,0.3)] group-hover:shadow-[0_0_25px_rgba(240,82,18,0.6)] transition-all">
            <Icon name={categoryConfig.icon} size={32} />
          </div>
          <span className="mt-3 font-mono text-[11px] font-bold text-[#ff6900] tracking-wider uppercase">
            {categoryConfig.visualBadge}
          </span>
        </div>

        {/* Bottom meta row inside image */}
        <div className="relative z-10 flex items-center justify-between text-xs text-[#8a8aa3] p-4">
          <span className="flex items-center gap-1 text-white">
            <Icon name="star" size={13} className="text-[#ff6900] fill-[#ff6900]" />
            <strong className="font-mono tabular-nums">{product.rating.toFixed(1)}</strong>
            <span className="text-[#8a8aa3]">({product.reviewsCount})</span>
          </span>
          <span className="font-mono text-[11px] text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
            {product.leadTime}
          </span>
        </div>
      </div>

      {/* Card Content & Details */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <div className="mb-2">
            <h3
              onClick={() => navigate(`/producto/${product.id}`, { replace: true }) }
              className="text-xl font-bold text-white tracking-wide uppercase font-racing cursor-pointer group-hover:text-[#ff6900] transition-colors line-clamp-1"
            >
              {product.name}
            </h3>
            <p className="text-xs text-[#8a8aa3] line-clamp-1 mt-0.5">
              {product.subtitle}
            </p>
          </div>

          <p className="text-xs text-neutral-300 line-clamp-2 mb-4 leading-relaxed">
            {product.description}
          </p>

          {/* Quick Specs Snippet */}
          <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#140B06] border border-white/5 rounded-xs mb-4">
            {product.specs.slice(0, 2).map((s, idx) => (
              <div key={idx} className="overflow-hidden">
                <span className="block text-[10px] text-[#8a8aa3] uppercase font-mono tracking-wider truncate">
                  {s.label}
                </span>
                <span className="block text-xs font-semibold text-white truncate font-mono">
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Price & CTA Action Zone */}
        <div className="pt-3 border-t border-white/5">
          <div className="flex items-baseline justify-between mb-3.5">
            <div>
              <span className="text-xs text-[#8a8aa3] block font-mono">Precio Pista</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-racing text-white tabular-nums tracking-wide">
                  ${product.price.toLocaleString('es-CL')}
                </span>
                {product.originalPrice && (
                  <span className="text-xs text-[#8a8aa3] line-through tabular-nums font-mono">
                    ${product.originalPrice.toLocaleString('es-CL')}
                  </span>
                )}
              </div>
            </div>

            {onCheckCompatibility && (
              <button
                type="button"
                onClick={() => navigate(`/producto/${product.id}`, { replace: true })}
                className="text-[11px] text-[#ff6900] hover:text-white underline underline-offset-4 cursor-pointer font-medium"
              >
                Compatibilidad
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/producto/${product.id}`, { replace: true })}
              className="text-xs"
            >
              Ficha Técnica
            </Button>
            <Button
              variant="primary"
              size="sm"
              neonGlow
              leftIcon={<Icon name="shoppingBag" size={14} />}
              onClick={() => onAddToCart(product)}
              className="text-xs font-bold"
            >
              Añadir
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};