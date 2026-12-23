import { Schema, model, type HydratedDocument } from 'mongoose';
import { ALERTAS_TESTIMONIO, ESTADOS_TESTIMONIO, type AlertaTestimonio, type EstadoTestimonio } from '@motos360/shared';

/** Documento de la colección "testimonios" (4.10): lo que deja un cliente desde /testimonio. */
export interface ITestimonio {
  nombre: string;
  detalle: string;
  producto: string;
  estrellas: number;
  texto: string;
  estado: EstadoTestimonio;
  /** Lo que marcó el filtro automático al recibirlo (vacío = nada sospechoso). */
  alertas: AlertaTestimonio[];
  /** Fecha y texto del permiso para publicar que aceptó el cliente. */
  consentimiento: { en: Date; texto: string };
  /** Hash de la IP, solo para frenar abusos (nunca la IP). */
  ipHash?: string;
  revisadoPor?: string;
  revisadoEn?: Date;
  creadoEn: Date;
  actualizadoEn: Date;
}

const testimonioSchema = new Schema<ITestimonio>(
  {
    nombre: { type: String, required: true },
    detalle: { type: String, default: '' },
    producto: { type: String, default: '' },
    estrellas: { type: Number, min: 1, max: 5, required: true },
    texto: { type: String, required: true },
    estado: { type: String, enum: ESTADOS_TESTIMONIO, default: 'pendiente' },
    alertas: { type: [{ type: String, enum: ALERTAS_TESTIMONIO }], default: [] },
    consentimiento: { type: new Schema({ en: { type: Date, required: true }, texto: { type: String, required: true } }, { _id: false }), required: true },
    ipHash: String,
    revisadoPor: String,
    revisadoEn: Date,
  },
  { timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' }, versionKey: false },
);

// Bandeja del panel por estado y la portada (aprobados), lo más nuevo primero
testimonioSchema.index({ estado: 1, creadoEn: -1 });

export type TestimonioDoc = HydratedDocument<ITestimonio>;
export const TestimonioModel = model<ITestimonio>('Testimonio', testimonioSchema, 'testimonios');
