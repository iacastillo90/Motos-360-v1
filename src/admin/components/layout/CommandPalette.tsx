import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Package, ShoppingCart, User, X, ArrowRight } from 'lucide-react';
import { adminDataService } from '../../services';
import type { AdminProducto, Venta, Cliente } from '../../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPOS?: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [productos, setProductos] = useState<AdminProducto[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!query.trim()) {
      setProductos([]);
      setVentas([]);
      setClientes([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [pRes, vRes, cRes] = await Promise.all([
          adminDataService.getProductos({ search: query, pageSize: 5 }),
          adminDataService.getVentas({ search: query, pageSize: 5 }),
          adminDataService.getClientes({ search: query, pageSize: 5 }),
        ]);
        setProductos(pRes.data);
        setVentas(vRes.data);
        setClientes(cRes.data);
      } catch (err) {
        console.error('Error en búsqueda global:', err);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  if (!isOpen) return null;

  const handleSelect = (url: string) => {
    onClose();
    navigate(url);
  };

  const hasResults = productos.length > 0 || ventas.length > 0 || clientes.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#FFFFFF] border border-[#DFE2E7] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#DFE2E7] bg-[#F5F6F8]/60">
          <Search size={18} className="text-[#575C66] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por SKU, producto, cliente, moto o TM-000123..."
            className="w-full bg-transparent text-sm font-cuerpo text-[#141414] placeholder-[#575C66] focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono text-[#575C66] bg-white rounded border border-[#DFE2E7]">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="text-[#575C66] hover:text-[#141414] p-1"
          >
            <X size={16} />
          </button>
        </div>

        {/* Results Container */}
        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4 font-cuerpo">
          {loading && (
            <div className="py-8 text-center text-xs font-mono text-[#575C66]">
              Buscando en catálogo, ventas y clientes...
            </div>
          )}

          {!loading && !query && (
            <div className="py-8 text-center text-xs text-[#575C66] space-y-1">
              <p className="font-semibold text-[#141414]">Búsqueda Rápida Global</p>
              <p>Escribe para saltar directamente a un producto, pedido o cliente en Motos 360.</p>
            </div>
          )}

          {!loading && query && !hasResults && (
            <div className="py-8 text-center text-xs text-[#575C66]">
              No se encontraron coincidencias para <strong className="text-[#141414]">"{query}"</strong>
            </div>
          )}

          {/* Productos Section */}
          {productos.length > 0 && (
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#575C66] font-bold px-2 mb-1.5 flex items-center gap-1.5">
                <Package size={13} className="text-naranja" />
                <span>Productos ({productos.length})</span>
              </p>
              <div className="space-y-1">
                {productos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelect(`/admin/productos/${p.id}`)}
                    className="w-full flex items-center justify-between p-2 rounded-xl text-left hover:bg-[#F5F6F8] transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-lg bg-white border border-[#DFE2E7] p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                        <img
                          src={p.imagenes?.[0]?.url || '/img/placeholder.webp'}
                          alt={p.nombre}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#141414] truncate group-hover:text-naranja transition-colors">
                          {p.nombre}
                        </p>
                        <p className="text-[11px] font-mono text-[#575C66]">
                          SKU: <span className="font-bold text-[#141414]">{p.sku}</span> • Stock: {p.stock} un.
                        </p>
                      </div>
                    </div>
                    <ArrowRight size={14} className="text-[#575C66] group-hover:text-naranja shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Ventas Section */}
          {ventas.length > 0 && (
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#575C66] font-bold px-2 mb-1.5 flex items-center gap-1.5">
                <ShoppingCart size={13} className="text-naranja" />
                <span>Ventas & Pedidos ({ventas.length})</span>
              </p>
              <div className="space-y-1">
                {ventas.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelect(`/admin/ventas?q=${v.numero}`)}
                    className="w-full flex items-center justify-between p-2 rounded-xl text-left hover:bg-[#F5F6F8] transition-colors group"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#141414] font-mono group-hover:text-naranja transition-colors">
                        {v.numero} — ${v.total.toLocaleString('es-CL')}
                      </p>
                      <p className="text-[11px] text-[#575C66]">
                        {v.clienteNombre} • Canal: <span className="uppercase font-mono">{v.canal}</span>
                      </p>
                    </div>
                    <ArrowRight size={14} className="text-[#575C66] group-hover:text-naranja shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clientes Section */}
          {clientes.length > 0 && (
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#575C66] font-bold px-2 mb-1.5 flex items-center gap-1.5">
                <User size={13} className="text-naranja" />
                <span>Clientes ({clientes.length})</span>
              </p>
              <div className="space-y-1">
                {clientes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect(`/admin/clientes?q=${encodeURIComponent(c.nombre)}`)}
                    className="w-full flex items-center justify-between p-2 rounded-xl text-left hover:bg-[#F5F6F8] transition-colors group"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#141414] group-hover:text-naranja transition-colors">
                        {c.nombre}
                      </p>
                      <p className="text-[11px] text-[#575C66]">
                        {c.email} • {c.motoMarca ? `${c.motoMarca} ${c.motoModelo}` : c.comuna}
                      </p>
                    </div>
                    <ArrowRight size={14} className="text-[#575C66] group-hover:text-naranja shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

