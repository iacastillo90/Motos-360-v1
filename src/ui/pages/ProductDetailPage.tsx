import React, { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Check, ChevronRight, Minus, Plus, ShoppingCart, Store, Truck } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { ProductoCard } from '../components/molecules/ProductoCard';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { Button } from '../components/atoms/Button';
import { Badge } from '../components/atoms/Badge';
import { Price } from '../components/atoms/Price';
import { ProductImage } from '../components/atoms/ProductImage';
import { SectionHeader } from '../components/home/shared';
import { descuentoPct, getMoto, marcaVisible, getProducto, precioFinal, relacionados, tieneDatosCompatibilidad } from '../../data/catalogo';
import { getFamilia, getSubcategoria } from '../../data/categorias';
import { CONTACTO, FUNCIONES, SITE, formatCLP, whatsappLink } from '../../config/site';
import { useProducts } from '../../core/application/useProducts';

/** Ficha única de producto (todo lo que no es moto). Fuente: src/data/catalogo.json */
export const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { addToCart } = useProducts();
  const [cantidad, setCantidad] = useState(1);
  const producto = getProducto(id);

  // Las motos tienen su propia ficha
  if (!producto && getMoto(id)) return <Navigate to={`/motos/${id}`} replace />;

  if (!producto) {
    return (
      <PageLayout title="Producto no encontrado" noindex>
        <section className="mx-auto max-w-3xl px-4 py-24 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-marca">Producto no encontrado</p>
          <h1 className="mt-3 font-racing text-4xl font-extrabold uppercase text-texto">Este producto ya no está en el catálogo</h1>
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
            <Link to="/repuestos" className="rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase tracking-wider text-texto hover:bg-marca-claro">Ver repuestos</Link>
            <a href={whatsappLink('Hola Motos 360, busco un producto que no encontré en el catálogo')} target="_blank" rel="noopener noreferrer" className="rounded-md border border-white/20 px-6 py-3 font-racing font-bold uppercase tracking-wider text-texto hover:border-[#25D366]">Consultar por WhatsApp</a>
          </div>
        </section>
      </PageLayout>
    );
  }

  const familia = getFamilia(producto.categoria);
  const sub = getSubcategoria(producto.categoria, producto.subcategoria);
  const pct = descuentoPct(producto);
  const agotado = producto.stock <= 0;
  const conDatos = tieneDatosCompatibilidad(producto);
  const sku = producto.sku ?? producto.id.toUpperCase();

  const filas: [string, string][] = [
    ['SKU', sku],
    ...(marcaVisible(producto) ? [['Marca', producto.marca] as [string, string]] : []),
    ['Familia', familia.nombre],
    ['Subcategoría', sub?.nombre ?? producto.subcategoria],
    ...(producto.specs ?? []).map((s) => [s.nombre, s.valor] as [string, string]),
  ];

  return (
    <PageLayout title={producto.nombre} description={producto.descripcion || `${producto.nombre} ${producto.marca} en Motos 360. ${sub?.nombre ?? familia.nombre} con despacho a todo Chile y retiro en Lira 683, Santiago Centro.`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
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
          <ProductImage src={producto.imagenLg || producto.imagen} alt={producto.nombre} pad="lg" lazy={false} className="rounded-xl border border-white/10">
            {pct > 0 && <Badge className="absolute left-4 top-4 text-xs">-{pct}%</Badge>}
          </ProductImage>

          {/* Compra */}
          <div className="flex flex-col">
            <p className="font-mono text-xs uppercase tracking-widest text-marca">{[marcaVisible(producto), sub?.nombre ?? familia.nombre].filter(Boolean).join(' · ')}</p>
            <h1 className="mt-2 font-racing text-4xl sm:text-5xl font-extrabold uppercase leading-[0.95] text-texto">{producto.nombre}</h1>
            {producto.descripcion && <p className="mt-4 max-w-prose text-[15px] leading-relaxed text-neutral-300">{producto.descripcion}</p>}

            <Price value={precioFinal(producto)} antes={producto.precioOferta ? producto.precio : undefined} size="lg" className="mt-5" />
            <p className={`mt-3 inline-flex items-center gap-1.5 font-mono text-xs ${producto.stockPorConfirmar ? 'text-suave' : agotado ? 'text-red-400' : 'text-emerald-400'}`}>
              {producto.stockPorConfirmar ? 'Consultar disponibilidad' : agotado ? 'Agotado por ahora' : <><Check size={14} /> {producto.stock} unidades disponibles</>}
            </p>

            {/* Compatibilidad */}
            <div className="mt-6 rounded-md border border-white/10 bg-superficie p-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-suave">Compatibilidad</p>
              {conDatos ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {producto.compatibilidad.map((c, i) => (
                    <li key={i} className="rounded-sm border border-white/15 px-2 py-1 font-mono text-[11px] text-neutral-200">
                      {c.marca} {c.modelo}{c.anioDesde ? ` ${c.anioDesde}${c.anioHasta && c.anioHasta !== c.anioDesde ? `–${c.anioHasta}` : ''}` : ''}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-neutral-300">
                  Aún no publicamos la compatibilidad de este producto. Escríbenos con tu marca, modelo y año y te confirmamos antes de comprar.
                </p>
              )}
            </div>

            {/* Cantidad y agregar (con la tienda online apagada, se cotiza por WhatsApp) */}
            {FUNCIONES.tiendaOnline ? (
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <div className="flex h-12 items-center justify-between rounded-md border border-white/15 bg-fondo sm:w-36">
                <button type="button" onClick={() => setCantidad((c) => Math.max(1, c - 1))} className="h-full px-4 text-neutral-300 hover:text-texto" aria-label="Restar uno"><Minus size={16} /></button>
                <span className="font-mono text-base font-bold text-texto" aria-live="polite">{cantidad}</span>
                <button type="button" onClick={() => setCantidad((c) => Math.min(producto.stock, c + 1))} disabled={cantidad >= producto.stock} className="h-full px-4 text-neutral-300 hover:text-texto disabled:opacity-30" aria-label="Sumar uno"><Plus size={16} /></button>
              </div>
              <Button size="lg" className="h-12 flex-1" disabled={agotado} onClick={() => addToCart(producto.id, 'producto', cantidad)} leftIcon={<ShoppingCart size={18} />}>
                Agregar al carrito · {formatCLP(precioFinal(producto) * cantidad)}
              </Button>
            </div>
            ) : (
              <Button
                size="lg"
                className="mt-6 h-12 w-full"
                href={whatsappLink(`Hola Motos 360, quiero cotizar "${producto.nombre}" (${sku})`)}
                leftIcon={<WhatsAppIcon size={18} />}
              >
                Cotizar por WhatsApp
              </Button>
            )}
            <Button
              variant="secondary"
              size="lg"
              className="mt-3 h-12"
              href={whatsappLink(`Hola Motos 360, ¿el producto "${producto.nombre}" (${sku}) le sirve a mi moto? Mi moto es: `)}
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
        <section className="mt-14">
          <SectionHeader eyebrow={sub?.nombre ?? familia.nombre} title="También te puede" highlight="servir" />
          <div className="grid gap-3 sm:gap-5 grid-cols-2 lg:grid-cols-4">
            {relacionados(producto).map((p) => <ProductoCard key={p.id} p={p} />)}
          </div>
        </section>
      </div>
    </PageLayout>
  );
};
