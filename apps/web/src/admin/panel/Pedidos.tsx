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
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Copy, FileText, Mail, MessageCircle, Phone, Search } from 'lucide-react';
import {
  NOMBRE_ESTADO_PEDIDO,
  NOMBRE_REVERSA,
  NOMBRE_TIPO_DOCUMENTO,
  REVERSAS_SIN_DINERO,
  siguientesEstados,
  cotizacionSchema,
  ESTADOS_PEDIDO,
  formatearRut,
  pagoRevertido,
  registroDevolucionSchema,
  registroDocumentoSchema,
  type DocumentoTributario,
  type EstadoPedido,
  type PedidoAdmin,
  type RegistroDocumento,
  type ReversaPago,
  type SituacionReversa,
  type TipoDocumentoTributario,
} from '@motos360/shared';
import { formatCLP, whatsappLink } from '@/config/site';
import { urlImagen } from '@/lib/api';
import { MAX_PDF_MB, cambiarPedido, cotizarPedido, listarPedidos, mensajePedido, obtenerPedido, registrarDevolucion, registrarDocumento, subirPdfDocumento, type FiltroPendiente, type MensajePedido, type PaginaPedidos } from './api';
import { Bloque, Campo, Entrada, Mensajes, Numero, PrecioInput, Seleccion, Texto, claseInput, enfocarPrimerError } from './campos';
import { usePuede } from './permisos';
import { useTurno } from './useTurno';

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

/** Etiqueta "Devolución pendiente" (pagado y anulado sin la devolución registrada). */
function EtiquetaDevolucion() {
  return <span className="inline-flex rounded-full border border-red-400/70 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-red-200">Devolución pendiente</span>;
}

