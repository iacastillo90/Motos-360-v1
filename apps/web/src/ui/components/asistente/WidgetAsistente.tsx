/**
 * Widget del asistente de la tienda (tarea 5.4, docs/CHATBOT.md 2, 7.2 y 7.5). Se descarga recién al
 * tocar el botón flotante (BurbujaAsistente): no suma al JS inicial de ninguna página.
 *
 * - Diálogo accesible: foco adentro y atrapado, Escape cierra, devuelve el foco al botón (useDialogo);
 *   las respuestas nuevas se anuncian (role="log", aria-live="polite").
 * - Todo el contenido llega de la API (POST /v1/asistente/mensajes): textos, tarjetas con precio y stock
 *   reales, enlaces y la oferta de seguir por WhatsApp. Se muestra como texto plano, nunca como HTML,
 *   y los enlaces solo van a la tienda, a WhatsApp o al mapa del local.
 * - La conversación (id + token) y el historial viven en sessionStorage: se pierden al cerrar la pestaña.
 *   Nada se manda a la API hasta que el cliente elige un botón o escribe.
 */
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { BloqueAsistente, BotonAsistente, RespuestaAsistente, TarjetaMotoAsistente, TarjetaProductoAsistente } from '@motos360/shared';
import { ErrorApi } from '../../../lib/api';
import { EVENTO_OFERTA_ASISTENTE, guardarAsistente, leerAsistente, postAsistente, type EntradaAsistente, type GuardadoAsistente } from '../../../lib/asistente';
import { contenido, txt } from '../../../data/sitio';
import { formatPrice } from '../../../data/formatPrice';
import { SITE, whatsappLink } from '../../../config/site';
import { useDialogo } from '../../hooks/useDialogo';
import { NuevaPestana } from '../atoms/NuevaPestana';

const MAX_TEXTO = 300;

/** Menú de inicio (los mismos botones con que responde la API a "menú", con sus textos por defecto). */
const INICIO: BotonAsistente[] = [
  { id: 'repuesto_moto', texto: 'Buscar repuesto por moto' },
  { id: 'motos', texto: 'Ver motos' },
  { id: 'despacho', texto: 'Despacho y retiro' },
  { id: 'horarios', texto: 'Horarios y ubicación' },
  { id: 'vendedor', texto: 'Hablar con un vendedor' },
];

const hostDe = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return '';
  }
};

/**
 * A dónde lleva un enlace que mandó la API: una ruta de la tienda (se abre con el router), WhatsApp o el
 * mapa del local (pestaña nueva). Cualquier otro destino no se enlaza.
 */
