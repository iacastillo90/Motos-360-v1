import { Schema, model } from 'mongoose';

/**
 * Configuración del asistente: un solo documento (_id "principal"). El contenido se valida con
 * asistenteConfigSchema; si no existe, rigen los valores por defecto de packages/shared.
 */
export interface IAsistenteConfig {
  _id: string;
  contenido: Record<string, unknown>;
  editadoPor?: string;
  updatedAt?: Date;
}

export const AsistenteConfigModel = model<IAsistenteConfig>(
  'AsistenteConfig',
  new Schema<IAsistenteConfig>(
    { _id: { type: String, default: 'principal' }, contenido: { type: Schema.Types.Mixed, default: {} }, editadoPor: String },
    { timestamps: true, versionKey: false, minimize: false },
  ),
  'asistente_config',
);

export const ESTADOS_SIN_RESPUESTA = ['pendiente', 'resuelta', 'ignorada'] as const;

/**
 * Preguntas que el asistente no supo responder (para mejorar sinónimos y preguntas frecuentes, tarea 5.5).
 * Sin nombre, teléfono ni IP: el texto ya viene sin datos personales y normalizado, y las iguales se agrupan.
 */
export interface ISinRespuesta {
  texto: string;
  veces: number;
  primeraVez: Date;
  ultimaVez: Date;
  /** Número de la última conversación donde apareció (A-2612-0042). */
  ultimaConversacion: string;
  estado: (typeof ESTADOS_SIN_RESPUESTA)[number];
}

const sinRespuestaSchema = new Schema<ISinRespuesta>(
  {
    texto: { type: String, required: true, unique: true },
    veces: { type: Number, default: 1 },
    primeraVez: { type: Date, default: Date.now },
    ultimaVez: { type: Date, default: Date.now },
    ultimaConversacion: String,
    estado: { type: String, enum: ESTADOS_SIN_RESPUESTA, default: 'pendiente' },
  },
  { versionKey: false },
);
sinRespuestaSchema.index({ estado: 1, veces: -1 });

export const SinRespuestaModel = model<ISinRespuesta>('SinRespuesta', sinRespuestaSchema, 'asistente_sin_respuesta');
