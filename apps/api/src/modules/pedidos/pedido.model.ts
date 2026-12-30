/**
 * Pedido guardado en MongoDB. Los campos de la 3.4 (cotizacion), 3.5A (factura, documentos) y 3.1c (pago.reversa) son
 * opcionales: los pedidos anteriores se leen tal cual, sin migración (documentos queda como lista vacía).
 */
import { Schema, model, type HydratedDocument } from 'mongoose';
import {
  ESTADOS_PEDIDO,
  REGIONES_CHILE,
  SITUACIONES_REVERSA,
  TIPOS_DESPACHO,
  TIPOS_DOCUMENTO_TRIBUTARIO,
  type DatosFactura,
  type EstadoPedido,
  type ReversaPago,
  type TipoDespacho,
  type TipoDocumentoTributario,
} from '@motos360/shared';

/** Reemplazo del correo en un pedido anonimizado. ".invalid" nunca existe: no le puede llegar nada a nadie. */
export const EMAIL_ANONIMO = 'datos-eliminados@motos360.invalid';

export interface ILineaPedido {
  productoId: string;
  nombre: string;
  sku?: string;
  imagen: string;
  precioUnitario: number;
  cantidad: number;
}

/** Cotización del despacho (3.4): la ingresa en el panel quien tiene pedidos.cotizar. */
export interface ICotizacion {
  costo: number;
  forma: string;
  nota?: string;
  por: string;
  en: Date;
}

/** Boleta, factura o nota de crédito registrada en el panel (3.5A). */
export interface IDocumento {
  tipo: TipoDocumentoTributario;
  folio: number;
  /** AAAA-MM-DD */
  fecha: string;
  /** /v1/documentos/<id>.pdf, si se subió el PDF. */
  pdf?: string;
  /** Solo la nota de crédito: qué boleta o factura anula. */
  referencia?: { tipo: 'boleta' | 'factura'; folio: number };
  registradoPor: string;
  registradoEn: Date;
}

/** Movimiento de stock de un pedido que todavía no termina. */
export interface IPendienteStock {
  op: string;
  en: Date;
  quien: string;
  motivo: string;
}

export interface IPedido {
  numero: string;
  /** Clave del enlace privado que recibe el cliente (no sale en las consultas: select false). */
  token: string;
  estado: EstadoPedido;
  lineas: ILineaPedido[];
  subtotal: number;
  costoDespacho: number;
  despachoPorPagar: boolean;
  total: number;
  cliente: { nombre: string; email: string; telefono: string; rut?: string };
  despacho: { tipo: TipoDespacho; direccion?: string; comuna?: string; region?: string; notas?: string };
  pago: {
    metodo: 'mercadopago';
    /** Estado que informa la pasarela: pendiente, approved, rejected, in_process... */
    estado: string;
    preferenciaId?: string;
    urlPago?: string;
    idPago?: string;
    detalle?: string;
    pagadoEn?: Date;
    /** Reembolso, reclamo o contracargo que informó Mercado Pago después de aprobar el pago (3.1c). */
    reversa?: IReversa;
  };
  seguimiento?: { empresa: string; codigo: string; url?: string };
  /** Cotización del despacho (pedidos que pasaron por por-cotizar). */
  cotizacion?: ICotizacion;
  /** Datos de factura si el cliente marcó "Necesito factura" (RUT normalizado). */
  factura?: DatosFactura;
  /** Documentos tributarios registrados, en orden. */
  documentos: IDocumento[];
  /** Devolución del dinero en Mercado Pago (pedido pagado y anulado), registrada por el dueño. */
  devolucion?: IDevolucion;
  /** true cuando el pedido ya no tiene stock guardado (anulado o vencido). Lo que falte por mover está en stockPorDevolver. */
  stockDevuelto: boolean;
  /** Reservas de stock confirmadas de este pedido (ver stock-pedidos.ts). */
  reservas?: string[];
  /** Devolución de stock que empezó y no ha terminado. Se borra al terminar. */
  stockPorDevolver?: IPendienteStock;
  /** Pago recibido después de vencer: stock que falta volver a reservar. Se borra al terminar. */
  stockPorReservar?: IPendienteStock;
  /**
   * Vencimiento de la reserva de stock: si a esta hora el pedido sigue en el mismo estado, se anula y
   * el stock vuelve. Se fija al entrar a un estado que reserva (tabla RESERVA_POR_ESTADO de
   * @motos360/shared, hoy solo pendiente-pago) y se borra al pasar a uno que no reserva.
   */
  venceEn?: Date;
  historial: { estado: EstadoPedido; en: Date; por: string; nota?: string }[];
  /** El cliente conversó con el asistente antes de comprar (estadísticas, 4.13). No dice qué conversación. */
  conAsistente?: boolean;
  nota?: string;
  ipHash?: string;
  /** Se quitaron los datos de la persona a pedido suyo (modules/clientes/datos-persona.service.ts). */
  anonimizadoEn?: Date;
  creadoEn: Date;
  actualizadoEn: Date;
}

