/**
 * Edición de productos y motos desde el panel.
 *
 * Cada edición describe el estado deseado respecto del ORIGINAL (igual que el panel PHP anterior):
 * lo que no viene, vuelve al valor original. Así "Restaurar original" es simplemente una edición vacía.
 */
import { FAMILIA_SIN_ASIGNAR, NOMBRE_FAMILIA_SIN_ASIGNAR, SUBCATEGORIA_SIN_ASIGNAR, slugDe, type EdicionFichaMoto, type FilaNueva, type EdicionFichaProducto, type EdicionItem, type FamiliaId, type ItemAdmin, type NuevaMoto, type NuevoProducto, type TipoItem } from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { FamiliaModel } from '../catalogo/familia.model';
import { MotoModel, type MotoDoc } from '../catalogo/moto.model';
import { aCompatibilidad, COLACION_SKU, ProductoModel, stockPorConfirmar, type ProductoDoc } from '../catalogo/producto.model';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { reservarFotos } from '../fotos/fotos.service';
import { ajustarDesdeFicha, anotarStockInicial } from '../inventario/inventario.service';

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
    grupo: f?.nombre ?? (p.categoria === FAMILIA_SIN_ASIGNAR ? NOMBRE_FAMILIA_SIN_ASIGNAR : p.categoria),
    subgrupo: f?.subs.get(p.subcategoria) ?? (p.subcategoria === SUBCATEGORIA_SIN_ASIGNAR ? 'Por asignar' : p.subcategoria),
    precio: p.precio,
    descripcion: p.descripcion ?? '',
    imagen: p.imagenLg || p.imagen,
    imagenSm: p.imagenSm || p.imagen,
    href: `/producto/${p.slug}`,
    oculto: !!p.oculto,
    editado: !!p.editadoEn,
    editadoEn: fecha(p.editadoEn),
    ...(stockPorConfirmar(p) ? { stockPorConfirmar: true as const } : {}),
    ficha: {
      categoria: p.categoria,
      subcategoria: p.subcategoria,
      marca: p.marca ?? 'Genérico',
      stock: p.stock ?? 0,
      stockMinimo: p.stockMinimo ?? 0,
      ...(p.sku ? { sku: p.sku } : {}),
      manual: !!p.manual,
      compatibilidad: aCompatibilidad(p.compatibilidad),
      specs: (p.specs ?? []).map((x) => ({ nombre: x.nombre, valor: x.valor })),
    },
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
    ficha: {
      tipo: m.tipo, marca: m.marca, modelo: m.modelo, anio: m.anio, cilindrada: m.cilindrada,
      potencia: m.potencia ?? '', peso: m.peso ?? '', freno: m.freno ?? '',
      galeria: (o.imagenes ?? []).slice(1),
    },
    original: { nombre: o.nombre, precio: o.precio, descripcion: o.descripcion ?? '', imagen: o.imagenLg || o.imagenPrincipal, imagenSm: o.imagenSm || o.imagenPrincipal },
  };
}

const vigentes = { eliminadoEn: null };

export async function listarItems(): Promise<ItemAdmin[]> {
  const [fam, productos, motos] = await Promise.all([
    familias(),
    ProductoModel.find(vigentes).sort({ categoria: 1, orden: 1 }),
    MotoModel.find(vigentes).sort({ orden: 1 }),
  ]);
  return [...productos.map((p) => productoAItem(p, fam)), ...motos.map(motoAItem)];
}

export async function obtenerItem(tipo: TipoItem, slug: string): Promise<ItemAdmin> {
  if (tipo === 'producto') {
    const p = await ProductoModel.findOne({ slug, ...vigentes });
    if (!p) throw noEncontrado('Producto');
    return productoAItem(p, await familias());
  }
  const m = await MotoModel.findOne({ slug, ...vigentes });
  if (!m) throw noEncontrado('Moto');
  return motoAItem(m);
}

