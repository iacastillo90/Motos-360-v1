import { compatibleCon, type CatalogoPublico, type Familia, type FamiliaId, type Moto, type MotoBuscada, type Producto } from '@motos360/shared';
import { noEncontrado } from '../../lib/errores';
import { stockPublicado } from '../inventario-externo/inventario-externo';
import { aFamilia, FamiliaModel } from './familia.model';
import { aMoto, MotoModel } from './moto.model';
import { aProducto, ProductoModel, stockPorConfirmar, type IProducto } from './producto.model';

/** Producto público: el stock es el que se puede vender en línea (descuenta el margen de seguridad de la tarea 2.5). El de muestra no se publica. */
const aPublico = (d: IProducto): Producto => ({ ...aProducto(d), ...(stockPorConfirmar(d) ? { stock: 0, stockPorConfirmar: true as const } : { stock: stockPublicado(d) }) });

/** Lo que ve la tienda: ni oculto ni borrado. */
export const visibles = { oculto: { $ne: true }, eliminadoEn: null };

export async function listarFamilias(): Promise<Familia[]> {
  const docs = await FamiliaModel.find().sort({ orden: 1 }).lean();
  return docs.map(aFamilia);
}

export const existeFamilia = async (id: FamiliaId) => !!(await FamiliaModel.exists({ _id: id }));

export interface FiltroProductos {
  familia?: FamiliaId;
  subcategoria?: string;
  q?: string;
  oferta?: boolean;
  /** Solo los confirmados como compatibles con esta moto. */
  moto?: MotoBuscada;
}

export async function listarProductos(f: FiltroProductos = {}): Promise<Producto[]> {
  const filtro: Record<string, unknown> = { ...visibles };
  if (f.familia) filtro.categoria = f.familia;
  if (f.subcategoria) filtro.subcategoria = f.subcategoria;
  if (f.oferta) filtro.precioOferta = { $gt: 0 };
  if (f.q) filtro.$text = { $search: f.q };
  const docs = await ProductoModel.find(filtro).sort({ orden: 1 }).lean();
  const productos = docs.map(aPublico);
  return f.moto ? productos.filter((p) => compatibleCon(p, f.moto!)) : productos;
}

/** Minúsculas y sin tildes: así compara el buscador de texto (MCP y asistente). */
export const normalizarBusqueda = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Texto donde se busca un producto: nombre, marca, subcategoría, descripción y SKU. */
export const textoBuscable = (p: Producto) => normalizarBusqueda([p.nombre, p.marca, p.subcategoria, p.descripcion ?? '', p.sku ?? ''].join(' '));

export interface Busqueda {
  texto?: string;
  familia?: string;
  moto?: MotoBuscada;
}

/**
 * Búsqueda por texto del catálogo publicado: todas las palabras (sin tildes ni mayúsculas) tienen que
 * estar en el nombre, la marca, la subcategoría, la descripción o el SKU. La usan el servidor MCP
 * (buscar_productos) y el asistente de la tienda; `texto` puede venir con su caché ya calculada.
 */
export function filtrarPorTexto(productos: Producto[], b: Busqueda, texto: (p: Producto) => string = textoBuscable): Producto[] {
  const palabras = normalizarBusqueda(b.texto ?? '').split(/\s+/).filter(Boolean);
  return productos.filter((p) => (!b.familia || p.categoria === b.familia) && (!b.moto || compatibleCon(p, b.moto)) && palabras.every((w) => texto(p).includes(w)));
}

export async function buscarProductos(b: Busqueda): Promise<Producto[]> {
  return filtrarPorTexto(await listarProductos(), b);
}

export async function obtenerProducto(slug: string): Promise<Producto> {
  const d = await ProductoModel.findOne({ slug, ...visibles }).lean();
  if (!d) throw noEncontrado('Producto');
  return aPublico(d);
}

export async function listarMotos(): Promise<Moto[]> {
  const docs = await MotoModel.find(visibles).sort({ orden: 1 }).lean();
  return docs.map(aMoto);
}

export async function obtenerMoto(slug: string): Promise<Moto> {
  const d = await MotoModel.findOne({ slug, ...visibles }).lean();
  if (!d) throw noEncontrado('Moto');
  return aMoto(d);
}

/** Fecha del último cambio en productos o motos (para que la tienda sepa si hay novedades). */
export async function ultimoCambio(): Promise<string | null> {
  const [p, m] = await Promise.all([
    ProductoModel.findOne().sort({ updatedAt: -1 }).select('updatedAt').lean(),
    MotoModel.findOne().sort({ updatedAt: -1 }).select('updatedAt').lean(),
  ]);
  const fechas = [p?.updatedAt, m?.updatedAt].filter((x): x is Date => !!x).map((x) => x.getTime());
  return fechas.length ? new Date(Math.max(...fechas)).toISOString() : null;
}

export async function catalogoPublico(): Promise<CatalogoPublico> {
  const [familias, productos, motos, actualizado] = await Promise.all([listarFamilias(), listarProductos(), listarMotos(), ultimoCambio()]);
  return { familias, productos, motos, actualizado };
}
