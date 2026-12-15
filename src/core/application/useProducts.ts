import { useState, useMemo, useCallback, createContext, useContext, createElement, type ReactNode } from 'react';
import { Product, ProductCategory, INITIAL_PRODUCTS } from '../domain/models/Product';

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface ToastMessage {
  id: number;
  title: string;
  message: string;
}

function useStoreState() {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem('motos360-cart');
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCompatibilityModalOpen, setIsCompatibilityModalOpen] = useState(false);
  // Aviso breve (toast) compartido por todo el sitio
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((message: string, title = 'Listo') => {
    setToast({ id: Date.now(), title, message });
  }, []);
  const hideToast = useCallback(() => setToast(null), []);
  const persist = (items: CartItem[]) => {
    try { localStorage.setItem('motos360-cart', JSON.stringify(items)); } catch { /* sin almacenamiento */ }
    return items;
  };
  const update = useCallback((next: CartItem[] | ((prev: CartItem[]) => CartItem[])) =>
    setCart((prev) => persist(typeof next === 'function' ? next(prev) : next)), []);
  return { selectedProduct, setSelectedProduct, cart, setCart: update, isCartOpen, setIsCartOpen, isCompatibilityModalOpen, setIsCompatibilityModalOpen, toast, showToast, hideToast };
}

type StoreState = ReturnType<typeof useStoreState>;
const StoreContext = createContext<StoreState | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useStoreState();
  return createElement(StoreContext.Provider, { value: store }, children);
}

export function useProducts() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useProducts debe usarse dentro de StoreProvider');
  const { selectedProduct, setSelectedProduct, cart, setCart, isCartOpen, setIsCartOpen, isCompatibilityModalOpen, setIsCompatibilityModalOpen, toast, showToast, hideToast } = store;
  const [products] = useState<Product[]>(INITIAL_PRODUCTS);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [compatibilityBike, setCompatibilityBike] = useState<string>('');

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query) ||
        p.subtitle.toLowerCase().includes(query) ||
        p.compatibility.some((bike) => bike.toLowerCase().includes(query));

      const matchesBike =
        !compatibilityBike ||
        p.compatibility.some((bike) =>
          bike.toLowerCase().includes(compatibilityBike.toLowerCase())
        );

      return matchesCategory && matchesSearch && matchesBike;
    });
  }, [products, selectedCategory, searchQuery, compatibilityBike]);

  // Cart operations
  const addToCart = useCallback((product: Product, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [...prev, { product, quantity }];
    });
    setIsCartOpen(true);
    showToast(`${product.name} se agregó al carrito`, 'Agregado al carrito');
  }, [setCart, setIsCartOpen, showToast]);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }, [setCart, setIsCartOpen]);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      )
    );
  }, [setCart, setIsCartOpen]);

  const clearCart = useCallback(() => {
    setCart([]);
  }, [setCart, setIsCartOpen]);

  const cartTotal = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  }, [cart]);

  const cartCount = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.quantity, 0);
  }, [cart]);

  return {
    products,
    filteredProducts,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    selectedProduct,
    setSelectedProduct,
    cart,
    isCartOpen,
    setIsCartOpen,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartTotal,
    cartCount,
    compatibilityBike,
    setCompatibilityBike,
    isCompatibilityModalOpen,
    setIsCompatibilityModalOpen,
    toast,
    showToast,
    hideToast,
  };
}
