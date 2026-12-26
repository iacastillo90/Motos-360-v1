/**
 * Panel → Configuración: los servicios externos que el dueño conecta sin volver a publicar la tienda.
 * Hoy, Google Analytics (7.3): basta con pegar el ID de medición. Se guarda con el contenido del sitio.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { FORMATO_GA4, type Sitio } from '@motos360/shared';
import { guardarSitio, leerSitio } from './api';
import { Bloque, Campo, Mensajes, Texto, primerError, useErrorCampo } from './campos';

export function Configuracion({ onError }: { onError: (e: unknown) => void }) {
  const [guardado, setGuardado] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const { fallar, limpiar, errorDe } = useErrorCampo();

  useEffect(() => {
    leerSitio()
      .then(({ contenido }) => {
        setGuardado(contenido.analitica?.ga4Id ?? '');
        setId(contenido.analitica?.ga4Id ?? '');
      })
      .catch((e) => {
        onError(e);
        setError(primerError(e, 'No se pudo cargar la configuración.'));
      });
  }, [onError]);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setError('');
    setAviso('');
    limpiar();
    const ga4Id = id.trim().toUpperCase();
    if (ga4Id && !FORMATO_GA4.test(ga4Id)) return fallar('ga4-id', 'El ID empieza con G- y sigue con letras y números, por ejemplo G-AB12CD34EF.');
    setGuardando(true);
    try {
      // Se lee de nuevo: así no se pisa lo que otra persona haya editado en Sitio mientras esta página estaba abierta
      const { contenido } = await leerSitio();
      const nuevo: Sitio = { ...contenido, analitica: { ga4Id } };
      const r = (await guardarSitio(nuevo)).contenido.analitica.ga4Id;
      setGuardado(r);
      setId(r);
      setAviso(r ? 'Guardado. Google Analytics queda encendido para quienes entren desde ahora y acepten las cookies.' : 'Guardado. Google Analytics queda apagado.');
    } catch (err) {
      onError(err);
      setError(primerError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Administración</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Configuración</h1>
      </div>
      {guardado === null ? (
        <Mensajes error={error} aviso={error ? undefined : 'Cargando…'} />
      ) : (
        <form onSubmit={guardar} noValidate>
          <Bloque titulo="Google Analytics" descripcion="Muestra de dónde llega la gente y qué compra. Mide solo a quienes aceptan el aviso de cookies, y nunca al equipo.">
            <p className="text-sm">
              Estado: <strong>{guardado ? `encendido con ${guardado}` : 'apagado'}</strong>
            </p>
            <Campo id="ga4-id" etiqueta="ID de medición" ayuda="Empieza con G-. Déjalo vacío para apagar Google Analytics." error={errorDe('ga4-id')}>
              <Texto id="ga4-id" valor={id} onCambio={setId} max={30} placeholder="G-AB12CD34EF" />
            </Campo>
            <details className="text-sm text-suave">
              <summary className="cursor-pointer hover:text-texto">Cómo obtener el ID</summary>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>
                  Entra a{' '}
                  <a href="https://analytics.google.com" target="_blank" rel="noreferrer" className="text-texto underline underline-offset-2">
                    analytics.google.com<span className="sr-only"> (abre en otra pestaña)</span>
                  </a>{' '}
                  con la cuenta de Google de la tienda.
                </li>
                <li>Crea una propiedad con la zona horaria de Chile y la moneda peso chileno.</li>
                <li>Agrega un flujo de datos web con la dirección de la tienda.</li>
                <li>En ese flujo, apaga la “Medición mejorada”.</li>
                <li>Copia el ID de medición y pégalo aquí.</li>
              </ol>
            </details>
            <button type="submit" aria-disabled={guardando} className="min-h-11 rounded-lg bg-marca px-5 py-2 text-sm font-semibold text-white hover:bg-marca-oscuro">
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
            <Mensajes error={error} aviso={aviso} />
          </Bloque>
        </form>
      )}
    </div>
  );
}
