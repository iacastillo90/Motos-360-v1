/**
 * Panel → Pedidos: lo que se compró en la tienda. El pago lo confirma Mercado Pago; el dueño lo
 * prepara, lo despacha con su código de seguimiento y lo marca entregado. Cada cambio avisa al cliente.
 * Anular un pedido aparece solo para quien tiene el permiso pedidos.anular (el dueño).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, MessageCircle, Phone, Search } from 'lucide-react';
import { NOMBRE_ESTADO_PEDIDO, SIGUIENTES_ESTADOS, type EstadoPedido, type PedidoAdmin } from '@motos360/shared';
import { formatCLP, whatsappLink } from '@/config/site';
import { cambiarPedido, listarPedidos, obtenerPedido, type PaginaPedidos } from './api';
import { Bloque, Campo, Mensajes, Seleccion, Texto } from './campos';
import { usePuede } from './permisos';

const FILTROS: { id: EstadoPedido | ''; label: string }[] = [
  { id: '', label: 'Todos' },
  { id: 'pagado', label: 'Por preparar' },
  { id: 'preparando', label: 'En preparación' },
  { id: 'despachado', label: 'Despachados' },
  { id: 'pendiente-pago', label: 'Esperando pago' },
  { id: 'entregado', label: 'Entregados' },
  { id: 'cancelado', label: 'Anulados' },
];

const TONO: Record<EstadoPedido, string> = {
  'por-cotizar': 'border-amber-500/60 text-amber-300',
  'pendiente-pago': 'border-linea text-suave',
  pagado: 'border-marca bg-marca/15 text-marca-claro',
  preparando: 'border-amber-500/60 text-amber-300',
  despachado: 'border-sky-500/60 text-sky-300',
  entregado: 'border-exito/60 text-exito',
  cancelado: 'border-linea text-suave line-through',
};

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const numeroWhatsApp = (tel: string) => {
  const d = tel.replace(/\D/g, '');
  return d.startsWith('56') ? d : `56${d.replace(/^0+/, '')}`;
};

function Estado({ e }: { e: EstadoPedido }) {
  return <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${TONO[e]}`}>{NOMBRE_ESTADO_PEDIDO[e]}</span>;
}

export function Pedidos({ onError, onPorPreparar }: { onError: (e: unknown) => void; onPorPreparar: (n: number) => void }) {
  const [filtro, setFiltro] = useState<EstadoPedido | ''>('');
  const [q, setQ] = useState('');
  const [datos, setDatos] = useState<PaginaPedidos | null>(null);
  const [error, setError] = useState('');

  const cargar = useCallback(
    async (pagina = 1) => {
      setError('');
      try {
        const r = await listarPedidos({ estado: filtro || undefined, q: q.trim() || undefined, pagina });
        setDatos((prev) => (pagina > 1 && prev ? { ...r, pedidos: [...prev.pedidos, ...r.pedidos] } : r));
        onPorPreparar(r.porEstado.pagado ?? 0);
      } catch (e) {
        onError(e);
        setError(e instanceof Error ? e.message : 'No se pudieron cargar los pedidos.');
      }
    },
    [filtro, q, onError, onPorPreparar],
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
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número, nombre o correo" className="w-full rounded-xl border border-linea bg-superficie py-3 pl-10 pr-3 text-base text-texto outline-none focus:border-marca" />
        </label>
      </div>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por estado">
        {FILTROS.map((f) => (
          <button key={f.id || 'todos'} onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id} className={`shrink-0 rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider ${filtro === f.id ? 'border-marca bg-marca text-white' : 'border-linea text-suave hover:text-texto'}`}>
            {f.label}
            {f.id && datos?.porEstado[f.id] ? ` (${datos.porEstado[f.id]})` : ''}
          </button>
        ))}
      </div>
      <Mensajes error={error} />
      <ul className="mt-4 divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
        {datos?.pedidos.map((p) => (
          <li key={p.numero}>
            <Link to={`/admin/pedidos/${p.numero}`} className="flex items-center gap-3 p-4 hover:bg-tarjeta">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-bold text-texto">{p.numero} <span className="font-normal text-suave">· {fecha(p.creadoEn)}</span></p>
                <p className="truncate text-sm text-suave">{p.cliente.nombre} · {p.lineas.reduce((s, l) => s + l.cantidad, 0)} unidades · {p.despacho.tipo === 'retiro' ? 'Retiro' : p.despacho.comuna}</p>
                <div className="mt-1"><Estado e={p.estado} /></div>
              </div>
              <p className="shrink-0 font-mono text-sm font-bold">{formatCLP(p.total)}</p>
            </Link>
          </li>
        ))}
        {datos && datos.pedidos.length === 0 && <li className="p-6 text-center text-sm text-suave">No hay pedidos con ese filtro.</li>}
        {!datos && !error && <li className="p-6 text-center text-sm text-suave">Cargando…</li>}
      </ul>
      {datos && datos.pagina < datos.paginas && (
        <button onClick={() => cargar(datos.pagina + 1)} className="mt-4 w-full rounded-xl border border-linea py-3 text-sm text-suave hover:text-texto">Ver más</button>
      )}
    </>
  );
}

export function DetallePedido({ onError }: { onError: (e: unknown) => void }) {
  const { numero = '' } = useParams();
  const puedeAnular = usePuede()('pedidos.anular');
  const [p, setP] = useState<PedidoAdmin | null>(null);
  const [estado, setEstado] = useState<EstadoPedido | ''>('');
  const [empresa, setEmpresa] = useState('');
  const [codigo, setCodigo] = useState('');
  const [url, setUrl] = useState('');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const mostrar = (x: PedidoAdmin) => {
    setP(x);
    setEstado('');
    setEmpresa(x.seguimiento?.empresa ?? '');
    setCodigo(x.seguimiento?.codigo ?? '');
    setUrl(x.seguimiento?.url ?? '');
    setNota(x.nota ?? '');
  };

  useEffect(() => {
    obtenerPedido(numero).then(mostrar).catch((e) => {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo cargar el pedido.');
    });
  }, [numero, onError]);

  if (!p) return <Mensajes error={error} aviso={error ? undefined : 'Cargando…'} />;

  const siguientes = SIGUIENTES_ESTADOS[p.estado].filter((s) => s !== 'cancelado' || puedeAnular);
  const pideSeguimiento = (estado === 'despachado' || p.estado === 'despachado') && p.despacho.tipo !== 'retiro';
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (estado === 'cancelado' && !window.confirm(`¿Anular el pedido ${p.numero}? El stock vuelve a la venta y se avisa al cliente.${p.pago.estado === 'approved' ? ' La devolución del pago se hace en Mercado Pago.' : ''}`)) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      const r = await cambiarPedido(p.numero, {
        ...(estado ? { estado } : {}),
        ...(pideSeguimiento && empresa && codigo ? { seguimiento: { empresa, codigo, ...(url ? { url } : {}) } } : {}),
        nota,
      });
      mostrar(r);
      setAviso(estado ? `Guardado. Le avisamos a ${r.cliente.email}.` : 'Guardado.');
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const d = p.despacho;
  return (
    <form onSubmit={guardar} className="space-y-5">
      <Link to="/admin/pedidos" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto"><ArrowLeft className="h-4 w-4" aria-hidden /> Pedidos</Link>
      <div>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">{p.numero}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-suave"><Estado e={p.estado} /> {fecha(p.creadoEn)} · {formatCLP(p.total)}</p>
      </div>
      {p.nota && /revisar/i.test(p.nota) && <Mensajes error={p.nota} />}

      <Bloque titulo="Productos">
        <ul className="space-y-2 text-sm">
          {p.lineas.map((l) => (
            <li key={l.productoId} className="flex justify-between gap-3"><span>{l.cantidad} × {l.nombre}{l.sku ? <span className="font-mono text-suave"> · {l.sku}</span> : ''}</span><span className="shrink-0 font-mono">{formatCLP(l.subtotal)}</span></li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-linea pt-3 text-sm text-suave">Despacho <span className="font-mono text-texto">{d.tipo === 'retiro' ? 'Retiro en el local' : p.despachoPorPagar ? 'Por pagar al recibir' : formatCLP(p.costoDespacho)}</span></p>
        <p className="flex justify-between font-bold">Total <span className="font-mono">{formatCLP(p.total)}</span></p>
        <p className="text-xs text-suave">Pago Mercado Pago: {p.pago.estado === 'approved' ? `aprobado${p.pago.pagadoEn ? ` el ${fecha(p.pago.pagadoEn)}` : ''}` : p.pago.estado}{p.pago.idPago ? ` · n° ${p.pago.idPago}` : ''}</p>
      </Bloque>

      <Bloque titulo="Cliente y entrega">
        <p className="text-sm">{p.cliente.nombre}{p.cliente.rut ? ` · RUT ${p.cliente.rut}` : ''}</p>
        <div className="flex flex-wrap gap-2">
          <a href={`mailto:${p.cliente.email}?subject=${encodeURIComponent(`Tu pedido ${p.numero}`)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Mail className="h-4 w-4" aria-hidden /> {p.cliente.email}</a>
          <a href={`tel:${p.cliente.telefono.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Phone className="h-4 w-4" aria-hidden /> {p.cliente.telefono}</a>
          <a href={whatsappLink(`Hola ${p.cliente.nombre.split(' ')[0]}, te escribimos por tu pedido ${p.numero}`, numeroWhatsApp(p.cliente.telefono))} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp</a>
        </div>
        <p className="text-sm">{d.tipo === 'retiro' ? 'Retira en el local' : `${d.direccion}, ${d.comuna}${d.region ? `, ${d.region}` : ''}`}</p>
        {d.notas && <p className="text-sm text-suave">Notas: {d.notas}</p>}
      </Bloque>

      <Bloque titulo="Avanzar el pedido" descripcion="Al cambiar el estado se le avisa al cliente por correo.">
        {siguientes.length > 0 ? (
          <Campo id="estado" etiqueta="Nuevo estado">
            <Seleccion id="estado" valor={estado} onCambio={(v) => setEstado(v as EstadoPedido | '')} opciones={[{ valor: '', etiqueta: `Sin cambio (${NOMBRE_ESTADO_PEDIDO[p.estado]})` }, ...siguientes.map((s) => ({ valor: s, etiqueta: s === 'despachado' && d.tipo === 'retiro' ? 'Listo para retirar' : NOMBRE_ESTADO_PEDIDO[s] }))]} />
          </Campo>
        ) : (
          <p className="text-sm text-suave">
            {SIGUIENTES_ESTADOS[p.estado].length ? 'Solo un usuario con permiso para anular puede cambiar este pedido.' : `Este pedido ya está ${NOMBRE_ESTADO_PEDIDO[p.estado].toLowerCase()}.`}
          </p>
        )}
        {pideSeguimiento && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo id="empresa" etiqueta="Empresa de despacho"><Texto id="empresa" valor={empresa} onCambio={setEmpresa} max={60} placeholder="Starken, Chilexpress…" /></Campo>
            <Campo id="codigo" etiqueta="Código de seguimiento"><Texto id="codigo" valor={codigo} onCambio={setCodigo} max={60} /></Campo>
            <Campo id="url-seguimiento" etiqueta="Enlace de seguimiento (opcional)"><Texto id="url-seguimiento" valor={url} onCambio={setUrl} max={400} placeholder="https://…" /></Campo>
          </div>
        )}
        <Campo id="nota" etiqueta="Nota interna (el cliente no la ve)"><Texto id="nota" multilinea filas={2} valor={nota} onCambio={setNota} max={1000} /></Campo>
        <Mensajes error={error} aviso={aviso} />
        <button type="submit" disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar'}</button>
      </Bloque>

      <Bloque titulo="Historial">
        <ul className="space-y-1 text-sm text-suave">
          {p.historial.map((h, i) => <li key={i}>{fecha(h.en)} · {NOMBRE_ESTADO_PEDIDO[h.estado]} · {h.por}{h.nota ? ` · ${h.nota}` : ''}</li>)}
        </ul>
      </Bloque>
    </form>
  );
}
