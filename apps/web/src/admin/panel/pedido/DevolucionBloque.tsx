/** Devolución del dinero de un pedido pagado y anulado. */
import { useState, type FormEvent } from 'react';
import { registroDevolucionSchema, type PedidoAdmin } from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { registrarDevolucion } from '../api';
import { Bloque, Campo, Entrada, Mensajes, PrecioInput, Texto, claseInput, enfocarPrimerError } from '../campos';
import { fecha, hoyISO, erroresDe } from './formato';

/**
 * "Devolución pendiente": el dinero se devuelve en Mercado Pago y aquí se registra el monto (por defecto
 * el total) y la fecha (por defecto hoy). Solo quien tiene pedidos.anular ve el formulario.
 */
export function DevolucionBloque({ p, puedeRegistrar, onListo, onError }: { p: PedidoAdmin; puedeRegistrar: boolean; onListo: (x: PedidoAdmin) => void; onError: (e: unknown) => void }) {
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
