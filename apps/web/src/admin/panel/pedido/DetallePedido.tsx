/** Panel → Pedidos → un pedido: sus datos, sus avisos y el formulario para avanzarlo. */
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, MessageCircle, Phone } from 'lucide-react';
import { NOMBRE_ESTADO_PEDIDO, NOMBRE_TIPO_DOCUMENTO, siguientesEstados, pagoRevertido, type EstadoPedido, type PedidoAdmin } from '@motos360/shared';
import { formatCLP, whatsappLink } from '@/config/site';
import { cambiarPedido, obtenerPedido } from '../api';
import { Bloque, Campo, Entrada, Mensajes, Numero, Seleccion, Texto, claseInput } from '../campos';
import { usePuede } from '../permisos';
import { CotizarDespacho } from './CotizarDespacho';
import { DevolucionBloque } from './DevolucionBloque';
import { DocumentoTributarioBloque } from './DocumentoTributarioBloque';
import { MensajeCliente } from './MensajeCliente';
import { EtiquetaDevolucion, EtiquetaReversa, ReversaBloque, Estado } from './etiquetas';
import { fecha, numeroWhatsApp, textoDespacho, hoyISO, vigentes } from './formato';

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
