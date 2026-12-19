/**
 * Carro de compras. Vive en el navegador (localStorage): solo guarda qué productos y cuántos.
 * Precios y stock siempre salen del catálogo vigente, y la API los vuelve a revisar al pagar.
 */
import { useSyncExternalStore } from 'react';
import { MAX_LINEAS_PEDIDO, MAX_UNIDADES_POR_PRODUCTO } from '@motos360/shared';
import { PRODUCTOS, precioFinal } from './catalogo';
import { contenido, sitioCargado } from './sitio';
import type { Producto } from './types';

const CLAVE = 'motos360:carro';
const EVENTO = 'motos360:carro';

export interface ItemCarro {
  productoId: string;
  cantidad: number;
}
export interface LineaCarro extends ItemCarro {
  producto: Producto;
  precio: number;
  subtotal: number;
  /** El stock bajó de lo que hay en el carro. */
  faltaStock: boolean;
}

/** true si el dueño tiene activa la venta en línea (Panel → Sitio → Tienda). */
export const ventaEnLinea = () => sitioCargado() && contenido().tienda.ventaEnLinea;

/** Se puede agregar al carro: tiene precio y stock. */
export const sePuedeComprar = (p: Producto) => ventaEnLinea() && precioFinal(p) > 0 && p.stock > 0;

function leer(): ItemCarro[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(v)
      ? v.filter((x) => typeof x?.productoId === 'string' && Number.isInteger(x?.cantidad) && x.cantidad > 0).slice(0, MAX_LINEAS_PEDIDO)
      : [];
  } catch {
    return [];
  }
}

let items = typeof localStorage === 'undefined' ? [] : leer();

function guardar(nuevos: ItemCarro[]) {
  items = nuevos.filter((i) => i.cantidad > 0);
  try {
    localStorage.setItem(CLAVE, JSON.stringify(items));
  } catch {
    /* modo privado: el carro dura lo que la pestaña */
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function agregarAlCarro(productoId: string, cantidad = 1) {
  const p = PRODUCTOS.find((x) => x.id === productoId);
  const tope = Math.min(MAX_UNIDADES_POR_PRODUCTO, p?.stock ?? 0);
  const actual = items.find((i) => i.productoId === productoId);
  if (actual) guardar(items.map((i) => (i === actual ? { ...i, cantidad: Math.min(tope, i.cantidad + cantidad) } : i)));
  else if (items.length < MAX_LINEAS_PEDIDO) guardar([...items, { productoId, cantidad: Math.min(tope, cantidad) }]);
}

export const cambiarCantidad = (productoId: string, cantidad: number) =>
  guardar(items.map((i) => (i.productoId === productoId ? { ...i, cantidad: Math.max(0, Math.min(MAX_UNIDADES_POR_PRODUCTO, Math.trunc(cantidad))) } : i)));
export const quitarDelCarro = (productoId: string) => guardar(items.filter((i) => i.productoId !== productoId));
export const vaciarCarro = () => guardar([]);

/** Líneas con los datos vigentes del catálogo; lo que ya no se vende queda fuera. */
export function lineasCarro(lista = items): LineaCarro[] {
  return lista.flatMap((i) => {
    const producto = PRODUCTOS.find((p) => p.id === i.productoId);
    if (!producto) return [];
    const precio = precioFinal(producto);
    if (!(precio > 0)) return [];
    return [{ ...i, producto, precio, subtotal: precio * i.cantidad, faltaStock: i.cantidad > producto.stock }];
  });
}

const suscribir = (cb: () => void) => {
  const alCambiar = (e: Event) => {
    // Otra pestaña cambió el carro
    if (e.type === 'storage') {
      if ((e as StorageEvent).key !== CLAVE) return;
      items = leer();
    }
    cb();
  };
  window.addEventListener(EVENTO, alCambiar);
  window.addEventListener('storage', alCambiar);
  return () => {
    window.removeEventListener(EVENTO, alCambiar);
    window.removeEventListener('storage', alCambiar);
  };
};

/** El carro, al día en todas las pestañas. */
export function useCarro() {
  const actuales = useSyncExternalStore(suscribir, () => items, () => items);
  const lineas = lineasCarro(actuales);
  return {
    lineas,
    unidades: lineas.reduce((s, l) => s + l.cantidad, 0),
    subtotal: lineas.reduce((s, l) => s + l.subtotal, 0),
  };
}
