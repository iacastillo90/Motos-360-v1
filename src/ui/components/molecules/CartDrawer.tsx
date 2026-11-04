import React, { useState } from 'react';
import { CartItem } from '../../../core/application/useProducts';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';

export interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (id: string, q: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  total: number;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  total,
}) => {
  const [orderSent, setOrderSent] = useState(false);
  const [workshopName, setWorkshopName] = useState('');
  const [phone, setPhone] = useState('');

  if (!isOpen) return null;

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setOrderSent(true);
    setTimeout(() => {
      onClearCart();
      setTimeout(() => {
        setOrderSent(false);
        onClose();
      }, 2500);
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="relative w-full max-w-md bg-[#140B06] border-l border-[#f05212]/30 text-white h-full flex flex-col shadow-2xl z-10 overflow-hidden">
        {/* Drawer Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-[#0f0f0f]">
          <div className="flex items-center gap-2">
            <Icon name="shoppingBag" size={20} className="text-[#f05212]" />
            <h2 className="text-xl font-bold font-racing uppercase tracking-wider">
              Tu Carrito de Competición
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white rounded hover:bg-white/10 transition-colors"
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {orderSent ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-950/60 border border-emerald-500/60 flex items-center justify-center text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.4)]">
                <Icon name="check" size={32} />
              </div>
              <h3 className="text-2xl font-bold font-racing uppercase tracking-wider text-white">
                ¡Pedido de Pista Confirmado!
              </h3>
              <p className="text-sm text-neutral-300">
                Tu orden ha sido canalizada a nuestro centro logístico exprés. Nuestro ingeniero de guardia se pondrá en contacto para validar compatibilidad.
              </p>
              <div className="font-mono text-xs text-[#ff6900] bg-[#1d1d22] px-3 py-1.5 border border-white/10">
                TRACKING ID: #APX-{Math.floor(100000 + Math.random() * 900000)}
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#1d1d22] flex items-center justify-center text-[#8a8aa3]">
                <Icon name="shoppingBag" size={28} />
              </div>
              <h3 className="text-lg font-bold font-racing uppercase text-neutral-300">
                El carrito está vacío
              </h3>
              <p className="text-xs text-[#8a8aa3] max-w-xs">
                Selecciona componentes de alto rendimiento del catálogo para equipar tu moto o escudería.
              </p>
              <Button variant="outline" size="sm" onClick={onClose} className="mt-2">
                Explorar Catálogo
              </Button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.product.id}
                className="p-4 bg-[#1d1d22] border border-white/10 rounded-sm flex gap-3 relative group"
              >
                <div className="w-12 h-12 bg-[#140B06] border border-[#f05212]/30 flex items-center justify-center text-[#ff6900] shrink-0 rounded-xs">
                  <Icon
                    name={
                      item.product.category === 'battery'
                        ? 'battery'
                        : item.product.category === 'filter'
                        ? 'flame'
                        : item.product.category === 'chain'
                        ? 'layers'
                        : 'zap'
                    }
                    size={20}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-white uppercase font-racing truncate">
                      {item.product.name}
                    </h4>
                    <button
                      onClick={() => onRemoveItem(item.product.id)}
                      className="text-[#8a8aa3] hover:text-red-400 p-0.5"
                      title="Eliminar"
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  <span className="text-[11px] text-[#8a8aa3] block font-mono">
                    SKU: {item.product.sku}
                  </span>

                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border border-white/15 rounded-xs overflow-hidden bg-[#0f0f0f]">
                      <button
                        onClick={() =>
                          onUpdateQuantity(item.product.id, item.quantity - 1)
                        }
                        className="px-2 py-0.5 text-xs text-neutral-300 hover:text-white hover:bg-white/10"
                      >
                        -
                      </button>
                      <span className="px-2 text-xs font-mono font-bold text-white">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() =>
                          onUpdateQuantity(item.product.id, item.quantity + 1)
                        }
                        className="px-2 py-0.5 text-xs text-neutral-300 hover:text-white hover:bg-white/10"
                      >
                        +
                      </button>
                    </div>

                    <span className="font-racing font-bold text-base text-[#ff6900] tabular-nums">
                      ${(item.product.price * item.quantity).toLocaleString('es-CL')}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Checkout Form */}
        {!orderSent && items.length > 0 && (
          <div className="p-5 border-t border-white/10 bg-[#0f0f0f] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#8a8aa3] text-xs">
                <span>Subtotal Catálogo</span>
                <span className="font-mono tabular-nums">${total.toLocaleString('es-CL')}</span>
              </div>
              <div className="flex justify-between text-[#8a8aa3] text-xs">
                <span>Envío Courier 24h</span>
                <span className="text-emerald-400 font-mono">GRATIS</span>
              </div>
              <div className="flex justify-between text-white font-bold text-lg pt-2 border-t border-white/10">
                <span className="font-racing uppercase tracking-wider">Total</span>
                <span className="font-racing text-[#ff6900] text-2xl tabular-nums">
                  ${total.toLocaleString('es-CL')}
                </span>
              </div>
            </div>

            <form onSubmit={handleCheckout} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Nombre / Escudería / Taller"
                value={workshopName}
                onChange={(e) => setWorkshopName(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs focus:outline-none focus:border-[#f05212]"
              />
              <input
                type="tel"
                required
                placeholder="Teléfono móvil para confirmación"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs focus:outline-none focus:border-[#f05212]"
              />

              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                neonGlow
                className="font-bold text-sm tracking-wider uppercase font-racing py-3"
              >
                Tramitar Pedido Exprés Pista
              </Button>
            </form>

            <p className="text-[10px] text-center text-[#8a8aa3]">
              🔒 Pago seguro verificado · Soporte técnico oficial directo de taller
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