const lineaSchema = new Schema<ILineaPedido>(
  {
    productoId: { type: String, required: true },
    nombre: { type: String, required: true },
    sku: String,
    imagen: { type: String, default: '' },
    precioUnitario: { type: Number, required: true, min: 0 },
    cantidad: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const cotizacionSchema = new Schema<ICotizacion>(
  {
    costo: { type: Number, required: true, min: 0 },
    forma: { type: String, required: true },
    nota: String,
    por: { type: String, required: true },
    en: { type: Date, required: true },
  },
  { _id: false },
);

const facturaSchema = new Schema<DatosFactura>(
  {
    rut: { type: String, required: true },
    razonSocial: { type: String, required: true },
    giro: { type: String, required: true },
    direccion: { type: String, required: true },
    comuna: { type: String, required: true },
    region: { type: String, enum: REGIONES_CHILE, required: true },
  },
  { _id: false },
);

const documentoSchema = new Schema<IDocumento>(
  {
    tipo: { type: String, enum: TIPOS_DOCUMENTO_TRIBUTARIO, required: true },
    folio: { type: Number, required: true, min: 1 },
    fecha: { type: String, required: true },
    pdf: String,
    referencia: { type: new Schema({ tipo: { type: String, enum: ['boleta', 'factura'], required: true }, folio: { type: Number, required: true } }, { _id: false }), default: undefined },
    registradoPor: { type: String, required: true },
    registradoEn: { type: Date, required: true },
  },
  { _id: false },
);

export interface IDevolucion {
  monto: number;
  /** AAAA-MM-DD en que se devolvió el dinero. */
  fecha: string;
  nota?: string;
  registradoPor: string;
  registradoEn: Date;
}

const devolucionSchema = new Schema<IDevolucion>(
  {
    monto: { type: Number, required: true, min: 1 },
    fecha: { type: String, required: true },
    nota: String,
    registradoPor: { type: String, required: true },
    registradoEn: { type: Date, required: true },
  },
  { _id: false },
);

export type IReversa = Omit<ReversaPago, 'en'> & { en: Date };

const reversaSchema = new Schema<IReversa>(
  {
    situacion: { type: String, enum: SITUACIONES_REVERSA, required: true },
    monto: { type: Number, required: true, min: 0 },
    detalle: String,
    en: { type: Date, required: true },
  },
  { _id: false },
);

const pendienteStockSchema = new Schema<IPendienteStock>(
  {
    op: { type: String, required: true },
    en: { type: Date, required: true },
    quien: { type: String, required: true },
    motivo: { type: String, required: true },
  },
  { _id: false },
);

const pedidoSchema = new Schema<IPedido>(
  {
    numero: { type: String, required: true, unique: true },
    token: { type: String, required: true, select: false },
    estado: { type: String, enum: ESTADOS_PEDIDO, default: 'pendiente-pago', index: true },
    lineas: { type: [lineaSchema], required: true },
    subtotal: { type: Number, required: true },
    costoDespacho: { type: Number, default: 0 },
    despachoPorPagar: { type: Boolean, default: false },
    total: { type: Number, required: true },
    cliente: {
      nombre: { type: String, required: true },
      email: { type: String, required: true, lowercase: true, trim: true, index: true },
      telefono: { type: String, required: true },
      rut: String,
    },
    despacho: {
      tipo: { type: String, enum: TIPOS_DESPACHO, required: true },
      direccion: String,
      comuna: String,
      region: String,
      notas: String,
    },
    pago: {
      metodo: { type: String, enum: ['mercadopago'], default: 'mercadopago' },
      estado: { type: String, default: 'pendiente' },
      preferenciaId: String,
      urlPago: String,
      idPago: { type: String, index: true, sparse: true },
      detalle: String,
      pagadoEn: Date,
      reversa: { type: reversaSchema, default: undefined },
    },
    seguimiento: { empresa: String, codigo: String, url: String },
    cotizacion: { type: cotizacionSchema, default: undefined },
    factura: { type: facturaSchema, default: undefined },
    documentos: { type: [documentoSchema], default: [] },
    devolucion: { type: devolucionSchema, default: undefined },
    stockDevuelto: { type: Boolean, default: false },
    reservas: { type: [String], default: undefined },
    stockPorDevolver: { type: pendienteStockSchema, default: undefined },
    stockPorReservar: { type: pendienteStockSchema, default: undefined },
    venceEn: { type: Date, index: true },
    historial: [{ _id: false, estado: { type: String, enum: ESTADOS_PEDIDO }, en: Date, por: String, nota: String }],
    conAsistente: Boolean,
    nota: String,
    ipHash: String,
    anonimizadoEn: Date,
  },
  { timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' }, versionKey: false },
);

pedidoSchema.index({ creadoEn: -1 });
// Lista del panel filtrada por estado, lo más nuevo primero (listarAdmin)
pedidoSchema.index({ estado: 1, creadoEn: -1 });
// Barrido de reservas vencidas y tope de pedidos pendientes por IP (tarea 3.2)
pedidoSchema.index({ estado: 1, venceEn: 1 });
pedidoSchema.index({ ipHash: 1, estado: 1 });
// Documentos tributarios pendientes (3.5A, dashboard 4.1): pedidos con el pago aprobado
pedidoSchema.index({ 'pago.estado': 1, estado: 1 });
// Documentos pendientes en el orden del pago, sin ordenar en memoria todos los pagados de la historia
pedidoSchema.index({ 'pago.estado': 1, 'pago.pagadoEn': 1, creadoEn: 1 });

// Movimientos de stock a medias (repararStock): casi ningún pedido los tiene
pedidoSchema.index({ 'stockPorDevolver.en': 1 }, { sparse: true });
pedidoSchema.index({ 'stockPorReservar.en': 1 }, { sparse: true });

export type PedidoDoc = HydratedDocument<IPedido>;
export const PedidoModel = model<IPedido>('Pedido', pedidoSchema, 'pedidos');
