import { Schema, model } from 'mongoose';
import { ENTIDADES_AUDITORIA, type EntidadAuditoria } from '@motos360/shared';

export interface ICambio {
  /** Correo de quien hizo el cambio (o "sistema"). */
  quien: string;
  usuarioId: string | null;
  accion: string;
  entidad: EntidadAuditoria;
  entidadId: string;
  /** Datos cortos para entender el cambio (por ejemplo, estado anterior y nuevo). Nunca claves ni tokens. */
  detalle: Record<string, string | number | boolean | null> | null;
  en: Date;
}

/** Registro de cambios del panel: quién cambió qué y cuándo. Solo se agregan entradas, nunca se editan. */
const cambioSchema = new Schema<ICambio>(
  {
    quien: { type: String, required: true },
    usuarioId: { type: String, default: null },
    accion: { type: String, required: true },
    entidad: { type: String, enum: ENTIDADES_AUDITORIA, required: true },
    entidadId: { type: String, required: true },
    detalle: { type: Schema.Types.Mixed, default: null },
    en: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
cambioSchema.index({ en: -1 });
cambioSchema.index({ entidad: 1, entidadId: 1, en: -1 });

export const CambioModel = model<ICambio>('Cambio', cambioSchema, 'auditoria');
