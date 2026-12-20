import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { ESTADOS_SOLICITUD, TIPOS_SOLICITUD, type EstadoSolicitud, type EtiquetaChat, type Solicitud, type TipoSolicitud } from '@motos360/shared';
import { whatsappLink } from '@/config/site';
import { cambiarEstadoSolicitud, listarSolicitudes, type PaginaSolicitudes } from './api';

const TIPOS: { id: TipoSolicitud | ''; label: string }[] = [
  { id: '', label: 'Todas' },
  { id: 'contacto', label: 'Contacto' },
  { id: 'mayorista', label: 'Mayoristas' },
  { id: 'reserva-moto', label: 'Reservas de moto' },
  { id: 'newsletter', label: 'Newsletter' },
  { id: 'chat', label: 'Chats del asistente' },
];

/** Filtros iniciales desde la URL (?tipo=…&estado=…&etiqueta=…), para los enlaces del resumen del panel. */
const deUrl = <T extends string>(v: string | null, validos: readonly T[]): T | '' => (v && (validos as readonly string[]).includes(v) ? (v as T) : '');

const ESTADOS: { id: EstadoSolicitud; label: string }[] = [
  { id: 'nueva', label: 'Nueva' },
  { id: 'en-proceso', label: 'En proceso' },
  { id: 'cerrada', label: 'Cerrada' },
];

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Solo dígitos, con 56 adelante, para abrir el chat de WhatsApp con el cliente. */
const numeroWhatsApp = (tel: string) => {
  const d = tel.replace(/\D/g, '');
  return d.startsWith('56') ? d : `56${d.replace(/^0+/, '')}`;
};

interface Props {
  onError: (e: unknown) => void;
  onNuevas: (n: number) => void;
}

