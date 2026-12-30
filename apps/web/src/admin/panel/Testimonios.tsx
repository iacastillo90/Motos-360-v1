/**
 * Panel → Testimonios (tarea 4.10, solo dueño): lo que dejan los clientes en motos360.cl/testimonio.
 * Nada se publica solo: el dueño aprueba los buenos y rechaza o borra el resto. El filtro automático
 * marca groserías, gestos, enlaces y datos de contacto; aprobar uno marcado pide confirmarlo.
 * Mientras no haya ninguno aprobado, la portada muestra los de ejemplo de Sitio → Testimonios.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, RotateCcw, Trash2, X } from 'lucide-react';
import { ESTADOS_TESTIMONIO, NOMBRE_ALERTA_TESTIMONIO, NOMBRE_ESTADO_TESTIMONIO, type EstadoTestimonio, type TestimonioPanel } from '@motos360/shared';
import { borrarTestimonio, cambiarEstadoTestimonio, listarTestimonios, type ListaTestimonios } from './api';
import { Mensajes, primerError } from './campos';
import { useTurno } from './useTurno';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
const claseBoton = 'inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca disabled:opacity-50';

export function Testimonios({ onError }: { onError: (e: unknown) => void }) {
  const [estado, setEstado] = useState<EstadoTestimonio>('pendiente');
  const [datos, setDatos] = useState<ListaTestimonios | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const tomarTurno = useTurno();
  const cargar = useCallback(async () => {
    const vigente = tomarTurno();
    setError('');
    try {
      const r = await listarTestimonios(estado);
      if (vigente()) setDatos(r);
    } catch (e) {
      if (!vigente()) return;
      onError(e);
      setError(primerError(e, 'No se pudieron cargar los testimonios.'));
    }
  }, [estado, tomarTurno, onError]);
  // Tras guardar se recarga la pestaña que esté abierta en ese momento, no la de cuando se apretó el botón
  const recargar = useRef(cargar);
  recargar.current = cargar;
  useEffect(() => {
    cargar();
  }, [cargar]);

  const cambiar = async (t: TestimonioPanel, nuevo: EstadoTestimonio) => {
    if (ocupado) return;
    const conAlertas = nuevo === 'aprobado' && t.alertas.length > 0;
    if (conAlertas && !window.confirm(`El filtro marcó este testimonio (${t.alertas.map((a) => NOMBRE_ALERTA_TESTIMONIO[a].toLowerCase()).join(', ')}). ¿Publicarlo igual en la portada?`)) return;
    setOcupado(t.id);
    setError('');
    setAviso('');
    try {
      await cambiarEstadoTestimonio(t.id, nuevo, conAlertas);
      setAviso(
        nuevo === 'aprobado'
          ? `Testimonio de ${t.nombre} publicado en la portada.`
          : nuevo === 'rechazado'
            ? `Testimonio de ${t.nombre} rechazado. No se muestra en el sitio.`
            : `Testimonio de ${t.nombre} vuelve a "Por revisar".`,
      );
      await recargar.current();
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo guardar el cambio.'));
    } finally {
      setOcupado(null);
    }
  };

  const borrar = async (t: TestimonioPanel) => {
    if (ocupado || !window.confirm(`¿Borrar definitivamente el testimonio de ${t.nombre}? No se puede deshacer.`)) return;
    setOcupado(t.id);
    setError('');
    setAviso('');
    try {
      await borrarTestimonio(t.id);
      setAviso(`Testimonio de ${t.nombre} borrado.`);
      await recargar.current();
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo borrar el testimonio.'));
    } finally {
      setOcupado(null);
    }
  };

  const aprobados = datos?.porEstado.aprobado ?? 0;

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Lo que dicen los clientes</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Testimonios</h1>
      <p className="mt-2 text-sm text-suave">
        Los clientes los dejan en <a href="/testimonio" target="_blank" rel="noopener" className="text-texto underline">motos360.cl/testimonio<span className="sr-only"> (abre en otra pestaña)</span></a>. Ninguno se publica sin tu aprobación.{' '}
        {datos && (aprobados > 0
          ? `La portada muestra los ${aprobados === 1 ? 'aprobado' : `${aprobados} aprobados`} más nuevos (hasta 12).`
          : <>Mientras no apruebes ninguno, la portada muestra los de ejemplo de <Link to="/admin/sitio" className="text-texto underline">Sitio → Testimonios</Link>.</>)}
      </p>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        {ESTADOS_TESTIMONIO.map((e) => (
          <button
            key={e}
            type="button"
            aria-pressed={estado === e}
            onClick={() => setEstado(e)}
            className={`rounded-lg border px-3 py-2 font-mono text-[11px] uppercase tracking-wider ${estado === e ? 'border-marca bg-tarjeta text-texto' : 'border-linea text-suave hover:text-texto'}`}
          >
            {NOMBRE_ESTADO_TESTIMONIO[e]}
            {datos && <span className="ml-1.5">({datos.porEstado[e]})</span>}
          </button>
        ))}
      </div>

      <div className="mt-4"><Mensajes error={error} aviso={aviso} /></div>

      <ul className="mt-4 space-y-3" aria-busy={!datos && !error}>
        {datos?.testimonios.map((t) => (
          <li key={t.id} className="rounded-2xl border border-linea bg-superficie p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold text-texto">
                {t.nombre}
                {t.detalle && <span className="font-normal text-suave"> · {t.detalle}</span>}
              </p>
              <p className="text-xs text-suave">
                <span aria-label={`${t.estrellas} de 5 estrellas`} className="text-marca">{'★'.repeat(t.estrellas)}<span className="text-suave">{'☆'.repeat(5 - t.estrellas)}</span></span>
                {' · '}{fecha(t.creadoEn)}{t.producto && ` · Compró: ${t.producto}`}
              </p>
            </div>
            <p className="mt-2 whitespace-pre-line break-words text-sm text-texto">«{t.texto}»</p>
            {t.alertas.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-marca-claro">
                <AlertTriangle className="h-4 w-4" aria-hidden />
                <span className="sr-only">Alertas del filtro:</span>
                {t.alertas.map((a) => (
                  <span key={a} className="rounded-full border border-marca/60 bg-marca/10 px-2 py-0.5">{NOMBRE_ALERTA_TESTIMONIO[a]}</span>
                ))}
              </p>
            )}
            {t.revisadoPor && t.revisadoEn && <p className="mt-2 text-xs text-suave">{NOMBRE_ESTADO_TESTIMONIO[t.estado]} por {t.revisadoPor} el {fecha(t.revisadoEn)}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {t.estado !== 'aprobado' && (
                <button type="button" disabled={ocupado === t.id} onClick={() => cambiar(t, 'aprobado')} className={claseBoton}>
                  <Check className="h-4 w-4" aria-hidden /> Aprobar<span className="sr-only"> el testimonio de {t.nombre}</span>
                </button>
              )}
              {t.estado !== 'rechazado' && (
                <button type="button" disabled={ocupado === t.id} onClick={() => cambiar(t, 'rechazado')} className={claseBoton}>
                  <X className="h-4 w-4" aria-hidden /> {t.estado === 'aprobado' ? 'Sacar de la portada' : 'Rechazar'}<span className="sr-only"> el testimonio de {t.nombre}</span>
                </button>
              )}
              {t.estado !== 'pendiente' && (
                <button type="button" disabled={ocupado === t.id} onClick={() => cambiar(t, 'pendiente')} className={claseBoton}>
                  <RotateCcw className="h-4 w-4" aria-hidden /> Volver a revisar<span className="sr-only"> el testimonio de {t.nombre}</span>
                </button>
              )}
              <button type="button" disabled={ocupado === t.id} onClick={() => borrar(t)} className={`${claseBoton} sm:ml-auto`}>
                <Trash2 className="h-4 w-4" aria-hidden /> Borrar<span className="sr-only"> el testimonio de {t.nombre}</span>
              </button>
            </div>
          </li>
        ))}
        {datos && !datos.testimonios.length && (
          <li className="rounded-2xl border border-linea bg-superficie p-6 text-center text-sm text-suave">
            {estado === 'pendiente' ? 'No hay testimonios por revisar.' : `No hay testimonios ${estado === 'aprobado' ? 'aprobados' : 'rechazados'}.`}
          </li>
        )}
      </ul>
    </>
  );
}
