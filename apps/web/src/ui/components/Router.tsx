import React, { useEffect, useLayoutEffect, useRef, useState, lazy, Suspense } from 'react';
import { FAMILIAS_BASE } from '@motos360/shared';
import { EVENTO_CATALOGO } from '../../data/catalogo';
import { FAMILIAS, esFamilia } from '../../data/categorias';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { StoreProvider } from '../../core/application/useProducts';
import { HomePage } from '../pages/HomePage';
import { aplicarTema } from '../../lib/tema';
import { ADMIN } from '../../config/site';
import { BurbujaAsistente } from './asistente/BurbujaAsistente';

// El resto de las páginas se descarga al entrar a ellas, para que la home cargue más rápido
const pagina = <K extends string>(cargar: () => Promise<Record<K, React.ComponentType>>, nombre: K) =>
  lazy(() => cargar().then((m) => ({ default: m[nombre] })));
const ProductDetailPage = pagina(() => import('../pages/ProductDetailPage'), 'ProductDetailPage');
const CatalogPage = pagina(() => import('../pages/CatalogPage'), 'CatalogPage');
const AboutUsPage = pagina(() => import('../pages/AboutUsPage'), 'AboutUsPage');
const ContactPage = pagina(() => import('../pages/ContactPage'), 'ContactPage');
const TestimonioPage = pagina(() => import('../pages/TestimonioPage'), 'TestimonioPage');
const MotosPage = pagina(() => import('../pages/MotosPages'), 'MotosPage');
const MotoDetailPage = pagina(() => import('../pages/MotosPages'), 'MotoDetailPage');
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
  const familia = esFamilia(category) ? category : 'repuestos';
  return <Navigate to={`/${familia}${subcategory ? `/${subcategory}` : ''}${search}`} replace />;
}

/**
 * Al cambiar de página dentro de la SPA: vuelve arriba, lleva el foco al contenido (<main id="contenido">)
 * para que el siguiente Tab no parta de la barra superior, y anuncia el título nuevo (WCAG 2.4.3 y 4.1.3).
 * En la primera carga no mueve el foco.
 */
function ScrollToTop() {
  const { pathname } = useLocation();
  const primera = useRef(true);
  const [anuncio, setAnuncio] = useState('');
  useEffect(() => {
    window.scrollTo(0, 0);
    if (primera.current) {
      primera.current = false;
      return;
    }
    document.getElementById('contenido')?.focus({ preventScroll: true });
    // La página pone su título en su propio efecto, que corre después de este
    const t = setTimeout(() => setAnuncio(document.title), 100);
    return () => clearTimeout(t);
  }, [pathname]);
  return <p className="sr-only" aria-live="polite">{anuncio}</p>;
}

/** El panel va siempre en oscuro y la tienda en el modo elegido: se revisa al pasar de uno a otra sin recargar. */
function TemaDeRuta() {
  const enPanel = /^\/admin(\/|$)/.test(useLocation().pathname);
  useLayoutEffect(aplicarTema, [enPanel]);
  return null;
}

/** Las familias de la API; las de origen siempre tienen página, porque el inicio y el pie enlazan a ellas. */
const rutasFamilias = () => [...new Set([...FAMILIAS_BASE, ...FAMILIAS.map((f) => f.id)])];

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
      <TemaDeRuta />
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
          <Route path="/testimonio" element={<TestimonioPage />} />
          {/* En pausa: el dueño por ahora no vende por mayor (22-dic-2026) */}
          <Route path="/mayoristas" element={<Navigate to="/contacto" replace />} />
          <Route path="/producto/:id" element={<ProductDetailPage />} />

          {/* Motos: showroom con ficha técnica */}
          <Route path="/motos" element={<MotosPage />} />
          <Route path="/motos/:id" element={<MotoDetailPage />} />

          {/* Catálogo por familia y subcategoría */}
          {rutasFamilias().flatMap((id) => [
            <Route key={id} path={`/${id}`} element={<CatalogPage />} />,
            <Route key={`${id}/sub`} path={`/${id}/:subcategory`} element={<CatalogPage />} />,
          ])}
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
        {/* Fuera de las rutas: la conversación sigue abierta al pasar de una página a otra */}
        <BurbujaAsistente />
      </StoreProvider>
    </BrowserRouter>
  );
};