const texto = (nuevo: string | undefined, original: string) => (nuevo && nuevo.trim() ? nuevo.trim() : original);

/** Deja el producto como lo pide la edición (lo que falta vuelve al original). */
export function aplicarAProducto(p: ProductoDoc, e: EdicionItem) {
  // Los creados desde el Excel no tienen familia: no pueden salir en la tienda hasta tenerla
  if (!e.oculto && p.categoria === FAMILIA_SIN_ASIGNAR) {
    throw new ErrorHttp(400, 'Asígnale una familia en su ficha antes de mostrarlo en la tienda', { oculto: 'Primero asígnale una familia' });
  }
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
    const p = await ProductoModel.findOne({ slug, ...vigentes });
    if (!p) throw noEncontrado('Producto');
    await reservarFotos(e.foto, p);
    aplicarAProducto(p, e);
    await p.save();
    invalidarCatalogo();
    return productoAItem(p, await familias());
  }
  if (e.precioOferta != null) throw new ErrorHttp(400, 'Las motos no tienen precio de oferta');
  const m = await MotoModel.findOne({ slug, ...vigentes });
  if (!m) throw noEncontrado('Moto');
  await reservarFotos(e.foto, m);
  aplicarAMoto(m, e);
  await m.save();
  invalidarCatalogo();
  return motoAItem(m);
}

export const restaurarItem = (tipo: TipoItem, slug: string) => editarItem(tipo, slug, {});

/* ---------- Ficha, altas y bajas ---------- */

async function exigirSubcategoria(familia: FamiliaId, sub: string) {
  const f = await FamiliaModel.findById(familia).lean();
  if (!f || !(f.subcategorias ?? []).some((s) => s.slug === sub)) {
    throw new ErrorHttp(400, 'Esa subcategoría no existe en la familia elegida', { subcategoria: 'Elige una subcategoría de la familia' });
  }
}

const skuUsado = (sku: string, nombre?: string) =>
  new ErrorHttp(409, `El SKU ${sku} ya lo tiene ${nombre ? `"${nombre}"` : 'otro producto'}`, { sku: `Ya lo tiene ${nombre ? `"${nombre}"` : 'otro producto'}` });

/** El producto vigente que ya usa ese SKU (sin distinguir mayúsculas), aparte de `slug`. */
export const conSku = (sku: string, slug?: string) =>
  ProductoModel.findOne({ sku, ...vigentes, ...(slug ? { slug: { $ne: slug } } : {}) }).collation(COLACION_SKU).select('slug nombre').lean();

async function exigirSkuLibre(sku: string, slug?: string) {
  const otro = await conSku(sku, slug);
  if (otro) throw skuUsado(sku, otro.nombre);
}

/** Guarda y, si otra persona tomó el mismo SKU en ese segundo (índice sku_unico), responde el mismo 409. */
export async function guardarConSku<T>(sku: string | undefined, guardar: () => Promise<T>): Promise<T> {
  try {
    return await guardar();
  } catch (e) {
    const { code, keyPattern } = e as { code?: number; keyPattern?: Record<string, unknown> };
    if (code === 11000 && keyPattern?.sku) throw skuUsado(sku ?? '');
    throw e;
  }
}

/**
 * Ficha del producto. Si cambia el stock, se guarda con el servicio de inventario y queda como
 * ajuste ("Editado en la ficha del producto") a nombre de `por`.
 */
