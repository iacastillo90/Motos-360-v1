import React from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Check, ChevronRight, Store, Truck } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { ProductoCard } from '../components/molecules/ProductoCard';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { Button } from '../components/atoms/Button';
import { Badge } from '../components/atoms/Badge';
import { Price } from '../components/atoms/Price';
import { ProductImage } from '../components/atoms/ProductImage';
import { SectionHeader } from '../components/home/shared';
import { textoCompatibilidad, tieneCompatibilidad } from '@motos360/shared';
import { descuentoPct, getMoto, marcaVisible, getProducto, precioFinal, relacionados } from '../../data/catalogo';
import { getFamilia, getSubcategoria } from '../../data/categorias';
import { CONTACTO, SITE, saludo, whatsappLink } from '../../config/site';
import { agregarAlCarro, avisoAgregado, sePuedeComprar, topeDe } from '../../data/carro';
import { useProducts } from '../../core/application/useProducts';
import { avisarAsistente } from '../../lib/asistente';
import { verProducto } from '../../lib/embudo';

/** Ancho de la foto de la ficha sin el padding: media columna desde lg (máx. 486 px) y el ancho de la pantalla menos márgenes debajo. */
const SIZES_FICHA = '(min-width: 1280px) 486px, (min-width: 1024px) calc(50vw - 154px), (min-width: 640px) calc(100vw - 146px), calc(100vw - 98px)';

