import { Schema, model, type HydratedDocument } from 'mongoose';
import { ESTADOS_SOLICITUD, TIPOS_SOLICITUD, type EstadoSolicitud, type TipoSolicitud } from '@motos360/shared';

/** Documento de la colección "solicitudes". */
export interface ISolicitud {
  numero: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  titulo: string;
  nombre: string;
  email: string;
  telefono?: string;
  datos: Map<string, string>;
  motoSlug?: string;
  nota?: string;
  ipHash?: string;
  creadaEn: Date;
  actualizadaEn: Date;
}

/** Lo que llega desde los formularios del sitio: contacto, mayoristas, reservas de moto y newsletter. */
const solicitudSchema = new Schema<ISolicitud>(
  {
    numero: { type: String, required: true, unique: true },
    tipo: { type: String, enum: TIPOS_SOLICITUD, required: true, index: true },
    estado: { type: String, enum: ESTADOS_SOLICITUD, default: 'nueva', index: true },
    titulo: { type: String, required: true },
    nombre: { type: String, default: '' },
    email: { type: String, required: true, lowercase: true, trim: true },
    telefono: String,
    /** Etiqueta → valor, tal como se muestra en el panel. */
    datos: { type: Map, of: String, default: {} },
    /** Referencia a la moto (reservas). */
    motoSlug: String,
    nota: String,
    /** Hash de la IP, solo para frenar abusos. */
    ipHash: String,
  },
  { timestamps: { createdAt: 'creadaEn', updatedAt: 'actualizadaEn' }, versionKey: false },
);

solicitudSchema.index({ creadaEn: -1 });
// Un correo se suscribe una sola vez al newsletter.
solicitudSchema.index({ tipo: 1, email: 1 }, { unique: true, partialFilterExpression: { tipo: 'newsletter' } });

export type SolicitudDoc = HydratedDocument<ISolicitud>;
export const SolicitudModel = model<ISolicitud>('Solicitud', solicitudSchema, 'solicitudes');

/** Correlativo por prefijo y mes (C-2612-0001, R-2612-0002...). */
const contadorSchema = new Schema<{ _id: string; seq: number }>({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
export const ContadorModel = model('Contador', contadorSchema, 'contadores');
