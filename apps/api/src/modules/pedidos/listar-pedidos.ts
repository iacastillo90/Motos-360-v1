/** Lista de pedidos del panel, con sus filtros y conteos. */
import { REVERSAS_SIN_DINERO, type EstadoPedido } from '@motos360/shared';
import { PedidoModel } from './pedido.model';
import { aAdmin } from './presentar-pedido';
import { liberarVencidos } from './vencer-pedidos';

/**
 * Pedidos pagados y anulados sin la devolución registrada ("Devolución pendiente", ver devolucionPendiente
 * de @motos360/shared). Usa el índice { 'pago.estado': 1, estado: 1 }.
 */
export const FILTRO_DEVOLUCION_PENDIENTE = { estado: 'cancelado' as const, 'pago.estado': 'approved', 'pago.reversa.situacion': { $nin: [...REVERSAS_SIN_DINERO] }, devolucion: { $exists: false } };

/** Pedidos pagados, no anulados, sin boleta ni factura (ver documentoPendiente de @motos360/shared). */
export const FILTRO_DOCUMENTO_PENDIENTE = {
  'pago.estado': 'approved',
  estado: { $ne: 'cancelado' as const },
  documentos: { $not: { $elemMatch: { tipo: { $in: ['boleta', 'factura'] } } } },
};

export async function listarAdmin(f: { estado?: EstadoPedido; q?: string; pagina?: number; devolucion?: 'pendiente'; documento?: 'pendiente' }) {
  await liberarVencidos();
  const filtro: Record<string, unknown> = {};
  if (f.estado) filtro.estado = f.estado;
  // "Devolución pendiente" y "Documento pendiente" (enlaces del dashboard 4.1) reemplazan el filtro por estado
  if (f.devolucion === 'pendiente') Object.assign(filtro, FILTRO_DEVOLUCION_PENDIENTE);
  else if (f.documento === 'pendiente') Object.assign(filtro, FILTRO_DOCUMENTO_PENDIENTE);
  if (f.q) {
    const q = f.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filtro.$or = [{ numero: new RegExp(q, 'i') }, { 'cliente.nombre': new RegExp(q, 'i') }, { 'cliente.email': new RegExp(q, 'i') }, { 'lineas.sku': new RegExp(q, 'i') }];
  }
  const pagina = Math.max(1, f.pagina ?? 1);
  const POR_PAGINA = 30;
  const [docs, total, conteo, devolucionesPendientes, documentosSinEmitir] = await Promise.all([
    PedidoModel.find(filtro).sort({ creadoEn: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA),
    PedidoModel.countDocuments(filtro),
    PedidoModel.aggregate<{ _id: EstadoPedido; n: number }>([{ $group: { _id: '$estado', n: { $sum: 1 } } }]),
    PedidoModel.countDocuments(FILTRO_DEVOLUCION_PENDIENTE),
    PedidoModel.countDocuments(FILTRO_DOCUMENTO_PENDIENTE),
  ]);
  return {
    pedidos: docs.map((d) => aAdmin(d)),
    total,
    pagina,
    paginas: Math.max(1, Math.ceil(total / POR_PAGINA)),
    porEstado: Object.fromEntries(conteo.map((c) => [c._id, c.n])) as Partial<Record<EstadoPedido, number>>,
    devolucionesPendientes,
    documentosPendientes: documentosSinEmitir,
  };
}