function destino(url: string): { ruta: string } | { externo: string } | null {
  let u: URL;
  try {
    u = new URL(url, window.location.origin);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const propios = [window.location.host, hostDe(SITE.url)].filter(Boolean);
  if (propios.includes(u.host)) return { ruta: `${u.pathname}${u.search}${u.hash}` };
  if (u.protocol !== 'https:') return null;
  if (['wa.me', 'api.whatsapp.com'].includes(u.host) || url === SITE.mapsLink || /(^|\.)google\.(com|cl)$|^maps\.app\.goo\.gl$/.test(u.host)) return { externo: u.href };
  return null;
}

/** Foto de una tarjeta: solo http(s) (la API ya manda la dirección completa). */
const foto = (src: string) => (/^https?:\/\//.test(src) ? src : '');

const claseBoton =
  'min-h-11 rounded-full border border-white/20 bg-hundido/30 px-3 py-2 text-left text-sm text-texto hover:border-marca focus-visible:outline focus-visible:outline-2 focus-visible:outline-marca';
const claseEnlace = 'text-sm font-semibold text-marca-claro underline underline-offset-2 hover:text-texto';

function Enlace({ url, children, cerrar, className = claseEnlace }: { url: string; children: ReactNode; cerrar: () => void; className?: string }) {
  const d = destino(url);
  if (!d) return <span className={className}>{children}</span>;
  if ('ruta' in d)
    return (
      <Link to={d.ruta} onClick={cerrar} className={className}>
        {children}
      </Link>
    );
  return (
    <a href={d.externo} target="_blank" rel="noopener noreferrer" data-wa-directo="" className={className}>
      {children}
      <NuevaPestana />
    </a>
  );
}

function Whatsapp({ url, texto }: { url: string; texto: string }) {
  const d = destino(url);
  if (!d || !('externo' in d)) return null;
  // data-wa-directo: el número lo eligió el dueño para el asistente; no pasa por el selector de WhatsApp
  return (
    <a
      href={d.externo}
      target="_blank"
      rel="noopener noreferrer"
      data-wa-directo=""
      className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#25D366] px-4 py-2 text-sm font-bold text-black hover:brightness-110"
    >
      {texto}
      <NuevaPestana />
    </a>
  );
}

function Precio({ precio, normal }: { precio: number | null; normal?: number | null }) {
  if (precio === null || precio <= 0) return <p className="text-sm text-suave">Precio a consultar</p>;
  return (
    <p className="text-sm">
      <span className="font-bold text-texto">{formatPrice(precio)}</span>
      {normal ? (
        <>
          {' '}
          <span className="sr-only">antes</span>
          <s className="text-xs text-suave">{formatPrice(normal)}</s>
        </>
      ) : null}
    </p>
  );
}

const textoStock = (p: TarjetaProductoAsistente) =>
  p.estadoStock === 'consultar' ? 'Consultar disponibilidad' : p.estadoStock === 'agotado' ? 'Agotado' : p.estadoStock === 'ultimas' ? `Últimas ${p.stock} unidades` : `Stock: ${p.stock} ${p.stock === 1 ? 'unidad' : 'unidades'}`;

function Tarjeta({ titulo, subtitulo, imagen, url, cerrar, children }: { titulo: string; subtitulo: string; imagen: string; url: string; cerrar: () => void; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-lg border border-white/10 bg-hundido/30 p-2">
      {foto(imagen) ? (
        <img src={foto(imagen)} alt="" width={64} height={64} loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded object-cover bg-white/5" />
      ) : (
        <span className="h-16 w-16 shrink-0 rounded bg-white/5" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight text-texto">
          <Enlace url={url} cerrar={cerrar} className="hover:underline">
            {titulo}
          </Enlace>
        </p>
        {subtitulo && <p className="text-xs text-suave">{subtitulo}</p>}
        {children}
      </div>
    </li>
  );
}

function TarjetasProductos({ b, cerrar }: { b: Extract<BloqueAsistente, { tipo: 'productos' }>; cerrar: () => void }) {
  return (
    <div>
      <ul className="space-y-2" aria-label={`${b.total} ${b.total === 1 ? 'producto' : 'productos'}`}>
        {b.productos.map((p) => (
          <Tarjeta key={p.id} titulo={p.nombre} subtitulo={p.marca} imagen={p.imagen} url={p.url} cerrar={cerrar}>
            <Precio precio={p.precio} normal={p.precioNormal} />
            <p className={`text-xs ${p.estadoStock === 'agotado' || p.estadoStock === 'consultar' ? 'text-suave' : 'text-green-400'}`}>{textoStock(p)}</p>
            {p.compatible && <p className="text-xs text-suave">Compatible con tu moto</p>}
            {p.accion === 'cotizar' && p.cotizarUrl && <Enlace url={p.cotizarUrl} cerrar={cerrar}>Cotizar por WhatsApp</Enlace>}
          </Tarjeta>
        ))}
      </ul>
      {b.verTodos && (
        <p className="mt-2">
          <Enlace url={b.verTodos.url} cerrar={cerrar}>{b.verTodos.texto}</Enlace>
        </p>
      )}
    </div>
  );
}

function TarjetasMotos({ b, cerrar }: { b: Extract<BloqueAsistente, { tipo: 'motos' }>; cerrar: () => void }) {
  const sub = (m: TarjetaMotoAsistente) => [m.anio, m.cilindrada ? `${m.cilindrada} cc` : ''].filter(Boolean).join(' · ');
  return (
    <div>
      <ul className="space-y-2" aria-label={`${b.total} ${b.total === 1 ? 'moto' : 'motos'}`}>
        {b.motos.map((m) => (
          <Tarjeta key={m.id} titulo={m.nombre} subtitulo={sub(m)} imagen={m.imagen} url={m.url} cerrar={cerrar}>
            <Precio precio={m.precio} />
          </Tarjeta>
        ))}
      </ul>
      {b.verTodos && (
        <p className="mt-2">
          <Enlace url={b.verTodos.url} cerrar={cerrar}>{b.verTodos.texto}</Enlace>
        </p>
      )}
    </div>
  );
}

type ResultadoContacto = { enlaceWhatsapp: string; texto: string };

/** Nombre y teléfono, solo con la casilla de consentimiento marcada (Ley 21.719). */
function FormContacto({ b, enviar }: { b: Extract<BloqueAsistente, { tipo: 'contacto' }>; enviar: (d: { nombre: string; telefono: string; sitioWeb: string }) => Promise<void> }) {
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const alEnviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;
    const f = new FormData(e.currentTarget);
    const nombre = String(f.get('nombre') ?? '').trim();
    const telefono = String(f.get('telefono') ?? '').trim();
    const err: Record<string, string> = {};
    if (nombre.length < 2) err.nombre = 'Escribe tu nombre';
    if (!/^[+0-9 ()-]{8,20}$/.test(telefono)) err.telefono = 'Escribe un teléfono válido';
    if (!f.get('consentimiento')) err.consentimiento = 'Para guardar tu nombre y teléfono tienes que aceptar el aviso de privacidad';
    setErrores(err);
    if (Object.keys(err).length) {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setEnviando(true);
    try {
      await enviar({ nombre, telefono, sitioWeb: String(f.get('sitioWeb') ?? '') });
    } catch (x) {
      const campos = x instanceof ErrorApi ? x.campos : {};
      setErrores(Object.keys(campos).length ? campos : { general: x instanceof Error ? x.message : 'Algo falló. Intenta de nuevo.' });
    } finally {
      setEnviando(false);
    }
  };
  useLayoutEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errores]);

  const campo = (n: string) => ({ 'aria-invalid': errores[n] ? (true as const) : undefined, 'aria-describedby': errores[n] ? `asistente-err-${n}` : undefined });
  const msg = (n: string) => errores[n] && <p id={`asistente-err-${n}`} className="mt-1 text-xs text-red-300">{errores[n]}</p>;
  const claseInput = 'mt-1 block w-full min-h-11 rounded-md border border-white/20 bg-hundido/40 px-3 text-sm text-texto focus:border-marca';

  return (
    <form ref={form} onSubmit={alEnviar} noValidate className="space-y-2 rounded-lg border border-white/10 bg-hundido/30 p-3">
      <p className="text-sm text-texto">{b.texto}</p>
      <div>
        <label htmlFor="asistente-nombre" className="text-xs text-suave">Nombre</label>
        <input id="asistente-nombre" name="nombre" autoComplete="given-name" maxLength={60} className={claseInput} {...campo('nombre')} />
        {msg('nombre')}
      </div>
      <div>
        <label htmlFor="asistente-telefono" className="text-xs text-suave">Teléfono</label>
        <input id="asistente-telefono" name="telefono" type="tel" autoComplete="tel" maxLength={20} placeholder="+56 9 1234 5678" className={claseInput} {...campo('telefono')} />
        {msg('telefono')}
      </div>
      {/* Campo trampa para bots: oculto para personas y lectores de pantalla */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="asistente-sitio">No llenar</label>
        <input id="asistente-sitio" name="sitioWeb" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label className="flex items-start gap-2 text-xs text-neutral-300">
          <input type="checkbox" name="consentimiento" className="mt-0.5 h-5 w-5 shrink-0 accent-marca" {...campo('consentimiento')} />
          <span>{b.consentimiento}</span>
        </label>
        {msg('consentimiento')}
      </div>
      <p className="text-xs text-suave">
        Es opcional. Detalle en la{' '}
        <Link to="/privacidad" className="underline">política de privacidad</Link>.
      </p>
      {errores.general && <p role="alert" className="text-xs text-red-300">{errores.general}</p>}
      <button type="submit" aria-disabled={enviando} className="min-h-11 w-full rounded-md bg-marca px-4 py-2 text-sm font-bold text-white hover:bg-marca-oscuro">
        {enviando ? 'Enviando…' : 'Enviar y seguir por WhatsApp'}
      </button>
    </form>
  );
}

function Bloque({ b, actual, cerrar, enviarContacto }: { b: BloqueAsistente; actual: boolean; cerrar: () => void; enviarContacto: (d: { nombre: string; telefono: string; sitioWeb: string }) => Promise<void> }) {
  switch (b.tipo) {
    case 'texto':
      return <p className="whitespace-pre-line text-sm text-texto">{b.texto}</p>;
    case 'productos':
      return <TarjetasProductos b={b} cerrar={cerrar} />;
    case 'motos':
      return <TarjetasMotos b={b} cerrar={cerrar} />;
    case 'enlace':
      return (
        <p>
          <Enlace url={b.url} cerrar={cerrar}>{b.texto}</Enlace>
        </p>
      );
    case 'whatsapp':
      return <Whatsapp url={b.url} texto={b.texto} />;
    case 'contacto':
      return actual ? <FormContacto b={b} enviar={enviarContacto} /> : null;
  }
}

function Botones({ botones, elegir, deshabilitado }: { botones: BotonAsistente[]; elegir: (b: BotonAsistente) => void; deshabilitado: boolean }) {
  if (!botones.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {botones.map((b) => (
        <button key={b.id} type="button" aria-disabled={deshabilitado} onClick={() => !deshabilitado && elegir(b)} className={claseBoton}>
          {b.texto}
        </button>
      ))}
    </div>
  );
}

export default function WidgetAsistente({ cerrar }: { cerrar: () => void }) {
  const [g, setG] = useState<GuardadoAsistente>(leerAsistente);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const caja = useDialogo<HTMLDivElement>(true, cerrar, '#asistente-texto');
  const lista = useRef<HTMLDivElement>(null);
  const ultima = useRef<HTMLDivElement>(null);
  // Tras elegir un botón, el foco pasa a la respuesta nueva (el botón elegido deja de existir)
  const enfocarRespuesta = useRef(false);

  const asistente = contenido().asistente;
  const nombre = SITE.nombre || 'Motos 360';

  const actualizar = (n: GuardadoAsistente) => {
    guardarAsistente(n);
    setG(n);
  };

  // Una oferta que llegó por un evento de la tienda (ver ficha, agregar al carro) ya quedó en sessionStorage
  useEffect(() => {
    const recargar = () => setG(leerAsistente());
    window.addEventListener(EVENTO_OFERTA_ASISTENTE, recargar);
    return () => window.removeEventListener(EVENTO_OFERTA_ASISTENTE, recargar);
  }, []);

  useEffect(() => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
    if (enfocarRespuesta.current && !enviando) {
      enfocarRespuesta.current = false;
      const destinoFoco = ultima.current?.querySelector<HTMLElement>('button,a[href],input') ?? document.getElementById('asistente-texto');
      destinoFoco?.focus();
    }
  }, [g.historial.length, enviando]);

  async function mandar(accion: { tipo: 'boton'; id: string } | { tipo: 'texto'; texto: string }, visible: string) {
    if (enviando) return;
    const base = leerAsistente();
    const conCliente: GuardadoAsistente = { ...base, historial: [...base.historial, { de: 'cliente', texto: visible }] };
    actualizar(conCliente);
    setEnviando(true);
    const pagina = window.location.pathname.slice(0, 199);
    const pedirRespuesta = (conversacion = conCliente.conversacion) =>
      postAsistente<RespuestaAsistente>('mensajes', { ...(conversacion ? { conversacion } : {}), accion, pagina });
    let entrada: EntradaAsistente;
    let conversacion = conCliente.conversacion;
    try {
      let r: RespuestaAsistente;
      try {
        r = await pedirRespuesta();
      } catch (e) {
        // La conversación venció o se borró: se empieza una nueva con el mismo mensaje
        if (!(e instanceof ErrorApi && e.status === 404 && conversacion)) throw e;
        conversacion = undefined;
        r = await pedirRespuesta(undefined);
      }
      if (r.conversacion.token) conversacion = { id: r.conversacion.id, token: r.conversacion.token };
      entrada = { de: 'asistente', bloques: r.bloques, botones: r.botones, ...(r.ia ? { ia: true } : {}), ...(r.oferta ? { oferta: r.oferta } : {}) };
    } catch (e) {
      entrada = {
        de: 'asistente',
        bloques: [
          { tipo: 'texto', texto: e instanceof Error ? e.message : 'Algo falló. Intenta de nuevo.' },
          { tipo: 'whatsapp', texto: 'Escribir por WhatsApp', url: whatsappLink() },
        ],
        botones: [],
      };
    }
    actualizar({ conversacion, historial: [...conCliente.historial, entrada] });
    setEnviando(false);
  }

  const elegir = (b: BotonAsistente) => {
    enfocarRespuesta.current = true;
    void mandar({ tipo: 'boton', id: b.id }, b.texto);
  };

  const alEnviarTexto = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim().slice(0, MAX_TEXTO);
    if (!t || enviando) return;
    setTexto('');
    void mandar({ tipo: 'texto', texto: t }, t);
  };

  const enviarContacto = async (d: { nombre: string; telefono: string; sitioWeb: string }) => {
    const base = leerAsistente();
    if (!base.conversacion) throw new Error('Escribe primero tu consulta.');
    const r = await postAsistente<ResultadoContacto>('contacto', { conversacion: base.conversacion, ...d, consentimiento: true });
    enfocarRespuesta.current = true;
    actualizar({
      ...base,
      historial: [
        ...base.historial,
        { de: 'cliente', texto: `Dejé mis datos: ${d.nombre}` },
        {
          de: 'asistente',
          bloques: [...(r.texto ? [{ tipo: 'texto' as const, texto: r.texto }] : []), ...(r.enlaceWhatsapp ? [{ tipo: 'whatsapp' as const, texto: 'Abrir WhatsApp', url: r.enlaceWhatsapp }] : [])],
          botones: [],
        },
      ],
    });
  };

  const ultimoAsistente = g.historial.map((e) => e.de).lastIndexOf('asistente');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:p-6" onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <div
        ref={caja}
        data-zona="asistente"
        role="dialog"
        aria-modal="true"
        aria-labelledby="asistente-titulo"
        aria-describedby="asistente-aviso"
        tabIndex={-1}
        className="flex max-h-[85vh] w-full flex-col rounded-t-2xl border border-white/15 bg-superficie text-texto shadow-[0_8px_40px_rgb(0_0_0/calc(0.6*var(--sombra)))] sm:max-h-[min(640px,85vh)] sm:w-[380px] sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div>
            <h2 id="asistente-titulo" className="font-titulo text-lg font-bold uppercase leading-tight">Asistente de {nombre}</h2>
            <p className="text-xs text-suave">Respuestas automáticas</p>
          </div>
          <button type="button" onClick={cerrar} aria-label="Cerrar asistente" className="flex h-11 w-11 items-center justify-center rounded-full text-neutral-300 hover:bg-white/10 hover:text-texto">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div ref={lista} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div className="space-y-2">
            <p id="asistente-aviso" className="rounded-md bg-hundido/30 p-2 text-xs text-neutral-300">
              {txt(asistente?.avisoPrivacidad ?? 'Soy un asistente automático, no una persona.')}{' '}
              {asistente?.conIa && 'Las respuestas las redacta una inteligencia artificial de un proveedor externo, que recibe lo que escribes. No incluyas datos personales. '}
              <Link to="/privacidad" onClick={cerrar} className="underline">Política de privacidad</Link>
            </p>
            <p className="text-sm">{txt(asistente?.saludo ?? `Hola, soy el asistente automático de ${nombre}.`)}</p>
            {g.historial.length === 0 && <Botones botones={INICIO} elegir={elegir} deshabilitado={enviando} />}
          </div>

          {/* Historial: role="log" anuncia cada respuesta nueva sin mover el foco */}
          <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversación" className="space-y-3">
            {g.historial.map((e, i) =>
              e.de === 'cliente' ? (
                <p key={i} className="ml-8 rounded-lg bg-marca/20 px-3 py-2 text-right text-sm">
                  <span className="sr-only">Tú: </span>
                  {e.texto}
                </p>
              ) : (
                <div key={i} ref={i === ultimoAsistente ? ultima : undefined} className="mr-4 space-y-2">
                  <span className="sr-only">Asistente: </span>
                  {e.bloques.map((b, j) => (
                    <Bloque key={j} b={b} actual={i === ultimoAsistente} cerrar={cerrar} enviarContacto={enviarContacto} />
                  ))}
                  {e.ia && <p className="text-[11px] text-suave">Respuesta redactada con IA</p>}
                  {i === ultimoAsistente && <Botones botones={e.botones} elegir={elegir} deshabilitado={enviando} />}
                  {e.oferta && (
                    <div className="space-y-2 rounded-lg border border-[#25D366]/40 bg-[#25D366]/10 p-3">
                      <p className="text-sm">{e.oferta.texto}</p>
                      {i === ultimoAsistente && <Botones botones={e.oferta.botones} elegir={elegir} deshabilitado={enviando} />}
                    </div>
                  )}
                </div>
              ),
            )}
            {enviando && <p className="text-xs text-suave">Escribiendo…</p>}
          </div>
        </div>

        <form onSubmit={alEnviarTexto} className="flex gap-2 border-t border-white/10 p-3">
          <label htmlFor="asistente-texto" className="sr-only">Escribe tu consulta</label>
          <input
            id="asistente-texto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MAX_TEXTO}
            autoComplete="off"
            placeholder="Ej.: pastillas de freno CB 190R"
            className="min-h-11 min-w-0 flex-1 rounded-md border border-white/20 bg-hundido/40 px-3 text-sm text-texto placeholder:text-suave focus:border-marca"
          />
          <button type="submit" aria-disabled={enviando || !texto.trim()} className="min-h-11 rounded-md bg-marca px-4 text-sm font-bold text-white hover:bg-marca-oscuro">
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}
