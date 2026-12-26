/**
 * Panel → Asistente (tarea 5.5, docs/CHATBOT.md 7.4).
 * - Conversaciones: los chats del asistente (solicitudes de tipo "chat") con puntaje, etiqueta y filtro. Dueño y vendedor.
 * - Preguntas sin respuesta: lo que el asistente no entendió. Ambos las ven y marcan; solo el dueño las convierte
 *   en pregunta frecuente o sinónimo.
 * - Inteligencia artificial (IaAsistente.tsx): modo guiado o con IA, proveedor, token y topes. Solo el dueño.
 * - Configuración y Probar: solo el dueño (asistente.configurar). Encender o apagar, horario humano, aviso de
 *   privacidad, puntaje (pesos y umbral), sinónimos y preguntas frecuentes.
 */
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ACCIONES_INTENCION, ESTADOS_SIN_RESPUESTA, NOMBRE_ESTADO_SIN_RESPUESTA, VARIABLES_ASISTENTE, VARIABLES_TEXTO, type AccionIntencion,
  type AsistenteSitio, type ConfigAsistente, type ConversionSinRespuesta, type EstadoSinRespuesta, type PanelAsistente,
  type PreguntaFrecuente, type PreguntaSinRespuesta, type PruebaAsistente,
} from '@motos360/shared';
import {
  cambiarSinRespuesta, convertirSinRespuesta, ErrorApi, guardarAsistente, leerAsistente, leerIa, listarSinRespuesta, probarAsistente, type PaginaSinRespuesta,
} from './api';
import { Bloque, Campo, Entrada, ListaEditable, Mensajes, Numero, Texto, claseInput, useAriaCampo } from './campos';
import { IaAsistente } from './IaAsistente';
import { usePuede } from './permisos';
import { Solicitudes } from './Solicitudes';

type Pestana = 'conversaciones' | 'sin-respuesta' | 'configuracion' | 'ia' | 'probar';

const NOMBRE_ACCION: Record<AccionIntencion, string> = {
  stock: 'Pregunta por stock',
  despacho: 'Pregunta por despacho o retiro',
  moto: 'Dice qué moto tiene',
  ver_ficha: 'Ve la ficha de un producto',
  agregar_carro: 'Agrega al carro',
  cotizacion: 'Pide cotización o precio por cantidad',
  contacto: 'Deja nombre y teléfono',
};

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Mensaje de la API en palabras, con el campo que falló si viene. */
function mensajeDe(e: unknown, porDefecto: string) {
  if (!(e instanceof ErrorApi)) return porDefecto;
  const [campo, msg] = Object.entries(e.campos)[0] ?? [];
  return campo ? `${msg} (campo: ${campo})` : e.message;
}

/**
 * Campo del formulario de configuración que corresponde a un error de la API ("config.sinonimos.0.variantes" →
 * sin-variantes-0), para marcarlo y llevarle el foco (WCAG 3.3.1). Undefined si no se reconoce.
 */
function idDeCampoApi(e: unknown): { id: string; mensaje: string } | undefined {
  if (!(e instanceof ErrorApi)) return undefined;
  const [campo, mensaje] = Object.entries(e.campos)[0] ?? [];
  if (!campo) return undefined;
  const lista = campo.match(/^config\.(sinonimos|preguntas)\.(\d+)\.(\w+)/);
  if (lista) return { id: `${lista[1] === 'sinonimos' ? 'sin' : 'faq'}-${lista[3]}-${lista[2]}`, mensaje };
  const simples: Record<string, string> = {
    'sitio.whatsappDerivacion': 'asistente-whatsapp', 'sitio.horarioHumano': 'asistente-horario', 'sitio.feriados': 'asistente-feriados',
    'sitio.saludo': 'asistente-saludo', 'sitio.avisoPrivacidad': 'asistente-aviso', 'sitio.versionAviso': 'asistente-version',
    'config.umbral': 'asistente-umbral', 'config.puntajeMaximo': 'asistente-maximo',
  };
  const id = simples[campo];
  return id ? { id, mensaje } : undefined;
}

const limpiar = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);