/** Reembolso, reclamo o contracargo que informó Mercado Pago (3.1c). */
function EtiquetaReversa({ s }: { s: SituacionReversa }) {
  const grave = REVERSAS_SIN_DINERO.includes(s);
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${grave ? 'border-red-400/70 bg-red-500/10 text-red-200' : 'border-amber-500/60 text-amber-300'}`}>{NOMBRE_REVERSA[s]}</span>
  );
}

const TEXTO_REVERSA: Record<SituacionReversa, string> = {
  'reembolso-total': 'El dinero volvió al cliente. El pedido no puede avanzar: anúlalo para que el stock vuelva a la venta.',
  'reembolso-parcial': 'Se devolvió una parte al cliente. El pedido puede seguir.',
  mediacion: 'El comprador abrió un reclamo. Respóndelo en Mercado Pago antes de entregar.',
  contracargo: 'El comprador desconoció el pago con su banco. El pedido no puede avanzar. Presenta la documentación de la venta en Mercado Pago antes del plazo.',
  resuelta: 'El reclamo o contracargo se cerró. Confirma en Mercado Pago que el dinero está en la cuenta antes de seguir.',
};

function ReversaBloque({ r }: { r: ReversaPago }) {
  const grave = REVERSAS_SIN_DINERO.includes(r.situacion);
  return (
    <div className={`rounded-lg border p-3 text-sm ${grave ? 'border-red-400/70 bg-red-500/10 text-red-100' : 'border-amber-500/60 bg-amber-500/10 text-amber-100'}`}>
      <p><strong>{NOMBRE_REVERSA[r.situacion]}{r.monto ? `: ${formatCLP(r.monto)}` : ''}.</strong> {r.situacion === 'contracargo' && r.detalle === 'settled' ? 'El contracargo se cerró y el dinero quedó retenido. El pedido no puede avanzar. Confírmalo en Mercado Pago.' : TEXTO_REVERSA[r.situacion]}</p>
      <p className="mt-1 text-xs opacity-80">Informado por Mercado Pago: {fecha(r.en)}</p>
    </div>
  );
}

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

/** Despacho del pedido como se lee en el panel. */
const textoDespacho = (p: PedidoAdmin) =>
  p.despacho.tipo === 'retiro'
    ? 'Retiro en el local'
    : p.despachoPorPagar
      ? 'Por pagar al recibir'
      : p.cotizacion
        ? `${p.cotizacion.forma}: ${formatCLP(p.cotizacion.costo)}`
        : p.despacho.tipo === 'despacho'
          ? 'Por cotizar'
          : formatCLP(p.costoDespacho);

/** Copia un texto al portapapeles (con respaldo para navegadores sin permiso). */
async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = texto;
    t.setAttribute('readonly', '');
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

/** Cotizar el despacho (pedidos.cotizar): costo, forma de envío y nota para el cliente. */
function CotizarDespacho({ p, onListo, onError }: { p: PedidoAdmin; onListo: (x: PedidoAdmin) => void; onError: (e: unknown) => void }) {
  const [costo, setCosto] = useState('');
  const [forma, setForma] = useState('');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const total = p.subtotal + Number(costo || 0);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    const datos = { costo: costo === '' ? NaN : Number(costo), forma, ...(nota.trim() ? { nota } : {}) };
    const r = cotizacionSchema.safeParse(datos);
    if (!r.success) {
      const errores = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
      setCampos(errores);
      setError('Revisa los datos de la cotización.');
      enfocarPrimerError(errores, [['costo', 'cot-costo'], ['forma', 'cot-forma'], ['nota', 'cot-nota']]);
      return;
    }
    setCampos({});
    setError('');
    setGuardando(true);
    try {
      onListo(await cotizarPedido(p.numero, r.data));
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cotización.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate>
      <Bloque titulo="Cotizar el despacho" descripcion={`Al guardar, el pedido pasa a "Esperando el pago" y ${p.cliente.email} recibe el total con el enlace para pagar.`}>
        <p className="text-sm">Destino: {p.despacho.direccion}, {p.despacho.comuna}{p.despacho.region ? `, ${p.despacho.region}` : ''}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="cot-costo" etiqueta="Costo del envío (0 = gratis)" error={campos.costo}>
            <PrecioInput id="cot-costo" valor={costo} onCambio={setCosto} />
          </Campo>
          <Campo id="cot-forma" etiqueta="Forma de envío" error={campos.forma}>
            <Texto id="cot-forma" valor={forma} onCambio={setForma} max={80} placeholder="Starken a domicilio, Chilexpress sucursal…" />
          </Campo>
        </div>
        <Campo id="cot-nota" etiqueta="Nota para el cliente (opcional, sale en el correo)" error={campos.nota}>
          <Texto id="cot-nota" multilinea filas={2} valor={nota} onCambio={setNota} max={500} placeholder="Llega en 2 a 3 días hábiles." />
        </Campo>
        <p className="flex justify-between border-t border-linea pt-3 font-bold">Total para el cliente <span className="font-mono">{formatCLP(total)}</span></p>
        <Mensajes error={error} />
        <button type="submit" aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {guardando ? 'Guardando…' : 'Guardar cotización y avisar al cliente'}
        </button>
      </Bloque>
    </form>
  );
}

/** Enlace privado y texto del correo vigente, para copiarlos o mandarlos por WhatsApp. */
function MensajeCliente({ p }: { p: PedidoAdmin }) {
  const [m, setM] = useState<MensajePedido | null>(null);
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    let vivo = true;
    mensajePedido(p.numero).then((x) => vivo && setM(x)).catch(() => vivo && setM(null));
    return () => {
      vivo = false;
    };
  }, [p.numero, p.estado]);
  if (!m) return null;
  const tel = numeroWhatsApp(p.cliente.telefono);
  const textoWhatsApp = m.texto ?? `Hola ${p.cliente.nombre.split(' ')[0]}, este es el enlace de tu pedido ${p.numero}: ${m.enlace}`;
  const copiarYAvisar = async (texto: string, que: string) => setAviso((await copiar(texto)) ? `${que} copiado.` : 'No se pudo copiar: selecciónalo y cópialo a mano.');
  return (
    <Bloque titulo={p.estado === 'pendiente-pago' ? 'Enlace de pago para el cliente' : 'Enlace y mensaje para el cliente'} descripcion="El mismo enlace privado y el mismo texto del correo, para mandarlos por WhatsApp.">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input readOnly value={m.enlace} aria-label="Enlace privado del pedido" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border borde-campo bg-fondo p-3 font-mono text-xs text-texto" />
        <button type="button" onClick={() => copiarYAvisar(m.enlace, 'Enlace')} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Copy className="h-4 w-4" aria-hidden /> Copiar enlace</button>
      </div>
      {m.texto && (
        <>
          <label htmlFor="texto-correo" className="block text-sm text-suave">Texto del correo{m.asunto ? `: ${m.asunto}` : ''}</label>
          <textarea id="texto-correo" readOnly value={m.texto} rows={8} className="w-full rounded-xl border borde-campo bg-fondo p-3 font-mono text-xs leading-relaxed text-texto" />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {m.texto && <button type="button" onClick={() => copiarYAvisar(m.texto!, 'Texto')} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Copy className="h-4 w-4" aria-hidden /> Copiar texto</button>}
        <a href={whatsappLink(textoWhatsApp, tel)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><MessageCircle className="h-4 w-4" aria-hidden /> Mandar por WhatsApp<span className="sr-only"> (abre en otra pestaña)</span></a>
      </div>
      <p className="text-xs text-suave" role="status">{aviso}</p>
    </Bloque>
  );
}

/* ---------- Documento tributario (3.5A) ---------- */

const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });

/** Boletas y facturas que ninguna nota de crédito anula. */
const vigentes = (docs: DocumentoTributario[]) => {
  const anulados = new Set(docs.filter((d) => d.tipo === 'nota-credito' && d.referencia).map((d) => `${d.referencia!.tipo}:${d.referencia!.folio}`));
  return docs.filter((d) => d.tipo !== 'nota-credito' && !anulados.has(`${d.tipo}:${d.folio}`)) as (DocumentoTributario & { tipo: 'boleta' | 'factura' })[];
};

/** Errores de zod por campo ("referencia.folio" → mensaje). */
const erroresDe = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[i.path.map(String).join('.')] ??= i.message;
  return e;
};

function DocumentoTributarioBloque({ p, puedeRegistrar, onListo, onError }: { p: PedidoAdmin; puedeRegistrar: boolean; onListo: (x: PedidoAdmin) => void; onError: (e: unknown) => void }) {
  const docs = p.documentos ?? [];
  const activos = vigentes(docs);
  const pagado = p.pago.estado === 'approved';
  const tipos: TipoDocumentoTributario[] = [...(pagado && !activos.length ? (['boleta', 'factura'] as const) : []), ...(activos.length ? (['nota-credito'] as const) : [])];
  const [tipo, setTipo] = useState<TipoDocumentoTributario>(p.documentoPendiente ?? tipos[0] ?? 'boleta');
  const [folio, setFolio] = useState<number | undefined>();
  const [fecha, setFecha] = useState(hoyISO());
  const [ref, setRef] = useState(activos[0] ? `${activos[0].tipo}:${activos[0].folio}` : '');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const tipoActual = tipos.includes(tipo) ? tipo : tipos[0];

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando || !tipoActual) return;
    const [rt, rf] = ref.split(':');
    const datos = { tipo: tipoActual, folio: folio ?? NaN, fecha, ...(tipoActual === 'nota-credito' && rt ? { referencia: { tipo: rt, folio: Number(rf) } } : {}) };
    const r = registroDocumentoSchema.safeParse(datos);
    if (!r.success) {
      const errores = erroresDe(r.error.issues);
      setCampos(errores);
      setError('Revisa los datos del documento.');
      enfocarPrimerError(errores, [['tipo', 'doc-tipo'], ['folio', 'doc-folio'], ['fecha', 'doc-fecha'], ['referencia', 'doc-ref']]);
      return;
    }
    if (archivo && (archivo.type !== 'application/pdf' || archivo.size > MAX_PDF_MB * 1024 * 1024)) {
      setCampos({ pdf: `Sube un PDF de hasta ${MAX_PDF_MB} MB` });
      setError('Revisa el archivo.');
      document.getElementById('doc-pdf')?.focus();
      return;
    }
    setCampos({});
    setError('');
    setGuardando(true);
    try {
      const pdf = archivo ? (await subirPdfDocumento(p.numero, archivo)).pdf : undefined;
      onListo(await registrarDocumento(p.numero, { ...r.data, ...(pdf ? { pdf } : {}) } as RegistroDocumento));
      setFolio(undefined);
      setArchivo(null);
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo registrar el documento.');
    } finally {
      setGuardando(false);
    }
  };

  if (!pagado && !docs.length && !p.factura) return null;
  return (
    <Bloque titulo="Documento tributario" descripcion="Se emite en el sistema del local y aquí se registra el tipo, el folio y, si quieres, el PDF.">
      {p.documentoPendiente && (
        <p className="rounded-lg border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-amber-200">
          <strong>Documento pendiente: {NOMBRE_TIPO_DOCUMENTO[p.documentoPendiente].toLowerCase()}.</strong> Sin ella el pedido no se puede despachar ni entregar.
        </p>
      )}
      {p.factura && (
        <div className="text-sm">
          <p className="font-bold">El cliente pidió factura</p>
          <p className="text-suave">{p.factura.razonSocial} · RUT {formatearRut(p.factura.rut) ?? p.factura.rut}</p>
          <p className="text-suave">Giro: {p.factura.giro}</p>
          <p className="text-suave">{p.factura.direccion}, {p.factura.comuna}, {p.factura.region}</p>
        </div>
      )}
      {docs.length > 0 && (
        <ul className="space-y-1 text-sm">
          {docs.map((x) => (
            <li key={`${x.tipo}-${x.folio}`} className="flex flex-wrap items-center gap-x-2">
              <span className="font-bold">{NOMBRE_TIPO_DOCUMENTO[x.tipo]} {x.folio}</span>
              <span className="text-suave">· {x.fecha}{x.referencia ? ` · anula ${NOMBRE_TIPO_DOCUMENTO[x.referencia.tipo].toLowerCase()} ${x.referencia.folio}` : ''} · {x.registradoPor}</span>
              {x.pdf && <a href={urlImagen(x.pdf)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline"><FileText className="h-4 w-4" aria-hidden /> PDF<span className="sr-only"> (abre en otra pestaña)</span></a>}
            </li>
          ))}
        </ul>
      )}
      {puedeRegistrar && tipoActual && (
        <form onSubmit={enviar} noValidate className="space-y-4 border-t border-linea pt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo id="doc-tipo" etiqueta="Tipo" error={campos.tipo}>
              <Seleccion id="doc-tipo" valor={tipoActual} onCambio={(v) => setTipo(v as TipoDocumentoTributario)} opciones={tipos.map((t) => ({ valor: t, etiqueta: NOMBRE_TIPO_DOCUMENTO[t] }))} />
            </Campo>
            <Campo id="doc-folio" etiqueta="Folio" error={campos.folio}>
              <Numero id="doc-folio" valor={folio} onCambio={setFolio} min={0} />
            </Campo>
            <Campo id="doc-fecha" etiqueta="Fecha de emisión" error={campos.fecha}>
              <Entrada id="doc-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={`${claseInput} font-mono`} />
            </Campo>
          </div>
          {tipoActual === 'nota-credito' && (
            <Campo id="doc-ref" etiqueta="Documento que anula" error={campos.referencia ?? campos['referencia.folio']}>
              <Seleccion id="doc-ref" valor={ref} onCambio={setRef} opciones={activos.map((x) => ({ valor: `${x.tipo}:${x.folio}`, etiqueta: `${NOMBRE_TIPO_DOCUMENTO[x.tipo]} ${x.folio}` }))} />
            </Campo>
          )}
          <Campo id="doc-pdf" etiqueta={`PDF (opcional, hasta ${MAX_PDF_MB} MB)`} error={campos.pdf}>
            <Entrada id="doc-pdf" type="file" accept="application/pdf" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="block w-full rounded-lg text-sm text-suave file:mr-3 file:rounded-lg file:border file:border-linea file:bg-fondo file:px-3 file:py-2 file:text-texto" />
          </Campo>
          <Mensajes error={error} />
          <button type="submit" aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
            {guardando ? 'Guardando…' : `Registrar ${NOMBRE_TIPO_DOCUMENTO[tipoActual].toLowerCase()}`}
          </button>
        </form>
      )}
    </Bloque>
  );
}

/* ---------- Devolución del dinero (pedido pagado y anulado) ---------- */

/**
 * "Devolución pendiente": el dinero se devuelve en Mercado Pago y aquí se registra el monto (por defecto
 * el total) y la fecha (por defecto hoy). Solo quien tiene pedidos.anular ve el formulario.
 */
function DevolucionBloque({ p, puedeRegistrar, onListo, onError }: { p: PedidoAdmin; puedeRegistrar: boolean; onListo: (x: PedidoAdmin) => void; onError: (e: unknown) => void }) {
  const [monto, setMonto] = useState(String(p.total));
  const [fechaDev, setFechaDev] = useState(hoyISO());
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    const r = registroDevolucionSchema.safeParse({ monto: monto === '' ? NaN : Number(monto), fecha: fechaDev, ...(nota.trim() ? { nota } : {}) });
    const errores = r.success ? {} : erroresDe(r.error.issues);
    if (r.success && r.data.monto > p.total) errores.monto = `No puede pasar del total pagado (${formatCLP(p.total)})`;
    if (!r.success || Object.keys(errores).length) {
      setCampos(errores);
      setError('Revisa los datos de la devolución.');
      enfocarPrimerError(errores, [['monto', 'dev-monto'], ['fecha', 'dev-fecha'], ['nota', 'dev-nota']]);
      return;
    }
    if (!window.confirm(`¿Registrar que devolviste ${formatCLP(r.data.monto)} del pedido ${p.numero} en Mercado Pago el ${r.data.fecha}? No se puede cambiar después.`)) return;
    setCampos({});
    setError('');
    setGuardando(true);
    try {
      onListo(await registrarDevolucion(p.numero, r.data));
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo registrar la devolución.');
    } finally {
      setGuardando(false);
    }
  };

  if (p.devolucion) {
    const d = p.devolucion;
    return (
      <Bloque titulo="Devolución del dinero">
        <p className="text-sm">
          <strong>Devolución registrada:</strong> {formatCLP(d.monto)} el {d.fecha}
          {d.monto < p.total ? ` (parcial, el total pagado fue ${formatCLP(p.total)})` : ''}.
        </p>
        {d.nota && <p className="text-sm text-suave">Nota: {d.nota}</p>}
        <p className="text-xs text-suave">Registrada por {d.registradoPor} el {fecha(d.registradoEn)}.</p>
      </Bloque>
    );
  }
  return (
    <Bloque titulo="Devolución del dinero" descripcion="El pedido se pagó y se anuló. Devuelve el dinero en Mercado Pago y registra aquí el monto y la fecha.">
      <p className="rounded-lg border border-red-400/70 bg-red-500/10 p-3 text-sm text-red-100">
        <strong>Devolución pendiente.</strong> El pedido sigue con esta marca hasta que se registre la devolución.
      </p>
      {puedeRegistrar ? (
        <form onSubmit={enviar} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="dev-monto" etiqueta={`Monto devuelto (total pagado: ${formatCLP(p.total)})`} error={campos.monto}>
              <PrecioInput id="dev-monto" valor={monto} onCambio={setMonto} />
            </Campo>
            <Campo id="dev-fecha" etiqueta="Fecha de la devolución" error={campos.fecha}>
              <Entrada id="dev-fecha" type="date" value={fechaDev} onChange={(e) => setFechaDev(e.target.value)} className={`${claseInput} font-mono`} />
            </Campo>
          </div>
          <Campo id="dev-nota" etiqueta="Nota (opcional), por ejemplo el número de la operación" error={campos.nota}>
            <Texto id="dev-nota" valor={nota} onCambio={setNota} max={500} />
          </Campo>
          <Mensajes error={error} />
          <button type="submit" aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
            {guardando ? 'Guardando…' : 'Registrar devolución'}
          </button>
        </form>
      ) : (
        <p className="text-sm text-suave">La registra un usuario con permiso para anular pedidos.</p>
      )}
    </Bloque>
  );
}

const unidades = (p: PedidoAdmin) => {
  const n = p.lineas.reduce((s, l) => s + l.cantidad, 0);
  return `${n} ${n === 1 ? 'unidad' : 'unidades'}`;
};

function Estado({ e }: { e: EstadoPedido }) {
  return <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${TONO[e]}`}>{NOMBRE_ESTADO_PEDIDO[e]}</span>;
}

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

