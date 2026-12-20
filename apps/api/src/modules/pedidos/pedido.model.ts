import { Schema, model, type HydratedDocument } from 'mongoose';
import { ESTADOS_PEDIDO, TIPOS_DESPACHO, type EstadoPedido, type TipoDespacho } from '@motos360/shared';

export interface ILineaPedido {
  productoId: string;
  nombre: string;
  sku?: string;
  imagen: string;
  precioUnitario: number;
  cantidad: number;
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
  };
  seguimiento?: { empresa: string; codigo: string; url?: string };
  /** true cuando el stock reservado ya se devolvió (pedido anulado o vencido). */
  stockDevuelto: boolean;
  /**
   * Vencimiento de la reserva de stock: si a esta hora el pedido sigue en el mismo estado, se anula y
   * el stock vuelve. Se fija al entrar a un estado que reserva (tabla RESERVA_POR_ESTADO de
   * @motos360/shared, hoy solo pendiente-pago) y se borra al pasar a uno que no reserva.
   */
  venceEn?: Date;
  historial: { estado: EstadoPedido; en: Date; por: string; nota?: string }[];
  nota?: string;
  ipHash?: string;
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
    },
    seguimiento: { empresa: String, codigo: String, url: String },
    stockDevuelto: { type: Boolean, default: false },
    venceEn: { type: Date, index: true },
    historial: [{ _id: false, estado: { type: String, enum: ESTADOS_PEDIDO }, en: Date, por: String, nota: String }],
    nota: String,
    ipHash: String,
  },
  { timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' }, versionKey: false },
);

pedidoSchema.index({ creadoEn: -1 });
// Barrido de reservas vencidas y tope de pedidos pendientes por IP (tarea 3.2)
pedidoSchema.index({ estado: 1, venceEn: 1 });
pedidoSchema.index({ ipHash: 1, estado: 1 });

export type PedidoDoc = HydratedDocument<IPedido>;
export const PedidoModel = model<IPedido>('Pedido', pedidoSchema, 'pedidos');
