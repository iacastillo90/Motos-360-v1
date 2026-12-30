import { useState, useCallback, createContext, useContext, createElement, type ReactNode } from 'react';

export interface ToastMessage {
  id: number;
  title: string;
  message: string;
}

function useStoreState() {
  // Aviso breve (toast) compartido por todo el sitio
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((message: string, title = 'Listo') => {
    setToast({ id: Date.now(), title, message });
  }, []);
  const hideToast = useCallback(() => setToast(null), []);
  return { toast, showToast, hideToast };
}

type StoreState = ReturnType<typeof useStoreState>;
const StoreContext = createContext<StoreState | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useStoreState();
  return createElement(StoreContext.Provider, { value: store }, children);
}

/** Avisos y estado compartido de la tienda. */
export function useProducts() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useProducts debe usarse dentro de StoreProvider');
  return store;
}
