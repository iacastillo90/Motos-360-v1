import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Archive, ArchiveRestore, Mail, MessageCircle, Phone, Trash2 } from 'lucide-react';
import { ESTADOS_SOLICITUD, ETIQUETAS_CHAT, NOMBRE_ETIQUETA, TIPOS_SOLICITUD, type EstadoSolicitud, type EtiquetaChat, type Solicitud, type TipoSolicitud } from '@motos360/shared';
import { whatsappLink } from '@/config/site';
import { archivarSolicitud, borrarConversacion, borrarSolicitud, cambiarEstadoSolicitud, listarSolicitudes, type PaginaSolicitudes } from './api';
import { usePuede } from './permisos';
import { useTurno } from './useTurno';

const cuantas = (n: number, chats: boolean) => `${n} ${chats ? (n === 1 ? 'conversación' : 'conversaciones') : n === 1 ? 'solicitud' : 'solicitudes'}`;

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
  /** Solo las conversaciones del asistente (pestaña de Panel → Asistente), sin el encabezado de la pantalla. */
  soloChats?: boolean;
}

/** Lo que llega desde los formularios del sitio (contacto, mayoristas, reservas y newsletter) y los chats del asistente. */
export function Solicitudes({ onError, onNuevas, soloChats = false }: Props) {
  const { search } = useLocation();
  const [tipo, setTipoActual] = useState<TipoSolicitud | ''>(() => (soloChats ? 'chat' : deUrl(new URLSearchParams(search).get('tipo'), TIPOS_SOLICITUD)));
  const [estado, setEstado] = useState<EstadoSolicitud | ''>(() => deUrl(new URLSearchParams(search).get('estado'), ESTADOS_SOLICITUD));
  const [etiqueta, setEtiqueta] = useState<EtiquetaChat | ''>(() => (new URLSearchParams(search).get('etiqueta') === 'lista-para-comprar' ? 'lista-para-comprar' : ''));
  const [archivadas, setArchivadas] = useState(false);
  const setTipo = (t: TipoSolicitud | '') => {
    setTipoActual(t);
    setEtiqueta('');
  };
  const verChats = tipo === 'chat';
  const puede = usePuede();
  const puedeBorrar = (s: Solicitud) => puede(s.chat ? 'asistente.configurar' : 'solicitudes.borrar');
  const [datos, setDatos] = useState<PaginaSolicitudes | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  /** Conteo de la lista: recibe el foco cuando se borra la conversación que lo tenía (WCAG 2.4.3). */
  const conteoRef = useRef<HTMLParagraphElement>(null);

  const tomarTurno = useTurno();
  const cargar = useCallback(
    async (pagina = 1) => {
      const vigente = tomarTurno();
      setCargando(true);
      setError('');
      try {
        const r = await listarSolicitudes({ tipo: tipo || undefined, estado: estado || undefined, etiqueta: (verChats && etiqueta) || undefined, archivadas, pagina });
        if (!vigente()) return;
        setDatos((prev) => (pagina > 1 && prev ? { ...r, solicitudes: [...prev.solicitudes, ...r.solicitudes] } : r));
        onNuevas(r.nuevas);
      } catch (e) {
        if (!vigente()) return;
        onError(e);
        setError(e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes.');
      } finally {
        if (vigente()) setCargando(false);
      }
    },
    [tipo, estado, etiqueta, archivadas, verChats, tomarTurno, onError, onNuevas],
  );
  // Tras archivar o borrar se recarga el filtro que esté elegido en ese momento
  const recargar = useRef(cargar);
  recargar.current = cargar;

  useEffect(() => {
    cargar(1);
  }, [cargar]);

  const cambiar = async (s: Solicitud, nuevo: EstadoSolicitud) => {
    try {
      const r = await cambiarEstadoSolicitud(s.id, nuevo);
      setDatos((prev) => prev && { ...prev, solicitudes: prev.solicitudes.map((x) => (x.id === r.id ? r : x)) });
      const antes = s.estado === 'nueva' ? 1 : 0;
      const despues = nuevo === 'nueva' ? 1 : 0;
      // Las archivadas no cuentan como nuevas
      if (datos && !s.archivadaEn) {
        const n = Math.max(0, datos.nuevas - antes + despues);
        setDatos((prev) => prev && { ...prev, nuevas: n });
        onNuevas(n);
      }
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el estado.');
    }
  };

  /** Hace algo que saca la solicitud de esta lista y la vuelve a cargar, para no saltarse ninguna en "Ver más". */
  const sacarDeLaLista = async (accion: () => Promise<unknown>, listo: string, falla: string) => {
    setAviso('');
    try {
      await accion();
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : falla);
      return;
    }
    await recargar.current(1);
    setAviso(listo);
    conteoRef.current?.focus();
  };

  const archivar = (s: Solicitud) =>
    s.archivadaEn
      ? sacarDeLaLista(() => archivarSolicitud(s.id, false), `${s.numero} volvió a la lista.`, 'No se pudo devolver a la lista.')
      : sacarDeLaLista(() => archivarSolicitud(s.id, true), `${s.numero} quedó archivada. La encuentras en "Archivadas".`, 'No se pudo archivar.');

  /** Spam o supresión de datos (Ley 21.719): borra de verdad, solo el dueño. */
  const borrar = async (s: Solicitud) => {
    if (s.chat) {
      if (!window.confirm(`¿Borrar la conversación ${s.numero}? Se borra de verdad, con el nombre y teléfono si los dejó. No se puede deshacer.`)) return;
      await sacarDeLaLista(() => borrarConversacion(s.numero), 'Conversación borrada. Se quitó de la lista.', 'No se pudo borrar la conversación.');
      return;
    }
    if (!window.confirm(`¿Borrar la solicitud ${s.numero}? Se borra de verdad, con todos los datos de la persona. No se puede deshacer.`)) return;
    await sacarDeLaLista(() => borrarSolicitud(s.id), `Solicitud ${s.numero} borrada.`, 'No se pudo borrar la solicitud.');
  };

  const hayMas = datos ? datos.solicitudes.length < datos.total : false;

  return (
    <>
      {!soloChats && (
        <>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Formularios del sitio y asistente</p>
          <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
            Solicitudes <span className="text-marca-claro">recibidas</span>
          </h1>
          <p className="mt-2 text-sm text-suave">Consultas, listas mayoristas, reservas de moto, suscripciones y chats del asistente. Marca cada una cuando la atiendas.</p>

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
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm text-suave">
          Estado
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value as EstadoSolicitud | '')}
            className="rounded-lg border borde-campo bg-superficie px-3 py-2 text-sm text-texto focus:border-marca"
          >
            <option value="">Todos</option>
            {ESTADOS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-suave">
          Mostrar
          <select
            id="filtro-archivadas"
            value={archivadas ? '1' : ''}
            onChange={(e) => setArchivadas(e.target.value === '1')}
            className="rounded-lg border borde-campo bg-superficie px-3 py-2 text-sm text-texto focus:border-marca"
          >
            <option value="">Sin archivar</option>
            <option value="1">Archivadas</option>
          </select>
        </label>
        {verChats && (
          <label className="flex items-center gap-2 text-sm text-suave">
            Etiqueta
            <select
              id="filtro-etiqueta"
              value={etiqueta}
              onChange={(e) => setEtiqueta(e.target.value as EtiquetaChat | '')}
              className="rounded-lg border borde-campo bg-superficie px-3 py-2 text-sm text-texto focus:border-marca"
            >
              <option value="">Todas</option>
              {ETIQUETAS_CHAT.map((e) => <option key={e} value={e}>{NOMBRE_ETIQUETA[e]}</option>)}
            </select>
          </label>
        )}
      </div>

      <div role="alert">{error && <p className="mt-4 rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">{error}</p>}</div>
      <div role="status">{aviso && <p className="mt-4 rounded-lg border border-exito/50 bg-exito/10 p-3 text-sm text-exito">{aviso}</p>}</div>

      <p ref={conteoRef} tabIndex={-1} className="mt-4 font-mono text-[11px] uppercase tracking-widest text-suave" aria-live="polite">
        {cargando && !datos ? 'Cargando…' : cuantas(datos?.total ?? 0, verChats)}
      </p>

      <ul className="mt-2 space-y-3">
        {datos?.solicitudes.map((s) => (
          <li key={s.id} className={`rounded-2xl border bg-superficie p-4 sm:p-5 ${s.estado === 'nueva' ? 'border-marca/60' : 'border-linea'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-wider text-suave">{s.numero} · {fecha(s.creadaEn)}</p>
                <p className="mt-0.5 font-semibold text-texto">{s.titulo}</p>
                {s.chat && (
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 font-mono uppercase tracking-wider ${s.chat.etiqueta === 'lista-para-comprar' ? 'bg-marca text-white' : 'border border-linea text-suave'}`}>
                      {NOMBRE_ETIQUETA[s.chat.etiqueta]}
                    </span>
                    <span className="font-mono text-suave">Puntaje {s.chat.puntaje}</span>
                  </p>
                )}
              </div>
              <select
                value={s.estado}
                onChange={(e) => cambiar(s, e.target.value as EstadoSolicitud)}
                aria-label={`Estado de ${s.numero}`}
                className="rounded-lg border borde-campo bg-fondo px-2.5 py-1.5 font-mono text-xs uppercase text-texto focus:border-marca"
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
            {s.chat && s.chat.mensajes.length > 0 && (
              <details className="mt-3 rounded-xl border border-linea bg-fondo/60 p-3">
                <summary className="cursor-pointer text-sm text-texto">Ver conversación ({s.chat.mensajes.length} mensajes)<span className="sr-only"> de {s.numero}</span></summary>
                <ol className="mt-3 space-y-2 text-sm">
                  {s.chat.mensajes.map((m, i) => (
                    <li key={i} className={m.de === 'cliente' ? 'text-texto' : 'text-suave'}>
                      <span className="font-mono text-[11px] uppercase tracking-wider">{m.de === 'cliente' ? 'Cliente' : 'Asistente'} · {fecha(m.en)}</span>
                      <p className="whitespace-pre-line break-words">{m.texto}</p>
                    </li>
                  ))}
                </ol>
              </details>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {s.email && (
                <a href={`mailto:${s.email}?subject=${encodeURIComponent(`Motos 360 · ${s.numero}`)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                  <Mail className="h-4 w-4" aria-hidden /> Responder por correo<span className="sr-only"> a {s.nombre || s.email} ({s.numero})</span>
                </a>
              )}
              {s.telefono && (
                <>
                  <a href={whatsappLink(`Hola ${s.nombre.split(' ')[0]}, te escribimos de Motos 360 por tu solicitud ${s.numero}.`, numeroWhatsApp(s.telefono))} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                    <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp<span className="sr-only"> a {s.nombre || s.numero} (abre en otra pestaña)</span>
                  </a>
                  <a href={`tel:${s.telefono.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                    <Phone className="h-4 w-4" aria-hidden /> Llamar<span className="sr-only"> a {s.nombre || s.numero}</span>
                  </a>
                </>
              )}
              <button type="button" onClick={() => archivar(s)} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm text-suave hover:border-marca hover:text-texto">
                {s.archivadaEn ? <ArchiveRestore className="h-4 w-4" aria-hidden /> : <Archive className="h-4 w-4" aria-hidden />}
                {s.archivadaEn ? 'Devolver a la lista' : 'Archivar'}<span className="sr-only"> {s.numero}</span>
              </button>
              {puedeBorrar(s) && (
                <button type="button" onClick={() => borrar(s)} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm text-suave hover:border-marca hover:text-marca-claro">
                  <Trash2 className="h-4 w-4" aria-hidden /> {s.chat ? 'Borrar conversación' : 'Borrar'}<span className="sr-only"> {s.numero}</span>
                </button>
              )}
            </div>
          </li>
        ))}
        {datos && datos.solicitudes.length === 0 && (
          <li className="rounded-2xl border border-linea bg-superficie p-6 text-center text-sm text-suave">No hay solicitudes con ese filtro.</li>
        )}
      </ul>

      {hayMas && (
        <button onClick={() => !cargando && cargar((datos?.pagina ?? 1) + 1)} aria-disabled={cargando} className="mt-4 w-full rounded-xl border border-linea py-3 text-sm text-suave hover:text-texto aria-disabled:opacity-50">
          {cargando ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </>
  );
}
