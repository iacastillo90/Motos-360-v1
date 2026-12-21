/**
 * Panel → Sistema del local (tarea 2.5, solo dueño): estado de la sincronización con el sistema de
 * inventario del local, productos sin pareja de un lado y del otro, historial y botón para
 * sincronizar ahora. Pensado para el teléfono: listas en vez de tablas, sin desborde horizontal.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { formatearPesos, type EstadoInventarioExterno, type PaginaSincronizaciones, type RegistroSincronizacion, type ResultadoSincronizacion, type SinPareja } from '@motos360/shared';
import { estadoInventarioExterno, listarSincronizaciones, listarSinPareja, sincronizarAhora } from './api';
import { Bloque, Mensajes, primerError } from './campos';

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const NOMBRE_RESULTADO: Record<ResultadoSincronizacion, string> = { ok: 'Correcta', parcial: 'Con problemas', error: 'Falló' };
const COLOR_RESULTADO: Record<ResultadoSincronizacion, string> = {
  ok: 'border-exito/50 bg-exito/10 text-exito',
  parcial: 'border-amber-400/50 bg-amber-400/10 text-amber-300',
  error: 'border-marca/60 bg-marca/10 text-marca-claro',
};

function Insignia({ r }: { r: ResultadoSincronizacion }) {
  return <span className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${COLOR_RESULTADO[r]}`}>{NOMBRE_RESULTADO[r]}</span>;
}

/** Muestra los primeros 20 y un botón para ver el resto (en el teléfono, una lista de 500 es eterna). */
function ListaCorta<T>({ items, clave, fila }: { items: T[]; clave: (x: T) => string; fila: (x: T) => ReactNode }) {
  const [todos, setTodos] = useState(false);
  const visibles = todos ? items : items.slice(0, 20);
  return (
    <>
      <ul className="mt-2 divide-y divide-linea rounded-lg border border-linea text-sm">
        {visibles.map((x) => (
          <li key={clave(x)} className="min-w-0 p-3">{fila(x)}</li>
        ))}
      </ul>
      {items.length > visibles.length && (
        <button onClick={() => setTodos(true)} className="mt-2 w-full rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca sm:w-auto">
          Ver los {items.length}
        </button>
      )}
    </>
  );
}

const origen = (o: string) => (o === 'programada' ? 'automática' : `a mano por ${o}`);

function Resumen({ r }: { r: RegistroSincronizacion }) {
  return (
    <div className="min-w-0 space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Insignia r={r.resultado} />
        <span className="text-suave">{fecha(r.inicio)} · {origen(r.origen)}</span>
      </div>
      {r.resultado !== 'error' && (
        <p className="text-texto">
          {r.recibidos} filas del sistema · {r.actualizados} productos actualizados
          {r.manualesOmitidos > 0 && ` · ${r.manualesOmitidos} manuales sin tocar`}
          {' · '}
          {r.totalSinProducto + r.totalSinSku} sin pareja
        </p>
      )}
      {r.error && <p className="break-words text-marca-claro">{r.error}</p>}
    </div>
  );
}

