import React, { useState } from 'react';
import { Product } from '../../../core/domain/models/Product';
import { Button } from '../atoms/Button';
import { Badge } from '../atoms/Badge';
import { Icon } from '../atoms/Icon';

export interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onOpenCompatibility: (product: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToCart,
  onOpenCompatibility,
}) => {
  const [quantity, setQuantity] = useState(1);

  if (!product) return null;

  const handleAdd = () => {
    onAddToCart(product, quantity);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog - Responsive */}
      <div className="relative w-full max-w-full sm:max-w-3xl bg-[#140B06] border border-[#f05212]/50 text-white rounded-sm shadow-[0_0_50px_rgba(240,82,18,0.35)] z-10 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-3 sm:p-4 bg-[#0f0f0f] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="competition" className="text-[9px] sm:text-[10px]">FICHA HOMO</Badge>
            <span className="font-mono text-[9px] sm:text-xs text-[#8a8aa3]">
              SKU: {product.sku}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-0.5 sm:p-1 text-neutral-400 hover:text-white rounded hover:bg-white/10 transition-colors"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-3 sm:p-4 md:p-5 overflow-y-auto flex-1 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h2 className="text-lg sm:text-xl md:text-2xl font-extrabold uppercase font-racing text-white tracking-wide">
                {product.name}
              </h2>
              <p className="text-[10px] sm:text-xs text-[#ff6900] font-mono mt-0.5">
                {product.subtitle}
              </p>
            </div>
            <div className="text-left lg:text-right lg:shrink-0">
              <span className="text-xl sm:text-2xl md:text-3xl font-bold font-racing text-[#ff6900] block tabular-nums">
                €{product.price.toFixed(2)}
              </span>
              <span className="text-[9px] sm:text-[10px] text-emerald-400 font-mono block">
                {product.leadTime}
              </span>
            </div>
          </div>

          <p className="text-[10px] sm:text-xs text-neutral-300 leading-relaxed">
            {product.longDescription}
          </p>

          {/* Key Advantages */}
          <div>
            <h4 className="text-[9px] sm:text-[10px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-2">
              Características
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {product.features.map((feat, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-1.5 p-1.5 bg-[#1d1d22] border border-white/5 rounded-xs"
                >
                  <Icon name="check" size={10} sm:size={12} className="text-[#f05212] shrink-0 mt-0.5" />
                  <span className="text-[9px] sm:text-[10px] text-neutral-200">{feat}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Technical Specifications Table - Mobile friendly */}
          <div>
            <h4 className="text-[9px] sm:text-[10px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-2">
              Especificaciones
            </h4>
            <div className="border border-white/10 rounded-xs overflow-hidden">
              <table className="w-full text-[9px] sm:text-[10px]">
                <tbody>
                  {product.specs.map((s, idx) => (
                    <tr
                      key={idx}
                      className={idx % 2 === 0 ? 'bg-[#1d1d22]/80' : 'bg-[#140B06]'}
                    >
                      <td className="py-1.5 px-2 sm:px-3 font-mono text-[#8a8aa3] border-b border-white/5">
                        {s.label}
                      </td>
                      <td className="py-1.5 px-2 sm:px-3 font-mono font-semibold text-white border-b border-white/5">
                        {s.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Compatibility list */}
          {product.compatibility.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h4 className="text-[9px] sm:text-[10px] font-mono uppercase text-[#8a8aa3] tracking-wider">
                  Compatibilidad
                </h4>
                <button
                  type="button"
                  onClick={() => onOpenCompatibility(product)}
                  className="text-[9px] sm:text-[10px] text-[#ff6900] hover:text-white underline"
                >
                  Comprobar
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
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
        </div>

        {/* Modal Actions Footer */}
        <div className="p-3 sm:p-4 bg-[#0f0f0f] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-[10px] font-mono text-[#8a8aa3] uppercase">Cant:</span>
            <div className="flex items-center border border-white/20 rounded-xs overflow-hidden bg-[#1d1d22]">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="px-1.5 py-0.5 text-xs text-neutral-300 hover:text-white hover:bg-white/10"
              >
                -
              </button>
              <span className="px-1.5 text-xs font-mono font-bold text-white">
                {quantity}
              </span>
              <button
                onClick={() => setQuantity(quantity + 1)}
                className="px-1.5 py-0.5 text-xs text-neutral-300 hover:text-white hover:bg-white/10"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs w-full sm:w-auto">
              Cerrar
            </Button>
            <Button
              variant="primary"
              size="sm"
              neonGlow
              leftIcon={<Icon name="shoppingBag" size={12} sm:size={14} />}
              onClick={handleAdd}
              className="font-racing uppercase tracking-wider text-xs sm:text-sm flex-1 sm:flex-initial w-full sm:w-auto"
            >
              Añadir €{product.price.toFixed(2)}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};