import React, { useState } from 'react';
import { Check, ShoppingCart, Store, Truck, MessageCircle } from 'lucide-react';
import { ProductImage } from '@/ui/components/atoms/ProductImage';
import { Price } from '@/ui/components/atoms/Price';
import { Badge } from '@/ui/components/atoms/Badge';
import { buttonClasses } from '@/ui/components/atoms/Button';
import { textoPlano } from '@/data/inventario-admin';
import { nombreSubcategoria } from '../catalogoAdmin';
import { CONTACTO, SITE, formatCLP } from '@/config/site';

/**
 * Vista previa de cómo verá el cliente el artículo en la tienda, con los mismos
 * componentes del sitio (foto, precio, insignia de oferta). Se actualiza mientras
 * el dueño escribe o sube fotos, antes de guardar.
 */
export interface DatosVistaPrevia {
  categoria: string;
  subcategoria: string;
  nombre: string;
  marca: string;
  precio: number;
  precioOferta?: number | null;
  stock: number;
  descripcion?: string;
  descripcionCorta?: string;
  imagen: string;
}

type Modo = 'tarjeta' | 'ficha';

export const VistaPreviaTienda: React.FC<{ datos: DatosVistaPrevia }> = ({ datos }) => {
  const [modo, setModo] = useState<Modo>('ficha');
  const esMoto = datos.categoria === 'motos';
  const precio = Number(datos.precio) || 0;
  const ofertaNum = Number(datos.precioOferta) || 0;
  // Igual que la tienda: la oferta solo vale si es menor al precio normal
  const oferta = ofertaNum > 0 && ofertaNum < precio ? ofertaNum : undefined;
  const pct = oferta ? Math.round((1 - oferta / precio) * 100) : 0;
  const stock = Math.max(0, Math.floor(Number(datos.stock) || 0));
  const agotado = !esMoto && stock <= 0;
  const marca = datos.marca && datos.marca !== 'Genérico' ? datos.marca : '';
  const sub = nombreSubcategoria(datos.categoria, datos.subcategoria);
  const eyebrow = [marca, sub].filter(Boolean).join(' · ');
  const nombre = datos.nombre?.trim() || 'Nombre del producto';
  const descripcion = textoPlano(datos.descripcion) || textoPlano(datos.descripcionCorta);
  const imagen = datos.imagen || '/img/placeholder.webp';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#DFE2E7] bg-white p-1 text-xs font-bold">
        {(['ficha', 'tarjeta'] as Modo[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            aria-pressed={modo === m}
            className={`rounded-lg px-3 py-2 transition-colors ${modo === m ? 'bg-[#141414] text-white' : 'text-[#575C66] hover:bg-[#F5F6F8]'}`}
          >
            {m === 'ficha' ? 'Página del artículo' : 'Tarjeta del catálogo'}
          </button>
        ))}
      </div>

      {/* Lienzo con los colores y letras de la tienda */}
      <div className="overflow-hidden rounded-2xl border border-black/10 bg-fondo p-4 text-texto shadow-xl" style={{ fontFamily: 'var(--font-body)' }} aria-label="Vista previa en la tienda">
        {modo === 'tarjeta' ? (
          <article className="mx-auto flex max-w-[260px] flex-col overflow-hidden rounded-xl border border-white/10 bg-superficie">
            <ProductImage src={imagen} alt="" ratio={esMoto ? '4/3' : '1/1'} lazy={false}>
              {pct > 0 && <Badge className="absolute left-3 top-3">-{pct}%</Badge>}
            </ProductImage>
            <div className="flex flex-1 flex-col p-4">
              <p className="truncate font-mono text-[10px] uppercase tracking-widest text-suave">{eyebrow || ' '}</p>
              <h3 className="mt-1 line-clamp-2 font-racing text-lg font-bold uppercase leading-tight text-texto">{nombre}</h3>
              <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                <Price value={esMoto ? precio || undefined : oferta ?? precio} antes={oferta ? precio : undefined} label={esMoto ? 'Precio lista' : undefined} />
                {!esMoto && (
                  <span className={`font-mono text-[10px] ${agotado ? 'text-red-400' : stock > 3 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {agotado ? 'Agotado' : `Stock: ${stock}`}
                  </span>
                )}
              </div>
              <span className={`${buttonClasses(esMoto ? 'whatsapp' : 'primary', 'sm', true)} mt-3 ${agotado ? 'opacity-40' : ''}`} aria-hidden="true">
                {esMoto ? <MessageCircle size={15} /> : <ShoppingCart size={15} />}
                {esMoto ? 'Cotizar por WhatsApp' : 'Agregar'}
              </span>
            </div>
          </article>
        ) : (
          <div>
            <div className="relative overflow-hidden rounded-xl border border-white/10">
              <ProductImage src={imagen} alt="" ratio={esMoto ? '4/3' : '1/1'} pad="md" lazy={false}>
                {pct > 0 && <Badge className="absolute left-3 top-3">-{pct}%</Badge>}
              </ProductImage>
            </div>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-marca">{eyebrow || ' '}</p>
            <p className="mt-1 font-racing text-2xl font-extrabold uppercase leading-[0.95] text-texto">{nombre}</p>
            {descripcion ? (
              <p className="mt-3 text-[13px] leading-relaxed text-neutral-300">{descripcion}</p>
            ) : (
              <p className="mt-3 rounded-md border border-dashed border-amber-400/50 p-2 text-[12px] text-amber-300">
                Sin descripción todavía. Escribe una para que el cliente sepa qué está comprando.
              </p>
            )}
            <Price value={esMoto ? precio || undefined : oferta ?? precio} antes={oferta ? precio : undefined} size="md" label={esMoto ? 'Precio de lista' : undefined} className="mt-4" />
            {!esMoto && (
              <p className={`mt-2 inline-flex items-center gap-1.5 font-mono text-[11px] ${agotado ? 'text-red-400' : 'text-emerald-400'}`}>
                {agotado ? 'Agotado por ahora' : <><Check size={13} /> {stock} unidades disponibles</>}
              </p>
            )}
            <span className={`${buttonClasses(esMoto ? 'whatsapp' : 'primary', 'md', true)} mt-4 ${agotado ? 'opacity-40' : ''}`} aria-hidden="true">
              {esMoto ? <MessageCircle size={16} /> : <ShoppingCart size={16} />}
              {esMoto ? 'Cotizar por WhatsApp' : `Agregar al carrito · ${formatCLP(oferta ?? precio)}`}
            </span>
            <ul className="mt-4 space-y-1.5 text-[12px] text-neutral-300">
              <li className="flex items-center gap-2"><Store size={14} className="text-marca" /> Retiro en tienda: {CONTACTO.direccion}</li>
              <li className="flex items-center gap-2"><Truck size={14} className="text-marca" /> {SITE.despacho}</li>
            </ul>
          </div>
        )}
      </div>
      <p className="px-1 text-[11px] text-[#575C66]">
        Así lo verá el cliente al guardar como publicado. Los cambios aparecen en la tienda al instante.
      </p>
    </div>
  );
};