export async function editarFichaProducto(slug: string, f: EdicionFichaProducto, por: string): Promise<ItemAdmin> {
  const p = await ProductoModel.findOne({ slug, ...vigentes });
  if (!p) throw noEncontrado('Producto');
  if (f.sku && f.sku !== p.sku) await exigirSkuLibre(f.sku, slug);
  const categoria = f.categoria ?? p.categoria;
  const subcategoria = f.subcategoria ?? p.subcategoria;
  // Un producto creado desde el Excel sigue "sin familia" mientras no le elijan una: se puede guardar igual
  const sigueSinFamilia = categoria === FAMILIA_SIN_ASIGNAR && p.categoria === FAMILIA_SIN_ASIGNAR && subcategoria === p.subcategoria;
  if ((f.categoria || f.subcategoria) && !sigueSinFamilia) await exigirSubcategoria(categoria, subcategoria);
  p.categoria = categoria;
  p.subcategoria = subcategoria;
  if (f.marca !== undefined) p.marca = f.marca;
  if (f.stockMinimo !== undefined) p.stockMinimo = f.stockMinimo;
  // Ponerle SKU confirma el stock de muestra; volver a guardar el que ya tenía, no
  if (f.sku && f.sku !== p.sku) p.stockDeMuestra = false;
  if (f.sku !== undefined) p.sku = f.sku || undefined;
  if (f.manual !== undefined) p.manual = f.manual;
  if (f.compatibilidad) p.set('compatibilidad', f.compatibilidad);
  if (f.specs) p.set('specs', f.specs.length ? f.specs : undefined);
  // El stock no se guarda con save(): pasa por el inventario para quedar registrado como ajuste
  await guardarConSku(p.sku, () => p.save());
  invalidarCatalogo();
  if (f.stock !== undefined) {
    const mov = await ajustarDesdeFicha(slug, f.stock, por);
    if (mov) p.stock = mov.stockDespues;
    p.stockDeMuestra = false;
  }
  return productoAItem(p, await familias());
}

export async function editarFichaMoto(slug: string, f: EdicionFichaMoto): Promise<ItemAdmin> {
  const m = await MotoModel.findOne({ slug, ...vigentes });
  if (!m) throw noEncontrado('Moto');
  const { galeria, ...resto } = f;
  await reservarFotos(galeria, m);
  m.set(resto);
  if (galeria) {
    const o = m.original!;
    o.imagenes = [o.imagenes?.[0] ?? o.imagenLg, ...galeria];
    m.imagenes = [m.imagenes?.[0] ?? m.imagenLg, ...galeria];
    m.markModified('original');
  }
  await m.save();
  invalidarCatalogo();
  return motoAItem(m);
}

/** Dirección única a partir del nombre: si ya existe, agrega -2, -3... */
async function slugLibre(nombre: string, Modelo: typeof ProductoModel | typeof MotoModel) {
  const base = slugDe(nombre);
  for (let i = 1; i < 500; i++) {
    const s = i === 1 ? base : `${base.slice(0, 74)}-${i}`;
    if (!(await (Modelo as typeof ProductoModel).exists({ slug: s }))) return s;
  }
  throw new ErrorHttp(409, 'No se pudo armar una dirección única para ese nombre');
}

export const SIN_FOTO = '/img/placeholder.webp';

/** Producto nuevo. Si trae stock, queda como primera entrada del inventario a nombre de `por`. */
export async function crearProducto(n: NuevoProducto, por: string): Promise<ItemAdmin> {
  await exigirSubcategoria(n.categoria, n.subcategoria);
  if (n.sku) await exigirSkuLibre(n.sku);
  const slug = await slugLibre(n.nombre, ProductoModel);
  const ultimo = await ProductoModel.findOne({ categoria: n.categoria }).sort({ orden: -1 }).select('orden').lean();
  await reservarFotos(n.foto);
  const imagen = n.foto?.grande ?? SIN_FOTO;
  const imagenSm = n.foto?.chica ?? SIN_FOTO;
  const vitrina = {
    nombre: n.nombre, precio: n.precio, ...(n.precioOferta ? { precioOferta: n.precioOferta } : {}),
    descripcion: n.descripcion, imagen, imagenLg: imagen, imagenSm,
  };
  const p = await guardarConSku(n.sku, () => ProductoModel.create({
    slug, ...vitrina, categoria: n.categoria, subcategoria: n.subcategoria, marca: n.marca, stock: n.stock,
    ...(n.sku ? { sku: n.sku } : {}), compatibilidad: n.compatibilidad, ...(n.specs.length ? { specs: n.specs } : {}),
    demo: false, oculto: false, orden: (ultimo?.orden ?? 0) + 1, editadoEn: null, eliminadoEn: null, creadoEnPanel: true,
    original: vitrina,
  }));
  invalidarCatalogo();
  await anotarStockInicial(slug, n.stock, por);
  return productoAItem(p, await familias());
}

