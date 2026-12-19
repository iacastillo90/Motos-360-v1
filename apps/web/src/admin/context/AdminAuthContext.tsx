import React, { createContext, useContext, useState, useEffect } from 'react';
import type { AdminUser, UserRole } from '../types';
import { MARCA } from '../../config/marca';

interface AdminAuthContextType {
  user: AdminUser | null;
  role: UserRole | null;
  isAdmin: boolean;
  isVendedor: boolean;
  loading: boolean;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  demoLogin: (role: UserRole) => void;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const DEMO_USERS: Record<UserRole, AdminUser> = {
  admin: {
    id: 'usr-admin-01',
    email: 'admin@motos360.cl',
    nombre: 'Dueño Motos 360',
    rol: 'admin',
    activo: true,
    avatar: MARCA.icono,
    createdAt: '2024-01-01T00:00:00Z',
  },
  vendedor: {
    id: 'usr-vend-02',
    email: 'vendedor@motos360.cl',
    nombre: 'Vendedor Mesón Lira',
    rol: 'vendedor',
    activo: true,
    avatar: MARCA.icono,
    createdAt: '2024-03-01T00:00:00Z',
  },
};

const STORAGE_KEY = 'motos360_admin_session';

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEMO_USERS.admin; // Por defecto logueado como admin para presentación inmediata
    } catch {
      return DEMO_USERS.admin;
    }
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [user]);

  const login = async (email: string, _pass: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (cleanEmail === 'admin@motos360.cl') {
      setUser(DEMO_USERS.admin);
      return { success: true };
    }
    if (cleanEmail === 'vendedor@motos360.cl') {
      setUser(DEMO_USERS.vendedor);
      return { success: true };
    }
    // Si ingresa otro correo, asignar admin por conveniencia en demo
    setUser({
      id: `usr-${Date.now()}`,
      email: cleanEmail,
      nombre: cleanEmail.split('@')[0],
      rol: 'admin',
      activo: true,
      createdAt: new Date().toISOString(),
    });
    return { success: true };
  };

  const demoLogin = (role: UserRole) => {
    setUser(DEMO_USERS[role]);
  };

  const logout = () => {
    setUser(null);
  };

  const role = user?.rol || null;
  const isAdmin = role === 'admin';
  const isVendedor = role === 'vendedor';

  return (
    <AdminAuthContext.Provider value={{ user, role, isAdmin, isVendedor, loading: false, login, demoLogin, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth debe ser usado dentro de AdminAuthProvider');
  }
  return context;
}

