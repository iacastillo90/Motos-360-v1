import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Warehouse,
  Package,
  ShoppingCart,
  Users,
  Mail,
  Settings,
  Store,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { MARCA } from '../../../config/marca';

interface AdminSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export function AdminSidebar({ collapsed, onToggle }: AdminSidebarProps) {
  const { user, isAdmin, demoLogin } = useAdminAuth();

  const navItems = [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, exact: true },
    { label: 'Bodega', to: '/admin/bodega', icon: Warehouse },
    { label: 'Productos', to: '/admin/productos', icon: Package },
    { label: 'Ventas & POS', to: '/admin/ventas', icon: ShoppingCart },
    { label: 'Clientes', to: '/admin/clientes', icon: Users },
    { label: 'Campañas Correo', to: '/admin/campanas', icon: Mail, adminOnly: true },
    { label: 'Configuración', to: '/admin/configuracion', icon: Settings },
  ];

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-30 flex flex-col justify-between bg-[#121216] text-white/80 border-r border-white/10 transition-all duration-300 ${
        collapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Top Header Logo */}
      <div>
        <div className="flex h-16 items-center justify-between px-4 border-b border-white/10">
          <Link to="/admin" className="flex items-center gap-3 overflow-hidden">
            <img
              src={collapsed ? MARCA.icono : MARCA.logo}
              alt={`${MARCA.alt}, panel`}
              className={`${collapsed ? 'h-9 w-9 rounded-lg' : 'h-11 w-auto'} object-contain shrink-0`}
            />
            {!collapsed && (
              <span className="font-titulo text-xs font-black tracking-widest uppercase text-naranja bg-naranja/10 px-2 py-0.5 rounded border border-naranja/30">
                Panel
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={onToggle}
            className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white transition-colors"
            title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1.5" aria-label="Navegación del panel">
          {navItems.map((item) => {
            if (item.adminOnly && !isAdmin) return null;
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-xs font-cuerpo font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-white/10 text-white font-bold shadow-sm'
                      : 'text-white/60 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active orange left bar */}
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-naranja shadow-[0_0_8px_rgba(232,32,42,0.8)]" />
                    )}
                    <Icon
                      size={20}
                      className={`shrink-0 transition-colors ${
                        isActive ? 'text-naranja' : 'text-white/50 group-hover:text-white'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom User & Role Switcher */}
      <div className="p-3 border-t border-white/10 space-y-3">
        {/* Ir a tienda pública */}
        <Link
          to="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white/50 hover:bg-white/5 hover:text-white transition-colors"
          title="Ver Showroom Público en nueva pestaña"
        >
          <Store size={18} className="shrink-0 text-naranja" />
          {!collapsed && <span>Ver Tienda Pública ↗</span>}
        </Link>

        {/* Role Switcher Pill (Quick testing) */}
        {!collapsed && (
          <div className="rounded-xl bg-white/5 p-2.5 border border-white/10">
            <div className="flex items-center justify-between text-[11px] font-mono text-white/50 mb-1.5">
              <span>ROL ACTIVO:</span>
              <span className={`px-2 py-0.5 rounded-full font-bold uppercase ${
                isAdmin ? 'bg-naranja/20 text-naranja border border-naranja/30' : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
              }`}>
                {user?.rol}
              </span>
            </div>
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => demoLogin('admin')}
                className={`flex-1 py-1 rounded text-[10px] font-mono font-bold transition-colors ${
                  isAdmin ? 'bg-naranja text-white' : 'bg-white/10 text-white/60 hover:bg-white/20'
                }`}
                title="Cambiar a vista de Administrador completo"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => demoLogin('vendedor')}
                className={`flex-1 py-1 rounded text-[10px] font-mono font-bold transition-colors ${
                  !isAdmin ? 'bg-blue-600 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20'
                }`}
                title="Cambiar a vista de Vendedor mesón"
              >
                Vendedor
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