/** Dónde va un producto en el catálogo. */
export interface Ubicacion {
  categoria: FamiliaId;
  subcategoria: string;
}

/**
 * Producto creado desde el Excel del dueño, sin foto. Si el archivo no trae su familia (`ubicacion`),
 * queda oculto y sin familia hasta que lo completen. El precio queda tal como viene. Devuelve su dirección.
 */
export async function crearImportado(n: FilaNueva, ubicacion: Ubicacion | undefined, por: string): Promise<string> {
  const { categoria, subcategoria } = ubicacion ?? { categoria: FAMILIA_SIN_ASIGNAR, subcategoria: SUBCATEGORIA_SIN_ASIGNAR };
  const slug = await slugLibre(n.nombre, ProductoModel);
  const ultimo = await ProductoModel.findOne({ categoria }).sort({ orden: -1 }).select('orden').lean();
  const vitrina = { nombre: n.nombre, precio: n.precio, descripcion: '', imagen: SIN_FOTO, imagenLg: SIN_FOTO, imagenSm: SIN_FOTO };
  await guardarConSku(n.sku, () => ProductoModel.create({
    slug, ...vitrina, categoria, subcategoria, marca: 'Genérico', stock: n.stock, sku: n.sku,
    compatibilidad: n.compatibilidad ?? [], demo: false, oculto: !(ubicacion && n.visible), orden: (ultimo?.orden ?? 0) + 1, editadoEn: null, eliminadoEn: null, creadoEnPanel: true,
    original: vitrina,
  }));
  await anotarStockInicial(slug, n.stock, por);
  return slug;
}

export async function crearMoto(n: NuevaMoto): Promise<ItemAdmin> {
  const slug = await slugLibre(n.nombre, MotoModel);
  const ultimo = await MotoModel.findOne().sort({ orden: -1 }).select('orden').lean();
  await reservarFotos(n.foto);
  const principal = n.foto?.grande ?? SIN_FOTO;
  const chica = n.foto?.chica ?? SIN_FOTO;
  const vitrina = { nombre: n.nombre, precio: n.precio, descripcion: n.descripcion, imagenPrincipal: principal, imagenLg: principal, imagenSm: chica, imagenes: [principal] };
  const m = await MotoModel.create({
    slug, ...vitrina, tipo: n.tipo, marca: n.marca, modelo: n.modelo, anio: n.anio, cilindrada: n.cilindrada,
    potencia: n.potencia, peso: n.peso, freno: n.freno,
    demo: false, oculto: false, orden: (ultimo?.orden ?? 0) + 1, editadoEn: null, eliminadoEn: null, creadoEnPanel: true,
    original: vitrina,
  });
  invalidarCatalogo();
  return motoAItem(m);
}

/** Borra el producto o moto de la tienda y del panel (queda marcado como borrado en la base). */
export async function eliminarItem(tipo: TipoItem, slug: string) {
  const Modelo = (tipo === 'producto' ? ProductoModel : MotoModel) as typeof ProductoModel;
  const r = await Modelo.updateOne({ slug, ...vigentes }, { $set: { eliminadoEn: new Date(), oculto: true } });
  if (!r.matchedCount) throw noEncontrado(tipo === 'producto' ? 'Producto' : 'Moto');
  invalidarCatalogo();
  return { ok: true as const };
}
