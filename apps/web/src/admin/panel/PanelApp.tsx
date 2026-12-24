/**
 * Panel del dueño (motos360.cl/admin): entra con correo y clave y llega al resumen de la tienda (4.1); crea, edita y borra
 * productos y motos (precio, oferta, foto, ficha, stock e inventario), ordena las categorías, edita el
 * contenido del sitio, aprueba los testimonios de clientes, revisa las solicitudes y los chats del asistente, configura el asistente,
 * gestiona los usuarios del panel y ve la sincronización con el sistema de inventario del local.
 * Cada usuario ve solo las secciones que su rol permite (packages/shared/src/permisos.ts);
 * la API revisa lo mismo en cada solicitud. Todo se guarda en la API (api.motos360.cl).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, UserRound } from 'lucide-react';
import { NOMBRE_ROL, type Permiso } from '@motos360/shared';
import { Logo } from '@/ui/components/atoms/Logo';
import { usePageMeta } from '@/ui/hooks/usePageMeta';
import { estadoSesion, listarItems, listarPedidos, listarSolicitudes, salir, ErrorApi, type UsuarioSesion } from './api';
import type { ItemAdmin } from './items';
import { LoginPanel } from './LoginPanel';
import { ListaProductos } from './ListaProductos';
import { EditorProducto } from './EditorProducto';
import { InventarioProducto } from './Inventario';
import { Solicitudes } from './Solicitudes';
import { Resumen } from './Resumen';
import { Planilla } from './Planilla';
import { MotosCompatibles } from './MotosCompatibles';
import { NuevoItem } from './NuevoItem';
import { Clientes } from './Clientes';
import { Fotos } from './Fotos';
import { Categorias } from './Categorias';
import { SitioEditor } from './SitioEditor';
import { DetallePedido, Pedidos } from './Pedidos';
import { PermisosContexto } from './permisos';
import { Cuenta } from './Cuenta';
import { Usuarios } from './Usuarios';
import { Registro } from './Registro';
import { Sincronizacion } from './Sincronizacion';
import { RecuperarClave } from './RecuperarClave';
import { Asistente } from './Asistente';
import { Testimonios } from './Testimonios';

type Estado =
  | { fase: 'cargando' }
  | { fase: 'error'; mensaje: string }
  | { fase: 'fuera'; configurado: boolean }
  | { fase: 'dentro'; usuario: UsuarioSesion };

/** Título de la pestaña del navegador por sección (WCAG 2.4.2). */
const TITULOS: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^\/admin$/, 'Resumen | Panel'],
  [/^\/admin\/productos$/, 'Productos | Panel'],
  [/^\/admin\/planilla$/, 'Excel de productos | Panel'],
  [/^\/admin\/motos-compatibles$/, 'Motos compatibles | Panel'],
  [/^\/admin\/editar\/moto\//, 'Editar moto | Panel'],
  [/^\/admin\/editar\//, 'Editar producto | Panel'],
  [/^\/admin\/nuevo\/moto/, 'Nueva moto | Panel'],
  [/^\/admin\/nuevo\//, 'Nuevo producto | Panel'],
  [/^\/admin\/inventario\//, 'Inventario | Panel'],
  [/^\/admin\/fotos$/, 'Fotos sin uso | Panel'],
  [/^\/admin\/categorias$/, 'Categorías | Panel'],
  [/^\/admin\/pedidos\/([^/]+)$/, (m) => `Pedido ${decodeURIComponent(m[1])} | Panel`],
  [/^\/admin\/pedidos$/, 'Pedidos | Panel'],
  [/^\/admin\/sitio$/, 'Sitio | Panel'],
  [/^\/admin\/testimonios$/, 'Testimonios | Panel'],
  [/^\/admin\/solicitudes$/, 'Solicitudes | Panel'],
  [/^\/admin\/clientes$/, 'Clientes | Panel'],
  [/^\/admin\/asistente$/, 'Asistente | Panel'],
  [/^\/admin\/usuarios$/, 'Usuarios | Panel'],
  [/^\/admin\/sistema-local$/, 'Sistema local | Panel'],
  [/^\/admin\/registro$/, 'Registro | Panel'],
  [/^\/admin\/cuenta$/, 'Mi cuenta | Panel'],
  [/^\/admin\/recuperar$/, 'Crear clave nueva | Panel'],
];
export function tituloPanel(ruta: string, dentro = true) {
  const r = ruta.replace(/\/+$/, '') || '/admin';
  if (!dentro && r !== '/admin/recuperar') return 'Entrar | Panel';
  for (const [re, t] of TITULOS) {
    const m = r.match(re);
    if (m) return typeof t === 'string' ? t : t(m);
  }
  return 'Panel';
}

export default function PanelApp() {
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [items, setItems] = useState<ItemAdmin[]>([]);
  const [nuevas, setNuevas] = useState(0);
  const [porPreparar, setPorPreparar] = useState(0);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  usePageMeta({ title: tituloPanel(pathname, estado.fase === 'dentro'), noindex: true });

  // Al cambiar de sección, el foco va al título de la pantalla nueva (WCAG 2.4.3 y 4.1.3), como en la tienda.
  // No se mueve en la primera carga ni cuando solo cambian los filtros (?estado=...). Sí se mueve al entrar
  // desde el login: el formulario desaparece y el foco quedaría en <body>.
  const mainRef = useRef<HTMLElement>(null);
  const rutaAnterior = useRef<string | null>(null);
  const estuvoFuera = useRef(false);
  const dentro = estado.fase === 'dentro';
  useEffect(() => {
    if (!dentro) {
      rutaAnterior.current = null;
      if (estado.fase === 'fuera') estuvoFuera.current = true;
      return;
    }
    const antes = rutaAnterior.current;
    rutaAnterior.current = pathname;
    const recienEntro = antes === null && estuvoFuera.current;
    estuvoFuera.current = false;
    if (!recienEntro && (antes === null || antes === pathname)) return;
    let intentos = 0;
    let t: ReturnType<typeof setTimeout>;
    // La pantalla puede dibujar su h1 después de cargar sus datos: se espera un poco antes de usar <main>
    const enfocar = () => {
      const main = mainRef.current;
      if (!main) return;
      const h1 = main.querySelector<HTMLElement>('h1');
      if (!h1 && intentos++ < 10) {
        t = setTimeout(enfocar, 50);
        return;
      }
      const destino = h1 ?? main;
      destino.setAttribute('tabindex', '-1');
      destino.focus({ preventScroll: true });
    };
    t = setTimeout(enfocar, 0);
    return () => clearTimeout(t);
  }, [pathname, dentro, estado.fase]);

  const revisar = useCallback(async () => {
    try {
      const s = await estadoSesion();
      if (!s.autenticado || !s.usuario) {
        setEstado({ fase: 'fuera', configurado: s.configurado });
        return;
      }
      const tiene = (p: Permiso) => s.usuario!.permisos.includes(p);
      const [lista, sol, ped] = await Promise.all([
        tiene('catalogo.ver') ? listarItems() : Promise.resolve([]),
        tiene('solicitudes.gestionar') ? listarSolicitudes({ estado: 'nueva' }) : Promise.resolve({ nuevas: 0 }),
        tiene('pedidos.ver') ? listarPedidos({ estado: 'pagado' }) : Promise.resolve({ porEstado: {} as Record<string, number> }),
      ]);
      setItems(lista);
      setNuevas(sol.nuevas);
      // Por atender: pagados por preparar y despachos por cotizar (3.4)
      setPorPreparar((ped.porEstado.pagado ?? 0) + ((ped.porEstado as Record<string, number>)['por-cotizar'] ?? 0));
      setEstado({ fase: 'dentro', usuario: s.usuario });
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

  /** Después de importar una planilla cambian muchos productos: se baja la lista completa. */
  const recargarItems = useCallback(() => listarItems().then(setItems), []);

  const cerrarSesion = async () => {
    try {
      await salir();
    } finally {
      setEstado({ fase: 'fuera', configurado: true });
      navigate('/admin', { replace: true });
    }
  };

  const permisos = useMemo(() => (estado.fase === 'dentro' ? estado.usuario.permisos : []), [estado]);
  const puede = (p: Permiso) => permisos.includes(p);

  // El enlace del correo para crear una clave nueva se abre sin sesión
  if (pathname.replace(/\/$/, '') === '/admin/recuperar') {
    return (
      <Centro>
        <RecuperarClave />
      </Centro>
    );
  }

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
      <a href="#contenido-panel" className="sr-only z-30 rounded-lg bg-tarjeta px-4 py-2 text-sm text-texto focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-20 border-b border-linea bg-fondo/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/admin" aria-label="Panel: inicio" className="shrink-0">
            <Logo className="h-8 w-auto" />
          </Link>
          <nav className="relative -mx-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1" aria-label="Secciones del panel">
            {puede('pedidos.ver') && <NavLink end to="/admin" className={pestana}>Inicio</NavLink>}
            {puede('catalogo.ver') && <NavLink to="/admin/productos" className={pestana}>Productos</NavLink>}
            {puede('pedidos.ver') && (
              <NavLink to="/admin/pedidos" className={pestana}>
                Pedidos
                {porPreparar > 0 && <span className="ml-1.5 rounded-full bg-marca px-1.5 py-0.5 font-mono text-[10px] text-white">{porPreparar}<span className="sr-only"> por atender</span></span>}
              </NavLink>
            )}
            {puede('clientes.ver') && <NavLink to="/admin/clientes" className={pestana}>Clientes</NavLink>}
            {puede('catalogo.editar') && <NavLink to="/admin/categorias" className={pestana}>Categorías</NavLink>}
            {puede('sitio.editar') && <NavLink to="/admin/sitio" className={pestana}>Sitio</NavLink>}
            {puede('testimonios.gestionar') && <NavLink to="/admin/testimonios" className={pestana}>Testimonios</NavLink>}
            {puede('solicitudes.gestionar') && (
              <NavLink to="/admin/solicitudes" className={pestana}>
                Solicitudes
                {nuevas > 0 && <span className="ml-1.5 rounded-full bg-marca px-1.5 py-0.5 font-mono text-[10px] text-white">{nuevas}<span className="sr-only"> nuevas</span></span>}
              </NavLink>
            )}
            {(puede('solicitudes.gestionar') || puede('asistente.configurar')) && <NavLink to="/admin/asistente" className={pestana}>Asistente</NavLink>}
            {puede('usuarios.gestionar') && <NavLink to="/admin/usuarios" className={pestana}>Usuarios</NavLink>}
            {puede('inventario.sincronizar') && <NavLink to="/admin/sistema-local" className={pestana}>Sistema local</NavLink>}
            {puede('auditoria.ver') && <NavLink to="/admin/registro" className={pestana}>Registro</NavLink>}
          </nav>
          <div className="ml-auto flex shrink-0 items-center sm:gap-2">
            <NavLink
              to="/admin/cuenta"
              title={`${estado.usuario.email} · ${NOMBRE_ROL[estado.usuario.rol]}`}
              className={({ isActive }) => `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-tarjeta text-texto' : 'text-suave hover:text-texto'}`}
            >
              <UserRound className="h-4 w-4" aria-hidden /> <span className="sr-only sm:not-sr-only">Mi cuenta</span>
            </NavLink>
            <a href="/" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-suave hover:text-texto">
              <ExternalLink className="h-4 w-4" aria-hidden /> <span className="sr-only sm:not-sr-only">Ver sitio</span>
              <span className="sr-only"> (abre en otra pestaña)</span>
            </a>
            <button onClick={cerrarSesion} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca">
              <LogOut className="h-4 w-4" aria-hidden /> <span className="sr-only sm:not-sr-only">Salir</span>
            </button>
          </div>
        </div>
      </header>
      <main id="contenido-panel" ref={mainRef} tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 outline-none sm:py-8">
        <PermisosContexto.Provider value={permisos}>
          <Routes>
            {/* Página de entrada: el resumen (4.1) para quien ve pedidos; si no, los productos o su cuenta */}
            <Route
              index
              element={puede('pedidos.ver') ? <Resumen onError={alFallar} /> : <Navigate to={puede('catalogo.ver') ? '/admin/productos' : '/admin/cuenta'} replace />}
            />
            {puede('catalogo.ver') && <Route path="productos" element={<ListaProductos items={items} editable={puede('catalogo.editar')} />} />}
            {puede('catalogo.ver') && <Route path="planilla" element={<Planilla editable={puede('catalogo.editar')} onAplicada={recargarItems} onError={alFallar} />} />}
            {puede('catalogo.ver') && <Route path="inventario/:id" element={<InventarioProducto items={items} onError={alFallar} />} />}
            {puede('catalogo.editar') && (
              <>
                <Route
                  path="editar/:tipo/:id"
                  element={<EditorProducto items={items} onGuardado={alGuardar} onEliminado={alEliminar} onError={alFallar} />}
                />
                <Route path="nuevo/:tipo" element={<NuevoItem onCreado={alCrear} onError={alFallar} />} />
                <Route path="motos-compatibles" element={<MotosCompatibles items={items} onAplicada={recargarItems} onError={alFallar} />} />
                <Route path="categorias" element={<Categorias onError={alFallar} />} />
              </>
            )}
            {puede('fotos.limpiar') && <Route path="fotos" element={<Fotos onError={alFallar} />} />}
            {puede('pedidos.ver') && (
              <>
                <Route path="pedidos" element={<Pedidos onError={alFallar} onPorPreparar={setPorPreparar} />} />
                <Route path="pedidos/:numero" element={<DetallePedido onError={alFallar} />} />
              </>
            )}
            {puede('clientes.ver') && <Route path="clientes" element={<Clientes onError={alFallar} />} />}
            {puede('sitio.editar') && <Route path="sitio" element={<SitioEditor onError={alFallar} />} />}
            {puede('testimonios.gestionar') && <Route path="testimonios" element={<Testimonios onError={alFallar} />} />}
            {puede('solicitudes.gestionar') && <Route path="solicitudes" element={<Solicitudes onError={alFallar} onNuevas={setNuevas} />} />}
            {(puede('solicitudes.gestionar') || puede('asistente.configurar')) && <Route path="asistente" element={<Asistente onError={alFallar} onNuevas={setNuevas} />} />}
            {puede('usuarios.gestionar') && <Route path="usuarios" element={<Usuarios yo={estado.usuario.email} onError={alFallar} />} />}
            {puede('inventario.sincronizar') && <Route path="sistema-local" element={<Sincronizacion onError={alFallar} />} />}
            {puede('auditoria.ver') && <Route path="registro" element={<Registro onError={alFallar} />} />}
            <Route path="cuenta" element={<Cuenta usuario={estado.usuario} onError={alFallar} />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </PermisosContexto.Provider>
      </main>
    </div>
  );
}

const pestana = ({ isActive }: { isActive: boolean }) =>
  `inline-flex shrink-0 items-center rounded-lg px-3 py-2 font-mono text-[11px] uppercase tracking-wider transition ${
    isActive ? 'bg-tarjeta text-texto' : 'text-suave hover:text-texto'
  }`;

function Centro({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-fondo px-5 py-10 text-texto font-cuerpo">
      <div className="w-full max-w-sm text-center">{children}</div>
    </div>
  );
}
