/**
 * Acceso único a los datos del catálogo. Todo viene de la API (GET /v1/catalogo):
 * productos, motos y familias, con los cambios que el dueño hace en /admin ya aplicados.
 */
import type { CatalogoPublico } from '@motos360/shared';
import { pedir, urlImagen } from '../lib/api';
import { fijarFamilias } from './categorias';
import type { Familia, FamiliaId, Moto, Producto } from './types';

/** Evento que avisa a la tienda que el catálogo cambió y debe redibujarse. */
export const EVENTO_CATALOGO = 'motos360:catalogo';

/**
 * Catálogo vigente. Son arreglos que se actualizan en el lugar: siempre importa PRODUCTOS y MOTOS desde aquí.
 */
export const PRODUCTOS: Producto[] = [];
export const MOTOS: Moto[] = [];
let actualizado: string | null = null;
let cargado = false;

export const catalogoActualizado = () => actualizado;
/** true cuando el catálogo ya llegó de la API (al menos una vez). */
export const catalogoCargado = () => cargado;
/** Vuelve al estado de una pestaña recién abierta (lo usan las pruebas para simular una recarga). */
export const olvidarCatalogo = () => {
  cargado = false;
};

/** Las fotos subidas al panel viven en la API: se dejan con su dirección completa. */
const conImagenes = (p: Producto): Producto => ({ ...p, imagen: urlImagen(p.imagen), imagenSm: urlImagen(p.imagenSm), imagenLg: urlImagen(p.imagenLg) });
const conImagenesMoto = (m: Moto): Moto => ({
  ...m,
  imagenPrincipal: urlImagen(m.imagenPrincipal),
  imagenSm: urlImagen(m.imagenSm),
  imagenLg: urlImagen(m.imagenLg),
  imagenes: m.imagenes.map(urlImagen),
});

/** Deja el catálogo con los datos recibidos de la API. */
export function fijarCatalogo(c: CatalogoPublico, avisar = false) {
  fijarFamilias(c.familias);
  PRODUCTOS.splice(0, PRODUCTOS.length, ...c.productos.map(conImagenes));
  MOTOS.splice(0, MOTOS.length, ...c.motos.map(conImagenesMoto));
  actualizado = c.actualizado;
  cargado = true;
  if (avisar && typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO));
}

/** Descarga el catálogo desde la API. Falla con ErrorApi si la API no responde. */
export async function cargarCatalogo(avisar = false) {
  const c = await pedir<CatalogoPublico>('/v1/catalogo', { publico: true, timeoutMs: 12000 });
  fijarCatalogo(c, avisar);
  return c;
}

/** Las motos con precio 0 se muestran como "Precio a consultar". */
export const tienePrecio = (m: Pick<Moto, 'precio'>) => m.precio > 0;

export const getProducto = (id: string | undefined) => PRODUCTOS.find((p) => p.id === id);
export const getMoto = (id: string | undefined) => MOTOS.find((m) => m.id === id);

/** Marca para mostrar: los productos sin marca visible en la foto quedan como 'Genérico' y no se muestran. */
export const marcaVisible = (p: Producto) => (p.marca === 'Genérico' ? '' : p.marca);

/** Precio que paga el cliente (el de oferta si existe). */
export const precioFinal = (p: Producto) => p.precioOferta ?? p.precio;

export const descuentoPct = (p: Producto) =>
  p.precioOferta ? Math.round((1 - p.precioOferta / p.precio) * 100) : 0;

export const productosPorFamilia = (familia: FamiliaId, subcategoria?: string) =>
  PRODUCTOS.filter((p) => p.categoria === familia && (!subcategoria || p.subcategoria === subcategoria));

export const contarPorFamilia = (familia: FamiliaId, subcategorias?: string[]) =>
  PRODUCTOS.filter((p) => p.categoria === familia && (!subcategorias || subcategorias.includes(p.subcategoria))).length;

/** Subcategorías que tienen algo a la venta: una con todo oculto no se ofrece en el menú ni en los filtros. */
export const subcategoriasConProductos = (f: Familia) => f.subcategorias.filter((s) => contarPorFamilia(f.id, [s.slug]) > 0);

export const productosEnOferta = () => PRODUCTOS.filter((p) => p.precioOferta);

/** Productos de la misma subcategoría (y si faltan, de la misma familia). */
export function relacionados(p: Producto, n = 4): Producto[] {
  const misma = PRODUCTOS.filter((x) => x.id !== p.id && x.categoria === p.categoria && x.subcategoria === p.subcategoria);
  const familia = PRODUCTOS.filter((x) => x.id !== p.id && x.categoria === p.categoria && x.subcategoria !== p.subcategoria);
  return [...misma, ...familia].slice(0, n);
}
