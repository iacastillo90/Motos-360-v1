import { useState, type FormEvent } from 'react';
import { cotizacionSchema, type PedidoAdmin } from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { cotizarPedido } from '../api';
import { Bloque, Campo, Mensajes, PrecioInput, Texto, enfocarPrimerError } from '../campos';

/** Cotizar el despacho (pedidos.cotizar): costo, forma de envío y nota para el cliente. */
export function CotizarDespacho({ p, onListo, onError }: { p: PedidoAdmin; onListo: (x: PedidoAdmin) => void; onError: (e: unknown) => void }) {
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
