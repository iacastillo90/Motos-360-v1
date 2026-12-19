import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  adminOnly?: boolean;
}

export function ProtectedRoute({ children, adminOnly = false }: ProtectedRouteProps) {
  const { user, isAdmin } = useAdminAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  if (adminOnly && !isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center my-12 bg-white rounded-2xl border border-[#DFE2E7] max-w-lg mx-auto shadow-sm">
        <div className="h-16 w-16 rounded-full bg-red-100 text-[#C0392B] flex items-center justify-center mb-4">
          <ShieldAlert size={32} />
        </div>
        <h2 className="font-titulo text-2xl font-black text-[#141414] uppercase">
          Acceso Restringido
        </h2>
        <p className="mt-2 text-sm text-[#575C66] font-cuerpo">
          Esta vista está reservada exclusivamente para el rol de <strong>Administrador</strong>. Como vendedor no cuentas con permisos para gestionar este módulo.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

