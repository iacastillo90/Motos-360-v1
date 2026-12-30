/**
 * Lo que se mide de la tienda (tarea 4.13, docs/ESTADISTICAS.md). Solo sumas por día: "el 26-dic la batería X se
 * vio 14 veces". No se guarda quién fue, ni su IP, ni el recorrido de una visita.
 */
import { Schema, model } from 'mongoose';

export const TIPOS_CONTADOR = ['visita', 'pagina', 'producto', 'busqueda', 'carro', 'whatsapp', 'zona', 'chat', 'chat-tema', 'chat-ficha'] as const;
export type TipoContador = (typeof TIPOS_CONTADOR)[number];

/** 25 meses: alcanza para comparar un mes con el mismo del año anterior. */
const CONSERVAR_SEGUNDOS = 760 * 24 * 60 * 60;

export interface IConteo {
  /** dia|tipo|clave */
  _id: string;
  /** AAAA-MM-DD en la hora de Chile. */
  dia: string;
  tipo: TipoContador;
  /** Qué se cuenta: la página, el producto, lo buscado, la zona... */
  clave: string;
  n: number;
  /** Solo búsquedas: cuántas no encontraron nada. */
  sinResultados?: number;
  creadoEn: Date;
}

const conteoSchema = new Schema<IConteo>(
  {
    _id: String,
    dia: { type: String, required: true },
    tipo: { type: String, enum: TIPOS_CONTADOR, required: true },
    clave: { type: String, required: true },
    n: { type: Number, default: 0 },
    sinResultados: Number,
    creadoEn: { type: Date, required: true },
  },
  { versionKey: false },
);
conteoSchema.index({ tipo: 1, dia: 1 });
conteoSchema.index({ creadoEn: 1 }, { expireAfterSeconds: CONSERVAR_SEGUNDOS });
export const ConteoModel = model<IConteo>('ConteoDiario', conteoSchema, 'estadisticas_dia');

/** Sin actividad por este tiempo, la siguiente página es una visita nueva (igual que en Google Analytics). */
export const DURACION_VISITA_MS = 30 * 60 * 1000;

/**
 * Visitas abiertas: sirven para contar cuántas personas hay en línea y para no contar dos veces la misma visita.
 * El id lo inventa el navegador al azar, cambia en cada visita y aquí se borra solo a los 30 minutos.
 */
export interface IPresencia {
  _id: string;
  vistaEn: Date;
}
const presenciaSchema = new Schema<IPresencia>({ _id: String, vistaEn: { type: Date, required: true } }, { versionKey: false });
presenciaSchema.index({ vistaEn: 1 }, { expireAfterSeconds: DURACION_VISITA_MS / 1000 });
export const PresenciaModel = model<IPresencia>('Presencia', presenciaSchema, 'estadisticas_en_linea');