/** Lista de palabras separadas por coma. Guarda su propio texto para que se pueda escribir la coma y el espacio. */
function ListaComas({ id, valor, onCambio, placeholder }: { id?: string; valor: string[]; onCambio: (l: string[]) => void; placeholder?: string }) {
  const aria = useAriaCampo(id);
  const [texto, setTexto] = useState(valor.join(', '));
  useEffect(() => {
    setTexto((t) => (limpiar(t).join('|') === valor.join('|') ? t : valor.join(', ')));
  }, [valor]);
  return (
    <input
      id={id}
      value={texto}
      placeholder={placeholder}
      autoComplete="off"
      {...aria}
      onChange={(e) => {
        setTexto(e.target.value);
        onCambio(limpiar(e.target.value));
      }}
      className={claseInput}
    />
  );
}

export function Asistente({ onError, onNuevas }: { onError: (e: unknown) => void; onNuevas: (n: number) => void }) {
  const puede = usePuede();
  const configura = puede('asistente.configurar');
  const pestanas: { id: Pestana; texto: string }[] = [
    ...(puede('solicitudes.gestionar') ? [{ id: 'conversaciones' as const, texto: 'Conversaciones' }, { id: 'sin-respuesta' as const, texto: 'Preguntas sin respuesta' }] : []),
    ...(configura ? [{ id: 'configuracion' as const, texto: 'Configuración' }, { id: 'ia' as const, texto: 'Inteligencia artificial' }, { id: 'probar' as const, texto: 'Probar' }] : []),
  ];
  const [activa, setActiva] = useState<Pestana>(pestanas[0]?.id ?? 'configuracion');
  const [panel, setPanel] = useState<PanelAsistente | null>(null);
  const [conIa, setConIa] = useState(false);
  const [error, setError] = useState('');
  const base = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const cargar = useCallback(async () => {
    if (!configura) return;
    try {
      const [p, ia] = await Promise.all([leerAsistente(), leerIa()]);
      setPanel(p);
      setConIa(ia.config.modo === 'ia');
    } catch (e) {
      onError(e);
      setError(mensajeDe(e, 'No se pudo cargar la configuración del asistente.'));
    }
  }, [configura, onError]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /** Flechas, Inicio y Fin mueven entre pestañas (patrón de pestañas de WAI-ARIA). */
  const teclas = (e: KeyboardEvent) => {
    const i = pestanas.findIndex((p) => p.id === activa);
    const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: pestanas.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    const p = pestanas[(destino + pestanas.length) % pestanas.length];
    setActiva(p.id);
    refs.current[p.id]?.focus();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Atención automática en la tienda</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Asistente <span className="text-marca-claro">de la tienda</span>
        </h1>
        <p className="mt-2 text-sm text-suave">
          {conIa ? 'Una IA responde lo que escriben los clientes, solo con datos de la tienda.' : 'Responde con botones, el catálogo y el contenido del sitio, sin IA.'} Cada conversación queda como "consulta" o "lista para comprar" según su puntaje.
        </p>
        {panel && (
          <p className="mt-2 text-sm" aria-live="polite">
            Estado:{' '}
            <strong className={panel.sitio.activo ? 'text-exito' : 'text-marca-claro'}>{panel.sitio.activo ? 'encendido' : 'apagado'}</strong>
            {' · '}
            {panel.resumen.conversaciones} conversaciones, {panel.resumen.listasParaComprar} listas para comprar, {panel.resumen.sinRespuesta} preguntas sin respuesta pendientes
          </p>
        )}
      </div>

      <Mensajes error={error} />

      <div role="tablist" aria-label="Secciones del asistente" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" onKeyDown={teclas}>
        {pestanas.map((p) => (
          <button
            key={p.id}
            ref={(el) => {
              refs.current[p.id] = el;
            }}
            id={`${base}-tab-${p.id}`}
            role="tab"
            type="button"
            aria-selected={activa === p.id}
            aria-controls={`${base}-panel-${p.id}`}
            tabIndex={activa === p.id ? 0 : -1}
            onClick={() => setActiva(p.id)}
            className={`shrink-0 rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
              activa === p.id ? 'border-marca bg-marca text-white' : 'border-linea text-suave hover:text-texto'
            }`}
          >
            {p.texto}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${base}-panel-${activa}`} aria-labelledby={`${base}-tab-${activa}`} tabIndex={0} className="rounded-lg">
        {activa === 'conversaciones' && <Solicitudes soloChats onError={onError} onNuevas={onNuevas} />}
        {activa === 'sin-respuesta' && (
          <SinRespuesta
            config={panel?.config ?? null}
            onConfig={(config) => setPanel((p) => p && { ...p, config })}
            onCambio={cargar}
            onError={onError}
          />
        )}
        {activa === 'configuracion' && (panel ? <Configuracion panel={panel} onGuardado={setPanel} onError={onError} /> : <p className="text-sm text-suave">Cargando…</p>)}
        {activa === 'ia' && <IaAsistente onError={onError} onModo={(m) => setConIa(m === 'ia')} />}
        {activa === 'probar' && <Probar onError={onError} />}
      </div>
    </div>
  );
}

/* ---------- Preguntas sin respuesta ---------- */

function SinRespuesta({ config, onConfig, onCambio, onError }: {
  config: ConfigAsistente | null;
  onConfig: (c: ConfigAsistente) => void;
  onCambio: () => void;
  onError: (e: unknown) => void;
}) {
  const [estado, setEstado] = useState<EstadoSinRespuesta>('pendiente');
  const [datos, setDatos] = useState<PaginaSinRespuesta | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [convirtiendo, setConvirtiendo] = useState<string | null>(null);
  /** Conteo de la lista: recibe el foco cuando sale de la lista la pregunta que lo tenía (WCAG 2.4.3). */
  const conteoRef = useRef<HTMLParagraphElement>(null);

  const cargar = useCallback(
    async (pagina = 1) => {
      try {
        const r = await listarSinRespuesta(estado, pagina);
        setDatos((prev) => (pagina > 1 && prev ? { ...r, preguntas: [...prev.preguntas, ...r.preguntas] } : r));
      } catch (e) {
        onError(e);
        setError(mensajeDe(e, 'No se pudieron cargar las preguntas.'));
      }
    },
    [estado, onError],
  );

  useEffect(() => {
    cargar(1);
  }, [cargar]);

  const quitar = (id: string) => {
    setDatos((prev) => prev && { ...prev, total: prev.total - 1, preguntas: prev.preguntas.filter((x) => x.id !== id) });
    conteoRef.current?.focus();
  };

  const marcar = async (q: PreguntaSinRespuesta, nuevo: EstadoSinRespuesta) => {
    setError('');
    try {
      await cambiarSinRespuesta(q.id, nuevo);
      quitar(q.id);
      setAviso(`"${q.texto}" quedó ${NOMBRE_ESTADO_SIN_RESPUESTA[nuevo].toLowerCase()}.`);
      onCambio();
    } catch (e) {
      onError(e);
      setError(mensajeDe(e, 'No se pudo cambiar el estado.'));
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-suave">
        Lo que los clientes escribieron y el asistente no supo responder, sin datos personales y agrupado. {config ? 'Conviértelo en sinónimo o pregunta frecuente para que la próxima vez responda.' : 'El dueño puede convertirlas en sinónimos o preguntas frecuentes.'}
      </p>
      <label className="flex items-center gap-2 text-sm text-suave">
        Estado
        <select id="sin-respuesta-estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoSinRespuesta)} className="rounded-lg border borde-campo bg-superficie px-3 py-2 text-sm text-texto focus:border-marca">
          {ESTADOS_SIN_RESPUESTA.map((e) => <option key={e} value={e}>{NOMBRE_ESTADO_SIN_RESPUESTA[e]}</option>)}
        </select>
      </label>
      <Mensajes error={error} aviso={aviso} />
      <p ref={conteoRef} tabIndex={-1} className="font-mono text-[11px] uppercase tracking-widest text-suave" aria-live="polite">{datos ? `${datos.total} preguntas` : 'Cargando…'}</p>
      <ul className="space-y-3">
        {datos?.preguntas.map((q) => (
          <li key={q.id} className="rounded-2xl border border-linea bg-superficie p-4">
            <p className="break-words font-semibold text-texto">"{q.texto}"</p>
            <p className="mt-1 font-mono text-[11px] text-suave">
              {q.veces} {q.veces === 1 ? 'vez' : 'veces'} · última {fecha(q.ultimaVez)} · conversación {q.ultimaConversacion}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {config && q.estado !== 'resuelta' && (
                <button
                  id={`convertir-${q.id}`}
                  type="button"
                  aria-expanded={convirtiendo === q.id}
                  onClick={() => setConvirtiendo(convirtiendo === q.id ? null : q.id)}
                  className="rounded-lg bg-marca px-3 py-1.5 text-sm text-white hover:bg-marca-claro"
                >
                  Convertir<span className="sr-only"> "{q.texto}"</span>
                </button>
              )}
              {ESTADOS_SIN_RESPUESTA.filter((e) => e !== q.estado).map((e) => (
                <button key={e} type="button" onClick={() => marcar(q, e)} className="rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                  {e === 'resuelta' ? 'Marcar resuelta' : e === 'ignorada' ? 'Ignorar' : 'Volver a pendiente'}
                  <span className="sr-only"> "{q.texto}"</span>
                </button>
              ))}
            </div>
            {config && convirtiendo === q.id && (
              <Convertir
                pregunta={q}
                config={config}
                onCancelar={() => {
                  setConvirtiendo(null);
                  document.getElementById(`convertir-${q.id}`)?.focus();
                }}
                onListo={(c, texto) => {
                  setConvirtiendo(null);
                  quitar(q.id);
                  onConfig(c);
                  onCambio();
                  setError('');
                  setAviso(texto);
                }}
                onError={onError}
              />
            )}
          </li>
        ))}
        {datos && datos.preguntas.length === 0 && <li className="rounded-2xl border border-linea bg-superficie p-6 text-center text-sm text-suave">No hay preguntas en este estado.</li>}
      </ul>
      {datos && datos.preguntas.length < datos.total && (
        <button type="button" onClick={() => cargar(datos.pagina + 1)} className="w-full rounded-xl border border-linea py-3 text-sm text-suave hover:text-texto">
          Ver más
        </button>
      )}
    </div>
  );
}

function Convertir({ pregunta, config, onCancelar, onListo, onError }: {
  pregunta: PreguntaSinRespuesta;
  config: ConfigAsistente;
  onCancelar: () => void;
  onListo: (c: ConfigAsistente, aviso: string) => void;
  onError: (e: unknown) => void;
}) {
  const id = useId();
  const [destino, setDestino] = useState<ConversionSinRespuesta['destino']>('sinonimo');
  const [palabra, setPalabra] = useState(pregunta.texto.slice(0, 60));
  const [termino, setTermino] = useState('');
  const [preguntaId, setPreguntaId] = useState(config.preguntas[0]?.id ?? '');
  const [nueva, setNueva] = useState({ id: '', titulo: '', respuesta: '' });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const primero = useRef<HTMLInputElement>(null);

  useEffect(() => {
    primero.current?.focus();
  }, []);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setError('');
    setGuardando(true);
    const c: ConversionSinRespuesta =
      destino === 'sinonimo' ? { destino, termino, palabra } : destino === 'pregunta' ? { destino, preguntaId, palabra } : { destino, palabra, pregunta: nueva };
    try {
      const r = await convertirSinRespuesta(pregunta.id, c);
      const donde = destino === 'sinonimo' ? `sinónimo de "${termino}"` : destino === 'pregunta' ? `palabra clave de "${config.preguntas.find((x) => x.id === preguntaId)?.titulo}"` : `pregunta frecuente nueva "${nueva.titulo}"`;
      onListo(r.config, `Listo: "${palabra}" quedó como ${donde}.`);
    } catch (err) {
      onError(err);
      setError(mensajeDe(err, 'No se pudo convertir la pregunta.'));
    } finally {
      setGuardando(false);
    }
  };

  const opciones: { valor: ConversionSinRespuesta['destino']; texto: string }[] = [
    { valor: 'sinonimo', texto: 'Sinónimo de un producto' },
    { valor: 'pregunta', texto: 'Palabra clave de una pregunta frecuente' },
    { valor: 'pregunta-nueva', texto: 'Pregunta frecuente nueva' },
  ];

  return (
    <form
      onSubmit={guardar}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancelar();
      }}
      aria-label={`Convertir "${pregunta.texto}"`}
      className="mt-4 space-y-4 rounded-xl border border-linea bg-fondo/60 p-4"
    >
      <Campo id={`${id}-palabra`} etiqueta="Palabra o frase (puedes acortarla)" ayuda="Máximo 60 caracteres. No importan tildes ni mayúsculas.">
        <Entrada ref={primero} id={`${id}-palabra`} value={palabra} maxLength={60} onChange={(e) => setPalabra(e.target.value)} required />
      </Campo>
      <fieldset>
        <legend className="mb-1.5 text-sm text-suave">Convertir en</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {opciones.map((o) => (
            <label key={o.valor} className="flex items-center gap-2 text-sm text-texto">
              <input type="radio" name={`${id}-destino`} value={o.valor} checked={destino === o.valor} onChange={() => setDestino(o.valor)} />
              {o.texto}
            </label>
          ))}
        </div>
      </fieldset>
      {destino === 'sinonimo' && (
        <Campo id={`${id}-termino`} etiqueta="Término del catálogo" ayuda="Si ya existe, se suma como variante; si no, se crea el grupo.">
          <Entrada id={`${id}-termino`} list={`${id}-terminos`} value={termino} maxLength={60} onChange={(e) => setTermino(e.target.value)} required />
          <datalist id={`${id}-terminos`}>
            {config.sinonimos.map((s) => <option key={s.termino} value={s.termino} />)}
          </datalist>
        </Campo>
      )}
      {destino === 'pregunta' && (
        <Campo id={`${id}-pregunta`} etiqueta="Pregunta frecuente">
          <select id={`${id}-pregunta`} value={preguntaId} onChange={(e) => setPreguntaId(e.target.value)} className={claseInput}>
            {config.preguntas.map((q) => <option key={q.id} value={q.id}>{q.titulo}</option>)}
          </select>
        </Campo>
      )}
      {destino === 'pregunta-nueva' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id={`${id}-nueva-id`} etiqueta="Identificador" ayuda="Minúsculas, números y guiones (estacionamiento).">
            <Entrada id={`${id}-nueva-id`} value={nueva.id} maxLength={80} onChange={(e) => setNueva({ ...nueva, id: e.target.value })} required />
          </Campo>
          <Campo id={`${id}-nueva-titulo`} etiqueta="Texto del botón">
            <Entrada id={`${id}-nueva-titulo`} value={nueva.titulo} maxLength={60} onChange={(e) => setNueva({ ...nueva, titulo: e.target.value })} required />
          </Campo>
          <div className="sm:col-span-2">
            <Campo id={`${id}-nueva-respuesta`} etiqueta="Respuesta" ayuda={ayudaVariables}>
              <textarea id={`${id}-nueva-respuesta`} aria-describedby={`${id}-nueva-respuesta-ayuda`} value={nueva.respuesta} maxLength={800} rows={3} onChange={(e) => setNueva({ ...nueva, respuesta: e.target.value })} className={claseInput} required />
            </Campo>
          </div>
        </div>
      )}
      <Mensajes error={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" aria-disabled={guardando} className="rounded-xl bg-marca px-5 py-2 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button type="button" onClick={onCancelar} className="rounded-xl border border-linea px-5 py-2 text-sm hover:border-marca">
          Cancelar
        </button>
      </div>
    </form>
  );
}

const ayudaVariables = `Puedes usar datos del sitio entre llaves dobles: ${[...VARIABLES_TEXTO, ...VARIABLES_ASISTENTE].map((v) => `{{${v}}}`).join(', ')}.`;

/* ---------- Configuración ---------- */

function Configuracion({ panel, onGuardado, onError }: { panel: PanelAsistente; onGuardado: (p: PanelAsistente) => void; onError: (e: unknown) => void }) {
  const [sitio, setSitio] = useState<AsistenteSitio>(panel.sitio);
  const [config, setConfig] = useState<ConfigAsistente>(panel.config);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);
  /** Campo que la API rechazó: se marca (aria-invalid, mensaje unido) y recibe el foco. */
  const [errorCampo, setErrorCampo] = useState<{ id: string; mensaje: string } | null>(null);
  const errorDe = (id: string) => (errorCampo?.id === id ? errorCampo.mensaje : undefined);

  const s = <K extends keyof AsistenteSitio>(k: K, v: AsistenteSitio[K]) => setSitio((x) => ({ ...x, [k]: v }));
  const c = <K extends keyof ConfigAsistente>(k: K, v: ConfigAsistente[K]) => setConfig((x) => ({ ...x, [k]: v }));
  const frase = (k: keyof ConfigAsistente['frases'], v: string) => setConfig((x) => ({ ...x, frases: { ...x.frases, [k]: v } }));

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setError('');
    setAviso('');
    setErrorCampo(null);
    setGuardando(true);
    try {
      const r = await guardarAsistente({ sitio, config });
      setSitio(r.sitio);
      setConfig(r.config);
      onGuardado(r);
      setAviso(`Guardado. El asistente está ${r.sitio.activo ? 'encendido' : 'apagado'}.`);
    } catch (err) {
      onError(err);
      setError(mensajeDe(err, 'No se pudo guardar.'));
      const campo = idDeCampoApi(err);
      if (campo) {
        setErrorCampo(campo);
        document.getElementById(campo.id)?.focus();
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={guardar} className="space-y-5" aria-label="Configuración del asistente">
      <Bloque titulo="Encendido y atención humana" descripcion="Apagado, el asistente no aparece en la tienda y la API no atiende mensajes.">
        <label className="flex items-center gap-3 text-base text-texto">
          <input id="asistente-activo" type="checkbox" checked={sitio.activo} onChange={(e) => s('activo', e.target.checked)} className="h-5 w-5 accent-marca" />
          Asistente encendido en la tienda
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="asistente-whatsapp" error={errorDe('asistente-whatsapp')} etiqueta="WhatsApp al que se deriva" ayuda="Uno de los números de Sitio → Contacto, solo dígitos con 56. Vacío = el primero.">
            <Texto id="asistente-whatsapp" valor={sitio.whatsappDerivacion} onCambio={(v) => s('whatsappDerivacion', v.replace(/\D/g, ''))} max={15} />
          </Campo>
          <Campo id="asistente-horario" error={errorDe('asistente-horario')} etiqueta="Horario de atención humana" ayuda='Por ejemplo "de lunes a viernes desde las 09:30".'>
            <Texto id="asistente-horario" valor={sitio.horarioHumano} onCambio={(v) => s('horarioHumano', v)} max={120} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo id="asistente-feriados" error={errorDe('asistente-feriados')} etiqueta="Aviso para feriados y domingos (opcional)">
              <Texto id="asistente-feriados" valor={sitio.feriados} onCambio={(v) => s('feriados', v)} max={200} />
            </Campo>
          </div>
          <div className="sm:col-span-2">
            <Campo id="asistente-saludo" error={errorDe('asistente-saludo')} etiqueta="Saludo" ayuda={ayudaVariables}>
              <Texto id="asistente-saludo" multilinea filas={2} valor={sitio.saludo} onCambio={(v) => s('saludo', v)} max={300} />
            </Campo>
          </div>
        </div>
      </Bloque>

      <Bloque titulo="Privacidad (Ley 21.719)" descripcion="El aviso se muestra antes del primer mensaje. Nombre y teléfono se piden solo con la casilla de consentimiento marcada; se guarda la fecha y la versión del aviso.">
        <Campo id="asistente-aviso" error={errorDe('asistente-aviso')} etiqueta="Aviso de privacidad">
          <Texto id="asistente-aviso" multilinea filas={3} valor={sitio.avisoPrivacidad} onCambio={(v) => s('avisoPrivacidad', v)} max={600} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="asistente-version" error={errorDe('asistente-version')} etiqueta="Versión del aviso" ayuda="Cámbiala (por ejemplo, a la fecha de hoy) cada vez que cambies el aviso.">
            <Texto id="asistente-version" valor={sitio.versionAviso} onCambio={(v) => s('versionAviso', v)} max={20} />
          </Campo>
          <div />
          <Campo id="asistente-pedir-contacto" etiqueta="Texto al pedir nombre y teléfono">
            <Texto id="asistente-pedir-contacto" multilinea filas={2} valor={config.frases.pedirContacto} onCambio={(v) => frase('pedirContacto', v)} max={300} />
          </Campo>
          <Campo id="asistente-consentimiento" etiqueta="Texto de la casilla de consentimiento">
            <Texto id="asistente-consentimiento" multilinea filas={2} valor={config.frases.consentimiento} onCambio={(v) => frase('consentimiento', v)} max={300} />
          </Campo>
          <Campo id="asistente-dias-sin" etiqueta="Días que se guarda un chat sin nombre ni teléfono">
            <Numero id="asistente-dias-sin" valor={config.retencion.diasSinContacto} min={1} max={730} onCambio={(v) => c('retencion', { ...config.retencion, diasSinContacto: v ?? 1 })} />
          </Campo>
          <Campo id="asistente-dias-con" etiqueta="Días que se guarda un chat con nombre y teléfono">
            <Numero id="asistente-dias-con" valor={config.retencion.diasConContacto} min={1} max={730} onCambio={(v) => c('retencion', { ...config.retencion, diasConContacto: v ?? 1 })} />
          </Campo>
        </div>
      </Bloque>

      <Bloque titulo="Puntaje de intención de compra" descripcion="Cada acción del cliente suma puntos. Desde el umbral, la conversación queda como lista para comprar y se ofrece seguir por WhatsApp.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="asistente-umbral" error={errorDe('asistente-umbral')} etiqueta="Umbral (lista para comprar desde)">
            <Numero id="asistente-umbral" valor={config.umbral} min={1} max={200} onCambio={(v) => c('umbral', v ?? 1)} />
          </Campo>
          <Campo id="asistente-maximo" error={errorDe('asistente-maximo')} etiqueta="Puntaje máximo">
            <Numero id="asistente-maximo" valor={config.puntajeMaximo} min={1} max={200} onCambio={(v) => c('puntajeMaximo', v ?? 1)} />
          </Campo>
          {ACCIONES_INTENCION.map((a) => (
            <Campo key={a} id={`peso-${a}`} etiqueta={`${NOMBRE_ACCION[a]}: puntos`}>
              <Numero id={`peso-${a}`} valor={config.pesos[a]} max={100} onCambio={(v) => c('pesos', { ...config.pesos, [a]: v ?? 0 })} />
            </Campo>
          ))}
        </div>
      </Bloque>

      <Bloque titulo="Sinónimos" descripcion="Cómo escriben los clientes cada término del catálogo. Separa las variantes con coma.">
        <ListaEditable
          items={config.sinonimos}
          onCambio={(l) => c('sinonimos', l)}
          nuevo={() => ({ termino: '', variantes: [] })}
          etiquetaAgregar="Agregar sinónimo"
          max={300}
          nombreFila={(x) => x.termino}
          fila={(x, cambiar, i) => (
            <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
              <Campo id={`sin-termino-${i}`} etiqueta="Término" error={errorDe(`sin-termino-${i}`)}>
                <Texto id={`sin-termino-${i}`} valor={x.termino} onCambio={(v) => cambiar({ ...x, termino: v })} max={60} />
              </Campo>
              <Campo id={`sin-variantes-${i}`} etiqueta="Variantes" error={errorDe(`sin-variantes-${i}`)}>
                <ListaComas id={`sin-variantes-${i}`} valor={x.variantes} onCambio={(v) => cambiar({ ...x, variantes: v })} placeholder="llanta, goma, cubierta" />
              </Campo>
            </div>
          )}
        />
      </Bloque>

      <Bloque titulo="Preguntas frecuentes" descripcion={`Palabras clave separadas por coma (se toleran errores de tipeo). ${ayudaVariables}`}>
        <ListaEditable<PreguntaFrecuente>
          items={config.preguntas}
          onCambio={(l) => c('preguntas', l)}
          nuevo={() => ({ id: '', titulo: '', palabras: [], respuesta: '', derivar: false, enlaces: [], siguientes: [] })}
          etiquetaAgregar="Agregar pregunta frecuente"
          max={60}
          nombreFila={(q) => q.titulo}
          fila={(q, cambiar, i) => (
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo id={`faq-titulo-${i}`} error={errorDe(`faq-titulo-${i}`)} etiqueta="Texto del botón">
                <Texto id={`faq-titulo-${i}`} valor={q.titulo} onCambio={(v) => cambiar({ ...q, titulo: v })} max={60} />
              </Campo>
              <Campo id={`faq-id-${i}`} error={errorDe(`faq-id-${i}`)} etiqueta="Identificador">
                <Texto id={`faq-id-${i}`} valor={q.id} onCambio={(v) => cambiar({ ...q, id: v.toLowerCase() })} max={80} />
              </Campo>
              <div className="sm:col-span-2">
                <Campo id={`faq-palabras-${i}`} error={errorDe(`faq-palabras-${i}`)} etiqueta="Palabras clave">
                  <ListaComas id={`faq-palabras-${i}`} valor={q.palabras} onCambio={(v) => cambiar({ ...q, palabras: v })} />
                </Campo>
              </div>
              <div className="sm:col-span-2">
                <Campo id={`faq-respuesta-${i}`} error={errorDe(`faq-respuesta-${i}`)} etiqueta="Respuesta">
                  <Texto id={`faq-respuesta-${i}`} multilinea filas={3} valor={q.respuesta} onCambio={(v) => cambiar({ ...q, respuesta: v })} max={800} />
                </Campo>
              </div>
              <label className="flex items-center gap-2 text-sm text-texto sm:col-span-2">
                <input type="checkbox" checked={q.derivar} onChange={(e) => cambiar({ ...q, derivar: e.target.checked })} className="h-4 w-4 accent-marca" />
                Derivar al vendedor (el sitio no tiene el dato)
              </label>
            </div>
          )}
        />
      </Bloque>

      <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-linea bg-fondo/95 px-4 py-3 backdrop-blur">
        <Mensajes error={error} aviso={aviso} />
        <button type="submit" aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {guardando ? 'Guardando…' : 'Guardar configuración'}
        </button>
      </div>
    </form>
  );
}

/* ---------- Probar ---------- */

function Probar({ onError }: { onError: (e: unknown) => void }) {
  const [texto, setTexto] = useState('');
  const [r, setR] = useState<PruebaAsistente | null>(null);
  const [error, setError] = useState('');
  const [probando, setProbando] = useState(false);

  const probar = async (e: FormEvent) => {
    e.preventDefault();
    if (probando || !texto.trim()) return;
    setError('');
    setProbando(true);
    try {
      setR(await probarAsistente(texto));
    } catch (err) {
      onError(err);
      setError(mensajeDe(err, 'No se pudo probar.'));
    } finally {
      setProbando(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-suave">Escribe como un cliente para ver qué respondería el asistente con la configuración guardada. Funciona aunque esté apagado y no guarda la conversación. En modo con IA, cada prueba cuenta para el gasto.</p>
      <form onSubmit={probar} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Campo id="probar-texto" etiqueta="Pregunta de prueba">
            <Texto id="probar-texto" valor={texto} onCambio={setTexto} max={300} placeholder="tienen pastillas de freno para cb190?" />
          </Campo>
        </div>
        <button type="submit" aria-disabled={probando || !texto.trim()} className="rounded-xl bg-marca px-6 py-3 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {probando ? 'Probando…' : 'Probar'}
        </button>
      </form>
      <Mensajes error={error} />
      {r && (
        <section aria-live="polite" aria-label="Respuesta del asistente" className="space-y-2 rounded-2xl border border-linea bg-superficie p-4 text-sm">
          <p className="font-mono text-[11px] uppercase tracking-wider text-suave">
            {r.ia ? 'Respondió la IA' : 'Respondió el modo guiado'} · Entendió: {r.intencion}
            {r.sinRespuesta && ' · se guardaría en preguntas sin respuesta'}
          </p>
          {r.bloques.map((b, i) => (
            <div key={i}>
              {b.tipo === 'texto' && <p className="whitespace-pre-line text-texto">{b.texto}</p>}
              {b.tipo === 'productos' && (
                <ul className="list-disc pl-5 text-texto">
                  {b.productos.map((p) => <li key={p.id}>{p.nombre} · {p.precio === null ? 'precio a consultar' : `$${p.precio.toLocaleString('es-CL')}`} · stock {p.stock}</li>)}
                  {b.total > b.productos.length && <li className="text-suave">y {b.total - b.productos.length} más</li>}
                </ul>
              )}
              {b.tipo === 'motos' && <ul className="list-disc pl-5 text-texto">{b.motos.map((m) => <li key={m.id}>{m.nombre}</li>)}</ul>}
              {(b.tipo === 'enlace' || b.tipo === 'whatsapp') && <p className="text-marca-claro">[{b.texto}]</p>}
              {b.tipo === 'contacto' && <p className="text-suave">[Pide nombre y teléfono: {b.consentimiento}]</p>}
            </div>
          ))}
          {r.botones.length > 0 && <p className="text-suave">Botones: {r.botones.map((b) => b.texto).join(' · ')}</p>}
        </section>
      )}
    </div>
  );
}
