/**
 * Panel del dueño (motos360.cl/admin): entra con clave y edita precio, oferta,
 * descripción, foto y visibilidad de lo que ya está publicado.
 * Los cambios se guardan en el servidor (public/api/*.php) y la tienda los lee al abrir.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut } from 'lucide-react';
import { Logo } from '@/ui/components/atoms/Logo';
import { usePageMeta } from '@/ui/hooks/usePageMeta';
import { fijarCambios, type CambiosCatalogo } from '@/data/cambios-servidor';
import { estadoSesion, leerCambios, salir, ErrorApi } from './api';
import { LoginPanel } from './LoginPanel';
import { ListaProductos } from './ListaProductos';
import { EditorProducto } from './EditorProducto';

type Estado =
  | { fase: 'cargando' }
  | { fase: 'error'; mensaje: string }
  | { fase: 'fuera'; configurado: boolean }
  | { fase: 'dentro' };

export default function PanelApp() {
  usePageMeta({ title: 'Panel de productos', noindex: true });
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [cambios, setCambios] = useState<CambiosCatalogo>({ productos: {}, motos: {} });
  const navigate = useNavigate();

  const revisar = useCallback(async () => {
    try {
      const s = await estadoSesion();
      if (!s.autenticado) {
        setEstado({ fase: 'fuera', configurado: s.configurado });
        return;
      }
      const c = await leerCambios();
      fijarCambios(c);
      setCambios(c);
      setEstado({ fase: 'dentro' });
    } catch (e) {
      setEstado({ fase: 'error', mensaje: e instanceof Error ? e.message : 'Algo falló' });
    }
  }, []);

  useEffect(() => {
    revisar();
  }, [revisar]);

  /** Si el servidor dice que la sesión venció, vuelve al login. */
  const alFallar = useCallback((e: unknown) => {
    if (e instanceof ErrorApi && e.status === 401) setEstado({ fase: 'fuera', configurado: true });
  }, []);

  const cerrarSesion = async () => {
    try {
      await salir();
    } finally {
      setEstado({ fase: 'fuera', configurado: true });
      navigate('/admin', { replace: true });
    }
  };

  if (estado.fase === 'cargando') return <div className="min-h-screen bg-fondo" aria-busy="true" />;

  if (estado.fase === 'error') {
    return (
      <Centro>
        <p className="font-mono text-xs uppercase tracking-widest text-marca-claro">Panel no disponible</p>
        <p className="mt-3 text-sm text-suave">{estado.mensaje}</p>
        <button onClick={revisar} className="mt-6 rounded-lg border border-linea px-4 py-2 text-sm text-texto hover:border-marca">
          Reintentar
        </button>
      </Centro>
    );
  }

  if (estado.fase === 'fuera') {
    return (
      <Centro>
        <LoginPanel configurado={estado.configurado} onEntrar={revisar} />
      </Centro>
    );
  }

  return (
    <div className="min-h-screen bg-fondo text-texto font-cuerpo">
      <header className="sticky top-0 z-20 border-b border-linea bg-fondo/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/admin" aria-label="Panel: lista de productos">
            <Logo className="h-8 w-auto" />
          </Link>
          <span className="hidden font-mono text-[11px] uppercase tracking-[0.2em] text-suave sm:inline">Panel de productos</span>
          <div className="ml-auto flex items-center gap-2">
            <a href="/" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-suave hover:text-texto">
              <ExternalLink className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Ver sitio</span>
            </a>
            <button onClick={cerrarSesion} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca">
              <LogOut className="h-4 w-4" aria-hidden /> Salir
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <Routes>
          <Route index element={<ListaProductos cambios={cambios} />} />
          <Route
            path="editar/:tipo/:id"
            element={<EditorProducto cambios={cambios} onGuardado={setCambios} onError={alFallar} />}
          />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function Centro({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-fondo px-5 py-10 text-texto font-cuerpo">
      <div className="w-full max-w-sm text-center">{children}</div>
    </div>
  );
}