/** Ficha única de producto (todo lo que no es moto). Los datos vienen de la API (src/data/catalogo.ts). */
export const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const producto = getProducto(id);
  // Con una conversación del asistente abierta en la pestaña, ver la ficha suma a la intención de compra
  React.useEffect(() => {
    if (!producto) return;
    avisarAsistente('ver_ficha', producto.id);
    verProducto(producto, precioFinal(producto));
  }, [producto?.id]);

  // Las motos tienen su propia ficha
  if (!producto && getMoto(id)) return <Navigate to={`/motos/${id}`} replace />;

  if (!producto) {
    return (
      <PageLayout title="Producto no encontrado" noindex>
        <section className="mx-auto max-w-3xl px-4 py-24 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-marca">Producto no encontrado</p>
          <h1 className="mt-3 font-racing text-4xl font-extrabold uppercase text-texto">Este producto ya no está en el catálogo</h1>
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
            <Link to="/repuestos" className="rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase tracking-wider text-texto hover:bg-marca-oscuro">Ver repuestos</Link>
            <a href={whatsappLink(`${saludo()}, busco un producto que no encontré en el catálogo`)} target="_blank" rel="noopener noreferrer" className="rounded-md border border-white/20 px-6 py-3 font-racing font-bold uppercase tracking-wider text-texto hover:border-[#25D366]">Consultar por WhatsApp</a>
          </div>
        </section>
      </PageLayout>
    );
  }

  const familia = getFamilia(producto.categoria);
  const sub = getSubcategoria(producto.categoria, producto.subcategoria);
  const pct = descuentoPct(producto);
  const agotado = producto.stock <= 0;
  const conDatos = tieneCompatibilidad(producto);
  const parecidos = relacionados(producto);
  // Sin SKU, los mensajes de WhatsApp llevan el código web del producto
  const sku = producto.sku ?? producto.id.toUpperCase();

  const filas: [string, string][] = [
    ...(producto.sku ? [['SKU', producto.sku] as [string, string]] : []),
    ...(marcaVisible(producto) ? [['Marca', producto.marca] as [string, string]] : []),
    ['Familia', familia.nombre],
    ['Subcategoría', sub?.nombre ?? producto.subcategoria],
    ...(producto.specs ?? []).map((s) => [s.nombre, s.valor] as [string, string]),
  ];

  return (
    <PageLayout title={producto.nombre} description={producto.descripcion || `${[producto.nombre, marcaVisible(producto)].filter(Boolean).join(' ')} en Motos 360. ${sub?.nombre ?? familia.nombre} con despacho a todo Chile y retiro en ${CONTACTO.direccion}.`}>
      <div data-zona="ficha-producto" data-producto={producto.id} className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Migas de pan */}
        <nav aria-label="Ruta" className="mb-6 flex flex-wrap items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-suave">
          <Link to="/" className="hover:text-texto">Inicio</Link>
          <ChevronRight size={12} />
          <Link to={familia.href} className="hover:text-texto">{familia.nombre}</Link>
          {sub && (<><ChevronRight size={12} /><Link to={`${familia.href}/${sub.slug}`} className="hover:text-texto">{sub.nombre}</Link></>)}
          <ChevronRight size={12} />
          <span className="text-neutral-300 truncate max-w-[16rem]" aria-current="page">{producto.nombre}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          {/* Imagen */}
          <ProductImage
            src={producto.imagenLg || producto.imagen}
            srcSm={producto.imagenSm}
            srcLg={producto.imagenLg}
            sizes={SIZES_FICHA}
            alt={producto.nombre}
            pad="lg"
            prioridad
            className="rounded-xl border border-white/10"
          >
            {pct > 0 && <Badge className="absolute left-4 top-4 text-xs">-{pct}%</Badge>}
          </ProductImage>

          {/* Compra */}
          <div className="flex flex-col">
            <p className="font-mono text-xs uppercase tracking-widest text-marca">{[marcaVisible(producto), sub?.nombre ?? familia.nombre].filter(Boolean).join(' · ')}</p>
            <h1 className="mt-2 font-racing text-4xl sm:text-5xl font-extrabold uppercase leading-[0.95] text-texto">{producto.nombre}</h1>
            {producto.descripcion && <p className="mt-4 max-w-prose text-[15px] leading-relaxed text-neutral-300">{producto.descripcion}</p>}

            <Price value={precioFinal(producto)} antes={producto.precioOferta ? producto.precio : undefined} size="lg" className="mt-5" />
            <p className={`mt-3 inline-flex items-center gap-1.5 font-mono text-xs ${producto.stockPorConfirmar ? 'text-suave' : agotado ? 'text-red-400' : 'text-emerald-400'}`}>
              {producto.stockPorConfirmar ? 'Consultar disponibilidad' : agotado ? 'Agotado por ahora' : <><Check size={14} /> {producto.stock === 1 ? '1 unidad disponible' : `${producto.stock} unidades disponibles`}</>}
            </p>

            {/* Compatibilidad */}
            <div className="mt-6 rounded-md border border-white/10 bg-superficie p-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-suave">Compatibilidad</p>
              {conDatos ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {producto.compatibilidad.map((c, i) => (
                    <li key={i} className="rounded-sm border border-white/15 px-2 py-1 font-mono text-[11px] text-neutral-200">
                      {textoCompatibilidad(c)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-neutral-300">
                  Aún no publicamos la compatibilidad de este producto. Escríbenos con tu marca, modelo y año y te confirmamos antes de comprar.
                </p>
              )}
            </div>

            {/* Compra en línea (si está activa) o cotización por WhatsApp */}
            {/* key: al pasar a un producto relacionado, la cantidad vuelve a 1 */}
            <AgregarAlCarro key={producto.id} id={producto.id} nombre={producto.nombre} stock={producto.stock} visible={sePuedeComprar(producto)} />
            <Button
              size="lg"
              variant={sePuedeComprar(producto) ? 'secondary' : 'primary'}
              className={`${sePuedeComprar(producto) ? 'mt-3' : 'mt-6'} h-12 w-full`}
              href={whatsappLink(`${saludo()}, quiero cotizar "${producto.nombre}" (${sku})`)}
              leftIcon={<WhatsAppIcon size={18} />}
            >
              Cotizar por WhatsApp
            </Button>
            <Button
              variant="secondary"
              size="lg"
              className="mt-3 h-12"
              href={whatsappLink(`${saludo()}, ¿el producto "${producto.nombre}" (${sku}) le sirve a mi moto? Mi moto es: `)}
              leftIcon={<WhatsAppIcon size={18} className="text-whatsapp-texto" />}
            >
              ¿Le sirve a mi moto? Pregúntanos
            </Button>

            <ul className="mt-6 space-y-2 text-sm text-neutral-300">
              <li className="flex items-center gap-2"><Store size={16} className="text-marca" /> Retiro en tienda: {CONTACTO.direccion}</li>
              <li className="flex items-center gap-2"><Truck size={16} className="text-marca" /> {SITE.despacho}</li>
            </ul>
          </div>
        </div>

        {/* Ficha técnica */}
        <section className="mt-12 rounded-xl border border-white/10 bg-superficie p-5 sm:p-8">
          <h2 className="font-racing text-2xl font-extrabold uppercase text-texto">Ficha técnica</h2>
          <dl className="mt-4 divide-y divide-white/10">
            {filas.map(([k, v]) => (
              <div key={k} className="grid grid-cols-2 gap-4 py-2.5 font-mono text-xs">
                <dt className="uppercase tracking-wider text-suave">{k}</dt>
                <dd className="text-right text-texto">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Relacionados */}
        {parecidos.length > 0 && <section data-zona="ficha-parecidos" className="mt-14">
          <SectionHeader eyebrow={sub?.nombre ?? familia.nombre} title="También te puede" highlight="servir" />
          <div className="grid gap-3 sm:gap-5 grid-cols-2 lg:grid-cols-4">
            {parecidos.map((p) => <ProductoCard key={p.id} p={p} />)}
          </div>
        </section>}
      </div>
    </PageLayout>
  );
};

/** Cantidad y botón "Agregar al carro" de la ficha. */
function AgregarAlCarro({ id, nombre, stock, visible }: { id: string; nombre: string; stock: number; visible: boolean }) {
  const [cantidad, setCantidad] = React.useState(1);
  const { showToast } = useProducts();
  if (!visible) return null;
  // El mismo tope por línea que acepta la API (según el stock, máximo 20)
  const tope = Math.max(1, topeDe(id));
  return (
    <>
      <div className="mt-6 flex gap-3">
        <label className="sr-only" htmlFor="cantidad">Cantidad</label>
        <select id="cantidad" value={cantidad} onChange={(e) => setCantidad(Number(e.target.value))} className="h-12 rounded-md border border-white/15 bg-hundido/50 px-3 font-mono text-texto">
          {Array.from({ length: tope }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <Button
          size="lg"
          className="h-12 flex-1"
          onClick={() => {
            showToast(...avisoAgregado(nombre, cantidad, agregarAlCarro(id, cantidad)));
          }}
        >
          Agregar al carro
        </Button>
      </div>
      <p className="mt-2 text-xs text-suave">
        {tope < stock ? `Máximo ${tope} por pedido. ` : ''}Retiro en el local: pagas al confirmar. Despacho: lo cotizamos y te enviamos el total antes de cobrarte.
      </p>
    </>
  );
}
