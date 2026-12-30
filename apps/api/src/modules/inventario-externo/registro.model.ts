/**
 * Registro de cada sincronización con el sistema del local y de cada venta informada a ese sistema.
 * Solo se agregan; nunca se editan.
 */
import { Schema, model } from 'mongoose';
import {
  RESULTADOS_SINCRONIZACION,
  type CambioSincronizado,
  type ProductoSinSku,
  type ResultadoSincronizacion,
  type SkuSinProducto,
} from '@motos360/shared';

export interface ISincronizacion {
  proveedor: string;
  origen: string;
  inicio: Date;
  fin: Date;
  resultado: ResultadoSincronizacion;
  recibidos: number;
  actualizados: number;
  manualesOmitidos: number;
  cambios: CambioSincronizado[];
  totalSinProducto: number;
  totalSinSku: number;
  sinProducto: SkuSinProducto[];
  sinSku: ProductoSinSku[];
  ignorados: { sku: string; motivo: string }[];
  error?: string;
}

const sincronizacionSchema = new Schema<ISincronizacion>(
  {
    proveedor: { type: String, required: true },
    origen: { type: String, required: true },
    inicio: { type: Date, required: true },
    fin: { type: Date, required: true },
    resultado: { type: String, enum: RESULTADOS_SINCRONIZACION, required: true },
    recibidos: { type: Number, default: 0 },
    actualizados: { type: Number, default: 0 },
    manualesOmitidos: { type: Number, default: 0 },
    cambios: {
      type: [{ _id: false, id: String, sku: String, precioAntes: Number, precioDespues: Number, ofertaAntes: Number, ofertaDespues: Number, stockAntes: Number, stockDespues: Number }],
      default: [],
    },
    totalSinProducto: { type: Number, default: 0 },
    totalSinSku: { type: Number, default: 0 },
    sinProducto: { type: [{ _id: false, sku: String, nombre: String, precio: Number, stock: Number }], default: [] },
    sinSku: { type: [{ _id: false, id: String, nombre: String, sku: String }], default: [] },
    ignorados: { type: [{ _id: false, sku: String, motivo: String }], default: [] },
    error: { type: String, maxlength: 2000 },
  },
  { versionKey: false },
);
sincronizacionSchema.index({ inicio: -1 });
sincronizacionSchema.index({ resultado: 1, inicio: -1 });

export const SincronizacionModel = model<ISincronizacion>('SincronizacionInventario', sincronizacionSchema, 'sincronizaciones_inventario');

export interface IVentaInformada {
  pedido: string;
  sku: string;
  cantidad: number;
  ok: boolean;
  error?: string;
  en: Date;
}

const ventaInformadaSchema = new Schema<IVentaInformada>(
  {
    pedido: { type: String, required: true, index: true },
    sku: { type: String, required: true },
    cantidad: { type: Number, required: true },
    ok: { type: Boolean, required: true },
    error: { type: String, maxlength: 1000 },
    en: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
ventaInformadaSchema.index({ ok: 1, en: -1 });

export const VentaInformadaModel = model<IVentaInformada>('VentaInformada', ventaInformadaSchema, 'ventas_informadas_inventario');