export function DetallePedido({ onError }: { onError: (e: unknown) => void }) {
  const { numero = '' } = useParams();
  const puede = usePuede();
  const puedeAnular = puede('pedidos.anular');
  const [p, setP] = useState<PedidoAdmin | null>(null);
  const [estado, setEstado] = useState<EstadoPedido | ''>('');
  const [empresa, setEmpresa] = useState('');
  const [codigo, setCodigo] = useState('');
  const [url, setUrl] = useState('');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [avisoCotizacion, setAvisoCotizacion] = useState('');
  // Nota de crédito al anular un pedido pagado (3.5A)
  const [ncFolio, setNcFolio] = useState<number | undefined>();
  const [ncFecha, setNcFecha] = useState(hoyISO());
  const [ncRef, setNcRef] = useState('');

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

  const siguientes = siguientesEstados(p).filter((s) => s !== 'cancelado' || puedeAnular);
  const activos = vigentes(p.documentos ?? []);
  const pideNotaCredito = estado === 'cancelado' && p.pago.estado === 'approved' && activos.length > 0;
  const refNc = ncRef || (activos[0] ? `${activos[0].tipo}:${activos[0].folio}` : '');
  const pideSeguimiento = (estado === 'despachado' || p.estado === 'despachado') && p.despacho.tipo !== 'retiro';
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    // El botón no se deshabilita mientras guarda (el foco no se pierde): se ignora un segundo envío
    if (guardando) return;
    if (estado === 'cancelado' && !window.confirm(`¿Anular el pedido ${p.numero}? El stock vuelve a la venta y se avisa al cliente.${p.pago.estado === 'approved' && !pagoRevertido(p) ? ' La devolución del pago se hace en Mercado Pago.' : ''}`)) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      const r = await cambiarPedido(p.numero, {
        ...(estado ? { estado } : {}),
        ...(pideSeguimiento && empresa && codigo ? { seguimiento: { empresa, codigo, ...(url ? { url } : {}) } } : {}),
        ...(pideNotaCredito ? { notaCredito: { tipo: 'nota-credito' as const, folio: ncFolio ?? 0, fecha: ncFecha, referencia: { tipo: refNc.split(':')[0] as 'boleta' | 'factura', folio: Number(refNc.split(':')[1]) } } } : {}),
        nota,
      });
      setNcFolio(undefined);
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
    <div className="space-y-5">
      <Link to="/admin/pedidos" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto"><ArrowLeft className="h-4 w-4" aria-hidden /> Pedidos</Link>
      <div>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">{p.numero}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-suave"><Estado e={p.estado} />{p.pago.reversa && <EtiquetaReversa s={p.pago.reversa.situacion} />}{p.devolucionPendiente && <EtiquetaDevolucion />} {fecha(p.creadoEn)} · {formatCLP(p.total)}</p>
      </div>
      {p.pago.reversa && <ReversaBloque r={p.pago.reversa} />}
      {p.nota && /revisar/i.test(p.nota) && <Mensajes error={p.nota} />}

      <Bloque titulo="Productos">
        <ul className="space-y-2 text-sm">
          {p.lineas.map((l) => (
            <li key={l.productoId} className="flex justify-between gap-3"><span>{l.cantidad} × {l.nombre}{l.sku ? <span className="font-mono text-suave"> · SKU {l.sku}</span> : ''}</span><span className="shrink-0 font-mono">{formatCLP(l.subtotal)}</span></li>
          ))}
        </ul>
        <p className="flex justify-between gap-3 border-t border-linea pt-3 text-sm text-suave">Despacho <span className="text-right font-mono text-texto">{textoDespacho(p)}</span></p>
        {p.cotizacion?.nota && <p className="text-xs text-suave">Nota de la cotización: {p.cotizacion.nota}</p>}
        <p className="flex justify-between font-bold">Total <span className="font-mono">{formatCLP(p.total)}</span></p>
        {p.venceEn && <p className="text-xs text-suave">{p.estado === 'por-cotizar' ? 'Cotizar antes del' : 'Pagar antes del'} {fecha(p.venceEn)}: si no, se anula solo y el stock vuelve.</p>}
        <p className="text-xs text-suave">Pago Mercado Pago: {p.pago.estado === 'approved' ? `aprobado${p.pago.pagadoEn ? ` el ${fecha(p.pago.pagadoEn)}` : ''}` : p.pago.estado}{p.pago.idPago ? ` · n° ${p.pago.idPago}` : ''}</p>
      </Bloque>

      <Bloque titulo="Cliente y entrega">
        <p className="text-sm">{p.cliente.nombre}{p.cliente.rut ? ` · RUT ${p.cliente.rut}` : ''}</p>
        {/* Sin correo: la persona pidió borrar sus datos y ya no hay a quién escribirle */}
        {p.cliente.email && <div className="flex flex-wrap gap-2">
          <a href={`mailto:${p.cliente.email}?subject=${encodeURIComponent(`Tu pedido ${p.numero}`)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Mail className="h-4 w-4" aria-hidden /> {p.cliente.email}</a>
          <a href={`tel:${p.cliente.telefono.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Phone className="h-4 w-4" aria-hidden /> {p.cliente.telefono}</a>
          <a href={whatsappLink(`Hola ${p.cliente.nombre.split(' ')[0]}, te escribimos por tu pedido ${p.numero}`, numeroWhatsApp(p.cliente.telefono))} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp<span className="sr-only"> (abre en otra pestaña)</span></a>
        </div>}
        <p className="text-sm">{d.tipo === 'retiro' ? 'Retira en el local' : [d.direccion, d.comuna, d.region].filter(Boolean).join(', ')}</p>
        {d.notas && <p className="text-sm text-suave">Notas: {d.notas}</p>}
      </Bloque>

      {p.estado === 'por-cotizar' && puede('pedidos.cotizar') && (
        <CotizarDespacho
          p={p}
          onError={onError}
          onListo={(x) => {
            mostrar(x);
            setAvisoCotizacion(`Cotización guardada. Le avisamos a ${x.cliente.email} con el total (${formatCLP(x.total)}) y el enlace para pagar.`);
          }}
        />
      )}
      {p.estado === 'por-cotizar' && !puede('pedidos.cotizar') && <Mensajes aviso="Este pedido espera la cotización del despacho. Pídesela a quien tenga permiso para cotizar." />}
      {avisoCotizacion && <Mensajes aviso={avisoCotizacion} />}
      {(p.devolucionPendiente || p.devolucion) && <DevolucionBloque key={`${p.numero}-dev-${p.devolucion ? 1 : 0}`} p={p} puedeRegistrar={puedeAnular} onError={onError} onListo={(x) => mostrar(x)} />}
      <DocumentoTributarioBloque key={`${p.numero}-${(p.documentos ?? []).length}`} p={p} puedeRegistrar={puede('pedidos.gestionar')} onError={onError} onListo={(x) => mostrar(x)} />
      {p.estado !== 'cancelado' && <MensajeCliente p={p} />}

      <form onSubmit={guardar} className="space-y-5">
        <Bloque titulo="Avanzar el pedido" descripcion="Al cambiar el estado se le avisa al cliente por correo.">
          {siguientes.length > 0 ? (
            <Campo id="estado" etiqueta="Nuevo estado">
              <Seleccion id="estado" valor={estado} onCambio={(v) => setEstado(v as EstadoPedido | '')} opciones={[{ valor: '', etiqueta: `Sin cambio (${NOMBRE_ESTADO_PEDIDO[p.estado]})` }, ...siguientes.map((s) => ({ valor: s, etiqueta: s === 'despachado' && d.tipo === 'retiro' ? 'Listo para retirar' : NOMBRE_ESTADO_PEDIDO[s] }))]} />
            </Campo>
          ) : (
            <p className="text-sm text-suave">
              {siguientesEstados(p).length ? 'Solo un usuario con permiso para anular puede cambiar este pedido.' : `Este pedido ya está ${NOMBRE_ESTADO_PEDIDO[p.estado].toLowerCase()}.`}
            </p>
          )}
          {p.documentoPendiente && siguientes.some((x) => x === 'despachado' || x === 'entregado') && (
            <p className="text-sm text-amber-200">Para despacharlo o entregarlo, registra primero la {NOMBRE_TIPO_DOCUMENTO[p.documentoPendiente].toLowerCase()} en "Documento tributario".</p>
          )}
          {pideNotaCredito && (
            <div className="grid gap-4 rounded-xl border border-marca/40 p-3 sm:grid-cols-3">
              <p className="text-sm sm:col-span-3">El pedido está pagado: registra la nota de crédito emitida en el sistema del local.</p>
              <Campo id="nc-folio" etiqueta="Folio de la nota de crédito"><Numero id="nc-folio" valor={ncFolio} onCambio={setNcFolio} min={0} /></Campo>
              <Campo id="nc-fecha" etiqueta="Fecha de emisión"><Entrada id="nc-fecha" type="date" value={ncFecha} onChange={(e) => setNcFecha(e.target.value)} className={`${claseInput} font-mono`} /></Campo>
              <Campo id="nc-ref" etiqueta="Documento que anula">
                <Seleccion id="nc-ref" valor={refNc} onCambio={setNcRef} opciones={activos.map((x) => ({ valor: `${x.tipo}:${x.folio}`, etiqueta: `${NOMBRE_TIPO_DOCUMENTO[x.tipo]} ${x.folio}` }))} />
              </Campo>
            </div>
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
          <button type="submit" aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar'}</button>
        </Bloque>

        <Bloque titulo="Historial">
          <ul className="space-y-1 text-sm text-suave">
            {p.historial.map((h, i) => <li key={i}>{fecha(h.en)} · {NOMBRE_ESTADO_PEDIDO[h.estado]} · {h.por}{h.nota ? ` · ${h.nota}` : ''}</li>)}
          </ul>
        </Bloque>
      </form>
    </div>
  );
}
