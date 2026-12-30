/** Etiquetas y avisos de estado de un pedido. */
import { NOMBRE_ESTADO_PEDIDO, NOMBRE_REVERSA, REVERSAS_SIN_DINERO, type EstadoPedido, type ReversaPago, type SituacionReversa } from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { fecha } from './formato';

/** Etiqueta "Devolución pendiente" (pagado y anulado sin la devolución registrada). */
export function EtiquetaDevolucion() {
  return <span className="inline-flex rounded-full border border-red-400/70 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-red-200">Devolución pendiente</span>;
}

/** Reembolso, reclamo o contracargo que informó Mercado Pago (3.1c). */
export function EtiquetaReversa({ s }: { s: SituacionReversa }) {
  const grave = REVERSAS_SIN_DINERO.includes(s);
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${grave ? 'border-red-400/70 bg-red-500/10 text-red-200' : 'border-amber-500/60 text-amber-300'}`}>{NOMBRE_REVERSA[s]}</span>
  );
}

const TEXTO_REVERSA: Record<SituacionReversa, string> = {
  'reembolso-total': 'El dinero volvió al cliente. El pedido no puede avanzar: anúlalo para que el stock vuelva a la venta.',
  'reembolso-parcial': 'Se devolvió una parte al cliente. El pedido puede seguir.',
  mediacion: 'El comprador abrió un reclamo. Respóndelo en Mercado Pago antes de entregar.',
  contracargo: 'El comprador desconoció el pago con su banco. El pedido no puede avanzar. Presenta la documentación de la venta en Mercado Pago antes del plazo.',
  resuelta: 'El reclamo o contracargo se cerró. Confirma en Mercado Pago que el dinero está en la cuenta antes de seguir.',
};

export function ReversaBloque({ r }: { r: ReversaPago }) {
  const grave = REVERSAS_SIN_DINERO.includes(r.situacion);
  return (
    <div className={`rounded-lg border p-3 text-sm ${grave ? 'border-red-400/70 bg-red-500/10 text-red-100' : 'border-amber-500/60 bg-amber-500/10 text-amber-100'}`}>
      <p><strong>{NOMBRE_REVERSA[r.situacion]}{r.monto ? `: ${formatCLP(r.monto)}` : ''}.</strong> {r.situacion === 'contracargo' && r.detalle === 'settled' ? 'El contracargo se cerró y el dinero quedó retenido. El pedido no puede avanzar. Confírmalo en Mercado Pago.' : TEXTO_REVERSA[r.situacion]}</p>
      <p className="mt-1 text-xs opacity-80">Informado por Mercado Pago: {fecha(r.en)}</p>
    </div>
  );
}

const TONO: Record<EstadoPedido, string> = {
  'por-cotizar': 'border-amber-500/60 text-amber-300',
  'pendiente-pago': 'border-linea text-suave',
  pagado: 'border-marca bg-marca/15 text-marca-claro',
  preparando: 'border-amber-500/60 text-amber-300',
  despachado: 'border-sky-500/60 text-sky-300',
  entregado: 'border-exito/60 text-exito',
  cancelado: 'border-linea text-suave line-through',
};

export function Estado({ e }: { e: EstadoPedido }) {
  return <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${TONO[e]}`}>{NOMBRE_ESTADO_PEDIDO[e]}</span>;
}
