/**
 * Menú lateral del panel: todas las secciones administrativas que el rol permite, la cuenta y la salida.
 * En pantallas anchas va fijo a la izquierda; en celular y tablet se abre desde el botón "Menú del panel" del encabezado,
 * que lleva los mismos enlaces de la tienda (Navbar).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Bot, ExternalLink, FolderTree, House, Inbox, LogOut, UserCog, Package, PanelLeft, PanelsTopLeft, Quote, RefreshCw, ScrollText, ShoppingBag, UserRound, Users, X, type LucideIcon,
} from 'lucide-react';
import { NOMBRE_ROL, type Permiso } from '@motos360/shared';
import { useDialogo } from '@/ui/hooks/useDialogo';
import type { UsuarioSesion } from './api';

export interface Pendientes {
  pedidos: number;
  solicitudes: number;
}

interface Seccion {
  ruta: string;
  texto: string;
  Icono: LucideIcon;
  /** Basta con uno. */
  permisos: Permiso[];
  aviso?: { de: keyof Pendientes; texto: string };
}

const GRUPOS: { titulo?: string; secciones: Seccion[] }[] = [
  { secciones: [{ ruta: '/admin', texto: 'Inicio', Icono: House, permisos: ['pedidos.ver'] }] },
  {
    titulo: 'Ventas',
    secciones: [
      { ruta: '/admin/pedidos', texto: 'Pedidos', Icono: ShoppingBag, permisos: ['pedidos.ver'], aviso: { de: 'pedidos', texto: 'por atender' } },
      { ruta: '/admin/solicitudes', texto: 'Solicitudes', Icono: Inbox, permisos: ['solicitudes.gestionar'], aviso: { de: 'solicitudes', texto: 'nuevas' } },
      { ruta: '/admin/clientes', texto: 'Clientes', Icono: Users, permisos: ['clientes.ver'] },
      { ruta: '/admin/asistente', texto: 'Asistente', Icono: Bot, permisos: ['solicitudes.gestionar', 'asistente.configurar'] },
    ],
  },
  {
    titulo: 'Catálogo',
    secciones: [
      { ruta: '/admin/productos', texto: 'Productos', Icono: Package, permisos: ['catalogo.ver'] },
      { ruta: '/admin/categorias', texto: 'Categorías', Icono: FolderTree, permisos: ['catalogo.editar'] },
    ],
  },
  {
    titulo: 'Tienda',
    secciones: [
      { ruta: '/admin/sitio', texto: 'Sitio', Icono: PanelsTopLeft, permisos: ['sitio.editar'] },
      { ruta: '/admin/testimonios', texto: 'Testimonios', Icono: Quote, permisos: ['testimonios.gestionar'] },
    ],
  },
  {
    titulo: 'Administración',
    secciones: [
      { ruta: '/admin/usuarios', texto: 'Usuarios', Icono: UserCog, permisos: ['usuarios.gestionar'] },
      { ruta: '/admin/sistema-local', texto: 'Sistema local', Icono: RefreshCw, permisos: ['inventario.sincronizar'] },
      { ruta: '/admin/registro', texto: 'Registro', Icono: ScrollText, permisos: ['auditoria.ver'] },
    ],
  },
];

interface Props {
  usuario: UsuarioSesion;
  pendientes: Pendientes;
  onSalir: () => void;
}

const base = 'flex min-h-11 w-full items-center lg:min-h-9 gap-3 rounded-lg px-3 py-1.5 text-left text-sm transition';
const clase = ({ isActive }: { isActive: boolean }) => `${base} ${isActive ? 'bg-tarjeta font-semibold text-texto' : 'text-suave hover:bg-tarjeta/60 hover:text-texto'}`;

