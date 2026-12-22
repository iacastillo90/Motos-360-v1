import React, { useEffect, useLayoutEffect, useState, lazy, Suspense } from 'react';
import { EVENTO_INVENTARIO } from '../../data/inventario-admin';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { StoreProvider } from '../../core/application/useProducts';
import { HomePage } from '../pages/HomePage';
import { sesionRecienCerrada, useUsuario } from '../../core/application/cuenta';
import { aplicarTema } from '../../lib/tema';
import { ADMIN, CUENTAS, TIENDA_ONLINE } from '../../config/site';

// El resto de las páginas se descarga al entrar a ellas, para que la home cargue más rápido
const pagina = <K extends string>(cargar: () => Promise<Record<K, React.ComponentType>>, nombre: K) =>
  lazy(() => cargar().then((m) => ({ default: m[nombre] })));
const ProductDetailPage = pagina(() => import('../pages/ProductDetailPage'), 'ProductDetailPage');
const CatalogPage = pagina(() => import('../pages/CatalogPage'), 'CatalogPage');
// Login, cuenta, checkout y admin solo se incluyen en el build si están activados en FUNCIONES
const LoginPage = CUENTAS ? pagina(() => import('../pages/LoginPage'), 'LoginPage') : null;
const AccountPage = CUENTAS ? pagina(() => import('../pages/AccountPage'), 'AccountPage') : null;
const AboutUsPage = pagina(() => import('../pages/AboutUsPage'), 'AboutUsPage');
const ContactPage = pagina(() => import('../pages/ContactPage'), 'ContactPage');
const CheckoutPage = TIENDA_ONLINE ? pagina(() => import('../pages/CheckoutPage'), 'CheckoutPage') : null;
const MotosPage = pagina(() => import('../pages/MotosPages'), 'MotosPage');
const MotoDetailPage = pagina(() => import('../pages/MotosPages'), 'MotoDetailPage');
const NotFoundPage = pagina(() => import('../pages/MayoristasPage'), 'NotFoundPage');
const TerminosPage = pagina(() => import('../pages/LegalPages'), 'TerminosPage');
const PrivacidadPage = pagina(() => import('../pages/LegalPages'), 'PrivacidadPage');
const CambiosPage = pagina(() => import('../pages/LegalPages'), 'CambiosPage');

// Panel administrativo (heredado del demo 2), cargado bajo demanda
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

/** El panel va siempre en oscuro y la tienda en el modo elegido: se revisa al pasar de uno a otra sin recargar. */
function TemaDeRuta() {
  const enPanel = /^\/admin(\/|$)/.test(useLocation().pathname);
  useLayoutEffect(aplicarTema, [enPanel]);
  return null;
}

/** Si el dueño edita el inventario en otra pestaña, la tienda se vuelve a dibujar con los datos nuevos. */
function useVersionInventario() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const subir = () => setVersion((v) => v + 1);
    window.addEventListener(EVENTO_INVENTARIO + ':tienda', subir);
    return () => window.removeEventListener(EVENTO_INVENTARIO + ':tienda', subir);
  }, []);
  return version;
}

export const AppRouter: React.FC = () => {
  const version = useVersionInventario();
  return (
    <BrowserRouter>
      <TemaDeRuta />
      <ScrollToTop />
      <StoreProvider>
        <Suspense fallback={<div className="min-h-screen bg-fondo" />}>
        <Routes key={version}>
          <Route path="/" element={<HomePage />} />
          <Route path="/nosotros" element={<AboutUsPage />} />
          <Route path="/quienes-somos" element={<Navigate to="/nosotros" replace />} />
          <Route path="/contacto" element={<ContactPage />} />
          {/* En pausa: el dueño por ahora no vende por mayor (22-dic-2026) */}
          <Route path="/mayoristas" element={<Navigate to="/contacto" replace />} />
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

          <Route path="/terminos" element={<TerminosPage />} />
          <Route path="/privacidad" element={<PrivacidadPage />} />
          <Route path="/cambios-y-devoluciones" element={<CambiosPage />} />

          {/* Apagadas en FUNCIONES: sin ruta, caen en la 404 */}
          {LoginPage && <Route path="/login" element={<LoginPage />} />}
          {AccountPage && <Route path="/cuenta" element={<RutaProtegida><AccountPage /></RutaProtegida>} />}
          {CheckoutPage && <Route path="/checkout" element={<CheckoutPage />} />}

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
