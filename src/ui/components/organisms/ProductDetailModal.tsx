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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-3xl bg-[#140B06] border border-[#f05212]/50 text-white rounded-sm shadow-[0_0_50px_rgba(240,82,18,0.35)] z-10 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-6 bg-[#0f0f0f] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Badge variant="competition">FICHA DE HOMOLOGACIÓN</Badge>
            <span className="font-mono text-xs text-[#8a8aa3]">
              SKU: {product.sku}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white rounded hover:bg-white/10 transition-colors"
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold uppercase font-racing text-white tracking-wide">
                {product.name}
              </h2>
              <p className="text-sm text-[#ff6900] font-mono mt-1">
                {product.subtitle}
              </p>
            </div>
            <div className="text-right sm:shrink-0">
              <span className="text-3xl font-bold font-racing text-[#ff6900] block tabular-nums">
                €{product.price.toFixed(2)}
              </span>
              <span className="text-xs text-emerald-400 font-mono block">
                {product.leadTime}
              </span>
            </div>
          </div>

          <p className="text-sm text-neutral-300 leading-relaxed">
            {product.longDescription}
          </p>

          {/* Key Advantages */}
          <div>
            <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-2.5">
              Características de Competición
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {product.features.map((feat, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 p-2.5 bg-[#1d1d22] border border-white/5 rounded-xs"
                >
                  <Icon name="check" size={14} className="text-[#f05212] shrink-0 mt-0.5" />
                  <span className="text-xs text-neutral-200">{feat}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Technical Specifications Table */}
          <div>
            <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider mb-2.5">
              Especificaciones Técnicas Certificadas
            </h4>
            <div className="border border-white/10 rounded-xs overflow-hidden">
              <table className="w-full text-xs">
                <tbody>
                  {product.specs.map((s, idx) => (
                    <tr
                      key={idx}
                      className={idx % 2 === 0 ? 'bg-[#1d1d22]/80' : 'bg-[#140B06]'}
                    >
                      <td className="py-2.5 px-4 font-mono text-[#8a8aa3] border-b border-white/5 w-1/2">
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

          {/* Compatibility list */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-mono uppercase text-[#8a8aa3] tracking-wider">
                Motos y Aplicaciones Compatibles
              </h4>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCompatibility(product);
                }}
                className="text-xs text-[#ff6900] hover:text-white underline"
              >
                Comprobar mi moto
              </button>
            </div>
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
        </div>

        {/* Modal Actions Footer */}
        <div className="p-5 bg-[#0f0f0f] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-[#8a8aa3] uppercase">Cantidad:</span>
            <div className="flex items-center border border-white/20 rounded-xs overflow-hidden bg-[#1d1d22]">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="px-3 py-1 text-sm text-neutral-300 hover:text-white hover:bg-white/10"
              >
                -
              </button>
              <span className="px-3 text-sm font-mono font-bold text-white">
                {quantity}
              </span>
              <button
                onClick={() => setQuantity(quantity + 1)}
                className="px-3 py-1 text-sm text-neutral-300 hover:text-white hover:bg-white/10"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <Button variant="outline" size="md" onClick={onClose}>
              Cerrar
            </Button>
            <Button
              variant="primary"
              size="md"
              neonGlow
              leftIcon={<Icon name="shoppingBag" size={16} />}
              onClick={handleAdd}
              className="font-racing uppercase tracking-wider text-sm flex-1 sm:flex-initial"
            >
              Añadir al Carrito (€{(product.price * quantity).toFixed(2)})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
