/**
 * Panel → Clientes (tarea 4.4, solo dueño): las personas que dejaron un pedido o una solicitud, con sus
 * compras, la descarga a Excel de lo que se ve con el filtro y los datos de cada una para entregarlos o borrarlos.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, Mail, MessageCircle, Search, ShieldCheck } from 'lucide-react';
import { NOMBRE_ORIGEN_CLIENTE, ORIGENES_CLIENTE, formatearPesos, type OrigenCliente, type PaginaClientes } from '@motos360/shared';
import { whatsappLink } from '@/config/site';
import { descargarClientes, listarClientes } from './api';
import { Mensajes, primerError } from './campos';
import { DatosPersona } from './DatosPersona';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-CL')} ${n === 1 ? uno : varios}`;
const numeroWhatsApp = (tel: string) => {
  const d = tel.replace(/\D/g, '');
  return d.startsWith('56') ? d : `56${d.replace(/^0+/, '')}`;
};
const claseBoton = 'inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca';

export function Clientes({ onError }: { onError: (e: unknown) => void }) {
  const [q, setQ] = useState('');
  const [origen, setOrigen] = useState<OrigenCliente | ''>('');
  const [datos, setDatos] = useState<PaginaClientes | null>(null);
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  /** Cliente de la lista con sus datos abiertos, o la persona buscada a mano (puede no estar en la lista). */
  const [abierto, setAbierto] = useState('');
  const [buscada, setBuscada] = useState('');

  const cargar = useCallback(
    async (pagina: number, vigente: () => boolean = () => true) => {
      setError('');
      try {
        const r = await listarClientes({ q: q.trim(), origen, pagina });
        // Si mientras tanto cambió la búsqueda, esta respuesta ya no sirve
        if (!vigente()) return;
        setDatos((prev) => (pagina > 1 && prev ? { ...r, clientes: [...prev.clientes, ...r.clientes] } : r));
      } catch (e) {
        if (!vigente()) return;
        onError(e);
        setError(primerError(e, 'No se pudieron cargar los clientes.'));
      }
    },
    [q, origen, onError],
  );
  useEffect(() => {
    let vigente = true;
    const t = setTimeout(() => cargar(1, () => vigente), q ? 300 : 0);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [cargar, q]);

  const descargar = async () => {
    if (descargando) return;
    setDescargando(true);
    setError('');
    setAviso('');
    try {
      await descargarClientes({ q: q.trim(), origen });
      setAviso('Excel descargado. Trae datos personales: guárdalo con cuidado y no lo compartas.');
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo descargar el Excel.'));
    } finally {
      setDescargando(false);
    }
  };

  const buscarPersona = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAbierto('');
    setBuscada(String(new FormData(e.currentTarget).get('persona') ?? '').trim());
  };
  const alBorrar = async (texto: string) => {
    setAbierto('');
    setBuscada('');
    await cargar(1);
    setAviso(texto);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Pedidos y solicitudes</p>
          <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Clientes</h1>
        </div>
        <button type="button" onClick={descargar} aria-disabled={descargando} className="inline-flex items-center gap-2 rounded-xl bg-marca px-5 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          <Download className="h-4 w-4" aria-hidden /> {descargando ? 'Descargando…' : 'Descargar Excel'}
        </button>
      </div>
      <p className="mt-2 text-sm text-suave">La lista se arma sola con quienes hicieron un pedido o escribieron. El Excel trae lo que se ve con el filtro.</p>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Buscar cliente</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="Nombre, correo o teléfono" className="w-full rounded-xl border borde-campo bg-superficie py-3 pl-10 pr-3 text-base text-texto placeholder:text-suave focus:border-marca" />
        </label>
        <label className="flex items-center gap-2 text-sm text-suave">
          Origen
          <select id="filtro-origen" value={origen} onChange={(e) => setOrigen(e.target.value as OrigenCliente | '')} className="rounded-lg border borde-campo bg-superficie px-3 py-2 text-sm text-texto focus:border-marca">
            <option value="">Todos</option>
            {ORIGENES_CLIENTE.map((o) => <option key={o} value={o}>{NOMBRE_ORIGEN_CLIENTE[o]}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-4"><Mensajes error={error} aviso={aviso} /></div>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-widest text-suave" role="status">{datos ? cuantos(datos.total, 'cliente', 'clientes') : error ? '' : 'Cargando…'}</p>

      <ul className="mt-2 divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
        {datos?.clientes.map((c) => {
          const quien = c.nombre || c.email || c.telefono;
          return (
            <li key={c.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-texto">{quien}</p>
                  <p className="break-words text-sm text-suave">{[c.nombre && c.email, c.telefono].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 text-xs text-suave">{c.origenes.map((o) => NOMBRE_ORIGEN_CLIENTE[o]).join(', ')} · Último contacto {fecha(c.ultimoContacto)}</p>
                </div>
                {c.compras > 0 && (
                  <p className="shrink-0 text-sm text-suave sm:text-right">
                    <span className="font-mono font-bold text-texto">{formatearPesos(c.totalComprado)}</span> en {cuantos(c.compras, 'compra', 'compras')}
                  </p>
                )}
                <div className="flex shrink-0 flex-wrap gap-2">
                  {c.telefono && (
                    <a href={whatsappLink(`${c.nombre.trim() ? `Hola ${c.nombre.trim().split(' ')[0]}` : 'Hola'}, te escribimos de Motos 360.`, numeroWhatsApp(c.telefono))} target="_blank" rel="noopener" className={claseBoton}>
                      <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp<span className="sr-only"> a {quien} (abre en otra pestaña)</span>
                    </a>
                  )}
                  {c.email && (
                    <a href={`mailto:${c.email}`} className={claseBoton}>
                      <Mail className="h-4 w-4" aria-hidden /> Correo<span className="sr-only"> a {quien}</span>
                    </a>
                  )}
                  <button type="button" onClick={() => { setBuscada(''); setAbierto(abierto === c.id ? '' : c.id); }} aria-expanded={abierto === c.id} className={claseBoton}>
                    <ShieldCheck className="h-4 w-4" aria-hidden /> Sus datos<span className="sr-only"> de {quien}</span>
                  </button>
                </div>
              </div>
              {abierto === c.id && <div className="mt-4"><DatosPersona id={c.id} onError={onError} onBorrado={alBorrar} /></div>}
            </li>
          );
        })}
        {datos && !datos.clientes.length && <li className="p-6 text-center text-sm text-suave">No hay clientes con ese filtro.</li>}
      </ul>
      {datos && datos.pagina < datos.paginas && (
        <button type="button" onClick={() => cargar(datos.pagina + 1)} className="mt-4 w-full rounded-xl border border-linea py-3 text-sm text-suave hover:text-texto">Ver más</button>
      )}

      <section className="mt-8 rounded-2xl border border-linea bg-superficie p-4 sm:p-5">
        <h2 className="font-titulo text-xl font-bold uppercase">¿Alguien pidió sus datos?</h2>
        <p className="mt-1 text-sm text-suave">Si una persona pide ver o borrar lo que la tienda guarda de ella y no aparece en la lista, búscala por su correo o teléfono completo. Incluye las solicitudes archivadas.</p>
        <form onSubmit={buscarPersona} className="mt-3 flex flex-col gap-3 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Correo o teléfono de la persona</span>
            <input name="persona" id="persona-datos" required maxLength={160} autoComplete="off" placeholder="Correo o teléfono completo" className="w-full rounded-xl border borde-campo bg-fondo p-3 text-base text-texto placeholder:text-suave focus:border-marca" />
          </label>
          <button type="submit" className="rounded-xl border border-linea px-5 py-3 text-sm hover:border-marca">Buscar sus datos</button>
        </form>
        {buscada && <div className="mt-4"><DatosPersona key={buscada} id={buscada} onError={onError} onBorrado={alBorrar} /></div>}
      </section>
    </>
  );
}
