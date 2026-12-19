import React, { useEffect, useState, lazy, Suspense } from 'react';
import { EVENTO_CATALOGO } from '../../data/catalogo';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { StoreProvider } from '../../core/application/useProducts';
import { HomePage } from '../pages/HomePage';
import { ADMIN } from '../../config/site';

// El resto de las páginas se descarga al entrar a ellas, para que la home cargue más rápido
const pagina = <K extends string>(cargar: () => Promise<Record<K, React.ComponentType>>, nombre: K) =>
  lazy(() => cargar().then((m) => ({ default: m[nombre] })));
const ProductDetailPage = pagina(() => import('../pages/ProductDetailPage'), 'ProductDetailPage');
const CatalogPage = pagina(() => import('../pages/CatalogPage'), 'CatalogPage');
const AboutUsPage = pagina(() => import('../pages/AboutUsPage'), 'AboutUsPage');
const ContactPage = pagina(() => import('../pages/ContactPage'), 'ContactPage');
const MotosPage = pagina(() => import('../pages/MotosPages'), 'MotosPage');
const MotoDetailPage = pagina(() => import('../pages/MotosPages'), 'MotoDetailPage');
const MayoristasPage = pagina(() => import('../pages/MayoristasPage'), 'MayoristasPage');
const NotFoundPage = pagina(() => import('../pages/MayoristasPage'), 'NotFoundPage');
const TerminosPage = pagina(() => import('../pages/LegalPages'), 'TerminosPage');
const PrivacidadPage = pagina(() => import('../pages/LegalPages'), 'PrivacidadPage');
const CambiosPage = pagina(() => import('../pages/LegalPages'), 'CambiosPage');
const CarroPage = pagina(() => import('../pages/CompraPages'), 'CarroPage');
const CheckoutPage = pagina(() => import('../pages/CompraPages'), 'CheckoutPage');
const PedidoPage = pagina(() => import('../pages/CompraPages'), 'PedidoPage');

// Panel del dueño, cargado bajo demanda
const AdminApp = ADMIN ? lazy(() => import('../../admin/AdminApp')) : null;

/** Rutas antiguas /catalog/... → rutas actuales por familia (las ids antiguas no existen en catalogo.json). */
function CatalogRedirect() {
  const { category, subcategory } = useParams<{ category?: string; subcategory?: string }>();
  const { search } = useLocation();
  if (!category) return <Navigate to="/repuestos" replace />;
  if (category === 'motos') return <Navigate to="/motos" replace />;
  const familia = ['repuestos', 'lubricantes', 'accesorios'].includes(category) ? category : 'repuestos';
  return <Navigate to={`/${familia}${subcategory ? `/${subcategory}` : ''}${search}`} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** Cuando el catálogo se vuelve a descargar (por ejemplo, al guardar en el panel), la tienda se redibuja. */
function useVersionCatalogo() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const subir = () => setVersion((v) => v + 1);
    window.addEventListener(EVENTO_CATALOGO, subir);
    return () => window.removeEventListener(EVENTO_CATALOGO, subir);
  }, []);
  return version;
}

export const AppRouter: React.FC = () => {
  const version = useVersionCatalogo();
  return (
    <BrowserRouter>
      <ScrollToTop />
      <StoreProvider>
        <Suspense fallback={<div className="min-h-screen bg-fondo" />}>
        <Routes key={version}>
          <Route path="/" element={<HomePage />} />
          <Route path="/nosotros" element={<AboutUsPage />} />
          <Route path="/quienes-somos" element={<Navigate to="/nosotros" replace />} />
          {/* Direcciones en inglés que esperan los revisores de agentes (en el servidor son 301: .htaccess y nginx.conf) */}
          <Route path="/about" element={<Navigate to="/nosotros" replace />} />
          <Route path="/contact" element={<Navigate to="/contacto" replace />} />
          <Route path="/terms" element={<Navigate to="/terminos" replace />} />
          <Route path="/privacy" element={<Navigate to="/privacidad" replace />} />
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

          {/* Compra en línea (pago con Mercado Pago) */}
          <Route path="/carro" element={<CarroPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/pedido/:numero" element={<PedidoPage />} />

          <Route path="/terminos" element={<TerminosPage />} />
          <Route path="/privacidad" element={<PrivacidadPage />} />
          <Route path="/cambios-y-devoluciones" element={<CambiosPage />} />

          {AdminApp && (
            <Route
              path="/admin/*"
              element={
                <Suspense fallback={<div className="min-h-screen bg-[#0B0B0E]" />}>
                  <AdminApp />
                </Suspense>
              }
            />
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </StoreProvider>
    </BrowserRouter>
  );
};
