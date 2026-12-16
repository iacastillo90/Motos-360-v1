import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  User,
  CreditCard,
  Banknote,
  QrCode,
  CheckCircle2,
  Printer,
  AlertCircle,
} from 'lucide-react';
import { adminDataService } from '../../services';
import { useAdminToast } from '../../context/AdminToastContext';
import { useAdminAuth } from '../../context/AdminAuthContext';
import type { AdminProducto, Cliente, MetodoPago, Venta } from '../../types';

interface PosModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaleComplete?: (venta: Venta) => void;
}

interface PosCartItem {
  producto: AdminProducto;
  cantidad: number;
  precioUnitario: number;
}

export function PosModal({ isOpen, onClose, onSaleComplete }: PosModalProps) {
  const { user } = useAdminAuth();
  const toast = useAdminToast();

  const [query, setQuery] = useState('');
  const [productos, setProductos] = useState<AdminProducto[]>([]);
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [descuento, setDescuento] = useState<number>(0);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');

  // Clientes
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [selectedCliente, setSelectedCliente] = useState<Cliente | null>(null);
  const [showNewClientForm, setShowNewClientForm] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('+56 9 ');
  const [newClientMoto, setNewClientMoto] = useState('');

  const [completedVenta, setCompletedVenta] = useState<Venta | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCart([]);
      setDescuento(0);
      setCompletedVenta(null);
      setQuery('');
      adminDataService.getClientes({ pageSize: 50 }).then((res) => {
        setClientes(res.data);
      });
      adminDataService.getProductos({ pageSize: 20 }).then((res) => {
        setProductos(res.data);
      });
    }
  }, [isOpen]);

  useEffect(() => {
    const timer = setTimeout(() => {
      adminDataService.getProductos({ search: query, pageSize: 20 }).then((res) => {
        setProductos(res.data);
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [query]);

  if (!isOpen) return null;

  const addToCart = (prod: AdminProducto) => {
    if (prod.stock <= 0) {
      toast.error(`"${prod.nombre}" está agotado en bodega.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.producto.id === prod.id);
      if (existing) {
        if (existing.cantidad + 1 > prod.stock) {
          toast.warning(`Máximo stock disponible: ${prod.stock} unidades.`);
          return prev;
        }
        return prev.map((item) =>
          item.producto.id === prod.id ? { ...item, cantidad: item.cantidad + 1 } : item
        );
      }
      return [
        ...prev,
        {
          producto: prod,
          cantidad: 1,
          precioUnitario: prod.precioOferta || prod.precio,
        },
      ];
    });
  };

  const updateQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.producto.id === id) {
            const newQty = item.cantidad + delta;
            if (newQty > item.producto.stock) {
              toast.warning(`Máximo stock disponible: ${item.producto.stock} unidades.`);
              return item;
            }
            return newQty > 0 ? { ...item, cantidad: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as PosCartItem[]
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((item) => item.producto.id !== id));
  };

  const subtotal = cart.reduce((acc, it) => acc + it.precioUnitario * it.cantidad, 0);
  const total = Math.max(0, subtotal - descuento);

  const handleCreateClientQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim() || !newClientEmail.trim()) {
      toast.error('Nombre y correo son obligatorios.');
      return;
    }
    try {
      const cli = await adminDataService.createCliente({
        nombre: newClientName.trim(),
        email: newClientEmail.trim(),
        telefono: newClientPhone.trim(),
        comuna: 'Santiago Centro',
        motoMarca: newClientMoto.split(' ')[0] || 'Genérica',
        motoModelo: newClientMoto.split(' ').slice(1).join(' ') || 'Moto',
        suscrito: false,
      });
      setClientes((prev) => [cli, ...prev]);
      setSelectedCliente(cli);
      setShowNewClientForm(false);
      toast.success(`Cliente ${cli.nombre} registrado con éxito.`);
    } catch (err: any) {
      toast.error(err.message || 'Error al crear cliente');
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.warning('Agrega al menos un producto a la venta.');
      return;
    }

    setSubmitting(true);
    try {
      const venta = await adminDataService.crearVentaPOS({
        clienteId: selectedCliente?.id,
        clienteNombre: selectedCliente?.nombre || 'Cliente Mostrador Lira',
        clienteEmail: selectedCliente?.email,
        clienteTelefono: selectedCliente?.telefono,
        canal: 'local',
        metodoPago,
        descuento,
        costoEnvio: 0,
        retiroEnTienda: true,
        usuarioNombre: user?.nombre || 'Vendedor Mesón',
        items: cart.map((it) => ({
          productoId: it.producto.id,
          cantidad: it.cantidad,
          precioUnitario: it.precioUnitario,
        })),
      });

      setCompletedVenta(venta);
      onSaleComplete?.(venta);
      toast.success(`Venta ${venta.numero} registrada exitosamente.`);
    } catch (err: any) {
      toast.error(err.message || 'Error al procesar la venta');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-6xl max-h-[92vh] rounded-[24px] bg-[#FFFFFF] border border-[#E4DDD6] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4DDD6] bg-[#151311] text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-naranja text-white font-bold">
              <ShoppingCart size={20} />
            </span>
            <div>
              <h2 className="font-titulo text-lg font-black uppercase tracking-tight">
                Terminal de Venta en Mesón (POS)
              </h2>
              <p className="text-xs font-mono text-white/60">
                Motos 360 • Sala de Ventas Lira 683, Santiago Centro
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Sale Completed Screen */}
        {completedVenta ? (
          <div className="p-8 text-center flex flex-col items-center justify-center space-y-4 my-auto">
            <div className="h-16 w-16 rounded-full bg-green-100 text-[#1E8E4F] flex items-center justify-center">
              <CheckCircle2 size={36} />
            </div>
            <h3 className="font-titulo text-2xl font-black text-[#141414] uppercase">
              Venta Registrada Exitosamente
            </h3>
            <p className="font-mono text-lg font-bold text-naranja">
              Comprobante Interno: {completedVenta.numero}
            </p>
            <p className="text-sm text-[#5B5650] max-w-md">
              Total cobrado: <strong>${completedVenta.total.toLocaleString('es-CL')}</strong> mediante{' '}
              <span className="uppercase font-mono font-bold">{completedVenta.metodoPago}</span>. El stock de bodega se actualizó automáticamente en el kárdex.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full border border-[#E4DDD6] bg-white px-5 py-2.5 text-xs font-bold font-mono text-[#141414] hover:bg-[#F7F4F0] shadow-sm"
              >
                <Printer size={16} className="text-naranja" />
                <span>Imprimir Comprobante</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedVenta(null);
                  setCart([]);
                  setDescuento(0);
                }}
                className="inline-flex items-center gap-2 rounded-full bg-naranja px-6 py-2.5 text-xs font-bold font-cuerpo text-white shadow-card hover:bg-naranja-hover"
              >
                <span>Nueva Venta en Mesón</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-[#E4DDD6]">
            {/* Left 7 cols: Product Search & Grid */}
            <div className="lg:col-span-7 p-5 flex flex-col overflow-hidden bg-[#F7F4F0]/40">
              {/* Search Bar */}
              <div className="relative mb-4">
                <Search size={18} className="absolute left-3.5 top-3 text-[#5B5650]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Escanear o buscar por SKU, nombre, marca..."
                  className="w-full rounded-xl border border-[#E4DDD6] bg-white py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#141414] placeholder-[#5B5650] focus:border-naranja focus:outline-none shadow-sm"
                  autoFocus
                />
              </div>

              {/* Product Grid */}
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {productos.map((prod) => {
                    const isOutOfStock = prod.stock <= 0;
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => addToCart(prod)}
                        className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                          isOutOfStock
                            ? 'opacity-40 bg-gray-100 border-gray-200 cursor-not-allowed'
                            : 'bg-white border-[#E4DDD6] hover:border-naranja hover:shadow-md'
                        }`}
                      >
                        <div className="h-16 w-full flex items-center justify-center p-1 overflow-hidden">
                          <img
                            src={prod.imagenes?.[0]?.url || '/img/placeholder.webp'}
                            alt={prod.nombre}
                            className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="mt-2 w-full">
                          <span className="font-mono text-[10px] text-[#5B5650] block truncate">
                            {prod.sku}
                          </span>
                          <p className="text-xs font-bold text-[#141414] line-clamp-2 leading-tight">
                            {prod.nombre}
                          </p>
                          <div className="mt-2 flex items-center justify-between text-xs font-mono">
                            <span className="font-bold text-naranja">
                              ${(prod.precioOferta || prod.precio).toLocaleString('es-CL')}
                            </span>
                            <span
                              className={`text-[10px] font-bold ${
                                prod.stock <= 2 ? 'text-[#C0392B]' : 'text-[#5B5650]'
                              }`}
                            >
                              {prod.stock} un.
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 5 cols: Cart, Client, Payment & Summary */}
            <div className="lg:col-span-5 p-5 flex flex-col justify-between bg-white overflow-y-auto">
              <div>
                {/* Client Selection */}
                <div className="mb-4 pb-3 border-b border-[#E4DDD6]">
                  <div className="flex items-center justify-between text-xs font-mono uppercase text-[#5B5650] font-bold mb-1.5">
                    <span>Cliente</span>
                    <button
                      type="button"
                      onClick={() => setShowNewClientForm(!showNewClientForm)}
                      className="text-naranja hover:underline"
                    >
                      {showNewClientForm ? 'Cancelar' : '+ Crear Cliente'}
                    </button>
                  </div>

                  {showNewClientForm ? (
                    <form onSubmit={handleCreateClientQuick} className="space-y-2 p-3 bg-[#F7F4F0] rounded-xl border border-[#E4DDD6] text-xs">
                      <input
                        type="text"
                        placeholder="Nombre completo"
                        value={newClientName}
                        onChange={(e) => setNewClientName(e.target.value)}
                        className="w-full rounded-lg border border-[#E4DDD6] bg-white p-2"
                        required
                      />
                      <input
                        type="email"
                        placeholder="correo@ejemplo.cl"
                        value={newClientEmail}
                        onChange={(e) => setNewClientEmail(e.target.value)}
                        className="w-full rounded-lg border border-[#E4DDD6] bg-white p-2"
                        required
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Teléfono"
                          value={newClientPhone}
                          onChange={(e) => setNewClientPhone(e.target.value)}
                          className="w-1/2 rounded-lg border border-[#E4DDD6] bg-white p-2"
                        />
                        <input
                          type="text"
                          placeholder="Moto (ej: Honda CB190R)"
                          value={newClientMoto}
                          onChange={(e) => setNewClientMoto(e.target.value)}
                          className="w-1/2 rounded-lg border border-[#E4DDD6] bg-white p-2"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-1.5 rounded-lg bg-naranja text-white font-bold"
                      >
                        Guardar Cliente
                      </button>
                    </form>
                  ) : (
                    <select
                      value={selectedCliente?.id || ''}
                      onChange={(e) => {
                        const found = clientes.find((c) => c.id === e.target.value);
                        setSelectedCliente(found || null);
                      }}
                      className="w-full rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] py-2 px-3 text-xs font-semibold text-[#141414] focus:outline-none"
                    >
                      <option value="">Cliente Ocasional en Mostrador</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre} ({c.motoMarca ? `${c.motoMarca} ${c.motoModelo}` : c.email})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Items in Cart */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1 mb-4">
                  {cart.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#5B5650] font-mono">
                      Carro vacío. Haz clic en los productos para agregarlos.
                    </div>
                  ) : (
                    cart.map((item) => (
                      <div
                        key={item.producto.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-[#F7F4F0] border border-[#E4DDD6] text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-bold text-[#141414] truncate">{item.producto.nombre}</p>
                          <p className="font-mono text-[10px] text-[#5B5650]">
                            ${item.precioUnitario.toLocaleString('es-CL')} c/u
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center border border-[#E4DDD6] rounded-lg bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.producto.id, -1)}
                              className="px-2 py-1 text-[#5B5650] hover:bg-gray-100"
                            >
                              <Minus size={12} />
                            </button>
                            <span className="px-2 font-mono font-bold text-[#141414]">
                              {item.cantidad}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.producto.id, 1)}
                              className="px-2 py-1 text-[#5B5650] hover:bg-gray-100"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                          <span className="font-mono font-bold text-naranja w-16 text-right">
                            ${(item.precioUnitario * item.cantidad).toLocaleString('es-CL')}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.producto.id)}
                            className="text-[#C0392B] hover:text-red-700 p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Payment Methods & Totals */}
              <div className="pt-3 border-t border-[#E4DDD6] space-y-3">
                {/* Payment Selector */}
                <div>
                  <span className="text-[11px] font-mono uppercase text-[#5B5650] font-bold block mb-1.5">
                    Método de Pago
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 text-xs font-mono">
                    {(['efectivo', 'debito', 'credito', 'transferencia'] as MetodoPago[]).map((metodo) => (
                      <button
                        key={metodo}
                        type="button"
                        onClick={() => setMetodoPago(metodo)}
                        className={`py-2 px-1 rounded-xl border text-center font-bold capitalize transition-colors ${
                          metodoPago === metodo
                            ? 'bg-naranja text-white border-naranja shadow-sm'
                            : 'bg-[#F7F4F0] text-[#5B5650] border-[#E4DDD6] hover:bg-white hover:text-[#141414]'
                        }`}
                      >
                        {metodo}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Subtotal & Discount */}
                <div className="space-y-1 text-xs font-mono">
                  <div className="flex justify-between text-[#5B5650]">
                    <span>Subtotal:</span>
                    <span>${subtotal.toLocaleString('es-CL')}</span>
                  </div>
                  <div className="flex justify-between items-center text-[#5B5650]">
                    <span>Descuento ($):</span>
                    <input
                      type="number"
                      min={0}
                      value={descuento}
                      onChange={(e) => setDescuento(Number(e.target.value) || 0)}
                      className="w-24 rounded border border-[#E4DDD6] bg-white px-2 py-0.5 text-right font-mono"
                    />
                  </div>
                  <div className="flex justify-between items-center text-base font-bold text-[#141414] pt-2 border-t border-[#E4DDD6]">
                    <span>TOTAL:</span>
                    <span className="text-xl text-naranja font-black">
                      ${total.toLocaleString('es-CL')}
                    </span>
                  </div>
                </div>

                {/* Submit Checkout Button */}
                <button
                  type="button"
                  disabled={cart.length === 0 || submitting}
                  onClick={handleCheckout}
                  className="w-full flex items-center justify-center gap-2 rounded-full bg-naranja py-3.5 px-6 font-cuerpo font-black text-white text-sm shadow-card hover:bg-naranja-hover transition-transform duration-200 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ShoppingCart size={18} />
                  <span>
                    {submitting ? 'Procesando Venta...' : `Cobrar $${total.toLocaleString('es-CL')}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

