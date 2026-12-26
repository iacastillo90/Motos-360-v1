/**
 * Panel → Resumen (dashboard, tarea 4.1): la página de entrada del panel. Ventas pagadas del día, la
 * semana y el mes (hora de Chile), pedidos por estado y lo que está pendiente: documentos tributarios,
 * devoluciones, stock bajo, solicitudes sin responder y chats listos para comprar. Cada tarjeta abre la
 * lista ya filtrada. Los montos en pesos solo llegan si el rol puede verlos (la API decide).
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import type { EstadoPedido } from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { leerResumen, type PeriodoVentas, type ResumenPanel } from './api';
import { Mensajes } from './campos';
import { usePuede } from './permisos';

/** Estados que se muestran como tarjetas, con su enlace a la lista de pedidos filtrada. */
const ESTADOS: { id: EstadoPedido; titulo: string; ayuda: string }[] = [
  { id: 'por-cotizar', titulo: 'Por cotizar', ayuda: 'Despachos esperando su cotización' },
  { id: 'pendiente-pago', titulo: 'Esperando el pago', ayuda: 'Con el enlace de pago enviado' },
  { id: 'pagado', titulo: 'Por preparar', ayuda: 'Pagados, sin preparar' },
  { id: 'preparando', titulo: 'En preparación', ayuda: 'Se están armando' },
  { id: 'despachado', titulo: 'Despachados', ayuda: 'En camino o listos para retirar' },
  { id: 'entregado', titulo: 'Entregados', ayuda: 'Total histórico' },
  { id: 'cancelado', titulo: 'Anulados', ayuda: 'Total histórico' },
];

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-CL')} ${n === 1 ? uno : varios}`;

/** Tarjeta que enlaza a una lista. `alerta` la destaca cuando hay algo pendiente. */
function Tarjeta({ to, titulo, valor, ayuda, alerta }: { to: string; titulo: string; valor: number; ayuda: string; alerta?: boolean }) {
  const destacada = alerta && valor > 0;
  return (
    <li>
      <Link
        to={to}
        className={`flex h-full flex-col rounded-2xl border p-4 transition hover:bg-tarjeta ${destacada ? 'border-amber-500/70 bg-amber-500/10' : 'border-linea bg-superficie'}`}
      >
        <span className="text-sm text-suave">{titulo}</span>
        <span className={`mt-1 font-titulo text-3xl font-extrabold leading-none ${destacada ? 'text-amber-200' : 'text-texto'}`}>{valor.toLocaleString('es-CL')}</span>
        <span className="mt-2 text-xs text-suave">{ayuda}</span>
      </Link>
    </li>
  );
}

function Ventas({ titulo, p, verMontos }: { titulo: string; p: PeriodoVentas; verMontos: boolean }) {
  return (
    <li className="rounded-2xl border border-linea bg-superficie p-4">
      <h3 className="text-sm text-suave">{titulo}</h3>
      {verMontos && p.monto !== undefined ? (
        <>
          <p className="mt-1 font-titulo text-3xl font-extrabold leading-none text-texto">{formatCLP(p.monto)}</p>
          <p className="mt-2 text-xs text-suave">{plural(p.pedidos, 'pedido pagado', 'pedidos pagados')}</p>
        </>
      ) : (
        <p className="mt-1 font-titulo text-3xl font-extrabold leading-none text-texto">{plural(p.pedidos, 'pedido', 'pedidos')}</p>
      )}
    </li>
  );
}

function Seccion({ id, titulo, descripcion, children }: { id: string; titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="font-titulo text-xl font-bold uppercase tracking-wide">{titulo}</h2>
      {descripcion && <p className="mt-1 text-sm text-suave">{descripcion}</p>}
      {children}
    </section>
  );
}

const rejilla = 'mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4';

