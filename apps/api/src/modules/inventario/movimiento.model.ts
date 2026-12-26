import { Schema, model, type HydratedDocument } from 'mongoose';
import { TIPOS_MOVIMIENTO, TIPOS_MOVIMIENTO_MANUAL, type TipoMovimiento } from '@motos360/shared';

/** Un cambio de stock de un producto. Solo se agregan; nunca se editan ni se borran. */
export interface IMovimiento {
  /** Slug del producto. */
  producto: string;
  tipo: TipoMovimiento;
  /** Con signo: positivo suma, negativo resta. */
  cantidad: number;
  stockAntes: number;
  stockDespues: number;
  /** Obligatorio en entrada, merma y ajuste. */
  motivo?: string;
  /** Correo de quien lo hizo, "cliente" o "sistema". */
  quien: string;
  /** Número del pedido, en ventas y devoluciones. */
  pedido?: string;
  en: Date;
}

const movimientoSchema = new Schema<IMovimiento>(
  {
    producto: { type: String, required: true },
    tipo: { type: String, enum: TIPOS_MOVIMIENTO, required: true },
    cantidad: { type: Number, required: true },
    stockAntes: { type: Number, required: true, min: 0 },
    stockDespues: { type: Number, required: true, min: 0 },
    motivo: {
      type: String,
      maxlength: 200,
      required: [function (this: IMovimiento) { return (TIPOS_MOVIMIENTO_MANUAL as readonly string[]).includes(this.tipo); }, 'Falta el motivo'],
    },
    quien: { type: String, required: true },
    pedido: String,
    en: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
// Historial de un producto (lo más nuevo primero) y movimientos de un pedido
// (con _id: el historial ordena por { en: -1, _id: -1 } y así no ordena en memoria)
movimientoSchema.index({ producto: 1, en: -1, _id: -1 });
movimientoSchema.index({ pedido: 1 }, { sparse: true });

export type MovimientoDoc = HydratedDocument<IMovimiento>;

export const MovimientoModel = model<IMovimiento>('MovimientoInventario', movimientoSchema, 'movimientos_inventario');
