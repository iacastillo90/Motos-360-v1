import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  ShoppingCart,
  LogOut,
  User,
  AlertTriangle,
  ExternalLink,
  Shield,
} from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { adminDataService } from '../../services';
import type { AdminProducto } from '../../types';

interface AdminHeaderProps {
  onOpenCommand: () => void;
  onOpenPOS: () => void;
}

export function AdminHeader({ onOpenCommand, onOpenPOS }: AdminHeaderProps) {
  const { user, isAdmin, logout } = useAdminAuth();
  const [stockBajo, setStockBajo] = useState<AdminProducto[]>([]);
  const [showBellMenu, setShowBellMenu] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    adminDataService.getProductos({ stockStatus: 'bajo', pageSize: 6 }).then((res) => {
      setStockBajo(res.data);
    });
  }, []);

  // Hotkey listener for Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        onOpenCommand();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenCommand]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E4DDD6] bg-[#FFFFFF]/90 backdrop-blur-md px-6 shadow-sm">
      {/* Left: Global Search trigger */}
      <button
        type="button"
        onClick={onOpenCommand}
        className="flex items-center gap-3 rounded-full border border-[#E4DDD6] bg-[#F7F4F0] px-4 py-2 text-xs text-[#5B5650] hover:border-naranja hover:bg-white hover:text-[#141414] transition-all w-64 md:w-80 shadow-inner"
      >
        <Search size={15} className="text-[#5B5650]" />
        <span className="truncate">Buscar productos, ventas, clientes...</span>
        <kbd className="ml-auto rounded bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#5B5650] border border-[#E4DDD6]">
          Ctrl K
        </kbd>
      </button>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Quick Action: Venta Mesón POS */}
        <button
          type="button"
          onClick={onOpenPOS}
          className="hidden sm:inline-flex items-center gap-2 rounded-full bg-naranja px-4 py-2 text-xs font-bold font-cuerpo text-white shadow-card hover:bg-naranja-hover transition-transform duration-200 active:scale-95"
          title="Abrir terminal de venta rápida para el mesón en Lira 683"
        >
          <ShoppingCart size={15} />
          <span>Venta Mesón (POS)</span>
        </button>

        {/* Low Stock Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowBellMenu(!showBellMenu)}
            className="relative rounded-full border border-[#E4DDD6] bg-white p-2 text-[#5B5650] hover:text-[#141414] hover:border-naranja transition-colors"
            title="Alertas de inventario y stock mínimo"
          >
            <Bell size={18} />
            {stockBajo.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#C0392B] text-[10px] font-mono font-bold text-white ring-2 ring-white">
                {stockBajo.length}
              </span>
            )}
          </button>

          {/* Low Stock Dropdown */}
          {showBellMenu && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E4DDD6] bg-white p-3 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-2 border-b border-[#E4DDD6] text-xs font-bold text-[#141414]">
                <span className="flex items-center gap-1.5 text-naranja font-titulo">
                  <AlertTriangle size={15} />
                  <span>Reponer en Bodega ({stockBajo.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowBellMenu(false);
                    navigate('/admin/inventario?status=bajo');
                  }}
                  className="text-[11px] font-mono text-[#5B5650] hover:text-naranja underline"
                >
                  Ver todos
                </button>
              </div>

              <div className="divide-y divide-[#E4DDD6] max-h-60 overflow-y-auto py-1">
                {stockBajo.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-[#141414] truncate">{p.nombre}</p>
                      <p className="text-[11px] font-mono text-[#5B5650]">SKU: {p.sku}</p>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-red-100 text-[#C0392B] font-mono font-bold text-[11px]">
                      {p.stock} un.
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Badge & Logout */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#E4DDD6]">
          <div className="hidden md:flex flex-col text-right font-cuerpo">
            <span className="text-xs font-bold text-[#141414] leading-tight">{user?.nombre}</span>
            <span className="text-[10px] font-mono uppercase text-[#5B5650]">
              {isAdmin ? '🛡️ Administrador' : '💼 Vendedor'}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="rounded-full border border-[#E4DDD6] bg-white p-2 text-[#5B5650] hover:text-[#C0392B] hover:border-[#C0392B] transition-colors"
            title="Cerrar sesión del panel administrativo"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}

