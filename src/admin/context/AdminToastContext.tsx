import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  toast: (message: string, type?: ToastType) => void;
  showToast: (first: ToastType | string, second?: string | ToastType) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function AdminToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      removeToast(id);
    }, 4000);
  }, [removeToast]);

  const showToast = useCallback((first: ToastType | string, second?: string | ToastType) => {
    const isFirstType = ['success', 'error', 'warning', 'info'].includes(first);
    if (isFirstType) {
      addToast(second || '', first as ToastType);
    } else {
      const isSecondType = second && ['success', 'error', 'warning', 'info'].includes(second);
      addToast(first, isSecondType ? (second as ToastType) : 'info');
    }
  }, [addToast]);

  const value = {
    toast: addToast,
    showToast,
    success: (msg: string) => addToast(msg, 'success'),
    error: (msg: string) => addToast(msg, 'error'),
    warning: (msg: string) => addToast(msg, 'warning'),
    info: (msg: string) => addToast(msg, 'info'),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Container de Toasts flotantes */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-md pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-xl text-xs sm:text-sm font-medium transition-all duration-300 animate-in slide-in-from-bottom-5 ${
              t.type === 'success'
                ? 'bg-white border-[#1E8E4F]/30 text-[#141414]'
                : t.type === 'error'
                ? 'bg-white border-[#C0392B]/30 text-[#141414]'
                : t.type === 'warning'
                ? 'bg-white border-[#D98E04]/30 text-[#141414]'
                : 'bg-white border-[#2563EB]/30 text-[#141414]'
            }`}
          >
            <span className="shrink-0 mt-0.5">
              {t.type === 'success' && <CheckCircle2 size={18} className="text-[#1E8E4F]" />}
              {t.type === 'error' && <AlertCircle size={18} className="text-[#C0392B]" />}
              {t.type === 'warning' && <AlertTriangle size={18} className="text-[#D98E04]" />}
              {t.type === 'info' && <Info size={18} className="text-[#2563EB]" />}
            </span>
            <div className="flex-1 pr-2 leading-relaxed">{t.message}</div>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="text-gray-400 hover:text-gray-700 transition-colors p-0.5"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useAdminToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useAdminToast debe usarse dentro de AdminToastProvider');
  }
  return context;
}