function Contenido({ usuario, pendientes, onSalir }: Props) {
  return (
    <>
      <nav aria-label="Secciones del panel" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {GRUPOS.map((g) => {
          const visibles = g.secciones.filter((s) => s.permisos.some((p) => usuario.permisos.includes(p)));
          if (!visibles.length) return null;
          return (
            <div key={g.titulo ?? 'inicio'}>
              {g.titulo && <p className="px-3 pb-1 font-mono text-[11px] uppercase tracking-widest text-suave">{g.titulo}</p>}
              <ul className="space-y-0.5">
                {visibles.map(({ ruta, texto, Icono, aviso }) => {
                  const n = aviso ? pendientes[aviso.de] : 0;
                  return (
                    <li key={ruta}>
                      <NavLink end={ruta === '/admin'} to={ruta} className={clase}>
                        <Icono className="h-4 w-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1">{texto}</span>
                        {n > 0 && <span className="rounded-full bg-marca px-2 py-0.5 font-mono text-[11px] text-white">{n}<span className="sr-only"> {aviso!.texto}</span></span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="shrink-0 space-y-0.5 border-t border-linea p-3">
        <p className="break-words px-3 pb-1 text-xs text-suave">{usuario.email} · {NOMBRE_ROL[usuario.rol]}</p>
        <NavLink to="/admin/cuenta" className={clase}>
          <UserRound className="h-4 w-4 shrink-0" aria-hidden /> Mi cuenta
        </NavLink>
        <a href="/" target="_blank" rel="noopener" className={clase({ isActive: false })}>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
          <span>Ver sitio<span className="sr-only"> (abre en otra pestaña)</span></span>
        </a>
        <button type="button" onClick={onSalir} className={clase({ isActive: false })}>
          <LogOut className="h-4 w-4 shrink-0" aria-hidden /> Salir
        </button>
      </div>
    </>
  );
}

/** Fijo a la izquierda, bajo el encabezado. Si no caben, las secciones se desplazan por dentro; la cuenta y la salida quedan siempre a la vista. */
export function MenuLateral(p: Props) {
  return (
    <aside className="sticky top-20 hidden h-[calc(100vh-5rem)] w-60 shrink-0 flex-col border-r border-linea bg-superficie lg:flex">
      <Contenido {...p} />
    </aside>
  );
}

/** Botón del encabezado que abre el mismo menú en celular y tablet. */
export function BotonMenuPanel(p: Props): ReactNode {
  const [abierto, setAbierto] = useState(false);
  const { pathname } = useLocation();
  const cerrar = () => setAbierto(false);
  const caja = useDialogo(abierto, cerrar);
  const total = p.pendientes.pedidos + p.pendientes.solicitudes;

  useEffect(cerrar, [pathname]);
  useEffect(() => {
    if (!abierto) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, [abierto]);

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-label={`Panel: abrir menú${total > 0 ? `, ${total} por atender` : ''}`} aria-haspopup="dialog" aria-expanded={abierto} className="relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-linea px-3 text-sm text-texto hover:border-marca lg:hidden">
        <PanelLeft className="h-4 w-4" aria-hidden />
        Panel
        {total > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-marca" aria-hidden />}
      </button>
      {/* En <body>: el desenfoque del encabezado recortaría una caja fija */}
      {abierto && createPortal(
        <div ref={caja} role="dialog" aria-modal="true" aria-label="Menú del panel" className="fixed inset-0 z-50 flex bg-black/70 font-cuerpo text-texto lg:hidden">
          <div className="flex h-full w-[85%] max-w-[300px] flex-col border-r border-linea bg-superficie">
            <div className="flex items-center justify-between border-b border-linea py-2 pl-6 pr-2">
              <p className="font-titulo text-lg font-bold uppercase">Panel</p>
              <button type="button" onClick={cerrar} aria-label="Cerrar menú del panel" className="flex h-11 w-11 items-center justify-center rounded-lg text-suave hover:text-texto">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <Contenido {...p} />
          </div>
          <div className="flex-1" onClick={cerrar} />
        </div>,
        document.body,
      )}
    </>
  );
}
