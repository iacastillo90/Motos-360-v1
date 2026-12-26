import { Schema, model, type HydratedDocument } from 'mongoose';
import { ACCIONES_INTENCION, ESTADOS_SOLICITUD, ETIQUETAS_CHAT, TIPOS_SOLICITUD, type AccionIntencion, type EstadoSolicitud, type EtiquetaChat, type TipoSolicitud } from '@motos360/shared';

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
  /** Archivada desde el panel (4.8). Sin el campo, está en la lista. */
  archivadaEn?: Date;
  ipHash?: string;
  /** Solo las de tipo "chat" (asistente de la tienda). */
  chat?: IChat;
  creadaEn: Date;
  actualizadaEn: Date;
}

/** Conversación del asistente (docs/CHATBOT.md, sección 7.3). */
export interface IChat {
  puntaje: number;
  etiqueta: EtiquetaChat;
  acciones: { tipo: AccionIntencion; en: Date; producto?: string }[];
  /** Texto ya sin datos personales. Se guardan los últimos 60. */
  mensajes: { de: 'cliente' | 'asistente'; texto: string; en: Date }[];
  /** Lo que el asistente recuerda (moto, lo que busca, productos vistos...). */
  estado: Record<string, unknown>;
  /** Fecha y versión del aviso que aceptó al dejar nombre y teléfono (Ley 21.719). */
  consentimiento?: { en: Date; version: string };
  /** El token de la conversación se guarda solo como hash. */
  tokenHash: string;
  /** Borrado automático (índice TTL): 90 días sin datos de contacto, 12 meses con ellos. */
  expiraEn: Date;
  totalMensajes: number;
  eventos: number;
  /** Ya se avisó al dueño por correo. */
  avisado?: boolean;
}

const chatSchema = new Schema<IChat>(
  {
    puntaje: { type: Number, default: 0 },
    etiqueta: { type: String, enum: ETIQUETAS_CHAT, default: 'consulta' },
    acciones: [{ _id: false, tipo: { type: String, enum: ACCIONES_INTENCION, required: true }, en: { type: Date, default: Date.now }, producto: String }],
    mensajes: [{ _id: false, de: { type: String, enum: ['cliente', 'asistente'], required: true }, texto: String, en: { type: Date, default: Date.now } }],
    estado: { type: Schema.Types.Mixed, default: {} },
    consentimiento: { type: new Schema({ en: Date, version: String }, { _id: false }), default: undefined },
    tokenHash: { type: String, required: true },
    expiraEn: { type: Date, required: true },
    totalMensajes: { type: Number, default: 0 },
    eventos: { type: Number, default: 0 },
    avisado: Boolean,
  },
  { _id: false, minimize: false },
);

/** Lo que llega desde los formularios del sitio: contacto, mayoristas, reservas de moto y newsletter. */
const solicitudSchema = new Schema<ISolicitud>(
  {
    numero: { type: String, required: true, unique: true },
    tipo: { type: String, enum: TIPOS_SOLICITUD, required: true, index: true },
    estado: { type: String, enum: ESTADOS_SOLICITUD, default: 'nueva', index: true },
    titulo: { type: String, required: true },
    nombre: { type: String, default: '' },
    email: { type: String, default: '', lowercase: true, trim: true },
    telefono: String,
    /** Etiqueta → valor, tal como se muestra en el panel. */
    datos: { type: Map, of: String, default: {} },
    /** Referencia a la moto (reservas). */
    motoSlug: String,
    nota: String,
    archivadaEn: Date,
    /** Hash de la IP, solo para frenar abusos. */
    ipHash: String,
    chat: { type: chatSchema, default: undefined },
  },
  { timestamps: { createdAt: 'creadaEn', updatedAt: 'actualizadaEn' }, versionKey: false },
);

solicitudSchema.index({ creadaEn: -1 });
// Bandeja del panel filtrada por estado o por tipo, lo más nuevo primero (listar)
solicitudSchema.index({ estado: 1, creadaEn: -1 });
solicitudSchema.index({ tipo: 1, creadaEn: -1 });
// Chats del asistente: listado por etiqueta y borrado automático (solo los chats tienen chat.expiraEn)
solicitudSchema.index({ tipo: 1, 'chat.etiqueta': 1, creadaEn: -1 });
solicitudSchema.index({ 'chat.expiraEn': 1 }, { expireAfterSeconds: 0 });
// Un correo se suscribe una sola vez al newsletter.
solicitudSchema.index({ tipo: 1, email: 1 }, { unique: true, partialFilterExpression: { tipo: 'newsletter' } });

export type SolicitudDoc = HydratedDocument<ISolicitud>;
export const SolicitudModel = model<ISolicitud>('Solicitud', solicitudSchema, 'solicitudes');

/** Correlativo por prefijo y mes (C-2612-0001, R-2612-0002...). */
const contadorSchema = new Schema<{ _id: string; seq: number }>({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
export const ContadorModel = model('Contador', contadorSchema, 'contadores');
