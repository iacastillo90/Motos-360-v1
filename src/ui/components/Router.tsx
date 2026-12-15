import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { StoreProvider } from '../../core/application/useProducts';
import { HomePage } from '../pages/HomePage';
import { ProductDetailPage } from '../pages/ProductDetailPage';
import { CatalogPage } from '../pages/CatalogPage';
import { LoginPage } from '../pages/LoginPage';
import { AccountPage } from '../pages/AccountPage';
import { AboutUsPage } from '../pages/AboutUsPage';
import { ContactPage } from '../pages/ContactPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { sesionRecienCerrada, useUsuario } from '../../core/application/cuenta';
import { MotosPage, MotoDetailPage } from '../pages/MotosPages';
import { MayoristasPage, NotFoundPage } from '../pages/MayoristasPage';

// Panel administrativo (heredado del demo 2), cargado bajo demanda
const AdminApp = lazy(() => import('../../admin/AdminApp'));

/** Rutas antiguas /catalog/... → rutas actuales por familia (las ids antiguas no existen en catalogo.json). */
function CatalogRedirect() {
  const { category, subcategory } = useParams<{ category?: string; subcategory?: string }>();
  const { search } = useLocation();
  if (!category) return <Navigate to="/repuestos" replace />;
  if (category === 'motos') return <Navigate to="/motos" replace />;
  const familia = ['repuestos', 'lubricantes', 'accesorios'].includes(category) ? category : 'repuestos';
  return <Navigate to={`/${familia}${subcategory ? `/${subcategory}` : ''}${search}`} replace />;
}

/** Mi cuenta solo con sesión: sin sesión, va a /login y vuelve después. */
function RutaProtegida({ children }: { children: React.ReactElement }) {
  const usuario = useUsuario();
  const { pathname, search } = useLocation();
  if (!usuario && sesionRecienCerrada()) return <Navigate to="/" replace />;
  if (!usuario) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  return children;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <StoreProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/nosotros" element={<AboutUsPage />} />
          <Route path="/quienes-somos" element={<Navigate to="/nosotros" replace />} />
          <Route path="/contacto" element={<ContactPage />} />
          <Route path="/mayoristas" element={<MayoristasPage />} />
          <Route path="/producto/:id" element={<ProductDetailPage />} />

          {/* Motos: showroom con ficha técnica */}
          <Route path="/motos" element={<MotosPage />} />
          <Route path="/motos/:id" element={<MotoDetailPage />} />

          {/* Catálogo por familia y subcategoría */}
          <Route path="/repuestos" element={<CatalogPage />} />
          <Route path="/lubricantes" element={<CatalogPage />} />
          <Route path="/accesorios" element={<CatalogPage />} />
          <Route path="/repuestos/:subcategory" element={<CatalogPage />} />
          <Route path="/lubricantes/:subcategory" element={<CatalogPage />} />
          <Route path="/accesorios/:subcategory" element={<CatalogPage />} />
          {/* Rutas antiguas */}
          <Route path="/catalog" element={<CatalogRedirect />} />
          <Route path="/catalog/:category" element={<CatalogRedirect />} />
          <Route path="/catalog/:category/:subcategory" element={<CatalogRedirect />} />
          <Route path="/catalog/:category/:subcategory/:itemId" element={<CatalogRedirect />} />

          <Route path="/login" element={<LoginPage />} />
          <Route path="/cuenta" element={<RutaProtegida><AccountPage /></RutaProtegida>} />
          <Route path="/checkout" element={<CheckoutPage />} />

          <Route
            path="/admin/*"
            element={
              <Suspense fallback={<div className="min-h-screen bg-[#0A0A0C]" />}>
                <AdminApp />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </StoreProvider>
    </BrowserRouter>
  );
};
