/**
 * Inventario de un producto (tarea 4.2): historial de movimientos (entradas, mermas, ajustes, ventas
 * y devoluciones) y, con el permiso inventario.movimientos, el formulario para registrar uno.
 * El stock nunca queda negativo: si la merma es mayor que el stock, la API la rechaza y se muestra por qué.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import { NOMBRE_TIPO_MOVIMIENTO, stockBajo, type FichaProducto, type PaginaMovimientos, type TipoMovimientoManual } from '@motos360/shared';
import { listarMovimientos, registrarMovimiento } from './api';
import { Bloque, Campo, Mensajes, Numero, Seleccion, Texto, primerError, useErrorCampo } from './campos';
import { buscarItem, type ItemAdmin } from './items';
import { usePuede } from './permisos';

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const conSigno = (n: number) => (n > 0 ? `+${n}` : String(n));

const AYUDA_TIPO: Record<TipoMovimientoManual, string> = {
  entrada: 'Llegó mercadería: suma al stock.',
  merma: 'Se rompió, venció o se perdió: resta del stock.',
  ajuste: 'Corrección después de contar el inventario: suma o resta.',
};

export function Inventario({ item, onItem, onError }: { item: ItemAdmin; onItem?: (nuevo: ItemAdmin) => void; onError: (e: unknown) => void }) {
  const puede = usePuede();
  const ficha = item.ficha as FichaProducto;
  const [datos, setDatos] = useState<PaginaMovimientos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [tipo, setTipo] = useState<TipoMovimientoManual>('entrada');
  const [sentido, setSentido] = useState<'sumar' | 'restar'>('restar');
  const [cantidad, setCantidad] = useState<number | undefined>();
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const { fallar, limpiar, errorDe } = useErrorCampo();

  const cargar = useCallback(
    async (pagina = 1) => {
      setCargando(true);
      try {
        const r = await listarMovimientos(item.id, pagina);
        setDatos((prev) => (pagina > 1 && prev ? { ...r, movimientos: [...prev.movimientos, ...r.movimientos] } : r));
      } catch (e) {
        onError(e);
        setError(primerError(e, 'No se pudo cargar el historial.'));
      } finally {
        setCargando(false);
      }
    },
    [item.id, onError],
  );

  useEffect(() => {
    cargar(1);
  }, [cargar]);

  const registrar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setError('');
    setAviso('');
    limpiar();
    if (!cantidad) return fallar('mov-cantidad', 'Escribe la cantidad (mayor que 0).');
    if (motivo.trim().length < 3) return fallar('mov-motivo', 'Escribe el motivo.');
    const resta = tipo === 'merma' || (tipo === 'ajuste' && sentido === 'restar');
    if (resta && cantidad > ficha.stock) return fallar('mov-cantidad', `No puedes restar ${cantidad}: el stock es ${ficha.stock} y no puede quedar negativo.`);
    setGuardando(true);
    try {
      const r = await registrarMovimiento(item.id, {
        tipo,
        cantidad: tipo === 'ajuste' && sentido === 'restar' ? -cantidad : cantidad,
        motivo: motivo.trim(),
      });
      onItem?.(r.item);
      setCantidad(undefined);
      setMotivo('');
      setAviso(`Listo: ${NOMBRE_TIPO_MOVIMIENTO[r.movimiento.tipo].toLowerCase()} de ${Math.abs(r.movimiento.cantidad)} unidades. Stock: ${r.movimiento.stockAntes} → ${r.movimiento.stockDespues}.`);
      cargar(1);
    } catch (err) {
      onError(err);
      setError(primerError(err, 'No se pudo registrar el movimiento.'));
    } finally {
      setGuardando(false);
    }
  };

  const bajo = stockBajo(ficha.stock, ficha.stockMinimo);

  return (
    <Bloque titulo="Inventario" descripcion="Cada cambio de stock queda anotado con quién, cuándo y por qué. Las ventas y devoluciones de los pedidos se anotan solas.">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-mono text-sm">
          Stock: <strong className="text-lg">{ficha.stock}</strong>
          {ficha.stockMinimo > 0 && <span className="text-suave"> · mínimo {ficha.stockMinimo}</span>}
        </p>
        {bajo && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
            <TriangleAlert className="h-3 w-3" aria-hidden /> Stock bajo
          </span>
        )}
      </div>

      {puede('inventario.movimientos') && (
        <form onSubmit={registrar} className="space-y-4 rounded-xl border border-linea bg-fondo/60 p-3 sm:p-4" aria-label="Registrar movimiento de inventario">
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo id="mov-tipo" etiqueta="Movimiento" ayuda={AYUDA_TIPO[tipo]}>
              <Seleccion
                id="mov-tipo"
                valor={tipo}
                onCambio={(v) => setTipo(v as TipoMovimientoManual)}
                opciones={(['entrada', 'merma', 'ajuste'] as const).map((t) => ({ valor: t, etiqueta: NOMBRE_TIPO_MOVIMIENTO[t] }))}
              />
            </Campo>
            {tipo === 'ajuste' && (
              <Campo id="mov-sentido" etiqueta="El ajuste">
                <Seleccion id="mov-sentido" valor={sentido} onCambio={(v) => setSentido(v as 'sumar' | 'restar')} opciones={[{ valor: 'restar', etiqueta: 'Resta unidades' }, { valor: 'sumar', etiqueta: 'Suma unidades' }]} />
              </Campo>
            )}
            <Campo id="mov-cantidad" etiqueta="Cantidad (unidades)" error={errorDe('mov-cantidad')}>
              <Numero id="mov-cantidad" valor={cantidad} onCambio={setCantidad} min={0} max={1000000} />
            </Campo>
          </div>
          <Campo id="mov-motivo" etiqueta="Motivo" ayuda="Por ejemplo: factura 1234 del proveedor, llegó rota, conteo de fin de mes." error={errorDe('mov-motivo')}>
            <Texto id="mov-motivo" valor={motivo} onCambio={setMotivo} max={200} />
          </Campo>
          <Mensajes error={error} aviso={aviso} />
          <button type="submit" aria-disabled={guardando} className="w-full rounded-xl bg-marca px-6 py-3 text-sm font-semibold text-white hover:bg-marca-claro aria-disabled:opacity-50 sm:w-auto">
            {guardando ? 'Registrando…' : 'Registrar movimiento'}
          </button>
        </form>
      )}
      {!puede('inventario.movimientos') && <Mensajes error={error} />}

      <div>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Historial{datos ? ` (${datos.total})` : ''}</h3>
        {datos && (
          <ul className="mt-2 divide-y divide-linea overflow-hidden rounded-xl border border-linea" aria-label="Historial de movimientos">
            {datos.movimientos.map((m) => (
              <li key={m.id} className="flex items-start gap-3 p-3 text-sm">
                <span className={`w-14 shrink-0 text-right font-mono font-bold ${m.cantidad < 0 ? 'text-marca-claro' : 'text-exito'}`}>{conSigno(m.cantidad)}</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words">
                    <span className="font-semibold">{NOMBRE_TIPO_MOVIMIENTO[m.tipo]}</span>
                    {m.pedido && <> · pedido <span className="font-mono">{m.pedido}</span></>}
                    {m.motivo && <span className="text-suave"> · {m.motivo}</span>}
                  </p>
                  <p className="break-words font-mono text-[11px] text-suave">
                    {fecha(m.en)} · {m.quien} · stock {m.stockAntes} → {m.stockDespues}
                  </p>
                </div>
              </li>
            ))}
            {!datos.movimientos.length && <li className="p-3 text-sm text-suave">Todavía no hay movimientos de este producto.</li>}
          </ul>
        )}
        {datos && datos.pagina < datos.paginas && (
          <button type="button" onClick={() => !cargando && cargar(datos.pagina + 1)} aria-disabled={cargando} className="mt-3 rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca aria-disabled:opacity-50">
            {cargando ? 'Cargando…' : 'Ver más'}
          </button>
        )}
      </div>
    </Bloque>
  );
}

/** Inventario de un producto para quien no edita el catálogo (por ejemplo, el vendedor): solo consulta. */
export function InventarioProducto({ items, onError }: { items: ItemAdmin[]; onError: (e: unknown) => void }) {
  const { id } = useParams();
  const item = buscarItem(items, 'producto', id);
  if (!item) {
    return (
      <div className="py-10 text-center">
        <p className="text-suave">No encontramos ese producto.</p>
        <Link to="/admin/productos" className="mt-4 inline-block text-marca-claro underline">Volver a la lista</Link>
      </div>
    );
  }
  return (
    <>
      <Link to="/admin/productos" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
      </Link>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-suave">{item.grupo} · {item.subgrupo}</p>
      <h1 className="font-titulo text-2xl font-extrabold uppercase leading-tight sm:text-4xl">{item.nombre}</h1>
      <p className="mb-6 mt-1 font-mono text-xs text-suave">{'sku' in item.ficha && item.ficha.sku ? `SKU ${item.ficha.sku}` : 'Sin SKU'}</p>
      <Inventario item={item} onError={onError} />
    </>
  );
}
