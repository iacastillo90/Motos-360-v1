/**
 * Carro de compras. Vive en el navegador (localStorage): solo guarda qué productos y cuántos.
 * Precios y stock siempre salen del catálogo vigente, y la API los vuelve a revisar al pagar.
 */
import { useSyncExternalStore } from 'react';
import { MAX_LINEAS_PEDIDO, topeUnidadesPorLinea } from '@motos360/shared';
import { PRODUCTOS, precioFinal } from './catalogo';
import { contenido, sitioCargado } from './sitio';
import type { Producto } from './types';
import { avisarAsistente } from '../lib/asistente';
import { agregarProducto } from '../lib/embudo';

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
  /** Máximo de unidades de este producto en un pedido (topeUnidadesPorLinea: según el stock, como la API). */
  tope: number;
  /** El stock bajó de lo que hay en el carro. */
  faltaStock: boolean;
}

/** Unidades de un producto que se pueden llevar en un pedido: las mismas que acepta la API (A2, tarea 3.2). */
export const topeDe = (productoId: string) => topeUnidadesPorLinea(PRODUCTOS.find((x) => x.id === productoId)?.stock ?? 0);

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

export interface Agregado {
  /** Unidades que de verdad entraron: menos que las pedidas si se llegó al tope. */
  agregadas: number;
  /** Unidades de ese producto que quedaron en el carro (0 si el carro ya no acepta más productos distintos). */
  enCarro: number;
}

/** Agrega al carro hasta el tope por producto y dice cuánto entró, para no avisar algo que no pasó. */
export function agregarAlCarro(productoId: string, cantidad = 1): Agregado {
  // Si el cliente está conversando con el asistente, suma a la intención de compra (si no, no manda nada)
  avisarAsistente('agregar_carro', productoId);
  const tope = topeDe(productoId);
  const actual = items.find((i) => i.productoId === productoId);
  const antes = actual?.cantidad ?? 0;
  if (!actual && items.length >= MAX_LINEAS_PEDIDO) return { agregadas: 0, enCarro: 0 };
  // Si el stock bajó, el carro puede tener más que el tope: agregar no quita unidades (el carro avisa que faltan)
  const enCarro = Math.max(antes, Math.min(tope, antes + cantidad));
  if (enCarro > antes) {
    guardar(actual ? items.map((i) => (i === actual ? { ...i, cantidad: enCarro } : i)) : [...items, { productoId, cantidad: enCarro }]);
    const producto = PRODUCTOS.find((p) => p.id === productoId);
    if (producto) agregarProducto(producto, precioFinal(producto), enCarro - antes);
  }
  return { agregadas: enCarro - antes, enCarro };
}

/** Aviso después de agregar: [mensaje, título]. */
export function avisoAgregado(nombre: string, pedidas: number, { agregadas, enCarro }: Agregado): [string, string] {
  if (!enCarro) return [`Tu carro ya tiene ${MAX_LINEAS_PEDIDO} productos distintos, el máximo por pedido.`, 'No se agregó'];
  if (!agregadas) return [`Ya tienes ${enCarro} de ${nombre} en tu carro: es el máximo.`, 'No se agregó'];
  if (agregadas < pedidas) return [`Agregamos ${agregadas} de ${pedidas}: en tu carro quedaron ${enCarro} de ${nombre}, el máximo.`, 'Agregado'];
  return [pedidas === 1 ? `${nombre} quedó en tu carro.` : `${pedidas} × ${nombre} quedaron en tu carro.`, 'Agregado'];
}

export const cambiarCantidad = (productoId: string, cantidad: number) =>
  guardar(items.map((i) => (i.productoId === productoId ? { ...i, cantidad: Math.max(0, Math.min(topeDe(productoId), Math.trunc(cantidad))) } : i)));
export const quitarDelCarro = (productoId: string) => guardar(items.filter((i) => i.productoId !== productoId));
export const vaciarCarro = () => guardar([]);

/** Líneas con los datos vigentes del catálogo; lo que ya no se vende queda fuera. */
export function lineasCarro(lista = items): LineaCarro[] {
  return lista.flatMap((i) => {
    const producto = PRODUCTOS.find((p) => p.id === i.productoId);
    if (!producto) return [];
    const precio = precioFinal(producto);
    if (!(precio > 0)) return [];
    const tope = topeUnidadesPorLinea(producto.stock);
    return [{ ...i, producto, precio, subtotal: precio * i.cantidad, tope, faltaStock: i.cantidad > tope }];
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