export function Sincronizacion({ onError }: { onError: (e: unknown) => void }) {
  const [estado, setEstado] = useState<EstadoInventarioExterno | null>(null);
  const [sinPareja, setSinPareja] = useState<SinPareja | null>(null);
  const [historial, setHistorial] = useState<PaginaSincronizaciones | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [sincronizando, setSincronizando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [e, s, h] = await Promise.all([estadoInventarioExterno(), listarSinPareja(), listarSincronizaciones()]);
      setEstado(e);
      setSinPareja(s);
      setHistorial(h);
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo cargar el estado de la sincronización.'));
    }
  }, [onError]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const masHistorial = async () => {
    if (!historial) return;
    try {
      const r = await listarSincronizaciones(historial.pagina + 1);
      setHistorial({ ...r, registros: [...historial.registros, ...r.registros] });
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo cargar el historial.'));
    }
  };

  const sincronizar = async () => {
    // El botón no se deshabilita (el foco no se pierde): se ignora mientras sincroniza
    if (sincronizando || estado?.enCurso) return;
    setError('');
    setAviso('');
    setSincronizando(true);
    try {
      const r = await sincronizarAhora();
      if (r.resultado === 'error') setError(`El sistema del local no respondió. La tienda sigue con los últimos datos. ${r.error ?? ''}`);
      else setAviso(`Listo: ${r.actualizados} productos actualizados.`);
      await cargar();
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo sincronizar.'));
    } finally {
      setSincronizando(false);
    }
  };

  const ultima = estado?.ultima;
  const caido = ultima?.resultado === 'error';

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Precio y stock desde el local</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Sistema <span className="text-marca-claro">del local</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-suave">
          El sistema de inventario del local manda en el precio y el stock de los productos con el mismo SKU, salvo los marcados como
          "manual" en su ficha. Si el sistema no responde, la tienda sigue con los últimos datos.
        </p>
      </div>

      <Mensajes error={error} aviso={aviso} />

      {estado && (
        <Bloque titulo="Estado">
          {!estado.activo ? (
            <p className="text-sm text-suave">
              Todavía no hay un sistema de inventario conectado. Mientras tanto, el precio y el stock se editan en cada producto.
            </p>
          ) : (
            <>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-suave">Sistema</dt>
                  <dd className="break-words font-semibold">{estado.proveedor}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-suave">Sincronización automática</dt>
                  <dd className="font-semibold">{estado.minutos > 0 ? `cada ${estado.minutos} min` : 'apagada (solo a mano)'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-suave">Ventas en línea</dt>
                  <dd className="font-semibold">
                    {estado.informaVentas ? 'se informan al sistema' : estado.margen > 0 ? `margen de ${estado.margen} unidades` : 'sin margen de seguridad'}
                  </dd>
                </div>
              </dl>
              {caido && (
                <p className="flex items-start gap-2 rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    La última sincronización falló: la tienda muestra los datos de {estado.ultimaCorrecta ? fecha(estado.ultimaCorrecta.fin) : 'antes de conectar el sistema'}.
                  </span>
                </p>
              )}
              {ultima ? <Resumen r={ultima} /> : <p className="text-sm text-suave">Todavía no se ha sincronizado.</p>}
              <button
                onClick={sincronizar}
                aria-disabled={sincronizando || estado.enCurso}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-marca px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-claro aria-disabled:opacity-60 sm:w-auto"
              >
                <RefreshCw className={`h-4 w-4 ${sincronizando ? 'animate-spin' : ''}`} aria-hidden />
                {sincronizando || estado.enCurso ? 'Sincronizando…' : 'Sincronizar ahora'}
              </button>
              {estado.ventasConError.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-marca-claro">Ventas que el sistema no recibió (regístralas a mano en el local)</p>
                  <ul className="divide-y divide-linea rounded-lg border border-linea text-sm">
                    {estado.ventasConError.map((v) => (
                      <li key={v.id} className="min-w-0 p-3">
                        <span className="font-mono">{v.pedido}</span> · <span className="break-all font-mono">{v.sku}</span> × {v.cantidad}
                        <span className="block text-xs text-suave">{fecha(v.en)} · {v.error}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Bloque>
      )}

      {sinPareja && sinPareja.desde && (
        <Bloque titulo="Productos sin pareja" descripcion={`Según la sincronización del ${fecha(sinPareja.desde)}`}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">En el sistema del local, sin producto en la tienda ({sinPareja.totalSinProducto})</h3>
              <p className="mt-1 text-xs text-suave">Para venderlos en línea, crea el producto y escribe el mismo SKU en su ficha.</p>
              {sinPareja.sinProducto.length === 0 ? (
                <p className="mt-2 text-sm text-suave">Ninguno.</p>
              ) : (
                <ListaCorta
                  items={sinPareja.sinProducto}
                  clave={(s) => s.sku}
                  fila={(s) => (
                    <>
                      <span className="block break-all font-mono">{s.sku}</span>
                      <span className="block break-words text-suave">
                        {s.nombre ? `${s.nombre} · ` : ''}
                        {formatearPesos(s.precio)} · stock {s.stock}
                      </span>
                    </>
                  )}
                />
              )}
              {sinPareja.totalSinProducto > sinPareja.sinProducto.length && (
                <p className="mt-1 text-xs text-suave">Se muestran los primeros {sinPareja.sinProducto.length}.</p>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">En la tienda, sin SKU en el sistema ({sinPareja.totalSinSku})</h3>
              <p className="mt-1 text-xs text-suave">No se actualizan solos. Corrige el SKU en su ficha o márcalos como "manual".</p>
              {sinPareja.sinSku.length === 0 ? (
                <p className="mt-2 text-sm text-suave">Ninguno.</p>
              ) : (
                <ListaCorta
                  items={sinPareja.sinSku}
                  clave={(p) => p.id}
                  fila={(p) => (
                    <>
                      <Link to={`/admin/editar/producto/${p.id}`} className="block break-words text-texto underline-offset-2 hover:underline">
                        {p.nombre}
                      </Link>
                      <span className="block break-all font-mono text-xs text-suave">{p.sku ? `SKU ${p.sku}` : 'sin SKU'}</span>
                    </>
                  )}
                />
              )}
              {sinPareja.totalSinSku > sinPareja.sinSku.length && <p className="mt-1 text-xs text-suave">Se muestran los primeros {sinPareja.sinSku.length}.</p>}
            </div>
          </div>
        </Bloque>
      )}

      {historial && historial.total > 0 && (
        <Bloque titulo="Historial" descripcion={`${historial.total} sincronizaciones.`}>
          <ul className="divide-y divide-linea">
            {historial.registros.map((r) => (
              <li key={r.id} className="py-3">
                <Resumen r={r} />
              </li>
            ))}
          </ul>
          {historial.pagina < historial.paginas && (
            <button onClick={masHistorial} className="w-full rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca sm:w-auto">
              Ver más
            </button>
          )}
        </Bloque>
      )}
    </div>
  );
}
