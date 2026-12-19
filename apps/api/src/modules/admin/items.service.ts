/**
 * Edición de productos y motos desde el panel.
 *
 * Cada edición describe el estado deseado respecto del ORIGINAL (igual que el panel PHP anterior):
 * lo que no viene, vuelve al valor original. Así "Restaurar original" es simplemente una edición vacía.
 */
import type { EdicionItem, ItemAdmin, TipoItem } from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { FamiliaModel } from '../catalogo/familia.model';
import { MotoModel, type MotoDoc } from '../catalogo/moto.model';
import { ProductoModel, type ProductoDoc } from '../catalogo/producto.model';

type Familias = Map<string, { nombre: string; subs: Map<string, string> }>;

async function familias(): Promise<Familias> {
  const docs = await FamiliaModel.find().lean();
  return new Map(docs.map((f) => [String(f._id), { nombre: f.nombre, subs: new Map((f.subcategorias ?? []).map((s) => [s.slug, s.nombre])) }]));
}

const fecha = (d?: Date | null) => (d ? d.toISOString() : null);

function productoAItem(p: ProductoDoc, fam: Familias): ItemAdmin {
  const f = fam.get(p.categoria);
  const o = p.original!;
  const item: ItemAdmin = {
    tipo: 'producto',
    id: p.slug,
    nombre: p.nombre,
    marca: p.marca === 'Genérico' ? '' : (p.marca ?? ''),
    grupo: f?.nombre ?? p.categoria,
    subgrupo: f?.subs.get(p.subcategoria) ?? p.subcategoria,
    precio: p.precio,
    descripcion: p.descripcion ?? '',
    imagen: p.imagenLg || p.imagen,
    imagenSm: p.imagenSm || p.imagen,
    href: `/producto/${p.slug}`,
    oculto: !!p.oculto,
    editado: !!p.editadoEn,
    editadoEn: fecha(p.editadoEn),
    original: { nombre: o.nombre, precio: o.precio, descripcion: o.descripcion ?? '', imagen: o.imagenLg || o.imagen, imagenSm: o.imagenSm || o.imagen },
  };
  if (p.precioOferta != null) item.precioOferta = p.precioOferta;
  if (o.precioOferta != null) item.original.precioOferta = o.precioOferta;
  return item;
}

function motoAItem(m: MotoDoc): ItemAdmin {
  const o = m.original!;
  return {
    tipo: 'moto',
    id: m.slug,
    nombre: m.nombre,
    marca: m.marca,
    grupo: 'Motos',
    subgrupo: m.tipo,
    precio: m.precio,
    descripcion: m.descripcion ?? '',
    imagen: m.imagenLg || m.imagenPrincipal,
    imagenSm: m.imagenSm || m.imagenPrincipal,
    href: `/motos/${m.slug}`,
    oculto: !!m.oculto,
    editado: !!m.editadoEn,
    editadoEn: fecha(m.editadoEn),
    original: { nombre: o.nombre, precio: o.precio, descripcion: o.descripcion ?? '', imagen: o.imagenLg || o.imagenPrincipal, imagenSm: o.imagenSm || o.imagenPrincipal },
  };
}

export async function listarItems(): Promise<ItemAdmin[]> {
  const [fam, productos, motos] = await Promise.all([
    familias(),
    ProductoModel.find().sort({ categoria: 1, orden: 1 }),
    MotoModel.find().sort({ orden: 1 }),
  ]);
  return [...productos.map((p) => productoAItem(p, fam)), ...motos.map(motoAItem)];
}

export async function obtenerItem(tipo: TipoItem, slug: string): Promise<ItemAdmin> {
  if (tipo === 'producto') {
    const p = await ProductoModel.findOne({ slug });
    if (!p) throw noEncontrado('Producto');
    return productoAItem(p, await familias());
  }
  const m = await MotoModel.findOne({ slug });
  if (!m) throw noEncontrado('Moto');
  return motoAItem(m);
}

const texto = (nuevo: string | undefined, original: string) => (nuevo && nuevo.trim() ? nuevo.trim() : original);

/** Deja el producto como lo pide la edición (lo que falta vuelve al original). */
export function aplicarAProducto(p: ProductoDoc, e: EdicionItem) {
  const o = p.original!;
  const precio = e.precio ?? o.precio;
  let oferta: number | undefined = e.precioOferta === undefined ? (o.precioOferta ?? undefined) : (e.precioOferta ?? undefined);
  if (oferta !== undefined && oferta >= precio) {
    // Si solo cambió el precio y la oferta original quedó por encima, se quita la oferta.
    if (e.precioOferta !== undefined) throw new ErrorHttp(400, 'La oferta debe ser menor que el precio normal', { precioOferta: 'La oferta debe ser menor que el precio normal' });
    oferta = undefined;
  }
  p.nombre = texto(e.nombre, o.nombre);
  p.precio = precio;
  p.precioOferta = oferta;
  p.descripcion = texto(e.descripcion, o.descripcion ?? '');
  if (e.foto) {
    p.imagen = e.foto.grande;
    p.imagenLg = e.foto.grande;
    p.imagenSm = e.foto.chica;
  } else {
    p.imagen = o.imagen;
    p.imagenLg = o.imagenLg;
    p.imagenSm = o.imagenSm;
  }
  p.oculto = !!e.oculto;
  const cambio =
    p.nombre !== o.nombre || p.precio !== o.precio || (p.precioOferta ?? null) !== (o.precioOferta ?? null) ||
    p.descripcion !== (o.descripcion ?? '') || !!e.foto || p.oculto;
  p.editadoEn = cambio ? new Date() : null;
}

export function aplicarAMoto(m: MotoDoc, e: EdicionItem) {
  const o = m.original!;
  m.nombre = texto(e.nombre, o.nombre);
  m.precio = e.precio ?? o.precio;
  m.descripcion = texto(e.descripcion, o.descripcion ?? '');
  if (e.foto) {
    m.imagenPrincipal = e.foto.grande;
    m.imagenLg = e.foto.grande;
    m.imagenSm = e.foto.chica;
    // La foto nueva pasa a ser la primera de la galería; las demás se mantienen.
    m.imagenes = [e.foto.grande, ...(o.imagenes ?? []).slice(1)];
  } else {
    m.imagenPrincipal = o.imagenPrincipal;
    m.imagenLg = o.imagenLg;
    m.imagenSm = o.imagenSm;
    m.imagenes = [...(o.imagenes ?? [])];
  }
  m.oculto = !!e.oculto;
  const cambio = m.nombre !== o.nombre || m.precio !== o.precio || m.descripcion !== (o.descripcion ?? '') || !!e.foto || m.oculto;
  m.editadoEn = cambio ? new Date() : null;
}

export async function editarItem(tipo: TipoItem, slug: string, e: EdicionItem): Promise<ItemAdmin> {
  if (tipo === 'producto') {
    const p = await ProductoModel.findOne({ slug });
    if (!p) throw noEncontrado('Producto');
    aplicarAProducto(p, e);
    await p.save();
    return productoAItem(p, await familias());
  }
  if (e.precioOferta != null) throw new ErrorHttp(400, 'Las motos no tienen precio de oferta');
  const m = await MotoModel.findOne({ slug });
  if (!m) throw noEncontrado('Moto');
  aplicarAMoto(m, e);
  await m.save();
  return motoAItem(m);
}

export const restaurarItem = (tipo: TipoItem, slug: string) => editarItem(tipo, slug, {});
