import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { CatalogSidebar, type OrdenCatalogo } from '../components/organisms/CatalogSidebar';
import { ProductoCard } from '../components/molecules/ProductoCard';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { Icon } from '../components/atoms/Icon';
import { SUBCATEGORIA_ALIAS, esFamilia, getFamilia, getSubcategoria } from '../../data/categorias';
import { compatibilidadSegura, compatibleCon, escribirMotoParam, leerMotoParam, textoMoto, tieneCompatibilidad, type MotoBuscada } from '@motos360/shared';
import { PRODUCTOS, precioFinal, productosPorFamilia } from '../../data/catalogo';
import { FiltroMoto } from '../components/molecules/FiltroMoto';
import { filtroTexto } from '../../data/buscar';
import { buscar } from '../../lib/embudo';
import { saludo, whatsappLink } from '../../config/site';

const POR_PAGINA = 24;

/** Catálogo de productos por familia (/repuestos, /lubricantes, /accesorios y las que cree el dueño) y subcategoría. */
/** Texto para buscadores de cada familia */
const DESC_FAMILIA: Record<string, string> = {
  repuestos: 'frenos, neumáticos, focos, baterías, bujías y más repuestos.',
  lubricantes: 'aceites de motor 4T y 2T, lubricantes de cadena, líquidos de freno y refrigerantes.',
  accesorios: 'cascos, maletas, baúles y más accesorios.',
};

