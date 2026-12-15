import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Link } from 'react-router-dom';
import type { CartLine } from '../../../core/application/useProducts';
import { formatCLP } from '../../../config/site';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';

export interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartLine[];
  envio: { umbral: number; gratis: boolean; faltante: number; progreso: number };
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
  envio,
}) => {
  const [orderSent, setOrderSent] = useState(false);
  const [workshopName, setWorkshopName] = useState('');
  const [phone, setPhone] = useState('');

  const navigate = useNavigate();

  // Escape cierra el carrito y el fondo no se desplaza mientras está abierto
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [isOpen, onClose]);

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
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Tu carrito">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel - Full height mobile drawer */}
      <div className="relative w-full h-full max-w-sm bg-[#140B06] border-l border-[#f05212]/30 text-white flex flex-col shadow-2xl z-10 overflow-hidden">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-[#0f0f0f] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="shoppingBag" size={18} className="text-[#f05212]" />
            <h2 className="text-base sm:text-lg font-bold font-racing uppercase tracking-wider">
              Tu Carrito
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="p-1 text-neutral-400 hover:text-white rounded hover:bg-white/10 transition-colors"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {orderSent ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-950/60 border border-emerald-500/60 flex items-center justify-center text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.4)]">
                <Icon name="check" size={24} />
              </div>
              <h3 className="text-lg font-bold font-racing uppercase tracking-wider text-white">
                ¡Pedido Confirmado!
              </h3>
              <p className="text-sm text-neutral-300 text-xs">
                Tu orden ha sido canalizada a nuestro centro logístico exprés.
              </p>
              <div className="font-mono text-[10px] text-[#ff6900] bg-[#1d1d22] px-2.5 py-1.5 border border-white/10">
                TRACKING ID: #APX-{Math.floor(100000 + Math.random() * 900000)}
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#1d1d22] flex items-center justify-center text-[#8a8aa3]">
                <Icon name="shoppingBag" size={20} />
              </div>
              <h3 className="text-base font-bold font-racing uppercase text-neutral-300">
                El carrito está vacío
              </h3>
              <p className="text-[10px] text-[#8a8aa3] max-w-xs text-xs">
                Selecciona componentes de alto rendimiento del catálogo.
              </p>
              <Button variant="outline" size="sm" onClick={() => { onClose(); navigate('/repuestos'); }} className="mt-2 text-xs">
                Explorar Catálogo
              </Button>
            </div>
          ) : (
            items.map((line) => (
              <div
                key={line.item.tipo + line.item.id}
                className="p-3 bg-[#1d1d22] border border-white/10 rounded-sm flex gap-3 relative group"
              >
                <Link
                  to={line.href}
                  onClick={onClose}
                  className="w-16 h-16 shrink-0 rounded-sm bg-white/[0.04] border border-white/10 p-1.5"
                >
                  <img src={line.imagen} alt={line.nombre} className="h-full w-full object-contain" loading="lazy" />
                </Link>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={line.href} onClick={onClose} className="text-xs font-bold text-white uppercase font-racing leading-tight hover:text-[#ff6900] line-clamp-2">
                      {line.nombre}
                    </Link>
                    <button
                      onClick={() => onRemoveItem(line.item.id)}
                      className="text-[#8a8aa3] hover:text-red-400 p-0.5"
                      aria-label={`Quitar ${line.nombre} del carrito`}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  <span className="text-[10px] text-[#8a8aa3] block font-mono">{line.detalle}</span>

                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center border border-white/15 rounded-xs overflow-hidden bg-[#0f0f0f]">
                      <button
                        onClick={() => onUpdateQuantity(line.item.id, line.item.cantidad - 1)}
                        className="px-2 py-0.5 text-xs text-neutral-300 hover:text-white hover:bg-white/10"
                        aria-label="Restar uno"
                      >
                        −
                      </button>
                      <span className="px-2 text-xs font-mono font-bold text-white">{line.item.cantidad}</span>
                      <button
                        onClick={() => onUpdateQuantity(line.item.id, line.item.cantidad + 1)}
                        disabled={line.item.cantidad >= line.stock}
                        className="px-2 py-0.5 text-xs text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30"
                        aria-label="Sumar uno"
                      >
                        +
                      </button>
                    </div>

                    <span className="font-racing font-bold text-sm sm:text-base tabular-nums">
                      {formatCLP(line.subtotal)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Checkout Form */}
        {!orderSent && items.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-white/10 bg-[#0f0f0f] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#8a8aa3] text-[10px] font-mono">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCLP(total)}</span>
              </div>
              <div className="flex justify-between text-[#8a8aa3] text-[10px] font-mono">
                <span>Envío</span>
                {envio.gratis
                  ? <span className="text-emerald-400">GRATIS EN LA RM</span>
                  : <span>Por calcular</span>}
              </div>
              {!envio.gratis && (
                <div className="pt-1">
                  <p className="text-[11px] text-neutral-300">
                    Te faltan <strong className="text-white">{formatCLP(envio.faltante)}</strong> para envío gratis en la RM (sobre {formatCLP(envio.umbral)}).
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(envio.progreso * 100)}>
                    <div className="h-full bg-[#f05212]" style={{ width: `${envio.progreso * 100}%` }} />
                  </div>
                </div>
              )}
              <div className="flex justify-between text-white font-bold text-base pt-2 border-t border-white/10">
                <span className="font-racing uppercase tracking-wider">Total</span>
                <span className="font-racing text-[#ff6900] text-lg sm:text-xl tabular-nums">
                  {formatCLP(total)}
                </span>
              </div>
            </div>

            <form onSubmit={handleCheckout} className="space-y-2.5">
              <input
                type="text"
                required
                placeholder="Nombre / Taller"
                value={workshopName}
                onChange={(e) => setWorkshopName(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 px-2.5 py-1.5 text-[10px] text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono placeholder:text-[#8a8aa3]"
              />
              <input
                type="tel"
                required
                placeholder="Teléfono móvil"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 px-2.5 py-1.5 text-[10px] text-white rounded-xs focus:outline-none focus:border-[#f05212] font-mono"
              />

              <Button
                type="submit"
                variant="primary"
                size="sm"
                fullWidth
                neonGlow
                className="font-racing uppercase tracking-wider text-xs font-bold py-2"
              >
                Tramitar Pedido
              </Button>
            </form>

            <p className="text-[8px] text-center text-[#8a8aa3] text-[10px]">
              🔒 Pago seguro verificado
            </p>
          </div>
        )}
      </div>
    </div>
  );
};