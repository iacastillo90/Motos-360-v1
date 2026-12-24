/**
 * Panel → Productos → Fotos sin uso (tarea 4.7, solo dueño): muestra las fotos subidas que nada usa y borra
 * las que la persona deja marcadas y confirma. La API vuelve a revisar cada una antes de borrarla.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Trash2 } from 'lucide-react';
import { DIAS_GRACIA_FOTOS, type FotosSinUso } from '@motos360/shared';
import { urlImagen } from '@/lib/api';
import { borrarFotosSinUso, listarFotosSinUso } from './api';
import { Mensajes, primerError } from './campos';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
const peso = (bytes: number) => {
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`;
};
const cuantas = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`);

export function Fotos({ onError }: { onError: (e: unknown) => void }) {
  const [datos, setDatos] = useState<FotosSinUso | null>(null);
  const [elegidas, setElegidas] = useState<ReadonlySet<string>>(new Set());
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    try {
      const d = await listarFotosSinUso();
      setDatos(d);
      setElegidas(new Set(d.fotos.map((f) => f.id)));
    } catch (e) {
      onError(e);
      // Sin una lista al día no se ofrece borrar nada
      setDatos(null);
      setError(primerError(e, 'No se pudieron revisar las fotos.'));
    }
  }, [onError]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const fotos = datos?.fotos ?? [];
  const bytesElegidos = fotos.reduce((n, f) => n + (elegidas.has(f.id) ? f.bytes : 0), 0);
  const todas = elegidas.size === fotos.length;

  const alternar = (id: string) =>
    setElegidas((prev) => {
      const s = new Set(prev);
      if (!s.delete(id)) s.add(id);
      return s;
    });

  const borrar = async () => {
    if (borrando || !elegidas.size) return;
    if (!window.confirm(`¿Borrar definitivamente ${cuantas(elegidas.size)}? No se puede deshacer.`)) return;
    setBorrando(true);
    setError('');
    setAviso('');
    try {
      const r = await borrarFotosSinUso([...elegidas]);
      const hecho = r.borradas ? `Se ${r.borradas === 1 ? 'borró' : 'borraron'} ${cuantas(r.borradas)} (${peso(r.bytes)}).` : 'No se borró ninguna foto.';
      setAviso(r.conservadas ? `${hecho} Sin borrar: ${cuantas(r.conservadas)}, porque se empezaron a usar o no se pudieron borrar. Revisa la lista.` : hecho);
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudieron borrar las fotos.'));
    }
    await cargar();
    setBorrando(false);
  };

  return (
    <>
      <Link to="/admin/productos" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
      </Link>
      <h1 className="mt-4 font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        Fotos <span className="text-marca-claro">sin uso</span>
      </h1>
      <p className="mt-2 max-w-3xl text-sm text-suave">
        Fotos que se subieron al panel y hoy no aparecen en ningún producto, moto, pedido ni en el contenido del sitio. Desmarca las que quieras conservar.
        Las de los últimos {DIAS_GRACIA_FOTOS} días no se muestran, por si todavía las estás usando.
      </p>

      <div className="mt-4"><Mensajes error={error} aviso={aviso} /></div>
      {!datos && !error && <p className="mt-4 text-sm text-suave" role="status">Revisando dónde se usa cada foto…</p>}
      {!datos && error && (
        <button type="button" onClick={() => { setError(''); cargar(); }} className="mt-4 rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca">
          Revisar de nuevo
        </button>
      )}

      {datos && (
        <>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-widest text-suave" role="status">
            {datos.total} sin uso ({peso(datos.bytes)}) · {datos.enUso} en uso{datos.recientes > 0 && ` · ${datos.recientes} ${datos.recientes === 1 ? 'reciente' : 'recientes'}`}
          </p>
          {datos.total > fotos.length && <p className="mt-2 text-sm text-suave">Se muestran las {fotos.length} más antiguas. Al borrarlas aparecen las siguientes.</p>}

          {!fotos.length && <p className="mt-4 rounded-2xl border border-linea bg-superficie p-6 text-center text-sm text-suave">No hay fotos por limpiar.</p>}

          {fotos.length > 0 && (
            <>
              <div className="sticky top-16 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-linea bg-superficie p-3">
                <button
                  type="button"
                  onClick={borrar}
                  aria-disabled={borrando || !elegidas.size}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-marca px-3 py-2.5 text-sm font-semibold text-white hover:bg-marca-claro aria-disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden /> {borrando ? 'Borrando…' : <span>Borrar {cuantas(elegidas.size)}<span className="hidden sm:inline"> ({peso(bytesElegidos)})</span></span>}
                </button>
                <button
                  type="button"
                  onClick={() => setElegidas(todas ? new Set() : new Set(fotos.map((f) => f.id)))}
                  className="rounded-xl border border-linea px-3 py-2.5 text-sm hover:border-marca"
                >
                  {todas ? 'Desmarcar todas' : 'Marcar todas'}
                </button>
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {fotos.map((f, i) => (
                  <li key={f.id} className={`overflow-hidden rounded-2xl border bg-superficie ${elegidas.has(f.id) ? 'border-marca' : 'border-linea'}`}>
                    <label className="block cursor-pointer">
                      <img src={urlImagen(f.chica)} alt="" loading="lazy" className={`aspect-square w-full bg-white object-contain ${elegidas.has(f.id) ? '' : 'opacity-50'}`} />
                      <span className="flex items-center gap-2 px-3 pt-3 text-sm">
                        <input type="checkbox" checked={elegidas.has(f.id)} disabled={borrando} onChange={() => alternar(f.id)} className="h-4 w-4 shrink-0 accent-[var(--color-marca)]" />
                        Borrar<span className="sr-only"> la foto {i + 1}, subida el {fecha(f.subidaEn)}</span>
                      </span>
                    </label>
                    <div className="px-3 pb-3 pt-1 text-xs text-suave">
                      <p>{fecha(f.subidaEn)} · {peso(f.bytes)}</p>
                      {f.subidaPor && <p className="truncate" title={f.subidaPor}>{f.subidaPor}</p>}
                      <a href={urlImagen(f.grande)} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-marca-claro hover:underline">
                        Ver grande <ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only"> la foto {i + 1} (abre en otra pestaña)</span>
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </>
  );
}
