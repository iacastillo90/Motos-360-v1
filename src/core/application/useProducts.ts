import { useState, useMemo, useCallback, createContext, useContext, createElement, type ReactNode } from 'react';
import type { CarritoItem, Moto, Producto } from '../../data/types';
import { getMoto, getProducto, precioFinal } from '../../data/catalogo';
import { SITE } from '../../config/site';

/** Una línea del carrito ya resuelta contra la fuente de datos. */
export interface CartLine {
  item: CarritoItem;
  nombre: string;
  detalle: string;
  imagen: string;
  href: string;
  precioUnitario: number;
  subtotal: number;
  /** Stock disponible (las motos no tienen tope en el carrito). */
  stock: number;
  producto?: Producto;
  moto?: Moto;
}

export interface ToastMessage {
  id: number;
  title: string;
  message: string;
}

const STORAGE_KEY = 'motos360-carrito-v2';

function leerCarrito(): CarritoItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const items = raw ? (JSON.parse(raw) as CarritoItem[]) : [];
    // Descarta referencias a productos que ya no existen en el catálogo
    return items.filter((i) => (i.tipo === 'moto' ? getMoto(i.id) : getProducto(i.id)) && i.cantidad > 0);
  } catch {
    return [];
  }
}

function resolver(item: CarritoItem): CartLine | null {
  if (item.tipo === 'moto') {
    const m = getMoto(item.id);
    if (!m) return null;
    return {
      item, moto: m, nombre: m.nombre, detalle: `${m.marca} · ${m.cilindrada} cc · ${m.anio}`,
      imagen: m.imagenSm, href: `/motos/${m.id}`, precioUnitario: m.precio,
      subtotal: m.precio * item.cantidad, stock: Infinity,
    };
  }
  const p = getProducto(item.id);
  if (!p) return null;
  const precio = precioFinal(p);
  return {
    item, producto: p, nombre: p.nombre, detalle: p.marca,
    imagen: p.imagenSm, href: `/producto/${p.id}`, precioUnitario: precio,
    subtotal: precio * item.cantidad, stock: p.stock,
  };
}

function useStoreState() {
  const [cart, setCartState] = useState<CarritoItem[]>(leerCarrito);
  const [isCartOpen, setIsCartOpen] = useState(false);
  // Aviso breve (toast) compartido por todo el sitio
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((message: string, title = 'Listo') => {
    setToast({ id: Date.now(), title, message });
  }, []);
  const hideToast = useCallback(() => setToast(null), []);

  const setCart = useCallback((next: CarritoItem[] | ((prev: CarritoItem[]) => CarritoItem[])) =>
    setCartState((prev) => {
      const items = typeof next === 'function' ? next(prev) : next;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch { /* sin almacenamiento */ }
      return items;
    }), []);

  return { cart, setCart, isCartOpen, setIsCartOpen, toast, showToast, hideToast };
}

type StoreState = ReturnType<typeof useStoreState>;
const StoreContext = createContext<StoreState | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useStoreState();
  return createElement(StoreContext.Provider, { value: store }, children);
}

/** Carrito, avisos y estado compartido de la tienda. */
export function useProducts() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useProducts debe usarse dentro de StoreProvider');
  const { cart, setCart, isCartOpen, setIsCartOpen, toast, showToast, hideToast } = store;

  const addToCart = useCallback((id: string, tipo: CarritoItem['tipo'] = 'producto', cantidad = 1) => {
    const linea = resolver({ id, tipo, cantidad });
    if (!linea) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === id && i.tipo === tipo);
      if (existing) {
        return prev.map((i) => (i === existing ? { ...i, cantidad: Math.min(i.cantidad + cantidad, linea.stock) } : i));
      }
      return [...prev, { id, tipo, cantidad: Math.min(cantidad, linea.stock) }];
    });
    setIsCartOpen(true);
    showToast(`${linea.nombre} se agregó al carrito`, 'Agregado al carrito');
  }, [setCart, setIsCartOpen, showToast]);

  const removeFromCart = useCallback((id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  }, [setCart]);

  const updateQuantity = useCallback((id: string, cantidad: number) => {
    setCart((prev) =>
      cantidad <= 0 ? prev.filter((i) => i.id !== id) : prev.map((i) => (i.id === id ? { ...i, cantidad } : i))
    );
  }, [setCart]);

  const clearCart = useCallback(() => setCart([]), [setCart]);

  const cartLines = useMemo(() => cart.map(resolver).filter((l): l is CartLine => !!l), [cart]);
  const cartTotal = useMemo(() => cartLines.reduce((acc, l) => acc + l.subtotal, 0), [cartLines]);
  const cartCount = useMemo(() => cart.reduce((acc, i) => acc + i.cantidad, 0), [cart]);

  /** Envío gratis solo sobre el umbral de site.ts; con umbral 0 no hay envío gratis. */
  const envio = useMemo(() => {
    const umbral = SITE.envioGratisMinimo;
    const gratis = umbral > 0 && cartTotal >= umbral;
    return { umbral, gratis, faltante: gratis || umbral <= 0 ? 0 : umbral - cartTotal, progreso: umbral > 0 ? Math.min(1, cartTotal / umbral) : 0 };
  }, [cartTotal]);

  return {
    cart,
    cartLines,
    cartTotal,
    cartCount,
    envio,
    isCartOpen,
    setIsCartOpen,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    toast,
    showToast,
    hideToast,
  };
}
