/**
 * Panel → Clientes → "Sus datos" (solo dueño): lo que la tienda guarda de una persona, para entregárselo o
 * borrarlo cuando lo pide (Ley 19.628 y Ley 21.719). Quien atiende marca qué registros son de ella.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import type { AlBorrar, DatosPersona as Datos, RegistroPersona, ResultadoBorradoDatos } from '@motos360/shared';
import { borrarDatosPersona, buscarDatosPersona, descargarDatosPersona } from './api';
import { Mensajes, primerError } from './campos';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
const DESTINO: Record<AlBorrar, string> = {
  borra: 'Al borrar: se elimina.',
  anonimiza: 'Al borrar: el pedido queda sin sus datos.',
  conserva: 'Se conserva.',
};
const DUDA: Record<RegistroPersona['coincide'], string> = {
  correo: '',
  telefono: 'Coincide solo el teléfono: márcalo únicamente si es de la misma persona.',
  nombre: 'Coincide solo el nombre: márcalo únicamente si es de la misma persona.',
};
const claseBoton = 'inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca aria-disabled:opacity-50';

function textoResultado(r: ResultadoBorradoDatos) {
  const partes = [
    r.borrados && `${r.borrados} ${r.borrados === 1 ? 'registro borrado' : 'registros borrados'}`,
    r.anonimizados && `${r.anonimizados} ${r.anonimizados === 1 ? 'pedido quedó' : 'pedidos quedaron'} sin sus datos`,
    r.conservados && `${r.conservados} ${r.conservados === 1 ? 'pedido se conserva' : 'pedidos se conservan'}`,
  ].filter(Boolean);
  return `Listo: ${partes.join(', ')}. Borra también los correos y WhatsApp de esta persona, que el panel no alcanza.`;
}

export function DatosPersona({ id, onError, onBorrado }: { id: string; onError: (e: unknown) => void; onBorrado: (aviso: string) => void }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const titulo = useRef<HTMLHeadingElement>(null);

  const cargar = useCallback(
    async (vigente: () => boolean = () => true) => {
      try {
        const r = await buscarDatosPersona(id);
        if (!vigente()) return;
        setDatos(r);
        setMarcados(new Set(r.registros.filter((x) => x.seguro).map((x) => x.clave)));
      } catch (e) {
        if (!vigente()) return;
        onError(e);
        setError(primerError(e, 'No se pudieron buscar los datos.'));
      }
    },
    [id, onError],
  );
  useEffect(() => {
    let vigente = true;
    titulo.current?.focus();
    void cargar(() => vigente);
    return () => {
      vigente = false;
    };
  }, [cargar]);

  const marcar = (clave: string) =>
    setMarcados((prev) => {
      const n = new Set(prev);
      if (!n.delete(clave)) n.add(clave);
      return n;
    });

  const elegidos = datos?.registros.filter((r) => marcados.has(r.clave)) ?? [];
  const porBorrar = elegidos.filter((r) => r.alBorrar !== 'conserva');

  const hacer = async (accion: () => Promise<void>, falla: string) => {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await accion();
    } catch (e) {
      onError(e);
      setError(primerError(e, falla));
    } finally {
      setOcupado(false);
    }
  };

  const descargar = () => {
    if (ocupado || !elegidos.length) return;
    void hacer(async () => {
      await descargarDatosPersona({ id, claves: elegidos.map((r) => r.clave) });
      setAviso('Excel descargado. Revísalo antes de enviarlo (trae también las notas de la tienda) y mándalo solo al correo o teléfono de la misma persona.');
    }, 'No se pudo descargar el Excel.');
  };

  const borrar = () => {
    if (ocupado || !porBorrar.length) return;
    const conserva = elegidos.length - porBorrar.length;
    if (!window.confirm(`¿Borrar los datos de esta persona en ${porBorrar.length} ${porBorrar.length === 1 ? 'registro' : 'registros'}? No se puede deshacer.${conserva ? ` ${conserva === 1 ? 'Un pedido se conserva' : `${conserva} pedidos se conservan`} por lo que dice la lista.` : ''}`)) return;
    void hacer(async () => {
      onBorrado(textoResultado(await borrarDatosPersona({ id, claves: elegidos.map((r) => r.clave) })));
    }, 'No se pudieron borrar los datos.');
  };

  return (
    <section aria-label={`Datos guardados de ${id}`} className="rounded-xl border border-linea bg-fondo/60 p-4">
      <h2 ref={titulo} tabIndex={-1} className="break-words font-semibold text-texto">Datos guardados de {id}</h2>
      <p className="mt-1 text-sm text-suave">Antes de entregar o borrar, confirma que quien lo pide es la misma persona: por ejemplo, que escriba desde ese correo o teléfono.</p>
      <div className="mt-3"><Mensajes error={error} aviso={aviso} /></div>
      {!datos && !error && <p role="status" className="mt-3 text-sm text-suave">Buscando…</p>}
      {datos && !datos.registros.length && <p role="status" className="mt-3 text-sm text-suave">La tienda no guarda datos con ese correo o teléfono.</p>}
      {datos && datos.registros.length > 0 && (
        <>
          <ul className="mt-3 divide-y divide-linea">
            {datos.registros.map((r) => (
              <li key={r.clave}>
                <label className="flex cursor-pointer items-start gap-3 py-3">
                  <input type="checkbox" checked={marcados.has(r.clave)} onChange={() => marcar(r.clave)} className="mt-1 h-5 w-5 shrink-0 accent-marca" />
                  <span className="min-w-0 text-sm">
                    <span className="block break-words font-semibold text-texto">{r.titulo}</span>
                    <span className="block break-words text-suave">{[fecha(r.en), r.resumen].filter(Boolean).join(' · ')}</span>
                    {!r.seguro && <span className="mt-1 block text-texto">{DUDA[r.coincide] || DUDA.telefono}</span>}
                    <span className="mt-1 block text-xs text-suave">{DESTINO[r.alBorrar]} {r.motivo}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={descargar} aria-disabled={ocupado || !elegidos.length} className={claseBoton}>
              <Download className="h-4 w-4" aria-hidden /> Descargar sus datos
            </button>
            <button type="button" onClick={borrar} aria-disabled={ocupado || !porBorrar.length} className={`${claseBoton} hover:text-marca-claro`}>
              <Trash2 className="h-4 w-4" aria-hidden /> Borrar sus datos
            </button>
          </div>
        </>
      )}
    </section>
  );
}