export const CatalogPage: React.FC = () => {
  const { subcategory } = useParams<{ subcategory?: string }>();
  const { pathname, search } = useLocation();
  const [params, setParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [orden, setOrden] = useState<OrdenCatalogo>('destacados');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // "Cargar más": 24 por tanda; vuelve a 24 cuando cambia cualquier filtro
  const [tanda, setTanda] = useState({ clave: '', n: POR_PAGINA });

  const familiaId = pathname.split('/')[1];
  const familia = getFamilia(esFamilia(familiaId) ? familiaId : 'repuestos');
  const moto = leerMotoParam(params.get('moto'));

  // Slugs antiguos → actuales; slug desconocido → familia completa
  const sub = getSubcategoria(familia.id, subcategory);
  // Si el dueño vuelve a crear una subcategoría con un slug antiguo, manda la suya
  const alias = subcategory && !sub ? SUBCATEGORIA_ALIAS[familia.id]?.[subcategory] : undefined;

  const base = useMemo(() => {
    let r = productosPorFamilia(familia.id, sub?.slug);
    if (searchQuery.trim()) {
      const calza = filtroTexto(searchQuery);
      r = r.filter((p) => calza(p.nombre, p.marca, p.sku, getSubcategoria(p.categoria, p.subcategoria)?.nombre));
    }
    const sorted = [...r];
    if (orden === 'precio-asc') sorted.sort((a, b) => precioFinal(a) - precioFinal(b));
    if (orden === 'precio-desc') sorted.sort((a, b) => precioFinal(b) - precioFinal(a));
    if (orden === 'nombre') sorted.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return sorted;
  }, [familia.id, sub?.slug, searchQuery, orden]);

  // Lo que se busca y no se encuentra le dice al dueño qué falta en el catálogo (panel → Estadísticas)
  useEffect(() => buscar(searchQuery, base.length), [searchQuery, base.length]);

  // Filtro por moto: muestra solo lo confirmado por el dueño. Si en esta parte del catálogo nadie ha
  // confirmado motos (aceites, por ejemplo), se muestra todo y se invita a preguntar.
  const confirmables = moto ? base.filter(tieneCompatibilidad) : [];
  const hayDatos = confirmables.length > 0;
  const items = moto && hayDatos ? confirmables.filter((p) => compatibleCon(p, moto)) : base;
  const sinConfirmar = hayDatos ? base.length - confirmables.length : 0;
  // Faltan datos de la moto para asegurar que la pieza sirve (el modelo, o el año en piezas de ciertos años)
  const revisarFicha = !!moto && hayDatos && items.some((p) => !compatibilidadSegura(p, moto));

  const clave = [familia.id, sub?.slug, searchQuery, orden, params.get('moto')].join('·');
  const visibles = tanda.clave === clave ? tanda.n : POR_PAGINA;
  const mostrar = items.slice(0, visibles);

  if (subcategory && alias) return <Navigate to={`${familia.href}/${alias}${search}`} replace />;
  if (subcategory && !sub) return <Navigate to={`${familia.href}${search}`} replace />;

  const elegirMoto = (m: MotoBuscada | null) => {
    if (m) params.set('moto', escribirMotoParam(m));
    else params.delete('moto');
    setParams(params, { replace: true });
  };
  const quitarMoto = () => elegirMoto(null);
  const reset = () => { setSearchQuery(''); setOrden('destacados'); quitarMoto(); };
  const titulo = sub ? sub.nombre : familia.nombre;
  const queBusca = (sub?.nombre ?? familia.nombre).toLowerCase();

  return (
    <PageLayout title={sub ? `${sub.nombre} · ${familia.nombre}` : familia.nombre} description={`${sub?.nombre ?? familia.nombre} para tu moto en Motos 360: ${DESC_FAMILIA[familia.id] ?? `${familia.subcategorias.map((s) => s.nombre.toLowerCase()).join(', ')}.`} Despacho a todo Chile.`}>
      <div className="flex flex-col lg:flex-row">
        <CatalogSidebar
          familia={familia}
          subcategoria={sub?.slug}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          orden={orden}
          onOrdenChange={setOrden}
          onReset={reset}
          moto={params.get('moto')}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <section data-zona="catalogo-productos" className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-marca uppercase tracking-widest mb-2">
                <span className="w-2 h-2 bg-marca" />
                <span>{sub ? familia.nombre : 'Catálogo'}</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-texto font-racing leading-[0.95]">{titulo}</h1>
              <p className="mt-2 font-mono text-xs text-suave">{items.length} {items.length === 1 ? 'producto' : 'productos'}</p>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-expanded={sidebarOpen}
              aria-controls="filtros-catalogo"
              className="lg:hidden inline-flex items-center justify-center gap-2 rounded-md border border-white/20 px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-texto"
            >
              <SlidersHorizontal size={14} /> Filtros y orden
            </button>
          </div>

          <FiltroMoto productos={PRODUCTOS} moto={moto} onCambio={elegirMoto} />
          {moto && (
            hayDatos ? (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-marca/40 bg-marca/10 px-4 py-3">
                <div className="min-w-0 text-sm text-texto" role="status">
                  <p>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-marca-claro mr-2">Mi moto</span>
                    {items.length} {items.length === 1 ? 'producto' : 'productos'} {moto.modelo ? 'para' : 'para algún modelo de'} <strong>{textoMoto(moto)}</strong>.
                  </p>
                  {revisarFicha && items.length > 0 && <p className="mt-1 text-suave">Revisa en la ficha el modelo y los años de cada uno antes de comprar.</p>}
                  {sinConfirmar > 0 && (
                    <p className="mt-1 text-suave">
                      Hay {sinConfirmar} más sin motos confirmadas.{' '}
                      <a
                        href={whatsappLink(`${saludo()}, busco ${queBusca} para mi moto ${textoMoto(moto)}. ¿Qué tienen compatible?`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-whatsapp-texto underline"
                      >
                        Pregunta por WhatsApp si alguno te sirve
                      </a>
                      .
                    </p>
                  )}
                </div>
                <button onClick={quitarMoto} className="font-mono text-[11px] uppercase text-neutral-300 hover:text-texto">Quitar filtro ✕</button>
              </div>
            ) : (
              <div className="mb-6 rounded-lg border border-[#25D366]/40 bg-[#25D366]/10 px-4 py-4 sm:flex sm:items-center sm:justify-between sm:gap-4" role="status">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-whatsapp-texto">Mi moto: {textoMoto(moto)}</p>
                  <p className="mt-1 text-sm text-texto">Aquí todavía no confirmamos qué sirve para tu moto: te mostramos todo. Consúltanos por WhatsApp antes de comprar.</p>
                  <button onClick={quitarMoto} className="mt-1 font-mono text-[11px] uppercase text-neutral-400 hover:text-texto">Ver todo sin filtro ✕</button>
                </div>
                <a
                  href={whatsappLink(`${saludo()}, busco ${queBusca} para mi moto ${textoMoto(moto)}. ¿Qué tienen compatible?`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 sm:mt-0 inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-[#25D366] px-5 py-3 font-racing text-sm font-bold uppercase tracking-wider text-black hover:brightness-110"
                >
                  <WhatsAppIcon size={16} /> Consultar por WhatsApp
                </a>
              </div>
            )
          )}

          {items.length === 0 ? (
            <div className="p-8 text-center bg-superficie border border-white/10 rounded-sm">
              <Icon name="wrench" size={28} className="mx-auto text-marca mb-3" />
              <h2 className="text-xl font-bold font-racing uppercase text-texto mb-2">Sin resultados</h2>
              <p className="text-sm text-suave mb-4">No encontramos productos con esos filtros.</p>
              <button onClick={reset} className="font-mono text-xs uppercase tracking-wider text-marca hover:text-texto">Restablecer filtros</button>
            </div>
          ) : (
            <>
            {/* Las tarjetas son h3: este h2 mantiene el orden de los títulos (WCAG 1.3.1) */}
            <h2 className="sr-only">Productos</h2>
            <div className="grid gap-3 sm:gap-5 grid-cols-2 xl:grid-cols-4">
              {/* Primera fila: en móvil (2 columnas) es el LCP y va con prioridad alta; en escritorio (4) las otras dos tampoco esperan */}
              {mostrar.map((p, i) => <ProductoCard key={p.id} p={p} prioridad={i < 2} lazy={i >= 4} />)}
            </div>
            </>
          )}

          {items.length > 0 && (
            <div className="mt-8 flex flex-col items-center gap-3">
              <p className="font-mono text-xs text-suave" aria-live="polite">Mostrando {mostrar.length} de {items.length}</p>
              {mostrar.length < items.length && (
                <button
                  type="button"
                  onClick={() => setTanda({ clave, n: visibles + POR_PAGINA })}
                  className="rounded-md border border-marca px-8 py-3 font-racing text-sm font-bold uppercase tracking-wider text-texto hover:bg-marca"
                >
                  Cargar {Math.min(POR_PAGINA, items.length - mostrar.length)} más
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </PageLayout>
  );
};
