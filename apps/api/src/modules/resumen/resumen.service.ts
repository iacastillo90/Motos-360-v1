/**
 * Resumen del panel (dashboard, tarea 4.1): ventas pagadas del día, la semana y el mes (hora de Chile),
 * pedidos por estado, documentos tributarios y devoluciones pendientes, stock bajo, solicitudes sin
 * responder y chats "listos para comprar". Cada cifra es un conteo o una agregación que usa índices
 * existentes: nada se carga entero en memoria.
 */
import { ESTADOS_PEDIDO, REVERSAS_SIN_DINERO, type EstadoPedido, type ProductoStockBajo } from '@motos360/shared';
import { iniciosDePeriodo, ZONA_CHILE } from '../../lib/zona-horaria';
import { listarStockBajo } from '../inventario/inventario.service';
import { PedidoModel } from '../pedidos/pedido.model';
import { FILTRO_DEVOLUCION_PENDIENTE, FILTRO_DOCUMENTO_PENDIENTE, liberarVencidos } from '../pedidos/pedidos.service';
import { SolicitudModel } from '../solicitudes/solicitud.model';
import { ACTIVAS } from '../solicitudes/solicitudes.service';

export interface PeriodoVentas {
  /** Inicio del periodo (ISO, UTC). */
  desde: string;
  /** Pedidos pagados en el periodo (sin los anulados). */
  pedidos: number;
  /** Suma de sus totales en pesos. Solo si quien consulta puede ver montos. */
  monto?: number;
}

export interface ResumenPanel {
  generadoEn: string;
  zonaHoraria: string;
  /** true si la respuesta trae los montos en pesos (ventas y devoluciones). */
  verMontos: boolean;
  ventas: { dia: PeriodoVentas; semana: PeriodoVentas; mes: PeriodoVentas };
  /** Todos los estados, con 0 los que no tienen pedidos. */
  pedidosPorEstado: Record<EstadoPedido, number>;
  documentosPendientes: number;
  devolucionesPendientes: { total: number; monto?: number };
  /** Solo con catalogo.ver. Hasta 5 productos, del stock más bajo al más alto. */
  stockBajo?: { total: number; productos: ProductoStockBajo[] };
  /** Solo con solicitudes.gestionar: formularios nuevos (sin contar los chats). */
  solicitudesSinResponder?: number;
  /** Solo con solicitudes.gestionar: chats del asistente "lista para comprar" sin atender. */
  chatsListos?: number;
}

export interface Alcance {
  verMontos: boolean;
  verCatalogo: boolean;
  verSolicitudes: boolean;
}

/** Filtros de solicitudes: formularios nuevos (no chats) y chats listos para comprar sin atender, sin los archivados. */
export const FILTRO_SOLICITUDES_SIN_RESPONDER = { ...ACTIVAS, estado: 'nueva' as const, tipo: { $ne: 'chat' as const } };
export const FILTRO_CHATS_LISTOS = { ...ACTIVAS, tipo: 'chat' as const, 'chat.etiqueta': 'lista-para-comprar' as const, estado: 'nueva' as const };

type FilaVentas = { dia: number; semana: number; mes: number; montoDia: number; montoSemana: number; montoMes: number };

export async function resumenPanel(alcance: Alcance, ahora = new Date()): Promise<ResumenPanel> {
  // Igual que la lista de pedidos: las reservas vencidas se anulan antes de contar
  await liberarVencidos(ahora);
  const inicio = iniciosDePeriodo(ahora);
  const desde = new Date(Math.min(inicio.semana.getTime(), inicio.mes.getTime()));
  const en = (d: Date) => ({ $gte: ['$pago.pagadoEn', d] });
  // Lo que quedó en la tienda: el total menos lo reembolsado en parte (3.1c)
  const neto = { $subtract: ['$total', { $cond: [{ $eq: ['$pago.reversa.situacion', 'reembolso-parcial'] }, '$pago.reversa.monto', 0] }] };
  const suma = (d: Date, campo: 1 | typeof neto) => ({ $sum: { $cond: [en(d), campo, 0] } });

  const [ventas, porEstado, documentos, devoluciones, stockBajo, solicitudes, chats] = await Promise.all([
    // Índice { 'pago.estado': 1, estado: 1 }; el rango de fechas se filtra sobre esos pedidos
    PedidoModel.aggregate<FilaVentas>([
      { $match: { 'pago.estado': 'approved', estado: { $ne: 'cancelado' }, 'pago.reversa.situacion': { $nin: [...REVERSAS_SIN_DINERO] }, 'pago.pagadoEn': { $gte: desde, $lte: ahora } } },
      {
        $group: {
          _id: null,
          dia: suma(inicio.dia, 1),
          semana: suma(inicio.semana, 1),
          mes: suma(inicio.mes, 1),
          montoDia: suma(inicio.dia, neto),
          montoSemana: suma(inicio.semana, neto),
          montoMes: suma(inicio.mes, neto),
        },
      },
    ]),
    // Índice { estado: 1 }
    PedidoModel.aggregate<{ _id: EstadoPedido; n: number }>([{ $group: { _id: '$estado', n: { $sum: 1 } } }]),
    PedidoModel.countDocuments(FILTRO_DOCUMENTO_PENDIENTE),
    PedidoModel.aggregate<{ total: number; monto: number }>([
      { $match: FILTRO_DEVOLUCION_PENDIENTE },
      { $group: { _id: null, total: { $sum: 1 }, monto: { $sum: neto } } },
    ]),
    alcance.verCatalogo ? listarStockBajo() : Promise.resolve(null),
    // Índices { estado: 1 } y { tipo: 1, 'chat.etiqueta': 1, creadaEn: -1 }
    alcance.verSolicitudes ? SolicitudModel.countDocuments(FILTRO_SOLICITUDES_SIN_RESPONDER) : Promise.resolve(null),
    alcance.verSolicitudes ? SolicitudModel.countDocuments(FILTRO_CHATS_LISTOS) : Promise.resolve(null),
  ]);

  const v = ventas[0] ?? { dia: 0, semana: 0, mes: 0, montoDia: 0, montoSemana: 0, montoMes: 0 };
  const periodo = (d: Date, pedidos: number, monto: number): PeriodoVentas => ({ desde: d.toISOString(), pedidos, ...(alcance.verMontos ? { monto } : {}) });
  const conteo = new Map(porEstado.map((c) => [c._id, c.n]));
  const dev = devoluciones[0] ?? { total: 0, monto: 0 };

  return {
    generadoEn: ahora.toISOString(),
    zonaHoraria: ZONA_CHILE,
    verMontos: alcance.verMontos,
    ventas: {
      dia: periodo(inicio.dia, v.dia, v.montoDia),
      semana: periodo(inicio.semana, v.semana, v.montoSemana),
      mes: periodo(inicio.mes, v.mes, v.montoMes),
    },
    pedidosPorEstado: Object.fromEntries(ESTADOS_PEDIDO.map((e) => [e, conteo.get(e) ?? 0])) as Record<EstadoPedido, number>,
    documentosPendientes: documentos,
    devolucionesPendientes: { total: dev.total, ...(alcance.verMontos ? { monto: dev.monto } : {}) },
    ...(stockBajo ? { stockBajo: { total: stockBajo.length, productos: stockBajo.slice(0, 5) } } : {}),
    ...(solicitudes !== null ? { solicitudesSinResponder: solicitudes } : {}),
    ...(chats !== null ? { chatsListos: chats } : {}),
  };
}
