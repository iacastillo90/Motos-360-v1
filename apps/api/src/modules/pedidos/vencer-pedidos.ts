/** Anular y vencer: un pedido sin pagar (o sin cotizar) a tiempo se anula y su stock vuelve a la venta. */
import { RESERVA_POR_ESTADO, estadosConReserva, vencimientoReserva, type EstadoPedido } from '@motos360/shared';
import { obtenerSitio } from '../sitio/sitio.service';
import { PedidoModel, type PedidoDoc } from './pedido.model';
import { completarDevolucion, pendienteDeStock } from './stock-pedidos';

export async function anular(d: PedidoDoc, por: string, nota: string) {
  const anulado = await PedidoModel.findOneAndUpdate(
    { _id: d._id, estado: { $nin: ['cancelado', 'entregado', 'despachado'] }, stockDevuelto: false },
    {
      $set: { estado: 'cancelado', stockDevuelto: true, stockPorDevolver: pendienteDeStock(d._id, por, nota) },
      $unset: { venceEn: 1 },
      $push: { historial: { estado: 'cancelado', en: new Date(), por, nota } },
    },
    { returnDocument: 'after' },
  );
  if (anulado) await completarDevolucion(anulado);
}

/**
 * Cambio de `venceEn` para un pedido que entra a `estado` ahora: si el estado reserva stock (tabla
 * RESERVA_POR_ESTADO de @motos360/shared), vence según su plazo; si no, deja de vencer.
 * Todo cambio de estado de un pedido debe usarlo (o `venceEnPara`).
 */
export async function camposVencimiento(estado: EstadoPedido, desde = new Date()) {
  const venceEn = await venceEnPara(estado, desde);
  return venceEn ? { $set: { venceEn } } : { $unset: { venceEn: 1 as const } };
}

/** Hora en que vence la reserva de un pedido que entra a `estado` en `desde` (undefined si el estado no reserva). */
export async function venceEnPara(estado: EstadoPedido, desde = new Date()) {
  if (!RESERVA_POR_ESTADO[estado]) return undefined;
  const { contenido } = await obtenerSitio();
  return vencimientoReserva(estado, contenido.tienda, desde);
}

/** A quién avisar cuando un pedido vence (lo fija la app con el aviso de cambio de estado al cliente). */
let alVencer: ((d: PedidoDoc) => void) | null = null;
export function avisarAlVencer(fn: ((d: PedidoDoc) => void) | null) {
  alVencer = fn;
}

/**
 * Anula un pedido si sigue en `estado`, ese estado reserva stock y su reserva venció a la hora
 * `ahora`. Es una sola operación condicional: si un pago (o el panel) cambió el estado antes, no
 * hace nada; si dos barridos lo intentan a la vez, solo uno lo anula y devuelve el stock.
 * Devuelve el pedido anulado o null.
 */
async function vencer(id: unknown, estado: EstadoPedido, ahora: Date): Promise<PedidoDoc | null> {
  const regla = RESERVA_POR_ESTADO[estado];
  if (!regla) return null;
  const anularCon = (stockDevuelto: boolean) =>
    PedidoModel.findOneAndUpdate(
      { _id: id, estado, venceEn: { $lte: ahora }, stockDevuelto },
      {
        // stockDevuelto se marca en la misma operación: un pago que llegue después lo ve y vuelve a reservar
        $set: { estado: 'cancelado', stockDevuelto: true, ...(stockDevuelto ? {} : { stockPorDevolver: pendienteDeStock(id, 'sistema', regla.motivo) }) },
        $unset: { venceEn: 1 },
        $push: { historial: { estado: 'cancelado', en: new Date(), por: 'sistema', nota: regla.motivo } },
      },
      { returnDocument: 'after' },
    );
  const anulado = (await anularCon(false)) ?? (await anularCon(true));
  if (!anulado) return null;
  await completarDevolucion(anulado);
  const d = await PedidoModel.findById(anulado._id);
  if (d) {
    try {
      alVencer?.(d);
    } catch {
      // Un aviso que falla no deshace el vencimiento
    }
  }
  return d;
}

/** Al consultar un pedido: si su reserva ya venció, se anula antes de responder. */
export async function vencerSiCorresponde(d: PedidoDoc, ahora = new Date()) {
  if (!RESERVA_POR_ESTADO[d.estado] || !d.venceEn || d.venceEn.getTime() > ahora.getTime()) return;
  await vencer(d._id, d.estado, ahora);
  const n = await PedidoModel.findById(d._id);
  if (n) Object.assign(d, n.toObject());
}

const LOTE_VENCIDOS = 200;
let barridoEnCurso: Promise<number> | null = null;

/**
 * Barrido: anula los pedidos cuya reserva venció (en cualquier estado de la tabla de reservas) y
 * devuelve su stock. Devuelve cuántos anuló. Nunca corre dos veces a la vez: si ya hay uno en curso,
 * devuelve ese mismo.
 */
export function liberarVencidos(ahora = new Date()): Promise<number> {
  if (barridoEnCurso) return barridoEnCurso;
  barridoEnCurso = (async () => {
    let anulados = 0;
    // Por lotes, para no cargar miles de pedidos en memoria (como mucho 10 lotes por pasada)
    for (let lote = 0; lote < 10; lote++) {
      const vencidos = await PedidoModel.find({ estado: { $in: estadosConReserva() }, venceEn: { $lte: ahora } })
        .select('_id estado')
        .sort({ venceEn: 1 })
        .limit(LOTE_VENCIDOS)
        .lean();
      for (const v of vencidos) if (await vencer(v._id, v.estado, ahora)) anulados++;
      if (vencidos.length < LOTE_VENCIDOS) break;
    }
    return anulados;
  })().finally(() => {
    barridoEnCurso = null;
  });
  return barridoEnCurso;
}
