/**
 * Panel del dueño (motos360.cl/admin): entra con correo y clave; crea, edita y borra
 * productos y motos (precio, oferta, foto, ficha y stock), ordena las categorías, edita el
 * contenido del sitio y revisa las solicitudes que llegan desde los formularios.
 * Todo se guarda en la API (api.motos360.cl).
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut } from 'lucide-react';
import { Logo } from '@/ui/components/atoms/Logo';
import { usePageMeta } from '@/ui/hooks/usePageMeta';
import { estadoSesion, listarItems, listarPedidos, listarSolicitudes, salir, ErrorApi } from './api';
import type { ItemAdmin } from './items';
import { LoginPanel } from './LoginPanel';
import { ListaProductos } from './ListaProductos';
import { EditorProducto } from './EditorProducto';
import { Solicitudes } from './Solicitudes';
import { NuevoItem } from './NuevoItem';
import { Categorias } from './Categorias';
import { SitioEditor } from './SitioEditor';
import { DetallePedido, Pedidos } from './Pedidos';

type Estado =
  | { fase: 'cargando' }
  | { fase: 'error'; mensaje: string }
  | { fase: 'fuera'; configurado: boolean }
  | { fase: 'dentro' };

export default function PanelApp() {
  usePageMeta({ title: 'Panel de productos', noindex: true });
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [items, setItems] = useState<ItemAdmin[]>([]);
  const [nuevas, setNuevas] = useState(0);
  const [porPreparar, setPorPreparar] = useState(0);
  const navigate = useNavigate();

  const revisar = useCallback(async () => {
    try {
      const s = await estadoSesion();
      if (!s.autenticado) {
        setEstado({ fase: 'fuera', configurado: s.configurado });
        return;
      }
      const [lista, sol, ped] = await Promise.all([listarItems(), listarSolicitudes({ estado: 'nueva' }), listarPedidos({ estado: 'pagado' })]);
      setItems(lista);
      setNuevas(sol.nuevas);
      setPorPreparar(ped.porEstado.pagado ?? 0);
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

  /** Reemplaza en la lista el producto que se acaba de guardar. */
  const alGuardar = useCallback((nuevo: ItemAdmin) => {
    setItems((prev) => prev.map((i) => (i.tipo === nuevo.tipo && i.id === nuevo.id ? nuevo : i)));
  }, []);

  const alCrear = useCallback((nuevo: ItemAdmin) => setItems((prev) => [nuevo, ...prev]), []);
  const alEliminar = useCallback((x: ItemAdmin) => {
    setItems((prev) => prev.filter((i) => !(i.tipo === x.tipo && i.id === x.id)));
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
          <nav className="-mx-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1" aria-label="Secciones del panel">
            <NavLink end to="/admin" className={pestana}>Productos</NavLink>
            <NavLink to="/admin/pedidos" className={pestana}>
              Pedidos
              {porPreparar > 0 && <span className="ml-1.5 rounded-full bg-marca px-1.5 py-0.5 font-mono text-[10px] text-white">{porPreparar}</span>}
            </NavLink>
            <NavLink to="/admin/categorias" className={pestana}>Categorías</NavLink>
            <NavLink to="/admin/sitio" className={pestana}>Sitio</NavLink>
            <NavLink to="/admin/solicitudes" className={pestana}>
              Solicitudes
              {nuevas > 0 && <span className="ml-1.5 rounded-full bg-marca px-1.5 py-0.5 font-mono text-[10px] text-white">{nuevas}</span>}
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <a href="/" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-suave hover:text-texto">
              <ExternalLink className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Ver sitio</span>
            </a>
            <button onClick={cerrarSesion} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca">
              <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <Routes>
          <Route index element={<ListaProductos items={items} />} />
          <Route
            path="editar/:tipo/:id"
            element={<EditorProducto items={items} onGuardado={alGuardar} onEliminado={alEliminar} onError={alFallar} />}
          />
          <Route path="nuevo/:tipo" element={<NuevoItem onCreado={alCrear} onError={alFallar} />} />
          <Route path="categorias" element={<Categorias onError={alFallar} />} />
          <Route path="pedidos" element={<Pedidos onError={alFallar} onPorPreparar={setPorPreparar} />} />
          <Route path="pedidos/:numero" element={<DetallePedido onError={alFallar} />} />
          <Route path="sitio" element={<SitioEditor onError={alFallar} />} />
          <Route path="solicitudes" element={<Solicitudes onError={alFallar} onNuevas={setNuevas} />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}

const pestana = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center rounded-lg px-3 py-2 font-mono text-[11px] uppercase tracking-wider transition ${
    isActive ? 'bg-tarjeta text-texto' : 'text-suave hover:text-texto'
  }`;

function Centro({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-fondo px-5 py-10 text-texto font-cuerpo">
      <div className="w-full max-w-sm text-center">{children}</div>
    </div>
  );
}