/** Lo que llega desde los formularios del sitio: contacto, mayoristas, reservas y newsletter. */
export function Solicitudes({ onError, onNuevas }: Props) {
  const { search } = useLocation();
  const [tipo, setTipoActual] = useState<TipoSolicitud | ''>(() => deUrl(new URLSearchParams(search).get('tipo'), TIPOS_SOLICITUD));
  const [estado, setEstado] = useState<EstadoSolicitud | ''>(() => deUrl(new URLSearchParams(search).get('estado'), ESTADOS_SOLICITUD));
  const [etiqueta, setEtiqueta] = useState<EtiquetaChat | ''>(() => (new URLSearchParams(search).get('etiqueta') === 'lista-para-comprar' ? 'lista-para-comprar' : ''));
  const setTipo = (t: TipoSolicitud | '') => {
    setTipoActual(t);
    setEtiqueta('');
  };
  const [datos, setDatos] = useState<PaginaSolicitudes | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(
    async (pagina = 1) => {
      setCargando(true);
      setError('');
      try {
        const r = await listarSolicitudes({ tipo: tipo || undefined, estado: estado || undefined, etiqueta: etiqueta || undefined, pagina });
        setDatos((prev) => (pagina > 1 && prev ? { ...r, solicitudes: [...prev.solicitudes, ...r.solicitudes] } : r));
        onNuevas(r.nuevas);
      } catch (e) {
        onError(e);
        setError(e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes.');
      } finally {
        setCargando(false);
      }
    },
    [tipo, estado, etiqueta, onError, onNuevas],
  );

  useEffect(() => {
    cargar(1);
  }, [cargar]);

  const cambiar = async (s: Solicitud, nuevo: EstadoSolicitud) => {
    try {
      const r = await cambiarEstadoSolicitud(s.id, nuevo);
      setDatos((prev) => prev && { ...prev, solicitudes: prev.solicitudes.map((x) => (x.id === r.id ? r : x)) });
      const antes = s.estado === 'nueva' ? 1 : 0;
      const despues = nuevo === 'nueva' ? 1 : 0;
      if (datos) {
        const n = Math.max(0, datos.nuevas - antes + despues);
        setDatos((prev) => prev && { ...prev, nuevas: n });
        onNuevas(n);
      }
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el estado.');
    }
  };

  const hayMas = datos ? datos.solicitudes.length < datos.total : false;

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Formularios del sitio</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        Solicitudes <span className="text-marca-claro">recibidas</span>
      </h1>
      <p className="mt-2 text-sm text-suave">Consultas, listas mayoristas, reservas de moto y suscripciones. Marca cada una cuando la atiendas.</p>

      <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por tipo">
        {TIPOS.map((t) => (
          <button
            key={t.id || 'todas'}
            onClick={() => setTipo(t.id)}
            aria-pressed={tipo === t.id}
            className={`shrink-0 rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
              tipo === t.id ? 'border-marca bg-marca text-white' : 'border-linea text-suave hover:text-texto'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-suave">
        Estado
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoSolicitud | '')}
          className="rounded-lg border border-linea bg-superficie px-3 py-2 text-sm text-texto outline-none focus:border-marca"
        >
          <option value="">Todos</option>
          {ESTADOS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
      </label>
      {etiqueta === 'lista-para-comprar' && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-texto">
          Solo chats listos para comprar.
          <button type="button" onClick={() => setEtiqueta('')} className="rounded-lg border border-linea px-3 py-1 text-xs text-suave hover:text-texto">Ver todos los chats</button>
        </p>
      )}

      {error && <p role="alert" className="mt-4 rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">{error}</p>}

      <p className="mt-4 font-mono text-[11px] uppercase tracking-widest text-suave" aria-live="polite">
        {cargando && !datos ? 'Cargando…' : `${datos?.total ?? 0} solicitudes`}
      </p>

      <ul className="mt-2 space-y-3">
        {datos?.solicitudes.map((s) => (
          <li key={s.id} className={`rounded-2xl border bg-superficie p-4 sm:p-5 ${s.estado === 'nueva' ? 'border-marca/60' : 'border-linea'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-wider text-suave">{s.numero} · {fecha(s.creadaEn)}</p>
                <p className="mt-0.5 font-semibold text-texto">{s.titulo}</p>
              </div>
              <select
                value={s.estado}
                onChange={(e) => cambiar(s, e.target.value as EstadoSolicitud)}
                aria-label={`Estado de ${s.numero}`}
                className="rounded-lg border border-linea bg-fondo px-2.5 py-1.5 font-mono text-xs uppercase text-texto outline-none focus:border-marca"
              >
                {ESTADOS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </select>
            </div>

            {Object.keys(s.datos).length > 0 && (
              <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[160px_1fr]">
                {Object.entries(s.datos).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-suave">{k}</dt>
                    <dd className="whitespace-pre-line break-words text-texto">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {s.tipo === 'newsletter' && <p className="mt-2 text-sm text-texto">{s.email}</p>}

            <div className="mt-3 flex flex-wrap gap-2">
              {s.email && (
                <a href={`mailto:${s.email}?subject=${encodeURIComponent(`Motos 360 · ${s.numero}`)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                  <Mail className="h-4 w-4" aria-hidden /> Responder por correo
                </a>
              )}
              {s.telefono && (
                <>
                  <a href={whatsappLink(`Hola ${s.nombre.split(' ')[0]}, te escribimos de Motos 360 por tu solicitud ${s.numero}.`, numeroWhatsApp(s.telefono))} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                    <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
                  </a>
                  <a href={`tel:${s.telefono.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                    <Phone className="h-4 w-4" aria-hidden /> Llamar
                  </a>
                </>
              )}
            </div>
          </li>
        ))}
        {datos && datos.solicitudes.length === 0 && (
          <li className="rounded-2xl border border-linea bg-superficie p-6 text-center text-sm text-suave">No hay solicitudes con ese filtro.</li>
        )}
      </ul>

      {hayMas && (
        <button onClick={() => cargar((datos?.pagina ?? 1) + 1)} disabled={cargando} className="mt-4 w-full rounded-xl border border-linea py-3 text-sm text-suave hover:text-texto disabled:opacity-50">
          {cargando ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </>
  );
}
