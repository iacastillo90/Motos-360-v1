/**
 * Panel → Pedidos: lo que se compró en la tienda. El pago lo confirma Mercado Pago; el dueño lo
 * prepara, lo despacha con su código de seguimiento y lo marca entregado. Cada cambio avisa al cliente.
 * Anular un pedido aparece solo para quien tiene el permiso pedidos.anular (el dueño).
 *
 * Despacho cotizado (3.4): los pedidos con despacho llegan "por cotizar". Quien tiene pedidos.cotizar
 * ingresa costo, forma de envío y nota; el cliente recibe el total y el enlace para pagar. El enlace y el
 * texto del correo se pueden copiar para mandarlos por WhatsApp.
 *
 * Devolución pendiente (decisión del dueño, 20-dic-2026): un pedido pagado y anulado muestra "Devolución
 * pendiente" hasta que quien tiene pedidos.anular registra el monto y la fecha en que devolvió el dinero
 * en Mercado Pago. Los filtros de la lista van en la URL (?estado=… o ?pendiente=devolucion|documento) para
 * que el resumen del panel enlace directo a cada lista.
 *
 * Aquí está la lista. El detalle de un pedido y sus bloques están en ./pedido.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { NOMBRE_TIPO_DOCUMENTO, ESTADOS_PEDIDO, type EstadoPedido } from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { listarPedidos, type FiltroPendiente, type PaginaPedidos } from './api';
import { Mensajes } from './campos';
import { useTurno } from './useTurno';
import { EtiquetaDevolucion, EtiquetaReversa, Estado } from './pedido/etiquetas';
import { fecha, unidades } from './pedido/formato';

export { DetallePedido } from './pedido/DetallePedido';

type Filtro = EstadoPedido | FiltroPendiente | '';

const FILTROS: { id: Filtro; label: string }[] = [
  { id: '', label: 'Todos' },
  { id: 'por-cotizar', label: 'Por cotizar' },
  { id: 'pagado', label: 'Por preparar' },
  { id: 'preparando', label: 'En preparación' },
  { id: 'despachado', label: 'Despachados' },
  { id: 'pendiente-pago', label: 'Esperando pago' },
  { id: 'entregado', label: 'Entregados' },
  { id: 'cancelado', label: 'Anulados' },
  { id: 'documento', label: 'Documento pendiente' },
  { id: 'devolucion', label: 'Devolución pendiente' },
];

const esPendiente = (f: string): f is FiltroPendiente => f === 'devolucion' || f === 'documento';

/** Filtro de la lista leído de la URL: ?pendiente=devolucion|documento o ?estado=… */
function filtroDeUrl(p: URLSearchParams): Filtro {
  const pendiente = p.get('pendiente') ?? '';
  if (esPendiente(pendiente)) return pendiente;
  const estado = p.get('estado') ?? '';
  return (ESTADOS_PEDIDO as readonly string[]).includes(estado) ? (estado as EstadoPedido) : '';
}

/** Cuántos pedidos tiene cada filtro, para mostrarlo en su botón. */
const conteoFiltro = (d: PaginaPedidos | null, f: Filtro) =>
  !d || !f ? 0 : f === 'devolucion' ? (d.devolucionesPendientes ?? 0) : f === 'documento' ? (d.documentosPendientes ?? 0) : (d.porEstado[f] ?? 0);

export function Pedidos({ onError, onPorPreparar }: { onError: (e: unknown) => void; onPorPreparar: (n: number) => void }) {
  const [params, setParams] = useSearchParams();
  const filtro = filtroDeUrl(params);
  const setFiltro = (f: Filtro) => setParams(f ? (esPendiente(f) ? { pendiente: f } : { estado: f }) : {}, { replace: true });
  const [q, setQ] = useState('');
  const [datos, setDatos] = useState<PaginaPedidos | null>(null);
  const [error, setError] = useState('');

  const tomarTurno = useTurno();
  const cargar = useCallback(
    async (pagina = 1) => {
      const vigente = tomarTurno();
      setError('');
      try {
        const r = await listarPedidos({ ...(esPendiente(filtro) ? { pendiente: filtro } : { estado: filtro || undefined }), q: q.trim() || undefined, pagina });
        if (!vigente()) return;
        setDatos((prev) => (pagina > 1 && prev ? { ...r, pedidos: [...prev.pedidos, ...r.pedidos] } : r));
        onPorPreparar((r.porEstado.pagado ?? 0) + (r.porEstado['por-cotizar'] ?? 0));
      } catch (e) {
        if (!vigente()) return;
        onError(e);
        setError(e instanceof Error ? e.message : 'No se pudieron cargar los pedidos.');
      }
    },
    [filtro, q, tomarTurno, onError, onPorPreparar],
  );
  useEffect(() => {
    const t = setTimeout(() => cargar(1), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [cargar, q]);

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Ventas en la tienda</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Pedidos</h1>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Buscar pedido</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número, nombre, correo o SKU" className="w-full rounded-xl border borde-campo bg-superficie py-3 pl-10 pr-3 text-base text-texto placeholder:text-suave focus:border-marca" />
        </label>
      </div>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por estado">
        {FILTROS.map((f) => (
          <button key={f.id || 'todos'} onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id} className={`shrink-0 rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider ${filtro === f.id ? 'border-marca bg-marca text-white' : 'border-linea text-suave hover:text-texto'}`}>
            {f.label}
            {conteoFiltro(datos, f.id) ? ` (${conteoFiltro(datos, f.id)})` : ''}
          </button>
        ))}
      </div>
      <Mensajes error={error} />
      {/* Cuántos pedidos hay con el filtro o la búsqueda: se anuncia al cambiarlos (WCAG 4.1.3) */}
      <p className="sr-only" role="status">{datos ? (datos.total === 1 ? '1 pedido' : `${datos.total} pedidos`) : ''}</p>
      <ul className="mt-4 divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
        {datos?.pedidos.map((p) => (
          <li key={p.numero}>
            <Link to={`/admin/pedidos/${p.numero}`} className="flex items-center gap-3 p-4 hover:bg-tarjeta">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-bold text-texto">{p.numero} <span className="font-normal text-suave">· {fecha(p.creadoEn)}</span></p>
                <p className="truncate text-sm text-suave">{p.cliente.nombre} · {unidades(p)} · {p.despacho.tipo === 'retiro' ? 'Retiro' : p.despacho.comuna}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Estado e={p.estado} />
                  {p.documentoPendiente && <span className="inline-flex rounded-full border border-amber-500/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">{NOMBRE_TIPO_DOCUMENTO[p.documentoPendiente]} pendiente</span>}
                  {p.pago.reversa && <EtiquetaReversa s={p.pago.reversa.situacion} />}
                  {p.devolucionPendiente && <EtiquetaDevolucion />}
                </div>
              </div>
              <p className="shrink-0 font-mono text-sm font-bold">{formatCLP(p.total)}</p>
            </Link>
          </li>
        ))}
        {datos && datos.pedidos.length === 0 && <li className="p-6 text-center text-sm text-suave">No hay pedidos con ese filtro.</li>}
        {!datos && !error && <li className="p-6 text-center text-sm text-suave" role="status">Cargando…</li>}
      </ul>
      {datos && datos.pagina < datos.paginas && (
        <button onClick={() => cargar(datos.pagina + 1)} className="mt-4 w-full rounded-xl border border-linea py-3 text-sm text-suave hover:text-texto">Ver más</button>
      )}
    </>
  );
}
