/** Documento tributario (3.5A): registrar la boleta, la factura o la nota de crédito del pedido. */
import { useState, type FormEvent } from 'react';
import { FileText } from 'lucide-react';
import { NOMBRE_TIPO_DOCUMENTO, formatearRut, registroDocumentoSchema, type PedidoAdmin, type RegistroDocumento, type TipoDocumentoTributario } from '@motos360/shared';
import { urlImagen } from '@/lib/api';
import { MAX_PDF_MB, registrarDocumento, subirPdfDocumento } from '../api';
import { Bloque, Campo, Entrada, Mensajes, Numero, Seleccion, claseInput, enfocarPrimerError } from '../campos';
import { hoyISO, vigentes, erroresDe } from './formato';

export function DocumentoTributarioBloque({ p, puedeRegistrar, onListo, onError }: { p: PedidoAdmin; puedeRegistrar: boolean; onListo: (x: PedidoAdmin) => void; onError: (e: unknown) => void }) {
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
