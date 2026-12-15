import { Routes, Route } from 'react-router-dom';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AdminToastProvider } from './context/AdminToastContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventarioPage } from './pages/InventarioPage';
import { ProductosPage } from './pages/ProductosPage';
import { ProductoEditorPage } from './pages/ProductoEditorPage';
import { VentasPage } from './pages/VentasPage';
import { ClientesPage } from './pages/ClientesPage';
import { CampanasPage } from './pages/CampanasPage';
import { ConfiguracionPage } from './pages/ConfiguracionPage';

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
            <Route path="inventario" element={<InventarioPage />} />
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