export function Resumen({ onError }: { onError: (e: unknown) => void }) {
  const puede = usePuede();
  const [r, setR] = useState<ResumenPanel | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setR(await leerResumen());
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo cargar el resumen.');
    } finally {
      setCargando(false);
    }
  }, [onError]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const hora = r ? new Date(r.generadoEn).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' }) : '';

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Inicio del panel</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Resumen <span className="text-marca-claro">de la tienda</span>
        </h1>
        <button type="button" onClick={cargar} aria-disabled={cargando} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm text-suave hover:border-marca hover:text-texto aria-disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} aria-hidden /> Actualizar
        </button>
      </div>
      <p className="mt-2 text-sm text-suave" aria-live="polite">{r ? `Cifras a las ${hora} (hora de Chile).` : cargando ? 'Cargando…' : ''}</p>
      <Mensajes error={error} />

      {r && (
        <>
          <Seccion id="res-pendiente" titulo="Por atender" descripcion="Lo que espera una acción. Toca una tarjeta para ver la lista.">
            <ul className={rejilla}>
              <Tarjeta to="/admin/pedidos?estado=por-cotizar" titulo="Despachos por cotizar" valor={r.pedidosPorEstado['por-cotizar']} ayuda="El stock queda guardado mientras tanto" alerta />
              <Tarjeta to="/admin/pedidos?estado=pagado" titulo="Pedidos por preparar" valor={r.pedidosPorEstado.pagado} ayuda="Pagados, sin preparar" alerta />
              <Tarjeta to="/admin/pedidos?pendiente=documento" titulo="Documentos pendientes" valor={r.documentosPendientes} ayuda="Pagados sin boleta ni factura registrada" alerta />
              <Tarjeta
                to="/admin/pedidos?pendiente=devolucion"
                titulo="Devoluciones pendientes"
                valor={r.devolucionesPendientes.total}
                ayuda={r.devolucionesPendientes.monto ? `Por devolver en Mercado Pago: ${formatCLP(r.devolucionesPendientes.monto)}` : 'Pagados y anulados sin la devolución registrada'}
                alerta
              />
              {r.stockBajo && <Tarjeta to="/admin/productos?stock=bajo" titulo="Productos con poco stock" valor={r.stockBajo.total} ayuda="En su stock mínimo o menos" alerta />}
              {r.solicitudesSinResponder !== undefined && puede('solicitudes.gestionar') && (
                <Tarjeta to="/admin/solicitudes?estado=nueva" titulo="Solicitudes sin responder" valor={r.solicitudesSinResponder} ayuda="Formularios del sitio marcados como nuevos" alerta />
              )}
              {r.chatsListos !== undefined && puede('solicitudes.gestionar') && (
                <Tarjeta to="/admin/solicitudes?tipo=chat&etiqueta=lista-para-comprar&estado=nueva" titulo="Chats listos para comprar" valor={r.chatsListos} ayuda="Conversaciones del asistente sin atender" alerta />
              )}
            </ul>
            {r.stockBajo && r.stockBajo.productos.length > 0 && (
              <div className="mt-3 rounded-2xl border border-linea bg-superficie p-4">
                <h3 className="text-sm text-suave">Stock más bajo</h3>
                <ul className="mt-2 space-y-1 text-sm">
                  {r.stockBajo.productos.map((p) => (
                    <li key={p.id} className="flex justify-between gap-3">
                      <Link to={`/admin/inventario/${p.id}`} className="min-w-0 truncate underline-offset-2 hover:underline">{p.nombre}{p.sku ? <span className="font-mono text-suave"> · {p.sku}</span> : ''}</Link>
                      <span className="shrink-0 font-mono">{p.stock} <span className="text-suave">/ mín. {p.stockMinimo}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Seccion>

          <Seccion id="res-ventas" titulo="Ventas pagadas" descripcion={r.verMontos ? 'Pedidos con el pago aprobado, sin contar los anulados. La semana parte el lunes.' : 'Cantidad de pedidos con el pago aprobado, sin contar los anulados. La semana parte el lunes.'}>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              <Ventas titulo="Hoy" p={r.ventas.dia} verMontos={r.verMontos} />
              <Ventas titulo="Esta semana" p={r.ventas.semana} verMontos={r.verMontos} />
              <Ventas titulo="Este mes" p={r.ventas.mes} verMontos={r.verMontos} />
            </ul>
          </Seccion>

          <Seccion id="res-estados" titulo="Pedidos por estado">
            <ul className={rejilla}>
              {ESTADOS.map((e) => (
                <Tarjeta key={e.id} to={`/admin/pedidos?estado=${e.id}`} titulo={e.titulo} valor={r.pedidosPorEstado[e.id]} ayuda={e.ayuda} />
              ))}
            </ul>
          </Seccion>
        </>
      )}
    </>
  );
}
