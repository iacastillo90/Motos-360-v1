import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AdminToastProvider } from './context/AdminToastContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { BodegaPage } from './pages/BodegaPage';
import { ProductosPage } from './pages/ProductosPage';
import { ProductoEditorPage } from './pages/ProductoEditorPage';
import { VentasPage } from './pages/VentasPage';
import { ClientesPage } from './pages/ClientesPage';
import { CampanasPage } from './pages/CampanasPage';
import { ConfiguracionPage } from './pages/ConfiguracionPage';

/** La antigua ruta /admin/inventario ahora es Bodega (se conservan los filtros). */
function RedirigeABodega() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/admin/bodega', search }} replace />;
}

/** Panel administrativo de Motos 360 (rutas bajo /admin). */
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <AdminToastProvider>
        <Routes>
          <Route path="login" element={<AdminLoginPage />} />
          <Route
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="bodega" element={<BodegaPage />} />
            <Route path="inventario" element={<RedirigeABodega />} />
            <Route path="productos" element={<ProductosPage />} />
            <Route path="productos/nuevo" element={<ProductoEditorPage />} />
            <Route path="productos/:id" element={<ProductoEditorPage />} />
            <Route path="ventas" element={<VentasPage />} />
            <Route path="clientes" element={<ClientesPage />} />
            <Route
              path="campanas"
              element={
                <ProtectedRoute adminOnly>
                  <CampanasPage />
                </ProtectedRoute>
              }
            />
            <Route path="configuracion" element={<ConfiguracionPage />} />
          </Route>
        </Routes>
      </AdminToastProvider>
    </AdminAuthProvider>
  );
}
