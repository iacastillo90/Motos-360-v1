/**
 * Acceso único a los datos del catálogo.
 * - Productos (todo lo que no es moto): src/data/catalogo.json
 * - Motos: src/data/motos-data.ts
 */
import catalogoJson from './catalogo.json';
import { MOTOS_DATA } from './motos-data';
import type { Compatibilidad, FamiliaId, Moto, Producto } from './types';

import { EVENTO_INVENTARIO } from './inventario-admin';
import { aplicarCambios, cargarCambios } from './cambios-servidor';

/** Catálogo tal como está en el repo, antes de los cambios del panel. */
export const PRODUCTOS_BASE = catalogoJson as Producto[];
export const MOTOS_BASE = MOTOS_DATA;

/**
 * Catálogo vigente: el del repo con los cambios que el dueño guardó en /admin (servidor PHP).
 * Son arreglos que se actualizan en el lugar: siempre importa PRODUCTOS y MOTOS desde aquí.
 */
export const PRODUCTOS: Producto[] = [];
export const MOTOS: Moto[] = [];

/** Vuelve a armar el catálogo con los últimos cambios conocidos y avisa a la tienda para redibujar. */
export function recargarCatalogo(avisar = false) {
  const { productos, motos } = aplicarCambios(PRODUCTOS_BASE, MOTOS_BASE);
  PRODUCTOS.splice(0, PRODUCTOS.length, ...productos);
  MOTOS.splice(0, MOTOS.length, ...motos);
  if (avisar && typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_INVENTARIO + ':tienda'));
}
recargarCatalogo();

/** Descarga los cambios publicados desde el panel y los aplica. Se llama una vez al abrir el sitio. */
export async function iniciarCatalogo(msMaximo?: number) {
  if (await cargarCambios(msMaximo)) recargarCatalogo(true);
}

export const getProducto = (id: string | undefined) => PRODUCTOS.find((p) => p.id === id);
export const getMoto = (id: string | undefined) => MOTOS.find((m) => m.id === id);

/** Precio que paga el cliente (el de oferta si existe). */
/** Marca para mostrar: los productos sin marca visible en la foto quedan como 'Genérico' y no se muestran. */
export const marcaVisible = (p: Producto) => (p.marca === 'Genérico' ? '' : p.marca);

export const precioFinal = (p: Producto) => p.precioOferta ?? p.precio;

export const descuentoPct = (p: Producto) =>
  p.precioOferta ? Math.round((1 - p.precioOferta / p.precio) * 100) : 0;

export const productosPorFamilia = (familia: FamiliaId, subcategoria?: string) =>
  PRODUCTOS.filter((p) => p.categoria === familia && (!subcategoria || p.subcategoria === subcategoria));

export const contarPorFamilia = (familia: FamiliaId, subcategorias?: string[]) =>
  PRODUCTOS.filter((p) => p.categoria === familia && (!subcategorias || subcategorias.includes(p.subcategoria))).length;

export const productosEnOferta = () => PRODUCTOS.filter((p) => p.precioOferta);

/** Productos de la misma subcategoría (y si faltan, de la misma familia). */
export function relacionados(p: Producto, n = 4): Producto[] {
  const misma = PRODUCTOS.filter((x) => x.id !== p.id && x.categoria === p.categoria && x.subcategoria === p.subcategoria);
  const familia = PRODUCTOS.filter((x) => x.id !== p.id && x.categoria === p.categoria && x.subcategoria !== p.subcategoria);
  return [...misma, ...familia].slice(0, n);
}

/* ---------- Compatibilidad por moto ---------- */

/** La moto que el cliente eligió en el buscador. */
export interface MotoBuscada {
  marca: string;
  modelo?: string;
  anio?: number;
}

/** Interpreta el parámetro ?moto= que arma el buscador: "Marca|Modelo|Año". */
export function parseMotoParam(valor: string | null): MotoBuscada | null {
  if (!valor) return null;
  const [marca, modelo, anio] = valor.split('|');
  if (!marca) return null;
  return { marca, modelo: modelo || undefined, anio: anio ? Number(anio) : undefined };
}

export const motoParam = (m: MotoBuscada) => [m.marca, m.modelo ?? '', m.anio ?? ''].join('|').replace(/\|+$/, '');

export const motoTexto = (m: MotoBuscada) => [m.marca, m.modelo, m.anio].filter(Boolean).join(' ');

const coincide = (c: Compatibilidad, m: MotoBuscada) =>
  c.marca.toLowerCase() === m.marca.toLowerCase() &&
  (!m.modelo || c.modelo.toLowerCase() === m.modelo.toLowerCase()) &&
  (!m.anio || ((c.anioDesde ?? -Infinity) <= m.anio && m.anio <= (c.anioHasta ?? Infinity)));

export const tieneDatosCompatibilidad = (p: Producto) => p.compatibilidad.length > 0;

export const esCompatible = (p: Producto, m: MotoBuscada) => p.compatibilidad.some((c) => coincide(c, m));
